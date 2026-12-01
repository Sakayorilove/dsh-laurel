/**
 * Lossless repair of one model stream chunk before the host persists it.
 *
 * A chunk the host refuses ends the whole turn, and the refused chunk is never
 * recorded, so the producer stays invisible. Every repair here either drops a
 * property JSON would drop anyway, or fills a required string with an empty
 * fragment. Values that cannot round-trip are reported, never guessed.
 *
 * This module has no dependency on the host package: the caller keeps using the
 * host's own validator, and `strictJsonProblem` is the local equivalent used to
 * prove a repair before it is returned.
 */

const keys = new Set(['type', 'index', 'id', 'name', 'text', 'argumentsDelta', 'arguments', 'block', 'blockType',
  'reason', 'kind', 'failure', 'code', 'message', 'details', 'status', 'requestId', 'providerRetryAfterMs',
  'usage', 'inputTokens', 'outputTokens', 'totalTokens', 'reasoningTokens', 'cacheReadTokens', 'cacheWriteTokens', 'replayState']);
const types = new Set(['block-start', 'block-end', 'text-delta', 'reasoning-delta', 'tool-call-delta', 'usage', 'finish']);

/** Only fixed field names and shape categories leave this function. */
export function shape(value, path = '$', ancestors = new Set(), remaining = { nodes: 256 }) {
  if (--remaining.nodes < 0 || path.length > 160) return { path: '$', reason: 'shape-limit' };
  if (value === undefined) return { path, reason: 'undefined' };
  if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0))) return { path, reason: 'non-json-number' };
  if (['function', 'symbol', 'bigint'].includes(typeof value)) return { path, reason: 'non-json-type' };
  if (!value || typeof value !== 'object') return null;
  if (ancestors.has(value)) return { path, reason: 'cycle' };
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype && Object.getPrototypeOf(prototype) !== null) return { path, reason: 'object-shape' };
  ancestors.add(value);
  try {
    for (const key of Reflect.ownKeys(value)) {
      if (Array.isArray(value) && key === 'length') continue;
      const child = `${path}.${typeof key === 'string' && keys.has(key) ? key : '*'}`;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (typeof key === 'symbol' || !descriptor?.enumerable) return { path: child, reason: 'hidden-property' };
      if (!Object.hasOwn(descriptor, 'value')) return { path: child, reason: 'accessor' };
      const found = shape(descriptor.value, child, ancestors, remaining);
      if (found) return found;
    }
    return null;
  } finally { ancestors.delete(value); }
}

function plainPrototype(prototype) {
  // Cross-realm plain objects have their own Object.prototype, which still has a
  // null prototype. This mirrors the host's intrinsic-prototype allowance.
  return prototype === null || (typeof prototype === 'object' && Object.getPrototypeOf(prototype) === null);
}

/**
 * Strict local equivalent of the host's lossless-JSON contract.
 * @returns null when the value round-trips, or a fixed path and reason.
 */
export function strictJsonProblem(value, path = '$', ancestors = new Set(), budget = { nodes: 4096 }) {
  if (--budget.nodes < 0) return { path: '$', reason: 'shape-limit' };
  if (value === undefined) return { path, reason: 'undefined' };
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return null;
  if (typeof value === 'number') return Number.isFinite(value) && !Object.is(value, -0) ? null : { path, reason: 'non-json-number' };
  if (typeof value !== 'object') return { path, reason: 'non-json-type' };
  if (ancestors.has(value)) return { path, reason: 'cycle' };
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      if (Reflect.ownKeys(value).length !== value.length + 1) return { path, reason: 'sparse-array' };
      for (let index = 0; index < value.length; index += 1) {
        const found = strictJsonProblem(value[index], `${path}[${index}]`, ancestors, budget);
        if (found) return found;
      }
      return null;
    }
    if (!plainPrototype(Object.getPrototypeOf(value))) return { path, reason: 'object-shape' };
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key === 'symbol') return { path, reason: 'symbol-key' };
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor === undefined || !descriptor.enumerable) return { path: `${path}.${key}`, reason: 'hidden-property' };
      if (!Object.hasOwn(descriptor, 'value')) return { path: `${path}.${key}`, reason: 'accessor' };
      const child = `${path}.${keys.has(key) ? key : '*'}`;
      const found = strictJsonProblem(descriptor.value, child, ancestors, budget);
      if (found) return found;
    }
    return null;
  } finally { ancestors.delete(value); }
}

/** Cheap pre-check: a chunk with no detectable defect keeps its identity. */
function needsRepair(chunk, path = '$', ancestors = new Set(), budget = { nodes: 2048 }) {
  if (--budget.nodes < 0) return true;
  if (chunk === undefined) return true;
  if (chunk === null || typeof chunk === 'boolean' || typeof chunk === 'string') return false;
  if (typeof chunk === 'number') return !Number.isFinite(chunk) || Object.is(chunk, -0);
  if (typeof chunk !== 'object') return true;
  if (ancestors.has(chunk)) return true;
  ancestors.add(chunk);
  try {
    if (Array.isArray(chunk)) {
      if (Object.getPrototypeOf(chunk) !== Array.prototype) return true;
      if (Reflect.ownKeys(chunk).length !== chunk.length + 1) return true;
      for (let index = 0; index < chunk.length; index += 1) if (needsRepair(chunk[index], `${path}[${index}]`, ancestors, budget)) return true;
      return false;
    }
    if (!plainPrototype(Object.getPrototypeOf(chunk))) return true;
    for (const key of Reflect.ownKeys(chunk)) {
      if (typeof key === 'symbol') return true;
      const descriptor = Object.getOwnPropertyDescriptor(chunk, key);
      if (descriptor === undefined || !descriptor.enumerable) return true;
      if (!Object.hasOwn(descriptor, 'value')) return true;
      if (needsRepair(descriptor.value, `${path}.${key}`, ancestors, budget)) return true;
    }
    return false;
  } finally { ancestors.delete(chunk); }
}

/**
 * Project a value into lossless JSON without inventing content.
 * Absent properties are dropped (JSON does that anyway), -0 becomes 0, and an
 * exotic object is reduced to its enumerable own data properties.
 */
function project(value, path, depth, ancestors, actions, budget) {
  if (value === undefined) return { missing: true };
  if (--budget.nodes < 0 || depth > 32) return { invalid: { path, reason: 'shape-limit' } };
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return { value };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { invalid: { path, reason: 'non-json-number' } };
    if (Object.is(value, -0)) { actions.push({ path, reason: 'negative-zero', action: 'normalized' }); return { value: 0 }; }
    return { value };
  }
  if (typeof value !== 'object') return { invalid: { path, reason: 'non-json-type' } };
  if (ancestors.has(value)) return { invalid: { path, reason: 'cycle' } };
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype) actions.push({ path, reason: 'array-shape', action: 'projected' });
      if (Reflect.ownKeys(value).length !== value.length + 1) return { invalid: { path, reason: 'sparse-array' } };
      const out = [];
      for (let index = 0; index < value.length; index += 1) {
        const child = project(value[index], `${path}[${index}]`, depth + 1, ancestors, actions, budget);
        if (child.invalid) return child;
        if (child.missing) { actions.push({ path: `${path}[${index}]`, reason: 'undefined', action: 'nulled' }); out.push(null); }
        else out.push(child.value);
      }
      return { value: out };
    }
    const exotic = !plainPrototype(Object.getPrototypeOf(value));
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const out = {};
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key === 'symbol') return { invalid: { path, reason: 'symbol-key' } };
      // Diagnostics keep only declared field names; provider keys become '*'.
      const label = keys.has(key) ? key : '*';
      const descriptor = descriptors[key];
      if (descriptor === undefined || !descriptor.enumerable) return { invalid: { path: `${path}.${label}`, reason: 'hidden-property' } };
      if (!Object.hasOwn(descriptor, 'value')) return { invalid: { path: `${path}.${label}`, reason: 'accessor' } };
      const child = project(descriptor.value, `${path}.${label}`, depth + 1, ancestors, actions, budget);
      if (child.invalid) return child;
      if (child.missing) { actions.push({ path: `${path}.${label}`, reason: 'undefined', action: 'dropped' }); continue; }
      Object.defineProperty(out, key, { value: child.value, enumerable: true, configurable: true, writable: true });
    }
    if (exotic) actions.push({ path, reason: 'object-shape', action: 'projected' });
    return { value: out };
  } finally { ancestors.delete(value); }
}

function ensureString(object, key, path, actions) {
  if (typeof object[key] === 'string') return true;
  object[key] = '';
  actions.push({ path: `${path}.${key}`, reason: 'missing-string', action: 'defaulted' });
  return true;
}

function ensureIndex(chunk) {
  return Number.isSafeInteger(chunk.index) && chunk.index >= 0 && !Object.is(chunk.index, -0);
}

function ensureFailure(reason, path, actions) {
  if (reason.kind !== 'error' && reason.kind !== 'aborted') return true;
  const failure = reason.failure;
  if (!failure || typeof failure !== 'object' || Array.isArray(failure)) return false;
  if (typeof failure.message !== 'string') {
    failure.message = 'model provider reported a failure without a message';
    actions.push({ path: `${path}.message`, reason: 'missing-string', action: 'defaulted' });
  }
  if (typeof failure.code !== 'string') {
    failure.code = 'UNKNOWN';
    actions.push({ path: `${path}.code`, reason: 'missing-string', action: 'defaulted' });
  }
  return true;
}

/** Whether every required field is already present, without touching the chunk. */
function completeEnough(chunk) {
  switch (chunk.type) {
    case 'block-start':
      return typeof chunk.blockType === 'string';
    case 'text-delta':
    case 'reasoning-delta':
      return ensureIndex(chunk) && typeof chunk.text === 'string';
    case 'tool-call-delta':
      return ensureIndex(chunk) && typeof chunk.id === 'string' && typeof chunk.argumentsDelta === 'string'
        && (!Object.hasOwn(chunk, 'name') || typeof chunk.name === 'string');
    case 'block-end': {
      if (!ensureIndex(chunk)) return false;
      const block = chunk.block;
      if (!block || typeof block !== 'object' || Array.isArray(block) || typeof block.type !== 'string') return false;
      if (block.type === 'text' || block.type === 'reasoning') return typeof block.text === 'string';
      if (block.type === 'tool-call') return typeof block.arguments === 'string';
      return true;
    }
    case 'usage':
      return !!chunk.usage && typeof chunk.usage === 'object' && !Array.isArray(chunk.usage);
    case 'finish': {
      const reason = chunk.reason;
      if (!reason || typeof reason !== 'object' || Array.isArray(reason) || typeof reason.kind !== 'string') return false;
      if (reason.kind !== 'error' && reason.kind !== 'aborted') return true;
      const failure = reason.failure;
      return !!failure && typeof failure === 'object' && !Array.isArray(failure)
        && typeof failure.message === 'string' && typeof failure.code === 'string';
    }
    default:
      return false;
  }
}

/** Fill the fields the host contract requires after absent ones were dropped. */
function complete(chunk, actions) {
  const path = `$.${chunk.type}`;
  switch (chunk.type) {
    case 'block-start':
      return typeof chunk.blockType === 'string';
    case 'text-delta':
    case 'reasoning-delta':
      return ensureIndex(chunk) && ensureString(chunk, 'text', path, actions);
    case 'tool-call-delta':
      if (!ensureIndex(chunk)) return false;
      if (Object.hasOwn(chunk, 'name') && typeof chunk.name !== 'string') {
        delete chunk.name;
        actions.push({ path: `${path}.name`, reason: 'wrong-type', action: 'dropped' });
      }
      return ensureString(chunk, 'id', path, actions) && ensureString(chunk, 'argumentsDelta', path, actions);
    case 'block-end': {
      if (!ensureIndex(chunk)) return false;
      const block = chunk.block;
      if (!block || typeof block !== 'object' || Array.isArray(block)) return false;
      if (typeof block.type !== 'string') return false;
      if (block.type === 'text' || block.type === 'reasoning') return ensureString(block, 'text', `${path}.block`, actions);
      if (block.type === 'tool-call') return ensureString(block, 'arguments', `${path}.block`, actions);
      return true;
    }
    case 'usage':
      return !!chunk.usage && typeof chunk.usage === 'object' && !Array.isArray(chunk.usage);
    case 'finish': {
      const reason = chunk.reason;
      if (!reason || typeof reason !== 'object' || Array.isArray(reason)) return false;
      if (typeof reason.kind !== 'string') return false;
      return ensureFailure(reason, `${path}.reason.failure`, actions);
    }
    default:
      return false;
  }
}

/**
 * Repair one model chunk so the host can persist it losslessly.
 * @returns `{ ok: true, chunk, repairs }`; `repairs` is empty when the original
 *   identity was kept. `{ ok: false, defects }` when nothing safe can be done.
 */
export function sanitizeStreamChunk(chunk) {
  if (!chunk || typeof chunk !== 'object' || Array.isArray(chunk)) return { ok: false, defects: [{ type: 'other', path: '$', reason: 'not-object' }] };
  let type = 'other';
  try { if (types.has(chunk.type)) type = chunk.type; } catch { return { ok: false, defects: [{ type: 'other', path: '$', reason: 'unreadable' }] }; }
  if (type === 'other') return { ok: false, defects: [{ type, path: '$.type', reason: 'unknown-type' }] };
  if (!needsRepair(chunk) && completeEnough(chunk) && strictJsonProblem(chunk) === null) return { ok: true, chunk, repairs: [] };
  const actions = [];
  const drafted = project(chunk, '$', 0, new Set(), actions, { nodes: 2048 });
  if (drafted.invalid) return { ok: false, defects: [{ type, ...drafted.invalid }] };
  const repaired = drafted.value;
  if (typeof repaired.type !== 'string' || !complete(repaired, actions)) {
    const problem = shape(chunk) ?? { path: '$', reason: 'host-validation' };
    return { ok: false, defects: [{ type, ...problem }] };
  }
  const problem = strictJsonProblem(repaired);
  if (problem !== null) return { ok: false, defects: [{ type, path: problem.path, reason: `unrepairable:${problem.reason}` }] };
  return { ok: true, chunk: repaired, repairs: actions.map(action => ({ ...action, type })) };
}

export { types };
