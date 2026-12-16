const rank = { global: 0, project: 1, workspace: 2, session: 3, task: 4 };
const sessionOf = record => record.scope.session ?? record.metadata.session;
const order = (a, b) => sessionOf(a) && sessionOf(a) === sessionOf(b)
  ? (b.times.sequence ?? b.metadata.sequence ?? 0) - (a.times.sequence ?? a.metadata.sequence ?? 0) : 0;

/** Resolve only explicitly keyed preferences, by effective time, never import time or retrieval count. */
export function selectCurrent(items, access) {
  const groups = new Map();
  const passthrough = [];
  const superseded = [];
  for (const item of items) {
    const record = item.record;
    if (record.kind === 'CLAIM' && record.metadata?.claimType === 'preference' && !record.metadata.preferenceKey) {
      superseded.push({ id: record.id, reason: 'preference-key-unreviewed; keep history, do not choose a current default' });
      continue;
    }
    if (record.kind !== 'CLAIM' || !['preference', 'rule'].includes(record.metadata?.claimType) || !record.metadata.preferenceKey) {
      passthrough.push(item); continue;
    }
    const applicability = record.metadata.applicability ?? {};
    if (Object.entries(applicability).some(([axis, value]) => access[axis] !== value)) continue;
    if (checkConditions(record.metadata.conditions ?? [], access).length) continue;
    const key = JSON.stringify([record.subject, record.metadata.preferenceKey]);
    const group = groups.get(key) ?? [];
    group.push(item); groups.set(key, group);
  }
  const selected = [...passthrough];
  const conflicts = [];
  for (const [key, group] of groups) {
    // Only current verified preferences may choose a default; historical evidence stays searchable.
    const corrected = new Set(group.filter(item => item.record.status === 'active' && item.status === 'verified')
      .map(item => item.record.metadata.correctionOf?.id).filter(Boolean));
    const current = group.filter(item => item.record.status === 'active' && item.status === 'verified' && !corrected.has(item.record.id));
    if (!current.length) { superseded.push(...group.map(item => ({ id: item.record.id, reason: 'no-current-verified-preference' }))); continue; }
    current.sort((a, b) => (rank[b.record.scope.level] - rank[a.record.scope.level]) ||
      Date.parse(b.record.times.validFrom) - Date.parse(a.record.times.validFrom) || order(a.record, b.record));
    const first = current[0];
    const ties = current.filter(item => rank[item.record.scope.level] === rank[first.record.scope.level]
      && Date.parse(item.record.times.validFrom) === Date.parse(first.record.times.validFrom) && order(item.record, first.record) === 0);
    if (new Set(ties.map(item => item.record.hash)).size > 1) {
      conflicts.push({ key, ids: ties.map(item => item.record.id), reason: 'Conflicting preferences at the same effective time and scope; ask or reread' });
      superseded.push(...group.map(item => ({ id: item.record.id, reason: 'unresolved-preference-conflict' })));
      continue;
    }
    selected.push({ ...first, preferenceSelection: { key: first.record.metadata.preferenceKey, subject: first.record.subject,
      effectiveFrom: first.record.times.validFrom, status: 'current-in-this-scope',
      instruction: 'Archived earlier sayings remain historical evidence and do not override this selected current preference.' } });
    superseded.push(...group.filter(item => item.record.id !== first.record.id).map(item => ({ id: item.record.id,
      reason: 'An applicable, more specific or later effective preference is current; history retained', selectedId: first.record.id })));
  }
  return { selected, superseded, conflicts };
}
import { checkConditions, compareEnvironment, StoneError, tokens } from './policy.mjs';
import { outcomeSourceProvenance, hasOutcomeReview } from './provenance.mjs';


/** Applicability first. Utility is reconstructed from readable version-bound observations. */
export function selectMethods(items, access, context = {}) {
  if (!Array.isArray(items) || items.length > 1000 || typeof context !== 'object' || context === null
    || context.query !== undefined && typeof context.query !== 'string'
    || context.tools !== undefined && (!Array.isArray(context.tools) || context.tools.some(tool => typeof tool !== 'string'))
    || context.maxCost !== undefined && (!Number.isFinite(context.maxCost) || context.maxCost < 0)
    || context.outcomeIds !== undefined && (!Array.isArray(context.outcomeIds) || context.outcomeIds.length > 1000)
    || context.satisfiedPrerequisites !== undefined && (!Array.isArray(context.satisfiedPrerequisites) || context.satisfiedPrerequisites.some(value => typeof value !== 'string'))
    || context.reader !== undefined && typeof context.reader !== 'function') throw new StoneError('INVALID_INPUT', 'Invalid method selection context.');
  const eligible = []; const rejected = [];
  const actual = { ...access, environment: context.environment ?? access.environment ?? {}, tools: context.tools ?? [] };
  const queryTokens = tokens(context.query ?? '');
  const observations = [];
  if (context.reader) for (const id of new Set(context.outcomeIds ?? [])) {
    if (typeof id !== 'string') throw new StoneError('INVALID_INPUT', 'Outcome ids must be strings.');
    const observation = context.reader(id);
    if (observation?.status === 'verified' && observation.record.status === 'active' && observation.record.kind === 'E'
      && observation.record.mode === 'real' && observation.record.metadata?.sourceKind === 'engine-outcome-v1'
      && observation.record.metadata.view === 'outcome' && hasOutcomeReview(observation.record)
      && outcomeSourceProvenance({ read: (sourceId, _access, options) => context.reader(sourceId, options) }, observation, access) === 'real-observation') observations.push(observation.record);
  }
  for (const item of items) {
    const record = item?.record; if (!record || !['METHOD', 'FLOW'].includes(record.kind)) continue;
    const reasons = [];
    if (context.outcomeComplete === false) reasons.push('outcome-coverage-incomplete');
    if (item.status !== 'verified' || record.status !== 'active') reasons.push('not-current-verified');
    reasons.push(...compareEnvironment(record.environment, actual.environment), ...checkConditions(record.metadata.conditions ?? [], actual));
    const applicability = record.metadata.applicability ?? {};
    if (Object.entries(applicability).some(([key, value]) => JSON.stringify(actual[key]) !== JSON.stringify(value))) reasons.push('applicability-mismatch');
    const contract = record.metadata.contract ?? {};
    if ([...(contract.tools ?? []), ...(contract.requires ?? [])].some(tool => !actual.tools.includes(tool))) reasons.push('required-tool-unavailable');
    for (const prerequisite of contract.prerequisites ?? []) {
      if (typeof prerequisite === 'string') { if (!(context.satisfiedPrerequisites ?? []).includes(prerequisite)) reasons.push('prerequisite-unverified'); }
      else if (checkConditions([prerequisite], actual).length) reasons.push('prerequisite-mismatch');
    }
    const price = record.metadata.selection?.cost;
    const risk = record.metadata.selection?.risk;
    if (context.maxCost !== undefined && (!Number.isFinite(price) || price < 0 || price > context.maxCost)) reasons.push('cost-unverified-or-over-budget');
    const vocabulary = new Set(tokens(`${record.title} ${record.body}`));
    if (queryTokens.length && !queryTokens.some(token => vocabulary.has(token))) reasons.push('no-explicit-query-match');
    const seen = new Set(); const counts = { success: 0, failure: 0, unknown: 0, exposed: 0, used: 0 };
    const evidenceIds = [];
    for (const observation of observations) {
      const meta = observation.metadata;
      if (meta.method?.id !== record.id || meta.method?.version !== record.version || !Object.hasOwn(counts, meta.result)
        || compareEnvironment(meta.environmentConditions ?? {}, actual.environment).length || typeof meta.observationKey !== 'string' || seen.has(meta.observationKey)) continue;
      seen.add(meta.observationKey); counts[meta.result]++; evidenceIds.push(observation.id);
    }
    if (reasons.length) { rejected.push({ id: record.id, reasons: [...new Set(reasons)] }); continue; }
    const denominator = counts.success + counts.failure;
    eligible.push({ ...item, assessment: { applicability: 'matched-explicit-conditions', counts, evidenceIds,
      observedSuccessRate: denominator ? counts.success / denominator : null, denominator, risk: Number.isFinite(risk) ? risk : null,
      cost: Number.isFinite(price) && price >= 0 ? price : null, causal: false, credibility: 'Unchanged by use frequency', meaning: 'Not reduced to engineering utility' } });
  }
  // No observed success is a valid reason to plan directly instead of applying an old method.
  const measured = eligible.filter(item => item.assessment.counts.success > 0 && item.assessment.counts.failure === 0);
  measured.sort((a, b) => b.assessment.observedSuccessRate - a.assessment.observedSuccessRate
    || (a.assessment.risk ?? Infinity) - (b.assessment.risk ?? Infinity)
    || (a.assessment.cost ?? Infinity) - (b.assessment.cost ?? Infinity) || a.record.id.localeCompare(b.record.id));
  return { selected: measured.slice(0, 1), eligible, rejected,
    decision: measured.length ? 'Select an applicable method with readable current observations; causality remains unproven' : 'No demonstrated applicable benefit; direct planning is allowed' };
}
