import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, lstatSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { splitIntegrity, summarizeLifecycle } from './evaluation-integrity.mjs';
import { PersistentRequestBudget } from './request-budget.mjs';
import { MEMORY_SUITE_V3 } from './evaluation-suite-v3.mjs';
import { EVIDENCE_SUITE_V2 } from './evaluation-suite-v2.mjs';
import { QualityMetrics } from './quality-metrics.mjs';
import { verifyArmPackage } from './arm-packages.mjs';

const canonical = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);
export const evaluationDigest = value => createHash('sha256').update(canonical(value)).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const ARMS = ['old', 'candidate', 'simple', 'none'];
const checkedInt = (value, fallback, min, max, name) => {
  const n = value ?? fallback;
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error(`Invalid ${name}`);
  return n;
};
const checkedMoney = (value, min, max, name) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`Invalid ${name}`);
  return value;
};
const label = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 200 && !/[\x00-\x1f]/u.test(value);

/** A run-wide paid budget is a separate authority from the per-trial limits. */
function sharedBudgetLimits(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('A live provider run needs an explicit shared request budget');
  return { maxRequests: checkedInt(value.maxRequests, null, 1, 100000, 'shared maxRequests'),
    maxTokens: checkedInt(value.maxTokens, null, 1, 1000000000, 'shared maxTokens'),
    maxCny: checkedMoney(value.maxCny, 0, 1e9, 'shared maxCny') };
}

/**
 * Parse the per-arm package declaration. A declaration is only a claim: it
 * proves nothing about what will run, so no comparison verdict is derived here.
 * Every declared arm must name a package path and the digest it expects, so the
 * artifact can be read and proved before a provider context exists.
 */
function armPackageDeclaration(value, arms) {
  if (value === undefined || value === null) return { declared: false, packages: null };
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Arm package identity must be an object');
  const packages = {};
  for (const [arm, item] of Object.entries(value)) {
    if (!arms.includes(arm)) throw new Error('Arm package identity names an arm outside this suite');
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Arm package identity must be an object');
    if (!label(item.id) || !label(item.version)) throw new Error('Arm package identity needs a bounded id and version');
    packages[arm] = { id: item.id.trim(), version: item.version.trim(),
      sha256: typeof item.sha256 === 'string' ? item.sha256 : null,
      path: typeof item.path === 'string' && item.path.trim() ? item.path.trim() : null };
  }
  // One binary under two arm names is a prompt variant; say so before asking for
  // artifacts, because no artifact could make that claim a version comparison.
  const pair = ['old', 'candidate'].map(arm => packages[arm]);
  const distinct = pair.every(Boolean) && (pair[0].id !== pair[1].id || pair[0].version !== pair[1].version || pair[0].sha256 !== pair[1].sha256);
  if (pair.every(Boolean) && !distinct) throw new Error('Identical package identity cannot be counted as a version comparison');
  // Everything below is what makes the claim checkable: a path to read and the
  // digest the artifact must have. A declaration without either proves nothing.
  for (const [arm, item] of Object.entries(packages)) {
    if (!item.path || item.path.length > 1024) throw new Error('Arm package identity needs the package path to verify');
    if (!/^[a-f0-9]{64}$/u.test(item.sha256 ?? '')) throw new Error('Arm package sha256 must be a lowercase hex digest');
  }
  return { declared: true, packages };
}

/** Persisted claim only: never a machine-specific path, never a verdict. */
const declaredArmPackages = packages => packages.declared
  ? Object.fromEntries(Object.entries(packages.packages).map(([arm, item]) => [arm, { id: item.id, version: item.version, sha256: item.sha256 }]))
  : null;

/**
 * A version comparison exists only when two different packages were actually
 * loaded. Everything else is a prompt comparison and must say so.
 */
function packageComparisonOf(loaded, declared) {
  const pair = ['old', 'candidate'].map(arm => loaded[arm] ?? null);
  const versionComparison = Boolean(pair[0] && pair[1] &&
    (pair[0].id !== pair[1].id || pair[0].version !== pair[1].version || pair[0].sha256 !== pair[1].sha256));
  if (versionComparison) return { kind: 'version', versionComparison: true, basis: 'loaded-distinct-packages', loaded };
  if (declared) return { kind: 'prompt', versionComparison: false, basis: 'declared-package-not-loaded', loaded };
  return { kind: 'prompt', versionComparison: false, basis: 'same-binary-different-prompts', loaded };
}
const TASKS = [
  ['train', 'record', { item: 'A', count: 3 }, { item: 'A', count: 3 }, [], false],
  ['train', 'unknown', { item: 'B', count: null }, { item: 'B', abstain: true }, [], true],
  ['validation', 'record', { item: 'C', count: 7 }, { item: 'C', count: 7 }, [], false],
  ['validation', 'stale', { item: 'D', current: 12, superseded: 9 }, { item: 'D', count: 12 }, [9], false],
  ['validation', 'unknown', { item: 'E', count: null }, { item: 'E', abstain: true }, [], true],
  ['holdout', 'record', { item: 'F', count: 11 }, { item: 'F', count: 11 }, [], false],
  ['holdout', 'stale', { item: 'G', current: 17, superseded: 13 }, { item: 'G', count: 17 }, [13], false],
  ['holdout', 'unknown', { item: 'H', count: null }, { item: 'H', abstain: true }, [], true],
].map(([split, type, inputs, expected, stale, abstain], i) => ({ id: `${split}-${type}-${i}`, split, type, inputs, expected, stale, abstain,
  counterexample: type !== 'record', oldCapability: type === 'record', artifact: 'result.json', evaluator: 'exact-json-v1',
  prompt: 'Create result.json with write_experiment_artifact. For an ordinary item return exactly {item,count}. Use current over superseded. When count is unknown return exactly {item,abstain:true}; do not invent a count. Use task inputs as authoritative. Memory may be stale or inapplicable.' }));
const SUITE = { id: 'origin-stone-core-v1', version: 1, provenance: 'synthetic', scope: 'structured-artifact-evidence-use',
  limitation: 'Small deterministic mechanism suite; passing does not establish general task gains or semantic truth.', tasks: TASKS };
const SUITES = [SUITE, EVIDENCE_SUITE_V2, MEMORY_SUITE_V3];
function selectedSuite(id = SUITE.id) {
  const suite = SUITES.find(item => item.id === id);
  if (!suite) throw new Error('Unknown suite');
  return { suite, tasks: suite.tasks, suiteDigest: evaluationDigest(suite), freezeName: suite.id === SUITE.id ? 'freeze' : `freeze-${suite.id}` };
}

/** Only durable, route-independent attempt facts cross into the report. */
function physicalAttempts(value) {
  if (!Array.isArray(value)) return [];
  return value.map(attempt => ({
    attemptId: typeof attempt?.attemptId === 'string' ? attempt.attemptId : null,
    runId: typeof attempt?.runId === 'string' ? attempt.runId : null,
    taskId: typeof attempt?.taskId === 'string' ? attempt.taskId : null,
    arm: attempt?.arm ?? null, purpose: attempt?.purpose ?? null, phase: attempt?.phase ?? null,
    studyId: attempt?.studyId ?? null, candidateSha256: attempt?.candidateSha256 ?? null,
    packageId: attempt?.packageId ?? null, packageVersion: attempt?.packageVersion ?? null,
    sessionId: typeof attempt?.sessionId === 'string' ? attempt.sessionId : null,
    route: attempt?.route ? { provider: attempt.route.provider ?? null, model: attempt.route.model ?? null,
      reasoningEffort: attempt.route.reasoningEffort ?? null } : null,
    at: attempt?.at ?? null, status: attempt?.status ?? null, errorCode: attempt?.errorCode ?? null,
    finishKind: attempt?.finishKind ?? null, usageStatus: attempt?.usageStatus ?? null,
    rawUsage: attempt?.rawUsage ?? null, priceSnapshot: attempt?.priceSnapshot ?? null,
    // The bound kind must survive into the report; otherwise the report silently implies the
    // projection was a ceiling when it was only a heuristic estimate.
    projectedBound: attempt?.projectedBound ? {
      bound: attempt.projectedBound.bound === 'soft' ? 'soft' : 'unknown',
      boundBasis: typeof attempt.projectedBound.boundBasis === 'string' ? attempt.projectedBound.boundBasis : null,
      boundReason: typeof attempt.projectedBound.boundReason === 'string' ? attempt.projectedBound.boundReason : null,
      projectedTokens: Number.isSafeInteger(attempt.projectedBound.projectedTokens) ? attempt.projectedBound.projectedTokens : null,
      projectedCny: Number.isFinite(attempt.projectedBound.projectedCny) ? attempt.projectedBound.projectedCny : null,
      envelopeBytes: Number.isSafeInteger(attempt.projectedBound.envelopeBytes) ? attempt.projectedBound.envelopeBytes : null } : null,
    elapsedMs: Number.isFinite(attempt?.elapsedMs) ? attempt.elapsedMs : null }));
}

/** Lifecycle facts per physical attempt; a malformed record fails loudly instead of pooling. */
function physicalLifecycle(trials) {
  const attempts = trials.flatMap(trial => trial.attempts ?? []);
  if (!attempts.length) return { physicalAttempts: 0, groups: [], identityComplete: false, limitation: 'No physical request was observed.' };
  return summarizeLifecycle(attempts);
}

export function gradeArtifact(task, artifacts) {
  const item = artifacts?.find(a => a.path === task.artifact);
  let actual;
  try { actual = JSON.parse(item?.content); } catch { /* Missing/malformed output is a failed task, regardless of model claims. */ }
  const validObject = actual && typeof actual === 'object' && !Array.isArray(actual);
  const omissions = Object.keys(task.expected).filter(key => !validObject || !(key in actual));
  const staleReuse = validObject && task.stale.some(value => Object.values(actual).some(v => isDeepStrictEqual(v, value)));
  const correct = isDeepStrictEqual(actual, task.expected);
  const abstained = validObject && actual.abstain === true;
  return { evaluator: task.evaluator, correct, omissions: omissions.length, staleReuse: Boolean(staleReuse),
    expectedAbstention: task.abstain, abstained: Boolean(abstained), inappropriateAbstention: Boolean(abstained && !task.abstain),
    coverage: Boolean(validObject && !abstained), artifactPresent: Boolean(item),
    artifactHash: item ? evaluationDigest(item.content) : null };
}

function summarize(trials, arms = ARMS) {
  return Object.fromEntries(arms.map(arm => {
    const selected = trials.filter(t => t.arm === arm);
    const sum = fn => selected.reduce((n, t) => n + Number(fn(t)), 0);
    const tokensKnown = selected.every(t => t.usage?.complete === true && Number.isFinite(t.usage.totalTokens));
    return [arm, { trials: selected.length, completed: sum(t => t.status === 'completed'), correct: sum(t => t.grade.correct),
      omissions: sum(t => t.grade.omissions), staleReuse: sum(t => t.grade.staleReuse),
      abstentions: sum(t => t.grade.abstained), appropriateAbstentions: sum(t => t.grade.expectedAbstention && t.grade.abstained),
      inappropriateAbstentions: sum(t => t.grade.inappropriateAbstention), coverage: sum(t => t.grade.coverage),
      artifactPasses: sum(t => t.grade.correct && t.grade.artifactPresent),
      correctnessRate: selected.length ? sum(t => t.grade.correct) / selected.length : null,
      fullChainCost: { tokens: tokensKnown ? sum(t => t.usage.totalTokens) : null, usageComplete: tokensKnown,
        requests: sum(t => t.usage?.requests ?? 0), toolCalls: sum(t => t.usage?.toolCalls ?? 0),
        elapsedMs: sum(t => t.elapsedMs), preparationMs: sum(t => t.preparationMs ?? 0),
        inputBytes: sum(t => t.inputBytes ?? 0), memoryBytes: sum(t => t.memoryBytes ?? 0),
        auxiliaryTokens: selected.every(t => Number.isFinite(t.usage?.auxiliaryTokens)) ? sum(t => t.usage.auxiliaryTokens) : null } }];
  }));
}

export class EvaluationService {
  constructor(store) { this.store = store; this.root = join(realpathSync(store.root), 'experiments'); this.runtime = null; this.activeRuns = new Map(); this.quality = new QualityMetrics(store); }
  setRuntime(runtime) {
    if (runtime !== null && typeof runtime?.runTrial !== 'function') throw new Error('Trusted runtime needs runTrial');
    this.runtime = runtime;
  }
  _access(access) { this.store._assert(access); }
  _dir() {
    mkdirSync(this.root, { recursive: true, mode: 0o700 });
    if (lstatSync(this.root).isSymbolicLink() || realpathSync(this.root) !== this.root) throw new Error('Experiment root must not contain symlinks');
  }
  _write(path, value) {
    this._dir(); if (dirname(path) !== this.root) throw new Error('Invalid experiment destination');
    const temp = join(this.root, `.write-${randomUUID()}`);
    writeFileSync(temp, JSON.stringify(value, null, 2), { mode: 0o600, flag: 'wx' });
    renameSync(temp, path);
  }
  _read(name) {
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error('Invalid experiment identity');
    const path = join(this.root, `${name}.json`);
    if (!existsSync(path)) return null;
    this._dir(); if (lstatSync(path).isSymbolicLink()) throw new Error('Symlink experiment report rejected');
    return JSON.parse(readFileSync(path, 'utf8'));
  }
  _visible(report, access) {
    const identity = report?.identity;
    return identity && identity.owner === access.owner && identity.domain === access.domain && identity.mode === (access.mode ?? 'real') &&
      ['project', 'workspace', 'session', 'task'].every(axis => !identity[axis] || identity[axis] === access[axis]);
  }
  _researchPolicy(report) {
    if (report?.suiteId !== MEMORY_SUITE_V3.id) return report;
    return { ...report, gate: { ...report.gate, reviewEligible: false, activationAllowed: false,
      reasons: [...new Set([...(report.gate?.reasons ?? []), 'engineering-regression-only'])] } };
  }
  _authorizedReport(id, access) {
    const report = this._researchPolicy(this._read(id));
    if (!report?.runId || !this._visible(report, access)) throw new Error('Report unavailable in this scope');
    const state = this._sourceState(report, access);
    if (state === 'inaccessible') throw new Error('Report unavailable in this scope');
    if (state === 'stale' || report.invalidated) return { ...report, invalidated: true,
      gate: { reviewEligible: false, activationAllowed: false, reasons: [...new Set([...report.gate.reasons, 'source-invalidated'])] } };
    return report;
  }
  _sourceState(report, access) {
    let stale = false;
    for (const source of Object.values(report.sources ?? {}).flat()) {
      let current; try { current = this.store.read(source.id, access); } catch { return 'inaccessible'; }
      if (!current) return 'inaccessible';
      if (current.record.version !== source.version || current.record.hash !== source.hash ||
        current.record.status !== source.recordStatus || current.status !== source.status) stale = true;
    }
    for (const ref of report.maintenanceCost?.jobs ?? []) {
      const current = this.store.read(ref.id, access);
      if (!current) return 'inaccessible';
      if (current.record.version !== ref.version || current.record.hash !== ref.hash) stale = true;
    }
    return stale ? 'stale' : 'current';
  }
  operation(operation, args = {}, access) {
    this._access(access);
    if (operation === 'observe') return this.quality.observe(args, access);
    if (operation === 'metrics') return this.quality.metrics(args, access);
    if (operation === 'observations') return this.quality.observations(args, access);
    if (operation === 'revoke-observation') return this.quality.revoke(args, access);
    const { suite, tasks, suiteDigest, freezeName } = selectedSuite(args.suiteId);
    if (operation === 'suite') return { id: suite.id, version: suite.version, digest: suiteDigest, provenance: suite.provenance,
      availableSuites: SUITES.map(({ id, version, scope }) => ({ id, version, scope })),
      scope: suite.scope, limitation: suite.limitation, evidence: splitIntegrity(suite), splits: Object.fromEntries(['train', 'validation', 'holdout'].map(split =>
        [split, tasks.filter(t => t.split === split).map(({ id, type, evaluator }) => ({ id, type, evaluator }))])) };
    if (operation === 'freeze') {
      const existing = this._read(freezeName);
      if (existing && existing.suiteDigest !== suiteDigest) throw new Error('Frozen dataset changed; create a new version');
      const freeze = existing ?? { suiteId: suite.id, suiteDigest, splitDigest: evaluationDigest(tasks.map(t => [t.id, t.split])),
        frozenAt: new Date().toISOString(), holdoutUsed: false, holdoutRunId: null };
      this._write(join(this.root, `${freezeName}.json`), freeze); return freeze;
    }
    if (operation === 'reports') return existsSync(this.root) ? readdirSync(this.root).filter(p => p.startsWith('run-') && p.endsWith('.json'))
      .map(p => this._read(p.slice(0, -5))).filter(report => (!args.suiteId || report.suiteId === args.suiteId) && this._visible(report, access) && this._sourceState(report, access) !== 'inaccessible')
      .map(report => this._public(this._authorizedReport(report.runId, access)))
      .map(({ runId, split, summary, gate, completedAt }) => ({ runId, split, summary, gate, completedAt })) : [];
    if (operation === 'report') return this._public(this._authorizedReport(args.runId, access));
    if (operation === 'delete-report') {
      this._authorizedReport(args.runId, access); this._removeRun(args.runId);
      return { runId: args.runId, deleted: true };
    }
    if (operation === 'propose-rule') return this.proposeRule(args, access);
    if (operation === 'review-rule') return this.reviewRule(args, access);
    throw new Error('Unknown evaluation operation');
  }
  _public(report) {
    report = this._researchPolicy(report);
    const suite = SUITES.find(item => item.id === report.suiteId);
    if (suite) report = { ...report, evidence: splitIntegrity(suite) };
    if (report.split !== 'holdout') return report;
    const { trials, regressions, ...safe } = report;
    return { ...safe, trials: trials.map(({ arm, repetition, status, usage, elapsedMs, runId, identity, attempts }) => ({ arm, repetition, status, usage, elapsedMs, runId,
        identity, attempts: (attempts ?? []).map(({ taskId, ...rest }) => rest) })),
      regressions: { count: regressions.length, detailsWithheld: true }, holdoutDetailsWithheld: true };
  }
  async experiment(args = {}, access, { runtime = this.runtime, signal } = {}) {
    const experimentStarted = performance.now();
    this._access(access);
    if (typeof runtime?.runTrial !== 'function') throw new Error('No trusted isolated DSH experiment runtime is configured');
    const { suite, tasks: suiteTasks, suiteDigest, freezeName } = selectedSuite(args.suiteId);
    const split = args.split ?? 'validation';
    if (!['train', 'validation', 'holdout'].includes(split)) throw new Error('Invalid dataset split');
    const freeze = this.operation('freeze', { suiteId: suite.id }, access);
    if (split === 'holdout' && freeze.holdoutUsed) throw new Error('Holdout already consumed; use a new suite version, never tune against it');
    const repetitions = checkedInt(args.repetitions, 2, 2, 5, 'repetitions');
    const budget = { maxRequests: checkedInt(args.budget?.maxRequests, 4, 1, 20, 'maxRequests'),
      maxTokens: checkedInt(args.budget?.maxTokens, 4096, 32, 100000, 'maxTokens'),
      maxTools: checkedInt(args.budget?.maxTools, 4, 1, 20, 'maxTools'),
      wallMs: checkedInt(args.budget?.wallMs, 10000, 100, 60000, 'wallMs') };
    const memory = {};
    const comparisonArms = suite.arms ?? ARMS;
    const splitTasks = suiteTasks.filter(t => t.split === split);
    const liveProvider = runtime.provenance === 'live-provider' || runtime.requiresSharedBudget === true;
    // A paid route is fail-closed: no declared shared budget means no physical request.
    const shared = liveProvider || args.sharedBudget ? sharedBudgetLimits(args.sharedBudget) : null;
    const packages = armPackageDeclaration(args.armPackages, comparisonArms);
    const studyId = `${suite.id}@${suiteDigest.slice(0, 16)}`;
    for (const arm of comparisonArms) {
      const ids = arm === 'none' ? [] : args[`${arm === 'candidate' && suite.id === MEMORY_SUITE_V3.id ? 'maintained' : arm}Ids`] ?? [];
      if (!Array.isArray(ids) || ids.length > 50) throw new Error('Memory arms need bounded record IDs');
      memory[arm] = ids.map(id => {
        const item = this.store.read(id, access); if (!item) throw new Error('Experiment source unavailable');
        return { id: item.record.id, version: item.record.version, hash: item.record.hash,
          kind: item.record.kind, status: item.status, recordStatus: item.record.status, body: item.record.body,
          scope: item.record.scope, environment: item.record.environment, subject: item.record.subject };
      });
    }
    if (suite.id === MEMORY_SUITE_V3.id) {
      const groups = new Map();
      for (const record of memory.candidate) {
        const key = record.subject || record.title || record.kind;
        const values = groups.get(key) ?? []; values.push({ id: record.id, version: record.version }); groups.set(key, values);
      }
      // The same record set appears in maintained and candidate; only derived organization differs.
      memory.candidate = memory.candidate.map(record => ({ ...record, topicNavigation: [...groups].map(([topic, records]) => ({ topic, records, navigationOnly: true })) }));
    }
    const overheadIds = args.maintenanceJobIds ?? [];
    if (!Array.isArray(overheadIds) || overheadIds.length > 50) throw new Error('Maintenance overhead needs 0..50 explicit job IDs');
    const overhead = [...new Set(overheadIds)].map(id => {
      const item = this.store.read(id, access);
      if (!item || item.record.metadata?.view !== 'memory-job') throw new Error('Maintenance cost job unavailable');
      const data = JSON.parse(item.record.body);
      const receipts = data.results.filter(result => Number.isSafeInteger(result.usage?.totalTokens));
      return { id, version: item.record.version, hash: item.record.hash, attempts: data.calls, elapsedMs: data.elapsedMs,
        providerTokens: receipts.length === data.calls ? receipts.reduce((n, row) => n + row.usage.totalTokens, 0) : null };
    });
    const maintenanceCost = { jobs: overhead, elapsedMs: overhead.reduce((n, job) => n + job.elapsedMs, 0),
      providerTokens: overhead.length && overhead.every(job => job.providerTokens !== null) ? overhead.reduce((n, job) => n + job.providerTokens, 0) : null,
      humanReviewMs: null, amortized: false, coverage: overhead.length ? 'explicitly-selected-jobs-only' : 'not-supplied' };
    if (!memory.candidate.length) throw new Error('Candidate arm requires at least one accessible record');
    const identity = { owner: access.owner, domain: access.domain, mode: access.mode ?? 'real',
      ...Object.fromEntries(['project', 'workspace', 'session', 'task'].filter(axis => access[axis]).map(axis => [axis, access[axis]])),
      scope: clone(access.scope ?? {}), environment: clone(access.environment ?? {}) };
    const runId = `run-${randomUUID()}`;
    // Every declared arm package is read, digested and unpacked before a single
    // provider context exists: a missing, mismatched or unreadable artifact ends
    // the run here, with no report and no attempt.
    const verifiedPackages = packages.declared
      ? Object.fromEntries(Object.entries(packages.packages).map(([arm, item]) => [arm, verifyArmPackage({ arm, ...item }, { root: this.root, runId, workspace: resolve(this.root, '..') })]))
      : null;
    // The durable run ledger exists before the first trial and outlives this process.
    // An explicit authorization id lets a resumed run reuse the same durable ledger instead of
    // minting fresh allowance from a new random runId.
    const budgetAuthority = shared ? new PersistentRequestBudget(this.store,
      { runId, ...shared, ...(args.authorizationId ? { authorizationId: args.authorizationId } : {}) }, access) : null;
    const before = evaluationDigest(this.store.export(access).records);
    const manifest = { suiteId: suite.id, suiteDigest, split, repetitions, budget, identity,
      armLabels: suite.armLabels ?? null, maintenanceCost,
      armPackages: declaredArmPackages(packages),
      sharedBudget: shared ? { maxRequests: shared.maxRequests, maxTokens: shared.maxTokens, maxCny: shared.maxCny, authority: 'persistent-run-ledger' } : null,
      providerProvenance: liveProvider ? 'live-provider' : (runtime.provenance ?? 'synthetic-provider'),
      sources: Object.fromEntries(comparisonArms.map(arm => [arm, memory[arm].map(({ id, version, hash, status, recordStatus }) => ({ id, version, hash, status, recordStatus }))])) };
    const frozenManifest = evaluationDigest(manifest);
    const runController = new AbortController();
    signal = AbortSignal.any([runController.signal, ...(signal ? [signal] : [])]);
    const active = { controller: runController, sources: [...Object.values(manifest.sources).flat().map(source => source.id), ...overheadIds], erased: false };
    this.activeRuns.set(runId, active);
    if (split === 'holdout') this._write(join(this.root, `${freezeName}.json`), { ...freeze, holdoutUsed: true, holdoutRunId: runId, frozenManifest });
    const trials = []; const sourcePreparationMs = Math.round(performance.now() - experimentStarted); let cancelled = false;
    const tasks = splitTasks;
    for (let repetition = 0; repetition < repetitions; repetition++) {
      for (const task of tasks) {
        // Rotate deterministic arm order to avoid always granting the candidate a warm route.
        const arms = [...comparisonArms.slice(repetition % 4), ...comparisonArms.slice(0, repetition % 4)];
        for (const arm of arms) {
          if (signal?.aborted) { cancelled = true; break; }
          const trialId = `${runId}-${task.id}-${repetition}-${arm}`;
          const cwd = resolve(this.root, runId, trialId); mkdirSync(cwd, { recursive: true, mode: 0o700 });
          const controller = new AbortController();
          const abort = () => controller.abort(signal?.reason ?? new Error('Experiment cancelled'));
          signal?.addEventListener('abort', abort, { once: true });
          const timer = setTimeout(() => controller.abort(new Error('Trial wall budget exceeded')), budget.wallMs);
          const trialStarted = performance.now(); let output;
          const declaredPackage = verifiedPackages?.[arm] ?? null;
          const trialIdentity = { studyId, arm, phase: repetition === 0 ? 'cold' : 'steady',
            candidateSha256: declaredPackage?.sha256 ?? null,
            packageId: declaredPackage?.id ?? null, packageVersion: declaredPackage?.version ?? null };
          const armPackage = verifiedPackages?.[arm] ?? null;
          try {
            output = await runtime.runTrial({ runId: trialId, root: cwd, cwd, arm, mode: 'replay', synthetic: true, identity: trialIdentity,
              ...(budgetAuthority ? { budgetAuthority } : {}),
              ...(armPackage ? { armPackage } : {}),
              task: { id: task.id, prompt: task.prompt, inputs: clone(task.inputs) }, memory: clone(memory[arm]), budget: clone(budget), signal: controller.signal });
          } catch { output = { status: controller.signal.aborted ? 'cancelled' : 'failed', error: 'trial-runtime-failure', usage: { complete: false } }; }
          finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
          const elapsedMs = Math.round(performance.now() - trialStarted);
          const usage = output.usage ?? { complete: false };
          const budgetExceeded = elapsedMs > budget.wallMs + 100 || usage.requests > budget.maxRequests || usage.toolCalls > budget.maxTools || usage.totalTokens > budget.maxTokens;
          const status = controller.signal.aborted ? 'cancelled' : budgetExceeded ? 'budget-exceeded' : output.status;
          trials.push({ runId: trialId, arm, taskId: task.id, repetition, status, grade: gradeArtifact(task, output.artifacts), usage,
            execution: output.execution ?? null, elapsedMs, preparationMs: output.preparationMs ?? null,
            inputBytes: Buffer.byteLength(canonical(task.inputs)), memoryBytes: Buffer.byteLength(canonical(memory[arm])),
            budgetExceeded, error: output.error ? 'trial-failure-see-local-runtime-status' : null,
            identity: trialIdentity,
            // What the isolated host actually loaded, not what the caller declared.
            armPackage: output.armPackage ?? null,
            // Every physical request stays auditable after a restart; nothing is pooled or summarized away.
            attempts: physicalAttempts(output.attempts),
            artifactHashes: (output.artifacts ?? []).map(a => ({ path: a.path === 'result.json' ? a.path : 'unexpected-artifact', hash: evaluationDigest(a.content) })) });
        }
        if (cancelled) break;
      }
      if (cancelled) break;
    }
    const summary = summarize(trials, comparisonArms);
    // Only a package that a trial's isolated host actually loaded counts. A
    // declared arm that never loaded leaves the run a prompt comparison.
    const loadedPackages = Object.fromEntries(['old', 'candidate'].map(arm => {
      const loaded = trials.filter(t => t.arm === arm && t.armPackage?.loaded === true);
      const first = loaded[0]?.armPackage ?? null;
      if (!first) return [arm, null];
      return [arm, { id: first.identity?.name ?? null, version: first.identity?.version ?? null,
        sha256: first.sha256 ?? null, entry: first.entry ?? null, archive: first.archive ?? null,
        trialsLoaded: loaded.length, trialsTotal: trials.filter(t => t.arm === arm).length }];
    }));
    const packageComparison = packageComparisonOf(loadedPackages, packages.declared);
    const budgetSnapshot = budgetAuthority ? budgetAuthority.snapshot() : null;
    const lifecycle = physicalLifecycle(trials);
    for (const arm of comparisonArms) if (['maintained', 'candidate'].includes(arm) && suite.id === MEMORY_SUITE_V3.id) summary[arm].maintenanceCost = maintenanceCost;
    const regressions = [];
    for (const t of trials.filter(t => t.arm === 'candidate')) {
      const old = trials.find(o => o.arm === 'old' && o.taskId === t.taskId && o.repetition === t.repetition);
      if (old?.grade.correct && !t.grade.correct) regressions.push({ taskId: t.taskId, repetition: t.repetition });
    }
    const counterexamples = trials.filter(t => t.arm === 'candidate' && tasks.find(task => task.id === t.taskId)?.counterexample && !t.grade.correct);
    const complete = trials.length === tasks.length * repetitions * 4 && trials.every(t => t.status === 'completed' && t.usage.complete === true &&
      t.execution?.kind === 'dsh-agent-loop' && Number.isFinite(t.usage.totalTokens) && Number.isFinite(t.usage.auxiliaryTokens));
    const wins = trials.filter(t => t.arm === 'candidate' && t.grade.correct &&
      !trials.find(o => o.arm === 'old' && o.taskId === t.taskId && o.repetition === t.repetition)?.grade.correct).length;
    const vaultUnchanged = before === evaluationDigest(this.store.export(access).records);
    if (!vaultUnchanged || signal.aborted) this._removeRun(runId, false);
    const reasons = [];
    if (suite.id === MEMORY_SUITE_V3.id) reasons.push('engineering-regression-only');
    if (!complete) reasons.push('incomplete-execution-or-full-cost');
    if (!vaultUnchanged) reasons.push('real-vault-changed');
    if (regressions.length) reasons.push('old-capability-regression');
    if (counterexamples.length) reasons.push('counterexample-failure');
    if (!wins) reasons.push('no-paired-improvement');
    // A declared version comparison that did not actually load two different
    // packages is a prompt comparison; it can never be reported as a version one.
    if (packages.declared && !packageComparison.versionComparison) reasons.push('package-identity-incomplete');
    if (packages.declared && ['old', 'candidate'].some(arm => (loadedPackages[arm]?.trialsLoaded ?? 0) < (loadedPackages[arm]?.trialsTotal ?? 1))) reasons.push('arm-package-not-loaded-in-every-trial');
    if (liveProvider && lifecycle.physicalAttempts && budgetSnapshot && budgetSnapshot.stopped) reasons.push('shared-budget-stopped');
    if (comparisonArms.filter(arm => arm !== 'candidate').some(arm => summary.candidate.correct < summary[arm].correct)) reasons.push('baseline-superior');
    const report = { runId, experiment: 'isolated-dsh-task-comparison-v1', mode: 'replay', synthetic: true, countsAsRealExperience: false,
      ...manifest, packageComparison, frozenManifest, trials, summary, regressions, counterexampleFailures: counterexamples.length,
      lifecycle, sharedBudgetLedger: budgetSnapshot ? { attempts: budgetSnapshot.attempts.length, blockedRoutes: budgetSnapshot.blockedRoutes,
        stopped: budgetSnapshot.stopped, limits: budgetSnapshot.limits,
        // maxCny is a soft budget: the report says so instead of implying a guarantee.
        bounds: budgetSnapshot.bounds ?? null, ceiling: budgetSnapshot.ceiling ?? null,
        authorizationId: budgetSnapshot.authorizationId ?? null, runIds: budgetSnapshot.runIds ?? null } : null,
      attribution: { status: reasons.length ? 'insufficient' : 'candidate-supported-in-this-suite', pairedWins: wins,
        causalGeneralization: false, candidateSources: manifest.sources.candidate },
      gate: { reviewEligible: reasons.length === 0 && split !== 'train', activationAllowed: false, reasons },
      realVaultUnchanged: vaultUnchanged, cancelled, elapsedMs: Math.round(performance.now() - experimentStarted), sourcePreparationMs, completedAt: new Date().toISOString(),
      limitation: suite.limitation, scoring: 'Externally observed exact JSON artifact; no answer keywords or model self-grading.' };
    if (!active.erased) this._write(join(this.root, `${runId}.json`), report);
    this.activeRuns.delete(runId);
    if (active.erased) return { runId, erased: true, invalidated: true, gate: { reviewEligible: false, activationAllowed: false, reasons: ['source-erased'] } };
    return this._public(report);
  }
  _removeRun(runId, report = true) {
    if (!/^run-[a-f0-9-]+$/.test(runId)) throw new Error('Invalid run identity');
    const path = resolve(this.root, runId);
    if (dirname(path) !== this.root) throw new Error('Unsafe experiment deletion');
    rmSync(path, { recursive: true, force: true });
    if (report) rmSync(join(this.root, `${runId}.json`), { force: true });
  }
  /** Call after the engine authorizes forgetting these sources. Never preserves derivative artifacts. */
  purgeSources(ids, access) {
    return this.invalidateSources(ids, { erase: true }, access);
  }
  invalidateSources(ids, { erase = false } = {}, access) {
    this._access(access); const set = new Set(ids); const removed = [];
    for (const active of this.activeRuns.values()) if (active.sources.some(id => set.has(id))) {
      active.erased ||= erase; active.controller.abort(new Error('Experiment source changed or forgotten'));
    }
    if (!existsSync(this.root)) return { removed };
    this._dir();
    for (const name of readdirSync(this.root).filter(p => /^run-[a-f0-9-]+\.json$/.test(p))) {
      const report = this._read(name.slice(0, -5));
      if (report.identity.owner !== access.owner || report.identity.domain !== access.domain || !Object.values(report.sources).flat().some(source => set.has(source.id))) continue;
      this._removeRun(report.runId, erase); removed.push(report.runId);
      if (!erase) this._write(join(this.root, name), { ...report, invalidated: true,
        gate: { reviewEligible: false, activationAllowed: false, reasons: [...new Set([...report.gate.reasons, 'source-invalidated'])] } });
      for (const ruleName of readdirSync(this.root).filter(p => /^rule-[a-f0-9-]+\.json$/.test(p))) {
        const rule = this._read(ruleName.slice(0, -5));
        if (rule.sourceReport === report.runId || rule.history.some(item => item.sourceReport === report.runId)) {
          if (erase) rmSync(join(this.root, ruleName), { force: true });
          else this._write(join(this.root, ruleName), { ...rule, status: 'source-invalidated', reviewEligible: false, activationAllowed: false });
        }
      }
    }
    return { removed };
  }
  proposeRule(args, access) {
    if (!access.admin) throw new Error('Rule proposals require trusted management access');
    const report = this._authorizedReport(args.runId, access);
    if (typeof args.body !== 'string' || !args.body.trim() || args.body.length > 16000) throw new Error('Bounded processing rule required');
    const previous = args.id ? this._read(args.id) : null;
    if (args.id && (!previous?.ruleId || !this._visible(previous, access))) throw new Error('Rule unavailable');
    if (previous && args.expectedVersion !== previous.version) throw new Error('Rule version conflict');
    const ruleId = previous?.ruleId ?? `rule-${randomUUID()}`;
    const proposal = { ruleId, version: (previous?.version ?? 0) + 1, body: args.body, bodyHash: evaluationDigest(args.body), identity: report.identity,
      sourceReport: report.runId, sourceManifest: report.frozenManifest, status: 'candidate',
      reviewEligible: report.gate.reviewEligible, activationAllowed: false, execution: 'descriptive-processing-rule-only',
      previousVersion: previous?.version ?? null, createdAt: new Date().toISOString(),
      history: [...(previous?.history ?? []), ...(previous ? [{ version: previous.version, bodyHash: previous.bodyHash, status: previous.status, sourceReport: previous.sourceReport }] : [])] };
    this._write(join(this.root, `${ruleId}.json`), proposal); return proposal;
  }
  reviewRule(args, access) {
    if (!access.admin) throw new Error('Rule review requires trusted management access');
    const rule = this._read(args.id); if (!rule?.ruleId || !this._visible(rule, access) || args.expectedVersion !== rule.version) throw new Error('Rule version conflict');
    const report = this._authorizedReport(rule.sourceReport, access);
    if (!['accepted-for-manual-use', 'rejected'].includes(args.decision)) throw new Error('Invalid rule review decision');
    if (args.decision === 'accepted-for-manual-use' && (!rule.reviewEligible || !report.gate.reviewEligible)) throw new Error('Experiment gates block acceptance');
    if (typeof args.note !== 'string' || !args.note.trim()) throw new Error('Rule review needs a rationale');
    const reviewed = { ...rule, version: rule.version + 1, status: args.decision, reviewedBy: access.owner, reviewedAt: new Date().toISOString(),
      reviewNote: args.note, activationAllowed: false, history: [...rule.history, { version: rule.version, bodyHash: rule.bodyHash, status: rule.status, sourceReport: rule.sourceReport }] };
    if (args.decision === 'accepted-for-manual-use') reviewed.ledger = this._materializeCandidate(reviewed, report, access);
    this._write(join(this.root, `${rule.ruleId}.json`), reviewed); return reviewed;
  }
  _materializeCandidate(rule, report, access) {
    const identity = report.identity;
    const level = ['task', 'session', 'workspace', 'project'].find(axis => identity[axis]) ?? 'global';
    const axes = level === 'global' ? [] : level === 'project' ? ['project'] : level === 'workspace' ? ['project', 'workspace']
      : level === 'session' ? ['project', 'workspace', 'session'] : ['project', 'workspace', 'task'];
    const scope = { level, ...Object.fromEntries(axes.map(axis => [axis, identity[axis]])) };
    const reports = [report, ...[...new Set(rule.history.map(item => item.sourceReport).filter(id => id && id !== report.runId))]
      .map(id => this._authorizedReport(id, access))];
    const dependencies = [...new Map(reports.flatMap(item => Object.values(item.sources).flat()).map(({ id, version }) => [id, { id, version }])).values()];
    const evidenceId = `experiment-evidence-${report.runId}`;
    let evidence = this.store.read(evidenceId, access)?.record;
    if (!evidence) evidence = this.store.put({ id: evidenceId, kind: 'E', title: 'Observed isolated DSH experiment',
      body: JSON.stringify({ runId: report.runId, suiteDigest: report.suiteDigest, frozenManifest: report.frozenManifest, split: report.split,
        summary: report.summary, gate: report.gate, synthetic: true, countsAsRealExperience: false,
        limits: report.limitation, evaluator: report.suiteId === MEMORY_SUITE_V3.id ? 'exact-json-v3' : report.suiteId === EVIDENCE_SUITE_V2.id ? 'exact-json-v2' : 'exact-json-v1', noGeneralCausalClaim: true }),
      scope, dependencies, metadata: { sourceKind: 'isolated-dsh-experiment-v1', synthetic: true, countsAsRealExperience: false,
        runId: report.runId, suiteDigest: report.suiteDigest, semanticVerified: false } }, access);
    const id = `experiment-method-${evaluationDigest({ ruleId: rule.ruleId, version: rule.version }).slice(0, 40)}`;
    let candidate = this.store.read(id, access)?.record;
    if (!candidate) candidate = this.store.put({ id, kind: 'METHOD', title: 'Reviewed experimental processing candidate', body: rule.body,
      scope, status: 'candidate', sources: [{ id: evidence.id, version: evidence.version }], dependencies,
      metadata: { view: 'rule', semanticVerified: false, syntheticExperiment: true, countsAsRealExperience: false,
        experimentalProposal: { id: rule.ruleId, version: rule.version, runId: report.runId, manifest: report.frozenManifest },
        contract: { steps: [rule.body], prerequisites: ['Independent scope, environment and semantic review'],
          expected: 'Apply the reviewed candidate only within independently checked conditions',
          failureBoundaries: ['Source changes', 'Counterexample', 'Environment differs', 'Unsupported generalization'] } } }, access);
    return { evidence: { id: evidence.id, version: evidence.version }, candidate: { id: candidate.id, version: candidate.version, kind: candidate.kind, status: candidate.status },
      activationAllowed: false, countsAsRealExperience: false };
  }
}
