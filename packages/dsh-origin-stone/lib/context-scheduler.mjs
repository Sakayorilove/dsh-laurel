import { randomUUID } from 'node:crypto';
import { summaryIssues } from './auxiliary-result.mjs';
const localWork = row => ['working-tool-history', 'archived-context'].includes(row?.region?.kind);
const materialKey = row => JSON.stringify([row.epoch, row.material, ...(row.region?.kind === 'archived-context' ? ['original-index'] : [])]);

/** One serialized executor per trusted session. Requests never execute inside a tool call. */
export class ContextScheduler {
  constructor({ cooldownMs = 30000, maxFailures = 3, retryDelayMs = 120000, now = () => Date.now(), onReceipt = () => {}, loadState = () => null, saveState = () => {}, onPersistenceError = () => {} } = {}) {
    Object.assign(this, { cooldownMs, maxFailures, retryDelayMs, now, onReceipt, loadState, saveState, onPersistenceError }); this.sessions = new Map();
  }
  persist(key, state) {
    try { this.saveState(key, state); } catch (error) {
      if(!state.recoveryUnavailable)state.recoveryRetryAt=this.now()+this.retryDelayMs;
      state.recoveryUnavailable=true;
      this.onPersistenceError(error);
    }
  }
  state(key) {
    const current=this.sessions.get(key);
    if(current?.recoveryUnavailable && !current.running && this.now()>=(current.recoveryRetryAt??0)) {
      try {
        const saved=this.loadState(key);
        Object.assign(current,{failures:0,lastFailureCode:null,lastSurface:null,...saved,recoveryUnavailable:false});
        if(current.local)current.local={receipts:[],...current.local,noBenefit:current.noBenefit,key};
      } catch(error) {current.recoveryRetryAt=this.now()+this.retryDelayMs;this.onPersistenceError(error);}
    }
    if (this.sessions.size >= 500 && !this.sessions.has(key)) {
      const idle = [...this.sessions].find(([, state]) => !state.running && !state.pending);
      if (idle) this.sessions.delete(idle[0]);
    }
    if (!this.sessions.has(key)) {
      let saved;
      try { saved=this.loadState(key); } catch (error) {
        saved={recoveryUnavailable:true,recoveryRetryAt:this.now()+this.retryDelayMs};this.onPersistenceError(error);
      }
      const state={ pending: null, running: null, receipts: [], noBenefit: new Map(), failures: 0, lastAt: 0, lastSurface: null, retryGeneration: 0, recoveryProbes: 0, ...saved, key };
      if(state.local) state.local={receipts:[],...state.local,noBenefit:state.noBenefit,key};
      this.sessions.set(key,state);
    }
    return this.sessions.get(key);
  }
  /** Only an actual service replacement may reopen a missing-service circuit.
   * Polling, time passing and ordinary new turns do not grant fresh retries. */
  observeDependency(key, dependency) {
    const state = this.state(key);
    const changed = state.dependencySeen && state.dependency !== dependency;
    state.dependencySeen = true; state.dependency = dependency;
    if (!changed || state.running || typeof dependency?.compactRegion !== 'function') return false;
    let recovered = false;
    for (const lane of [state, state.local]) if (lane?.lastFailureCode === 'CONTEXT_NATIVE_SERVICE_UNAVAILABLE') {
      lane.failures = 0; lane.lastAt = 0; lane.lastFailureCode = null; lane.recoveryProbes = 0; lane.retryGeneration++;
      recovered = true;
    }
    return recovered;
  }
  receipt(state, row) {
    if (row.status === 'no-benefit') {
      state.noBenefit.set(materialKey(row), { id: row.id, at: row.at, status: row.status, code: row.code });
      // The budget regime is kept beside the verdict rather than inside it: the
      // entry shape is persisted and read back, and it must keep the shape it had.
      // A plain object, not a Map — the scheduler state is JSON-serialised, and a
      // Map would come back as an empty object and read as "no regime recorded".
      // Only a budget-limited verdict carries one; every other verdict is
      // material-scoped exactly as before.
      if (row.code === 'CONTEXT_FIXED_BUDGET_LIMITED' && row.condition !== undefined) {
        state.regime = state.regime || {}; state.regime[materialKey(row)] = row.condition;
      }
      this.trimVerdicts(state);
    }
    const previous = state.receipts.find(item => item.id === row.id);
    if (previous) Object.assign(previous, row); else state.receipts.push(row);
    if (state.receipts.length > 32) state.receipts.shift();
    this.onReceipt(row);
    if(state.key) this.persist(state.key,this.sessions.get(state.key));
    return { ...row };
  }
  /** Whether the same material is already known to be unprofitable.
   *
   *  A verdict names a reason. A *budget-limited* verdict also names the budget
   *  regime it was reached under, and only that kind of verdict is re-askable: it
   *  said "there was no room", which stops being true the moment there is room.
   *  An ordinary "this material does not shrink" verdict stays material-scoped
   *  exactly as before, so steady runs do not rescan. */
  trimVerdicts(state) {
    while (state.noBenefit.size > 256) {
      const oldest = state.noBenefit.keys().next().value;
      state.noBenefit.delete(oldest);
      if (state.regime) delete state.regime[oldest];
    }
  }
  isNoBenefit(key, request, code) {
    const state = this.state(key);
    const outcome = state.noBenefit.get(materialKey(request));
    if (!outcome) return false;
    if (code !== undefined && outcome.code !== code) return false;
    if (outcome.code === 'CONTEXT_FIXED_BUDGET_LIMITED' && request.condition !== undefined) {
      const recorded = state.regime ? state.regime[materialKey(request)] : undefined;
      if (recorded !== undefined && recorded !== request.condition) return false;
    }
    return true;
  }
  rememberNoBenefit(key, requests, code = 'CONTEXT_NO_NET_SHRINK') {
    const state = this.state(key);
    // Re-record when this pass reaches a different reason for the same material, or
    // when a budget-limited verdict now describes a different regime. Everything
    // else is idempotent, so a steady state yields one diagnostic, not one a step.
    const fresh = requests.filter(row => {
      const previous = state.noBenefit.get(materialKey(row));
      if (!previous) return true;
      // Only a budget-limited verdict is re-askable, and only when the recorded
      // regime differs. Anything else keeps the original "already known" contract,
      // so a different earlier code does not turn into a fresh diagnostic.
      if (code !== 'CONTEXT_FIXED_BUDGET_LIMITED' || row.condition === undefined) return false;
      if (previous.code !== code) return true;
      return (state.regime ? state.regime[materialKey(row)] : undefined) !== row.condition;
    });
    if (!fresh.length) return;
    // Selection already measured these exact originals with native framing.
    // Keep one diagnostic for the batch, not a fictitious native transaction.
    // The regime stays on the memo entry and off the receipt: the receipt shape is
    // part of what operators and tests already read.
    const head = { ...fresh[0] };
    delete head.condition;
    const receipt = { ...head, id: randomUUID(), at: new Date().toISOString(),
      status: 'no-benefit', trigger: 'selection', code, count: fresh.length };
    for (const row of fresh) {
      state.noBenefit.set(materialKey(row), { id: receipt.id, at: receipt.at, status: receipt.status, code });
      if (code === 'CONTEXT_FIXED_BUDGET_LIMITED' && row.condition !== undefined) {
        state.regime = state.regime || {}; state.regime[materialKey(row)] = row.condition;
      }
    }
    this.trimVerdicts(state);
    this.receipt(state, receipt);
  }
  observeRoute(key, retryKey) {
    const state = this.state(key);
    if (retryKey === undefined) return;
    if (state.retryKey !== undefined && state.retryKey !== retryKey) {
      state.failures = 0; state.recoveryProbes = 0; state.lastFailureCode = null; state.retryGeneration++; state.lastAt = 0;
    }
    state.retryKey = retryKey;
    if (state.pending) state.pending.retryKey = retryKey;
  }
  enqueue(key, request) {
    const state = this.state(key);
    const lane = localWork(request) ? state.local : state;
    const active = state.pending ?? state.running;
    if (active?.candidateId === request.candidateId && active.epoch === request.epoch) {
      const current = (lane?.receipts ?? state.receipts).findLast(row => row.id === active.id);
      const { promise, ...receipt } = current ?? active;
      return { ...receipt, duplicate: true };
    }
    const same = lane?.receipts.findLast(row => row.candidateId === request.candidateId && row.epoch === request.epoch && (row.retryGeneration ?? 0) === lane.retryGeneration
      && ['committed', 'no-benefit', 'circuit-open', 'stale-candidate'].includes(row.status));
    if (same && (same.code !== 'CONTEXT_FIXED_BUDGET_LIMITED' || this.isNoBenefit(key,request))) return { ...same, duplicate: true };
    if (state.pending || state.running) return { status: 'busy', requestId: state.pending?.id ?? state.running.id };
    const row = { ...request, retryGeneration: lane?.retryGeneration ?? 0, id: randomUUID(), status: 'queued', at: new Date().toISOString() };
    state.pending = row; return this.receipt(state, row);
  }
  async drain(key, fallback, execute, { preferLocal = false, failedRequestId, sameBoundary = false, urgent = false } = {}) {
    const session = this.state(key);
    if (session.running) return session.running.promise;
    // An automatic historical summary may be queued after a timeout. During
    // oversized-history recovery, safe local tool externalization takes its
    // place before any provider request. Explicit model requests keep priority.
    const failedPending = failedRequestId && session.pending?.id === failedRequestId
      && fallback?.epoch === session.pending.epoch && fallback?.material === session.pending.material;
    if (preferLocal && localWork(fallback) && session.pending
      && (session.pending.trigger !== 'model' || failedPending) && !localWork(session.pending)) {
      this.receipt(session, { ...session.pending, status: 'superseded', code: failedPending ? 'CONTEXT_FAILED_SUMMARY_INDEXED' : 'CONTEXT_CATCHUP_LOCAL_FIRST' });
      session.pending = null;
    }
    const wasPending = !!session.pending;
    const request = session.pending ?? fallback;
    if (!request) return null;
    session.pending = null;
    // Both paths share the session executor, but deterministic source processing
    // is independent of model reliability. Local progress must neither consume
    // nor reopen the model's bounded retry circuit (and vice versa).
    const local = localWork(request);
    const state = local ? (session.local ??= { receipts: [], noBenefit: session.noBenefit,
      failures: 0, lastAt: 0, lastSurface: null, retryGeneration: 0, recoveryProbes: 0, key }) : session;
    if(!local && session.recoveryUnavailable) return this.receipt(state,{...request,status:'circuit-open',code:'CONTEXT_RECOVERY_UNAVAILABLE'});
    const noBenefit = state.noBenefit.get(materialKey(request));
    if (noBenefit && this.isNoBenefit(key,request)) return { ...request, ...noBenefit, duplicate: true };
    // Recovery is evaluated before terminal-receipt deduplication. A growing tail
    // does not grant endless retries for the same oldest slice.
    if (!local) this.observeRoute(key, request.retryKey);
    if (state.lastSurface !== null && state.lastSurface !== request.material) {
      state.failures = 0; state.recoveryProbes = 0; state.lastFailureCode = null; state.retryGeneration++; state.lastAt = 0;
    }
    const transient = ['CONTEXT_SUMMARY_TIMEOUT', 'CONTEXT_SUMMARY_TRANSPORT_ERROR', 'CONTEXT_SUMMARY_INVALID_JSON', 'CONTEXT_SUMMARY_OUTPUT_LIMIT'].includes(state.lastFailureCode);
    if (state.failures >= this.maxFailures && transient && state.recoveryProbes < 2 && this.now() - state.lastAt >= this.retryDelayMs) {
      state.recoveryProbes++; state.retryGeneration++; state.failures = this.maxFailures - 1;
    }
    const finished = state.receipts.find(row => row.candidateId === request.candidateId && row.epoch === request.epoch && (row.retryGeneration ?? 0) === state.retryGeneration && ['committed', 'no-benefit', 'circuit-open', 'stale-candidate'].includes(row.status));
    if (finished && (finished.code !== 'CONTEXT_FIXED_BUDGET_LIMITED' || this.isNoBenefit(key,request))) {
      if (finished.status === 'circuit-open' && wasPending && transient && state.recoveryProbes < 2) session.pending = request;
      return { ...finished, duplicate: true };
    }
    const row = { ...request, retryGeneration: state.retryGeneration, id: request.id ?? randomUUID(), status: 'running', at: new Date().toISOString() };
    if (state.failures >= this.maxFailures && state.lastSurface === row.material) {
      if (wasPending && transient && state.recoveryProbes < 2) session.pending = request;
      const retryAfterMs = transient && state.recoveryProbes < 2 ? Math.max(0, this.retryDelayMs - (this.now() - state.lastAt)) : undefined;
      return this.receipt(state, { ...row, status: 'circuit-open', code: state.lastFailureCode,
        ...(state.lastFailureCode === 'CONTEXT_SUMMARY_INVALID_OBJECT' && summaryIssues.includes(state.lastValidationIssue) ? { validationIssue: state.lastValidationIssue } : {}),
        ...(retryAfterMs === undefined ? {} : { retryAfterMs }), reason: 'Repeated failures; bounded delayed probes or a changed dependency are required' });
    }
    // A request queued during an earlier step can become urgent at dispatch.
    // Do not persist that urgency on a row that may be retried at a later step.
    // Plain urgency no longer skips the cooldown either: the urgent watermark is true
    // for every step of a long session, so honouring it here turned "one rewrite per
    // window" into "one rewrite per step" (measured 2026-11-23: steps right after a
    // commit hit 82.7% against 92.2% elsewhere). A verified capacity path (row.hard,
    // set from force/physical) still proceeds immediately.
    if (!row.capacity && !(sameBoundary && local && !wasPending) && this.now() - state.lastAt < this.cooldownMs) {
      if (wasPending) session.pending = request;
      return this.receipt(state, { ...row, status: 'cooldown', retryAfterMs: this.cooldownMs - (this.now() - state.lastAt) });
    }
    const promise = Promise.resolve().then(async () => {
      let deferred = false;
      this.receipt(state, row);
      try {
        if(!local && session.recoveryUnavailable) throw Object.assign(new Error('Recovery state is unavailable; model preparation deferred'),{code:'CONTEXT_RECOVERY_UNAVAILABLE'});
        const result = await execute(row);
        if (result?.status === 'cache-held') {
          deferred = true;
          if (wasPending) session.pending = request;
          return this.receipt(state, { ...row, ...result });
        }
        // A hot-path deferral that already validated at least one segment reports
        // `preparing` (the hold and the progress are one fact, not two). It keeps the
        // deferral's bookkeeping exactly: the request stays queued, no failure is
        // counted, and no cooldown starts, so the next safe step resumes the cached
        // segments immediately.
        if (result?.status === 'preparing' && result.deferred === true) {
          deferred = true;
          if (wasPending || result.resume === true) session.pending = request;
          return this.receipt(state, { ...row, ...result });
        }
        if (result?.status === 'preparing') session.pending = { ...row, status: 'queued' };
        state.failures = 0;
        if (result?.status === 'committed') state.recoveryProbes = 0;
        state.lastFailureCode = null;
        return this.receipt(state, { ...row, ...result });
      } catch (error) {
        if (error.code !== 'CONTEXT_SUMMARY_CANCELLED') state.failures++;
        state.lastFailureCode = error.code ?? 'CONTEXT_EXECUTION_FAILED';
        state.lastValidationIssue = summaryIssues.includes(error.validationIssue) ? error.validationIssue : undefined;
        if (wasPending && ['CONTEXT_SUMMARY_TIMEOUT', 'CONTEXT_SUMMARY_TRANSPORT_ERROR', 'CONTEXT_SUMMARY_INVALID_JSON', 'CONTEXT_SUMMARY_OUTPUT_LIMIT'].includes(state.lastFailureCode)) session.pending = request;
        this.receipt(state, { ...row, status: error.contextStatus ?? (error.code === 'CONTEXT_SUMMARY_CANCELLED' ? 'cancelled' : 'failed'), code: error.code ?? 'CONTEXT_EXECUTION_FAILED',
          ...(['source-validation','preparation','native-commit','checkpoint'].includes(error.contextStage)?{stage:error.contextStage}:{}),
          ...(state.lastValidationIssue ? { validationIssue: state.lastValidationIssue } : {}) });
        throw error;
      } finally {
        if (!deferred) { state.lastAt = this.now(); state.lastSurface = row.material; }
        session.running = null;
        this.persist(key, session);
      }
    });
    session.running = { ...row, promise };
    return promise;
  }
  snapshot(key) {
    const state = this.state(key);
    return { pending: state.pending?.id ?? null, running: state.running?.id ?? null, failures: state.failures,
      lanes: { model: { failures: state.failures, code: state.lastFailureCode ?? null },
        local: { failures: state.local?.failures ?? 0, code: state.local?.lastFailureCode ?? null } },
      receipts: [...state.receipts, ...(state.local?.receipts ?? [])].sort((a,b) => a.at.localeCompare(b.at)).slice(-32)
        .map(({ region, material, access, collaboration, ...row }) => row) };
  }
  cancel() {
    for (const state of this.sessions.values()) if (state.pending) {
      this.receipt(state, { ...state.pending, status: 'cancelled', code: 'OWNERSHIP_CHANGED' }); state.pending = null;
    }
  }
}


