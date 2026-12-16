import { createHash } from 'node:crypto';
import { StoneError, checkConditions } from './policy.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;
const EVENTS = ['correction', 'exception', 'failure', 'handoff'];
const stamp = () => new Date().toISOString();
function admin(access) { if (access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Authenticated owner rule review is required.'); }
function validateRule(rule) {
  if (!rule || typeof rule !== 'object' || Object.keys(rule).some(key => !['eventType', 'conditions', 'output'].includes(key))
    || !EVENTS.includes(rule.eventType) || !rule.output || !['CLAIM', 'METHOD', 'FLOW', 'STATE'].includes(rule.output.kind)
    || !text(rule.output.title) || rule.output.title.length > 500 || !text(rule.output.body) || rule.output.body.length > 32000
    || Object.keys(rule.output).some(key => !['kind', 'title', 'body', 'subject', 'metadata'].includes(key))) throw new StoneError('INVALID_INPUT', 'Invalid versioned processing-rule contract.');
  checkConditions(rule.conditions ?? [], {});
  const metadata = rule.output.metadata ?? {};
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)
    || Object.keys(metadata).some(key => !['claimType', 'preferenceKey', 'applicability', 'contract', 'goal', 'steps'].includes(key))) throw new StoneError('INVALID_INPUT', 'Rule output metadata cannot impersonate internal views or attestation.');
  if (rule.eventType === 'exception' && !rule.conditions?.some(condition => ['session', 'task'].includes(condition.field))) throw new StoneError('INVALID_INPUT', 'An exception rule must pin a session or task condition.');
  return structuredClone(rule);
}
function match(rule, event) { return rule.eventType === event.type && checkConditions(rule.conditions ?? [], event).length === 0; }

/** Versioned deterministic processing of candidate rules. Semantics remain reviewable proposals. */
export class MemoryRules {
  constructor(store) { this.store = store; }
  propose(input, access) {
    this.store._assert(access);
    if (!input || !text(input.title) || !text(input.body) || !Array.isArray(input.sources) || !input.sources.length) throw new StoneError('INVALID_INPUT', 'A rule proposal needs title, body and source references.');
    const rule = validateRule(input.rule ?? input.memoryRule);
    return this.store.put({ kind: 'CLAIM', title: input.title, body: input.body, scope: input.scope,
      subject: access.owner, status: 'candidate', sources: input.sources,
      metadata: { view: 'processing-rule', claimType: 'rule', memoryRule: rule, semanticVerified: false,
        proposedBy: 'processing-rule-candidate-v1' } }, access);
  }
  _read(id, version, access) {
    const item = this.store.read(id, access);
    if (!item || item.record.kind !== 'CLAIM' || item.record.metadata.view !== 'processing-rule') throw new StoneError('NOT_FOUND', 'Processing rule unavailable.');
    this.store._checkVersion(item.record, version); validateRule(item.record.metadata.memoryRule);
    return item;
  }
  revise(id, version, input, access) {
    admin(access); const item = this._read(id, version, access);
    if (!input || !text(input.body) || !text(input.title)) throw new StoneError('INVALID_INPUT', 'Rule revision needs complete title, body and rule contract.');
    const rule = validateRule(input.rule ?? input.memoryRule);
    const metadata = { ...item.record.metadata, memoryRule: rule, semanticVerified: false };
    delete metadata.ruleValidation; delete metadata.checkedBy; delete metadata.checkedAt;
    const sources = item.record.sources.filter(ref => ref.id !== item.record.metadata.ruleValidation?.evidenceId);
    return this.store.revise(id, version, { title: input.title, body: input.body, status: 'candidate', metadata, sources }, access);
  }
  validate(id, version, input, access) {
    admin(access);
    const item = this._read(id, version, access); const rule = item.record.metadata.memoryRule;
    if (!input || !Array.isArray(input.cases) || input.cases.length < 3 || input.cases.length > 100) throw new StoneError('INVALID_INPUT', 'Validation needs bounded positive, negative and regression cases.');
    const results = input.cases.map((entry, index) => {
      if (!entry || !entry.event || typeof entry.event !== 'object' || !EVENTS.includes(entry.event.type)
        || typeof entry.expectedMatch !== 'boolean' || !['positive', 'negative', 'regression'].includes(entry.kind)) throw new StoneError('INVALID_INPUT', 'Each rule case needs event, expectedMatch and a test kind.');
      const actualMatch = match(rule, entry.event);
      return { id: entry.id ?? `rule-case-${index}`, kind: entry.kind, expectedMatch: entry.expectedMatch, actualMatch, passed: actualMatch === entry.expectedMatch };
    });
    if (!results.some(result => result.kind === 'positive' && result.expectedMatch)
      || !results.some(result => result.kind === 'negative' && !result.expectedMatch)
      || !results.some(result => result.kind === 'regression')) throw new StoneError('INVALID_INPUT', 'Positive, nonmatching negative and previous-behavior regression coverage are mandatory.');
    const ruleHash = digest({ body: item.record.body, rule });
    const report = { ruleHash, outcome: results.every(result => result.passed) ? 'passed' : 'failed',
      rule: { id, version }, results, cases: structuredClone(input.cases), negativeCases: results.filter(result => result.kind === 'negative').length,
      regressionCases: results.filter(result => result.kind === 'regression').length,
      checkedAt: stamp(), mode: 'deterministic-fixtures', synthetic: true, countsAsRealExperience: false, countsAsIndependentFactSupport: false,
      warning: 'Checks routing and declarative predicates only; does not prove semantic extraction or causal benefit.' };
    const evidence = this.store.put({ kind: 'E', title: `Processing rule validation: ${item.record.title}`, body: JSON.stringify(report),
      scope: item.record.scope, metadata: { sourceKind: 'rule-validator-v1', ruleValidation: report,
        synthetic: true, countsAsRealExperience: false, excludedFromIndependentSupport: true, provenance: 'synthetic' } }, access);
    const next = this.store.revise(id, version, { status: 'candidate', sources: [...item.record.sources, { id: evidence.id, version: evidence.version }],
      metadata: { ...item.record.metadata, ruleValidation: { outcome: report.outcome, ruleHash, evidenceId: evidence.id, evidenceVersion: evidence.version } } }, access);
    return { record: next, report, evidence };
  }
  activate(id, version, access) {
    admin(access); const item = this._read(id, version, access);
    const metadata = { ...item.record.metadata, checkedBy: 'authenticated-owner-rule-review', checkedAt: stamp() };
    const record = this.store.revise(id, version, { status: 'active', metadata }, access);
    return { record, activated: record.status === 'active', limitations: 'Deterministic routing verified; output remains a candidate requiring independent semantic review.' };
  }
  process(input, access) {
    this.store._assert(access);
    if (!input || !EVENTS.includes(input.type) || !text(input.sourceId)
      || Object.keys(input).some(key => !['type', 'sourceId'].includes(key))) throw new StoneError('INVALID_INPUT', 'Processing event accepts only type and sourceId; actor/content come from the archive.');
    const source = this.store.read(input.sourceId, access);
    if (!source || source.status !== 'verified' || source.record.kind !== 'E' || source.record.metadata.sourceKind !== 'host-visible-event') throw new StoneError('SOURCE_MISMATCH', 'Rule processing requires current, captured host evidence.');
    const record = source.record; const meta = record.metadata;
    const event = { type: input.type, body: record.body, actor: record.subject, eventType: meta.eventType,
      isError: meta.isError, project: access.project, workspace: access.workspace, session: access.session, task: access.task, environment: access.environment ?? {} };
    const authorizedEvent = input.type === 'failure' ? event.actor === 'tool' && event.eventType === 'tool/result' && event.isError === true
      : input.type === 'correction' ? event.actor === 'user' && /纠正|更正|改成|correction|correct that/iu.test(event.body)
        : input.type === 'exception' ? event.actor === 'user' && /本次|这次|仅此|only this|this time/iu.test(event.body)
          : ['user', 'assistant'].includes(event.actor) && /交接|下一步|未完成|handoff|next step/iu.test(event.body);
    if (!authorizedEvent) throw new StoneError('SOURCE_MISMATCH', 'Archived actor/event does not support this routing category.');
    const rules = this.store.search('', access, { kind: 'CLAIM', verifiedOnly: true, limit: 1000 })
      .filter(item => item.record.status === 'active' && item.record.metadata.view === 'processing-rule');
    const candidates = [];
    for (const item of rules) {
      const rule = validateRule(item.record.metadata.memoryRule); if (!match(rule, event)) continue;
      const id = `rule-candidate-${digest({ rule: item.record.id, version: item.record.version, source: record.id, sourceVersion: record.version })}`;
      const existing = this.store.read(id, access); if (existing) { candidates.push(existing.record); continue; }
      const output = rule.output;
      const exceptionAxis = rule.eventType === 'exception' ? rule.conditions.find(condition => ['task', 'session'].includes(condition.field))?.field : null;
      const candidateScope = exceptionAxis ? { level: exceptionAxis, project: access.project, workspace: access.workspace, [exceptionAxis]: access[exceptionAxis] } : record.scope;
      candidates.push(this.store.put({ id, kind: output.kind, title: output.title,
        body: output.body.replaceAll('{{text}}', record.body), subject: output.subject ?? record.subject,
        scope: candidateScope, status: 'candidate',
        sources: [{ id: record.id, version: record.version, quote: record.body, start: 0, end: record.body.length }],
        dependencies: [{ id: item.record.id, version: item.record.version }],
        metadata: { ...output.metadata, ...(exceptionAxis ? { applicability: { ...output.metadata?.applicability, [exceptionAxis]: access[exceptionAxis] } } : {}),
          semanticVerified: false, processingRule: { id: item.record.id, version: item.record.version, eventType: input.type },
          reason: 'Routed literal/semantic proposal; not an activated assertion or method.' } }, access));
    }
    return { candidates, examinedRules: rules.length, activationAllowed: false, source: { id: record.id, version: record.version } };
  }
  list(access) { return this.store.search('', access, { kind: 'CLAIM', includeInactive: true, limit: 1000 }).filter(item => item.record.metadata.view === 'processing-rule'); }
}
