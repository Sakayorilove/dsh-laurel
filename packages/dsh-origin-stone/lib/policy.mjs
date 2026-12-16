/** Shared, non-bypassable read/write boundary for every Stone view. */
export const KINDS = Object.freeze(['E', 'STATE', 'CLAIM', 'METHOD', 'FLOW']);
export const MODES = Object.freeze(['real', 'synthetic', 'replay']);
export const AUTHORIZED_GRANTS = Symbol('stone.persisted.read-grants');

export class StoneError extends Error {
  constructor(code, message) { super(message); this.name = 'StoneError'; this.code = code; }
}

export function checkIdentity(access, owner, domain) {
  if (!access || access.owner !== owner || access.domain !== domain) {
    throw new StoneError('ACCESS_DENIED', 'Owner or runtime domain does not match this vault.');
  }
  if (!MODES.includes(access.mode ?? 'real')) throw new StoneError('INVALID_INPUT', 'Unknown access mode.');
}

export function permits(record, access, owner, domain) {
  checkIdentity(access, owner, domain);
  if (!record || record.owner !== owner || record.domain !== domain || record.mode !== (access.mode ?? 'real')) return false;
  const scope = record.scope;
  if (!scope || !['global', 'project', 'workspace', 'session', 'task'].includes(scope.level)) return false;
  // Grants deliberately do not bypass identity, domain, mode or narrower scope axes.
  const axes = scope.level === 'global' ? [] : scope.level === 'project' ? ['project']
    : scope.level === 'workspace' ? ['project', 'workspace'] : scope.level === 'session'
      ? ['project', 'workspace', 'session'] : ['project', 'workspace', 'task'];
  if (axes.some(axis => typeof scope[axis] !== 'string' || !scope[axis])) return false;
  if (axes.every(axis => scope[axis] === access[axis])) return true;
  return (access[AUTHORIZED_GRANTS] ?? []).some(grant => axes.every(axis =>
    scope[axis] === (grant.source[axis] ?? access[axis]))
    && grant.source.project === scope.project
    && (scope.level === 'project' || grant.source.workspace === scope.workspace));
}

export function validateScope(scope, access) {
  if (!scope || typeof scope !== 'object') throw new StoneError('INVALID_INPUT', 'A scope is required.');
  const record = { owner: access.owner, domain: access.domain, mode: access.mode ?? 'real', scope };
  if (!permits(record, { ...access, [AUTHORIZED_GRANTS]: [] }, access.owner, access.domain)) throw new StoneError('ACCESS_DENIED', 'Cannot write outside the supplied scope.');
  return structuredClone(scope);
}

export function compareEnvironment(expected = {}, actual = {}) {
  const reasons = [];
  for (const [key, value] of Object.entries(expected)) {
    if (JSON.stringify(value) !== JSON.stringify(actual[key])) reasons.push(`environment:${key}`);
  }
  return reasons;
}

/** Bounded declarative checks; no eval, arbitrary scripts or inferred semantic equality. */
export function checkConditions(conditions = [], context = {}) {
  if (!Array.isArray(conditions) || conditions.length > 64) throw new StoneError('INVALID_INPUT', 'Conditions must be a bounded array.');
  const reasons = [];
  for (const condition of conditions) {
    if (!condition || typeof condition !== 'object' || Object.keys(condition).some(key => !['field', 'op', 'value'].includes(key))
      || typeof condition.field !== 'string' || !/^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*){0,4}$/.test(condition.field)
      || condition.field.split('.').some(key => ['__proto__', 'prototype', 'constructor'].includes(key))
      || !['eq', 'neq', 'in', 'contains', 'exists'].includes(condition.op)
      || condition.op !== 'exists' && !Object.hasOwn(condition, 'value')
      || condition.op === 'in' && (!Array.isArray(condition.value) || condition.value.length > 100)) throw new StoneError('INVALID_INPUT', 'Invalid declarative condition.');
    const value = condition.field.split('.').reduce((parent, key) => parent && Object.hasOwn(parent, key) ? parent[key] : undefined, context);
    const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const pass = condition.op === 'exists' ? (value !== undefined) === (condition.value !== false)
      : value !== undefined && (condition.op === 'eq' ? equal(value, condition.value)
        : condition.op === 'neq' ? !equal(value, condition.value)
          : condition.op === 'in' ? condition.value.some(candidate => equal(value, candidate))
            : typeof value === 'string' && typeof condition.value === 'string' ? value.includes(condition.value)
              : Array.isArray(value) && value.some(candidate => equal(candidate, condition.value)));
    if (!pass) reasons.push(`condition:${condition.field}:${condition.op}`);
  }
  return reasons;
}

/** Lexical candidates only; these tokens never establish source truth. */
export function tokens(value) {
  const text = String(value).normalize('NFKC').toLowerCase();
  const out = (text.match(/[a-z0-9_./-]+/g) ?? []).filter(word => /[a-z0-9]/.test(word));
  for (const run of text.match(/[\p{Script=Han}]+/gu) ?? []) {
    if (run.length === 1) out.push(run);
    for (let i = 0; i + 1 < run.length; i++) out.push(run.slice(i, i + 2));
  }
  return [...new Set(out)];
}
