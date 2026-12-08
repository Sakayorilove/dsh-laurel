import { createHash } from 'node:crypto';
import { permits, validateScope, StoneError } from './policy.mjs';
import { observationMetadata } from './request-observation.mjs';
import { assessCache } from './cache-admission.mjs';
import { summaryIssues } from './auxiliary-result.mjs';

const TOKEN_FIELDS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens', 'totalTokens'];
const requestTiming = input => Object.fromEntries(['elapsedMs', 'firstTextMs', 'firstToolCallMs']
  .filter(key => Number.isFinite(input?.[key]) && input[key] >= 0).map(key => [key, input[key]]));
const OUTCOMES = ['pending', 'succeeded', 'failed', 'cancelled', 'interrupted'];
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const label = value => typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[\x00-\x1f]/u.test(value) ? value : null;
const counter = value => Number.isSafeInteger(value) && value >= 0;

/** Only finite observations and fixed enums cross the durable diagnostic boundary. */
function auxiliaryDiagnostics(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const result = {};
  for (const [key, allowed] of Object.entries({
    reasoningEffort: ['off', 'minimal', 'low', 'high', 'max', 'other', 'adapter-default'],
    format: ['prompt-json', 'tool-json'], finishKind: ['missing', 'stop', 'max-tokens', 'tool-calls', 'error', 'aborted', 'other'],
    failureCode: ['output-limit', 'output-bytes-limit', 'incomplete', 'empty-text', 'invalid-json', 'invalid-object', 'transport-error', 'cancelled', 'timeout'],
    abortSource: ['runtime-disposed', 'auxiliary-disabled', 'request-timeout', 'context-deadline', 'provider-timeout', 'ownership-changed', 'caller', 'transport'],
    cachedPreparation: ['no-snapshot', 'expired', 'surface-changed', 'settings-changed', 'route-changed',
      'source-not-in-snapshot', 'host-prefix-changed', 'reused-prefix', 'over-budget', 'snapshot-stale', 'preparation-error'],
    validationStage: ['stream', 'json', 'schema', 'completed'], validationIssue: summaryIssues
  })) if (allowed.includes(input[key])) result[key] = input[key];
  if (counter(input.visibleTextBytes)) result.visibleTextBytes = input.visibleTextBytes;
  if (counter(input.outputByteLimit)) result.outputByteLimit = input.outputByteLimit;
  for (const key of ['visibleBudgetTokens', 'transportMaxTokens']) if (counter(input[key])) result[key] = input[key];
  if (typeof input.reasoningObserved === 'boolean') result.reasoningObserved = input.reasoningObserved;
  return Object.keys(result).length ? result : undefined;
}

/** Counts only visible output bytes and a reasoning-presence flag; no text retained. */
export class UsageOutputObserver {
  constructor() { this.blocks = new Map(); this.reasoningObserved = false; }
  observe(chunk) {
    const index = chunk.index ?? 0, row = this.blocks.get(index) ?? { text: 0, arguments: 0 };
    const bytes = value => typeof value === 'string' ? Buffer.byteLength(value) : 0;
    if (chunk.type === 'text-delta') row.text += bytes(chunk.text);
    if (chunk.type === 'tool-call-delta') row.arguments += bytes(chunk.argumentsDelta);
    if (chunk.type === 'reasoning-delta' && bytes(chunk.text)) this.reasoningObserved = true;
    if (chunk.type === 'block-end') {
      const block = chunk.block;
      if (block?.type === 'text') row.text = Math.max(row.text, bytes(block.text));
      if (block?.type === 'tool-call') row.arguments = Math.max(row.arguments, bytes(block.arguments));
      if (block?.type === 'reasoning' && bytes(block.text)) this.reasoningObserved = true;
    }
    this.blocks.set(index, row);
  }
  diagnostics() { return { visibleTextBytes: [...this.blocks.values()].reduce((n,b) => n+b.text+b.arguments,0), reasoningObserved: this.reasoningObserved }; }
}

/** Accounting values are observations, never source text or semantic evidence. */
export function inspectUsage(input, evidence = {}) {
  if (input === undefined || input === null) return { usage: {}, status: 'missing' };
  if (typeof input !== 'object' || Array.isArray(input)) return { usage: {}, status: 'invalid' };
  const usage = {};
  let invalid = false;
  for (const field of TOKEN_FIELDS) if (Object.hasOwn(input, field)) {
    if (counter(input[field])) usage[field] = input[field]; else invalid = true;
  }
  if (invalid) return { usage, status: 'invalid' };
  if (!counter(usage.inputTokens) || !counter(usage.outputTokens)) return { usage, status: 'partial' };
  const knownParts = usage.inputTokens + usage.outputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0);
  if (!Number.isSafeInteger(knownParts) || usage.reasoningTokens > usage.outputTokens
    || usage.totalTokens !== undefined && usage.totalTokens !== knownParts) return { usage, status: 'inconsistent' };
  // A numerically valid adapter placeholder cannot certify free inference when
  // the same physical call returned output. Preserve counters, withhold billing.
  if (usage.totalTokens === 0 && (evidence.diagnostics?.visibleTextBytes > 0 || evidence.diagnostics?.reasoningObserved === true)) {
    return { usage, status: 'inconsistent', reason: 'zero-usage-with-observed-output' };
  }
  if(knownParts===0 && ['failed','cancelled','interrupted'].includes(evidence.outcome??evidence.status))
    return {usage,status:'partial',reason:'zero-usage-on-unsuccessful-attempt'};
  // Optional cache fields stay absent. A matching authoritative total closes accounting,
  // but does not turn an omitted provider field into a reported zero counter.
  return { usage, status: counter(usage.totalTokens) ? 'complete' : 'partial' };
}

function summarize(rows) {
  const tokens = Object.fromEntries(TOKEN_FIELDS.map(field => {
    const known = rows.filter(row => counter(row.usage[field]));
    const reported = known.reduce((sum, row) => sum + row.usage[field], 0);
    return [field, { reported: known.length ? reported : null, knownCalls: known.length, unknownCalls: rows.length - known.length }];
  }));
  const completeCalls = rows.filter(row => row.usageStatus === 'complete' && row.outcome !== 'pending' && row.provider && row.model).length;
  const knownElapsed = rows.filter(row => Number.isFinite(row.elapsedMs));
  return { calls: rows.length, completeCalls, incompleteCalls: rows.length - completeCalls,
    complete: rows.length > 0 && completeCalls === rows.length, missingRouteCalls: rows.filter(row => !row.provider || !row.model).length,
    statusCounts: Object.fromEntries(['complete', 'partial', 'missing', 'invalid', 'inconsistent'].map(status => [status, rows.filter(row => row.usageStatus === status).length])),
    outcomes: Object.fromEntries(OUTCOMES.map(outcome => [outcome, rows.filter(row => row.outcome === outcome).length])),
    tokens, reportedTotalTokens: tokens.totalTokens.reported,
    elapsedMs: { reported: knownElapsed.length ? knownElapsed.reduce((sum, row) => sum + row.elapsedMs, 0) : null,
      knownCalls: knownElapsed.length, unknownCalls: rows.length - knownElapsed.length } };
}

/** Persistent minimal billing audit, deliberately outside records/search/source support. */
export class UsageLedger {
  constructor(store) {
    this.store = store;
    this.onWrite = null;
    store.db.exec(`CREATE TABLE IF NOT EXISTS usage_ledger (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, domain TEXT NOT NULL, mode TEXT NOT NULL, data TEXT NOT NULL
    ); CREATE INDEX IF NOT EXISTS usage_ledger_identity ON usage_ledger(owner,domain,mode);
    CREATE TABLE IF NOT EXISTS usage_requests(id TEXT PRIMARY KEY,owner TEXT NOT NULL,domain TEXT NOT NULL,mode TEXT NOT NULL,session TEXT NOT NULL,data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS usage_requests_session ON usage_requests(owner,domain,mode,session);
    CREATE INDEX IF NOT EXISTS usage_requests_pending ON usage_requests(owner,domain,mode,session)
      WHERE json_extract(data,'$.settledEventSeq') IS NULL;
    CREATE INDEX IF NOT EXISTS usage_ledger_session ON usage_ledger(owner,domain,mode,json_extract(data,'$.scope.session'));
    CREATE INDEX IF NOT EXISTS usage_ledger_at ON usage_ledger(owner,domain,mode,json_extract(data,'$.at'));`);
  }

  /** Closed stores are expected during host teardown; accounting must not raise. */
  get closed() { return this.store.closed === true; }

  /** Capture numeric request identity and the price available BEFORE transport begins. */
  startMain(session, input, access) {
    if (this.closed) return null;
    this.store._assert(access);
    if (session?.id !== access.session || !label(input.id) || !label(input.provider) || !label(input.model)) throw new StoneError('INVALID_INPUT', 'Trusted request identity required');
    const scope = validateScope({ level: 'session', project: access.project, workspace: access.workspace, session: access.session }, access);
    let step;
    for (let seq = (session.seq ?? 0) - 1; seq >= 0; seq--) {
      const event = session.eventAt?.(seq);
      if (event?.type === 'step/start') { step = event.data; break; }
    }
    const at = Date.now();
    const row = { id: input.id, owner: access.owner, domain: access.domain, mode: access.mode ?? 'real',
      task: label(access.task), scope, provider: input.provider, model: input.model, at,
      ...(observationMetadata(input.observation) ? { observation: observationMetadata(input.observation) } : {}),
      startSeq: session.seq ?? 0, turn: step?.turn ?? null, step: step?.step ?? null,
      priceSnapshot: this.pricing?.resolvePrice(input.provider, input.model, access, at) ?? null };
    this.store.db.prepare('INSERT INTO usage_requests VALUES(?,?,?,?,?,?)').run(row.id, access.owner, access.domain, access.mode ?? 'real', access.session, JSON.stringify(row));
    this.onWrite?.();
    return row;
  }

  lastSuccessfulMainAttempt(access) {
    if (this.closed) return null;
    this.store._assert(access);
    return this.store.db.prepare(`SELECT id FROM usage_requests
      WHERE owner=? AND domain=? AND mode=? AND session=?
      AND json_extract(data,'$.scope.project') IS ? AND json_extract(data,'$.scope.workspace') IS ?
      AND json_extract(data,'$.transport.outcome')='succeeded' ORDER BY rowid DESC LIMIT 1`)
      .get(access.owner, access.domain, access.mode ?? 'real', access.session, access.project ?? null, access.workspace ?? null)?.id ?? null;
  }

  _record(input, access, onRecorded = () => {}) {
    if (this.closed) return { recorded: false, id: null };
    this.store._assert(access);
    if (!['main', 'auxiliary'].includes(input.kind) || !label(input.key) || !OUTCOMES.includes(input.outcome)) throw new StoneError('INVALID_INPUT', 'Invalid accounting identity or settlement.');
    const scope = validateScope({ level: 'session', project: access.project, workspace: access.workspace, session: access.session }, access);
    const id = `usage-${hash({ owner: access.owner, domain: access.domain, mode: access.mode ?? 'real', kind: input.kind, key: input.key })}`;
    const diagnostics = auxiliaryDiagnostics(input.diagnostics);
    const checked = inspectUsage(input.usage, { diagnostics, outcome:input.outcome });
    const priceSnapshot = Object.hasOwn(input, 'priceSnapshot') ? input.priceSnapshot
      : this.pricing?.resolvePrice(input.provider, input.model, access, input.priceAt ?? input.time ?? Date.now()) ?? null;
    const row = { priceSnapshot, id, owner: access.owner, domain: access.domain, mode: access.mode ?? 'real', scope,
      ...(label(access.task) ? { task: access.task } : {}), attemptId: label(input.attemptId) ?? input.key, kind: input.kind, purpose: label(input.purpose) ?? (input.kind === 'main' ? 'main' : 'unknown'),
      provider: label(input.provider), model: label(input.model), outcome: input.outcome,
      usage: checked.usage, usageStatus: checked.status, providerUsage: checked.reason ? inspectUsage(input.usage).status : checked.status,
      ...(input.purpose === 'origin-stone-summary' && typeof input.preparationId === 'string' && /^[a-f0-9]{64}$/u.test(input.preparationId)
        ? { preparationId: input.preparationId } : {}),
      ...(checked.reason ? { usageStatusReason: checked.reason } : {}),
      ...(observationMetadata(input.observation) ? { observation: observationMetadata(input.observation) } : {}),
      ...(diagnostics ? { diagnostics } : {}),
      ...(counter(input.eventSeq) ? { eventSeq: input.eventSeq } : {}),
      ...requestTiming(input),
      at: counter(input.time) && Number.isFinite(new Date(input.time).getTime()) ? new Date(input.time).toISOString() : new Date().toISOString(), suppliesSupport: false };
    return this.store._transaction(() => {
      const previous = this.store.db.prepare('SELECT data FROM usage_ledger WHERE id=?').get(id);
      if (previous) {
        const before = JSON.parse(previous.data);
        if (JSON.stringify(before.scope) !== JSON.stringify(scope) || before.purpose !== row.purpose || before.provider !== row.provider || before.model !== row.model) throw new StoneError('ACCESS_DENIED', 'An accounting identity cannot be moved to another scope or route.');
        if (before.outcome !== 'pending' || input.outcome === 'pending') return { recorded: false, id };
        const settled = { ...row, task: before.task ?? null, attemptId: before.attemptId ?? row.attemptId, at: before.at, priceSnapshot: before.priceSnapshot ?? null };
        if (before.preparationId) settled.preparationId = before.preparationId;
        this.store.db.prepare('UPDATE usage_ledger SET data=? WHERE id=?').run(JSON.stringify(settled), id);
      } else this.store.db.prepare('INSERT INTO usage_ledger(id,owner,domain,mode,data) VALUES (?,?,?,?,?)').run(id, row.owner, row.domain, row.mode, JSON.stringify(row));
      this.onWrite?.();
      onRecorded();
      return { recorded: true, id };
    });
  }

  recordMain(session, event, access) {
    if (!['assistant/message', 'assistant/attempt'].includes(event?.type)) return null;
    if (!session || session.id !== access.session || !counter(event.seq)) throw new StoneError('INVALID_INPUT', 'Accounting needs a trusted session and original event sequence.');
    let usage = event.data?.usage;
    if (event.type === 'assistant/attempt') usage = event.data?.stream?.findLast(record => record?.type === 'chunk' && record.chunk?.type === 'usage')?.chunk.usage;
    let route = event.data?.message?.source, priceAt = event.time;
    // A request/header is a configuration change, not the start of every request.
    for (let seq = event.seq - 1; seq >= 0; seq--) {
      const previous = session.eventAt?.(seq);
      if (previous?.type === 'step/start') { priceAt = previous.time; break; }
    }
    if (!route?.provider || !route?.model) for (let seq = event.seq - 1; seq >= 0; seq--) {
      const previous = session.eventAt?.(seq);
      if (previous?.type === 'request/header') { route = previous.data?.header?.config; break; }
    }
    const terminal = event.data?.stream?.findLast(record => record?.type === 'chunk' && record.chunk?.type === 'finish')?.chunk.reason?.kind;
    this.store._assert(access);
    const receipt = this.store.db.prepare(`SELECT data FROM usage_requests WHERE owner=? AND domain=? AND mode=? AND session=?
      AND json_extract(data,'$.settledEventSeq') IS NULL AND json_extract(data,'$.startSeq')<=?
      AND json_extract(data,'$.turn') IS ? AND json_extract(data,'$.step') IS ?
      AND json_extract(data,'$.provider') IS ? AND json_extract(data,'$.model') IS ?
      AND json_extract(data,'$.scope.project') IS ? AND json_extract(data,'$.scope.workspace') IS ? ORDER BY rowid LIMIT 1`)
      .get(access.owner, access.domain, access.mode ?? 'real', access.session, event.seq, event.data?.turn ?? null, event.data?.step ?? null,
        route?.provider ?? null, route?.model ?? null, access.project ?? null, access.workspace ?? null);
    // When the route cannot be resolved from the session (no request/header), the route-qualified
    // lookup misses the row the transport already settled. Claim that row instead of appending a
    // duplicate, so one physical call is never counted twice.
    const transportRow = receipt || route?.provider || route?.model ? null : this.store.db.prepare(`SELECT data FROM usage_requests WHERE owner=? AND domain=? AND mode=? AND session=?
      AND json_extract(data,'$.settledEventSeq') IS NULL AND json_extract(data,'$.transportSettled')=1
      AND json_extract(data,'$.startSeq')<=?
      AND json_extract(data,'$.turn') IS ? AND json_extract(data,'$.step') IS ?
      AND json_extract(data,'$.scope.project') IS ? AND json_extract(data,'$.scope.workspace') IS ? ORDER BY rowid LIMIT 1`)
      .get(access.owner, access.domain, access.mode ?? 'real', access.session, event.seq,
        event.data?.turn ?? null, event.data?.step ?? null, access.project ?? null, access.workspace ?? null);
    const pending = (receipt ?? transportRow) ? JSON.parse((receipt ?? transportRow).data) : null;
    const observed = new UsageOutputObserver();
    if (event.data?.message?.content?.length) event.data.message.content.forEach((block,index) => observed.observe({type:'block-end',index,block}));
    else for (const item of event.data?.stream ?? []) if (item.type === 'chunk') observed.observe(item.chunk);
    const diagnostics = observed.diagnostics();
    diagnostics.visibleTextBytes = Math.max(diagnostics.visibleTextBytes, pending?.transport?.diagnostics?.visibleTextBytes ?? 0);
    diagnostics.reasoningObserved ||= pending?.transport?.diagnostics?.reasoningObserved === true;
    const time = counter(pending?.at) ? pending.at : event.time;
    const recorded = this._record({ key: hash({session:session.id,seq:event.seq}), kind: 'main', purpose: 'main', eventSeq: event.seq,
      time, priceAt, ...(pending ? { attemptId: pending.id, priceSnapshot: pending.priceSnapshot, observation: pending.observation, ...requestTiming(pending.transport) } : {}),
      usage: usage ?? pending?.transport?.usage, diagnostics, provider: route?.provider, model: route?.model,
      outcome: event.type === 'assistant/attempt' ? terminal === 'aborted' ? 'cancelled' : 'failed' : event.data?.interrupted ? 'interrupted' : 'succeeded' }, pending ? { ...access, task: pending.task ?? undefined } : access,
      () => { if (pending) this.store.db.prepare('UPDATE usage_requests SET data=? WHERE id=?').run(JSON.stringify({ ...pending, settledEventSeq: event.seq }), pending.id); });
    return recorded;
  }

  /** Preserve a terminal transport even when no native event is persisted. */
  settleMain(id, input, access) {
    if (this.closed) return false;
    this.store._assert(access);
    const stored = this.store.db.prepare('SELECT data FROM usage_requests WHERE id=? AND owner=? AND domain=? AND mode=? AND session=?')
      .get(id, access.owner, access.domain, access.mode ?? 'real', access.session);
    if (!stored) return false;
    const row = JSON.parse(stored.data);
    if (row.scope.project !== access.project || row.scope.workspace !== access.workspace || row.transport) return false;
    const diagnostics = auxiliaryDiagnostics(input.diagnostics);
    const checked = inspectUsage(input.usage, { diagnostics, outcome:input.outcome });
    row.transport = { outcome: OUTCOMES.includes(input.outcome) && input.outcome !== 'pending' ? input.outcome : 'failed',
      usage: checked.usage, usageStatus: checked.status, ...(diagnostics ? { diagnostics } : {}),
      ...(checked.reason ? { usageStatusReason: checked.reason } : {}),
      ...requestTiming(input) };
    // Mark this row as settled by the transport. Without the marker recordMain() could not
    // recognise the row it had just settled, so it appended a second row for the same physical
    // call and the report counted that call twice.
    row.transportSettled = true;
    this.store.db.prepare('UPDATE usage_requests SET data=? WHERE id=?').run(JSON.stringify(row), id);
    this.onWrite?.();
    return true;
  }

  recordAuxiliary({ id, purpose, provider, model, usage, outcome = 'succeeded', elapsedMs, diagnostics, observation, preparationId }, access) {
    if (!label(id)) throw new StoneError('INVALID_INPUT', 'Auxiliary accounting needs a stable request UUID.');
    return this._record({ key: id, kind: 'auxiliary', purpose, provider, model, usage, outcome, elapsedMs, diagnostics, observation, preparationId }, access);
  }

  rows(access, { aggregate = false, scope = 'all', period = 'all', task, now = Date.now() } = {}) {
    this.store._assert(access);
    if (aggregate && access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Owner management required for aggregate usage');
    const reader = this.store.scope.resolve(access);
    const clauses = ['owner=?', 'domain=?', 'mode=?'];
    const args = [access.owner, access.domain, access.mode ?? 'real'];
    if (scope === 'session') { clauses.push("json_extract(data,'$.scope.session')=?"); args.push(access.session); }
    else if (scope === 'workspace') {
      clauses.push("json_extract(data,'$.scope.project')=? AND json_extract(data,'$.scope.workspace')=?");
      args.push(access.project, access.workspace);
    }
    if (task !== undefined && task !== 'all') { clauses.push("json_extract(data,'$.task') IS ?"); args.push(task ?? null); }
    const since = period === 'all' ? null
      : period === 'today' ? Date.parse(new Date(now).toISOString().slice(0, 10))
        : now - (period === '7d' ? 7 : 30) * 86400000;
    if (since !== null) {
      clauses.push("json_extract(data,'$.at')>=?", "json_extract(data,'$.at')<=?");
      args.push(new Date(since).toISOString(), new Date(now).toISOString());
    }
    // Parse only the rows in the requested scope. The previous implementation read
    // and parsed the whole ledger and filtered afterwards, which made a session
    // report cost seconds on a mature vault.
    const rows = this.store.db.prepare(`SELECT data FROM usage_ledger WHERE ${clauses.join(' AND ')}`).all(...args)
      .map(row => JSON.parse(row.data));
    const pending = ['owner=?', 'domain=?', 'mode=?', "json_extract(data,'$.settledEventSeq') IS NULL"];
    const pendingArgs = [access.owner, access.domain, access.mode ?? 'real'];
    if (scope === 'session') { pending.push('session=?'); pendingArgs.push(access.session); }
    else if (scope === 'workspace') {
      pending.push("json_extract(data,'$.scope.project')=? AND json_extract(data,'$.scope.workspace')=?");
      pendingArgs.push(access.project, access.workspace);
    }
    if (task !== undefined && task !== 'all') { pending.push("json_extract(data,'$.task') IS ?"); pendingArgs.push(task ?? null); }
    if (since !== null) {
      // Pending requests store epoch milliseconds; settled ledger rows store ISO timestamps.
      pending.push("json_extract(data,'$.at')>=?", "json_extract(data,'$.at')<=?");
      pendingArgs.push(since, new Date(now).getTime());
    }
    for (const stored of this.store.db.prepare(`SELECT data FROM usage_requests WHERE ${pending.join(' AND ')}`).all(...pendingArgs)) {
      const row = JSON.parse(stored.data);
      rows.push({ id: `request-${row.id}`, owner: access.owner, domain: access.domain, mode: access.mode ?? 'real',
        scope: row.scope, task: row.task ?? null, attemptId: row.id, kind: 'main', purpose: 'main', provider: row.provider, model: row.model,
        at: new Date(row.at).toISOString(), priceSnapshot: row.priceSnapshot ?? null, observation: row.observation,
        outcome: 'pending', usage: {}, usageStatus: 'missing', ...row.transport, suppliesSupport: false });
    }
    return rows.filter(row => aggregate || permits(row, reader, this.store.owner, this.store.domain)).map(row => {
      // Apply the trust rule to old receipts as well, without migrating or
      // rewriting observations, and never promote a previously invalid row.
      const checked = inspectUsage(row.usage, row);
      return checked.reason ? { ...row, usageStatus: checked.status, usageStatusReason: checked.reason } : row;
    });
  }

  scopedRows(access, { scope = 'session', period = 'all', task = access.task ?? null, now = Date.now() } = {}) {
    if (!['session','workspace','global'].includes(scope) || !['all','today','7d','30d'].includes(period)) throw new TypeError('Invalid usage scope or period');
    if (scope !== 'session' && access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Owner management required for aggregate usage');
    return this.rows(access, { aggregate: scope !== 'session', scope, period, task, now });
  }

  cacheReport(access, options = {}, rows = null) {
    return assessCache(rows ?? this.scopedRows(access, options), { windowCalls: options.windowCalls ?? 20 });
  }

  report(access) {
    this.store._assert(access);
    return this.store._snapshot(() => {
      const rows = this.rows(access);
      const groups = new Map();
      for (const row of rows) { const key = JSON.stringify([row.provider, row.model]); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(row); }
      return { ...summarize(rows), byKind: Object.fromEntries(['main', 'auxiliary'].map(kind => [kind, summarize(rows.filter(row => row.kind === kind))])),
        byRoute: [...groups.values()].map(values => ({ provider: values[0].provider, model: values[0].model, ...summarize(values) })),
        auxiliaryDiagnostics: rows.filter(row => row.kind === 'auxiliary' && row.diagnostics).sort((a, b) => a.at.localeCompare(b.at)).slice(-20)
          .map(({ id, purpose, outcome, at, diagnostics, preparationId }) => ({ id, purpose, outcome, at, diagnostics, ...(preparationId ? { preparationId } : {}) })),
        cache: this.cacheReport(access),
        billingHistoryOnly: true, suppliesSupport: false, monetaryCost: null,
        boundary: 'Persisted provider-reported observations for the authorized scope, including failures. Missing usage is unknown. Original text can be corrected or erased without turning billing history into current factual support. Provider-internal hidden retries and money prices are not inferred.' };
    });
  }
}
