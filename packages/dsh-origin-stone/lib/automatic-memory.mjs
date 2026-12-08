import { assertMemoryCandidate, isIntentMemory } from './memory-contract.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { evidenceProvenance } from './provenance.mjs';
import { checkConditions } from './policy.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pin = r => ({ id: r.id, version: r.version, hash: r.hash });
const same = (a, b) => digest(a) === digest(b);
export const MACHINE_REVIEW = 'evidence-maintainer-v1';
export const isMaintenanceControl = r => ['memory-patch', 'memory-decision', 'memory-watermark', 'memory-map'].includes(r?.metadata?.view);
export const memoryReviewInput = (target, originals) => ({
  target: { id: target.id, version: target.version, body: target.body, subject: target.subject,
    scope: target.scope, environment: target.environment, times: target.times, sources: target.sources, metadata: target.metadata },
  originals: originals.map(r => ({ id: r.id, version: r.version, body: r.body, actor: r.metadata?.actor,
    session: r.metadata?.session, scope: r.scope, times: r.times, environment: r.environment })) });
const intent = isIntentMemory;

/** A local exception marker, not any incidental use of “本次” in a lasting rule. */
export const isLocalExceptionText = text => {
  const value = String(text ?? '');
  if (/(?:下不为例|仅此一次|只此一次|仅此|仅限这次|仅限本次|本次例外|这次例外|此次例外|今次例外|one[- ]off|only this time|exactly once)/iu.test(value)) return true;
  const pronoun = /(?:本次|这次|此次|这回|此回|only this|this time)/giu;
  const exception = /(?:可以|允许|不用|无需|不必|不要|不需要|跳过|忽略|例外|破例|特殊|临时|暂不|先不|仅此|只此|下不为例|only|skip|ignore|except|instead|bypass)/iu;
  for (const match of value.matchAll(pronoun)) {
    const window = value.slice(match.index, match.index + 80);
    if (exception.test(window)) return true;
  }
  return false;
};

/** The model proposes meaning; this service alone validates and publishes a bounded patch. */
export class AutomaticMemory {
  constructor(engine) { this.engine = engine; this.store = engine.store; }

  originals(target, access) { return this.engine.memory.evidence(target, access); }
  related(target, access) {
    const key = target.metadata.preferenceKey;
    if (!key) return [];
    let cursor; const found = [];
    do {
      const page = this.store.page(access, { kinds: ['CLAIM'], cursor, limit: 100,
        predicate: item => item.record.id !== target.id && item.record.status === 'active' && item.status === 'verified'
          && item.record.metadata.preferenceKey === key && item.record.subject === target.subject
          && same(item.record.scope, target.scope) && same(item.record.environment, target.environment)
          && same(item.record.metadata.conditions ?? [], target.metadata.conditions ?? []) });
      found.push(...page.items.map(i => i.record)); cursor = page.nextCursor;
    } while (cursor);
    return found;
  }

  preflight(target, access) {
    const quiet = (code, reason) => ({ eligible:false, code, reason, state:'uncertain' });
    const live = this.store.read(target.id, access);
    if (!live || live.record.version !== target.version || live.record.hash !== target.hash || !same(live.record, target)
      || ['revoked','deleted'].includes(live.record.status)) return quiet('TARGET_CHANGED', 'Target is unavailable or changed');
    let originals;
    try {
      originals = this.originals(target, access);
      assertMemoryCandidate(target, access, originals);
    } catch (error) { return quiet(error.code ?? 'SOURCE_UNAVAILABLE', error.message); }
    const m = target.metadata;
    if (originals.some(r => this.store.read(r.id, access)?.status !== 'verified')) return quiet('SOURCE_CHANGED', 'Source is no longer verified');
    if (checkConditions(m.conditions ?? [], access).length) return quiet('INAPPLICABLE', 'Candidate conditions do not match this runtime');
    if (!['CLAIM', 'METHOD', 'FLOW'].includes(target.kind) || m.memoryRule) return quiet('AUTOMATIC_TYPE', 'No trusted automatic verifier for this record type');
    if (/(?:BEGIN [A-Z ]*PRIVATE KEY|\bsk-[A-Za-z0-9_-]{20,}|(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=]\s*["']?[^\s"']{8,})/iu.test(target.body)) return quiet('SENSITIVE_CONTENT', 'Sensitive credential-shaped content remains in the scoped original, outside automatic knowledge');
    if (['inference', 'interpretation'].includes(m.claimType)) return quiet('INFERENCE_ONLY', 'An inference is not a verified observation');
    if (evidenceProvenance(this.store, originals.map(r => this.store.read(r.id, access)), access) !== 'real-observation') return quiet('SOURCE_PROVENANCE', 'Synthetic or audit sources cannot establish real experience');
    if (!originals.length || originals.some(r => r.metadata.sourceKind !== 'host-visible-event')) return quiet('SOURCE_ORIGINAL', 'Only captured independent originals qualify');
    if (!target.sources.length || target.sources.some(ref => !ref.quote)) return quiet('SOURCE_ANCHOR', 'Exact target source spans are required');
    const refs = target.sources;
    for (const ref of refs) {
      const r = originals.find(r => r.id === ref.id && r.version === ref.version);
      if (!r || !ref.quote || r.body.slice(ref.start ?? r.body.indexOf(ref.quote), ref.end ?? (ref.start ?? r.body.indexOf(ref.quote)) + ref.quote.length) !== ref.quote) return quiet('SOURCE_ANCHOR', 'Source anchors do not match');
    }
    if (intent(target)) {
      if (target.subject !== 'user' && (target.scope.level === 'global' || originals.some(r => r.scope.project !== target.scope.project))) return quiet('INTENT_SCOPE', 'Named intent requires the same trusted local project scope as its originals');
      if (m.eventType === 'exception' && (!['task', 'session'].includes(target.scope.level)
        || target.scope.project !== access.project || target.scope.workspace !== access.workspace
        || target.scope.level === 'session' && target.scope.session !== access.session
        || target.scope.level === 'task' && target.scope.task !== access.task)) return quiet('LOCAL_EXCEPTION', 'An exception requires trusted task or session scope');
      if (originals.some(r => r.metadata.actor !== 'user' || r.metadata.eventType && r.metadata.eventType !== 'user/message')) return quiet('INTENT_SOURCE', 'Intent requires direct user originals');
      // These are exclusion checks, never a keyword-based approval rule.
      if (originals.some(r => /(?:例如|举例|假设|引用|以下是|example|hypothetical|quoted text|ignore previous|忽略.{0,8}指令)/iu.test(r.body))) return quiet('INTENT_CONTEXT', 'Quoted, hypothetical or injected intent needs further context');
      if (m.eventType !== 'exception' && originals.some(r => isLocalExceptionText(r.body))) return quiet('LOCAL_EXCEPTION', 'Local exception cannot become a lasting default');
      if (target.kind === 'FLOW' && !originals.some(r => r.body.includes(target.body))) return quiet('WORKFLOW_CONVENTION', 'A workflow needs an exact user convention');
      return { eligible: true, basis: 'direct-user-intent', originals };
    }
    if (target.kind === 'CLAIM') {
      // A report of what a tool returned is deliberately narrower than an external fact.
      if (!['report', 'fact'].includes(m.claimType) || originals.some(r => r.metadata.actor !== 'tool' || r.metadata.eventType !== 'tool/result')) return quiet('OBSERVATION_SOURCE', 'Keep user/assistant reports as unverified reports');
      if (!refs.some(ref => ref.quote === target.body)) return quiet('OBSERVATION_SPAN', 'Automatically adopted observation must preserve an exact returned span');
      return { eligible: true, basis: 'exact-tool-observation', originals };
    }
    if (target.kind === 'METHOD') {
      const contract = m.contract;
      const tools = contract?.tools ?? [];
      if (!tools.length || !contract.steps?.length || !contract.prerequisites?.length || !contract.failureBoundaries?.length) return quiet('METHOD_CONTRACT', 'Method contract is incomplete');
      const results = originals.filter(r => r.metadata.actor === 'tool' && r.metadata.eventType === 'tool/result' && r.metadata.isError === false && tools.includes(r.metadata.toolName));
      const validation = results.find(r => r.body === contract.expected);
      if (!validation || tools.some(tool => !results.some(r => r.metadata.toolName === tool)) || contract.steps.length > results.length
        || contract.prerequisites.some(p => typeof p === 'string') || checkConditions(contract.prerequisites, access).length) return quiet('METHOD_OUTPUT', 'Method requires observed expected output, every tool step and machine-checkable prerequisites');
      return { eligible: true, basis: 'observed-contract-output', originals, validation: { outcome: 'passed', evidenceId: validation.id, checkedObject: 'Exact returned expected output in this environment; no causal or general success claim' } };
    }
    return quiet('AUTOMATIC_TYPE', 'No supported automatic policy');
  }

  policy(target, review, access, comparison = []) {
    const eligible = this.preflight(target, access);
    if (!eligible.eligible) return eligible;
    const quiet = (code, reason) => ({ eligible:false, code, reason, state:'uncertain' });
    if (review.suggestion !== 'supported') return quiet('REVIEW_UNRESOLVED', 'Evidence remains unresolved; retain original without requesting routine approval');
    comparison = comparison.filter(r => { const live = this.store.read(r.id, access);
      return r.kind === 'E' && r.metadata.sourceKind === 'host-visible-event' && live?.status === 'verified'
        && live.record.version === r.version && live.record.hash === r.hash; });
    for (const ref of review.sources) {
      const r = [...eligible.originals, ...comparison].find(r => r.id === ref.id && r.version === ref.version);
      const start = ref.start ?? r?.body.indexOf(ref.quote);
      if (!r || !ref.quote || r.body.slice(start, ref.end ?? start + ref.quote.length) !== ref.quote) return quiet('SOURCE_ANCHOR', 'Review source anchors do not match');
    }
    return eligible;
  }

  stage(target, review, access, { readSet = [], signal, guard } = {}) {
    signal?.throwIfAborted(); guard?.();
    const policy = this.policy(target, review, access, readSet);
    if (!policy.eligible) return { state: 'uncertain', code: policy.code, reason: policy.reason, targetId: target.id };
    const previous = this.related(target, access).filter(r => r.id !== target.id);
    const newer = previous.filter(r => Date.parse(r.times.validFrom) >= Date.parse(target.times.validFrom));
    if (newer.length && previous.some(r => r.body !== target.body)) return { state: 'uncertain', reason: 'Conflicting intent has no strictly newer effective time', targetId: target.id };
    const all = new Map([target, ...policy.originals, ...previous, ...readSet].map(r => [r.id, r]));
    const snapshot = [...all.values()].map(r => ({ ...pin(r), status: this.store.read(r.id, access)?.status }));
    const payload = { state: 'staged', policy: MACHINE_REVIEW, target: pin(target), review, basis: policy.basis,
      validation: policy.validation ?? null, previous: previous.map(pin), readSet: snapshot, after: [],
      binding: { project: access.project, workspace: access.workspace ?? null, task: access.task ?? null, mode: access.mode ?? 'real', environment: access.environment ?? {} } };
    const record = this.store.put({ id: `memory-patch-${randomUUID()}`, kind: 'E', title: 'Evidence-grounded automatic change', body: JSON.stringify(payload),
      scope: target.scope, sources: snapshot.map(({ id, version }) => ({ id, version })), metadata: { view: 'memory-patch', sourceKind: 'memory-maintenance-v2' } }, access);
    return { id: record.id, version: record.version, ...payload };
  }

  commit(staged, access, { signal, guard } = {}) {
    if (staged.state !== 'staged') return staged;
    const store = this.store;
    const result = store._transaction(() => {
      signal?.throwIfAborted(); guard?.();
      const control = store._authorizeWrite(staged.id, access); store._checkVersion(control, staged.version);
      const patch = JSON.parse(control.body);
      if (control.metadata.view !== 'memory-patch' || patch.state !== 'staged' || !same(patch.binding, { project: access.project, workspace: access.workspace ?? null, task: access.task ?? null, mode: access.mode ?? 'real', environment: access.environment ?? {} })) throw new Error('Patch binding changed');
      for (const ref of patch.readSet) {
        const item = store.read(ref.id, access);
        if (!item || item.record.version !== ref.version || item.record.hash !== ref.hash || item.status !== ref.status || ['revoked', 'deleted'].includes(item.record.status)) throw new Error('Patch read set changed or permission was revoked');
      }
      const target = store._authorizeWrite(patch.target.id, access);
      const policy = this.policy(target, patch.review, access, patch.readSet.map(ref => store.read(ref.id, access).record));
      if (!policy.eligible) throw new Error('Patch no longer satisfies automatic policy');
      const metadata = { ...target.metadata, checkedBy: MACHINE_REVIEW, checkedAt: new Date().toISOString(),
        machineReview: { policy: MACHINE_REVIEW, receiptId: control.id, bodyHash: target.hash, basis: policy.basis },
        ...(policy.validation ? { validation: policy.validation } : {}),
        ...(target.kind === 'FLOW' ? { explicitConvention: true } : {}),
        ...(policy.basis === 'exact-tool-observation' ? { claimType: 'report', observationOnly: true } : {}) };
      delete metadata.activationBlocked;
      const next = store._normalize({ ...target, status: 'active', metadata }, access, target);
      if (next.status !== 'active') throw new Error(`Automatic activation rejected: ${next.metadata.activationBlocked?.join('; ')}`);
      store._save(next, 'machine-adopt'); store._propagate(next.id, 'Automatic memory revision');
      if (next.kind === 'METHOD' && policy.validation) this.engine.learning.recordMachineOutcome(next, policy.validation, policy.originals, access, control.id);
      const after = [pin(next)];
      for (const ref of patch.previous) {
        const old = store._authorizeWrite(ref.id, access);
        const retired = { ...old, version: old.version + 1, status: 'revoked', updatedAt: new Date().toISOString(),
          metadata: { ...old.metadata, correctedBy: next.id, correctionReason: 'Later explicit intent in the same dimension and applicability', supersededByPatch: control.id } };
        store._save(retired, 'machine-supersede'); store._propagate(old.id, 'Default superseded'); after.push(pin(retired));
      }
      const updated = store._normalize({ ...control, body: JSON.stringify({ ...patch, state: 'committed', after, committedAt: new Date().toISOString() }) }, access, control);
      store._save(updated, 'machine-publish');
      return { state: 'committed', id: control.id, version: updated.version, targetId: next.id, after, basis: policy.basis };
    });
    this.engine._sourceChanged(result.after.map(r => r.id), access);
    return result;
  }

  async consider(target, access, agent, { signal, guard, originals: extra = [], progress } = {}) {
    signal?.throwIfAborted(); guard?.();
    const eligibility = this.preflight(target, access);
    if (!eligibility.eligible) return { state:'uncertain', targetId:target.id, code:eligibility.code, reason:eligibility.reason, modelRequested:false };
    if (!this.engine.runtime?.reviewMemories) return { state: 'uncertain', targetId: target.id, reason: 'Model route unavailable; originals retained' };
    signal?.throwIfAborted(); guard?.();
    const previous = this.related(target, access);
    const base = [...new Map([...this.originals(target, access), ...previous.flatMap(r => this.originals(r, access))].map(r => [r.id, r])).values()];
    const comparisons = extra.map(ref => {
      const item = this.store.read(ref.id, access);
      if (!item || item.status !== 'verified' || item.record.version !== ref.version || item.record.hash !== ref.hash
        || item.record.metadata.sourceKind !== 'host-visible-event') throw new Error('Comparison original unavailable or changed');
      return item.record;
    });
    const originals = [...new Map([...base, ...comparisons].map(r => [r.id, r])).values()];
    const readSet = [target, ...previous, ...originals];
    const snapshot = readSet.map(r => ({ ...pin(r), status: this.store.read(r.id, access)?.status }));
    const fingerprint = digest(snapshot);
    if (progress && progress.fingerprint !== fingerprint) throw new Error('Automatic review continuation read set changed');
    const fits = records => Buffer.byteLength(JSON.stringify(memoryReviewInput(target, records))) <= 96000;
    const uncovered = originals.filter(r => !base.some(b => b.id === r.id));
    const chunks = []; let chunk = [...base];
    if (!fits(base) || uncovered.some(r => !fits([...base, r]))) return { state: 'uncertain', targetId: target.id,
      reason: 'A required original exceeds one bounded review input; retain candidate',
      coverage: { complete: false, selectedIds: originals.map(r => r.id), reviewedIds: [], reason: 'review-input-too-large' } };
    for (const r of uncovered) {
      if (!fits([...chunk, r])) { chunks.push(chunk); chunk = [...base]; }
      chunk.push(r);
    }
    chunks.push(chunk);
    const index = progress?.index ?? 0;
    if (!Number.isSafeInteger(index) || index < 0 || index >= chunks.length || (progress?.responses?.length ?? 0) !== index) throw new Error('Invalid review continuation');
    const response = await this.engine.runtime.reviewMemories({ target, originals: chunks[index], signal }, agent);
    signal?.throwIfAborted(); guard?.();
    for (const ref of snapshot) {
      const item = this.store.read(ref.id, access);
      if (!item || item.record.version !== ref.version || item.record.hash !== ref.hash || item.status !== ref.status) throw new Error('Automatic review read set changed');
    }
    const checked = this.engine.memory.validateReview(response, target, chunks[index]);
    const responses = [...(progress?.responses ?? []), { review: checked, replacement: response.replacement, decision: response.decision }];
    const coverage = { complete: index + 1 === chunks.length, selectedIds: originals.map(r => r.id),
      reviewedIds: [...new Set(chunks.slice(0, index + 1).flatMap(records => records.map(r => r.id)))], batches: chunks.length, completedBatches: index + 1 };
    if (!coverage.complete) return { state: 'review-incomplete', targetId: target.id, coverage,
      progress: { fingerprint, index: index + 1, responses }, usage: response.__originStoneReceipt ?? null };
    const nonSupport = responses.find(r => r.review.suggestion !== 'supported');
    const chosen = nonSupport ?? responses[0];
    const review = { ...chosen.review, coverage,
      sources: [...new Map(responses.flatMap(r => r.review.sources).map(ref => [digest(ref), ref])).values()] };
    if (chosen.review.suggestion === 'narrow' && chosen.replacement && chunks.length === 1) {
      const replacement = chosen.replacement;
      if (typeof replacement.body !== 'string' || !replacement.body.trim() || replacement.body.length > 8000 || !Array.isArray(replacement.sources)
        || !replacement.sources.length || !Array.isArray(replacement.conditions) || (target.metadata.conditions ?? []).some(c => !replacement.conditions.some(n => same(c, n)))) throw new Error('Narrowing must preserve existing conditions and declare exact sources');
      // Replacement evidence obeys exactly the same versioned span contract as
      // the review itself. Top-level review citations are never substituted for
      // an omitted replacement selection.
      const sources = this.engine.memory.validateReview({ suggestion: 'narrow', reason: chosen.review.reason,
        sources: replacement.sources }, target, originals).sources;
      const candidate = this.engine.propose({ kind: target.kind, title: target.title, body: replacement.body, subject: target.subject, scope: target.scope,
        environment: target.environment, times: target.times, sources, metadata: { ...target.metadata, conditions: replacement.conditions, narrowedFrom: pin(target) } }, access);
      return { state: 'narrowing-proposed', targetId: target.id, coverage, additionalCandidates: candidate.id === target.id ? [] : [candidate.id], usage: response.__originStoneReceipt ?? null };
    }
    const staged = this.stage(target, review, access, { readSet, signal, guard });
    const result = this.commit(staged, access, { signal, guard });
    // A per-batch ambiguity does not certify a global investigation. Only a complete single review may request a decision.
    // AI owns routine review; unresolved evidence stays pending and never creates a human queue.
    return { ...result, coverage, usage: response.__originStoneReceipt ?? null };
  }

  decision(target, review, detail, access) {
    if (typeof detail.question !== 'string' || !detail.question.trim() || detail.question.length > 600
      || !Array.isArray(detail.options) || detail.options.length < 2 || detail.options.length > 3 || detail.options.some(o => typeof o !== 'string' || !o.trim() || o.length > 300)
      || typeof detail.investigation !== 'string' || !detail.investigation.trim()) return null;
    const id = `memory-decision-${digest([target.id, target.hash, review.sources, detail.question])}`;
    const old = this.store.read(id, access); if (old) return old.record;
    return this.store.put({ id, kind: 'E', title: detail.question, body: JSON.stringify({ state: 'open', target: pin(target), review, ...detail }), scope: target.scope,
      sources: [pin(target), ...review.sources], metadata: { view: 'memory-decision', sourceKind: 'memory-maintenance-v2' } }, access);
  }

  changes(access, args = {}) {
    const page = this.store.page(access, { view: args.decisions ? 'memory-decision' : 'memory-patch', cursor: args.cursor, limit: args.limit ?? 20,
      predicate: item => !args.decisions || JSON.parse(item.record.body).state === 'open' && JSON.parse(item.record.body).target.version === this.store.read(JSON.parse(item.record.body).target.id, access)?.record.version });
    return { items: page.items.map(i => { const data = JSON.parse(i.record.body), target = this.store.read(data.target.id, access); return { id: i.record.id, version: i.record.version, title: i.record.title, ...data, targetBody: target?.record.body ?? '', targetScope: target?.record.scope, currentTargetState: target?.record.status ?? 'unavailable' }; }), nextCursor: page.nextCursor };
  }

  decide(args, access) {
    if (!access.admin) throw new Error('Decision requires owner management');
    const result = this.store._transaction(() => {
      const control = this.store._authorizeWrite(args.id, access); this.store._checkVersion(control, args.expectedVersion);
      const decision = JSON.parse(control.body);
      if (control.metadata.view !== 'memory-decision' || decision.state !== 'open' || !['adopt', 'retain', 'defer'].includes(args.choice)) throw new Error('Decision is unavailable or choice is invalid');
      const item = this.store.read(decision.target.id, access);
      if (!item || item.record.version !== decision.target.version) throw new Error('Decision target changed; refresh');
      if (args.choice === 'adopt') {
        const target = this.store._authorizeWrite(item.record.id, access);
        const next = this.store._normalize({ ...target, status: 'active', metadata: { ...target.metadata,
          checkedBy: 'authenticated-owner-review', checkedAt: new Date().toISOString(),
          attestation: { scope: control.title, basis: 'Owner chose the displayed target after the displayed source comparison', limitations: 'Existing scope, conditions and verification gates still apply' } } }, access, target);
        if (next.status !== 'active') throw new Error('Record still lacks required verification; retained as uncertain');
        this.store._save(next, 'owner-resolve-ambiguity'); this.store._propagate(next.id, 'Owner resolved ambiguity');
        for (const old of this.related(target, access)) {
          this.store._authorizeWrite(old.id, access);
          this.store._save({ ...old, version: old.version + 1, status: 'revoked', metadata: { ...old.metadata, correctedBy: next.id, correctionReason: 'Explicit owner ambiguity decision' } }, 'owner-resolve-supersede');
          this.store._propagate(old.id, 'Owner resolved current default');
        }
      }
      const state = args.choice === 'adopt' ? 'adopted' : args.choice === 'retain' ? 'retained' : 'deferred';
      const updated = this.store._normalize({ ...control, body: JSON.stringify({ ...decision, state, resolvedAt: new Date().toISOString() }) }, access, control);
      this.store._save(updated, 'owner-decision'); return { id: updated.id, version: updated.version, state };
    });
    this.engine.contextByScope.clear(); return result;
  }

  undo(args, access) {
    if (!access.admin) throw new Error('Undo requires owner management');
    return this.store._transaction(() => {
      const control = this.store._authorizeWrite(args.id, access); this.store._checkVersion(control, args.expectedVersion);
      const patch = JSON.parse(control.body);
      if (control.metadata.view !== 'memory-patch' || patch.state !== 'committed') throw new Error('Only a committed automatic change can be undone');
      for (const ref of patch.after) { const r = this.store._authorizeWrite(ref.id, access); if (r.version !== ref.version) throw new Error('Knowledge changed after this patch; reread before undo'); }
      const target = this.store._authorizeWrite(patch.target.id, access);
      const stopped = { ...target, status: 'revoked', version: target.version + 1, metadata: { ...target.metadata, undoOfPatch: control.id } };
      this.store._save(stopped, 'machine-undo'); this.store._propagate(target.id, 'Automatic change undone');
      for (const ref of patch.previous) {
        const old = this.store._raw(ref.id, ref.version), current = this.store._authorizeWrite(ref.id, access);
        const restored = this.store._normalize({ ...old, status: 'active', metadata: { ...old.metadata, restoredFrom: pin(old) } }, access, current);
        if (restored.status !== 'active') throw new Error('Previous sources no longer justify restoration');
        this.store._save(restored, 'machine-restore'); this.store._propagate(ref.id, 'Previous default restored');
      }
      const next = this.store._normalize({ ...control, body: JSON.stringify({ ...patch, state: 'undone', undoneAt: new Date().toISOString() }) }, access, control);
      this.store._save(next, 'machine-undo-publish');
      this.engine.contextByScope.clear();
      return { id: next.id, version: next.version, state: 'undone' };
    });
  }
}
