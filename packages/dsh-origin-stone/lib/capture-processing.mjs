import { createHash } from 'node:crypto';
import { activityFailure } from './activity.mjs';

const stages = ['rules', 'episodes'];
const axes = ['owner', 'domain', 'mode', 'project', 'workspace', 'session', 'task'];
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const done = () => ({ state: 'done', attempts: 0, retryAt: 0 });
const pending = () => ({ state: 'pending', attempts: 0, retryAt: 0 });
export const captureEventTypes = (type, actor, text, isError) => type === 'tool/result' && isError === true ? ['failure'] : actor === 'user'
  ? [/纠正|更正|改成|correction|correct that/iu.test(text) && 'correction', /本次|这次|仅此|only this|this time/iu.test(text) && 'exception',
    /交接|下一步|未完成|handoff|next step/iu.test(text) && 'handoff'].filter(Boolean)
  : actor === 'assistant' && /交接|下一步|未完成|handoff|next step/iu.test(text) ? ['handoff'] : [];

/** Durable local work, never model calls. Source text and execution authority are not copied here. */
export class CaptureProcessing {
  constructor(engine) {
    this.engine = engine; this.store = engine.store; this.now = () => Date.now();
    this.live = new Map(); this.timers = new Map(); this.breakers = new Map(); this.closed = false;
    this.store.db.exec(`CREATE TABLE IF NOT EXISTS capture_processing(
      source_id TEXT PRIMARY KEY, scope_key TEXT NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS capture_processing_scope ON capture_processing(scope_key);
      CREATE INDEX IF NOT EXISTS capture_processing_rules_pending ON capture_processing(scope_key) WHERE json_extract(data,'$.rules.state')='pending';
      CREATE INDEX IF NOT EXISTS capture_processing_episodes_pending ON capture_processing(scope_key) WHERE json_extract(data,'$.episodes.state')='pending';
      CREATE INDEX IF NOT EXISTS capture_processing_unfinished ON capture_processing(scope_key)
        WHERE json_extract(data,'$.rules.state')<>'done' OR json_extract(data,'$.episodes.state')<>'done'`);
    this.store.db.exec(`CREATE TABLE IF NOT EXISTS capture_reconcile(scope_key TEXT PRIMARY KEY,data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS capture_processing_terminal ON capture_processing(scope_key)
      WHERE json_extract(data,'$.rules.state')='done' AND json_extract(data,'$.episodes.state')='done';
      CREATE INDEX IF NOT EXISTS capture_processing_compactable ON capture_processing(scope_key)
      WHERE json_extract(data,'$.rules.state')='done' AND json_extract(data,'$.episodes.state')='done'
        AND json_extract(data,'$.compacted') IS NULL`);
  }
  key(access) {
    this.store._assert(access);
    if (!access.project || !access.workspace || !access.session) throw new Error('Capture processing requires a trusted session scope');
    return digest(axes.map(axis => axis === 'mode' ? access.mode ?? 'real' : access[axis] ?? null));
  }
  enqueue(record, access, types, episodes) {
    if (!this.store.inTransaction) throw new Error('Capture registration requires the archive transaction');
    const key = this.key(access), previous = this.store.db.prepare('SELECT scope_key,data FROM capture_processing WHERE source_id=?').get(record.id);
    if (previous) {
      const job = JSON.parse(previous.data);
      if (job.version !== record.version || job.hash !== record.hash) throw new Error('Capture work source changed');
      // A duplicate archive after a task switch retains its original work binding.
      return;
    }
    if ((record.metadata.task ?? null) !== (access.task ?? null) || record.metadata.workspace !== access.workspace
      || record.metadata.project !== access.project || record.metadata.session !== access.session) return;
    const job = { revision: 0, version: record.version, hash: record.hash, types, bindingTask: this.engine.resolveAccess(access).task ?? null, rules: types.length ? pending() : done(),
      episodes: episodes ? pending() : done(), updatedAt: new Date(this.now()).toISOString() };
    this.store.db.prepare('INSERT INTO capture_processing(source_id,scope_key,data) VALUES (?,?,?)').run(record.id, key, JSON.stringify(job));
  }
  write(id, job) {
    const next = { ...job, revision: job.revision + 1, updatedAt: new Date(this.now()).toISOString() };
    const result = this.store.db.prepare("UPDATE capture_processing SET data=? WHERE source_id=? AND json_extract(data,'$.revision')=?")
      .run(JSON.stringify(next), id, job.revision);
    if (!result.changes) throw Object.assign(new Error('Capture processing receipt changed; reread before retrying'), { code: 'VERSION_CONFLICT' });
    Object.assign(job, next);
  }
  complete(id, stage, job) { job[stage] = { ...job[stage], state: 'done', retryAt: 0 }; this.write(id, job); }
  /** Bounded repair of legacy originals with no receipt, under fresh host scope.
   * Historical failures create an isolated episode, never append old attempts to
   * the current repair. No tool execution, semantic review or paid call occurs.
   */
  reconcile(access) {
    const key=this.key(access), safe={...structuredClone(access),admin:false};
    const settings=this.engine.settings({},safe);
    if(settings.paused || !settings.captureEnabled) return {status:'paused'};
    const raw=this.store.db.prepare('SELECT data FROM capture_reconcile WHERE scope_key=?').get(key);
    let scan=raw?JSON.parse(raw.data):{};
    if(!scan.cursor && scan.retryAt>this.now()) return {status:'caught-up'};
    const options={kinds:['E'],sourceKind:'host-visible-event',originSession:safe.session,limit:16,maxScan:128,maxBytes:2097152,maxMillis:10};
    let page;
    try {page=this.store.page(safe,{...options,cursor:scan.cursor});}
    catch(error) {if(!/Invalid page cursor/.test(error.message))throw error;page=this.store.page(safe,options);}
    let registered=0;
    this.store._transaction(()=>{
      for(const item of page.items) {
        const record=item.record,meta=record.metadata;
        if(item.status!=='verified'||record.status!=='active'||meta.project!==safe.project||meta.workspace!==safe.workspace
          ||meta.session!==safe.session||(meta.task??null)!==(safe.task??null)||record.mode!==(safe.mode??'real'))continue;
        if(this.store.db.prepare('SELECT 1 FROM capture_processing WHERE source_id=?').get(record.id))continue;
        const types=captureEventTypes(meta.eventType,meta.actor,record.body,meta.isError);
        this.enqueue(record,safe,types,false);
        const row=this.store.db.prepare('SELECT data FROM capture_processing WHERE source_id=?').get(record.id);
        if(!row)continue;
        const job=JSON.parse(row.data);
        job.retrospective=true;job.literal=meta.actor==='user';
        if(job.literal)job.rules=pending();
        if(settings.experienceLearningEnabled && meta.eventType==='tool/result' && meta.isError===true)job.episodes=pending();
        this.write(record.id,job);registered++;
      }
      const next={cursor:page.nextCursor??null,retryAt:page.nextCursor?0:this.now()+600000};
      const result=raw?this.store.db.prepare('UPDATE capture_reconcile SET data=? WHERE scope_key=? AND data=?').run(JSON.stringify(next),key,raw.data)
        :this.store.db.prepare('INSERT OR IGNORE INTO capture_reconcile VALUES(?,?)').run(key,JSON.stringify(next));
      if(!result.changes)throw Object.assign(new Error('Capture repair cursor changed'),{code:'VERSION_CONFLICT'});
    });
    this.compactReceipts(safe);
    return {status:page.nextCursor?'scanning':'caught-up',registered,coverage:page.coverage};
  }
  compactReceipts(access, limit = 16) {
    const rows=this.store.db.prepare(`SELECT source_id,data FROM capture_processing WHERE scope_key=?
      AND json_extract(data,'$.rules.state')='done' AND json_extract(data,'$.episodes.state')='done'
      AND json_extract(data,'$.compacted') IS NULL LIMIT ?`).all(this.key(access),limit);
    for(const row of rows) {
      const old=JSON.parse(row.data);
      // Retain an exact idempotence tombstone and CAS revision; never delete an
      // acknowledgement merely to make the database look smaller.
      const next={revision:old.revision+1,version:old.version,hash:old.hash,bindingTask:old.bindingTask,updatedAt:old.updatedAt,
        rules:done(),episodes:done(),compacted:true};
      this.store.db.prepare("UPDATE capture_processing SET data=? WHERE source_id=? AND json_extract(data,'$.revision')=?")
        .run(JSON.stringify(next),row.source_id,old.revision);
    }
  }
  report(access) {
    const row = this.store.db.prepare(`SELECT
      COALESCE(SUM(json_extract(data,'$.rules.state')='pending'),0) AS rules,
      COALESCE(SUM(json_extract(data,'$.episodes.state')='pending'),0) AS episodes,
      COALESCE(SUM((json_extract(data,'$.rules.state')='blocked')+(json_extract(data,'$.episodes.state')='blocked')),0) AS blocked,
      MAX(json_extract(data,'$.rules.attempts')) AS ruleAttempts, MAX(json_extract(data,'$.episodes.attempts')) AS episodeAttempts,
      MAX(json_extract(data,'$.rules.technical')) AS ruleCode, MAX(json_extract(data,'$.episodes.technical')) AS episodeCode,
      MAX(json_extract(data,'$.updatedAt')) AS updatedAt FROM capture_processing WHERE scope_key=?
      AND (json_extract(data,'$.rules.state')<>'done' OR json_extract(data,'$.episodes.state')<>'done')`).get(this.key(access));
    const counts = { rules: row.rules, episodes: row.episodes }, pendingCount = row.rules + row.episodes, blocked = row.blocked;
    const retryAt = this.nextDue(access), updatedAt = row.updatedAt;
    return { status: blocked ? 'blocked' : pendingCount ? 'pending' : 'complete', pending: pendingCount, blocked,
      stages: counts, retryAt, updatedAt, attempts: { rules: row.ruleAttempts ?? 0, episodes: row.episodeAttempts ?? 0 },
      technicalCategories: { rules: row.ruleCode, episodes: row.episodeCode },
      boundary: 'Original archival and local post-processing are separate; completion is not semantic verification.' };
  }
  nextDue(access, settings = this.engine.settings({}, access)) {
    const key = this.key(access); let next = null;
    for (const stage of stages) {
      if (stage === 'episodes' && !settings.experienceLearningEnabled) continue;
      const row = this.store.db.prepare(`SELECT json_extract(data,'$.${stage}.retryAt') AS due FROM capture_processing
        WHERE scope_key=? AND json_extract(data,'$.${stage}.state')='pending' ORDER BY rowid LIMIT 1`).get(key);
      if (row && (next === null || row.due < next)) next = row.due;
    }
    return next;
  }
  activity(access) {
    const report = this.report(access);
    if (!report.pending && !report.blocked) return [];
    return [{ id: `capture-processing-${this.key(access)}`, at: report.updatedAt, action: 'capture_processing', status: 'unknown',
      destination: '当前项目的原文档案', component: 'memory-schedule', flow: 'memory', path: ['store', 'memory-schedule'],
      detail: report.blocked ? '来源已变化或不可用，相关整理已停止；程序不会恢复或使用旧版本。' : '原文已保存；后续整理尚未完成，程序会按退避间隔自动补做。',
      technical: report.blocked ? 'CAPTURE_SOURCE_CHANGED' : report.stages.rules ? 'CAPTURE_RULES_PENDING' : 'CAPTURE_EPISODES_PENDING',
      metrics: [{ label: '待补整理', value: report.pending, unit: '项' }, { label: '失效来源', value: report.blocked, unit: '项' }] }];
  }
  /** Wake only with fresh host authority; persisted rows never contain an admin token. */
  drain(access) {
    if (this.closed) return { status: 'closed', pending: null };
    let key;
    try {
      key = this.key(access); const safe = { ...structuredClone(access), admin: false };
      if(!this.live.has(key)&&this.live.size>=500) return {status:'deferred',pending:null,technical:'PROCESSING_LIVE_LIMIT'};
      this.live.set(key, safe);
      if ((this.breakers.get(key) ?? 0) > this.now()) { this.schedule(key, 60000); return { status: 'unknown', pending: null }; }
      const settings = this.engine.settings({}, safe);
      const bindingTask = this.engine.resolveAccess(safe).task ?? null;
      if (settings.paused || !settings.captureEnabled) { clearTimeout(this.timers.get(key)); this.timers.delete(key); return { ...this.report(safe), status: 'paused' }; }
      const began = performance.now(), proposals = []; let work = 0;
      for (const stage of stages) {
        if (stage === 'episodes' && !settings.experienceLearningEnabled) continue;
        const rows = this.store.db.prepare(`SELECT source_id,data FROM capture_processing WHERE scope_key=?
          AND json_extract(data,'$.${stage}.state')='pending' ORDER BY rowid LIMIT 16`).all(key);
        for (const row of rows) {
          const job = JSON.parse(row.data), state = job[stage];
          // Recheck the selection captured at registration, including trusted explicit task callers.
          // A persisted task id is never authority to overwrite the current host selection.
          if (job.bindingTask !== bindingTask) { this.forget(key); return { status: 'binding-changed', pending: null }; }
          if (state.retryAt > this.now() || work >= 32 || work && performance.now() - began > 25) break;
          work++;
          const source = this.store.read(row.source_id, safe), record = source?.record, meta = record?.metadata;
          if (!record || source.status !== 'verified' || record.status !== 'active' || record.version !== job.version || record.hash !== job.hash
            || meta?.sourceKind !== 'host-visible-event' || meta.session !== safe.session || (meta.task ?? null) !== (safe.task ?? null)
            || meta.project !== safe.project || meta.workspace !== safe.workspace) {
            job[stage] = { ...state, state: 'blocked', technical: 'SOURCE_CHANGED', retryAt: 0 }; this.write(row.source_id, job); continue;
          }
          try {
            if (stage === 'rules') {
              if(job.literal) proposals.push(...this.engine._extractLiteralCandidate(record,{text:record.body,type:meta.eventType,actor:meta.actor},safe));
              for (const type of job.types) proposals.push(...this.engine.rules.process({ type, sourceId: record.id }, safe).candidates);
            } else if(job.retrospective) {
              this.engine.episodes.start({sources:[record.id],goal:'Historical goal not reconstructed; read original session before acting',symptom:record.body},safe,{historical:true});
              // An existing episode is left untouched; the isolated symptom is
              // recorded as historical, never automatically resumed or certified.
            } else this.engine.episodes.observe(record, safe);
            this.complete(record.id, stage, job);
          } catch (error) {
            const attempts = Math.min(state.attempts + 1, 1000000);
            const blocked = ['ACCESS_DENIED', 'FORBIDDEN', 'NOT_FOUND', 'SOURCE_MISMATCH'].includes(error?.code);
            job[stage] = { state: blocked ? 'blocked' : 'pending', attempts,
              retryAt: blocked ? 0 : this.now() + Math.min(60000, 1000 * 2 ** Math.min(attempts - 1, 6)),
              technical: blocked ? 'SOURCE_CHANGED' : activityFailure(error).technical,
              signature: digest([error?.name ?? 'Error', error?.code ?? null, String(error?.stack ?? '')]) };
            this.write(record.id, job);
            // Preserve observation order in each stage. The independent stage still proceeds.
            break;
          }
        }
      }
      this.compactReceipts(safe,32);
      const report = this.report(safe);
      if (report.retryAt !== null) this.schedule(key, Math.max(10, Math.min(60000, report.retryAt - this.now())));
      else if (report.pending) { clearTimeout(this.timers.get(key)); this.timers.delete(key); }
      else this.forget(key);
      return { ...report, proposals };
    } catch {
      // The original commit has already succeeded. Infrastructure failure cannot relabel it.
      if (key) { this.breakers.set(key, this.now() + 60000); this.schedule(key, 60000); }
      return { status: 'unknown', pending: null, technical: 'PROCESSING_STORAGE_UNAVAILABLE' };
    }
  }
  schedule(key, delay) {
    if (this.closed || this.timers.has(key)) return;
    const timer = setTimeout(() => {
      this.timers.delete(key);
      const access = this.live.get(key); if (access && !this.closed) this.drain(access);
    }, delay);
    timer.unref?.(); this.timers.set(key, timer);
  }
  forget(key) { clearTimeout(this.timers.get(key)); this.timers.delete(key); this.live.delete(key); this.breakers.delete(key); }
  resume() { for (const access of [...this.live.values()]) this.drain(access); }
  close() { this.closed = true; for (const timer of this.timers.values()) clearTimeout(timer); this.timers.clear(); this.live.clear(); this.breakers.clear(); }
}
