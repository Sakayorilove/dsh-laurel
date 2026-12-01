/**
 * Style & template data model + validation.
 *
 * Supports two forms under one normalized record:
 *  - `kind: 'rewrite'` (default in 0.3+): model-tailored rewrite style carrying
 *    `targetModel`, `taskKind`, `guide`, `render` (skeleton), and optional `antiPatterns`.
 *  - `kind: 'slot'` (legacy 0.1/0.2 compatibility): structured slot template
 *    with `slots` and `{{placeholder}}` markers in `render`.
 */

/** @typedef {{ key: string, label: string, required: boolean, ask?: string, cues?: string[] }} Slot */
/** @typedef {{ anyOf: string[][], minScore?: number }} TemplateMatch */
/** @typedef {{ strength: 'off'|'slot'|'rewrite', askAtMost: number, neverInvent: boolean }} TemplatePolicy */
/** @typedef {'deepseek-v4.1-flash-1017'|'gpt-6.2-sol'|'any'} TargetModel */
/** @typedef {'engineering'|'creative'|'bounded'|'frontend'|'delivery'|'general'|'plugin'|'discuss'|'ui'} TaskKind */
/** @typedef {{
 *   id: string,
 *   name: string,
 *   version: number,
 *   kind: 'rewrite'|'slot',
 *   targetModel: TargetModel,
 *   taskKind: TaskKind,
 *   guide?: string,
 *   antiPatterns?: string[],
 *   builtin?: boolean,
 *   scope?: { bindings?: string[], auto?: boolean },
 *   match: TemplateMatch,
 *   slots: Slot[],
 *   render: string,
 *   policy: TemplatePolicy
 * }} Template */

const KEY_RE = /^[a-z][a-z0-9_]*$/
const TARGET_MODELS = ['deepseek-v4.1-flash-1017', 'gpt-6.2-sol', 'any']
const TASK_KINDS = [
  'plugin', 'engineering', 'discuss', 'ui', 'delivery',
  // Legacy kinds, still accepted so an older custom style keeps loading.
  'creative', 'bounded', 'frontend', 'general',
]

/** @param {unknown} value @returns {value is string} */
const isNonEmpty = (value) => typeof value === 'string' && value.trim().length > 0

/**
 * @param {string} render
 * @returns {string[]} placeholder names in first-appearance order, deduplicated
 */
export function placeholdersOf(render) {
  const out = []
  if (typeof render !== 'string') return out
  const re = /\{\{([^}]*)\}\}/g
  let m
  while ((m = re.exec(render)) !== null) {
    const key = m[1].trim()
    if (!out.includes(key)) out.push(key)
  }
  return out
}

/**
 * Validate one template/style and return a normalized copy.
 *
 * @param {unknown} input
 * @returns {{ template: Template } | { issues: string[] }}
 */
export function normalizeTemplate(input) {
  const issues = []
  if (input == null || typeof input !== 'object' || Array.isArray(input)) {
    return { issues: ['template must be an object'] }
  }
  const src = /** @type {Record<string, any>} */ (input)

  if (!isNonEmpty(src.id)) issues.push('id must be a non-empty string')
  else if (!KEY_RE.test(src.id)) issues.push(`id "${src.id}" must match ${KEY_RE}`)
  if (!isNonEmpty(src.name)) issues.push('name must be a non-empty string')
  if (!isNonEmpty(src.render)) issues.push('render must be a non-empty string')

  const version = typeof src.version === 'number' && Number.isFinite(src.version)
    ? Math.max(0, Math.trunc(src.version))
    : 1

  const rawSlots = Array.isArray(src.slots) ? src.slots : []
  const kind = src.kind === 'rewrite' || (src.kind !== 'slot' && isNonEmpty(src.guide))
    ? 'rewrite'
    : 'slot'

  if (kind === 'slot' && rawSlots.length === 0) {
    issues.push('slots must be a non-empty array')
  }

  /** @type {Slot[]} */
  const slots = []
  const seen = new Set()
  for (const [i, raw] of rawSlots.entries()) {
    if (raw == null || typeof raw !== 'object') {
      issues.push(`slots[${i}] must be an object`)
      continue
    }
    const slot = /** @type {Record<string, any>} */ (raw)
    if (!isNonEmpty(slot.key)) {
      issues.push(`slots[${i}].key must be a non-empty string`)
      continue
    }
    const key = slot.key.trim()
    if (!KEY_RE.test(key)) {
      issues.push(`slots[${i}].key "${key}" must match ${KEY_RE}`)
      continue
    }
    if (seen.has(key)) {
      issues.push(`slots[${i}].key "${key}" is duplicated`)
      continue
    }
    seen.add(key)
    slots.push({
      key,
      label: isNonEmpty(slot.label) ? slot.label.trim() : key,
      required: slot.required !== false,
      ...(isNonEmpty(slot.ask) ? { ask: slot.ask.trim() } : {}),
      ...(Array.isArray(slot.cues)
        ? { cues: slot.cues.filter(/** @param {unknown} c */ (c) => isNonEmpty(c)).map(/** @param {string} c */ (c) => c.trim()) }
        : {}),
    })
  }

  // Every placeholder in render must name a declared slot; every declared slot
  // should be referenced by render when slots are used.
  if (isNonEmpty(src.render)) {
    const used = placeholdersOf(src.render)
    const declared = new Set(slots.map((s) => s.key))
    for (const name of used) {
      if (!declared.has(name)) issues.push(`render uses {{${name}}} but no slot declares that key`)
    }
    for (const slot of slots) {
      if (!used.includes(slot.key)) {
        issues.push(`slot "${slot.key}" is declared but render never uses {{${slot.key}}}`)
      }
    }
  }

  const rawPolicy = /** @type {Record<string, any>} */ (
    src.policy != null && typeof src.policy === 'object' ? src.policy : {}
  )
  const defaultStrength = kind === 'rewrite' ? 'rewrite' : 'slot'
  const strength = ['off', 'slot', 'rewrite'].includes(rawPolicy.strength) ? rawPolicy.strength : defaultStrength
  const askAtMost = typeof rawPolicy.askAtMost === 'number' && Number.isFinite(rawPolicy.askAtMost)
    ? Math.min(5, Math.max(0, Math.trunc(rawPolicy.askAtMost)))
    : 2

  const rawMatch = /** @type {Record<string, any>} */ (
    src.match != null && typeof src.match === 'object' ? src.match : {}
  )
  const anyOf = (Array.isArray(rawMatch.anyOf) ? rawMatch.anyOf : [])
    .map(/** @param {unknown} group */ (group) =>
      (Array.isArray(group) ? group : [group])
        .filter(/** @param {unknown} t */ (t) => isNonEmpty(t))
        .map(/** @param {string} t */ (t) => t.trim().toLowerCase()))
    .filter(/** @param {string[]} group */ (group) => group.length > 0)

  const targetModel = /** @type {TargetModel} */ (
    TARGET_MODELS.includes(src.targetModel) ? src.targetModel : 'any'
  )
  const taskKind = /** @type {TaskKind} */ (
    TASK_KINDS.includes(src.taskKind) ? src.taskKind : 'general'
  )
  const antiPatterns = Array.isArray(src.antiPatterns)
    ? src.antiPatterns.filter(/** @param {unknown} item */ (item) => isNonEmpty(item))
      .map(/** @param {string} item */ (item) => item.trim())
    : []
  if (issues.length > 0) return { issues }

  return {
    template: {
      id: src.id.trim(),
      name: src.name.trim(),
      version,
      kind,
      targetModel,
      taskKind,
      ...(isNonEmpty(src.guide) ? { guide: src.guide.trim() } : {}),
      ...(antiPatterns.length > 0 ? { antiPatterns } : {}),
      ...(src.builtin === true ? { builtin: true } : {}),
      ...(src.scope != null && typeof src.scope === 'object'
        ? {
            scope: {
              ...(Array.isArray(src.scope.bindings)
                ? { bindings: src.scope.bindings.filter(/** @param {unknown} b */ (b) => isNonEmpty(b)).map(/** @param {string} b */ (b) => b.trim()) }
                : {}),
              ...(typeof src.scope.auto === 'boolean' ? { auto: src.scope.auto } : {}),
            },
          }
        : {}),
      match: {
        anyOf,
        minScore: typeof rawMatch.minScore === 'number' && Number.isFinite(rawMatch.minScore)
          ? Math.max(1, Math.trunc(rawMatch.minScore))
          : 1,
      },
      slots,
      render: src.render,
      policy: {
        strength: /** @type {'off'|'slot'|'rewrite'} */ (strength),
        askAtMost,
        neverInvent: rawPolicy.neverInvent !== false,
      },
    },
  }
}
