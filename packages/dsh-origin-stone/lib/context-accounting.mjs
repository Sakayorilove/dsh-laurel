import { randomUUID, createHash } from 'node:crypto';
import { permits, validateScope } from './policy.mjs';
import { validatePrice, billUsage, savingsRange } from './billing.mjs';
import { inspectUsage } from './usage-ledger.mjs';
import { PriceCatalog } from './price-catalog.mjs';
import { usageAnalytics } from './usage-analytics.mjs';
import { resolveScheduledPrice, upgradeFixedTemplate, deepseekPrices } from './time-pricing.mjs';
import { summaryIssues } from './auxiliary-result.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const count = value => Number.isSafeInteger(value) && value >= 0;
const label = value => typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\x00-\x1f]/u.test(value);
const safeBreakdown = value => {
  if (!value || typeof value !== 'object') return null;
  const parts = Object.fromEntries(['system', 'toolDefinitions', 'user', 'assistant', 'toolResults', 'memory', 'guidance', 'checkpoint', 'other'].filter(k => count(value.parts?.[k])).map(k => [k, value.parts[k]]));
  const toolResults = Array.isArray(value.toolResults) ? value.toolResults.slice(0, 256).filter(r => /^[a-zA-Z0-9_./:-]{1,160}$/.test(r?.name ?? '') && count(r.tokens) && count(r.occurrences)).map(r => ({ name: r.name, tokens: r.tokens, occurrences: r.occurrences })) : [];
  return { parts, toolResults };
};
const identity = access => ({ owner: access.owner, domain: access.domain, mode: access.mode ?? 'real' });
const counters = usage => Object.fromEntries(['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'totalTokens', 'reasoningTokens'].filter(key => count(usage?.[key])).map(key => [key, usage[key]]));
const sessionKey = ({ scope }) => JSON.stringify([scope.project, scope.workspace, scope.session]);

function ordinaryInputQuote(provider, model, price) {
  if (!label(provider) || !label(model) || !Number.isFinite(price?.input) || price.input < 0
      || !Number.isFinite(price.fxCny) || price.fxCny <= 0) return null;
  return { provider, model, input: price.input, fxCny: price.fxCny };
}

function historicalInputEvidence(samples, usage) {
  const evidence = new Map();
  const add = (row, price) => {
    if (!label(row.provider) || !label(row.model)) return;
    const key = sessionKey(row);
    const quote = ordinaryInputQuote(row.provider, row.model, price);
    const previous = evidence.get(key);
    if (!previous) evidence.set(key, { route: { provider: row.provider, model: row.model }, quote });
    else if (previous.route?.provider !== row.provider || previous.route?.model !== row.model) {
      previous.route = null;
      previous.quote = null;
    } else if (JSON.stringify(previous.quote) !== JSON.stringify(quote)) previous.quote = null;
  };
  for (const row of samples) add(row, row.price);
  for (const row of usage) if (row.kind === 'main') add(row, row.priceSnapshot);
  return evidence;
}

/** Independent operational accounting. It never participates in memory/search/approval. */
export class ContextAccounting {
  constructor(store, usageLedger) {
    this.store = store; this.usageLedger = usageLedger; this.catalog = new PriceCatalog(store);
    this.reportCache = new Map(); this.reportCacheTtlMs = 15000;
    if (usageLedger) usageLedger.onWrite = () => this.reportCache.clear();
    store.db.exec(`CREATE TABLE IF NOT EXISTS context_prices(id TEXT PRIMARY KEY, owner TEXT NOT NULL, domain TEXT NOT NULL, mode TEXT NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS context_prices_owner ON context_prices(owner,domain,mode);
      CREATE TABLE IF NOT EXISTS context_samples(id TEXT PRIMARY KEY, owner TEXT NOT NULL, domain TEXT NOT NULL, mode TEXT NOT NULL, session TEXT NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS context_samples_session ON context_samples(owner,domain,mode,session);
      CREATE TABLE IF NOT EXISTS context_compressions(id TEXT PRIMARY KEY, owner TEXT NOT NULL, domain TEXT NOT NULL, mode TEXT NOT NULL, session TEXT NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS context_compressions_session ON context_compressions(owner,domain,mode,session);
      CREATE INDEX IF NOT EXISTS context_compressions_native ON context_compressions(owner,domain,mode,session,json_extract(data,'$.compactionId')) WHERE json_extract(data,'$.status')='committed';
      CREATE INDEX IF NOT EXISTS context_compressions_block ON context_compressions(owner,domain,mode,session,json_extract(data,'$.blockId')) WHERE json_extract(data,'$.status')='committed';
      CREATE TABLE IF NOT EXISTS context_events(id TEXT PRIMARY KEY, owner TEXT NOT NULL, domain TEXT NOT NULL, mode TEXT NOT NULL, session TEXT NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS context_events_session ON context_events(owner,domain,mode,session);`);
  }
  get closed() { return this.store.closed === true; }
  prices(access) {
    this.store._assert(access);
    return this.store.db.prepare('SELECT data FROM context_prices WHERE owner=? AND domain=? AND mode=? ORDER BY rowid').all(access.owner, access.domain, access.mode ?? 'real').map(row => JSON.parse(row.data));
  }
  setPrice(value, access) {
    this.store._assert(access);
    if (access.admin !== true) throw new Error('Only authenticated owner management may set prices');
    let template = null;
    if (value?.templateId) {
      // Re-editing a saved quote retains its original template even after a catalog update.
      const saved = value.basisPriceId && this.prices(access).find(price => price.id === value.basisPriceId
        && price.template?.id === value.templateId && price.provider === value.provider && price.model === value.model);
      template = saved?.template ?? this.catalog.templates().find(item => item.id === value.templateId);
      if (!template) throw new TypeError('价格模板已更新或不可用，请重新选择模板');
      template = upgradeFixedTemplate(template, this.catalog.templatesForDeepSeek());
      // Calculate on the server from the selected basis. Client preview rates are not authoritative.
      value = { ...value, ...template.rates, currency: template.currency, multiplier: value.multiplier ?? 1 };
    }
    if (template?.schedule) for (const rates of Object.values(template.schedule.rates)) validatePrice({ ...value, ...rates });
    const price = { ...validatePrice(value), ...(template ? { template, assumptions: template.assumptions, referenceOnly: true } : {}),
      ...identity(access), id: randomUUID(), at: new Date().toISOString() };
    this.store.db.prepare('INSERT INTO context_prices VALUES(?,?,?,?,?)').run(price.id, access.owner, access.domain, access.mode ?? 'real', JSON.stringify(price));
    this.reportCache.clear();
    return price;
  }
  resetPrice(provider, model, access) {
    this.store._assert(access);
    if (access.admin !== true) throw new Error('Only authenticated owner management may reset prices');
    if (!label(provider) || !label(model)) throw new TypeError('Invalid price route');
    const row = { provider, model, reset: true, ...identity(access), id: randomUUID(), at: new Date().toISOString() };
    this.store.db.prepare('INSERT INTO context_prices VALUES(?,?,?,?,?)').run(row.id, access.owner, access.domain, access.mode ?? 'real', JSON.stringify(row));
    this.reportCache.clear();
    return { reset: true, provider, model };
  }
  resolvePrice(provider, model, access, at = Date.now()) {
    const time = typeof at === 'number' ? at : Date.parse(at);
    const manual = this.prices(access).findLast(price => price.provider === provider && price.model === model && Date.parse(price.at) <= time);
    if (!manual || manual.reset) return this.catalog.resolve(provider, model, at);
    const template = time >= Date.parse(`${deepseekPrices.asOf}T00:00:00+08:00`)
      ? upgradeFixedTemplate(manual.template, this.catalog.templatesForDeepSeek()) : manual.template;
    return resolveScheduledPrice({ ...manual, ...(template ? { template } : {}) }, at);
  }
  _scope(access) { this.store._assert(access); return validateScope({ level: 'session', project: access.project, workspace: access.workspace, session: access.session }, access); }
  _insert(table, row, access) {
    if (this.closed) return null;
    this.store.db.prepare(`INSERT OR IGNORE INTO ${table}(id,owner,domain,mode,session,data) VALUES(?,?,?,?,?,?)`).run(row.id, access.owner, access.domain, access.mode ?? 'real', access.session, JSON.stringify(row));
    this.reportCache.clear();
    return row.id;
  }
  startSample(input, access) {
    if (this.closed) return null;
    const scope = this._scope(access);
    if (!label(input.id) || !label(input.provider) || !label(input.model) || !count(input.afterTokens)) throw new TypeError('Invalid context sample');
    const beforeTokens = count(input.beforeTokens) ? input.beforeTokens : null;
    const row = { ...identity(access), scope, id: `sample-${hash([access.owner, access.domain, access.mode ?? 'real', access.session, input.id])}`,
      at: new Date().toISOString(), provider: input.provider, model: input.model, status: 'pending',
      afterTokens: input.afterTokens, beforeTokens, reducedTokens: beforeTokens === null ? null : beforeTokens - input.afterTokens,
      baseline: 'same-requests-without-native-compaction', estimator: 'host-compatible-heuristic',
      reason: ['external-projection-unobserved', 'no-native-checkpoint', 'native-originals-expanded', 'native-history-unavailable', 'comparison-work-limit', 'native-coverage-unavailable', 'native-coverage-overlap'].includes(input.reason) ? input.reason : 'native-history-unavailable',
      breakdown: safeBreakdown(input.breakdown), price: Object.hasOwn(input, 'priceSnapshot') ? input.priceSnapshot : this.resolvePrice(input.provider, input.model, access), usage: {} };
    return this._insert('context_samples', row, access);
  }
  settleSample(id, input, access) {
    if (this.closed) return false;
    this._scope(access);
    const stored = this.store.db.prepare('SELECT data FROM context_samples WHERE id=? AND owner=? AND domain=? AND mode=? AND session=?').get(id, access.owner, access.domain, access.mode ?? 'real', access.session);
    if (!stored) return false;
    const row = JSON.parse(stored.data);
    if (!permits(row, this.store.scope.resolve(access), this.store.owner, this.store.domain) || row.status !== 'pending') return false;
    row.status = ['succeeded', 'failed', 'cancelled'].includes(input.status) ? input.status : 'failed';
    row.usage = counters(input.usage);
    row.usageComplete = inspectUsage(input.usage, input).status === 'complete';
    this.store.db.prepare('UPDATE context_samples SET data=? WHERE id=?').run(JSON.stringify(row), id);
    this.reportCache.clear();
    return true;
  }
  startCompression(input, access) {
    if (this.closed) return null;
    const scope = this._scope(access);
    if (!label(input.id) || !count(input.beforeTokens)) throw new TypeError('Invalid compression receipt');
    const at = new Date().toISOString();
    const { provider, model } = input.route ?? {};
    const price = label(provider) && label(model) ? this.resolvePrice(provider, model, access, at) : null;
    const row = { ...identity(access), scope, id: `compression-${hash([access.owner, access.domain, access.mode ?? 'real', access.session, input.id])}`,
      at, status: 'pending', compressor: 'origin-stone', beforeTokens: input.beforeTokens, afterTokens: null,
      ...(typeof input.preparationId === 'string' && /^[a-f0-9]{64}$/u.test(input.preparationId) ? { preparationId: input.preparationId } : {}),
      ...(label(input.previousMainAttemptId) ? { previousMainAttemptId: input.previousMainAttemptId } : {}),
      ...(label(provider) && label(model) ? { provider, model } : {}),
      inputQuote: ordinaryInputQuote(provider, model, price) };
    return this._insert('context_compressions', row, access);
  }
  finishCompression(id, input, access) {
    if (this.closed) return false;
    this._scope(access);
    const stored = this.store.db.prepare('SELECT data FROM context_compressions WHERE id=? AND owner=? AND domain=? AND mode=? AND session=?').get(id, access.owner, access.domain, access.mode ?? 'real', access.session);
    if (!stored) return false;
    const row = JSON.parse(stored.data);
    if (row.status !== 'pending' || !permits(row, this.store.scope.resolve(access), this.store.owner, this.store.domain)) return false;
    row.status = ['committed', 'preparing', 'deferred', 'stale-candidate', 'failed', 'cancelled', 'no-benefit', 'native-switched-checkpoint-unavailable'].includes(input.status) ? input.status : 'failed';
    if (row.status === 'deferred' && ['hot-path-budget', 'quality-summary-budget', 'cold-summary-payback-insufficient'].includes(input.reason)) row.reason = input.reason;
    if (row.status === 'stale-candidate' && input.reason === 'sources-changed') row.reason = input.reason;
    for (const key of ['requestId', 'blockId', 'compactionId', 'trigger']) if (label(input[key])) row[key] = input[key];
    for (const key of ['start', 'end', 'targetTokens', 'fullBeforeTokens']) if (count(input[key])) row[key] = input[key];
    row.afterTokens = count(input.afterTokens) ? input.afterTokens : null;
    this.store.db.prepare('UPDATE context_compressions SET data=? WHERE id=?').run(JSON.stringify(row), id);
    this.reportCache.clear();
    return true;
  }
  pendingVerification(access) {
    const scope = this._scope(access);
    return this.store.db.prepare(`SELECT data FROM context_compressions
      WHERE owner=? AND domain=? AND mode=? AND session=? AND json_extract(data,'$.status')='committed'
      AND json_extract(data,'$.firstMainAttemptId') IS NULL AND json_extract(data,'$.targetTokens') IS NOT NULL
      AND json_extract(data,'$.scope.project')=? AND json_extract(data,'$.scope.workspace')=? ORDER BY rowid`)
      .all(access.owner,access.domain,access.mode ?? 'real',access.session,scope.project,scope.workspace)
      .map(({data}) => JSON.parse(data));
  }
  linkFirstMainAttempt(compactionId, attemptId, access) {
    if (this.closed || !label(compactionId) || !label(attemptId)) return false;
    const scope = this._scope(access);
    // The native checkpoint must actually occur in this projected request. Preserve
    // the first matching attempt even when a provider retries or the host restarts.
    const updated = this.store.db.prepare(`UPDATE context_compressions SET data=json_set(data,'$.firstMainAttemptId',?)
      WHERE owner=? AND domain=? AND mode=? AND session=? AND json_extract(data,'$.compactionId')=?
      AND json_extract(data,'$.status')='committed' AND json_extract(data,'$.firstMainAttemptId') IS NULL
      AND json_extract(data,'$.scope.project')=? AND json_extract(data,'$.scope.workspace')=?`)
      .run(attemptId, access.owner, access.domain, access.mode ?? 'real', access.session, compactionId, scope.project, scope.workspace);
    if (updated.changes) this.reportCache.clear();
    return updated.changes > 0;
  }
  _selected(row, access, options = {}) {
    if (row.owner !== access.owner || row.domain !== access.domain || row.mode !== (access.mode ?? 'real')) return false;
    const scope = options.scope ?? 'session';
    if (scope === 'workspace' && (row.scope.project !== access.project || row.scope.workspace !== access.workspace)) return false;
    if (scope === 'session' && (row.scope.project !== access.project || row.scope.workspace !== access.workspace || row.scope.session !== access.session)) return false;
    if (options.period && options.period !== 'all') {
      const now = options.now ?? Date.now();
      const since = options.period === 'today' ? new Date(new Date(now).toISOString().slice(0, 10)).valueOf() : now - (options.period === '7d' ? 7 : 30) * 86400000;
      if (Date.parse(row.at) < since || Date.parse(row.at) > now) return false;
    }
    return true;
  }
  recordContextEvent(input, access) {
    if (this.closed) return null;
    const scope = this._scope(access);
    if (!['context', 'request', 'read', 'recall', 'recovery', 'conflict', 'guidance', 'fold', 'collaboration'].includes(input.kind) || !/^[a-z][a-z-]{0,63}$/u.test(input.status ?? '')) throw new TypeError('Invalid context event');
    const row = { ...identity(access), scope, id: input.requestId ? hash([access.owner, access.domain, access.mode, access.session, input.requestId]) : randomUUID(), at: new Date().toISOString(), kind: input.kind, status: input.status };
    for (const key of ['trigger', 'candidateId', 'blockId', 'code', 'compactionId','attemptId']) if (label(input[key])) row[key] = input[key];
    for (const key of ['afterTokens','actualTokens','targetTokens','estimateTokens','forecastTokens']) if (count(input[key])) row[key] = input[key];
    if (row.kind === 'read' && row.status === 'read' && row.blockId) {
      const commit = this.store.db.prepare(`SELECT id, json_extract(data,'$.compactionId') AS compactionId
        FROM context_compressions WHERE owner=? AND domain=? AND mode=? AND session=?
        AND json_extract(data,'$.blockId')=? AND json_extract(data,'$.status')='committed'
        AND json_extract(data,'$.scope.project')=? AND json_extract(data,'$.scope.workspace')=?`)
        .get(access.owner, access.domain, access.mode ?? 'real', access.session, row.blockId, scope.project, scope.workspace);
      if (commit) {
        row.compressionId = commit.id;
        if (commit.compactionId) row.compactionId = commit.compactionId;
      }
    }
    if(['source-validation','preparation','native-commit','checkpoint'].includes(input.stage)) row.stage=input.stage;
      if (summaryIssues.includes(input.validationIssue)) row.validationIssue = input.validationIssue;
    for (const key of ['tokens', 'beforeTokens', 'count', 'epoch', 'sources', 'completedSegments', 'totalSegments', 'retryAfterMs', 'editIndex', 'elapsedMs', 'projectedCacheBps', 'keepCount', 'paybackRequests', 'batches', 'originalTokens',
      'replacementTokens', 'alreadySavedTokens', 'minimumShrinkTokens', 'netShrinkTokens', 'eligibleCandidates']) if (count(input[key])) row[key] = input[key];
    for (const key of ['stopReason', 'selectionGate']) {
      if (typeof input[key] === 'string' && /^[a-z][a-z-]{0,63}$/u.test(input[key])) row[key] = input[key];
    }
    for (const key of ['targetReached', 'archiveVerified']) if (typeof input[key] === 'boolean') row[key] = input[key];
    // No prompts, summaries, reasons or original text enter independent accounting.
    this.store.db.prepare('INSERT INTO context_events VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(row.id, access.owner, access.domain, access.mode ?? 'real', access.session, JSON.stringify(row));
    this.reportCache.clear();
    return row.id;
  }
  _rows(table, access, options = {}) {
    this.store._assert(access);
    const scope = options.scope ?? 'session';
    if (scope !== 'session' && access.admin !== true) throw new Error('Only authenticated owner management may aggregate usage');
    if (scope === 'session') this._scope(access);
    const clauses = ['owner=?', 'domain=?', 'mode=?'];
    const args = [access.owner, access.domain, access.mode ?? 'real'];
    if (scope === 'session') { clauses.push('session=?'); args.push(access.session); }
    else if (scope === 'workspace') {
      clauses.push("json_extract(data,'$.scope.project')=? AND json_extract(data,'$.scope.workspace')=?");
      args.push(access.project, access.workspace);
    }
    if (options.period && options.period !== 'all') {
      const now = options.now ?? Date.now();
      const since = options.period === 'today' ? new Date(new Date(now).toISOString().slice(0, 10)).valueOf()
        : now - (options.period === '7d' ? 7 : 30) * 86400000;
      clauses.push("json_extract(data,'$.at')>=?", "json_extract(data,'$.at')<=?");
      args.push(new Date(since).toISOString(), new Date(now).toISOString());
    }
    const rows = this.store.db.prepare(`SELECT data FROM ${table} WHERE ${clauses.join(' AND ')} ORDER BY rowid`).iterate(...args);
    const selected = row => this._selected(row, access, options);
    return (function* () { for (const row of rows) { const value = JSON.parse(row.data); if (selected(value)) yield value; } })();
  }
  *_samples(access, options, usageRows) {
    // A native terminal event can outlive the transport observer (reload/crash).
    // Join only its exact attempt identity; never infer settlement from elapsed time.
    // This is a read projection: historical comparisons and prices remain immutable.
    const settled = new Map();
    for (const row of usageRows) if (row.kind === 'main' && row.outcome !== 'pending' && row.attemptId) {
      const id = `sample-${hash([row.owner, row.domain, row.mode ?? 'real', row.scope.session, row.attemptId])}`;
      settled.set(id, row);
    }
    for (const sample of this._rows('context_samples', access, options)) {
      const row = settled.get(sample.id);
      if (sample.status !== 'pending' || !row || row.provider !== sample.provider || row.model !== sample.model
        || row.scope.project !== sample.scope.project || row.scope.workspace !== sample.scope.workspace) { yield sample; continue; }
      yield { ...sample, status: row.outcome === 'interrupted' ? 'cancelled' : row.outcome,
        usage: counters(row.usage), usageComplete: row.usageStatus === 'complete' && inspectUsage(row.usage, row).status === 'complete',
        settlementSource: Number.isSafeInteger(row.eventSeq) ? 'native-ledger' : 'transport-ledger' };
    }
  }
  _revision() {
    const row = this.store.db.prepare(`SELECT
      (SELECT COUNT(*) FROM usage_ledger)||':'||(SELECT COALESCE(MAX(rowid),0) FROM usage_ledger)||':'||
      (SELECT COUNT(*) FROM context_samples)||':'||(SELECT COALESCE(MAX(rowid),0) FROM context_samples)||':'||
      (SELECT COUNT(*) FROM context_events)||':'||(SELECT COALESCE(MAX(rowid),0) FROM context_events)||':'||
      (SELECT COUNT(*) FROM context_compressions)||':'||(SELECT COALESCE(MAX(rowid),0) FROM context_compressions) AS v`).get();
    return row.v;
  }
  report(access, options = {}) {
    const scope = options.scope ?? 'session';
    if (!['session', 'workspace', 'global'].includes(scope) || !['all', 'today', '7d', '30d'].includes(options.period ?? 'all')) throw new TypeError('Invalid analytics scope or period');
    if (scope !== 'session' && access.admin !== true) throw new Error('Only authenticated owner management may aggregate usage');
    if (scope === 'workspace' && (!access.workspace || !access.project)) throw new TypeError('Workspace requires a host session');
    const cacheKey = JSON.stringify([access.owner, access.domain, access.mode ?? 'real', access.project, access.workspace, access.session,
      scope, options.period ?? 'all', options.task ?? access.task ?? null]);
    const revision = this._revision();
    const hit = this.reportCache.get(cacheKey);
    if (hit && hit.revision === revision && Date.now() - hit.at <= this.reportCacheTtlMs) return hit.value;
    const value = this.store._snapshot(() => {
      const routes = new Map(), currentPrices = new Map();
      const routeKey = ({ provider, model }) => JSON.stringify([provider, model]);
      const resolveCurrentPrice = route => {
        const key = routeKey(route);
        if (!currentPrices.has(key)) currentPrices.set(key, this.resolvePrice(route.provider, route.model, access));
        return currentPrices.get(key);
      };
      const usageRows = this.usageLedger.scopedRows(access, { ...options, task: 'all' });
      const selectedTask = options.task ?? access.task ?? null;
      const selectedRows = selectedTask === 'all' ? usageRows : usageRows.filter(row => (row.task ?? null) === selectedTask);
      const sampleRows = [...this._samples(access, options, usageRows)];
      const requestMissing = { pending: 0, comparison: 0, usage: 0, price: 0 };
      const auxiliaryMissing = { pending: 0, usage: 0, price: 0 };
      const samples = [], compressions = [], timelineEvents = []; let requests = 0, unknownComparisons = 0, reducedTokens = 0, grossLow = 0, grossHigh = 0, unknownMoney = 0;
      const contextEvents = []; const contextOperations = { requests: 0, reads: 0, readTokens: 0, conflicts: 0, recoveries: 0, nudges: 0, folds: 0, foldBeforeTokens: 0, foldAfterTokens: 0 };
      const contextBlocks = { registered: 0, committed: 0, prepared: 0, review: 0 };
      for (const item of this.store.db.prepare("SELECT data FROM records WHERE kind='STATE' AND json_extract(data,'$.metadata.view')='context-block' AND mode=?").iterate(access.mode ?? 'real')) {
        const record = JSON.parse(item.data);
        if (!this._selected({ ...record, at: record.createdAt }, access, options)) continue;
        contextBlocks.registered++;
        if (record.status !== 'active') contextBlocks.review++;
        else if (record.metadata.state === 'committed') contextBlocks.committed++;
        else contextBlocks.prepared++;
      }
      for (const row of this._rows('context_events', access, options)) {
        if (row.kind === 'request') contextOperations.requests++;
        if (row.kind === 'guidance') contextOperations.nudges++;
        if (row.kind === 'read') { contextOperations.reads++; contextOperations.readTokens += row.tokens ?? 0; }
        if (row.kind === 'conflict') contextOperations.conflicts++;
        if (row.kind === 'recovery') contextOperations.recoveries += row.count ?? 0;
        if (row.kind === 'fold' && row.status === 'folded') { contextOperations.folds++; contextOperations.foldBeforeTokens += row.beforeTokens ?? 0; contextOperations.foldAfterTokens += row.tokens ?? 0; }
        contextEvents.push(row); if (contextEvents.length > 100) contextEvents.shift();
      }
      for (const row of sampleRows) {
        requests++;
        if (row.beforeTokens === null || row.status === 'pending') unknownComparisons++; else reducedTokens += row.reducedTokens;
        const range = row.status === 'pending' ? null : savingsRange(row);
        if (range) { grossLow += range.low; grossHigh += range.high; } else unknownMoney++;
        if (!range) requestMissing[row.status === 'pending' ? 'pending' : row.beforeTokens == null || !(row.afterTokens > 0) ? 'comparison'
          : row.usageComplete === false || inspectUsage(row.usage).status !== 'complete' ? 'usage' : 'price']++;
        if (range) timelineEvents.push({ at: row.at, low: range.low, high: range.high });
        samples.push({ ...row, savingsCny: range, observedInputTokens: row.usageComplete ? row.usage.inputTokens + (row.usage.cacheReadTokens ?? 0) + (row.usage.cacheWriteTokens ?? 0) : null });
        if (samples.length > 200) samples.shift();
      }
      let compressionCount = 0, committedCount = 0, committedReduction = 0, latestCommitted = null;
      let measuredCount = 0, estimatedValueCny = 0, valuedTokens = 0, valuedCount = 0, inferredCount = 0, currentPriceTokens = 0;
      let historicalEvidence;
      const committedCompactions = new Set();
      for (const row of this._rows('context_compressions', access, options)) {
        compressionCount++;
        if (row.status === 'committed') {
          // One native compaction is one reduction. A retried preparation or a
          // re-read receipt must not be summed as a second commit.
          if (row.compactionId && committedCompactions.has(row.compactionId)) { compressions.push(row); if (compressions.length > 100) compressions.shift(); continue; }
          if (row.compactionId) committedCompactions.add(row.compactionId);
          committedCount++;
          const reduced = count(row.beforeTokens) && count(row.afterTokens) ? row.beforeTokens - row.afterTokens : null;
          if (reduced !== null) {
            measuredCount++;
            committedReduction += Math.max(0, reduced);
          }
          if (reduced > 0) {
            const recordedRoute = row.inputQuote ?? (row.provider && row.model ? { provider: row.provider, model: row.model } : null);
            if (!recordedRoute && !historicalEvidence) {
              // A display period must not hide a conflicting route or quote in the same session.
              const all = { scope, period: 'all', task: 'all' };
              historicalEvidence = historicalInputEvidence(
                options.period && options.period !== 'all' ? this._rows('context_samples', access, all) : sampleRows,
                options.period && options.period !== 'all' ? this.usageLedger.scopedRows(access, all) : usageRows);
            }
            const evidence = recordedRoute ? null : historicalEvidence.get(sessionKey(row));
            const route = recordedRoute ?? evidence?.route;
            const historicalQuote = row.inputQuote ?? evidence?.quote;
            if (route) routes.set(routeKey(route), { provider: route.provider, model: route.model });
            const currentQuote = !historicalQuote && route
              ? ordinaryInputQuote(route.provider, route.model, resolveCurrentPrice(route)) : null;
            const quote = historicalQuote ?? currentQuote;
            if (quote) {
              estimatedValueCny += reduced * quote.input / 1e6 * quote.fxCny;
              valuedTokens += reduced;
              valuedCount++;
              if (currentQuote) currentPriceTokens += reduced;
              else if (!row.inputQuote) inferredCount++;
            }
          }
          if (!latestCommitted || row.at >= latestCommitted.at) latestCommitted = { at: row.at, beforeTokens: row.beforeTokens, afterTokens: row.afterTokens, reducedTokens: reduced };
        }
        compressions.push(row); if (compressions.length > 100) compressions.shift();
      }
      let spentCny = 0, pricedCalls = 0, overheadCny = 0, overheadCalls = 0, overheadUnknown = 0, subscriptionCalls = 0;
      const usage = (function* () {
        for (const row of usageRows) {
          const billing = row.outcome === 'pending' || row.usageStatus !== 'complete' ? null : billUsage(row.usage, row.priceSnapshot);
          if (billing?.complete) { spentCny += billing.cny; pricedCalls++; if (billing.equivalent) subscriptionCalls++; }
          if (row.kind === 'auxiliary') { overheadCalls++; if (billing?.complete) { overheadCny += billing.cny; timelineEvents.push({ at: row.at, low: -billing.cny, high: -billing.cny }); }
            else { overheadUnknown++; auxiliaryMissing[row.outcome === 'pending' ? 'pending' : row.usageStatus !== 'complete' ? 'usage' : 'price']++; } }
          if (row.provider && row.model) routes.set(JSON.stringify([row.provider, row.model]), { provider: row.provider, model: row.model });
          yield row;
        }
      })();
      const analytics = usageAnalytics(usage, sampleRows);
      const complete = requests > 0 && unknownMoney === 0 && overheadUnknown === 0
        && analytics.callCount > 0 && pricedCalls === analytics.callCount;
      let cumulativeLow = 0, cumulativeHigh = 0;
      const moneyTimeline = complete ? timelineEvents.sort((a, b) => a.at.localeCompare(b.at)).map(event => {
        cumulativeLow += event.low; cumulativeHigh += event.high;
        return { at: event.at, low: cumulativeLow, high: cumulativeHigh };
      }).slice(-200) : [];
      for (const row of [...samples, ...this.prices(access).filter(row => !row.reset)]) if (row.provider && row.model) routes.set(JSON.stringify([row.provider, row.model]), { provider: row.provider, model: row.model });
      return { schemaVersion: 1, units: { comparison: 'hostInputEstimate', provider: 'providerUsage', archive: 'utf8-bytes' },
        cache: this.usageLedger.cacheReport(access, {}, selectedRows), selectedCache: this.usageLedger.cacheReport(access, { ...options, task: 'all' }, usageRows),
        contextBlocks, contextEvents, contextOperations, scope: { level: scope, session: scope === 'session' ? access.session : null, workspace: scope === 'workspace' ? access.workspace : null, period: options.period ?? 'all' }, analytics, catalog: this.catalog.status(), contextMode: this.store.settings?.contextMode, requests, comparisonKnown: requests - unknownComparisons,
        unknownComparisons, reducedTokens: requests > unknownComparisons ? reducedTokens : null,
        baseline: 'same-requests-without-native-compaction', baselineLimit: 'Same observed request trajectory, original native messages restored in memory only. Not a comparison against host default compression or a causal task-cost experiment.',
        samples, samplesLimit: 200, moneyTimeline, compressionCount, committedCount, compressions, compressionsLimit: 100,
        compressionEffect: { committedReduction: measuredCount ? committedReduction : null, measuredCount, latestCommitted,
          estimatedValueCny: valuedCount ? estimatedValueCny : null, valuedTokens, valuedCount, inferredCount, currentPriceTokens,
          units: 'hostInputEstimate', exact: false },
        money: { spentCny: pricedCalls ? spentCny : null, pricedCalls, totalCalls: analytics.callCount, unpricedCalls: analytics.callCount - pricedCalls,
          overheadCny: overheadCalls === 0 ? 0 : overheadUnknown === 0 ? overheadCny : null, overheadKnownCny: overheadCny, overheadCalls, overheadUnknown,
          grossKnownRangeCny: requests > unknownMoney ? { low: grossLow, high: grossHigh } : null,
          knownNetRangeCny: requests > unknownMoney || overheadCalls > overheadUnknown ? { low: grossLow - overheadCny, high: grossHigh - overheadCny } : null,
          coverage: { knownRequests: requests - unknownMoney, totalRequests: requests, requests: requestMissing,
            knownOverheadCalls: overheadCalls - overheadUnknown, totalOverheadCalls: overheadCalls, auxiliary: auxiliaryMissing },
          netRangeCny: complete ? { low: grossLow - overheadCny, high: grossHigh - overheadCny } : null, complete, unknownRequests: unknownMoney, subscriptionCalls,
          assumption: 'Uncompressed input priced between cache-read, fresh-input and cache-write rates. Input size calibrated by observed usage / current estimate. All observed auxiliary calls subtracted, including failures, retries and prewarming. Cache and behavior counterfactuals remain uncertain.' },
        routes: [...routes.values()].map(route => ({ ...route, price: resolveCurrentPrice(route) })), prices: this.prices(access).filter((price, index, all) => all.findLastIndex(other => other.provider === price.provider && other.model === price.model) === index && !price.reset),
        suppliesSupport: false, exactTokenizer: false };
    });
    this.reportCache.set(cacheKey, { revision, at: Date.now(), value });
    if (this.reportCache.size > 8) this.reportCache.delete(this.reportCache.keys().next().value);
    return value;
  }
}
