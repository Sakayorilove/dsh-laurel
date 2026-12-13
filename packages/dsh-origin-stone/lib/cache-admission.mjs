const count = value => Number.isSafeInteger(value) && value >= 0;
export const CACHE_TARGET = 0.95;
export const CACHE_FLOOR = 0.90;
const CACHE_SAMPLE_TTL_MS = 120000;

/** One rewrite keeps paying until the next one. `window` is how many further requests
 *  the caller is willing to credit with the shave; the default 1 preserves the old
 *  single-request reading for callers that have not measured their own rewrite window.
 *  Auxiliary cache hits still earn no credit. */
export function maintenancePayback({ before, saved, currentRate, projectedRate, price, auxiliaryPrice,
  summaryInput, summaryOutput, readbackInput, cold = false, window = 1 }) {
  const rates = [currentRate, projectedRate];
  const prices = [price, auxiliaryPrice];
  if (![before, saved, summaryInput, summaryOutput, readbackInput].every(count) || saved > before
    || !Number.isFinite(window) || window < 1
    || !rates.every(rate => Number.isFinite(rate) && rate >= 0 && rate <= 1)
    || !prices.every(row => row?.billingMode === 'metered' && row.fxCny > 0 && Number.isFinite(row.fxCny)
      && ['input', 'cacheRead', 'cacheWrite', 'output'].every(key => Number.isFinite(row[key]) && row[key] >= 0)))
    return { allowed: false, reason: 'summary-payback-unverified' };
  const main = Math.max(price.input, price.cacheWrite);
  const retained = Math.max(0, before - saved);
  // Only the RETAINED surface can lose a hit. What a commit removes is never sent
  // again, so it cannot be re-read at the miss price; charging it as a lost hit made a
  // deep compaction that sheds most of the surface price identically to a 256-token
  // shave, and no shave could ever clear it at a 50:1 miss/hit ratio.
  const lostHits = Math.max(0, Math.min(Math.ceil(before * currentRate - retained * projectedRate), retained));
  const avoidedInputPrice = cold ? Math.min(price.input, price.cacheWrite)
    : Math.min(price.input, price.cacheRead, price.cacheWrite);
  const savings = saved * avoidedInputPrice * price.fxCny * window;
  const coldAndReadback = (lostHits * Math.max(0, main - price.cacheRead) + readbackInput * main) * price.fxCny;
  const summary = (summaryInput * Math.max(auxiliaryPrice.input, auxiliaryPrice.cacheWrite)
    + summaryOutput * auxiliaryPrice.output) * auxiliaryPrice.fxCny;
  const cost = coldAndReadback + summary;
  const allowed = savings > cost;
  const requests = savings > 0 && Number.isFinite(cost / savings) ? Math.ceil(cost / savings) : null;
  return { allowed, requests, reason: allowed ? 'summary-payback-estimated' : 'summary-payback-insufficient' };
}

/** A route switch starts a fresh observation run. Unknown samples cannot vote. */
export class CacheMaintenanceSignal {
  constructor(now = Date.now) {
    this.now = now;
    this.sessions = new Map();
  }
  clear() { this.sessions.clear(); }
  get(key, route) {
    const state = this.sessions.get(key);
    if (state?.route !== route || this.now() - state.at > CACHE_SAMPLE_TTL_MS) return null;
    return state.prefix && this.now() - state.prefix.at > CACHE_SAMPLE_TTL_MS ? { ...state, prefix: null } : state;
  }
  invalidateChangedEnvelope(key, route, envelope) {
    const state = this.sessions.get(key);
    if (state?.route === route && state.envelope !== undefined && state.envelope !== envelope) this.sessions.delete(key);
  }
  observe(key, route, sample, envelope) {
    const prior = this.get(key, route);
    if (!sample?.input) {
      if (!prior) this.sessions.delete(key);
      else this.sessions.set(key, { ...prior, low: 0, high: 0, partialPrefix: null });
      return;
    }
    const rate = sample.read / sample.input;
    // The first reported observation can be a cold start.
    const low = prior && rate < CACHE_FLOOR ? prior.low + 1 : 0;
    const high = rate >= CACHE_TARGET ? (prior?.high ?? 0) + 1 : 0;
    const held = low >= 2 || (prior?.held === true && high < 2);
    this.sessions.delete(key);
    const at = this.now();
    const prefix = sample.prefix ? { ...sample.prefix, at, rate } : prior?.prefix;
    const partialPrefix = sample.partialPrefix ? { ...sample.partialPrefix, rate } : null;
    this.sessions.set(key, { route, at, rate, low, high, held, prefix, partialPrefix, envelope: envelope ?? prior?.envelope });
    if (this.sessions.size > 128) this.sessions.delete(this.sessions.keys().next().value);
  }
}

/** rc.3 input buckets are disjoint. An authoritative aggregate can close the
 * denominator without turning absent cache counters into reported zeros. */
export function cacheCall(row) {
  const usage = row.usage ?? {};
  if (row.outcome === 'pending' || ['invalid', 'inconsistent', 'missing'].includes(row.usageStatus)
    || !row.provider || !row.model || !count(usage.inputTokens) || !count(usage.cacheReadTokens)) return null;
  let input;
  if (count(usage.totalTokens) && count(usage.outputTokens)) input = usage.totalTokens - usage.outputTokens;
  else if (count(usage.cacheWriteTokens)) input = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  if (!count(input) || input < usage.inputTokens + usage.cacheReadTokens + (usage.cacheWriteTokens ?? 0)) return null;
  return { input, read: usage.cacheReadTokens };
}
function aggregate(rows) {
  let input = 0, read = 0, knownCalls = 0;
  for (const row of rows) { const usage = cacheCall(row); if (usage) { knownCalls++; input += usage.input; read += usage.read; } }
  const complete = rows.length > 0 && knownCalls === rows.length;
  const rate = complete && input > 0 ? read / input : null;
  return { calls: rows.length, knownCalls, unknownCalls: rows.length - knownCalls, complete,
    reportedInputTokens: knownCalls ? input : null, reportedCacheReadTokens: knownCalls ? read : null,
    rate, knownRate: input > 0 ? read / input : null,
    status: rate === null ? 'unknown' : rate < CACHE_FLOOR ? 'below-floor' : rate < CACHE_TARGET ? 'below-target' : 'target-met',
    pendingCalls: rows.filter(row => row.outcome === 'pending').length,
    failedCalls: rows.filter(row => ['failed', 'cancelled', 'interrupted'].includes(row.outcome)).length };
}
/** Complete task-to-date and fixed-window diagnostics use the same inclusive call set. */
export function assessCache(rows, { windowCalls = 20 } = {}) {
  rows = [...rows].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  const routes = new Map();
  for (const row of rows) { const key = JSON.stringify([row.provider, row.model]); if (!routes.has(key)) routes.set(key, []); routes.get(key).push(row); }
  const byRoute = [...routes.values()].map(values => ({ provider: values[0].provider, model: values[0].model, ...aggregate(values) }));
  const total = aggregate(rows);
  return { ...total, target: CACHE_TARGET, floor: CACHE_FLOOR, byRoute,
    routeGate: byRoute.length > 0 && byRoute.every(route => route.status === 'target-met') ? 'target-met'
      : byRoute.some(route => route.status === 'below-floor') ? 'below-floor' : byRoute.some(route => route.status === 'unknown') ? 'unknown' : 'below-target',
    byKind: Object.fromEntries(['main', 'auxiliary'].map(kind => [kind, aggregate(rows.filter(row => row.kind === kind))])),
    diagnosticWindow: { limit: windowCalls, ...aggregate(rows.slice(-windowCalls)) },
    basis: 'provider-reported-disjoint-input; all observed attempts including failures and pending; no wire/cache inference from prefix hashes',
    crossRouteAggregateOnly: byRoute.length > 1, promotionCertified: false };
}
/** Observation never certifies adoption. Enforce refuses unknown projected costs;
 * necessary window safety is allowed with an explicit cache conflict receipt. */
export function cacheAdmission({ mode = 'observe', report, hard = false, criticalState, projected, recoverCritical = false } = {}) {
  if (!['observe', 'enforce'].includes(mode)) throw new TypeError('Invalid cache admission mode');
  const qualityBlocked = ['recovery-required', 'unsatisfiable'].includes(criticalState);
  const actual = report?.routeGate ?? 'unknown';
  const projectedKnown = projected?.complete === true && Number.isFinite(projected.rate) && projected.rate >= 0 && projected.rate <= 1;
  const reason = qualityBlocked ? 'mandatory-context-unavailable' : actual !== 'target-met' ? `cache-${actual}`
    : !projectedKnown ? 'cache-budget-unknown' : projected.rate < CACHE_FLOOR ? 'projected-below-floor'
      : projected.rate < CACHE_TARGET ? 'projected-below-target' : 'cache-budget-within-target';
  const wouldBlock = reason !== 'cache-budget-within-target';
  // Only the native, source-validated compression path may repair this state.
  // Other optimizations and main-request admission remain quality blocked.
  const recovering = qualityBlocked && recoverCritical;
  return { mode, hard, reason, wouldBlock, allowed: qualityBlocked ? recovering : hard || mode === 'observe' || !wouldBlock,
    conflict: recovering || hard && wouldBlock && !qualityBlocked, target: CACHE_TARGET, floor: CACHE_FLOOR,
    actualStatus: actual, projectedRate: projectedKnown ? projected.rate : null, actualRate: report?.rate ?? null,
    evidence: projectedKnown ? 'budget-scenario-not-realized-gain' : 'unknown', promotionCertified: false };
}
