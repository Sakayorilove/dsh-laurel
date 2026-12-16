import { createHash } from 'node:crypto';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const array = (value, label, max = 100) => {
  if (!Array.isArray(value) || value.length > max || value.some(id => typeof id !== 'string' || !id)) throw new TypeError(`${label} must be a bounded array of record IDs`);
  return [...new Set(value)];
};

/** Derived views carry source versions and use the canonical reader on every request. */
export class ExperienceViews {
  constructor(engine) { this.engine = engine; }

  /** Resolve an explicit route; similar titles and paths never establish shared task identity. */
  route(args, access) {
    const operation = args.operation ?? 'reference';
    if (operation === 'reference') {
      const ids = array(args.ids ?? (args.id ? [args.id] : []), 'ids');
      const items = ids.map(id => this.engine.read(id, access));
      if (items.some(item => !item)) throw new Error('A route source is unavailable in the current scope');
      return { operation, view: this.combine(items, access), authorization: 'Read access grants do not authorize external actions' };
    }
    if (operation === 'continue') {
      const handoff = this.engine.tasks.handoff(args, access);
      const task = this.engine.tasks.get(args.id, access);
      const requirements = [];
      if (handoff.status !== 'verified') requirements.push('Task or its dependencies require current review');
      if (handoff.unknownOperations.length) requirements.push('Resolve operations with unknown results before retrying');
      requirements.push(...(handoff.prerequisiteReasons ?? []));
      if (handoff.steps.some(step => ['blocked', 'unknown'].includes(step.status))) requirements.push('Blocked or unknown task steps require review');
      if (task.record.environment?.workspace && task.record.environment.workspace !== access.environment?.workspace) requirements.push('Workspace changed; validate tools, code and outputs before continuing');
      return { operation, handoff, canResumeWithoutReview: requirements.length === 0, requirements,
        authorization: 'Continuation restores state; it does not replay tools or grant permissions' };
    }
    if (operation === 'fork') return { operation, record: this.engine.task('fork', args, access) };
    if (operation === 'merge') return { operation, ...this.engine.task('merge', args, access) };
    if (operation === 'converge') {
      const ids = array(args.ids, 'ids');
      const items = ids.map(id => this.engine.tasks.get(id, access));
      return { operation, view: this.combine(items, access), applied: false,
        instruction: 'This is a sourced multi-session view. Use explicit merge with versioned conflict resolutions to change progress.' };
    }
    throw new Error('Unknown continuation route');
  }

  combine(items, access) {
    const records = items.map(item => ({ id: item.record.id, version: item.record.version, hash: item.record.hash,
      status: item.status, state: item.record.status, kind: item.record.kind, subject: item.record.subject,
      scope: item.record.scope, times: item.record.times, title: item.record.title, body: item.record.body,
      reasons: item.reasons ?? [], sources: item.record.sources ?? [],
      ...(item.record.metadata?.view === 'task' ? { task: { goal: item.record.metadata.goal,
        steps: item.record.metadata.steps, next: item.record.metadata.next,
        conflicts: item.record.metadata.conflicts, unknownOperations: item.record.metadata.unknownOperations } } : {}) }));
    return { records, sourceDigest: hash(records.map(({ id, version, hash, status }) => ({ id, version, hash, status }))),
      scope: { owner: access.owner, domain: access.domain, project: access.project, workspace: access.workspace },
      conflicts: records.filter(record => record.status !== 'verified').map(record => ({ id: record.id, status: record.status, reasons: record.reasons })),
      instruction: 'Different sessions can disagree. Preserve each source and resolve conflicts explicitly.' };
  }

  /** Restricted future consumer port: never rewrites an experience as an interpretation. */
  persona(args, access) {
    const operation = args.operation ?? 'view';
    if (operation === 'view') {
      const ids = array(args.ids ?? [], 'ids');
      const items = ids.map(id => this.engine.read(id, access));
      if (items.some(item => !item)) throw new Error('Persona source unavailable');
      return { ...this.combine(items, access), personalityConnected: false, mode: 'restricted-experience-view',
        statement: 'A source view is available; no personality system or model-weight training is connected.' };
    }
    if (operation === 'propose') {
      const input = args.record;
      if (!input || input.kind !== 'CLAIM' || !Array.isArray(input.sources) || !input.sources.length) throw new Error('An interpretation requires a sourced CLAIM');
      return this.engine.propose({ ...input, metadata: { ...input.metadata, claimType: 'persona_interpretation',
        sourceKind: 'restricted-persona-proposal', changesHistoricalExperience: false } }, access);
    }
    throw new Error('Persona port supports view and candidate proposal only');
  }

  audit(args, access) {
    const ids = array(args.ids ?? (args.id ? [args.id] : []), 'ids');
    const items = ids.map(id => this.engine.read(id, access, args.version ? { version: args.version } : {}));
    if (items.some(item => !item)) throw new Error('Audit source unavailable');
    return { ...this.combine(items, access), activation: items.map(item => ({ id: item.record.id,
      proposedBy: item.record.metadata?.proposedBy, checkedBy: item.record.metadata?.checkedBy,
      attestation: item.record.metadata?.attestation, invalidatedBy: item.record.metadata?.invalidatedBy,
      whySelected: item.record.metadata?.selectionReason ?? 'Explicitly requested by ID; no automatic usefulness claim' })),
      lastInjection: this.engine.diagnostics(access).lastContext };
  }
}
