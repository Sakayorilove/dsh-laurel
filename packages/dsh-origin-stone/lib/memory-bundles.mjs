import { createHash } from 'node:crypto';
import { isInternalMemory } from './memory-maintenance.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pin = r => ({ id: r.id, version: r.version, hash: r.hash });
const semantic = r => ['CLAIM', 'METHOD', 'FLOW'].includes(r.kind) && !isInternalMemory(r);
const original = r => r.kind === 'E' && r.metadata?.sourceKind === 'host-visible-event';
const bound = (n, fallback, min, max) => {
  n ??= fallback;
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new TypeError('Invalid evidence bundle budget');
  return n;
};

/** Whole evidence groups, pinned to the same canonical reader used for recall. */
export class MemoryBundles {
  constructor(engine) { this.engine = engine; this.store = engine.store; }
  build(args, access) {
    if (!access.project || !Array.isArray(args.ids) || !args.ids.length || args.ids.length > 12
      || args.ids.some(id => typeof id !== 'string')) throw new Error('Shadow maintenance needs 1..12 explicit seed IDs and a project');
    const maxRecords = bound(args.maxRecords, 48, 2, 64), maxBytes = bound(args.maxBytes, 64000, 1024, 96000);
    const eligible = item => item && (original(item.record) ? item.status === 'verified'
      : semantic(item.record) && item.record.sources.length > 0 && item.sources.every(s => s.status === 'verified')) && !['revoked', 'deleted'].includes(item.record.status)
      && item.record.hash === createHash('sha256').update(item.record.body).digest('hex')
      && (original(item.record) || semantic(item.record)) && item.record.scope.level === 'project'
      && item.record.scope.project === access.project && hash(item.record.environment ?? {}) === hash(access.environment ?? {});
    const seeds = [...new Set(args.ids)].map(id => this.store.read(id, access));
    if (seeds.some(item => !eligible(item))) throw new Error('Shadow seed unavailable in this project/environment');
    const page = this.store.page(access, { kinds: ['E', 'CLAIM', 'METHOD', 'FLOW'], limit: 256, maxScan: 256,
      maxBytes: 1024 * 1024, predicate: eligible });
    const pool = new Map([...page.items, ...seeds].map(i => [i.record.id, i.record]));
    const plans = [], deferred = [];
    for (const { record: seed } of seeds) {
      const records = new Map(), issues = [];
      const add = record => {
        const item = this.store.read(record.id, access);
        if (!eligible(item) || item.record.version !== record.version || item.record.hash !== record.hash) throw new Error('Bundle evidence unavailable or changed');
        records.set(record.id, record);
        if (semantic(record)) for (const source of this.engine.memory.evidence(record, access)) {
          const current = this.store.read(source.id, access);
          if (!eligible(current) || !original(source)) throw new Error('Bundle requires readable captured originals');
          records.set(source.id, source);
        }
      };
      try {
        add(seed);
        // Related memories remain separate comparison inputs; matching is not equivalence.
        const topic = seed.metadata?.topic || seed.metadata?.preferenceKey;
        for (const r of pool.values()) if (semantic(r) && topic && (r.metadata.topic || r.metadata.preferenceKey) === topic) add(r);
        for (const r of [...records.values()]) if (original(r) && r.metadata.toolCallId) {
          const matches = [...pool.values()].filter(other => original(other)
            && other.metadata.session === r.metadata.session && other.metadata.toolCallId === r.metadata.toolCallId);
          if (!page.coverage.complete || !matches.some(x => x.metadata.eventType === 'tool/call')
            || !matches.some(x => x.metadata.eventType === 'tool/result')) throw new Error('tool-pair-incomplete-in-bounded-scan');
          for (const other of matches) add(other);
        }
        // Include the nearest preceding user request, never a request from another session.
        for (const r of [...records.values()].filter(original)) {
          const goal = [...pool.values()].filter(x => original(x) && x.metadata.actor === 'user'
            && x.metadata.session === r.metadata.session && Number.isSafeInteger(x.metadata.sequence)
            && x.metadata.sequence <= r.metadata.sequence).sort((a,b) => b.metadata.sequence - a.metadata.sequence)[0];
          if (goal) add(goal); else issues.push({ sourceId: r.id, reason: 'preceding-user-goal-not-found-in-scan' });
        }
        plans.push({ seedIds: [seed.id], records, issues });
      } catch (error) { deferred.push({ seedIds: [seed.id], reason: error.message }); }
    }
    // Shared evidence forms one atomic group so partial coverage cannot split a tool pair.
    for (let i = 0; i < plans.length; i++) for (let j = i + 1; j < plans.length;) {
      if ([...plans[j].records.keys()].some(id => plans[i].records.has(id))) {
        for (const [id, r] of plans[j].records) plans[i].records.set(id, r);
        plans[i].seedIds.push(...plans[j].seedIds); plans[i].issues.push(...plans[j].issues); plans.splice(j, 1);
        // A newly merged group can overlap an earlier group.
        i = -1; break;
      } else j++;
    }
    const readset = new Map(), groups = [];
    for (const plan of plans) {
      const combined = new Map([...readset, ...plan.records]);
      if (combined.size > maxRecords || Buffer.byteLength(JSON.stringify([...combined.values()])) > maxBytes) {
        deferred.push({ seedIds: plan.seedIds, reason: 'whole-group-exceeds-bundle-budget' }); continue;
      }
      for (const [id, r] of plan.records) readset.set(id, r);
      const refs = [...plan.records.values()].map(pin).sort((a,b) => a.id.localeCompare(b.id));
      groups.push({ id: `group-${hash(refs).slice(0, 24)}`, seedIds: plan.seedIds, recordIds: refs.map(r => r.id), issues: plan.issues });
    }
    return { schema: 'evidence-bundle-v1', groups, deferred, readset: [...readset.values()].map(r => ({ ...pin(r), evidenceStatus: this.store.read(r.id, access).status })),
      scan: { ...page.coverage, nextCursor: page.nextCursor }, limits: { maxRecords, maxBytes }, exhaustive: false };
  }
  materialize(bundle, access, groupIds = bundle.groups.map(g => g.id)) {
    const requested = new Set(groupIds);
    if (!requested.size || requested.size !== groupIds.length || groupIds.some(id => !bundle.groups.some(g => g.id === id))) throw new Error('Invalid pending evidence groups');
    const groups = bundle.groups.filter(g => requested.has(g.id)), ids = new Set(groups.flatMap(g => g.recordIds));
    // Recheck the entire comparison readset, including groups examined in earlier attempts.
    const all = bundle.readset.map(ref => {
      const item = this.store.read(ref.id, access);
      if (!item || item.status !== ref.evidenceStatus || item.record.version !== ref.version || item.record.hash !== ref.hash
        || ['revoked', 'deleted'].includes(item.record.status)) throw new Error('Shadow evidence changed');
      return item.record;
    });
    const records = all.filter(r => ids.has(r.id));
    if (records.length > bundle.limits.maxRecords || Buffer.byteLength(JSON.stringify(records)) > bundle.limits.maxBytes) throw new Error('Materialized bundle exceeds budget');
    return { schema: bundle.schema, groups, records, exhaustive: false };
  }
}
