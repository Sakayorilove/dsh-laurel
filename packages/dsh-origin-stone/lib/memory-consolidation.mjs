import { createHash } from 'node:crypto';

const pin = r => ({ id: r.id, version: r.version, hash: r.hash });
const hash = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const text = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
const keys = (value, allowed) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => allowed.includes(k));
const semantic = r => ['CLAIM', 'METHOD', 'FLOW'].includes(r.kind);
const applicability = r => [r.kind, r.subject, r.scope, r.environment, r.metadata.claimType, r.metadata.preferenceKey,
  r.metadata.dimension, r.metadata.conditions ?? [], r.metadata.applicability ?? {}, r.times.validFrom, r.times.validTo];
const list = (ids, known, min = 1, max = 48) => Array.isArray(ids) && ids.length >= min && ids.length <= max
  && new Set(ids).size === ids.length && ids.every(id => typeof id === 'string' && known.has(id));

/** Validated suggestions only. Canonical memories are never edited by this service. */
export class MemoryConsolidation {
  constructor(engine) { this.engine = engine; }
  validate(value, input) {
    const groups = new Map(input.groups.map(g => [g.id, g])), records = new Map(input.records.map(r => [r.id, r]));
    if (!keys(value, ['examinedGroupIds', 'deferredGroupIds', 'operations', '__originStoneReceipt'])
      || !list(value.examinedGroupIds, groups, 0) || !list(value.deferredGroupIds, groups, 0)
      || value.examinedGroupIds.some(id => value.deferredGroupIds.includes(id))
      || value.examinedGroupIds.length + value.deferredGroupIds.length !== groups.size
      || !Array.isArray(value.operations) || value.operations.length > 24) throw new Error('Invalid shadow group coverage');
    const examined = new Set(value.examinedGroupIds);
    const operations = value.operations.map(op => {
      if (!keys(op, ['type', 'groupIds', 'recordIds', 'reason', 'evidence', 'relation', 'proposal'])
        || !['add-candidate', 'link-navigation', 'propose-supersession', 'keep-separate'].includes(op.type)
        || !list(op.groupIds, examined) || !list(op.recordIds, records) || !text(op.reason, 2000)
        || !Array.isArray(op.evidence) || !op.evidence.length || op.evidence.length > 16) throw new Error('Invalid shadow operation');
      const allowed = new Set(op.groupIds.flatMap(id => groups.get(id).recordIds));
      if (op.recordIds.some(id => !allowed.has(id))) throw new Error('Operation escaped examined groups');
      const evidence = op.evidence.map(ref => {
        const r = records.get(ref?.id);
        if (!keys(ref, ['id', 'version', 'quote', 'start', 'end']) || !r || !allowed.has(r.id)
          || r.kind !== 'E' || r.metadata.sourceKind !== 'host-visible-event' || r.version !== ref.version || !text(ref.quote, 4000)) throw new Error('Invalid shadow original evidence');
        const start = ref.start ?? r.body.indexOf(ref.quote), end = ref.end ?? start + ref.quote.length;
        if (ref.start !== undefined && !Number.isSafeInteger(ref.start) || ref.end !== undefined && !Number.isSafeInteger(ref.end)
          || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end !== start + ref.quote.length || r.body.slice(start, end) !== ref.quote
          || ref.start === undefined && r.body.indexOf(ref.quote, start + 1) !== -1) throw new Error('Shadow evidence requires one exact source span');
        return { ...pin(r), quote: ref.quote, start, end };
      });
      const selected = op.recordIds.map(id => records.get(id));
      if (op.type === 'link-navigation') {
        if (selected.length !== 2 || selected.some(r => !semantic(r))
          || !['equivalent', 'complements', 'alternative', 'conflict', 'condition'].includes(op.relation)) throw new Error('Invalid shadow relation');
      } else if (op.relation !== undefined) throw new Error('Unexpected shadow relation');
      if (op.type === 'propose-supersession' || op.relation === 'equivalent') {
        if (selected.length !== 2 || selected.some(r => !semantic(r) || !text(r.metadata.dimension ?? r.metadata.preferenceKey, 200))
          || hash(applicability(selected[0])) !== hash(applicability(selected[1]))) throw new Error('Distinct applicability must remain separate');
      }
      let proposal;
      if (op.type === 'add-candidate') {
        const p = op.proposal;
        if (!keys(p, ['kind', 'title', 'body', 'subject', 'dimension', 'conditions']) || !['CLAIM', 'METHOD', 'FLOW'].includes(p.kind)
          || !text(p.title, 200) || !text(p.body, 8000) || !text(p.subject, 200) || !text(p.dimension, 200)
          || !Array.isArray(p.conditions) || p.conditions.length > 16 || p.conditions.some(s => !text(s, 500))) throw new Error('Invalid shadow candidate');
        proposal = { ...p, scope: selected[0].scope, environment: selected[0].environment, automaticApproval: false };
      } else if (op.proposal !== undefined) throw new Error('Unexpected shadow candidate');
      return { type: op.type, groupIds: op.groupIds, records: selected.map(pin), reason: op.reason, evidence,
        ...(op.relation ? { relation: op.relation } : {}), ...(proposal ? { proposal } : {}) };
    });
    return { kind: 'consolidate', shadow: true, factsChanged: false, automaticApproval: false,
      examinedGroupIds: value.examinedGroupIds, deferredGroupIds: value.deferredGroupIds, operations, usage: value.__originStoneReceipt ?? null };
  }
  async compare(bundle, groupIds, access, agent, { signal, guard } = {}) {
    if (typeof this.engine.runtime?.consolidateMemories !== 'function') throw new Error('Shadow comparison requires the connected host model');
    const input = this.engine.memoryBundles.materialize(bundle, access, groupIds);
    signal?.throwIfAborted(); guard?.();
    const response = await this.engine.runtime.consolidateMemories({ ...input, signal }, agent);
    signal?.throwIfAborted(); guard?.();
    this.engine.memoryBundles.materialize(bundle, access, groupIds);
    return this.validate(response, input);
  }
}
