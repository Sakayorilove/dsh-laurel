import { checkConditions, StoneError } from './policy.mjs';

export const identityAxes = Object.freeze(['project', 'workspace', 'session', 'task']);
export const claimTypes = Object.freeze(['preference', 'rule', 'fact', 'report', 'inference', 'setting', 'interpretation']);
const text = value => typeof value === 'string' && value.trim().length > 0;
export const isIntentMemory = r => r.kind === 'FLOW' || r.kind === 'CLAIM' && ['preference', 'rule', 'setting'].includes(r.metadata?.claimType);
const fail = (code, message) => { throw new StoneError(code, message); };

/** Runtime IDs are never inferred from a human subject name. */
export function validateIdentityConditions(conditions, access) {
  checkConditions(conditions, access);
  for (const condition of conditions) {
    const axis = condition.field.split('.')[0];
    if (!identityAxes.includes(axis)) continue;
    const actual = access[axis];
    const exact = text(actual) && condition.field === axis &&
      (condition.op === 'eq' ? condition.value === actual
        : condition.op === 'in' ? condition.value.length > 0 && condition.value.every(value => value === actual)
          : condition.op === 'exists' && (condition.value === undefined || condition.value === true));
    if (!exact) fail('IDENTITY_CONDITION', 'Identity condition must use an available exact trusted axis; unknown or mismatched identity condition');
  }
}

/** Structural eligibility only: passing does not establish semantic support. No rewriting. */
export function assertMemoryCandidate(record, access, originals) {
  if (!['CLAIM', 'METHOD', 'FLOW'].includes(record?.kind)) fail('CANDIDATE_KIND', 'Unsupported memory candidate kind');
  if (!text(record.subject) || record.subject.length > 500) fail('CANDIDATE_SUBJECT', 'An explicit bounded subject is required');
  const m = record.metadata ?? {};
  if (record.kind === 'CLAIM' && !claimTypes.includes(m.claimType)) fail('CLAIM_TYPE', 'Unknown extracted claim type');
  if (record.kind === 'CLAIM' && m.claimType === 'preference') {
    if (record.subject !== 'user') fail('PREFERENCE_SUBJECT', 'A preference subject must be user; explicit project conventions use rule or setting');
    if (!text(m.preferenceKey) || m.preferenceKey.length > 200 || m.preferenceKey !== m.preferenceKey.trim()) fail('PREFERENCE_DIMENSION', 'A preference requires a bounded stable preferenceKey');
  }
  validateIdentityConditions(m.conditions ?? [], access);
  if (record.kind !== 'CLAIM' && Array.isArray(m.contract?.prerequisites)) validateIdentityConditions(m.contract.prerequisites.filter(p => p && typeof p === 'object'), access);
  if (record.kind === 'CLAIM' && isIntentMemory(record) && record.subject !== 'user' && originals && !originals.some(r => r.body.includes(record.subject)))
    fail('INTENT_SUBJECT_UNANCHORED', 'A named intent subject must be copied from an original; semantic applicability still requires review');
  return record;
}
