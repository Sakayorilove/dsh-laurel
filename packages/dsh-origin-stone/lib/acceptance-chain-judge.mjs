/**
 * Judgement for the six-step acceptance chain.
 *
 * Kept separate from the executor on purpose: the executor records what happened, the
 * observer re-reads it from detached durable state, and only then is a verdict produced.
 * Every step is fail-closed: a missing durable fact fails the step instead of being
 * inferred from the executor's in-memory report.
 *
 * FIVE HARD GATES run before, and independently of, the per-step checks. They exist
 * because the per-step checks alone once accepted a chain whose second task wrote
 * {"appliedSkill":"invented-unregistered-skill","result":"FAILED"} and were still
 * reported as passed=true with failedSteps=[]. The three root causes were:
 *
 *   (a) only "appliedSkill is non-empty" was checked, never "it equals a skill that is
 *       actually persisted";
 *   (b) the task result was never inspected, so a recorded failure counted as success;
 *   (c) Array.prototype.every() returns true for an empty list, so an empty trajectory
 *       (no probes at all) was read as "nothing went wrong".
 *
 * The gates therefore are:
 *
 *   1. skill-exists           the applied skill is one of the persisted skill names
 *   2. invocation-trace       both trajectories are non-empty (an empty list is not clean)
 *   3. artifact-success       the artifact records success, not a failure result
 *   4. verification-evidence  the verification is bound, durable and later than its fix
 *   5. registry-supplied      the procedure reached the task through the registry
 *
 * A gate that cannot be evaluated fails. The gates read only `observations`, which the
 * detached observer derives from the reopened store, so a producer that edits its own
 * in-memory report cannot move the verdict.
 */
export const STEPS = Object.freeze([
  'failure', 'repair', 'verification', 'independent-review', 'managed-skill', 'second-task',
]);

export const GATES = Object.freeze([
  'skill-exists', 'invocation-trace', 'artifact-success', 'verification-evidence', 'registry-supplied',
]);

const reason = (condition, message) => condition ? null : message;
const reasons = list => [...new Set(list.filter(Boolean))];
const settle = found => ({ status: found.some(Boolean) ? 'fail' : 'pass', reasons: reasons(found) });
const listOf = value => Array.isArray(value) ? value : [];

/** A recorded result that says the work failed. Case-insensitive, so "FAILED" is caught. */
const FAILED_RESULT = /^(?:fail|failed|failing|failure|error|errored|abort|aborted|cancel|cancelled|canceled|reject|rejected|unsuccessful|unsuccessful|incomplete|broken|blocked|skipped|not-applied|not_?run|no-procedure-supplied|none)$/iu;
const NEGATED_RESULT = /\b(?:not|no|never|cannot|can't|didn't|did not|without)\b/iu;

/**
 * Did the task artifact record success? Unknown shapes fail closed: an artifact that does
 * not say it succeeded is not evidence that it succeeded.
 */
export function resultSucceeded(value) {
  if (value === true) return true;
  if (value === false || value === null || value === undefined) return false;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  if (typeof value === 'string') {
    const text = value.trim();
    return text.length > 0 && !FAILED_RESULT.test(text) && !NEGATED_RESULT.test(text);
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    if (value.ok === false || value.success === false || value.passed === false) return false;
    if (typeof value.status === 'string' && (FAILED_RESULT.test(value.status.trim()) || NEGATED_RESULT.test(value.status))) return false;
    if (typeof value.result === 'string') return resultSucceeded(value.result);
    return value.ok === true || value.success === true || value.passed === true;
  }
  return false;
}

/**
 * The five gates. Each returns its own failure list, attributed to the step it belongs to,
 * so a gate failure always shows up in failedSteps as well as in verdict.gates.
 */
function gateChecks(observations) {
  const steps = observations.steps ?? {};
  const second = steps['second-task'] ?? {};
  const review = steps['independent-review'] ?? {};
  const verification = steps['verification'] ?? {};
  const persisted = listOf(observations.skills?.names);
  const applied = typeof second.appliedSkill === 'string' ? second.appliedSkill : null;
  const skillProbes = listOf(second.skillProbes);
  const reviewProbes = listOf(review.reviewProbes);

  const gate = (id, failures, detail) => ({ id, ok: failures.length === 0, reasons: failures, detail });

  // 1. skill-exists. A name that is merely non-empty proves nothing; it has to be the name
  // of a skill the reopened store still holds.
  const skillKnown = applied !== null && applied.length > 0 && persisted.includes(applied);
  const skillExists = gate('skill-exists', skillKnown ? [] : [{
    step: 'second-task',
    message: applied === null ? 'the artifact records no applied skill name'
      : persisted.length === 0 ? 'no skill is persisted, so the applied skill ' + JSON.stringify(applied) + ' cannot exist'
        : 'the artifact claims skill ' + JSON.stringify(applied) + ' but the persisted skills are ' + JSON.stringify(persisted),
  }], { appliedSkill: applied, persisted });

  // 2. invocation-trace. An empty list is not a clean run: it is the absence of evidence,
  // and [].every() would otherwise report it as agreement.
  const traceFailures = [];
  if (!skillProbes.length) traceFailures.push({ step: 'second-task', message: 'the second task left no durable skill-invocation trace' });
  if (!reviewProbes.length) traceFailures.push({ step: 'independent-review', message: 'no durable review invocation was recorded for this episode' });
  const invocationTrace = gate('invocation-trace', traceFailures,
    { skillProbes: skillProbes.length, reviewProbes: reviewProbes.length });

  // 3. artifact-success. The result field has to say the work succeeded.
  const artifactOk = second.artifactPresent === true && resultSucceeded(second.result)
    && second.executionVerified === true;
  const artifactSuccess = gate('artifact-success', artifactOk ? [] : [{
    step: 'second-task',
    message: second.artifactPresent !== true ? 'the second task wrote no artifact to inspect'
      : 'the artifact must match an independently observed execution of the procedure on the new task inputs; result=' + JSON.stringify(second.result ?? null),
  }], { artifactPresent: second.artifactPresent === true, result: second.result ?? null });

  // 4. verification-evidence. A fix with no bound, later, distinct verification is a claim.
  const verificationFailures = [];
  const verificationIds = listOf(verification.verification?.verification).map(ref => ref?.id);
  const fixIds = listOf(verification.verification?.fix).map(ref => ref?.id);
  if (verification.verification == null) verificationFailures.push({ step: 'verification', message: 'the episode carries no verification record' });
  if (verification.bindsFix !== true || fixIds.length === 0) verificationFailures.push({ step: 'verification', message: 'the verification pins no fix source id and version' });
  if (verification.bindsVerification !== true || verificationIds.length === 0) verificationFailures.push({ step: 'verification', message: 'the verification pins no verification source id and version' });
  if (verification.bindsEpisodeEvents !== true) verificationFailures.push({ step: 'verification', message: 'the pinned verification ids are not durable events of this episode' });
  if (verification.laterThanFix !== true) verificationFailures.push({ step: 'verification', message: 'the verification is not later in sequence than the fix it certifies' });
  if (verification.independentExecution !== true) verificationFailures.push({ step: 'verification', message: 'the verification was not executed by an independent session' });
  if (verificationIds.some(id => fixIds.includes(id))) verificationFailures.push({ step: 'verification', message: 'the verification reuses the fix event as its own proof' });
  const verificationEvidence = gate('verification-evidence', verificationFailures, { verification: verification.verification ?? null });

  // 5. registry-supplied. The body has to have arrived through the registry, and it has to
  // be the body of the skill that is actually persisted.
  const registryFailures = [];
  if (second.suppliedThroughRegistry !== true) registryFailures.push({ step: 'second-task', message: 'the procedure reached the task by some route other than the registry' });
  if (!skillProbes.length) registryFailures.push({ step: 'second-task', message: 'no durable probe records which skill the second task was supplied' });
  else if (skillProbes.some(probe => (probe.suppliedSkill ?? null) === null)) registryFailures.push({ step: 'second-task', message: 'the second task was supplied no skill body at all' });
  else if (applied !== null && skillProbes.some(probe => probe.suppliedSkill !== applied)) registryFailures.push({ step: 'second-task', message: 'the supplied skill body and the recorded applied skill disagree' });
  if (skillProbes.length && skillProbes.every(probe => probe.bodyMatchesPersisted !== true)) registryFailures.push({ step: 'second-task', message: 'no supplied body matches a skill body the store can produce' });
  const registrySupplied = gate('registry-supplied', registryFailures, {
    suppliedThroughRegistry: second.suppliedThroughRegistry === true,
    probes: skillProbes.map(probe => ({ sessionId: probe.sessionId ?? null, suppliedSkill: probe.suppliedSkill ?? null, bodyMatchesPersisted: probe.bodyMatchesPersisted === true })),
  });

  return [skillExists, invocationTrace, artifactSuccess, verificationEvidence, registrySupplied];
}

/** Failure messages for one step, drawn from the gates plus any extra check of that step. */
const gateMessages = (gates, step) => gates.flatMap(g => g.reasons.filter(entry => entry.step === step).map(entry => g.id + ': ' + entry.message));

export function evaluate(observations, { producer } = {}) {
  const step = name => observations.steps?.[name] ?? {};
  const negatives = observations.negatives ?? {};
  const gates = gateChecks(observations);
  const gate = (name, stepName) => gateMessages(gates, stepName).filter(message => message.startsWith(name + ':'));
  const verdicts = {};

  {
    const s = step('failure'), found = [];
    found.push(reason(s.isError === true, 'no tool/result isError=true was captured from the deployed task'));
    found.push(reason(s.durable === true, 'the failure event is not a verified durable original'));
    found.push(reason(s.ids?.length > 0, 'the failure event carries no source id'));
    verdicts[1] = { step: 'failure', ...settle(found),
      evidence: { ids: s.ids ?? [], bodies: s.bodies ?? [], toolNames: s.toolNames ?? [] } };
  }
  {
    const s = step('repair'), found = [];
    found.push(reason(s.count > 0, 'no successful tool/result was captured after the failure'));
    found.push(reason(s.sameSession === true, 'the repair did not run in the same session/task as the failure'));
    found.push(reason(s.laterThanFailure === true, 'the repair is not later in sequence than the failure it is attributed to'));
    verdicts[2] = { step: 'repair', ...settle(found), evidence: { ids: s.ids ?? [], bodies: s.bodies ?? [] } };
  }
  {
    const s = step('verification'), found = [];
    found.push(reason(s.verification != null, 'the episode carries no verification record'));
    found.push(reason(s.bindsFix === true, 'the verification does not pin a fix source id and version'));
    found.push(reason(s.bindsVerification === true, 'the verification does not pin a verification source id and version'));
    found.push(...gate('verification-evidence', 'verification'));
    verdicts[3] = { step: 'verification', ...settle(found),
      evidence: { verification: s.verification ?? null, bindsEpisodeEvents: s.bindsEpisodeEvents === true,
        laterThanFix: s.laterThanFix === true } };
  }
  {
    const s = step('independent-review'), found = [];
    found.push(reason(s.reviewProbes?.length > 0, 'no review execution was recorded for this episode'));
    found.push(reason(s.reviewerSessions?.length > 0, 'no review execution was recorded for this episode'));
    found.push(reason(s.independent === true, 'the review was not performed by a distinct reviewer session'));
    found.push(reason(s.engineState === 'resolved_verified', 'the engine did not record the episode as resolved_verified'));
    found.push(...gate('invocation-trace', 'independent-review'));
    verdicts[4] = { step: 'independent-review', ...settle(found),
      evidence: { reviewerSessions: s.reviewerSessions ?? [], producerSession: s.producerSession,
        engineState: s.engineState, derivedMethods: s.derivedMethods ?? [],
        reviewProbes: s.reviewProbes ?? [] },
      note: 'The engine rejects a reviewer session that produced any of the supplied originals. '
        + 'The reviewer sessions listed here are read from the persisted usage ledger, not from the producer.' };
  }
  {
    const s = step('managed-skill'), found = [];
    found.push(reason(s.persistedNames?.length > 0, 'no managed skill was persisted after the accepted review'));
    found.push(reason(s.registered === true, 'a fresh agent could not discover the skill through SkillRegistry'));
    found.push(reason(s.loadedBytes > 0, 'the discovered skill produced no loadable instruction body'));
    found.push(reason(s.sourcePinned === true, 'the skill is not pinned to a source id and version'));
    verdicts[5] = { step: 'managed-skill', ...settle(found),
      evidence: { persistedNames: s.persistedNames ?? [], discoveredNames: s.discoveredNames ?? [],
        loadedBytes: s.loadedBytes ?? 0, states: s.states ?? [] } };
  }
  {
    const s = step('second-task'), found = [];
    found.push(reason(s.artifactPresent === true, 'the second task wrote no artifact'));
    found.push(reason(s.appliedSkill !== null && s.appliedSkill !== undefined, 'the second task artifact did not record an applied skill'));
    found.push(reason(s.suppliedThroughRegistry === true, 'the procedure reached the task by some route other than the registry'));
    found.push(...gate('skill-exists', 'second-task'));
    found.push(...gate('invocation-trace', 'second-task'));
    found.push(...gate('artifact-success', 'second-task'));
    found.push(...gate('registry-supplied', 'second-task'));
    found.push(reason(negatives.unrelatedCatalogEmpty === true, 'an unrelated task was offered the managed skill'));
    found.push(reason(negatives.unrelatedRegistryEmpty === true, 'an unrelated task discovered the managed skill through the registry'));
    found.push(reason(negatives.unrelatedSessionGotNoSkill === true, 'an unrelated task received a skill body'));
    verdicts[6] = { step: 'second-task', ...settle(found),
      evidence: { artifact: s.artifact ?? null, appliedSkill: s.appliedSkill ?? null,
        result: s.result ?? null, skillProbes: s.skillProbes ?? [], negatives } };
  }

  const failedSteps = STEPS.filter((name, index) => verdicts[index + 1].status !== 'pass');
  return {
    steps: verdicts, stepOrder: STEPS,
    gates: Object.fromEntries(gates.map(entry => [entry.id, { ok: entry.ok,
      reasons: entry.reasons.map(item => item.step + ': ' + item.message), detail: entry.detail }])),
    gatesPassed: gates.every(entry => entry.ok),
    failedSteps,
    passed: failedSteps.length === 0,
    counts: { persistedSkills: observations.skills?.names?.length ?? 0,
      discoveredSkills: observations.skills?.discoveredNames?.length ?? 0 },
    observations,
    limitation: 'This chain proves observation completeness and wiring on a scripted provider. '
      + 'It does not prove model quality, long-term task gain, or that a resolved episode was truly resolved.',
  };
}

export default { STEPS, GATES, evaluate, resultSucceeded };
