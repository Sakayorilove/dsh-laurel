/**
 * Durable template storage.
 *
 * Why not `ctx.storageDomain`: `defineDomain` requires a Zod schema for every
 * table. Depending on `zod` from this package reintroduces exactly the failure
 * that killed evidence-gate 0.1.0 -- in a hoisted profile a second copy of a
 * library cannot resolve its own transitive dependency and the plugin row
 * silently fails to activate. A self-contained file with a hand-rolled
 * validator has no such coupling, and validation still happens on every load.
 *
 * Layout mirrors the one plugin in this ecosystem that has shipped this
 * successfully (`dsh-laurel-center`): one directory under the harness home,
 * atomic replace on write, and every IO failure swallowed -- failing to record
 * a template must never prevent the user from sending a message.
 *
 * Home resolution has one trap worth restating: the desktop host runs as an
 * Electron child process where `DSH_HOME` is often absent, and walking up from
 * the profile directory lands on `profiles/`, not the home. So `DSH_HOME` wins,
 * then `~/.dsh`, and nothing else.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { normalizeTemplate } from './templates.js'
import { BUILTIN_TEMPLATES } from './builtins.js'

export const STORE_VERSION = 1

/**
 * Resolve the harness home the same way the host does.
 * @returns {string}
 */
export function resolveDshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.trim().length > 0) return fromEnv.trim()
  return path.join(os.homedir(), '.dsh')
}

/**
 * @param {string} [home]
 * @returns {{ dir: string, templates: string, bindings: string }}
 */
export function storePaths(home = resolveDshHome()) {
  const dir = path.join(home, 'prompt-forge')
  return {
    dir,
    templates: path.join(dir, 'templates.json'),
    bindings: path.join(dir, 'bindings.json'),
  }
}

/**
 * @typedef {{ id: string, templateId: string }} BindingRecord
 * @typedef {{
 *   version: number,
 *   templates: import('./templates.js').Template[],
 *   bindings: BindingRecord[],
 * }} StoreSnapshot
 */

/** @returns {StoreSnapshot} */
function emptySnapshot() {
  return { version: STORE_VERSION, templates: [], bindings: [] }
}

/**
 * Read JSON, returning `undefined` for anything unreadable.
 * @param {string} file
 * @returns {unknown}
 */
function readJson(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8')
    if (raw.trim().length === 0) return undefined
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

/**
 * Load the library, seeding built-ins on first run.
 *
 * Seeding is a one-time migration input, not an ongoing authority: once
 * `templates.json` exists, deleted built-ins stay deleted. Re-seeding on every
 * load would resurrect templates the user deliberately removed.
 *
 * @param {string} [home]
 * @returns {StoreSnapshot}
 */
export function loadStore(home) {
  const paths = storePaths(home)
  const snapshot = emptySnapshot()

  const stored = /** @type {any} */ (readJson(paths.templates))
  if (stored === undefined) {
    snapshot.templates = BUILTIN_TEMPLATES.map((t) => ({ ...t }))
  } else if (Array.isArray(stored)) {
    for (const raw of stored) {
      const result = normalizeTemplate(raw)
      // A single malformed record must not take the library down; skip and keep
      // the rest, matching the host's own `backup-and-skip` policy.
      if ('issues' in result) continue
      snapshot.templates.push(result.template)
    }
  }

  const bindings = /** @type {any} */ (readJson(paths.bindings))
  if (Array.isArray(bindings)) {
    for (const entry of bindings) {
      if (entry == null || typeof entry !== 'object') continue
      if (typeof entry.id !== 'string' || typeof entry.templateId !== 'string') continue
      snapshot.bindings.push({ id: entry.id, templateId: entry.templateId })
    }
  }

  return snapshot
}
