import { randomUUID, createHash } from 'node:crypto';
import { join } from 'node:path';
import { StoneStore } from './store.mjs';
import { EvaluationService, evaluationDigest } from './evaluation.mjs';
import { evidenceProvenance, outcomeSourceProvenance, hasOutcomeReview } from './provenance.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** Bounded, credential-free replay. Never executes scripts or changes real task progress. */
export class LearningService {
  constructor(store) { this.store = store; this.evaluations = new EvaluationService(store); }

  setRuntime(runtime) { this.evaluations.setRuntime(runtime); }
  experiment(args, access, options) { return this.evaluations.experiment(args, access, options); }
  evaluation(operation, args, access) { return this.evaluations.operation(operation, args, access); }
  invalidateSources(ids, options, access) { return this.evaluations.invalidateSources(ids, options, access); }

  evidenceProvenance(items, access) {
    return evidenceProvenance(this.store, items, access);
  }

  run(args, access) {
    if (!Array.isArray(args.ids) || args.ids.length > 200 || !Array.isArray(args.cases) || args.cases.length > 100) throw new Error('Replay needs bounded source IDs and cases');
    const originals = args.ids.map(id => {
      const item = this.store.read(id, access);
      if (!item) throw new Error(`Replay source unavailable: ${id}`);
      return item;
    });
    const before = digest(this.store.export(access).records);
    const runId = randomUUID();
    const sandbox = new StoneStore({ root: join(this.store.root, 'replays', runId), owner: access.owner, domain: access.domain });
    const replayAccess = { ...access, mode: 'replay', admin: false };
    const mapping = new Map();
    const costs = { queries: 0, readBytes: 0, elapsedMs: 0, modelTokens: 0 };
    const started = performance.now();
    try {
      // Preserve source identity and evidence state as metadata, never as new independent real experience.
      for (const item of originals) {
        const source = item.record;
        const copied = sandbox.put({ kind: 'E', id: source.id, title: source.title, body: source.body,
          scope: source.scope, mode: 'replay', status: 'active', subject: source.subject,
          times: source.times, environment: source.environment,
          metadata: { sourceKind: 'replay-copy', original: { id: source.id, version: source.version, hash: source.hash,
            state: source.status, evidenceStatus: item.status }, runId, synthetic: true } }, replayAccess);
        mapping.set(source.id, copied.id);
      }
      const results = args.cases.map(test => {
        costs.queries++;
        const query = String(test.query ?? '');
        const limit = Number.isSafeInteger(test.limit) ? Math.min(30, Math.max(1, test.limit)) : 10;
        const hits = sandbox.search(query, replayAccess, { limit });
        costs.readBytes += Buffer.byteLength(JSON.stringify(hits));
        const ids = hits.map(hit => hit.record.id);
        const expected = Array.isArray(test.expectedIds) ? test.expectedIds : [];
        const forbidden = Array.isArray(test.forbiddenIds) ? test.forbiddenIds : [];
        const recalled = expected.filter(id => ids.includes(mapping.get(id) ?? id));
        const leaked = forbidden.filter(id => ids.includes(mapping.get(id) ?? id));
        return { id: String(test.id ?? `case-${costs.queries}`), ids, expected: expected.length,
          recalled: recalled.length, forbidden: leaked.length,
          pass: recalled.length === expected.length && leaked.length === 0,
          coverageDefined: expected.length > 0, warning: 'This case checks retrieval only, not task completion or semantics' };
      });
      costs.elapsedMs = Math.round((performance.now() - started) * 100) / 100;
      const after = digest(this.store.export(access).records);
      if (before !== after) throw new Error('Real vault changed during replay; report is invalid');
      const report = { runId, mode: 'replay', experiment: 'lexical-candidate-retrieval',
        sourceVersions: originals.map(item => ({ id: item.record.id, version: item.record.version, hash: item.record.hash })),
        caseDigest: digest(args.cases), results, costs, realVaultUnchanged: true,
        countsAsRealExperience: false, activationAllowed: false,
        warning: 'Isolated deterministic retrieval replay only. No model-weight training, causal attribution, task-gain claim or automatic promotion.' };
      sandbox.put({ kind: 'E', title: 'Isolated replay report', body: JSON.stringify(report),
        scope: { level: 'global' }, mode: 'replay', metadata: { runId, sourceKind: 'experiment-report', synthetic: true } }, replayAccess);
      return report;
    } finally { sandbox.close(); }
  }

  outcome(args, access) {
    const item = this.store.read(args.id, access);
    if (!item || !['METHOD', 'FLOW'].includes(item.record.kind)) throw new Error('Outcome needs an accessible method or flow');
    const evidence = (args.evidence ?? []).map(id => this.store.read(id, access));
    if (!evidence.length || evidence.some(source => !source || source.status !== 'verified')) throw new Error('Outcome needs readable current evidence');
    if (!['success', 'failure', 'unknown', 'exposed', 'used'].includes(args.result)) throw new Error('Invalid outcome');
    // Exposure, use, success and attributed contribution are deliberately separate fields.
    const payload = { method: { id: item.record.id, version: item.record.version }, result: args.result,
      environmentConditions: access.environment ?? {}, cost: args.cost ?? {},
      mode: access.mode ?? 'real', runId: args.runId ?? null,
      scope: item.record.scope, provenance: this.evidenceProvenance(evidence, access),
      attribution: args.attribution === 'controlled-comparison' ? 'claimed-comparison-requires-review' : 'unknown',
      note: String(args.note ?? ''), factualTruthChanged: false };
    const observationKey = digest({ method: payload.method, result: args.result, mode: payload.mode, conditions: payload.environmentConditions,
      evidence: evidence.map(source => `${source.record.id}:${source.record.version}:${source.record.hash}`).sort() });
    const existing = this.store.read(`outcome-${observationKey}`, access);
    if (existing) return { observation: existing.record, method: null, activationAllowed: false, reviewRequired: existing.record.status !== 'active' };
    const observation = this.store.put({ id: `outcome-${observationKey}`, kind: 'E', status: 'candidate', title: `Method outcome candidate: ${args.result}`, body: JSON.stringify(payload),
      scope: item.record.scope, sources: evidence.map(source => ({ id: source.record.id, version: source.record.version })),
      metadata: { view: 'outcome', sourceKind: 'engine-outcome-v1', observationKey, ...payload,
        outcomeReview: { status: 'pending' }, semanticVerified: false } }, access);
    // A supported counterexample suspends automatic use; it does not erase historical success.
    let updated = null;
    const declaredTools = [...(item.record.metadata.contract?.tools ?? []), ...(item.record.metadata.contract?.requires ?? [])];
    const actualCounterexample = args.result === 'failure' && evidence.some(source => source.record.mode === 'real' &&
      source.record.metadata.sourceKind === 'host-visible-event' && source.record.metadata.eventType === 'tool/result' &&
      source.record.metadata.actor === 'tool' && source.record.subject === 'tool' && source.record.metadata.isError === true &&
      source.record.metadata.session === access.session && declaredTools.includes(source.record.metadata.toolName));
    if (actualCounterexample) updated = this.store.revise(item.record.id, item.record.version,
      { status: 'review', metadata: { ...item.record.metadata, reviewReason: 'Counterexample; inspect outcome evidence',
        outcomeId: observation.id } }, access);
    return { observation, method: updated, activationAllowed: false, reviewRequired: true, trustedCounterexample: actualCounterexample };
  }

  reviewOutcome(args, access) {
    if (access.admin !== true) throw new Error('Outcome approval requires authenticated owner management');
    const item = this.store.read(args.id, access);
    if (!item || item.record.kind !== 'E' || item.record.metadata?.view !== 'outcome' || item.record.metadata.sourceKind !== 'engine-outcome-v1') throw new Error('Outcome candidate unavailable');
    this.store._checkVersion(item.record, args.expectedVersion);
    if (!item.sources.length || item.sources.some(source => source.status !== 'verified')) throw new Error('Outcome sources changed or are not current');
    const attestation = args.attestation;
    if (!attestation || ['scope', 'basis', 'limitations'].some(key => typeof attestation[key] !== 'string' || !attestation[key].trim())) throw new Error('Outcome approval requires review scope, basis and limitations');
    const method = this.store.read(item.record.metadata.method.id, access);
    if (!method || !['METHOD', 'FLOW'].includes(method.record.kind)) throw new Error('Observed method unavailable');
    const at = new Date().toISOString();
    const provenance = this.evidenceProvenance(item.sources.map(ref => this.store.read(ref.id, access, { version: ref.version })), access);
    const metadata = { ...item.record.metadata, provenance, checkedBy: 'authenticated-owner-review', checkedAt: at, attestation: structuredClone(attestation),
      outcomeReview: { status: 'approved', reviewedBy: access.owner, reviewedAt: at,
        scope: attestation.scope, basis: attestation.basis, limitations: attestation.limitations } };
    const record = this.store.revise(item.record.id, item.record.version, { status: 'active', metadata }, access);
    let updated = null;
    if (record.metadata.result === 'failure' && method.record.version === record.metadata.method.version && method.record.status !== 'review') {
      updated = this.store.revise(method.record.id, method.record.version, { status: 'review', metadata: { ...method.record.metadata,
        reviewReason: 'Owner-reviewed counterexample', outcomeId: record.id } }, access);
    }
    return { record, activated: record.status === 'active', method: updated, checkedObject: attestation.scope,
      warning: 'Owner-reviewed observation; no automatic causal or factual credibility claim' };
  }

  /** Called only by the trusted patch transaction after every contract check passed. */
  recordMachineOutcome(method, validation, originals, access, receiptId) {
    const evidence = originals.filter(r => r.metadata.actor === 'tool' && r.metadata.eventType === 'tool/result');
    const observationKey = digest({ method: { id: method.id, version: method.version }, evidence: evidence.map(r => [r.id, r.version, r.hash]), expected: method.metadata.contract.expected });
    const id = `outcome-${observationKey}`;
    if (this.store._raw(id)) return this.store._raw(id);
    const payload = { method: { id: method.id, version: method.version }, result: 'success', environmentConditions: access.environment ?? {}, mode: access.mode ?? 'real',
      provenance: this.evidenceProvenance(evidence.map(r => this.store.read(r.id, access)), access), attribution: 'unknown',
      note: 'Observed expected output for the checked contract and environment only; no causal contribution claim', factualTruthChanged: false };
    const record = this.store._normalize({ id, kind: 'E', status: 'active', title: 'Observed contract output', body: JSON.stringify(payload), scope: method.scope,
      sources: evidence.map(r => ({ id: r.id, version: r.version })), metadata: { ...payload, view: 'outcome', sourceKind: 'engine-outcome-v1', observationKey,
        checkedBy: 'evidence-maintainer-v1', checkedAt: new Date().toISOString(), machineReview: { policy: 'observed-contract-output-v1', receiptId, validation },
        outcomeReview: { status: 'machine-observed', checkedObject: validation.checkedObject } } }, access);
    this.store._save(record, 'machine-observed-contract'); return record;
  }

  utility(args, access) {
    const method = this.store.read(args.id, access);
    if (!method) throw new Error('Method unavailable');
    const observations = this.store.search('', access, { kind: 'E', view: 'outcome', sourceKind: 'engine-outcome-v1', methodIds: [args.id], includeInactive: true, limit: 1000 });
    const currentObservations = this.store.search('', access, { kind: 'E', view: 'outcome', sourceKind: 'engine-outcome-v1', methodIds: [args.id], methodVersion: method.record.version, recordStatuses: ['active'], verifiedOnly: true, limit: 1000 });
    const outcomes = observations.filter(item =>
      item.record.status === 'active' && item.status === 'verified' && item.record.metadata?.view === 'outcome' &&
      hasOutcomeReview(item.record));
    const counts = { exposed: 0, used: 0, success: 0, failure: 0, unknown: 0 };
    const byVersion = {};
    const byConditions = {};
    const byProvenance = {};
    const matchingConditions = { exposed: 0, used: 0, success: 0, failure: 0, unknown: 0 };
    const requestedConditions = args.conditions ?? access.environment ?? {};
    const requestedProvenance = args.provenance ?? ((access.mode ?? 'real') === 'real' ? 'real-observation' : 'synthetic');
    const seen = new Set();
    for (const item of outcomes) {
      const meta = item.record.metadata;
      if (seen.has(meta.observationKey)) continue;
      seen.add(meta.observationKey);
      counts[meta.result]++;
      const provenance = outcomeSourceProvenance(this.store, item, access);
      byProvenance[provenance] ??= { exposed: 0, used: 0, success: 0, failure: 0, unknown: 0 };
      byProvenance[provenance][meta.result]++;
      const environmentConditions = meta.environmentConditions ?? (Array.isArray(meta.conditions) ? {} : meta.conditions) ?? {};
      const conditionKey = evaluationDigest({ conditions: environmentConditions, mode: meta.mode ?? item.record.mode, provenance });
      byConditions[conditionKey] ??= { conditions: environmentConditions, mode: meta.mode ?? item.record.mode,
        provenance, counts: { exposed: 0, used: 0, success: 0, failure: 0, unknown: 0 } };
      byConditions[conditionKey].counts[meta.result]++;
      byVersion[meta.method.version] ??= { exposed: 0, used: 0, success: 0, failure: 0, unknown: 0 };
      byVersion[meta.method.version][meta.result]++;
    }
    const currentSeen = new Set();
    for (const item of currentObservations) {
      const meta = item.record.metadata;
      if (!hasOutcomeReview(item.record) || currentSeen.has(meta.observationKey)) continue;
      currentSeen.add(meta.observationKey);
      const conditions = meta.environmentConditions ?? (Array.isArray(meta.conditions) ? {} : meta.conditions) ?? {};
      if (evaluationDigest(conditions) === evaluationDigest(requestedConditions) && (meta.mode ?? item.record.mode) === (access.mode ?? 'real')
        && outcomeSourceProvenance(this.store, item, access) === requestedProvenance) matchingConditions[meta.result]++;
    }
    return { method: { id: args.id, version: method.record.version }, counts,
      byVersion, byConditions, byProvenance, pendingCount: observations.filter(item => item.record.status === 'candidate').length,
      conditional: { conditions: requestedConditions, methodVersion: method.record.version, provenance: requestedProvenance,
        counts: matchingConditions, exactConditionMatch: true, causal: false, complete: currentObservations.coverage.complete, coverage: { ...currentObservations.coverage, nextCursor: currentObservations.nextCursor } }, outcomeLimit: 1000,
      coverage: { ...observations.coverage, nextCursor: observations.nextCursor },
      applicability: method.status, credibility: 'Not inferred from frequency or success',
      utility: observations.coverage.complete && counts.success + counts.failure ? { observedSuccessRate: counts.success / (counts.success + counts.failure),
        denominator: counts.success + counts.failure, causal: false } : null,
      meaning: 'Not reduced to engineering utility', warning: 'Uncontrolled outcome statistics do not establish contribution' };
  }
}
