/**
 * dsh-evidence-gate
 *
 * One intervention in v0.1: execution-type requests get a constant acceptance
 * contract appended to the END of their own user message. Creativity-type
 * requests are left byte-identical.
 *
 * Constraints that come from the P0 measurement (see P0-FINDINGS.md):
 *   - The contract is a constant, not generated text. It cannot invent a
 *     requirement the user never stated, and its token cost is fixed.
 *   - It is appended to the last user message, never to the system prefix, so
 *     the request cache below it stays valid.
 *   - Nothing here asserts that work succeeded; the contract asks the model to
 *     state its own evidence and its own gaps.
 *
 * Deliberately absent from v0.1: the turn-end gate. `agent/turn-stopping` is a
 * serial, void-returning event whose payload carries only { agent, turn, signal }
 * -- it cannot see this turn's tool calls, so a gate built there would have to
 * guess. A/B the append first; a gate needs its own accumulation path.
 *
 * @module dsh-evidence-gate
 */

import { classifyRequest } from './classify.js'
import { renderContract } from './contract.js'
import { Config, DEFAULTS } from './schema.js'

/** Cordis plugin name. */
export const name = 'promptlab-evidence-gate'

export { Config }

/**
 * Register the gate for the mounting context's scope.
 * @param ctx an agent-scope or global context.
 * @param config the resolved row config.
 */
export function apply(ctx, config) {
  // Cordis validates the row through Config["~standard"] when a host parses it,
  // but a raw config object can still arrive (tests, or a row mounted without
  // the schema), so every field is defensively defaulted here too.
  const opts = {
    enabled: config?.enabled ?? DEFAULTS.enabled,
    locale: config?.locale ?? DEFAULTS.locale,
    channel: config?.channel ?? DEFAULTS.channel,
    appendContract: config?.appendContract ?? DEFAULTS.appendContract,
    maxContractAppends: config?.maxContractAppends ?? DEFAULTS.maxContractAppends,
    collectStats: config?.collectStats ?? DEFAULTS.collectStats,
  }

  /** @type {Map<string, { appended: number, creative: number, skipped: number, seen: number }>} */
  const stats = new Map()

  const tally = (agentId) => {
    let s = stats.get(agentId)
    if (!s) {
      s = { appended: 0, creative: 0, skipped: 0, seen: 0 }
      stats.set(agentId, s)
    }
    return s
  }

  ctx.on('agent/pre-step', async (payload, next) => {
    const decision = await next()

    if (!opts.enabled || !opts.appendContract) return decision
    if (decision?.kind !== 'enter') return decision

    const messages = decision.messages
    if (!Array.isArray(messages) || messages.length === 0) return decision

    // Only the last user message is this step's instruction. Earlier ones are
    // history and must not be rewritten -- rewriting history breaks replay.
    const last = messages[messages.length - 1]
    if (!last || last.role !== 'user') return decision

    const text = plainText(last)
    if (!text) return decision

    const agentId = String(payload?.agent?.id ?? 'unknown')
    const s = tally(agentId)
    s.seen += 1

    const verdict = classifyRequest(text)
    const channel = opts.channel === 'auto' ? verdict.channel : opts.channel

    if (channel !== 'engineering') {
      s.creative += 1
      return decision
    }
    if (s.appended >= opts.maxContractAppends) return decision
    if (hasContract(text)) return decision

    const contract = renderContract({ locale: opts.locale })
    const patched = withText(last, `${text}\n\n${contract}`)
    if (!patched) {
      s.skipped += 1
      return decision
    }

    s.appended += 1
    return { ...decision, messages: [...messages.slice(0, -1), patched] }
  })

  return {
    classify: classifyRequest,
    stats: () => {
      const out = {}
      for (const [k, v] of stats) out[k] = { ...v }
      return out
    },
  }
}

/** Concatenate the text blocks of a message without assuming their shape. */
export function plainText(message) {
  const content = message?.content
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  return content
    .filter((b) => b && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n')
    .trim()
}

/** True when this text already carries a contract, so a retry cannot stack two. */
export function hasContract(text) {
  return text.includes('[验收契约]') || text.includes('[Acceptance contract]')
}

/** Copy the message with its first text block replaced by `text`. */
export function withText(message, text) {
  const content = message?.content
  if (typeof content === 'string') return { ...message, content: text }
  if (!Array.isArray(content)) return null

  let done = false
  const next = content.map((block) => {
    if (done || !block || typeof block.text !== 'string') return block
    done = true
    return { ...block, text }
  })
  return done ? { ...message, content: next } : null
}