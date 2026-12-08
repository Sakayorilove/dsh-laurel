import { Worker } from 'node:worker_threads';
import { deserialize, serialize } from 'node:v8';

const MAX_COPY_BYTES = 512 * 1024;
const MAX_COPY_NODES = 8192;

export function serializeRecallTransfer(value) {
  const bytes = serialize(value);
  // Transfer an exact-length backing store. Buffer slices can otherwise
  // retain and copy the serializer's unused reserved capacity.
  return bytes.byteLength <= MAX_COPY_BYTES ? Uint8Array.from(bytes) : null;
}

/**
 * Keep the read-only connection only for a short grace period after a recall.
 * A vault with a large WAL must not have an idle reader sitting on it for long,
 * because a reader holding a snapshot delays checkpoint progress.
 */
const DEFAULT_IDLE_MILLIS = 5_000;

function copyWeight(value, remaining, depth = 0) {
  if (--remaining.nodes < 0 || depth > 32) return false;
  if (typeof value === 'string') remaining.bytes -= 6 * value.length + 4;
  else if (value !== null && typeof value === 'object') {
    remaining.bytes -= 2;
    for (const name in value) {
      if (Object.hasOwn(value, name) && (!copyWeight(name, remaining, depth + 1) || !copyWeight(value[name], remaining, depth + 1))) return false;
    }
  } else remaining.bytes -= 32;
  return remaining.bytes >= 0;
}

/** Unknown request measurements must still account for the full original surface. */
export function prepareRecallInput(messages, budget) {
  const measured = budget.completeInputKnown === true && Number.isFinite(budget.inputTokens) && budget.inputTokens >= 0;
  const remaining = { nodes: MAX_COPY_NODES, bytes: MAX_COPY_BYTES };
  if (copyWeight(messages, remaining)) return { messages };
  if (!measured) return null;
  const bounded = [];
  const tail = { nodes: MAX_COPY_NODES - 1, bytes: MAX_COPY_BYTES - 2 };
  for (let i = messages.length - 1; i >= 0 && bounded.length < 256; i--) {
    const message = messages[i];
    if (!copyWeight(message, tail)) break;
    bounded.push(message);
  }
  return { messages: bounded.reverse() };
}

/**
 * One running recall per host. A timed-out SQLite call can take longer to exit than the caller waits.
 *
 * Lifetime rules: at most one worker is alive at any moment. `stop()` always requests termination,
 * `this.worker` is cleared only when the worker actually exits, and `run()` refuses to start a new
 * worker until the retiring one has exited, so a slow exit can never leave a second reader pinned
 * behind the first.
 */
export class AsyncRecall {
  constructor(store, { deadline = 400, idleMs = DEFAULT_IDLE_MILLIS, workerUrl = new URL('./recall-worker.mjs', import.meta.url) } = {}) {
    this.vault = { root: store.root, owner: store.owner, domain: store.domain };
    this.deadline = deadline;
    this.idleMs = idleMs;
    this.workerUrl = workerUrl;
    this.worker = null;
    this.job = null;
    this.idleTimer = null;
    this.termination = null;
    this.retiring = false;
    this.closed = false;
  }

  run(request, access, budget, signal) {
    signal?.throwIfAborted();
    if (this.closed || this.job || this.retiring) return Promise.resolve({ state: 'busy' });
    // Bound the actual message sent to the worker, including the query, scope,
    // work-mode pins, and budget. The worker receives only this byte payload.
    const envelope = { request, access, budget };
    let payload;
    try {
      if (!copyWeight(envelope, { nodes: MAX_COPY_NODES * 2, bytes: MAX_COPY_BYTES * 2 })) {
        return Promise.resolve({ state: 'budget-held' });
      }
      payload = serializeRecallTransfer(envelope);
      if (!payload) return Promise.resolve({ state: 'budget-held' });
    } catch (error) { return Promise.resolve({ state: 'error', error: error.message }); }
    try { if (!this.worker) this.start(); }
    catch (error) { return Promise.resolve({ state: 'error', error: error.message }); }
    this.clearIdle();
    const worker = this.worker;
    worker.ref();
    return new Promise(resolve => {
      const settle = result => {
        if (this.job?.settle !== settle) return;
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        this.job = null;
        // Only the settled, still-current worker may be unref'd and idled; a retiring or exited
        // worker is already on its way out and must not schedule another stop.
        if (!this.retiring && this.worker === worker) {
          try { worker.unref(); } catch { /* the worker is already exiting */ }
          this.scheduleIdle();
        }
        resolve(result);
      };
      const onAbort = () => this.stop({ state: 'aborted' });
      const timer = setTimeout(() => this.stop({ state: 'timeout' }), this.deadline);
      this.job = { settle };
      signal?.addEventListener('abort', onAbort, { once: true });
      try { worker.postMessage(payload, [payload.buffer]); }
      catch (error) { settle({ state: 'error', error: error.message }); }
    });
  }

  start() {
    const worker = new Worker(this.workerUrl, { workerData: this.vault, execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16 } });
    this.worker = worker;
    this.termination = new Promise(resolve => worker.once('exit', resolve));
    worker.on('message', payload => {
      if (this.worker !== worker) return;
      try {
        const { pack, error, held } = deserialize(payload);
        this.job?.settle(held ? { state: 'budget-held' } : error ? { state: 'error', error } : { state: 'done', pack });
      } catch (error) { this.job?.settle({ state: 'error', error: error.message }); }
    });
    worker.on('error', error => {
      if (this.worker === worker) this.stop({ state: 'error', error: error.message });
    });
    worker.on('exit', code => {
      if (this.worker !== worker) return;
      const job = this.job;
      this.worker = null;
      this.retiring = false;
      this.clearIdle();
      if (job) job.settle({ state: 'error', error: `Recall worker exited (${code})` });
    });
  }

  /** Idempotent: a second stop for the same worker only returns the pending exit. */
  stop(result) {
    const worker = this.worker;
    this.clearIdle();
    if (!worker) return this.termination ?? Promise.resolve();
    if (this.retiring) return this.termination ?? Promise.resolve();
    this.retiring = true;
    this.job?.settle(result);
    try { worker.terminate()?.catch?.(() => {}); } catch { /* already gone */ }
    return this.termination ?? Promise.resolve();
  }

  close() {
    this.closed = true;
    return this.stop({ state: 'closed' });
  }

  clearIdle() {
    clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  scheduleIdle() {
    this.clearIdle();
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.stop({ state: 'idle' });
    }, this.idleMs);
    this.idleTimer.unref();
  }
}
