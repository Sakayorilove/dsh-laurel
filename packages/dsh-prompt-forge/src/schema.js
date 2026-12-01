/**
 * Row config as a Standard Schema.
 *
 * Cordis calls `Config["~standard"].validate(raw)` for any plugin that declares
 * a Config. Implementing the interface by hand keeps this package at zero
 * runtime dependencies -- see store.js for why that matters here.
 */

const LOCALES = ['zh', 'en']
/** `slot` is accepted so a 0.4 cordis.patch.yml keeps loading; it means `rewrite`. */
const MODES = ['off', 'slot', 'rewrite']
/** `auto` picks wish/execute per draft; the other two pin it. */
const CHANNEL_MODES = ['auto', 'wish', 'execute']

/** @typedef {{ code: string, message: string, path?: (string | number)[] }} Issue */

/** @param {string} message @param {(string | number)[]} path @returns {Issue} */
const issue = (message, path) => ({ code: 'invalid_type', message, path })

const DEFAULTS = {
  enabled: true,
  locale: 'zh',
  /** 'rewrite' is the only behaviour: one click replaces the draft. */
  mode: 'rewrite',
  /** Kept so an older patch file still validates. */
  allowRewrite: true,
  /** Bind a preset automatically from the session working directory. */
  autoBind: true,
  /** Maximum originals kept in the browser undo journal. */
  keepOriginals: 200,
  /** 'auto' decides per draft: wish gets a finish line, execute also gets a check. */
  channel: 'auto',
  /** Legacy compatibility field (kept accepted in cordis.patch.yml). */
  hintOnly: true,
  /** Legacy compatibility field (kept accepted in cordis.patch.yml). */
  askAtMost: 2,
  /** Legacy compatibility field (kept accepted in cordis.patch.yml). */
  diagnose: true,
}

export const Config = {
  '~standard': {
    version: 1,
    vendor: 'promptlab',
    /**
     * @param {unknown} input
     * @returns {{ value: typeof DEFAULTS } | { issues: Issue[] }}
     */
    validate(input) {
      if (input == null) return { value: { ...DEFAULTS } }
      if (typeof input !== 'object' || Array.isArray(input)) {
        return { issues: [issue('config must be an object', [])] }
      }
      const src = /** @type {Record<string, unknown>} */ (input)
      /** @type {Issue[]} */
      const issues = []

      for (const key of Object.keys(src)) {
        if (!(key in DEFAULTS)) issues.push(issue(`unknown config key "${key}"`, [key]))
      }
      if (src.locale != null && !LOCALES.includes(/** @type {string} */ (src.locale))) {
        issues.push(issue(`locale must be one of ${LOCALES.join(', ')}`, ['locale']))
      }
      if (src.mode != null && !MODES.includes(/** @type {string} */ (src.mode))) {
        issues.push(issue(`mode must be one of ${MODES.join(', ')}`, ['mode']))
      }
      if (src.channel != null && !CHANNEL_MODES.includes(/** @type {string} */ (src.channel))) {
        issues.push(issue(`channel must be one of ${CHANNEL_MODES.join(', ')}`, ['channel']))
      }
      for (const key of ['askAtMost', 'keepOriginals']) {
        if (src[key] != null && typeof src[key] !== 'number') {
          issues.push(issue(`${key} must be a number`, [key]))
        }
      }
      if (issues.length > 0) return { issues }

      const bool = (/** @type {unknown} */ v, /** @type {boolean} */ d) =>
        typeof v === 'boolean' ? v : d
      const num = (/** @type {unknown} */ v, /** @type {number} */ d, /** @type {number} */ lo, /** @type {number} */ hi) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.trunc(v))) : d

      return {
        value: {
          enabled: bool(src.enabled, DEFAULTS.enabled),
          locale: /** @type {'zh'|'en'} */ (LOCALES.includes(/** @type {string} */ (src.locale)) ? src.locale : DEFAULTS.locale),
          mode: /** @type {'off'|'rewrite'} */ (src.mode === 'off' ? 'off' : 'rewrite'),
          allowRewrite: bool(src.allowRewrite, DEFAULTS.allowRewrite),
          autoBind: bool(src.autoBind, DEFAULTS.autoBind),
          keepOriginals: num(src.keepOriginals, DEFAULTS.keepOriginals, 0, 2000),
          channel: /** @type {'auto'|'wish'|'execute'} */ (CHANNEL_MODES.includes(/** @type {string} */ (src.channel)) ? src.channel : DEFAULTS.channel),
          hintOnly: bool(src.hintOnly, DEFAULTS.hintOnly),
          askAtMost: num(src.askAtMost, DEFAULTS.askAtMost, 0, 5),
          diagnose: bool(src.diagnose, DEFAULTS.diagnose),
        },
      }
    },
  },
}

export { DEFAULTS }
