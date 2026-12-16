import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deepseekPrices as deepseekTemplates, resolveScheduledPrice } from './time-pricing.mjs';

const bundled = JSON.parse(readFileSync(new URL('./data/model-prices.json', import.meta.url), 'utf8'));
const validRate = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e9;
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 20);
const key = value => String(value ?? '').trim().toLowerCase();
const official = new Set(['openai', 'anthropic', 'deepseek', 'google', 'mistral', 'cohere', 'xai', 'moonshotai', 'zai', 'alibaba', 'alibaba-cn']);

/** A local public-price catalog. Never sends provider labels, prompts or keys to a remote service. */
export class PriceCatalog {
  constructor(store) {
    this.store = store;
    store.db.exec('CREATE TABLE IF NOT EXISTS context_catalog (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)');
    const cached = store.db.prepare('SELECT data FROM context_catalog WHERE id=1').get();
    this.data = structuredClone(bundled);
    if (cached) { try { const value = JSON.parse(cached.data); if (Array.isArray(value.models) && value.models.length >= 10 && value.models.length <= 30000 && Number.isFinite(Date.parse(value.fetchedAt)) && value.models.every(r => typeof r.provider === 'string' && typeof r.model === 'string' && validRate(r.input) && validRate(r.output)) && validRate(value.fx?.rate) && value.fx.rate > 0) this.data = value; } catch {} }
    this._index();
    this.refreshing = null;
  }
  _index() {
    this.routes = new Map(); this.models = new Map();
    for (const row of this.data.models) {
      const route = `${key(row.provider)}/${key(row.model)}`;
      this.routes.set(route, [...(this.routes.get(route) ?? []), row]);
      if (official.has(key(row.provider))) this.models.set(key(row.model), [...(this.models.get(key(row.model)) ?? []), row]);
    }
  }
  status() {
    return { source: this.data.source, asOf: this.data.asOf, fetchedAt: this.data.fetchedAt, entries: this.data.models.length,
      fx: this.data.fx, version: this.data.version, offlineAvailable: true };
  }
  /** Explicit user-selected bases, never automatic claims about a reseller's bill. */
  templates() {
    const rates = row => Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output'].map(name => [name, row[name]]));
    const templates = this.templatesForDeepSeek();
    for (const row of this.data.models) {
      if (!official.has(key(row.provider)) || key(row.provider) === 'deepseek') continue;
      const price = this.resolve(row.provider, row.model, Math.max(Date.now(), Date.parse(this.data.fetchedAt)));
      if (!price) continue;
      const basis = { provider: row.provider, model: row.model, label: row.model, currency: price.currency, rates: rates(price),
        asOf: price.catalogAsOf, source: price.source, catalogVersion: price.catalogVersion,
        assumptions: price.assumptions, referenceOnly: true, note: 'models.dev 基础参考价；条件、阶梯与时段差异请另行核对。'
          + (price.assumptions.includes('cache-read-at-input-rate') ? '未提供缓存读取价，按输入价参考。' : '')
          + (price.assumptions.includes('cache-write-at-input-rate') ? '未提供缓存写入价，按输入价参考。' : '') };
      templates.push({ ...basis, id: `template-${digest(basis)}` });
    }
    return templates;
  }
  templatesForDeepSeek() {
    return deepseekTemplates.models.map(row => {
      const basis = { provider: 'deepseek', model: row.model, label: row.label, currency: deepseekTemplates.currency,
        rates: row.rates['off-peak'], schedule: { ...deepseekTemplates.schedule, rates: row.rates },
        asOf: deepseekTemplates.asOf, source: deepseekTemplates.source, sourceUrl: deepseekTemplates.sourceUrl,
        note: deepseekTemplates.note, assumptions: ['cache-write-at-input-rate'], referenceOnly: true };
      return { ...basis, id: `template-${digest(basis)}` };
    });
  }
  resolve(provider, model, at = Date.now()) {
    const time = typeof at === 'number' ? at : Date.parse(at);
    const p = key(provider), m = key(model);
    const officialModel = deepseekTemplates.models.find(row => [row.model, ...(row.aliases ?? [])].some(id => m === id || m === `deepseek/${id}`));
    if (officialModel && p && Number.isFinite(time) && time >= Date.parse(`${deepseekTemplates.asOf}T00:00:00+08:00`)) {
      const template = this.templatesForDeepSeek().find(row => row.model === officialModel.model);
      const price = { provider, model, ...template.rates, currency: 'CNY', billingMode: 'metered', fxCny: 1, fxDate: null,
        source: template.source, template, automatic: true, match: p === 'deepseek' ? 'catalog-route' : 'reference',
        catalogProvider: 'deepseek', catalogModel: template.model, catalogAsOf: template.asOf,
        assumptions: template.assumptions, referenceOnly: true, at: `${template.asOf}T00:00:00+08:00` };
      return resolveScheduledPrice({ ...price, id: `catalog-${digest(price)}` }, at);
    }
    if (!Number.isFinite(time) || time < Date.parse(this.data.fetchedAt)) return null;
    if (!m || !p) return null;
    let candidates = this.routes.get(`${p}/${m}`) ?? [];
    let match = 'catalog-route';
    if (!candidates.length) {
      // Only exact model identifiers or explicit provider/model identifiers; no fuzzy guessing.
      candidates = this.routes.get(m) ?? [];
      match = 'reference';
    }
    if (!candidates.length) {
      candidates = this.models.get(m) ?? [];
      // Resolve a known manufacturer's exact ID before considering resellers of that same ID.
      const origin = /^deepseek-/.test(m) ? 'deepseek' : /^(gpt-|o[134]-|chatgpt-)/.test(m) ? 'openai' : /^claude-/.test(m) ? 'anthropic' : /^gemini-/.test(m) ? 'google' : /^qwen/.test(m) ? 'alibaba' : /^kimi-/.test(m) ? 'moonshotai' : null;
      if (origin && candidates.some(r => key(r.provider) === origin)) candidates = candidates.filter(r => key(r.provider) === origin);
      match = 'reference';
    }
    if (candidates.length !== 1) return null;
    const row = candidates[0], fx = this.data.fx;
    if (row.input === 0 && row.output === 0) return null; // Subscription/unknown zero placeholders are not free usage.
    if (!fx || !validRate(fx.rate) || fx.rate <= 0) return null;
    const assumptions = row.conditionalPricing ? ['conditional-base-rate'] : [];
    const read = validRate(row.cacheRead) ? row.cacheRead : (assumptions.push('cache-read-at-input-rate'), row.input);
    const write = validRate(row.cacheWrite) ? row.cacheWrite : (assumptions.push('cache-write-at-input-rate'), row.input);
    const price = { provider, model, input: row.input, output: row.output, cacheRead: read, cacheWrite: write,
      currency: 'USD', billingMode: 'metered', fxCny: fx.rate, fxDate: fx.date,
      source: `models.dev · ${row.provider}/${row.model}`.slice(0, 200), automatic: true, match,
      catalogProvider: row.provider, catalogModel: row.model, catalogAsOf: this.data.asOf,
      catalogVersion: this.data.version, fxSource: fx.source, assumptions, referenceOnly: true };
    return { ...price, id: `catalog-${digest(price)}`, at: this.data.fetchedAt };
  }
  /** Explicit public-data refresh; bounded responses, fixed origins and atomic persistence. */
  async refresh(fetcher = globalThis.fetch) {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this._refresh(fetcher).finally(() => { this.refreshing = null; });
    return this.refreshing;
  }
  async _refresh(fetcher) {
    const get = async (url, limit) => {
      const response = await fetcher(url, { signal: AbortSignal.timeout(12000), redirect: 'error', credentials: 'omit' });
      if (!response.ok) throw new Error(`公开数据源返回 ${response.status}`);
      const reader = response.body.getReader(); let size = 0; const chunks = [];
      try {
        for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length;
          if (size > limit) throw new Error('公开数据源响应过大'); chunks.push(value); }
      } finally { await reader.cancel().catch(() => {}); }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    };
    const [models, exchange] = await Promise.allSettled([
      get('https://models.dev/api.json', 20_000_000), get('https://open.er-api.com/v6/latest/USD', 100_000),
    ]);
    const next = structuredClone(this.data), warnings = [];
    if (models.status === 'fulfilled') {
      const rows = [];
      for (const [provider, item] of Object.entries(models.value)) for (const [model, info] of Object.entries(item?.models ?? {})) {
        if (rows.length >= 30000) throw new Error('价目表条目超限');
        const cost = info?.cost ?? {}, input = cost.input ?? cost.text?.input?.price, output = cost.output ?? cost.text?.output?.price;
        const read = cost.cache_read ?? cost.text?.input?.cache?.read, write = cost.cache_write ?? cost.text?.input?.cache?.write;
        if (provider.length > 200 || model.length > 200 || !validRate(input) || !validRate(output)) continue;
        rows.push({ provider, model, input, output, ...(validRate(read) ? { cacheRead: read } : {}),
          ...(validRate(write) ? { cacheWrite: write } : {}), ...((cost.multipliers || cost.tiers || cost.text?.input?.tiers || cost.text?.output?.tiers) ? { conditionalPricing: true } : {}) });
      }
      if (rows.length < 10) throw new Error('价目表格式无效，已保留旧数据');
      next.models = rows; next.asOf = new Date().toISOString().slice(0, 10); next.version = digest(rows);
    } else warnings.push('价目表未更新，继续使用本地快照');
    if (exchange.status === 'fulfilled') {
      const x = exchange.value, date = new Date(x.time_last_update_unix * 1000);
      if (x.result !== 'success' || x.base_code !== 'USD' || !validRate(x.rates?.CNY) || x.rates.CNY <= 0 || !Number.isFinite(+date)) throw new Error('汇率格式无效，已保留旧数据');
      next.fx = { rate: x.rates.CNY, date: date.toISOString().slice(0, 10), source: 'ExchangeRate-API open access', url: 'https://www.exchangerate-api.com' };
    } else warnings.push('汇率未更新，继续使用已保存汇率');
    if (models.status === 'rejected' && exchange.status === 'rejected') throw new Error('公开数据源暂不可达；本地价目表仍可用。');
    next.fetchedAt = new Date().toISOString();
    this.store.db.prepare('INSERT INTO context_catalog VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(JSON.stringify(next));
    this.data = next; this._index();
    return { ...this.status(), warnings };
  }
}
