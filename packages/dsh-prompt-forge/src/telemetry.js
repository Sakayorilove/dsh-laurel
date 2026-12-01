/**
 * Local usage log.
 *
 * What it is for: knowing whether the rewrite actually lands, and how often
 * people reach for 还原. Two numbers are enough to tell "it helps" from "it
 * gets undone every time".
 *
 * What it deliberately is not: analytics. One JSONL file under the harness
 * home, no identifiers beyond a task name and a model family, no draft text
 * ever, bounded to a couple of thousand lines, never leaves the machine.
 */

import fs from 'node:fs'
import path from 'node:path'

const MAX_LINES = 2000
const KEEP_LINES = 1200
const ALLOWED = new Set(['forge-ok', 'forge-fail', 'forge-accept', 'forge-undo', 'forge-again', 'restore'])

/** @param {unknown} home */
export function createTelemetry(home) {
  const dir = path.join(String(home ?? '.'), 'prompt-forge')
  const file = path.join(dir, 'events.jsonl')

  /** @returns {any[]} */
  function readAll() {
    let raw
    try {
      raw = fs.readFileSync(file, 'utf8')
    } catch {
      return []
    }
    /** @type {any[]} */
    const out = []
    for (const line of raw.split('\n')) {
      if (line.trim().length === 0) continue
      try {
        const value = JSON.parse(line)
        if (value && typeof value === 'object') out.push(value)
      } catch {
        // A torn last line (process killed mid-write) must not hide the rest.
      }
    }
    return out
  }

  /**
   * @param {{ k: string, id?: string, task?: string, family?: string, n?: number }[]} events
   * @returns {number} how many events were accepted
   */
  function record(events) {
    if (!Array.isArray(events)) return 0
    const now = Date.now()
    /** @type {string[]} */
    const lines = []
    for (const event of events.slice(0, 50)) {
      if (!event || typeof event !== 'object') continue
      const k = typeof event.k === 'string' ? event.k : ''
      if (!ALLOWED.has(k)) continue
      lines.push(JSON.stringify({
        t: now,
        k,
        ...(typeof event.id === 'string' ? { id: event.id.slice(0, 64) } : {}),
        ...(typeof event.task === 'string' ? { task: event.task.slice(0, 32) } : {}),
        ...(typeof event.family === 'string' ? { family: event.family.slice(0, 32) } : {}),
        ...(typeof event.channel === 'string' ? { channel: event.channel.slice(0, 16) } : {}),
        ...(typeof event.n === 'number' && Number.isFinite(event.n) ? { n: Math.max(0, Math.min(999, Math.trunc(event.n))) } : {}),
      }))
    }
    if (lines.length === 0) return 0
    try {
      fs.mkdirSync(dir, { recursive: true })
      fs.appendFileSync(file, lines.join('\n') + '\n', 'utf8')
    } catch {
      return 0
    }
    trim()
    return lines.length
  }

  function trim() {
    const all = readAll()
    if (all.length <= MAX_LINES) return
    const kept = all.slice(-KEEP_LINES)
    try {
      fs.writeFileSync(file, kept.map((item) => JSON.stringify(item)).join('\n') + '\n', 'utf8')
    } catch {
      // Leaving the file long is harmless; losing it is not.
    }
  }

  /**
   * Aggregated counters for the settings page.
   *
   * @returns {{ total: number, forge: { ok: number, fail: number }, accepted: number, again: number, restores: number, since: number }}
   */
  function summary() {
    const all = readAll()
    let ok = 0
    let fail = 0
    let restores = 0
    let accepted = 0
    let again = 0
    for (const event of all) {
      if (event.k === 'forge-ok') ok += 1
      else if (event.k === 'forge-fail') fail += 1
      else if (event.k === 'forge-accept') accepted += 1
      else if (event.k === 'forge-again') again += 1
      else if (event.k === 'restore' || event.k === 'forge-undo') restores += 1
    }
    return {
      total: all.length,
      forge: { ok, fail },
      accepted,
      again,
      restores,
      since: all.length > 0 && typeof all[0].t === 'number' ? all[0].t : 0,
    }
  }

  return { record, summary, file, readAll }
}
