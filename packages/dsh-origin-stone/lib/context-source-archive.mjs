// Use one host-owned writer. A page never waits on a competing SQLite writer,
// and pages yield to the agent between transactions. Keep the cursor unchanged
// until the page commits; retries use the same scoped IDs.
const PAGE_ROWS = 8;
const MAX_TASKS = 16;
const TASK_MS = 120000;
const MAX_LOCK_RETRIES = 12;
const isBusy = error => error?.code === 'ERR_SQLITE_ERROR' && [5, 6].includes(error.errcode & 255);

export const sourceUnavailable = seq => Object.assign(
  new Error(`Original event ${seq} is not completely archived; refusing lossy replacement`),
  { code: 'CONTEXT_ORIGINAL_UNAVAILABLE' });

export class ContextSourceArchive {
  constructor(runtime) {
    this.runtime = runtime;
    this.jobs = new Map();
    this.wake = null;
  }
  clear() {
    if (this.immediate) clearImmediate(this.wake);
    else clearTimeout(this.wake);
    this.wake = null;
    this.jobs.clear();
  }
  enqueue(key, agent, access, control, refs, normalize) {
    let job = this.jobs.get(key);
    if (!job) {
      // Under contention, defer admission rather than evicting partial work.
      if (this.jobs.size >= MAX_TASKS) for (const [id, row] of this.jobs) {
        if (row.status !== 'pending') this.jobs.delete(id);
        if (this.jobs.size < MAX_TASKS) break;
      }
      if (this.jobs.size >= MAX_TASKS) return { status: 'queued-later', total: refs.length, cursor: 0 };
      job = { agent, access, session: access.session, epoch: control.epoch, generation: agent.session.surface.replaceGeneration,
        signal: this.runtime.contextAbort.signal, refs, normalize, cursor: 0, added: 0,
        started: performance.now(), elapsedMs: 0, attempts: 0, due: 0, total: refs.length, status: 'pending' };
      this.jobs.set(key, job);
      this.arm();
    }
    return job;
  }
  /** Bounded wait used only when the next request would otherwise cross a real
   * capacity line. Ordinary maintenance returns immediately and lets the queue
   * finish off the foreground path. */
  wait(session, { timeoutMs = 0, signal } = {}) {
    const pending = () => [...this.jobs.values()].filter(row => row.session === session && row.status === 'pending');
    if (!pending().length) return Promise.resolve({ status: 'settled' });
    const until = Date.now() + Math.max(0, timeoutMs);
    return new Promise(resolve => {
      const check = () => {
        if (signal?.aborted) return resolve({ status: 'cancelled' });
        const rows = pending();
        if (!rows.length) {
          const last = [...this.jobs.values()].filter(row => row.session === session).at(-1);
          return resolve({ status: last?.status ?? 'settled', cursor: last?.cursor, total: last?.total, elapsedMs: last?.elapsedMs });
        }
        if (Date.now() >= until) return resolve({ status: 'timeout', cursor: rows[0].cursor, total: rows[0].total, elapsedMs: rows[0].elapsedMs });
        const timer = setTimeout(check, 5);
      };
      check();
    });
  }
  arm() {
    if (this.wake) return;
    const due = Math.min(...[...this.jobs.values()].filter(row => row.status === 'pending').map(row => row.due));
    if (!Number.isFinite(due)) return;
    const delay = due - performance.now();
    this.immediate = delay <= 0;
    this.wake = this.immediate ? setImmediate(() => this.tick()) : setTimeout(() => this.tick(), delay);
  }
  tick() {
    this.wake = null;
    const now = performance.now();
    const entry = [...this.jobs].find(([, row]) => row.status === 'pending' && row.due <= now);
    if (!entry) { this.arm(); return; }
    const [key, job] = entry;
    // Rotate active sessions so one long branch cannot monopolize the writer.
    this.jobs.delete(key);
    this.jobs.set(key, job);
    const runtime = this.runtime, { engine } = runtime, { store } = engine;
    const started = performance.now();
    try {
      const { agent, access } = job;
      const live = runtime.ctx.get('agents')?.get(access.session);
      const current = live && runtime.access(live);
      const validScope = current && ['owner', 'domain', 'mode', 'session', 'project', 'workspace', 'task']
        .every(field => current[field] === access[field]);
      if (job.signal.aborted || !runtime.state.enabled || live?.session !== agent.session || !validScope
        || agent.session.surface.replaceGeneration !== job.generation
        || runtime.config.capture === false || now - job.started >= TASK_MS) {
        job.status = 'cancelled';
        return;
      }
      const control = runtime.control(current), settings = engine.settings({}, current);
      if (!control.automaticCompaction || control.epoch !== job.epoch || settings.paused || !settings.captureEnabled) {
        job.status = 'cancelled';
        return;
      }
      const refs = job.refs.slice(job.cursor, job.cursor + PAGE_ROWS);
      const page = refs.map(ref => {
        if (agent.session.eventAt(ref.seq) !== ref.event) throw sourceUnavailable(ref.seq);
        const normalized = job.normalize(ref);
        if (!normalized || normalized.omitted || engine.captureId(normalized, current) !== ref.id) throw sourceUnavailable(ref.seq);
        return normalized;
      });
      const added = store._withoutBusyWait(() => store._transaction(() => {
        let count = 0;
        const exists = store.db.prepare('SELECT 1 FROM records WHERE id=?');
        for (const [i,event] of page.entries()) {
          if (!exists.get(refs[i].id) && engine.archiveHistoricalEvent(event, current).captured) count++;
        }
        return count;
      }));
      job.cursor += page.length;
      job.added += added;
      job.attempts = 0;
      if (job.cursor === job.total) job.status = 'ready';
      else job.due = performance.now();
    } catch (error) {
      if (isBusy(error) && ++job.attempts < MAX_LOCK_RETRIES) {
        job.due = performance.now() + Math.min(1000, 25 * 2 ** job.attempts);
      } else {
        job.status = 'failed';
        job.code = error.code ?? 'CONTEXT_SOURCE_ARCHIVE_FAILED';
        runtime.failure('context-source-archive', error, job.agent);
      }
    } finally {
      const pageMs = performance.now() - started;
      job.elapsedMs += pageMs;
      job.maxPageMs = Math.max(job.maxPageMs ?? 0, pageMs);
      if (job.status !== 'pending') {
        job.completedMs = performance.now() - job.started;
        job.refs = job.normalize = job.agent = job.access = undefined;
      }
      this.arm();
    }
  }
}
