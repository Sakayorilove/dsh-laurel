/**
 * Scoring a message against a preset's cue list.
 *
 * This is the fallback path only: task classification (classify.js) picks the
 * preset in the normal case, and custom presets that a user wrote are ranked by
 * these cues. It never decides what to *write* -- it only chooses which saved
 * guidance is closest to the request.
 *
 * @module dsh-prompt-forge/match
 */

/**
 * Score one template against the draft.
 *
 * `match.anyOf` is a list of AND-groups: each group that has at least one hit
 * scores one point. Groups exist so "a bug report OR a refactor" can be one
 * preset without the cues cancelling each other out.
 *
 * @param {string} text
 * @param {import('./templates.js').Template} template
 * @returns {{ score: number, hits: string[], matched: boolean }}
 */
export function scoreTemplate(text, template) {
  const lower = typeof text === 'string' ? text.toLowerCase() : ''
  /** @type {string[]} */
  const hits = []
  let score = 0
  for (const group of template.match?.anyOf ?? []) {
    const found = group.find((needle) => hasCue(lower, needle.toLowerCase()))
    if (found !== undefined) {
      score += 1
      hits.push(found)
    }
  }
  const min = template.match?.minScore ?? 1
  return { score, hits, matched: score >= min }
}

/**
 * Word-boundary-aware substring test.
 *
 * `cues.includes(cue)` alone makes "ui" match "build" and "bug" match "debug" --
 * both were observed routing Chinese drafts to the wrong preset. ASCII cues
 * therefore need a non-word character on each side; CJK cues do not, because
 * their neighbours are CJK characters and never word characters.
 *
 * @param {string} text - already lowercased.
 * @param {string} cue
 * @returns {boolean}
 */
export function hasCue(text, cue) {
  if (!cue) return false
  let from = 0
  while (true) {
    const at = text.indexOf(cue, from)
    if (at === -1) return false
    const before = text[at - 1] ?? ''
    const after = text[at + cue.length] ?? ''
    if (!/^[a-z0-9]/.test(cue) || !/[a-z0-9_]/.test(before)) {
      if (!/[a-z0-9]$/.test(cue) || !/[a-z0-9_]/.test(after)) return true
    }
    from = at + cue.length
  }
}
