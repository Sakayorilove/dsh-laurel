import { createHash, randomUUID } from 'node:crypto';
import { activityResult, activityFailure } from './activity.mjs';
import { isMaintenanceControl } from './automatic-memory.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const copy = value => JSON.parse(JSON.stringify(value));
const pin = record => ({ id: record.id, version: record.version, hash: record.hash });
export const isMemoryJob = record => record?.metadata?.view === 'memory-job';
export const isInternalMemory = record => ['problem-episode', 'managed-skill', 'work-mode-binding', 'work-mode-scope-review', 'personal-convention-receipt'].includes(record?.metadata?.view) || record?.metadata?.sourceKind === 'personal-convention-excerpt-v1' || isMemoryJob(record) || isMaintenanceControl(record) || ['memory-maintenance-v1', 'memory-maintenance-v2'].includes(record?.metadata?.sourceKind);
const semantic = record => ['CLAIM', 'METHOD', 'FLOW'].includes(record.kind) && !isInternalMemory(record);
const original = record => record.kind === 'E' && record.metadata?.sourceKind === 'host-visible-event';
const bounded = (value, fallback, min, max, name) => {
  value ??= fallback;
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new TypeError(`${name} must be ${min}..${max}`);
  return value;
};
const owner = access => { if (!access.admin) throw new Error('Memory maintenance requires authenticated owner management'); };
const topicKey = record => String(record.metadata?.topic || record.metadata?.preferenceKey || record.subject || record.title).trim().slice(0, 200);
const waitBounded = async (promise, signal) => {
  signal.throwIfAborted();
  let abort;
  const stopped = new Promise((_, reject) => { abort = () => reject(signal.reason ?? new Error('Interrupted')); signal.addEventListener('abort', abort, { once: true }); });
  try { return await Promise.race([promise, stopped]); } finally { signal.removeEventListener('abort', abort); }
};
const titleOf = record => ({ ...pin(record), kind: record.kind, title: record.title, state: record.status,
  subject: record.subject, scope: record.scope, environment: record.environment, times: record.times,
  session: record.metadata?.session ?? null });

/** Derived navigation and durable bounded work share the canonical ACL/history/erase boundary. */
export class MemoryMaintenance {
  constructor(engine) { this.engine = engine; this.store = engine.store; this.running = new Map(); }
  pool(query, access) {
    return this.store.search(query ?? '', access, { kinds: ['CLAIM', 'METHOD', 'FLOW'], limit: 1000 }).filter(item => semantic(item.record));
  }
  groups(args = {}, access) {
    const page = this.store.page(access, { kinds: ['CLAIM', 'METHOD', 'FLOW'], limit: args.limit ?? 100, cursor: args.cursor,
      predicate: item => semantic(item.record) && (!args.query || `${item.record.title} ${item.record.body} ${topicKey(item.record)}`.toLocaleLowerCase().includes(args.query.toLocaleLowerCase())) });
    const buckets = new Map();
    for (const item of page.items) {
      const record = item.record, key = topicKey(record);
      const bucket = buckets.get(key) ?? [];
      bucket.push(item); buckets.set(key, bucket);
    }
    const groups = [...buckets].map(([topic, items]) => {
      const variants = new Map();
      for (const item of items) {
        const r = item.record;
        // Equal prose with different applicability is not a duplicate.
        const key = hash([r.body, r.kind, r.scope, r.environment, r.subject, r.metadata?.conditions ?? [], r.times.validFrom, r.times.validTo]);
        variants.set(key, [...(variants.get(key) ?? []), r.id]);
      }
      const duplicates = [...variants.values()].filter(ids => ids.length > 1);
      return { id: hash(topic).slice(0, 24), topic, count: items.length,
        reviewNeeded: items.some(item => item.record.status !== 'active' || item.status !== 'verified'),
        comparison: variants.size > 1 ? 'compare-applicability-and-meaning' : duplicates.length ? 'same-content-and-applicability' : 'single',
        // Different statements are a comparison queue, not a semantic contradiction verdict.
        conflictConfirmed: false, duplicates, records: items.map(item => ({ ...titleOf(item.record), evidenceStatus: item.status })) };
    });
    return { groups, scanned: groups.reduce((n, group) => n + group.count, 0), bounded: true, limit: args.limit ?? 100,
      nextCursor: page.nextCursor, countsArePageLocal: true,
      automaticMerge: false, automaticApproval: false };
  }
  compare(args, access) {
    if (!Array.isArray(args.ids) || !args.ids.length || args.ids.length > 20) throw new Error('Compare needs 1..20 explicit IDs');
    return { records: args.ids.map(id => {
      const item = this.store.read(id, access);
      if (!item || !semantic(item.record)) throw new Error('Comparison record unavailable');
      const evidence = this.evidence(item.record, access);
      return { ...item, originals: evidence.map(record => ({ ...titleOf(record), body: record.body,
        actor: record.metadata.actor, eventType: record.metadata.eventType })), checkedObject: 'Exact source chain; meaning still requires review' };
    }), automaticMerge: false };
  }
  evidence(record, access) {
    const found = new Map(), seen = new Set();
    const visit = (current, depth) => {
      if (depth > 8 || seen.size > 128) throw new Error('Evidence graph exceeds maintenance bound');
      if (seen.has(current.id)) return;
      seen.add(current.id);
      if (current.kind === 'E') { if (!isInternalMemory(current)) found.set(current.id, current); return; }
      for (const ref of current.sources) {
        const item = this.store.read(ref.id, access);
        if (!item) throw new Error('Evidence unavailable in current scope');
        visit(item.record, depth + 1);
      }
    };
    visit(record, 0);
    return [...found.values()];
  }
  knowledge(args = {}, access) {
    if (!args.operation || args.operation === 'index') {
      const result = args.organizedCursor && !args.cursor ? { groups: [], limit: args.limit ?? 100, nextCursor: null } : this.groups(args, access);
      // The semantic-record cursor and map cursor belong to different scans.
      const organized = !args.cursor || args.organizedCursor ? this.engine.organization.maps(access, { ...args, cursor: args.organizedCursor }) : { maps: [], nextCursor: null };
      return { topics: [...organized.maps.map(map => ({ id: map.id, title: map.topic, count: map.records.length, organized: true, aliases: map.aliases })), ...result.groups.map(group => ({ id: group.id, title: group.topic, count: group.count,
        reviewNeeded: group.reviewNeeded, comparison: group.comparison }))], bounded: true, limit: result.limit,
        nextCursor: result.nextCursor, organizedNextCursor: organized.nextCursor, countsArePageLocal: true,
        authority: 'Rebuildable navigation; record history remains authoritative' };
    }
    if (args.operation === 'diagnostics') {
      const pool = this.pool('', access), groups = this.groups({}, access).groups;
      return { bounded: true, scanLimit: 1000, records: pool.length, topics: groups.length,
        candidatesWithoutSources: pool.filter(item => !item.record.sources.length).map(item => pin(item.record)),
        sourceVersionChanges: pool.flatMap(item => item.record.sources.filter(ref => this.store.read(ref.id, access)?.record.version !== ref.version).map(ref => ({ record: pin(item.record), sourceId: ref.id, expectedVersion: ref.version }))),
        duplicateGroups: groups.filter(group => group.duplicates.length).map(group => ({ id: group.id, duplicates: group.duplicates })),
        largePages: groups.filter(group => group.count > 50).map(group => ({ id: group.id, count: group.count })),
        cache: 'none; every page is rebuilt under current source ACLs', automaticRepair: false };
    }
    if (args.operation !== 'read') throw new Error('Unknown knowledge operation');
    if (args.id?.startsWith('memory-map-')) return this.engine.organization.page(args.id, access);
    const page = this.store.page(access, { kinds: ['CLAIM', 'METHOD', 'FLOW'], limit: args.limit ?? 100, cursor: args.cursor,
      predicate: item => semantic(item.record) && hash(topicKey(item.record)).slice(0, 24) === args.id });
    const records = page.items;
    if (!records.length) throw new Error('Topic unavailable in current scope');
    const group = { id: args.id, topic: topicKey(records[0].record), comparison: 'compare-applicability-and-meaning' };
    const section = item => item.record.kind === 'METHOD' || item.record.kind === 'FLOW' ? 'procedures'
      : item.record.metadata?.eventType === 'decision' ? 'decisions' : 'assertions';
    const confirmed = records.filter(item => item.record.status === 'active' && item.status === 'verified');
    const pending = records.filter(item => !confirmed.includes(item));
    const all = new Map();
    for (const item of records) for (const source of this.evidence(item.record, access)) all.set(source.id, titleOf(source));
    return { id: group.id, title: group.topic, sections: Object.fromEntries(['assertions', 'decisions', 'procedures'].map(name => [name,
      confirmed.filter(item => section(item) === name).map(item => ({ ...titleOf(item.record), body: item.record.body, sources: item.record.sources }))])),
      pending: pending.map(item => ({ ...titleOf(item.record), body: item.record.body, evidenceStatus: item.status, sources: item.record.sources })), nextCursor: page.nextCursor,
      originals: [...all.values()], comparison: group.comparison, conflictConfirmed: false,
      authority: 'Derived from currently readable record versions; no additional truth store', automaticExecution: false };
  }
  create(args = {}, access) {
    if (args.strategy === 'shadow') return this.createShadow(args, access);
    if (args.strategy !== undefined) throw new Error('Unknown maintenance strategy');
    if (!access.project) throw new Error('Maintenance requires a project scope');
    const maxCalls = bounded(args.maxCalls, 8, 1, 32, 'maxCalls');
    let selected;
    if (args.ids !== undefined) {
      if (!Array.isArray(args.ids) || !args.ids.length || args.ids.length > 30) throw new Error('Maintenance needs 1..30 selected IDs');
      selected = [...new Set(args.ids)].map(id => this.store.read(id, access));
      if (selected.some(item => !item || isInternalMemory(item.record))) throw new Error('Maintenance input unavailable');
    } else selected = this.pool(args.query, access).slice(0, 20);
    if (!selected.length) throw new Error('No readable maintenance inputs');
    const inputs = new Map(), steps = [];
    for (const item of selected) {
      const record = item.record;
      if (!semantic(record) && !original(record)) throw new Error('Only semantic records and captured originals may enter maintenance');
      inputs.set(record.id, record);
      for (const source of this.evidence(record, access)) inputs.set(source.id, source);
      if (semantic(record)) steps.push({ kind: args.automatic ? 'adopt' : 'review', id: record.id });
    }
    // Search matching originals across readable sessions; they remain comparison evidence only.
    if (args.crossSession !== false) for (const item of selected.filter(item => semantic(item.record))) {
      const related = this.store.search(item.record.subject || item.record.title, access, { kind: 'E', limit: 8 });
      for (const next of related) if (original(next.record) && next.status === 'verified') inputs.set(next.record.id, next.record);
    }
    const originals = [...inputs.values()].filter(original);
    if (args.extract === true && originals.length) {
      const chunk = Math.min(12, this.engine.memoryScheduler?.config.extractionMaxRecords ?? 8);
      for (let i = 0; i < originals.length; i += chunk) steps.push({ kind: 'extract', ids: originals.slice(i, i + chunk).map(record => record.id) });
    }
    if (!steps.length || inputs.size > 200) throw new Error('No work or maintenance snapshot exceeds bound');
    const snapshot = [...inputs.values()].map(record => ({ ...pin(record), evidenceStatus: this.store.read(record.id, access).status }));
    if (args.automatic && steps.some(s => s.kind === 'adopt')) steps.push({ kind: 'organize' });
    const fingerprint = hash({ snapshot, steps, automatic: args.automatic === true, project: access.project, mode: access.mode ?? 'real' });
    const existing = this.jobs(access, { states: ['queued', 'paused', 'running', 'failed', 'budget-held'] }).find(job => job.fingerprint === fingerprint && !['cancelled', 'stale'].includes(job.state));
    if (existing) return existing;
    const data = { state: 'queued', automatic: args.automatic === true, fingerprint, binding: { workspace: access.workspace ?? null, task: access.task ?? null, environment: hash(access.environment ?? {}) }, snapshot, steps, cursor: 0, results: [], calls: 0, maxCalls,
      attempts: 0, elapsedMs: 0, createdCandidates: args.automatic ? selected.filter(i => semantic(i.record)).map(i => i.record.id) : [], originSession: access.session ?? null, lease: null, lastError: null };
    const record = this.store.put({ id: `maintenance-${randomUUID()}`, kind: 'E', title: 'Bounded memory maintenance', body: JSON.stringify(data),
      scope: { level: 'project', project: access.project }, sources: snapshot.map(({ id, version }) => ({ id, version })),
      metadata: { view: 'memory-job', sourceKind: 'memory-maintenance-v1' } }, access);
    return { ...data, id: record.id, version: record.version, stale: false };
  }
  createShadow(args, access) {
    const maxCalls = bounded(args.maxCalls, 4, 1, 32, 'maxCalls');
    const bundle = this.engine.memoryBundles.build(args, access);
    if (!bundle.groups.length) return { state: 'input-held', shadow: true, bundle, factsChanged: false };
    const snapshot = bundle.readset;
    const binding = { workspace: access.workspace ?? null, task: access.task ?? null, environment: hash(access.environment ?? {}) };
    const fingerprint = hash({ strategy: 'shadow-v1', snapshot, groups: bundle.groups, deferred: bundle.deferred, binding,
      project: access.project, mode: access.mode ?? 'real', automatic: args.automatic === true });
    // Completed identical readsets are reusable; no extraction watermark is modified.
    const page = this.jobPage(access, { limit: 1000 });
    const existing = page.jobs.find(j => j.workflow === 'shadow' && j.fingerprint === fingerprint && !j.stale && !['cancelled', 'stale'].includes(j.state));
    if (existing) return existing;
    const data = { workflow: 'shadow', state: 'queued', automatic: args.automatic === true, shadow: true, factsChanged: false,
      fingerprint, binding, bundle, snapshot, steps: [{ kind: 'consolidate', groupIds: bundle.groups.map(g => g.id) }], cursor: 0,
      results: [], calls: 0, maxCalls, attempts: 0, elapsedMs: 0, createdCandidates: [], originSession: access.session ?? null, lease: null, lastError: null };
    const record = this.store.put({ id: `maintenance-${randomUUID()}`, kind: 'E', title: 'Shadow memory comparison', body: JSON.stringify(data),
      scope: { level: 'project', project: access.project }, sources: snapshot.map(({ id, version }) => ({ id, version })),
      metadata: { view: 'memory-job', sourceKind: 'memory-maintenance-v1' } }, access);
    return { ...data, id: record.id, version: record.version, stale: false };
  }
  job(id, access) {
    const item = this.store.read(id, access);
    if (!item || !isMemoryJob(item.record)) throw new Error('Maintenance job unavailable');
    const data = JSON.parse(item.record.body);
    if (data.binding && (data.binding.workspace !== (access.workspace ?? null) || data.binding.task !== (access.task ?? null))) throw new Error('Maintenance job unavailable in this workspace/task');
    const stale = data.binding?.environment !== undefined && data.binding.environment !== hash(access.environment ?? {}) || data.snapshot.some(ref => {
      const current = this.store.read(ref.id, access);
      return !current || current.record.version !== ref.version || current.record.hash !== ref.hash || ref.evidenceStatus !== undefined && current.status !== ref.evidenceStatus || ['revoked', 'deleted'].includes(current.record.status);
    });
    return { ...data, id, version: item.record.version, createdAt:item.record.createdAt, updatedAt:item.record.updatedAt, stale,
      ...(stale ? { state: 'stale', results: [], createdCandidates: [], lastError: 'Inputs changed; create a fresh snapshot' } : {}) };
  }
  jobPage(access, args = {}) {
    const page = this.store.page(access, { view: 'memory-job', states: args.states, limit: args.limit ?? 100, cursor: args.cursor,
      predicate: item => { const data = JSON.parse(item.record.body); return !data.binding || data.binding.workspace === (access.workspace ?? null) && data.binding.task === (access.task ?? null); } });
    return { jobs: page.items.map(item => this.job(item.record.id, access)), nextCursor: page.nextCursor };
  }
  jobs(access, args = {}) {
    return this.jobPage(access, args).jobs;
  }
  save(job, patch, access) {
    const { id, version, stale, ...data } = { ...job, ...copy(patch) };
    const record = this.store.revise(id, version, { body: JSON.stringify(data), sources: data.snapshot.map(({ id, version }) => ({ id, version })) }, access);
    return { ...data, id, version: record.version, stale: false };
  }
  run(args, access, agent) {
    return this.engine.activity.run('memory', 'store', access, () => this._run(args, access, agent), result => ({
      ...activityResult(result), ...(result.failure ? { technical: result.failure.code } : {}), count: result.cursor, unit: '项',
      metrics: [{ label: '检查记录', value: result.cursor, unit: '条' }, { label: '耗时', value: result.elapsedMs, unit: 'ms' }] }));
  }
  async _run(args, access, agent) {
    let job = this.job(args.id, access);
    if (args.expectedVersion !== job.version) throw new Error('Maintenance version changed; reload before continuing');
    if (job.stale || ['cancelled', 'completed'].includes(job.state)) throw new Error('Job is stale or finished');
    if (this.running.size || job.lease && job.lease.until > Date.now()) throw new Error('Maintenance is already running; expired leases can be resumed');
    const maxMillis = bounded(args.maxMillis, 15000, 100, 20000, 'maxMillis');
    const maxSteps = bounded(args.maxSteps, 1, 1, 3, 'maxSteps');
    const controller = new AbortController(), began = performance.now();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(maxMillis), ...(args.signal ? [args.signal] : [])]);
    const enabled = () => {
      if (job.automatic) {
        const settings = this.engine.settings({}, access);
        if (settings.paused || !settings.maintenanceEnabled) throw new Error('Automatic maintenance is disabled');
        if (job.workflow === 'shadow' && !settings.memoryConsolidationEnabled) throw new Error('Automatic shadow comparison is disabled');
        if (job.steps[job.cursor]?.kind === 'extract' && settings.extraction === false) throw new Error('Automatic extraction is disabled');
      }
    };
    this.running.set(job.id, { controller, access: { ...access } });
    try {
      signal.throwIfAborted();
      const route = (this.engine.runtime?.auxiliaryRoute?.(agent) ?? this.engine.runtime?.route?.(agent));
      if ((job.automatic || job.workflow === 'shadow') && job.modelRoute && hash(job.modelRoute) !== hash(route)) return this.save(job, { state: 'stale', lastError: 'Model route changed; select a new snapshot' }, access);
      job = this.save(job, { state: 'running', attempts: job.attempts + 1, lastError: null, failure: null, budgetScope: null, nextAt: null,
        ...((job.automatic || job.workflow === 'shadow') && route ? { modelRoute: route, policyVersion: 'evidence-maintainer-v1' } : {}),
        lease: { id: randomUUID(), until: Date.now() + maxMillis + 1000 } }, access);
      for (let n = 0; n < maxSteps && job.cursor < job.steps.length; n++) {
        signal.throwIfAborted();
        enabled();
        const latest = this.job(job.id, access);
        if (latest.stale || latest.version !== job.version) throw new Error('Maintenance inputs or job changed');
        const step = job.steps[job.cursor];
        let result;
        const adoptionEligible = step.kind === 'adopt' && this.engine.automaticMemory.preflight(this.store.read(step.id, access)?.record ?? {id:step.id}, access).eligible;
        const model = step.kind === 'consolidate' || step.kind === 'extract' || step.kind === 'adopt' && adoptionEligible && typeof this.engine.runtime?.reviewMemories === 'function' || step.kind === 'organize' && typeof this.engine.runtime?.organizeMemories === 'function' && job.createdCandidates.some(id => this.store.read(id, access)?.record.status === 'active') || step.kind === 'review' && args.semantic !== false && typeof this.engine.runtime?.reviewMemories === 'function';
        if (model) {
          if (job.calls >= job.maxCalls) { job = this.save(job, { state: 'budget-held', budgetScope: 'job', lease: null, lastError: '本任务的调用预算已用完。' }, access); break; }
          const reservedTokens = step.kind === 'extract' ? 20000 + job.snapshot.reduce((n, ref) => n + Buffer.byteLength(JSON.stringify(this.store.read(ref.id, access)?.record ?? {})), 0) : 100000;
          if (job.automatic && !this.engine.memoryScheduler.reserve(access, reservedTokens, maxMillis)) {
            job = this.save(job, { state: 'budget-held', budgetScope: 'project', nextAt: Date.parse(`${new Date(Date.now() + 86400000).toISOString().slice(0,10)}T00:00:00Z`), lease: null, lastError: '项目今日自动维护预算已用完或不足以预留下一步；下个 UTC 日恢复。'  }, access); break;
          }
          // Persist before inference: crash/cancellation still consumes the finite attempt budget.
          job = this.save(job, { calls: job.calls + 1 }, access);
        }
        if (step.kind === 'consolidate') {
          result = await waitBounded(this.engine.memoryConsolidation.compare(job.bundle, step.groupIds, access, agent, { signal,
            guard: () => { enabled(); const live = this.job(job.id, access); if (live.stale || live.version !== job.version || live.state === 'cancelled') throw new Error('Maintenance changed during comparison'); } }), signal);
        } else if (step.kind === 'organize') {
          result = await waitBounded(this.engine.organization.organize(job.createdCandidates, access, agent, { signal,
            guard: () => { enabled(); const live = this.job(job.id, access); if (live.stale || live.version !== job.version || live.state === 'cancelled') throw new Error('Maintenance changed during organization'); } }), signal);
        } else if (step.kind === 'adopt') {
          const target = this.store.read(step.id, access);
          if (!target || target.record.status === 'revoked') { result = { kind: 'adopt', state: 'unavailable' }; }
          else result = { kind: 'adopt', ...await waitBounded(this.engine.automaticMemory.consider(target.record, access, agent, { signal, progress: job.adoptionProgress ?? undefined,
            originals: job.snapshot.map(ref => this.store.read(ref.id, access)?.record).filter(record => record && original(record)),
            guard: () => { enabled(); const live = this.job(job.id, access); if (live.stale || live.version !== job.version || live.state === 'cancelled') throw new Error('Maintenance changed during adoption'); } }), signal) };
        } else if (step.kind === 'extract') {
          if (!this.engine.runtime?.proposeMemories) throw new Error('Extraction requires the connected host model');
          const extracted = await waitBounded(this.engine._extract({ records: step.ids, eventType: 'maintenance', signal }, access, agent, `${job.fingerprint}:${job.cursor}`), signal);
          result = { kind: 'extract', candidateIds: extracted.candidates.map(record => record.id), usage: extracted.usage ?? null, automaticApproval: false };
          if (job.automatic) job = this.save(job, { steps: [...job.steps.filter(s => s.kind !== 'organize'), ...result.candidateIds.map(id => ({ kind: 'adopt', id })), { kind: 'organize' }] }, access);
        } else {
          const target = this.store.read(step.id, access);
          if (!target) throw new Error('Review target unavailable');
          const originals = job.snapshot.map(ref => this.store.read(ref.id, access)?.record).filter(record => record && (original(record) || record.metadata?.sourceKind === 'owner-management'));
          const grounding = target.record.sources.map(ref => ({ ...ref, current: this.store.read(ref.id, access)?.record.version === ref.version }));
          result = { kind: 'review', target: pin(target.record), grounding, semanticStatus: 'not-evaluated',
            checkedObject: 'Source identity and exact source anchors only', automaticApproval: false };
          if (model) {
            const review = await waitBounded(this.engine.runtime.reviewMemories({ target: target.record, originals, signal }, agent), signal);
            result = { ...result, ...this.validateReview(review, target.record, originals), semanticStatus: 'model-suggestion', usage: review.__originStoneReceipt ?? null };
          }
        }
        signal.throwIfAborted();
        enabled();
        if (result.kind === 'consolidate' && result.deferredGroupIds.length) {
          const steps = copy(job.steps); steps[job.cursor].groupIds = result.deferredGroupIds;
          job = this.save(job, { steps, results: [...job.results, result], ...(job.calls >= job.maxCalls
            ? { state: 'budget-held', budgetScope: 'job', lastError: '本任务的调用预算已用完；未完成证据组保留。' } : {}) }, access);
          if (job.state === 'budget-held') break;
          continue;
        }
        if (result.state === 'review-incomplete') {
          job = this.save(job, { adoptionProgress: result.progress, results: [...job.results, { ...result, progress: undefined }] }, access);
          continue;
        }
        if (job.adoptionProgress) job = this.save(job, { adoptionProgress: null }, access);
        if (result.additionalCandidates?.length) job = this.save(job, { steps: [...job.steps.filter(s => s.kind !== 'organize'), ...result.additionalCandidates.map(id => ({ kind: 'adopt', id })), { kind: 'organize' }],
          createdCandidates: [...new Set([...job.createdCandidates, ...result.additionalCandidates])] }, access);
        if (result.state === 'committed') {
          const changed = new Set(result.after.map(r => r.id));
          const snapshot = job.snapshot.map(ref => { const item = changed.has(ref.id) && this.store.read(ref.id, access); return item ? { ...pin(item.record), evidenceStatus: item.status } : ref; });
          job = this.save(job, { snapshot }, access);
        }
        if (this.job(job.id, access).stale) throw new Error('Inputs changed during inference; result discarded');
        job = this.save(job, { cursor: job.cursor + 1, results: [...job.results, result],
          createdCandidates: [...new Set([...job.createdCandidates, ...(result.candidateIds ?? [])])] }, access);
      }
      job = this.save(job, { state: job.cursor === job.steps.length ? 'completed' : job.state === 'budget-held' ? 'budget-held' : 'paused',
        lease: null, elapsedMs: job.elapsedMs + Math.round(performance.now() - began) }, access);
      return job;
    } catch (error) {
      if (this.closed) return { ...job, state: 'paused', lastError: 'Runtime closed; resume after lease expiry' };
      const current = this.job(job.id, access);
      const diagnostic = activityFailure(signal.aborted ? signal.reason : error);
      const failure = { code: diagnostic.technical, phase: ['extract', 'adopt', 'review', 'organize', 'consolidate'].includes(job.steps[job.cursor]?.kind) ? job.steps[job.cursor].kind : 'maintenance' };
      const reason = ({ TIMEOUT: '本步处理超时；已完成部分和原文保留，可稍后继续。', ABORT_ERR: '本步已中断；已完成部分和原文保留。', INVALID_RESPONSE: '模型返回格式不符合要求；原文保留。', OUTPUT_LIMIT: '模型输出达到限额；原文保留。', CONTEXT_WINDOW_EXCEEDED: '维护输入超过模型容量；请缩小整理范围。' })[failure.code] || '本步处理失败；原文保留。请查看安全诊断码和处理阶段。';
      if (!current.stale && current.version === job.version && current.state !== 'cancelled') {
        job = this.save(current, { state: signal.aborted ? 'paused' : 'failed', lease: null,
          lastError: reason, failure,
          elapsedMs: current.elapsedMs + Math.round(performance.now() - began) }, access);
      } else job = current;
      return job;
    } finally { this.running.delete(job.id); }
  }
  validateReview(value, target, originals) {
    if (!value || !['supported', 'narrow', 'conflict', 'unresolved'].includes(value.suggestion)
      || typeof value.reason !== 'string' || value.reason.length > 2000 || !Array.isArray(value.sources) || !value.sources.length || value.sources.length > 12) throw new Error('Malformed grounded review');
    const sources = value.sources.map(ref => {
      const record = originals.find(record => record.id === ref.id && record.version === ref.version);
      if (ref.whole === true) {
        if (!record || Object.keys(ref).some(key => !['id', 'version', 'whole'].includes(key))) throw new Error('Review whole-source reference requires an exact supplied id and version only');
        ref = { id: record.id, version: record.version, quote: record.body, start: 0, end: record.body.length };
      }
      if (!record || typeof ref.quote !== 'string' || !ref.quote.trim() || ref.quote.length > 4000) throw new Error('Review source unavailable');
      const start = ref.start ?? record.body.indexOf(ref.quote), end = ref.end ?? start + ref.quote.length;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || record.body.slice(start, end) !== ref.quote
        || ref.start === undefined && record.body.indexOf(ref.quote, start + 1) !== -1) throw new Error('Review quote does not identify one exact source span');
      return { id: record.id, version: record.version, quote: ref.quote, start, end, session: record.metadata?.session ?? null };
    });
    return { target: pin(target), suggestion: value.suggestion, reason: value.reason, sources, automaticApproval: false };
  }
  close() { this.closed = true; for (const { controller } of this.running.values()) controller.abort(); }
  interrupt(access) {
    for (const { controller, access: running } of this.running.values()) if (running.owner === access.owner && running.domain === access.domain
      && running.project === access.project && running.mode === access.mode) controller.abort(new Error('Foreground work resumed'));
  }
  metrics(access) {
    const jobs = []; let cursor;
    do { const page = this.jobPage(access, { cursor, limit: 1000 }); jobs.push(...page.jobs); cursor = page.nextCursor; } while (cursor);
    const rows = jobs.flatMap(job => job.results);
    return { jobs: jobs.length, completed: jobs.filter(job => job.state === 'completed').length,
      pendingSteps: jobs.filter(job => !['cancelled', 'stale'].includes(job.state)).reduce((n, job) => n + job.steps.length - job.cursor, 0),
      modelCallAttempts: jobs.reduce((n, job) => n + job.calls, 0), elapsedMs: jobs.reduce((n, job) => n + job.elapsedMs, 0),
      reviewedCandidates: rows.filter(row => row.kind === 'review').length,
      createdCandidates: jobs.reduce((n, job) => n + job.createdCandidates.length, 0),
      staleJobs: jobs.filter(job => job.stale).length,
      humanDecisions: this.pool('', access).filter(item => item.record.metadata?.checkedBy === 'authenticated-owner-review').length,
      providerTokens: rows.filter(row => row.usage && Number.isSafeInteger(row.usage.totalTokens)).length === jobs.reduce((n, job) => n + job.calls, 0)
        ? rows.reduce((n, row) => n + (row.usage?.totalTokens ?? 0), 0) : null,
      quality: this.engine.learning.evaluation('metrics', {}, access),
      correctness: null, netSavings: null, humanReviewMinutes: null,
      measurement: 'Persisted scoped work counters; correctness, causal savings and human time require a frozen evaluation or explicit observations',
      costReport: { action: 'context_usage', args: { scope: 'session' } } };
  }
  dispatch(args = {}, access, agent) {
    owner(access);
    switch (args.operation ?? 'list') {
      case 'groups': return this.groups(args, access);
      case 'compare': return this.compare(args, access);
      case 'create': return this.create(args, access);
      case 'list': return { ...this.jobPage(access, args), metrics: this.metrics(access) };
      case 'get': return this.job(args.id, access);
      case 'run': return this.run(args, access, agent);
      case 'budget': {
        const job = this.job(args.id, access);
        if (job.version !== args.expectedVersion || job.stale || !['budget-held', 'failed', 'paused'].includes(job.state)) throw new Error('Reload a resumable job before changing its budget');
        const maxCalls = bounded(args.maxCalls, job.maxCalls + 8, job.maxCalls + 1, 32, 'maxCalls');
        return this.save(job, { maxCalls, state: 'paused' }, access);
      }
      case 'cancel': {
        const job = this.job(args.id, access);
        if (job.version !== args.expectedVersion) throw new Error('Maintenance version changed; reload first');
        this.running.get(job.id)?.controller.abort();
        return this.save(job, { state: 'cancelled', lease: null }, access);
      }
      case 'metrics': return { ...this.metrics(access), budget: this.engine.memoryScheduler.budget(access) };
      case 'changes': return this.engine.automaticMemory.changes(access, args);
      case 'decisions': return this.engine.automaticMemory.changes(access, { ...args, decisions: true });
      case 'undo': return this.engine.automaticMemory.undo(args, access);
      case 'decide': return this.engine.automaticMemory.decide(args, access);
      default: throw new Error('Unknown memory maintenance operation');
    }
  }
}
