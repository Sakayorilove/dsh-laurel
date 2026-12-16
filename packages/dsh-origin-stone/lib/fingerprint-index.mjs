import { fingerprint } from './fingerprint.mjs';

/**
 * The fingerprint side table: `content_fingerprint`.
 *
 * A derived table, not a second source of truth. Each row is keyed by the
 * normalized content hash and holds the SimHash sketch and how many shingles it
 * saw: the column list from the design's 5.2, nothing more. Losing the table costs
 * a backfill and nothing else; that is the property that makes it safe to write
 * here without touching `records`.
 *
 * The table answers one question without a model: has this text been captured
 * before. It is written by the backfill below and read by nothing yet — the
 * caller that will consult it (triage, curation) is later work, and inventing its
 * query surface here would be guessing at a contract rather than implementing one.
 *
 * All statements are parameterized; the table name is the only interpolated
 * identifier and it is a constant in this file.
 */

export const TABLE = 'content_fingerprint';
export const MARKER_KEY = 'content-fingerprint-v1';

const CREATE = `CREATE TABLE IF NOT EXISTS ${TABLE} (
  hash TEXT PRIMARY KEY,
  simhash TEXT NOT NULL,
  shingle_count INTEGER NOT NULL,
  at TEXT NOT NULL
)`;

const TRACK = `CREATE TABLE IF NOT EXISTS content_fingerprint_pending (id TEXT PRIMARY KEY);
  CREATE TRIGGER IF NOT EXISTS content_fingerprint_insert AFTER INSERT ON records BEGIN
    INSERT INTO content_fingerprint_pending VALUES (NEW.id) ON CONFLICT(id) DO NOTHING;
  END;
  CREATE TRIGGER IF NOT EXISTS content_fingerprint_update_v2 AFTER UPDATE OF version,body,status ON records
    WHEN NEW.version<>OLD.version OR NEW.body<>OLD.body OR NEW.status<>OLD.status BEGIN
    INSERT INTO content_fingerprint_pending VALUES (NEW.id) ON CONFLICT(id) DO NOTHING;
  END;
  DROP TRIGGER IF EXISTS content_fingerprint_update;`;

export class FingerprintIndex {
  constructor(store) {
    this.store = store;
    this.ready = false;
  }

  get writable() { return !this.store.readOnly && !this.store.closed; }

  /** Creates the table on first use. Additive and idempotent: schema stays at 2,
   *  and an older build that has never heard of this table is unaffected. */
  ensure() {
    if (this.ready) return true;
    if (!this.writable) return false;
    this.store.db.exec(CREATE);
    this.ready = true;
    return true;
  }

  _exists() {
    try { return !!this.store.db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name=?").get(TABLE); }
    catch { return false; }
  }

  static row(row) {
    return row ? { hash: row.hash, simhash: row.simhash, shingleCount: row.shingle_count, at: row.at } : null;
  }

  get(hash) {
    if (!this._exists()) return null;
    return FingerprintIndex.row(this.store.db.prepare(`SELECT hash,simhash,shingle_count,at FROM ${TABLE} WHERE hash=?`).get(hash));
  }

  /** The row for a body, if that exact normalized text has been seen. */
  lookup(body) {
    const value = fingerprint(body);
    return this.get(value.hash);
  }

  /**
   * Inserts one row.
   *
   * `INSERT OR IGNORE` rather than an upsert on purpose: the key *is* the body,
   * so a second insert of the same hash cannot disagree about its fingerprint
   * unless the algorithm changed. In that case the change should be a deliberate
   * rebuild (`backfill({ rebuild: true })`), not a silent overwrite by whichever
   * caller happened to run with the newer code.
   */
  record(body, { now = new Date().toISOString() } = {}) {
    if (!this.writable) return null;
    return this.put(fingerprint(body), { now });
  }

  /** Record an already-computed fingerprint, for batch callers holding the value. */
  put(value, { now = new Date().toISOString() } = {}) {
    if (!this.writable || !value?.hash) return null;
    this.ensure();
    this.store.db.prepare(`INSERT OR IGNORE INTO ${TABLE}(hash,simhash,shingle_count,at) VALUES (?,?,?,?)`)
      .run(value.hash, value.simhash, value.shingleCount, now);
    return value;
  }

  /** Row count and the spread of sample sizes, so a report can say how much of
   *  the vault was fingerprinted from a full body rather than a prefix sample. */
  stats() {
    if (!this._exists()) return { rows: 0, minShingles: 0, maxShingles: 0, emptyRows: 0, complete: false, cursor: 0 };
    const row = this.store.db.prepare(`SELECT COUNT(*) AS rows,
      COALESCE(MIN(shingle_count),0) AS minShingles, COALESCE(MAX(shingle_count),0) AS maxShingles,
      COALESCE(SUM(CASE WHEN shingle_count=0 THEN 1 ELSE 0 END),0) AS emptyRows FROM ${TABLE}`).get();
    const marker = this.store.db.prepare('SELECT value FROM vault_meta WHERE key=?').get(MARKER_KEY);
    let parsed = null;
    try { parsed = marker ? JSON.parse(marker.value) : null; } catch { parsed = null; }
    return { rows: row.rows, minShingles: row.minShingles, maxShingles: row.maxShingles, emptyRows: row.emptyRows,
      complete: parsed?.complete === true, cursor: parsed?.cursor ?? 0 };
  }

  /**
   * Backfill from `records`, resumable through a `vault_meta` marker.
   *
   * Only records with a body are fingerprinted. The marker stores the last rowid
   * seen, so an interrupted run resumes instead of re-hashing a 350 MB vault.
   * `rebuild` drops the rows first: a changed algorithm must not blend two
   * generations of sketches in one table.
   */
  backfill({ batch = 2000, limit = Infinity, rebuild = false, onProgress } = {}) {
    if (!this.writable) throw new Error('Fingerprint backfill requires a writable vault');
    this.ensure();
    if (rebuild) {
      this.store.db.exec(`DELETE FROM ${TABLE}`);
      this.store.db.prepare('DELETE FROM vault_meta WHERE key=?').run(MARKER_KEY);
    }
    const marker = this.store.db.prepare('SELECT value FROM vault_meta WHERE key=?').get(MARKER_KEY);
    let cursor = marker ? safeCursor(marker.value) : 0;
    const insert = this.store.db.prepare(`INSERT OR IGNORE INTO ${TABLE}(hash,simhash,shingle_count,at) VALUES (?,?,?,?)`);
    const at = new Date().toISOString();
    const total = Number(this.store.db.prepare('SELECT COUNT(*) AS n FROM records').get().n);
    const highWater = Number(this.store.db.prepare('SELECT COALESCE(MAX(rowid),0) AS n FROM records').get().n);
    let scanned = 0, written = 0;
    while (scanned < limit) {
      const columns = this.store.historyContent.current ? 'data' : 'body';
      const rows = this.store.db.prepare(`SELECT rowid AS rid, ${columns} FROM records WHERE rowid>? ORDER BY rowid LIMIT ?`)
        .all(cursor, Math.min(batch, limit - scanned));
      if (!rows.length) break;
      this.store._transaction(() => {
        for (const row of rows) {
          const body = this.store.historyContent.current ? this.store.historyContent.readRecord(row).body : row.body;
          const value = fingerprint(body ?? '');
          written += insert.run(value.hash, value.simhash, value.shingleCount, at).changes ?? 0;
          cursor = row.rid;
        }
        this.store.db.prepare('INSERT INTO vault_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
          .run(MARKER_KEY, JSON.stringify({ cursor, rows: written, at, complete: cursor >= highWater }));
      });
      scanned += rows.length;
      onProgress?.({ scanned, written, total, cursor, highWater });
      if (rows.length < batch) break;
    }
    const done = cursor >= highWater;
    this.store.db.prepare('INSERT INTO vault_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .run(MARKER_KEY, JSON.stringify({ cursor, rows: written, at, complete: done }));
    if (done) this.store.db.exec(TRACK);
    return { scanned, written, total, cursor, done, stats: this.stats() };
  }

  maintain({ limit = 16, maxBytes = 262144 } = {}) {
    if (!this.writable || !this.store.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='content_fingerprint_pending'").get()) return 0;
    if (!this.store.db.prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='content_fingerprint_update_v2'").get()) this.store.db.exec(TRACK);
    const read = this.store.db.prepare(`SELECT q.id,r.body,r.status FROM content_fingerprint_pending q
      LEFT JOIN records r ON r.id=q.id ORDER BY q.rowid LIMIT ?`);
    if (!this.store.db.prepare('SELECT 1 FROM content_fingerprint_pending LIMIT 1').get()) return 0;
    return this.store._transaction(() => {
      const drop = this.store.db.prepare('DELETE FROM content_fingerprint_pending WHERE id=?');
      let bytes = 0, done = 0;
      for (const row of read.all(limit)) {
        const body = row.status === 'deleted' || !row.status ? '' : this.store.historyContent.current ? this.store._raw(row.id).body : row.body;
        const size = Buffer.byteLength(body ?? '');
        if (done && bytes + size > maxBytes) break;
        if (body) this.record(body);
        drop.run(row.id);
        bytes += size; done++;
      }
      return done;
    });
  }
}

function safeCursor(value) {
  try {
    const parsed = JSON.parse(value);
    return Number.isSafeInteger(parsed?.cursor) && parsed.cursor > 0 ? parsed.cursor : 0;
  } catch { return 0; }
}
