import { createHash } from 'node:crypto';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const axes = ['owner', 'domain', 'mode', 'project', 'workspace', 'session', 'task'];
const laneKeys = ['failures', 'lastAt', 'lastSurface', 'retryGeneration', 'recoveryProbes', 'lastFailureCode', 'lastValidationIssue', 'retryKey'];
const lane = state => Object.fromEntries(laneKeys.filter(key => state?.[key] !== undefined).map(key => [key, state[key]]));
const corrupt = () => Object.assign(new Error('Context recovery is unreadable; model preparation deferred'), { code: 'CONTEXT_RECOVERY_CORRUPT' });
const plain = value => value && typeof value === 'object' && !Array.isArray(value);
function checkedState(saved) {
  if (!plain(saved) || !plain(saved.model) || saved.local != null && !plain(saved.local)
    || !Array.isArray(saved.noBenefit) || saved.noBenefit.length > 128
    || saved.noBenefit.some(entry => !Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== 'string' || !plain(entry[1]))
    || ![undefined, null, 'model', 'local'].includes(saved.interrupted)) throw corrupt();
  for (const state of [saved.model, saved.local].filter(Boolean)) {
    for (const key of ['failures','lastAt','retryGeneration','recoveryProbes'])
      if (state[key] !== undefined && (!Number.isSafeInteger(state[key]) || state[key] < 0)) throw corrupt();
    for (const key of ['lastSurface','lastFailureCode','lastValidationIssue','retryKey'])
      if (state[key] != null && (typeof state[key] !== 'string' || state[key].length > 4096)) throw corrupt();
  }
  return saved;
}

/** Initialization failure is UNKNOWN, never a fresh allowance. Retrying storage
 * is local, bounded and restores bindings only from this live runtime. */
export function createContextRecovery(store, { now = () => Date.now(), maxFailures = 3, onError = () => {} } = {}) {
  let backend, retryAt = 0, closed = false;
  const pending = new Map();
  const open = () => {
    if (closed) return null;
    if (!backend && now() >= retryAt) try {
      const next = new ContextRecovery(store, now, { maxFailures });
      for (const { access, context } of pending.values()) next.bind(access, context);
      backend = next; pending.clear();
    } catch (error) { retryAt = now() + 120000; onError(error); }
    return backend;
  };
  const required = () => {
    const value = open();
    if (!value) throw Object.assign(new Error('Context recovery storage unavailable; model preparation deferred'), { code: 'CONTEXT_RECOVERY_UNAVAILABLE' });
    return value;
  };
  open();
  return {
    bind(access, context) {
      if(closed)return null;
      if (open()) return backend.bind(access, context);
      if (pending.size >= 500 && !pending.has(access.session)) pending.delete(pending.keys().next().value);
      pending.set(access.session, { access: structuredClone(access), context: structuredClone(context) });
      return null;
    },
    get: (...args) => required().get(...args), put: (...args) => required().put(...args),
    loadScheduler: (...args) => required().loadScheduler(...args), saveScheduler: (...args) => required().saveScheduler(...args),
    invalidate: () => required().invalidate(),
    close() { closed = true; backend?.close(); pending.clear(); },
  };
}

/** Private, bounded recovery hints. Persisted data never grants execution authority.
 * Selection, current sources, native generation and permissions are rechecked by
 * the normal commit path. Interrupted calls are unknown, never silently retried.
 */
export class ContextRecovery {
  constructor(store, now = () => Date.now(), { maxFailures = 3 } = {}) {
    this.store = store; this.now = now; this.maxFailures = maxFailures; this.bindings = new Map(); this.revisions = new Map();
    store.db.exec(`CREATE TABLE IF NOT EXISTS context_recovery(
      binding TEXT NOT NULL, kind TEXT NOT NULL, item TEXT NOT NULL, revision INTEGER NOT NULL,
      expires INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(binding,kind,item));
      CREATE INDEX IF NOT EXISTS context_recovery_expiry ON context_recovery(expires);
      CREATE TABLE IF NOT EXISTS context_recovery_clock(id INTEGER PRIMARY KEY CHECK(id=1), value INTEGER NOT NULL);
      INSERT OR IGNORE INTO context_recovery_clock SELECT 1,COALESCE(MAX(revision),0) FROM context_recovery`);
    this.cleanup();
  }
  cleanup() {
    this.store.db.prepare("DELETE FROM context_recovery WHERE rowid IN (SELECT rowid FROM context_recovery WHERE kind='segment' AND expires<=? LIMIT 128)").run(this.now());
    // Only disposable text is evictable. Failed/interrupted scheduler receipts
    // retain their stop-loss meaning regardless of age or disk pressure.
    this.store.db.prepare(`DELETE FROM context_recovery WHERE rowid IN
      (SELECT rowid FROM context_recovery WHERE kind='segment' ORDER BY expires DESC LIMIT -1 OFFSET 512)`).run();
    let bytes=this.store.db.prepare("SELECT COALESCE(SUM(length(CAST(data AS BLOB))),0) AS n FROM context_recovery WHERE kind='segment'").get().n;
    if(bytes>16777216) for(const row of this.store.db.prepare("SELECT binding,item,revision,length(CAST(data AS BLOB)) AS n FROM context_recovery WHERE kind='segment' ORDER BY expires").all()) {
      const removed=this.store.db.prepare("DELETE FROM context_recovery WHERE binding=? AND kind='segment' AND item=? AND revision=?").run(row.binding,row.item,row.revision);
      if(removed.changes)bytes-=row.n;if(bytes<=16777216)break;
    }
  }
  bind(access, context) {
    this.store._assert(access);
    if (!access.session || !access.project || !access.workspace) return null;
    if (!this.bindings.has(access.session) && this.bindings.size >= 500) throw Object.assign(new Error('Recovery live-binding limit reached; local maintenance remains available'), {code:'CONTEXT_RECOVERY_UNAVAILABLE'});
    const key = hash({ identity: axes.map(axis => axis === 'mode' ? access.mode ?? 'real' : access[axis] ?? null), context });
    const previous = this.bindings.get(access.session);
    this.bindings.set(access.session, key);
    return { key, changed: previous !== key };
  }
  get(binding, kind, item) {
    const row = this.store.db.prepare('SELECT * FROM context_recovery WHERE binding=? AND kind=? AND item=?').get(binding, kind, item);
    const identity=hash([binding,kind,item]);
    if (!this.revisions.has(identity) && this.revisions.size >= 4096) throw Object.assign(new Error('Recovery revision limit reached; local maintenance remains available'), {code:'CONTEXT_RECOVERY_UNAVAILABLE'});
    this.revisions.set(identity, row?.revision ?? 0);
    if (!row) return null;
    let value;
    try { value = JSON.parse(row.data); } catch { throw corrupt(); }
    if (kind === 'scheduler') checkedState(value);
    if (row.expires <= this.now()) {
      // A clock/TTL transition must not reopen either failed lane or interrupted work.
      if (kind === 'scheduler' && (value.model.failures > 0 || value.local?.failures > 0 || value.interrupted)) return value;
      const removed=this.store.db.prepare('DELETE FROM context_recovery WHERE binding=? AND kind=? AND item=? AND revision=?').run(binding,kind,item,row.revision);
      if (!removed.changes) throw Object.assign(new Error('Context recovery changed while expiring'),{code:'CONTEXT_RECOVERY_CONFLICT'});
      this.revisions.set(identity,0);
      return null;
    }
    return value;
  }
  put(binding, kind, item, value, ttl) {
    if (!binding) return;
    const identity = hash([binding,kind,item]);
    if (!this.revisions.has(identity)) this.get(binding,kind,item);
    const revision = this.revisions.get(identity);
    const data = JSON.stringify(value);
    if (Buffer.byteLength(data) > 262144) return false;
    let nextRevision;
    this.store._transaction(() => {
      nextRevision=this.store.db.prepare('UPDATE context_recovery_clock SET value=value+1 WHERE id=1 RETURNING value').get().value;
      const result = revision === 0
        ? this.store.db.prepare('INSERT OR IGNORE INTO context_recovery VALUES(?,?,?,?,?,?)').run(binding,kind,item,nextRevision,this.now()+ttl,data)
        : this.store.db.prepare('UPDATE context_recovery SET revision=?,expires=?,data=? WHERE binding=? AND kind=? AND item=? AND revision=?')
          .run(nextRevision,this.now()+ttl,data,binding,kind,item,revision);
      if (!result.changes) throw Object.assign(new Error('Context recovery changed in another runtime'), {code:'CONTEXT_RECOVERY_CONFLICT'});
      if(kind==='segment')this.store.db.prepare('DELETE FROM context_recovery WHERE rowid IN (SELECT rowid FROM context_recovery WHERE binding=? AND kind=? ORDER BY expires DESC LIMIT -1 OFFSET 128)').run(binding,kind);
      this.cleanup();
    });
    this.revisions.set(identity,nextRevision); return true;
  }
  loadScheduler(session) {
    const binding=this.bindings.get(session); if(!binding) return null;
    const saved=this.get(binding,'scheduler','state'); if(!saved) return null;
    const state={...saved.model,local:saved.local,noBenefit:new Map(saved.noBenefit??[])};
    for(const name of ['model','local']) if(saved.interrupted===name) {
      const target=name==='model'?state:(state.local??={});
      target.failures=Math.max(this.maxFailures,(target.failures??0)+1);
      target.lastFailureCode='CONTEXT_INTERRUPTED_UNKNOWN';
      target.lastSurface=saved.interruptedMaterial??target.lastSurface;
    }
    return state;
  }
  saveScheduler(session, state) {
    const binding=this.bindings.get(session); if(!binding) return;
    this.put(binding,'scheduler','state',{model:lane(state),local:state.local?lane(state.local):null,
      noBenefit:[...state.noBenefit].slice(-128),interruptedMaterial:state.running?.material,interrupted:state.running
        ? ['working-tool-history','archived-context'].includes(state.running.region?.kind)?'local':'model':null},30*86400000);
  }
  invalidate() { this.store.db.prepare("DELETE FROM context_recovery WHERE kind='segment'").run(); }
  close() { this.bindings.clear(); this.revisions.clear(); }
}
