export const FORGE_MODES = ['polish', 'structure']

export function applyDraftEdits(source, edits) {
  let result = ''
  let cursor = 0
  for (const { start, before, after } of edits) {
    if (!Number.isInteger(start) || start < cursor || typeof before !== 'string' || !before
      || typeof after !== 'string' || source.slice(start, start + before.length) !== before) return null
    result += source.slice(cursor, start) + after
    cursor = start + before.length
  }
  return result + source.slice(cursor)
}

// Reuse the active session's projected messages. Only explicit references in a
// draft need history, and the rewrite never receives thinking or tool output.
export function recentDraftContext(source, session) {
  if (!/(?:刚才|上一轮|上[一两]版|上面|前面|第二套|第[一二三四五\d]+个方案|接着|继续|按之前|\b(?:above|earlier|previous|continue|option (?:two|\d+))\b)/iu.test(source)) return []
  let messages
  try { messages = session?.deriveMessages?.() } catch { return [] }
  if (!Array.isArray(messages)) return []
  const recent = []
  let remaining = 3200
  for (let i = messages.length - 1; i >= 0 && i >= messages.length - 32 && recent.length < 6 && remaining > 0; i--) {
    const { role, content, source: origin } = messages[i]
    if (role !== 'user' && role !== 'assistant') continue
    if (origin?.kind && origin.kind !== (role === 'user' ? 'user' : 'model')) continue
    if (!Array.isArray(content)) continue
    const limit = Math.min(900, remaining)
    let text = ''
    for (const block of content) {
      if (block.type !== 'text' || typeof block.text !== 'string') continue
      text += (text ? '\n' : '') + block.text.slice(0, limit - text.length)
      if (text.length >= limit) break
    }
    text = text.trim()
    if (!text) continue
    recent.push({ role, text })
    remaining -= text.length
  }
  return recent.reverse()
}
