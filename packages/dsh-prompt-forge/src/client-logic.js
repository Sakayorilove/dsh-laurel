/**
 * Pure helpers for the composer button. No DOM, no React, no `window`.
 *
 * This file exists so the browser half can be unit-tested with `node --test`
 * like the host half. `tools/build-forge.mjs` flattens it into
 * `lib/client.js` inside the `window.__ModuleLoader__.load` wrapper, so it must
 * not import anything and must not touch browser globals.
 *
 * @module dsh-prompt-forge/client-logic
 */

/**
 * Snapshot the composer so a slow model reply cannot land on the wrong draft.
 *
 * `rich` covers everything the plain-text draft does not: attachments, quotes,
 * references, command chips. A rich composer is never overwritten, because
 * `setDraft` would silently drop those parts.
 *
 * @param {any} state - `shell.state.getSnapshot()`
 * @param {any} document - `shell.draftSnapshot`
 * @returns {{ text: string, phase: string, revision: number, attachments: string, rich: boolean } | null}
 */
export function compilerSnapshot(state, document) {
  if (typeof state?.draft !== 'string' || !Number.isInteger(state.draftRev)) return null
  return {
    text: state.draft,
    phase: state.phase,
    revision: state.draftRev,
    attachments: JSON.stringify(state.attachmentIds ?? []),
    rich: !document || document.text !== state.draft || !!document.command
      || (document.references?.length ?? 0) > 0 || (document.quotes?.length ?? 0) > 0
      || (state.occurrences?.length ?? 0) > 0,
  }
}

/**
 * Whether the composer still holds exactly the draft the request was made for.
 *
 * Revision alone is not enough: a host may bump the revision without the text
 * changing (paste + undo), and the text alone is not enough either (the same
 * sentence re-typed). Both must match, and the editor must still be plain.
 *
 * @param {{ text: string, phase: string, revision: number, attachments: string, rich: boolean } | null | undefined} captured
 * @param {{ text: string, phase: string, revision: number, attachments: string, rich: boolean } | null | undefined} live
 * @returns {boolean}
 */
export function sameComposerDraft(captured, live) {
  return !!captured && !!live && captured.phase === 'plain' && live.phase === 'plain'
    && captured.revision === live.revision && captured.text === live.text
    && captured.rich === live.rich && captured.attachments === live.attachments
}

/**
 * Code-point count, so a Chinese character counts as one and an emoji counts as
 * one. This matches the counter the composer already shows; showing a different
 * number for the same text is what makes a "120 → 148 字" line untrustworthy.
 *
 * @param {string} text
 * @returns {number}
 */
export function chars(text) {
  return typeof text === 'string' ? [...text].length : 0
}
