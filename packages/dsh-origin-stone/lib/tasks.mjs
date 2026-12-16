import { randomUUID } from 'node:crypto';
import { checkConditions } from './policy.mjs';

const stepStates = new Set(['pending', 'running', 'done', 'blocked', 'unknown', 'skipped']);
const taskStates = new Set(['open', 'done', 'blocked', 'cancelled']);
const plain = value => JSON.parse(JSON.stringify(value));
function toolsFor(contract = {}) { return [...new Set([...(contract.requires ?? []), ...(contract.tools ?? [])])]; }
function prerequisitesFor(contract = {}, access) {
  return (contract.prerequisites ?? []).flatMap(condition => typeof condition === 'string'
    ? (access.satisfiedPrerequisites ?? []).includes(condition) ? [] : [`Unverified prerequisite: ${condition}`]
    : checkConditions([condition], access));
}
function requireText(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} must be nonempty`);
  return value.trim();
}
function publicTask(item) {
  if (!item || item.record.kind !== 'STATE' || item.record.metadata?.view !== 'task') throw new Error('Task unavailable in this scope');
  return item;
}
function scopeFor(access) {
  if (access.project) return { level: 'project', project: access.project };
  if (access.workspace) return { level: 'workspace', workspace: access.workspace };
  if (access.session) return { level: 'session', session: access.session };
  throw new Error('Task requires an explicit project, workspace or session identity');
}
function normalizeSteps(steps, read, access) {
  if (!Array.isArray(steps) || steps.length > 200) throw new Error('steps must be an array of at most 200 items');
  const ids = new Set();
  return steps.map((step, i) => {
    const id = requireText(step.id ?? `step-${i + 1}`, 'step.id');
    if (ids.has(id)) throw new Error(`Duplicate step ${id}`);
    ids.add(id);
    const status = step.status ?? 'pending';
    if (!stepStates.has(status)) throw new Error(`Invalid step status ${status}`);
    const evidence = Array.isArray(step.evidence) ? [...new Set(step.evidence)] : [];
    for (const sourceId of evidence) {
      const source = read(sourceId, access);
      if (!source || source.status !== 'verified') throw new Error(`Completion evidence unavailable or requires review: ${sourceId}`);
      if (status === 'done' && (source.record.kind !== 'E' ||
        !((source.record.metadata?.eventType === 'tool/result' && source.record.metadata.isError !== true) ||
          source.record.metadata?.sourceKind === 'owner-management'))) throw new Error('Completion requires an observed tool result or owner-management evidence');
    }
    if (status === 'done' && evidence.length === 0) throw new Error(`Completed step ${id} requires readable evidence`);
    return { id, title: requireText(step.title, 'step.title'), status, evidence, note: String(step.note ?? ''),
      requires: Array.isArray(step.requires) ? step.requires.map(String) : [],
      ...(status === 'done' ? { completionCheckedObject: 'Readable observed result, not proof of semantic relevance or objective success', semanticVerified: false } : {}) };
  });
}
function stepSources(steps) {
  return [...new Set(steps.flatMap(step => step.evidence))].map(id => ({ id }));
}
function bodyOf(meta) {
  return JSON.stringify({ goal: meta.goal, constraints: meta.constraints, steps: meta.steps, next: meta.next,
    unknownOperations: meta.unknownOperations, conflicts: meta.conflicts, state: meta.state }, null, 2);
}

/** Task templates and live runs share the versioned store, never a second progress file. */
export class TaskService {
  constructor(store) { this.store = store; }

  get(id, access) { return publicTask(this.store.read(id, access)); }

  matchFlow({ query = '', tools = [] } = {}, access) {
    const known = Array.isArray(access.availableTools);
    const available = new Set(access.availableTools ?? []);
    return this.store.search(query, access, { kind: 'FLOW', limit: 30 }).filter(item =>
      item.record.status === 'active' && item.status === 'verified').map(item => {
      const contract = item.record.metadata?.contract ?? {};
      const required = toolsFor(contract);
      const prerequisiteReasons = prerequisitesFor(contract, access);
      return { ...item, missingTools: required.filter(name => !available.has(name)),
        prerequisiteReasons, executable: known && !prerequisiteReasons.length && required.every(name => available.has(name)), toolAvailability: known ? 'host-registry' : 'unknown',
        requestedTools: tools, authorization: 'Check current user instruction before each external action' };
    });
  }

  start(args, access) {
    const goal = requireText(args.goal, 'goal');
    let flow = null;
    if (args.flowId) {
      flow = this.store.read(args.flowId, access);
      if (!flow || flow.record.kind !== 'FLOW' || flow.record.status !== 'active' || flow.status !== 'verified') throw new Error('Flow is unavailable or requires review');
    }
    const contract = flow?.record.metadata?.contract;
    const prerequisiteReasons = prerequisitesFor(contract, access);
    const exceptions = Array.isArray(args.exceptions) ? args.exceptions.map(String) : [];
    const knownTools = Array.isArray(access.availableTools);
    const available = new Set(access.availableTools ?? []);
    const requested = args.steps ?? contract?.steps ?? [];
    const steps = normalizeSteps(requested.map((step, i) => {
      const value = typeof step === 'string' ? { id: `step-${i + 1}`, title: step } : { ...step };
      if (exceptions.includes(value.id)) return { ...value, status: 'skipped', note: 'Exception for this run only' };
      const required = [...new Set([...toolsFor(contract), ...(value.requires ?? [])])];
      const missing = required.filter(tool => !available.has(tool));
      return missing.length || prerequisiteReasons.length ? { ...value, status: 'blocked', note: [
        ...(missing.length ? [`${knownTools ? 'Missing tools' : 'Tool availability unverified'}: ${missing.join(', ')}`] : []), ...prerequisiteReasons].join('; ') } : value;
    }), this.store.read.bind(this.store), access);
    const planEvidence = this.store.put({ kind: 'E', title: `Task plan: ${args.title ?? goal}`.slice(0, 500),
      body: JSON.stringify({ operation: 'task/start', goal, steps, constraints: args.constraints ?? [] }),
      scope: scopeFor(access), metadata: { actor: 'assistant', sourceKind: 'plugin-action',
        checkedObject: 'The task plan was submitted, not endorsed or completed by the user' } }, access);
    const meta = { view: 'task', taskId: randomUUID(), goal,
      checkedBy: 'task-service-structure-v1', checkedAt: new Date().toISOString(),
      constraints: (args.constraints ?? []).map(String), steps, state: 'open', next: String(args.next ?? ''),
      unknownOperations: [], conflicts: [], exceptions,
      flow: flow ? { id: flow.record.id, version: flow.record.version } : null, prerequisiteReasons,
      sessions: access.session ? [access.session] : [], intents: args.intents ?? [],
      authorization: 'Historical workflows do not grant permission for external actions' };
    return this.store.put({ kind: 'STATE', title: args.title ?? goal, body: bodyOf(meta),
      scope: scopeFor(access), status: 'active', metadata: meta,
      sources: [{ id: planEvidence.id }, ...stepSources(steps), ...(flow ? [{ id: flow.record.id, version: flow.record.version }] : [])],
      dependencies: flow ? [{ id: flow.record.id, version: flow.record.version }] : [], environment: access.environment ?? {} }, access);
  }

  update(args, access) {
    const current = this.get(args.id, access).record;
    if (!Number.isInteger(args.expectedVersion)) throw new Error('expectedVersion is required');
    const before = current.metadata;
    const steps = args.steps ? normalizeSteps(args.steps, this.store.read.bind(this.store), access) : before.steps;
    const state = args.state ?? before.state;
    if (!taskStates.has(state)) throw new Error('Invalid task state');
    if (state === 'done' && (steps.some(step => !['done', 'skipped'].includes(step.status)) || !steps.length)) throw new Error('A completed task needs completed, evidenced steps');
    const unknownOperations = args.unknownOperations ?? before.unknownOperations;
    if (!Array.isArray(unknownOperations)) throw new Error('unknownOperations must be an array');
    if (state === 'done' && unknownOperations.length) throw new Error('Resolve unknown external operations before completing a task');
    const meta = { ...before, goal: args.goal ?? before.goal, constraints: args.constraints ?? before.constraints,
      steps, state, next: args.next ?? before.next, unknownOperations,
      intents: args.intents ?? before.intents,
      sessions: [...new Set([...before.sessions, ...(access.session ? [access.session] : [])])] };
    return this.store.revise(args.id, args.expectedVersion, { body: bodyOf(meta), metadata: meta,
      sources: [...(current.sources ?? []), ...stepSources(steps)], status: 'active' }, access);
  }

  fork(args, access) {
    const parent = this.get(args.id, access).record;
    if (args.expectedVersion !== parent.version) throw new Error('Parent task changed; reread before forking');
    const meta = plain(parent.metadata);
    meta.taskId = randomUUID();
    meta.parent = { id: parent.id, version: parent.version };
    meta.sessions = access.session ? [access.session] : [];
    meta.state = 'open';
    if (args.goal) meta.goal = requireText(args.goal, 'goal');
    // Branch progress is an independent version, never an alias of parent state.
    return this.store.put({ kind: 'STATE', title: args.title ?? `${parent.title} / branch`, body: bodyOf(meta),
      scope: scopeFor(access), status: 'active', metadata: meta, sources: parent.sources ?? [],
      dependencies: parent.dependencies ?? [], links: [{ id: parent.id, version: parent.version, relation: 'branch-of' }], environment: access.environment ?? {} }, access);
  }

  merge(args, access) {
    const target = this.get(args.id, access).record;
    const source = this.get(args.sourceId, access).record;
    if (source.id === target.id) throw new Error('Cannot merge a task with itself');
    if (args.expectedVersion !== target.version || args.sourceVersion !== source.version) throw new Error('A merge input changed; reread both branches');
    const resolutions = args.resolutions ?? {};
    const result = new Map(target.metadata.steps.map(step => [step.id, plain(step)]));
    const conflicts = [];
    for (const field of ['goal', 'flow']) {
      if (JSON.stringify(target.metadata[field]) !== JSON.stringify(source.metadata[field]) &&
          !['target', 'source'].includes(resolutions[field])) {
        conflicts.push({ field, target: target.metadata[field], source: source.metadata[field] });
      }
    }
    for (const other of source.metadata.steps) {
      const own = result.get(other.id);
      if (!own) { result.set(other.id, plain(other)); continue; }
      if (JSON.stringify(own) === JSON.stringify(other)) continue;
      const chosen = resolutions[other.id];
      if (chosen === 'source') result.set(other.id, plain(other));
      else if (chosen !== 'target') conflicts.push({ stepId: other.id, target: own, source: other });
    }
    // An unresolved merge is a proposal only: no progress is silently won by timestamp.
    if (conflicts.length) return { applied: false, conflicts, targetVersion: target.version, sourceVersion: source.version };
    const steps = normalizeSteps([...result.values()], this.store.read.bind(this.store), access);
    const meta = { ...target.metadata, steps, conflicts: [], state: 'open',
      goal: resolutions.goal === 'source' ? source.metadata.goal : target.metadata.goal,
      flow: resolutions.flow === 'source' ? source.metadata.flow : target.metadata.flow,
      constraints: [...new Set([...target.metadata.constraints, ...source.metadata.constraints])],
      unknownOperations: [...new Set([...target.metadata.unknownOperations, ...source.metadata.unknownOperations])],
      merged: [...(target.metadata.merged ?? []), { id: source.id, version: source.version }] };
    const flowIds = new Set([target.metadata.flow?.id, source.metadata.flow?.id].filter(Boolean));
    const sources = [...(target.sources ?? []), ...(source.sources ?? []), ...stepSources(steps)].filter(ref => !flowIds.has(ref.id));
    const dependencies = [...(target.dependencies ?? []), ...(source.dependencies ?? [])].filter(ref => !flowIds.has(ref.id));
    if (meta.flow) { sources.push(meta.flow); dependencies.push(meta.flow); }
    return { applied: true, record: this.store.revise(target.id, target.version, { metadata: meta, body: bodyOf(meta), sources, dependencies,
      links: [...(target.links ?? []), { id: source.id, version: source.version, type: 'merged-from' }], status: 'active' }, access) };
  }

  handoff(args, access) {
    const item = this.get(args.id, access);
    const meta = item.record.metadata;
    return { id: item.record.id, version: item.record.version, status: item.status, reasons: item.reasons,
      goal: meta.goal, constraints: meta.constraints, steps: meta.steps, next: meta.next,
      unknownOperations: meta.unknownOperations, conflicts: meta.conflicts, flow: meta.flow,
      prerequisiteReasons: meta.flow ? prerequisitesFor(this.store.read(meta.flow.id, access)?.record.metadata?.contract, access) : [],
      evidence: (item.record.sources ?? []).map(source => this.store.read(source.id, access)).filter(Boolean),
      warning: 'Recheck environment and external operations before resuming; do not repeat an operation with an unknown result' };
  }

  intents(args, access) {
    const now = new Date(args.at ?? Date.now()).getTime();
    if (!Number.isFinite(now)) throw new Error('Invalid intent time');
    return this.store.search('', access, { kind: 'STATE', limit: 200 }).filter(item => item.record.metadata?.view === 'task' && ['open', 'blocked'].includes(item.record.metadata.state))
      .flatMap(item => (item.record.metadata.intents ?? []).filter(intent => !intent.done &&
        (!intent.notBefore || new Date(intent.notBefore).getTime() <= now) && (!intent.notAfter || new Date(intent.notAfter).getTime() > now) &&
        !checkConditions(intent.conditions ?? [], access).length &&
        (!intent.requires || Array.isArray(access.availableTools) && intent.requires.every(tool => access.availableTools.includes(tool))))
        .map(intent => ({ taskId: item.record.id, taskVersion: item.record.version, intent,
          status: item.status, authorization: 'Recheck the current instruction; this reminder does not execute anything' })));
  }

  skill(args, access) {
    const item = this.store.read(args.id, access);
    if (!item || !['METHOD', 'FLOW'].includes(item.record.kind)) throw new Error('Method unavailable');
    const record = item.record;
    const contract = record.metadata?.contract ?? {};
    return { id: record.id, version: record.version, status: item.status,
      content: `# ${record.title}\n\nState: ${record.status}; evidence: ${item.status}\n\n${record.body}\n\n## Contract\n\n${JSON.stringify(contract, null, 2)}\n\n## Sources\n\n${JSON.stringify(record.sources ?? [], null, 2)}\n`,
      registered: false, warning: 'This is a versioned skill document, not an installed or executed skill' };
  }

  dispatch(action, args, access) {
    const routes = { start: 'start', get: 'get', update: 'update', fork: 'fork', merge: 'merge',
      handoff: 'handoff', intents: 'intents', match_flow: 'matchFlow', skill: 'skill' };
    const method = Object.hasOwn(routes, action) ? routes[action] : null;
    if (!method) throw new Error(`Unknown task operation: ${action}`);
    return action === 'get' ? this.get(args.id, access) : this[method](args, access);
  }
}
