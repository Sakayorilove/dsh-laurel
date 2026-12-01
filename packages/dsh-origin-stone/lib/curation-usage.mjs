import { createHash, randomUUID } from 'node:crypto';

/**
 * Recall回流: one row per memory returned to a model, recording only that it was
 * returned, where, and how highly it ranked.
 *
 * This is the primary evidence of usefulness in the design, and its whole value
 * comes from being *cheap and boring*: it costs no model call, makes no judgment,
 * and never touches `records`. A returned memory that nobody ever cites simply
 * accumulates no rows, which is the honest state the design calls
 * `pending-evidence`.
 *
 * Two boundaries are deliberate:
 *
 * - It records *returns*, not answers. A row means the text was put in front of a
 *   model, not that the model agreed with it or that the answer was right. The
 *   column is named `channel` and there is no `adopted` flag on purpose.
 * - A write failure never fails a recall. Evidence collection is a side channel;
 *   dropping a row loses a data point, while throwing would lose the user's
 *   answer. `record()` therefore reports the failure instead of raising it.
 */

export const TABLE = 'memory_usage';
export const MARKER_KEY = 'memory-usage-v1';
/** The three retrieval channels the design names. `organized` is a knowledge-map
 *  hit, `alias` an exact-key or alias discovery hit, `primary` a ranked search. */
export const CHANNELS = Object.freeze(['primary', 'alias', 'organized']);
/** A single recall can select a few dozen records; the bound keeps one pathological
 *  recall from writing an unbounded batch. */
export const MAX_ROWS_PER_RECALL = 200;

const CREATE = `CREATE TABLE IF NOT EXISTS ${TABLE} (
  id TEXT PRIMARY KEY,
  binding TEXT NOT NULL,
  session TEXT NOT NULL,
  entry_id TEXT NOT NULL,
  entry_version INTEGER NOT NULL,
  channel TEXT NOT NULL,
  rank INTEGER,
  purpose TEXT,
  at TEXT NOT NULL
)`;
const INDEX = `CREATE INDEX IF NOT EXISTS memory_usage_entry ON ${TABLE}(entry_id, at)`;

/**
 * The per-project binding, computed the same way the maintenance scheduler computes
 * its own. Recall is scoped to a project, and usage is only meaningful per project:
 * a rule recalled daily in two projects is not twice as useful as one recalled daily
 * in one.
 */
export function usageBinding(access = {}) {
  return createHash('sha256')
    .update(JSON.stringify([access.owner, access.domain, access.mode ?? 'real', access.project]))
    .digest('hex');
}

/** Map a retrieval channel from recall internals onto the design's three. */
export function normalizeChannel(channel) {
  if (channel === 'organized') return 'organized';
  if (typeof channel === 'string' && channel.startsWith('alias') || channel === 'exact-key') return 'alias';
  return 'primary';
}

export class RecallUsage {
  constructor(store) {
    this.store = store;
    this.ready = false;
  }

  get writable() { return !this.store.readOnly && !this.store.closed; }

  ensure() {
    if (this.ready) return true;
    if (!this.writable) return false;
    this.store.db.exec(CREATE);
    this.store.db.exec(INDEX);
    this.ready = true;
    return true;
  }

  _exists() {
    try { return !!this.store.db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name=?").get(TABLE); }
    catch { return false; }
  }

  /**
   * Record the records a recall returned.
   *
   * Never throws: a recall that already succeeded must not fail because its usage
   * row could not be written. The return value says what happened so a caller —
   * or a test — can tell "not written because read-only" from "written zero rows
   * because the pack was empty".
   */
  record(items, access, { channel = 'primary', purpose = null, now, deliveryId = now ?? randomUUID(), ranks } = {}) {
    const result = { written: 0, skipped: 0, reason: null };
    if (!this.writable) { result.reason = 'read-only'; return result; }
    if (this.store.inTransaction) { result.reason = 'write-failed:recall snapshot still open'; return result; }
    const rows = (Array.isArray(items) ? items : []).slice(0, MAX_ROWS_PER_RECALL);
    if (!rows.length) { result.reason = 'empty'; return result; }
    const binding = usageBinding(access), session = access.session ?? null;
    if (!session) { result.reason = 'no-session-identity'; return result; }
    const label = CHANNELS.includes(channel) ? channel : normalizeChannel(channel);
    const at = now ?? new Date().toISOString();
    try {
      // The statement must be prepared after the table exists: a prepare against a
      // missing table fails at prepare time, not at run time.
      this.ensure();
      const insert = this.store.db.prepare(`INSERT OR IGNORE INTO ${TABLE}(id,binding,session,entry_id,entry_version,channel,rank,purpose,at) VALUES (?,?,?,?,?,?,?,?,?)`);
      this.store._transaction(() => {
        for (let index = 0; index < rows.length; index++) {
          const item = rows[index];
          const record = item?.record ?? item;
          if (!record?.id || !Number.isSafeInteger(record.version)) { result.skipped += 1; continue; }
          const id = createHash('sha256').update(JSON.stringify([binding, session, record.id, record.version, label, purpose, deliveryId])).digest('hex');
          const changes = insert.run(id, binding, session, record.id, record.version, label, ranks?.[index] ?? index, purpose, at).changes ?? 0;
          result.written += changes;
        }
      });
    } catch (error) {
      result.reason = `write-failed:${error?.message ?? error}`;
      result.written = 0;
    }
    return result;
  }

  /** Usage rows for one entry, newest first, bounded. */
  forEntry(entryId, { limit = 100 } = {}) {
    if (!this._exists()) return [];
    return this.store.db.prepare(`SELECT id,binding,session,entry_id,entry_version,channel,rank,purpose,at FROM ${TABLE}
      WHERE entry_id=? ORDER BY at DESC LIMIT ?`).all(entryId, Math.max(1, Math.min(1000, limit)));
  }

  /** How many times an entry has been returned, and when last. This is the whole
   *  input to the `verified` / `pending-evidence` distinction. */
  summary(entryId) {
    if (!this._exists()) return { entryId, recalls: 0, lastAt: null, channels: {}, lastReadAt: null };
    const row = this.store.db.prepare(`SELECT COUNT(*) AS recalls, MAX(at) AS lastAt FROM ${TABLE} WHERE entry_id=?`).get(entryId);
    const channels = {};
    for (const channel of this.store.db.prepare(`SELECT channel, COUNT(*) AS n FROM ${TABLE} WHERE entry_id=? GROUP BY channel`).all(entryId)) {
      channels[channel.channel] = channel.n;
    }
    return { entryId, recalls: row?.recalls ?? 0, lastAt: row?.lastAt ?? null, channels, lastReadAt: row?.lastAt ?? null };
  }

  stats() {
    if (!this._exists()) return { rows: 0, entries: 0, sessions: 0, complete: false };
    const row = this.store.db.prepare(`SELECT COUNT(*) AS rows, COUNT(DISTINCT entry_id) AS entries, COUNT(DISTINCT session) AS sessions FROM ${TABLE}`).get();
    const marker = this.store.db.prepare('SELECT value FROM vault_meta WHERE key=?').get(MARKER_KEY);
    return { rows: row.rows, entries: row.entries, sessions: row.sessions, complete: !!marker };
  }
}

/**
 * Record usage for a recall result, given the shape recall already produces:
 * items carry the record directly (`item.record`) or are the record itself, and
 * discovery hits carry their channel in `retrievalChannel`.
 *
 * Grouped by channel so one pack produces at most three batches rather than one
 * insert per record, and so a mixed recall does not have to pick a single label.
 */
export function recordRecallUsage(usage, items, access, { purpose = null, now, deliveryId = now ?? randomUUID() } = {}) {
  const groups = new Map();
  for (const [rank, item] of (Array.isArray(items) ? items.slice(0, MAX_ROWS_PER_RECALL) : []).entries()) {
    const channel = normalizeChannel(item?.retrievalChannel ?? item?.channel);
    if (!groups.has(channel)) groups.set(channel, { items: [], ranks: [] });
    const group = groups.get(channel);
    group.items.push(item);
    group.ranks.push(rank);
  }
  const results = {};
  const at = now ?? new Date().toISOString();
  for (const [channel, group] of groups) results[channel] = usage.record(group.items, access, { channel, purpose, now: at, deliveryId, ranks: group.ranks });
  return results;
}
