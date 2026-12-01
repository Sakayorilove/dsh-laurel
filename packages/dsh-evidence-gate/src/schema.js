/**
 * Config schema as a Standard Schema.
 *
 * Cordis 4.1 `resolveConfig` calls `runtime.Config["~standard"].validate(config)`
 * for any plugin that declares a Config. The interface is Standard Schema v1,
 * so a plugin can describe its row without importing Schemastery -- which
 * matters here because a second copy of Schemastery in a `nodeLinker: hoisted`
 * profile cannot resolve its own dependency (`@deepseek-ai/cosmokit`) and the
 * whole row then silently fails to activate.
 *
 * Implements exactly the parts of Standard Schema v1 that Cordis uses:
 * a synchronous `validate()` returning either `{ value }` or `{ issues }`.
 */

const LOCALES = ['zh', 'en']
const CHANNELS = ['auto', 'creative', 'engineering']

/** @typedef {{ code: string, message: string, path?: (string|number)[] }} Issue */

function issue(message, path) {
  return { code: 'invalid_type', message, path }
}

function bool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback
}

function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback
}

function int(value, fallback, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(value)))
}

const DEFAULTS = {
  enabled: true,
  locale: 'zh',
  channel: 'auto',
  appendContract: true,
  maxContractAppends: 200,
  collectStats: true,
}

export const Config = {
  '~standard': {
    version: 1,
    vendor: 'promptlab',
    /**
     * Validate and materialize a row config.
     * @param {unknown} input
     * @returns {{ value: typeof DEFAULTS } | { issues: Issue[] }}
     */
    validate(input) {
      if (input == null) return { value: { ...DEFAULTS } }
      if (typeof input !== 'object' || Array.isArray(input)) {
        return { issues: [issue('config must be an object', [])] }
      }
      const src = /** @type {Record<string, unknown>} */ (input)
      const issues = []

      for (const key of Object.keys(src)) {
        if (!(key in DEFAULTS)) issues.push(issue(`unknown config key "${key}"`, [key]))
      }
      if (src.locale != null && !LOCALES.includes(src.locale)) {
        issues.push(issue(`locale must be one of ${LOCALES.join(', ')}`, ['locale']))
      }
      if (src.channel != null && !CHANNELS.includes(src.channel)) {
        issues.push(issue(`channel must be one of ${CHANNELS.join(', ')}`, ['channel']))
      }
      if (src.maxContractAppends != null && typeof src.maxContractAppends !== 'number') {
        issues.push(issue('maxContractAppends must be a number', ['maxContractAppends']))
      }
      if (issues.length > 0) return { issues }

      return {
        value: {
          enabled: bool(src.enabled, DEFAULTS.enabled),
          locale: pick(src.locale, LOCALES, DEFAULTS.locale),
          channel: pick(src.channel, CHANNELS, DEFAULTS.channel),
          appendContract: bool(src.appendContract, DEFAULTS.appendContract),
          maxContractAppends: int(src.maxContractAppends, DEFAULTS.maxContractAppends, 0, 100_000),
          collectStats: bool(src.collectStats, DEFAULTS.collectStats),
        },
      }
    },
  },
}

export { DEFAULTS }