import { createHash } from 'node:crypto';
import { inspectUsage } from './usage-ledger.mjs';
import { assessCache } from './cache-admission.mjs';
import { billUsage, validatePrice } from './billing.mjs';
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
/** Describe all observed physical attempts. Never pools study/binary/route identities. */
export function summarizeLifecycle(attempts) {
  const ids = new Set(), groups = new Map();
  for (const attempt of attempts) {
    if (!attempt.attemptId || ids.has(attempt.attemptId)) throw new Error('Unique physical attemptId required');
    ids.add(attempt.attemptId);
    const identity = { studyId: attempt.studyId ?? null, arm: attempt.arm ?? null, candidateSha256: attempt.candidateSha256 ?? null,
      provider: attempt.route?.provider ?? null, model: attempt.route?.model ?? null, reasoningEffort: attempt.route?.reasoningEffort ?? null };
    const key = JSON.stringify(identity);
    if (!groups.has(key)) groups.set(key, { identity, values: [] });
    groups.get(key).values.push(attempt);
  }
  const summarize = values => {
    const rows = values.map(a => { const parsed = inspectUsage(a.rawUsage); return { id: a.attemptId, at: a.at ?? '', usage: parsed.usage, usageStatus: a.usageStatus ?? parsed.status,
      provider: a.route?.provider, model: a.route?.model, kind: a.purpose === 'main' ? 'main' : 'auxiliary', outcome: a.status === 'completed' ? 'succeeded' : a.status }; });
    const costs = values.map((a,i) => {
      const p = a.priceSnapshot;
      const validPrice = a.status !== 'pending' && rows[i].usageStatus === 'complete' && p && !p.referenceOnly && p.provider === a.route?.provider && p.model === a.route?.model
        && p.source && Number.isFinite(Date.parse(a.at)) && Number.isFinite(Date.parse(p.validFrom))
        && Date.parse(p.validFrom) <= Date.parse(a.at) && Number.isFinite(Date.parse(p.validTo)) && Date.parse(a.at) < Date.parse(p.validTo);
      try { return validPrice ? billUsage(rows[i].usage, validatePrice(p)) : null; } catch { return null; }
    });
    const costComplete = values.length > 0 && costs.every(c => c?.complete && Number.isFinite(c.cny));
    const elapsed = values.filter(a=>Number.isFinite(a.elapsedMs) && a.elapsedMs >= 0).map(a=>a.elapsedMs).sort((a,b)=>a-b);
    const quantile = p => elapsed.length ? elapsed[Math.ceil(p * elapsed.length)-1] : null;
    return { calls: values.length, outcomes: Object.fromEntries(['completed','failed','cancelled','pending'].map(s=>[s,values.filter(a=>a.status===s).length])),
      cache: assessCache(rows), cost: { complete: costComplete, cny: costComplete ? costs.reduce((s,c)=>s+c.cny,0) : null,
        knownCalls: costs.filter(c=>c?.complete).length, unknownCalls: costs.filter(c=>!c?.complete).length },
      latency: { p50: quantile(.5), p95: quantile(.95), knownCalls: elapsed.length, unknownCalls: values.length-elapsed.length,
        interpretation: 'descriptive observed attempts only; not a population estimate' } };
  };
  return { groups: [...groups.values()].map(({identity,values})=>({identity, identityComplete: ['studyId','arm','candidateSha256','provider','model'].every(k=>Boolean(identity[k])),
    ...summarize(values), phases: Object.fromEntries([...new Set(values.map(a=>a.phase ?? 'unknown'))].map(phase=>[phase,summarize(values.filter(a=>(a.phase ?? 'unknown')===phase))])) })),
    physicalAttempts: attempts.length, quality: { status: 'unknown', reason: 'Requires frozen independent task artifact grading, not provider usage.' },
    promotionCertified: false, limitation: 'All observed failures, retries, cancellations and warmups remain included. External or provider-internal unobserved calls are unknown.' };
}

export function splitIntegrity(suite) {
  const groups = new Map();
  for (const task of suite.tasks) {
    // IDs and split labels cannot turn the same question and answer into independent data.
    const fingerprint = createHash('sha256').update(JSON.stringify(canonical([task.prompt,task.inputs,task.expected]))).digest('hex');
    const splits = groups.get(fingerprint) ?? new Set(); splits.add(task.split); groups.set(fingerprint,splits);
  }
  const repeated = [...groups.values()].filter(splits => splits.size > 1).length;
  return { label: suite.id === 'origin-stone-memory-v3' ? 'engineering-regression-only' : 'synthetic-mechanism-comparison',
    exactCrossSplitGroups: repeated, independentlySeparated: repeated === 0,
    realProviderQualityMeasured: false, humanReviewMs: null,
    limitation: 'Exact-content audit only; zero overlap does not establish semantic independence or real-task benefit.' };
}
