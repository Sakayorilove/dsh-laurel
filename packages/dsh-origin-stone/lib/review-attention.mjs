import { createHash } from 'node:crypto';
import { tokens } from './policy.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
const key = value => hash(stable(value));
const semantic = r => ['CLAIM', 'METHOD', 'FLOW'].includes(r.kind) && !['processing-rule', 'outcome'].includes(r.metadata?.view);
export const hasMethodContract = r => {
  const c = r.metadata?.contract;
  return !!c && ['steps', 'prerequisites', 'failureBoundaries'].every(k => Array.isArray(c[k]) && c[k].length)
    && typeof c.expected === 'string' && !!c.expected.trim();
};
// The identity includes applicability and type, never just a title or model confidence.
export const meaningKey = r => key([r.kind, r.body.trim(), r.subject, r.scope, r.mode ?? 'real', r.environment,
  r.times?.validFrom, r.times?.validTo, r.metadata?.claimType, r.metadata?.preferenceKey, r.metadata?.eventType,
  r.metadata?.conditions ?? [], r.metadata?.applicability ?? {}, r.metadata?.contract ?? null]);
export const proposalIdentity = r => key([meaningKey(r), (r.sources ?? []).map(s => [s.id, s.version, s.quote, s.start, s.end]).sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]);
const admin = access => { if (access.admin !== true) throw new Error('Review attention requires authenticated owner management'); };
const integer = (value, fallback, min, max) => {
  const n = value ?? fallback;
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error('Invalid review page or version');
  return n;
};

/** Human attention is a separate, versioned projection; no operation approves knowledge. */
export class ReviewAttention {
  constructor(engine) { this.engine = engine; this.store = engine.store; }
  state(id) {
    const row = this.store.db.prepare('SELECT version,data FROM review_attention WHERE id=?').get(id);
    return row ? { version: row.version, ...JSON.parse(row.data) } : { version: 0 };
  }
  fingerprint(view, access) {
    return key([meaningKey(view.record), view.record.status, view.sources.map(s => {
      const current = this.store.read(s.id, access);
      return [s.id, s.version, s.status, current?.record.version, current?.record.hash, current?.record.status];
    })]);
  }
  all(access) {
    this.store._assert(access);
    // ACL and source graph evaluation precede counts, grouping, query and pagination.
    return this.store.db.prepare("SELECT id FROM records WHERE kind IN ('CLAIM','METHOD','FLOW') AND status IN ('candidate','review','active') ORDER BY id").all()
      .map(row => this.store.read(row.id, access)).filter(v => v && semantic(v.record));
  }
  basisKey(view) {
    const r=view.record,m=r.metadata;
    if(r.kind!=='CLAIM' || m.claimType!=='preference' || !m.preferenceKey) return null;
    return key([r.owner,r.domain,r.mode,r.subject,r.scope,r.environment,m.preferenceKey,m.conditions ?? [],m.applicability ?? {},
      r.times.validFrom,r.times.validTo,view.sources.map(s=>[s.id,s.version,s.start,s.end,s.quote]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]);
  }
  classify(view, activeKeys, access, now) {
    const r = view.record, m = r.metadata ?? {}, fingerprint = this.fingerprint(view, access), basisKey=this.basisKey(view);
    let saved=this.state(r.id), inherited=false;
    if(saved.version === 0 && basisKey) {
      for(const row of this.store.db.prepare("SELECT id,data FROM review_attention WHERE json_extract(data,'$.basisKey')=? ORDER BY rowid DESC").all(basisKey)) {
        const original=this.store.read(row.id,access), prior=JSON.parse(row.data);
        if(original && this.basisKey(original)===basisKey && prior.fingerprint===this.fingerprint(original,access)) {
          saved={...prior,version:saved.version};inherited=true;break;
        }
      }
    }
    let bucket = 'decision', reason = 'new-knowledge', priority = 3;
    if (r.status === 'review') { reason = 'source-changed'; priority = 0; }
    else if (m.proposedBy === 'literal-extractor') { bucket = 'background'; reason = 'legacy-literal'; }
    else if (!view.sources.length || view.sources.some(s => s.status !== 'verified')) { bucket = 'background'; reason = 'evidence-not-ready'; }
    else if (r.kind !== 'CLAIM' && !hasMethodContract(r)) { bucket = 'background'; reason = 'method-not-ready'; }
    else if (['report', 'inference', 'interpretation', 'derived'].includes(m.claimType)
      || ['unresolved-hypothesis', 'failed', 'handoff', 'exception'].includes(m.eventType)) { bucket = 'background'; reason = 'reference-only'; }
    else if (activeKeys.has(meaningKey(r))) { bucket = 'background'; reason = 'already-adopted'; }
    else if (m.eventType === 'correction') { priority = 1; reason = 'correction'; }
    else if (['preference', 'rule', 'setting'].includes(m.claimType)) { priority = 2; reason = 'lasting-change'; }
    const changed = !inherited && saved.fingerprint && saved.fingerprint !== fingerprint;
    if (!changed && saved.fingerprint) {
      if (saved.disposition === 'snoozed' && Date.parse(saved.until) > now) bucket = 'snoozed';
      else if (['background', 'dismissed', 'decision'].includes(saved.disposition)) bucket = saved.disposition;
    }
    return { bucket, reason, priority, attentionVersion: saved.version, changed: !!changed, fingerprint, basisKey, inherited,
      until: !changed && saved.disposition === 'snoozed' && Date.parse(saved.until) > now ? saved.until : null };
  }
  queue(args, access) {
    admin(access);
    return this.store._snapshot(() => {
      const limit = integer(args.limit, 5, 1, 100), all = this.all(access), now = Date.now();
      if (typeof (args.query ?? '') !== 'string' || (args.query ?? '').length > 2000) throw new Error('Invalid review query');
      const words = tokens(args.query ?? '');
      const bucket = args.bucket ?? 'decision';
      if (!['decision', 'background', 'snoozed', 'dismissed', 'all', 'critical'].includes(bucket)) throw new Error('Unknown attention bucket');
      const active = all.filter(v => v.record.status === 'active' && v.status === 'verified');
      const activeKeys = new Set(active.map(v => meaningKey(v.record))), groups = new Map();
      for (const view of all.filter(v => v.record.status !== 'active')) {
        const state = this.classify(view, activeKeys, access, now), r = view.record;
        if ((args.query ?? '').trim() && (!words.length || !words.some(w => tokens(`${r.title} ${r.body}`).includes(w)))) continue;
        const groupKey = key([meaningKey(r), state.bucket, state.reason]);
        const group = groups.get(groupKey) ?? { id: groupKey, ...state, view, members: [], previous: [], sourceCount: 0 };
        group.members.push({ id: r.id, version: r.version, attentionVersion: state.attentionVersion, fingerprint: state.fingerprint });
        groups.set(groupKey, group);
      }
      for (const group of groups.values()) {
        const r = group.view.record, m = r.metadata;
        if (m.preferenceKey) group.previous = active.filter(v => v.record.id !== r.id && v.record.metadata.preferenceKey === m.preferenceKey
          && v.record.subject === r.subject && key([v.record.scope,v.record.environment,v.record.metadata.conditions ?? [],v.record.metadata.applicability ?? {}])
            === key([r.scope,r.environment,m.conditions ?? [],m.applicability ?? {}]) && v.record.body !== r.body)
          .map(v => ({ id: v.record.id, version: v.record.version, body: v.record.body, title: v.record.title }));
        if (group.previous.length && group.bucket === 'decision') { group.priority = Math.min(group.priority, 1); group.reason = 'possible-change'; }
        // Same root content is one evidence root, not multiple independent confirmations.
        group.sourceCount = new Set(group.members.flatMap(ref => this.store.read(ref.id, access).sources.flatMap(s => s.rootIds ?? [s.id]))).size;
      }
      const items = [...groups.values()].sort((a,b) => a.priority-b.priority || a.id.localeCompare(b.id));
      const counts = Object.fromEntries(['decision','background','snoozed','dismissed'].map(b => [b, items.filter(i => i.bucket === b).length]));
      counts.critical = items.filter(i => i.bucket === 'decision' && i.priority <= 1).length;
      const filtered = items.filter(i => bucket === 'all' || (bucket === 'critical' ? i.bucket === 'decision' && i.priority <= 1 : i.bucket === bucket));
      const snapshot = key([bucket, args.query ?? '', filtered.map(i => [i.id,i.members])]);
      const offset = args.cursor ? integer(args.cursor.offset, 0, 0, Number.MAX_SAFE_INTEGER) : 0;
      if (args.cursor && args.cursor.snapshot !== snapshot) throw new Error('Review queue changed; refresh before continuing');
      const page = filtered.slice(offset, offset+limit);
      return { items: page, counts, total: filtered.length, totalRecords: items.reduce((n,i) => n+i.members.length,0),
        offset, limit, snapshot, next: offset+limit < filtered.length ? { offset: offset+limit, snapshot } : null,
        remainingCritical: filtered.slice(offset+limit).filter(i => i.bucket === 'decision' && i.priority <= 1).length,
        policyVersion: 1, automaticApproval: false, projectionOnly: true };
    });
  }
  update(args, access) {
    admin(access); this.store._assert(access);
    if (!['decision','background','snoozed','dismissed','reset'].includes(args.disposition)) throw new Error('Invalid review disposition');
    if (!Array.isArray(args.members) || !args.members.length || args.members.length > 100) throw new Error('Select 1..100 explicit records');
    if (new Set(args.members.map(m => m.id)).size !== args.members.length) throw new Error('Repeated attention member');
    const now = Date.now();
    if (args.disposition === 'snoozed' && (!Number.isFinite(Date.parse(args.until)) || Date.parse(args.until) <= now || Date.parse(args.until)-now > 366*86400000)) throw new Error('Snooze requires a future date within one year');
    return this.store._transaction(() => {
      const prepared = args.members.map(ref => {
        this.store._authorizeWrite(ref.id, access);
        const view = this.store.read(ref.id, access);
        if (!view || !semantic(view.record) || !['candidate','review'].includes(view.record.status)) throw new Error('Review record unavailable');
        this.store._checkVersion(view.record, ref.version);
        const saved = this.state(ref.id), fingerprint = this.fingerprint(view, access);
        if (saved.version !== integer(ref.attentionVersion, 0, 0, Number.MAX_SAFE_INTEGER) || ref.fingerprint !== fingerprint) throw new Error('Review evidence or attention changed; refresh');
        return { id: ref.id, version: saved.version+1, fingerprint, basisKey:this.basisKey(view) };
      });
      for (const item of prepared) {
        const data = { basisKey:item.basisKey, disposition: args.disposition === 'reset' ? null : args.disposition,
          fingerprint: args.disposition === 'reset' ? null : item.fingerprint,
          ...(args.disposition === 'snoozed' ? { until: args.until } : {}), updatedAt: new Date(now).toISOString() };
        this.store.db.prepare('INSERT INTO review_attention(id,version,data) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,data=excluded.data').run(item.id,item.version,JSON.stringify(data));
      }
      return { updated: prepared.map(({ id,version }) => ({ id,attentionVersion:version })), automaticApproval:false, knowledgeUnchanged:true };
    });
  }
  dispatch(args = {}, access) {
    if (args.operation === 'update') return this.update(args,access);
    if (args.operation === 'preview') return { ...this.queue({ ...args, bucket:'all',limit:100 },access), migrationNeeded:false,
      explanation:'Legacy records are classified in a reversible view; originals and knowledge status stay unchanged. Restore to decisions or reset classification at any time.' };
    if (!args.operation || args.operation === 'queue') return this.queue(args,access);
    throw new Error('Unknown review operation');
  }
}
