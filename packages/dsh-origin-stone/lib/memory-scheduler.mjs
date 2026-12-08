import { createHash } from 'node:crypto';
import { activityFailure } from './activity.mjs';
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const active = ['queued', 'paused', 'failed', 'running', 'budget-held'];
const original = r => r.kind === 'E' && r.metadata?.sourceKind === 'host-visible-event';
const maxAutomaticOriginalBytes = 4096;

/** Durable version watermarks, pessimistic project budgets and an application-owned idle worker. */
export class MemoryScheduler {
  constructor(engine, config = {}) { this.engine = engine; this.store = engine.store; this.config = config; this.timer = null; this.closed = false; this.foreground = new Set(); this.pending = new Map(); this.workerBusy = false; this.readDemand = new Map(); }
  noteRead(access, records) {
    if (!access.project || !this.engine.settings({}, access).maintenanceEnabled) return;
    const binding = this.queueKey(access);
    const demand = this.readDemand.get(binding) ?? new Map();
    for (const { id, version, text } of records) {
      if (!text) continue;
      if (demand.size >= 64 && !demand.has(id)) demand.delete(demand.keys().next().value);
      demand.set(id, version);
    }
    if (this.readDemand.size >= 64 && !this.readDemand.has(binding)) this.readDemand.delete(this.readDemand.keys().next().value);
    this.readDemand.set(binding, demand);
  }
  binding(a) { return hash([a.owner, a.domain, a.mode ?? 'real', a.project]); }
  budget(a) {
    const binding = this.binding(a), window = new Date().toISOString().slice(0, 10);
    const row = this.store.db.prepare('SELECT * FROM memory_budget WHERE binding=? AND window=?').get(binding, window);
    return { window, calls: row?.calls ?? 0, reservedTokens: row?.reserved_tokens ?? 0, reservedMillis: row?.reserved_ms ?? 0,
      maxCalls: this.config.maintenanceDailyCalls ?? 32, maxTokens: this.config.maintenanceDailyTokens ?? 500000, maxMillis: this.config.maintenanceDailyMillis ?? 240000,
      meaning: 'Project-wide UTC-day pessimistic reservations, including interrupted attempts; actual provider usage is recorded separately' };
  }
  reserve(a, tokens, millis) {
    return this.store._transaction(() => {
      const b = this.budget(a);
      if (b.calls + 1 > b.maxCalls || b.reservedTokens + tokens > b.maxTokens || b.reservedMillis + millis > b.maxMillis) return false;
      this.store.db.prepare('INSERT INTO memory_budget(binding,window,calls,reserved_tokens,reserved_ms) VALUES (?,?,1,?,?) ON CONFLICT(binding,window) DO UPDATE SET calls=calls+1,reserved_tokens=reserved_tokens+excluded.reserved_tokens,reserved_ms=reserved_ms+excluded.reserved_ms')
        .run(this.binding(a), b.window, tokens, millis);
      return true;
    });
  }
  workBinding(a, workflow) { return workflow === 'shadow' ? hash(['shadow-v1', this.queueKey(a)]) : this.binding(a); }
  work(record, a, workflow) { return this.store.db.prepare('SELECT * FROM memory_work WHERE binding=? AND source_id=?').get(this.workBinding(a, workflow), record.id); }
  track(job, a) {
    const seeds = job.workflow === 'shadow' ? new Set(job.bundle.groups.flatMap(g => g.seedIds)) : null;
    for (const ref of job.snapshot) {
      if (seeds && !seeds.has(ref.id)) continue;
      const item = this.store.read(ref.id, a); if (!item || !original(item.record) && !['CLAIM', 'METHOD', 'FLOW'].includes(item.record.kind)) continue;
      this.store.db.prepare('INSERT INTO memory_work(binding,source_id,version,hash,job_id,state,next_at,attempts) VALUES (?,?,?,?,?,?,0,0) ON CONFLICT(binding,source_id) DO UPDATE SET version=excluded.version,hash=excluded.hash,job_id=excluded.job_id,state=excluded.state,next_at=0')
        .run(this.workBinding(a, job.workflow), ref.id, ref.version, ref.hash, job.id, job.state === 'completed' ? 'done' : 'queued');
    }
  }
  settle(job, a) {
    if (!job.automatic) return;
    const held = job.state === 'budget-held', failed = ['failed', 'cancelled', 'stale'].includes(job.state) || job.state === 'paused' && !!job.lastError;
    const rows = this.store.db.prepare('SELECT * FROM memory_work WHERE binding=? AND job_id=?').all(this.workBinding(a, job.workflow), job.id);
    for (const row of rows) {
      const attempts = failed ? row.attempts + 1 : row.attempts;
      const next = held ? Date.parse(`${new Date(Date.now() + 86400000).toISOString().slice(0,10)}T00:00:00Z`)
        : failed ? Date.now() + Math.min(3600000, 30000 * 2 ** Math.min(7, attempts)) : 0;
      this.store.db.prepare('UPDATE memory_work SET state=?,attempts=?,next_at=? WHERE binding=? AND source_id=? AND job_id=?')
        .run(job.state === 'completed' ? 'done' : job.state, attempts, next, row.binding, row.source_id, job.id);
    }
  }
  plan(access) {
    if (!access.project || !this.engine.settings({}, access).maintenanceEnabled) return null;
    const jobPage = this.scan(access, 'jobs', { view: 'memory-job', states: active, limit: 1000, predicate: item => {
      const data = JSON.parse(item.record.body); return !data.binding || data.binding.workspace === (access.workspace ?? null) && data.binding.task === (access.task ?? null); } });
    const jobs = jobPage.items.map(item => this.engine.memory.job(item.record.id, access));
    const resumable = jobs.find(j => j.automatic && !j.stale && j.calls < j.maxCalls && (!j.lease || j.lease.until <= Date.now())
      && (j.workflow !== 'shadow' || this.engine.settings({}, access).memoryConsolidationEnabled)
      && (this.config.extraction !== false || j.steps[j.cursor]?.kind !== 'extract')
      && j.snapshot.every(ref => { const w = this.work(ref, access, j.workflow); return !w || w.next_at <= Date.now(); }));
    if (resumable) return resumable;
    // Do not turn unprocessed originals into more empty jobs while the project
    // cannot reserve another bounded step. The pending evidence stays untouched.
    const budget = this.budget(access);
    if (budget.calls >= budget.maxCalls || budget.reservedTokens >= budget.maxTokens || budget.reservedMillis + 15000 > budget.maxMillis)
      return { state: 'budget-held', budgetScope: 'project', nextAt: Date.parse(`${new Date(Date.now() + 86400000).toISOString().slice(0,10)}T00:00:00Z`), reason: '项目今日自动维护预算已用完或不足以预留下一步；下个 UTC 日恢复。' };
    if (jobPage.nextCursor) return { state: 'scan-pending', channel: 'jobs', coverage: jobPage.coverage };
    const candidates = this.scan(access, 'candidates', { kinds: ['CLAIM', 'METHOD', 'FLOW'], recordStatuses: ['candidate','review'], limit: 8, predicate: item => {
      if (!['candidate', 'review'].includes(item.record.status) || item.record.metadata.proposedBy === 'literal-extractor' || !item.record.sources.length || item.sources.some(s => s.status !== 'verified')) return false;
      const w = this.work(item.record, access);
      return !w || w.version !== item.record.version || w.hash !== item.record.hash || w.state !== 'done' && w.next_at <= Date.now() && !jobs.some(j => j.id === w.job_id && !j.stale);
    } });
    if (candidates.items.length) {
      const job = this.engine.memory.create({ ids: candidates.items.map(i => i.record.id), automatic: true, crossSession: true, maxCalls: 32 }, access);
      this.track(job, access); return job;
    }
    if (candidates.nextCursor) return { state: 'scan-pending', channel: 'candidates', coverage: candidates.coverage };
    if (this.config.extraction === false) return null;
    const eligible = item => {
      if (!original(item.record) || item.status !== 'verified' || !['user', 'tool'].includes(item.record.metadata.actor)) return false;
      // Background extraction sends the entire source. Keep oversized originals
      // available for exact readback and explicit maintenance instead of rebuying them.
      if (Buffer.byteLength(item.record.body, 'utf8') > maxAutomaticOriginalBytes) return false;
      const w = this.work(item.record, access);
      if (!w || w.version !== item.record.version || w.hash !== item.record.hash) return true;
      if (w.state === 'done' || w.next_at > Date.now()) return false;
      let j; try { j = this.engine.memory.job(w.job_id, access); } catch { return true; }
      return j.stale || ['cancelled', 'failed'].includes(j.state) && j.calls >= j.maxCalls;
    };
    const limit = this.config.extractionMaxRecords ?? 8;
    // Preserve a two-batch latest-first user burst (correction then earlier
    // context), then give tools a turn even under continuous user input.
    // The bounded burst survives restart independently of each page cursor.
    const binding = this.queueKey(access), turnChannel = 'original-lane-turn';
    const demand = this.readDemand.get(binding);
    const demanded = [];
    for (const [id, version] of demand ?? []) {
      const item = this.store.read(id, access);
      if (item?.record.version === version && eligible(item)) demanded.push(item.record.id);
      demand.delete(id);
      if (demanded.length >= Math.min(limit, 2)) break;
    }
    const turn = this.store.db.prepare('SELECT cursor FROM memory_scan WHERE binding=? AND channel=?').get(binding, turnChannel)?.cursor;
    const preferred = turn === 'tool' ? 'tool' : 'user';
    const items = demanded.map(id => this.store.read(id, access)); let pending;
    for (const actor of [preferred, preferred === 'user' ? 'tool' : 'user']) {
      if (items.length >= limit) break;
      const channel = actor + '-originals';
      const page = this.scan(access, channel, { kinds: ['E'], sourceKind: 'host-visible-event', actors: [actor], limit: limit - items.length,
        predicate: item => item.record.metadata.actor === actor && !demanded.includes(item.record.id) && eligible(item) });
      items.push(...page.items);
      if (page.nextCursor) pending ??= { state: 'scan-pending', channel, coverage: page.coverage };
    }
    if (!items.length) return pending ?? null;
    const job = this.engine.memory.create({ ids: items.map(i => i.record.id), extract: true, crossSession: true, automatic: true, maxCalls: 32 }, access);
    this.track(job, access);
    this.store.db.prepare('INSERT INTO memory_scan(binding,channel,cursor) VALUES (?,?,?) ON CONFLICT(binding,channel) DO UPDATE SET cursor=excluded.cursor')
      .run(binding, turnChannel, turn === 'user-second' ? 'tool' : preferred === 'tool' ? 'user' : 'user-second');
    return job;
  }
  planShadow(access) {
    if (!access.project || !this.engine.settings({}, access).memoryConsolidationEnabled) return null;
    const page = this.scan(access, 'shadow-seeds', { kinds: ['CLAIM', 'METHOD', 'FLOW'], recordStatuses: ['active'], limit: 4,
      predicate: item => {
        if (item.status !== 'verified' || item.record.status !== 'active') return false;
        const w = this.work(item.record, access, 'shadow');
        if (!w || w.version !== item.record.version || w.hash !== item.record.hash) return true;
        // Rebuild when comparison evidence changes, even if the seed itself is unchanged.
        try { return this.engine.memory.job(w.job_id, access).stale; } catch { return true; }
      } });
    if (!page.items.length) return page.nextCursor ? { state: 'scan-pending', channel: 'shadow-seeds', coverage: page.coverage } : null;
    const job = this.engine.memory.create({ strategy: 'shadow', ids: page.items.map(i => i.record.id), automatic: true, maxCalls: 4 }, access);
    if (!job.id) return { ...job, state: 'backoff-held', nextAt: Date.now() + 60000 };
    this.track(job, access);
    return job;
  }
  async tick(access, agent, signal) {
    if (this.closed || this.foreground.size || this.engine.memory.running.size) return { state: 'foreground-held' };
    if (this.activeTick) return { state: 'background-held' };
    const settings = this.engine.settings({}, access);
    if (settings.paused || !settings.maintenanceEnabled) return { state: 'disabled' };
    const controller = new AbortController(); this.activeTick = controller;
    const operationSignal = signal ? AbortSignal.any([controller.signal, signal]) : controller.signal;
    try {
      operationSignal.throwIfAborted();
      let indexed = 0;
      try { indexed = this.engine.fingerprints?.maintain() ?? 0; }
      catch {
        const activity = this.engine.activity.start('memory', '藏忆阁指纹', access);
        this.engine.activity.finish(activity, 'failed', { technical: 'OPTIONAL_PLUGIN_FAILURE', detail: 'curation-fingerprint-unavailable', phase: 'curation-fingerprint' });
      }
      if (this.config.auxiliaryCallsEnabled === false) {
        return indexed ? { state: 'indexed', count: indexed } : { state: 'idle' };
      }
      if (settings.extraction !== false && agent && access.project && access.workspace && typeof this.engine.runtime?.requestJson === 'function' && this.engine.curationBatch?.exists()) {
        const owner = { ...access, admin: true };
        const route = JSON.stringify(this.engine.runtime.auxiliaryRoute(agent));
        const currentAccess = () => {
          if (JSON.stringify(this.engine.runtime.auxiliaryRoute(agent)) !== route) throw new Error('The configured memory model changed during backfill');
          const current = this.engine.runtime.access(agent), flags = this.engine.settings({}, current);
          if (flags.paused || !flags.maintenanceEnabled || flags.extraction === false) throw new Error('Curation backfill is disabled');
          return { ...current, admin: true };
        };
        let curated;
        try {
          curated = await this.engine.curationBatch.run({ access: owner, currentAccess, signal: operationSignal, route,
            request: args => { currentAccess(); return this.engine.runtime.requestJson({ ...args, agent }); } });
        } catch (error) {
          if (operationSignal.aborted) throw error;
          const activity = this.engine.activity.start('memory', '藏忆阁回填', access);
          this.engine.activity.finish(activity, 'failed', { technical: 'OPTIONAL_PLUGIN_FAILURE', detail: 'curation-backfill-interrupted', phase: 'curation-backfill' });
          return { state: 'failed', detail: 'curation-backfill-interrupted' };
        }
        if (curated && curated.state !== 'idle') return curated;
      }
      const job = this.plan(access) ?? this.planShadow(access);
      let result;
      if (job) {
        if (!job.id) return job;
        result = job.state === 'completed' ? job : await this.engine.memory.run({ id: job.id, expectedVersion: job.version, maxSteps: 1, maxMillis: 15000, signal: operationSignal }, access, agent);
        this.settle(result, access);
        operationSignal.throwIfAborted();
        if (['failed', 'cancelled', 'stale', 'budget-held'].includes(result.state)) return result;
      }
      const derived = await this.engine.runtime?.maintainDerived?.(access, agent, { signal: operationSignal });
      operationSignal.throwIfAborted();
      if (result) return derived && derived.state !== 'idle' ? { ...result, derived } : result;
      if (derived && derived.state !== 'idle') return derived;
      const deferred = this.store.db.prepare("SELECT MIN(next_at) AS next_at FROM memory_work WHERE binding=? AND state NOT IN ('done','cancelled','stale') AND next_at>?").get(this.binding(access), Date.now());
      return deferred?.next_at ? { state: 'backoff-held', nextAt: deferred.next_at } : indexed ? { state: 'indexed', count: indexed } : { state: 'idle' };
    } catch (error) {
      if (operationSignal.aborted) return { state: 'cancelled', reason: String(operationSignal.reason?.message ?? 'Background work interrupted') };
      throw error;
    } finally { if (this.activeTick === controller) this.activeTick = null; }
  }
  cancelActive(reason = new Error('Background maintenance interrupted')) { this.activeTick?.abort(reason); }
  queueKey(a) { return hash([a.owner,a.domain,a.mode ?? 'real',a.project,a.workspace ?? null,a.session ?? null,a.task ?? null,a.environment ?? {}]); }
  scan(access, channel, options) {
    const binding = this.queueKey(access);
    const cursor = this.store.db.prepare('SELECT cursor FROM memory_scan WHERE binding=? AND channel=?').get(binding,channel)?.cursor;
    const read = next => this.store.page(access, { ...options, cursor: next, maxScan: this.config.maintenanceScanRows ?? 256 });
    let page;
    try { page = read(cursor); } catch (error) { if (!/Invalid page cursor/.test(error.message)) throw error; page = read(undefined); }
    if (page.nextCursor) this.store.db.prepare('INSERT INTO memory_scan(binding,channel,cursor) VALUES (?,?,?) ON CONFLICT(binding,channel) DO UPDATE SET cursor=excluded.cursor').run(binding,channel,page.nextCursor);
    else this.store.db.prepare('DELETE FROM memory_scan WHERE binding=? AND channel=?').run(binding,channel);
    return page;
  }

  schedule(access, agent, signal, report = () => {}, delay) {
    if (this.closed) return;
    const key = this.queueKey(access);
    if (!this.engine.settings({}, access).maintenanceEnabled || signal?.aborted) { this.pending.delete(key); this.arm(); return; }
    this.pending.set(key, { access: { ...access, environment: structuredClone(access.environment ?? {}) }, agent, signal, report,
      due: Date.now() + (delay ?? this.config.maintenanceIdleMs ?? 1500) });
    this.arm();
  }
  arm() {
    clearTimeout(this.timer); this.timer = null;
    if (this.closed || this.workerBusy || this.foreground.size || !this.pending.size) return;
    const [key, entry] = [...this.pending].sort((a,b) => a[1].due - b[1].due)[0];
    this.timer = setTimeout(async () => {
      this.timer = null;
      if (this.closed || this.foreground.size) return;
      this.pending.delete(key); this.workerBusy = true;
      try {
        if (entry.signal?.aborted) return;
        const result = await this.tick(entry.access, entry.agent, entry.signal);
        entry.report(result);
        if (!this.closed && !entry.signal?.aborted && !['idle','disabled'].includes(result.state) && !this.pending.has(key)) {
          const held = ['failed','budget-held','route-held','stale','backoff-held'].includes(result.state);
          this.pending.set(key, { ...entry, due: Math.max(Date.now() + (held ? 60000 : this.config.maintenanceIdleMs ?? 1500), Number.isFinite(result.nextAt) ? result.nextAt : 0) });
        }
      } catch (error) {
        if (!entry.signal?.aborted && !this.closed) {
          entry.report({ state:'unavailable', reason:activityFailure(error).technical });
          if (!this.pending.has(key)) this.pending.set(key, { ...entry, due: Date.now() + 60000 });
        }
      }
      finally { this.workerBusy = false; this.arm(); }
    }, Math.max(0, entry.due - Date.now()));
    this.timer.unref?.();
  }
  preempt(access) { this.cancelActive(new Error('Foreground work takes priority')); clearTimeout(this.timer); this.timer = null; this.foreground.add(access.session); this.engine.memory.interrupt(access); }
  idle(access) { this.foreground.delete(access.session); this.arm(); }
  close() { this.cancelActive(new Error('Memory scheduler closed')); this.closed = true; clearTimeout(this.timer); this.foreground.clear(); this.pending.clear(); this.readDemand.clear(); }
}
