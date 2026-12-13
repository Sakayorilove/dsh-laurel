import { createHash } from 'node:crypto';
import { inspectUsage } from './usage-ledger.mjs';

/** Quality/configuration estimates schedule maintenance. Provider capacity is
 * a separate boundary and requires known capacity and complete measurement. */
export function requestAdmission(capacity, pressure, safetyReserve = 0) {
  const physical = capacity.physicalWindow, required = pressure.inputTokens + capacity.output;
  const confirmed = capacity.modelCapacityKnown === true && pressure.completeInputKnown === true
    && Number.isFinite(physical) && physical > 0;
  return { total: required + safetyReserve, required, refused: confirmed && required > physical,
    uncertain: !confirmed, maintenanceExceeded: required + safetyReserve > capacity.window,
    limitKind: confirmed ? 'provider-capacity' : 'unverified-estimate' };
}

/** rc.3 host pressure estimates are distinct from UTF-8 bounds and provider usage. */
export function requestUnits(options, meter, llm) {
  const text = JSON.stringify({ system: options.system ?? '', tools: options.tools ?? [], messages: options.messages ?? [] });
  return { byteBound: Buffer.byteLength(text, 'utf8') + 16, hostInputEstimate: estimateRequest(options, meter, llm),
    providerUsage: null, byteBoundExactTokenizer: false, boundary: 'llm-options-projection' };
}

/** Match rc.3 token-meter's public request-pressure contract, not UTF-8 storage bytes. */
function messageTokens(message, meter) {
  if (typeof meter?.estimateMessage === 'function') return meter.estimateMessage(message);
  const content = Array.isArray(message.content) ? message.content : [{ type: 'text', text: String(message.content ?? '') }];
  if (message.role === 'system') return content.length ? Math.ceil(content.reduce((sum, block) => sum + (block.type === 'text' ? block.text.length : JSON.stringify(block).length), 0) / 4) + 4 : 0;
  return 4 + content.reduce((sum, block) => {
    if (block.type === 'text' || block.type === 'reasoning') return sum + Math.ceil(block.text.length / 4) + 4;
    if (block.type === 'tool-call') return sum + Math.ceil(block.name.length / 4) + Math.ceil(block.arguments.length / 4) + 4;
    const { offloaded, ...reference } = block;
    return sum + Math.ceil(JSON.stringify(block.type === 'image' ? reference : block).length / 4) + 4;
  }, 0);
}

export function requestPrices(options, meter, llm) {
  const messages = options.messages ?? [];
  const prices = messages.map(message => messageTokens(message, meter));
  const images = messages.flatMap((message, index) => (message.content ?? []).filter(block => block.type === 'image').map(block => ({ index, block })));
  const pricing = images.length ? llm?.imageRequestPricing?.(options.provider, options.model) : undefined;
  const imagePrices = pricing?.priceImages(images.map(item => item.block));
  if (imagePrices && imagePrices.length !== images.length) throw new Error('Request image pricing must cover every occurrence');
  for (const [index, item] of images.entries()) if (imagePrices) {
    const price = imagePrices[index];
    if (!Number.isFinite(price.visualTokens) || price.visualTokens < 0 || typeof price.text !== 'string') throw new Error('Invalid request image price');
    prices[item.index] -= messageTokens({ role: 'user', content: [item.block] }, meter) - 4;
    prices[item.index] += price.visualTokens + messageTokens({ role: 'user', content: [{ type: 'text', text: price.text }] }, meter) - 4;
  }
  if (typeof llm?.fileRequestText === 'function') for (const [index, message] of messages.entries()) for (const block of message.content ?? []) if (block.type === 'file') {
    prices[index] -= messageTokens({ role: 'user', content: [block] }, meter) - 4;
    prices[index] += messageTokens({ role: 'user', content: [{ type: 'text', text: llm.fileRequestText(block.attachment) }] }, meter) - 4;
  }
  const system = options.system ? Math.ceil(options.system.length / 4) + 4 : 0;
  const tools = options.tools?.length ? Math.ceil(JSON.stringify(options.tools).length / 4) + 4 : 0;
  return { messages: prices, system, tools, total: prices.reduce((sum, tokens) => sum + tokens, 0) + system + tools };
}

/** Heuristic fallback for hosts without token-meter, retaining route-owned image/file pricing. */
export function estimateRequest(options, meter, llm) { return requestPrices(options, meter, llm).total; }

/** Use observed tokenizer density for maintenance planning on the same route.
 * This estimate does not decide whether the provider can accept a request. */
export class ProjectedInputPressure {
  #observed = new WeakMap();

  observe(session, { provider, model, projectionKey }, estimate, input) {
    if (!Number.isSafeInteger(estimate) || estimate < 4096 || !Number.isSafeInteger(input) || input <= 0) return;
    const prior = this.#observed.get(session);
    const ratios = prior?.provider === provider && prior.model === model && prior.projectionKey === projectionKey ? prior.ratios.slice(-2) : [];
    ratios.push(input / estimate);
    this.#observed.set(session, { provider, model, projectionKey, ratios });
  }

  estimate(session, { provider, model, projectionKey }, tokens) {
    const row = this.#observed.get(session);
    if (!row || row.provider !== provider || row.model !== model || row.projectionKey !== projectionKey) return tokens;
    return Math.ceil(tokens * Math.max(1, ...row.ratios));
  }
}

function envelope(options, previous) {
  const config = {};
  for (const key of ['provider', 'model', 'reasoningEffort', 'temperature', 'maxTokens', 'stop']) if (options[key] !== undefined) config[key] = options[key];
  // Pre-step selection may omit defaults that the adapter already resolved for
  // this same route. Keep those marked defaults so native usage stays calibrated;
  // explicit values and route changes always take precedence.
  if (previous?.config.provider === config.provider && previous.config.model === config.model) {
    for (const key of ['reasoningEffort', 'temperature', 'maxTokens', 'stop']) {
      if (config[key] === undefined && previous.adapterDefaults?.[key] === true) config[key] = previous.config[key];
    }
  }
  const adapterDefaults = Object.fromEntries(Object.entries(previous?.adapterDefaults ?? {}).filter(([key]) => previous.config[key] === config[key]));
  return { config, ...(Object.keys(adapterDefaults).length ? { adapterDefaults } : {}), ...(options.tools?.length ? { tools: options.tools } : {}) };
}
const modelMessage = message => JSON.stringify({ role: message.role, content: message.content });

/**
 * Native measure already includes system, schemas, surface and calibrated usage.
 * Only request messages not present in that surface (and a one-shot system slot)
 * are additional pressure. Identity/source metadata never becomes model tokens.
 */
export function measureRequest(agent, options, meter, llm, historySnapshot) {
  const pricing = requestPrices(options, meter, llm), inputEstimate = pricing.total;
  // System prompt and tool schemas are the incompressible base of every request.
  // Keep them separate so the scheduler can check whether its target is reachable
  // at all instead of chasing a number below the fixed floor.
  const fixedTokens = pricing.system + pricing.tools;
  if (!agent?.session || typeof meter?.measure !== 'function') return { inputTokens: inputEstimate, inputEstimate, fixedTokens, nativeMeasurement: null, estimator: 'host-compatible-heuristic', completeInputKnown: false };
  const measurement = meter.measure(agent.session, envelope(options, agent.session.requestHeader?.()));
  const history = historySnapshot ?? agent.session.deriveMessages();
  const messages = options.messages ?? [];
  if (history.length <= messages.length && history.every((message, index) => message === messages[index])) {
    const additionalTokens = pricing.system + pricing.messages.slice(history.length).reduce((sum, tokens) => sum + tokens, 0);
    return { inputTokens: measurement.totalTokens + additionalTokens, inputEstimate, fixedTokens, nativeMeasurement: measurement.totalTokens,
      additionalTokens, estimator: 'native-meter-plus-uncommitted-input', completeInputKnown: true };
  }
  const remaining = new Map();
  for (const message of history) { const key = modelMessage(message); remaining.set(key, (remaining.get(key) ?? 0) + 1); }
  let additionalTokens = pricing.system;
  for (const [index, message] of messages.entries()) {
    const key = modelMessage(message), count = remaining.get(key) ?? 0;
    if (count) remaining.set(key, count - 1);
    else additionalTokens += pricing.messages[index];
  }
  return { inputTokens: measurement.totalTokens + additionalTokens, inputEstimate, fixedTokens, nativeMeasurement: measurement.totalTokens,
    additionalTokens, estimator: 'native-meter-plus-uncommitted-input', completeInputKnown: true };
}

/** Disjoint request-input estimates. Replayed history counts on every request; no body is stored. */
export function requestBreakdown(options, meter, llm) {
  const measured = requestPrices(options, meter, llm);
  const parts = { system: measured.system, toolDefinitions: measured.tools, user: 0, assistant: 0, toolResults: 0, memory: 0, guidance: 0, checkpoint: 0, other: 0 };
  const tools = new Map(), callNames = new Map();
  for (const message of options.messages ?? []) for (const block of message.content ?? []) if (block.type === 'tool-call') callNames.set(block.id, block.name);
  for (const [index, message] of (options.messages ?? []).entries()) {
    const blocks = message.content ?? [], results = blocks.filter(block => block.type === 'tool-result');
    const source = message.source;
    const category = source?.kind === 'compact-checkpoint' || source?.kind === 'dsh-origin-stone' && source.form === 'block' ? 'checkpoint'
      : source?.kind === 'dsh-origin-stone-guidance' ? 'guidance'
      : source?.kind === 'dsh-origin-stone' ? 'memory'
      : message.role === 'tool' || results.length ? 'toolResults' : message.role === 'system' ? 'system' : ['user', 'assistant'].includes(message.role) ? message.role : 'other';
    const tokens = measured.messages[index]; parts[category] += tokens;
    if (category === 'toolResults') {
      // A mixed message cannot be allocated precisely to individual tool results.
      const names = message.role === 'tool' ? [callNames.get(message.toolCallId) || 'unattributed'] : [...new Set(results.map(block => block.name || callNames.get(block.callId) || callNames.get(block.id) || 'unattributed'))];
      const name = names.length === 1 && /^[a-zA-Z0-9_.:-]{1,100}$/.test(names[0]) ? names[0] : 'mixed-or-unattributed';
      const entry = tools.get(name) ?? { name, tokens: 0, occurrences: 0 }; entry.tokens += tokens; entry.occurrences += message.role === 'tool' ? 1 : results.length; tools.set(name, entry);
    }
  }
  return { parts, total: measured.total, toolResults: [...tools.values()], exact: false };
}

const budgetLabel = value => typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\x00-\x1f]/u.test(value);
const budgetCount = value => Number.isSafeInteger(value) && value >= 0;
const budgetMoney = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const budgetRoute = route => budgetLabel(route?.provider) && budgetLabel(route?.model) ? JSON.stringify([route.provider, route.model]) : null;

// Only 'soft' exists. A 'hard' bound would need a provable token ceiling, and the
// input side is a heuristic estimate, so accepting 'hard' here would launder an
// estimate into a guarantee. Unknown bound kinds are refused.
const BOUND_KINDS = new Set(['soft']);

/** Run-wide durable dispatch authority. All physical calls share the same run.
 * A reservation is a reserved amount, never an estimate of realized spend, and it
 * is always labelled 'soft' because the input side is a heuristic estimate: maxCny
 * is a soft budget, not a guaranteed ceiling. The snapshot says so in words instead
 * of implying a guarantee. Unknown settlement closes the run; restarting cannot
 * release pending reservations.
 *
 * A run resumed in a new process continues the SAME ledger: the ledger identity is
 * the owner authorization when one is supplied, and the run ids that share it are
 * recorded, so a retry cannot mint a fresh allowance. */
export class PersistentRequestBudget {
  constructor(store, { runId, maxRequests, maxTokens, maxCny, authorizationId = null }, access) {
    store._assert(access);
    if (access.admin !== true) throw new Error('Owner management required for budget authority');
    if (!budgetLabel(runId) || !budgetCount(maxRequests) || maxRequests < 1 || maxRequests > 100000
      || !budgetCount(maxTokens) || !budgetMoney(maxCny)) throw new TypeError('Invalid immutable run budget');
    if (authorizationId !== null && !budgetLabel(authorizationId)) throw new TypeError('Invalid run authorization id');
    this.store = store; this.access = { ...access };
    this.runId = runId; this.authorizationId = authorizationId;
    // An authorization, when present, is the budget identity: every process that
    // resumes it reads and writes the same row. Without one, the run id is the
    // identity, which is the pre-existing behaviour.
    this.id = createHash('sha256').update(JSON.stringify([access.owner, access.domain, access.mode ?? 'real',
      authorizationId === null ? ['run', runId] : ['authorization', authorizationId]])).digest('hex');
    const limits = { maxRequests, maxTokens, maxCny };
    store.db.exec('CREATE TABLE IF NOT EXISTS request_budgets(id TEXT PRIMARY KEY, data TEXT NOT NULL)');
    store._transaction(() => {
      const existing = store.db.prepare('SELECT data FROM request_budgets WHERE id=?').get(this.id);
      if (existing) {
        const data = JSON.parse(existing.data);
        const prior = data.limits ?? {};
        if (prior.maxRequests !== limits.maxRequests || prior.maxTokens !== limits.maxTokens || prior.maxCny !== limits.maxCny) {
          throw new Error('Run budget limits are immutable');
        }
        if ((data.authorizationId ?? null) !== authorizationId) throw new Error('Run budget authorization is immutable');
        if (!Array.isArray(data.runIds)) data.runIds = [];
        if (!data.runIds.includes(runId)) data.runIds.push(runId);
        store.db.prepare('UPDATE request_budgets SET data=? WHERE id=?').run(JSON.stringify(data), this.id);
      } else store.db.prepare('INSERT INTO request_budgets VALUES(?,?)').run(this.id, JSON.stringify({ limits, authorizationId, runIds: [runId],
        attempts: [], blockedRoutes: [], stopped: null }));
    });
  }
  _change(fn) {
    this.store._assert(this.access);
    return this.store._transaction(() => {
      const state = JSON.parse(this.store.db.prepare('SELECT data FROM request_budgets WHERE id=?').get(this.id).data);
      const result = fn(state);
      this.store.db.prepare('UPDATE request_budgets SET data=? WHERE id=?').run(JSON.stringify(state), this.id);
      return result;
    });
  }
  reserve({ attemptId, projectedTokens, projectedCny, route, bound = 'soft', boundBasis = null }) {
    const routeKey = budgetRoute(route);
    // projectedCny === null is refused here, never treated as zero: an unknown price
    // must not become a free reservation.
    if (!budgetLabel(attemptId) || !budgetCount(projectedTokens) || !budgetMoney(projectedCny) || !routeKey) return { allowed: false, reason: 'unknown-reservation', attemptId };
    if (!BOUND_KINDS.has(bound)) return { allowed: false, reason: 'invalid-bound', attemptId };
    const reserveTokens = projectedTokens;
    const reserveCny = projectedCny;
    return this._change(state => {
      const deny = reason => ({ allowed: false, reason, attemptId });
      if (state.stopped) return deny(state.stopped);
      if (state.blockedRoutes.includes(routeKey)) return deny('route-stopped');
      if (state.attempts.some(row => row.attemptId === attemptId)) return deny('duplicate-attempt');
      if (state.attempts.length >= state.limits.maxRequests) return deny('request-limit');
      const tokens = state.attempts.reduce((sum, row) => sum + (row.tokens ?? row.reservedTokens ?? row.projectedTokens), reserveTokens);
      const cny = state.attempts.reduce((sum, row) => sum + (row.cost ?? row.reservedCny ?? row.projectedCny), reserveCny);
      if (!Number.isSafeInteger(tokens) || tokens > state.limits.maxTokens) return deny('token-limit');
      if (!Number.isFinite(cny) || cny > state.limits.maxCny) return deny('cost-limit');
      state.attempts.push({ attemptId, projectedTokens, projectedCny, bound, reservedTokens: reserveTokens, reservedCny: reserveCny,
        ...(budgetLabel(boundBasis) ? { boundBasis } : {}), route: routeKey, status: 'pending' });
      return { allowed: true, reason: 'reserved', attemptId, bound, reservedTokens: reserveTokens, reservedCny: reserveCny };
    });
  }
  settle({ attemptId, usage, cost, errorCode }) {
    return this._change(state => {
      const row = state.attempts.find(row => row.attemptId === attemptId);
      if (!row || row.status !== 'pending') return { settled: false, stopped: !!state.stopped, reason: row ? 'already-settled' : 'unknown-attempt' };
      row.status = 'settled';
      const terminal = /^(?:402|401|403|QUOTA|AUTH|AUTHENTICATION|UNAUTHORIZED|FORBIDDEN|INSUFFICIENT_QUOTA|PAYMENT_REQUIRED)(?:$|[_:-])/iu.test(String(errorCode ?? ''));
      if (terminal && !state.blockedRoutes.includes(row.route)) state.blockedRoutes.push(row.route);
      const checked = inspectUsage(usage);
      if (checked.status !== 'complete' || !budgetMoney(cost)) state.stopped = 'unknown-settlement';
      else {
        row.tokens = checked.usage.totalTokens; row.cost = cost;
        const reservedTokens = row.reservedTokens ?? row.projectedTokens;
        const reservedCny = row.reservedCny ?? row.projectedCny;
        if (row.tokens > reservedTokens || cost > reservedCny) state.stopped = 'reservation-exceeded';
      }
      return { settled: true, stopped: !!state.stopped || terminal, reason: state.stopped ?? (terminal ? 'route-stopped' : 'settled') };
    });
  }
  snapshot() {
    this.store._assert(this.access);
    const state = JSON.parse(this.store.db.prepare('SELECT data FROM request_budgets WHERE id=?').get(this.id).data);
    // Whether the run-wide money ceiling is actually a ceiling is a property of the
    // rows, not of the configuration: one heuristic row is enough to lose it.
    const rows = state.attempts ?? [];
    return { ...state, runId: this.runId, authorizationId: this.authorizationId,
      bounds: { soft: rows.length, hard: 0 },
      ceiling: { allRequestsHard: false, guaranteedCny: null, guaranteedTokens: null,
        reservedCny: rows.reduce((sum, row) => sum + (row.reservedCny ?? row.projectedCny), 0),
        limitation: 'Every reservation is a heuristic input estimate, so maxCny is a soft budget: actual spend can exceed the reserved total. No hard ceiling is claimed.' } };
  }
}
