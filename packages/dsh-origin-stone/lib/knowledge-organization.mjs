import { createHash } from 'node:crypto';
const hash = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const pin = r => ({ id: r.id, version: r.version, hash: r.hash });
function sourceSnippet(record, quote) {
  const start = typeof quote === 'string' && quote.trim() && quote.length <= 1600 ? record?.body.indexOf(quote) : -1;
  if (start === undefined || start < 0) return null;
  return { recordId: record.id, quote, source: { ...pin(record), start, end: start + quote.length } };
}
const applicability = r => [r.subject, r.kind, r.scope, r.environment, r.metadata.claimType, r.metadata.preferenceKey,
  r.metadata.conditions ?? [], r.metadata.applicability ?? {}, r.times.validFrom, r.times.validTo, r.times.event, r.times.spoken];

/** Rebuildable, source-pinned semantic navigation. It never alters the canonical facts. */
export class KnowledgeOrganization {
  constructor(engine) { this.engine = engine; this.store = engine.store; }
  maps(access, args = {}) {
    const p = this.store.page(access, { view: 'memory-map', cursor: args.cursor, limit: args.limit ?? 30,
      predicate: i => i.status === 'verified' && (!args.query || i.record.body.toLocaleLowerCase().includes(args.query.toLocaleLowerCase())) });
    return { maps: p.items.map(i => ({ id: i.record.id, version: i.record.version, ...JSON.parse(i.record.body) })), nextCursor: p.nextCursor };
  }
  page(id, access) {
    const item = this.store.read(id, access);
    if (!item || item.record.metadata.view !== 'memory-map' || item.status !== 'verified') throw new Error('Organized topic is stale or unavailable; use exact record search');
    const data = JSON.parse(item.record.body), records = data.records.map(ref => this.store.read(ref.id, access));
    if (records.some((i, n) => !i || i.status !== 'verified' || i.record.version !== data.records[n].version
      || i.record.hash !== data.records[n].hash || i.record.status !== 'active')) throw new Error('Organized topic changed; rebuild or search originals');
    const ids = new Set(records.map(i => i.record.id));
    // Derive locators from the authorized current records, including for maps persisted by older versions.
    const summary = data.summary.map(({ recordId, quote }) => {
      const snippet = sourceSnippet(records.find(row => row.record.id === recordId)?.record, quote);
      if (!snippet) throw new Error('Organized topic has an invalid source snippet');
      return snippet;
    });
    return { id, title: data.topic, aliases: data.aliases, summary, relations: data.relations.filter(e => ids.has(e.from) && ids.has(e.to)),
      sections: { assertions: records.filter(i => i.record.kind === 'CLAIM').map(i => ({ ...pin(i.record), title: i.record.title, body: i.record.body, scope: i.record.scope, times: i.record.times, sources: i.record.sources })),
        decisions: [], procedures: records.filter(i => i.record.kind !== 'CLAIM').map(i => ({ ...pin(i.record), title: i.record.title, body: i.record.body, scope: i.record.scope, sources: i.record.sources })) },
      pending: [], originals: [...new Map(records.flatMap(i => this.engine.memory.evidence(i.record, access)).map(r => [r.id, { ...pin(r), title: r.title }])).values()],
      coverage: data.coverage, authority: 'Derived navigation with exact source snippets; originals remain authoritative', automaticExecution: false };
  }
  async organize(ids, access, agent, { signal, guard } = {}) {
    const input = new Map();
    for (const id of ids.slice(0, 20)) {
      const item = this.store.read(id, access);
      if (!item || item.status !== 'verified' || item.record.status !== 'active') continue;
      input.set(id, item.record);
      for (const related of this.store.search(item.record.subject || item.record.title, access, { kinds: ['CLAIM','METHOD','FLOW'], verifiedOnly: true, limit: 8 })) {
        if (related.record.status === 'active') input.set(related.record.id, related.record);
      }
    }
    const records = [...input.values()].slice(0, 40);
    input.clear(); for (const record of records) input.set(record.id, record);
    if (!records.length || !this.engine.runtime?.organizeMemories) return { kind: 'organize', state: 'no-eligible-knowledge', maps: [] };
    if (Buffer.byteLength(JSON.stringify(records)) > 96000) return { kind: 'organize', state: 'input-too-large', maps: [], omitted: records.map(pin) };
    const response = await this.engine.runtime.organizeMemories({ records, signal }, agent);
    signal?.throwIfAborted(); guard?.();
    if (!Array.isArray(response.groups) || response.groups.length > 12) throw new Error('Invalid organization groups');
    const prepared = response.groups.map(group => {
      if (typeof group.topic !== 'string' || !group.topic.trim() || group.topic.length > 200 || !Array.isArray(group.recordIds) || !group.recordIds.length || group.recordIds.length > 40
        || group.recordIds.some(id => !input.has(id)) || new Set(group.recordIds).size !== group.recordIds.length) throw new Error('Organization escaped selected records');
      const selected = group.recordIds.map(id => input.get(id));
      const aliases = group.aliases ?? [], relations = group.relations ?? [], summary = group.summary ?? [];
      if (!Array.isArray(aliases) || aliases.length > 12 || aliases.some(s => typeof s !== 'string' || !s.trim() || s.length > 100)
        || !Array.isArray(relations) || relations.length > 60 || !Array.isArray(summary) || summary.length > 12) throw new Error('Organization exceeds bounded schema');
      const snippets = summary.map(({ recordId, quote }) => {
        const snippet = sourceSnippet(selected.find(record => record.id === recordId), quote);
        if (!snippet) throw new Error('Summary must contain exact source snippets');
        return snippet;
      });
      for (const edge of relations) {
        const left = selected.find(r => r.id === edge.from), right = selected.find(r => r.id === edge.to);
        if (!left || !right || edge.from === edge.to || !['equivalent', 'complements', 'alternative', 'conflict', 'condition'].includes(edge.type)) throw new Error('Invalid organization relation');
        if (edge.type === 'equivalent' && hash(applicability(left)) !== hash(applicability(right))) throw new Error('Cannot merge distinct subjects, times or applicability');
      }
      return { topic: group.topic.trim(), aliases, records: selected.map(pin), summary: snippets, relations,
        coverage: { selectedIds: records.map(r => r.id), includedIds: group.recordIds, exhaustive: false, missingIds: records.filter(r => !group.recordIds.includes(r.id)).map(r => r.id) } };
    });
    const maps = this.store._transaction(() => {
      signal?.throwIfAborted(); guard?.();
      for (const r of records) { const i = this.store.read(r.id, access); if (!i || i.status !== 'verified' || i.record.version !== r.version || i.record.hash !== r.hash || i.record.status !== 'active') throw new Error('Organization read set changed'); }
      return prepared.map(data => {
        const id = `memory-map-${hash([access.project, access.workspace, access.mode ?? 'real', data.topic, data.records.map(r => r.id).sort()]).slice(0, 32)}`;
        const old = this.store._raw(id);
        const record = this.store._normalize({ id, kind: 'E', title: data.topic, body: JSON.stringify(data), scope: { level: 'project', project: access.project },
          sources: data.records, metadata: { view: 'memory-map', sourceKind: 'memory-maintenance-v2' } }, access, old ?? undefined);
        this.store._save(record, 'organize-navigation'); return pin(record);
      });
    });
    return { kind: 'organize', state: 'organized', maps, usage: response.__originStoneReceipt ?? null, canonicalFactsChanged: false, examined: records.length };
  }
  equivalences(records, access) {
    const ids = new Set(records.map(i => i.record.id)), parents = new Map();
    const root = id => { const p = parents.get(id); if (!p || p === id) return id; const r = root(p); parents.set(id, r); return r; };
    for (const map of this.maps(access).maps) for (const edge of map.relations) {
      if (edge.type !== 'equivalent' || !ids.has(edge.from) || !ids.has(edge.to)) continue;
      const a = records.find(i => i.record.id === edge.from), b = records.find(i => i.record.id === edge.to);
      if (hash(applicability(a.record)) === hash(applicability(b.record))) {
        const left = root(edge.from), right = root(edge.to);
        if (left !== right) parents.set([left, right].sort()[1], [left, right].sort()[0]);
      }
    }
    return new Map([...ids].filter(id => root(id) !== id).map(id => [id, root(id)]));
  }
}
