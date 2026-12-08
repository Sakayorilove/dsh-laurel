import { createHash } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { StoneError } from './policy.mjs';

const maxBytes = 64 * 1024 * 1024;
const marker = 'storage-v3-history';
const checksum = bytes => createHash('sha256').update(bytes).digest('hex');
const corrupt = () => new StoneError('CONTENT_CORRUPT', 'Content-addressed history failed integrity verification.');

export class HistoryContent {
  constructor(db) {
    this.db = db;
    this.active = db.prepare('SELECT value FROM vault_meta WHERE key=?').get(marker)?.value === '1';
    this.current = db.prepare("SELECT value FROM vault_meta WHERE key='schema'").get()?.value === '3';
    db.function('stone_unpacked_body', { directOnly: true }, (id, data) => this.readRecord({ id, data }).body);
  }

  literalBodyMatchSql() {
    return this.current
      ? "instr(CASE WHEN body = '' THEN stone_unpacked_body(id, data) ELSE body END, ?) > 0"
      : 'instr(body, ?) > 0';
  }

  readRecord(row) {
    if (!row) return null;
    const value = JSON.parse(row.data);
    if (!this.current || value.body !== null) return value;
    const ref = (this.recordRef ??= this.db.prepare('SELECT hash,original_hash FROM record_content WHERE id=?')).get(row.id ?? value.id);
    if (!ref) throw corrupt();
    value.body = this.readContent(ref.hash);
    if (checksum(JSON.stringify(value)) !== ref.original_hash) throw corrupt();
    return value;
  }

  recordColumns(id, body, text) {
    if (!this.current) return [body, text];
    (this.unlinkRecord ??= this.db.prepare('DELETE FROM record_content WHERE id=?')).run(id);
    const value = JSON.parse(text), bytes = Buffer.from(body, 'utf8');
    if (!bytes.length || bytes.length > maxBytes || bytes.toString('utf8') !== body || value.body !== body || JSON.stringify(value) !== text) return [body, text];
    value.body = null;
    const hash = this.putContent(bytes);
    (this.linkRecord ??= this.db.prepare('INSERT INTO record_content VALUES (?,?,?,?)')).run(id, hash, checksum(text), Buffer.byteLength(text));
    return ['', JSON.stringify(value)];
  }

  sweepUnused() {
    (this.sweep ??= this.db.prepare('DELETE FROM content WHERE refs=0')).run();
  }

  select(fields = '', suffix = '') {
    return this.active ? `SELECT ${fields}c.data, c.seq AS contentSeq FROM commits c ${suffix}` : `SELECT ${fields}c.data FROM commits c ${suffix}`;
  }

  read(row) {
    if (!row || row.data !== '' || !this.active) return row?.data;
    const ref = (this.find ??= this.db.prepare('SELECT hash,body_hash,original_hash FROM commit_content WHERE seq=?')).get(row.contentSeq);
    if (!ref) throw corrupt();
    const template = this.readContent(ref.hash);
    let text = template;
    if (ref.body_hash) {
      const value = JSON.parse(template);
      if (value.body !== null) throw corrupt();
      value.body = this.readContent(ref.body_hash);
      text = JSON.stringify(value);
    }
    if (checksum(text) !== ref.original_hash) throw corrupt();
    return text;
  }

  readContent(hash) {
    const stored = (this.blob ??= this.db.prepare('SELECT * FROM content WHERE hash=?')).get(hash);
    if (!stored || !Number.isSafeInteger(stored.bytes) || stored.bytes < 1 || stored.bytes > maxBytes) throw corrupt();
    let bytes;
    try { bytes = stored.codec === 'raw' ? Buffer.from(stored.body)
      : stored.codec === 'zlib' ? inflateRawSync(stored.body, { maxOutputLength: stored.bytes }) : null; }
    catch { throw corrupt(); }
    if (!bytes || bytes.length !== stored.bytes || checksum(bytes) !== stored.hash) throw corrupt();
    return bytes.toString('utf8');
  }

  putContent(raw) {
    const hash = checksum(raw);
    const lookup = this.lookup ??= this.db.prepare('SELECT 1 FROM content WHERE hash=?');
    if (!lookup.get(hash)) {
      const zipped = deflateRawSync(raw, { level: 3 });
      const compressed = zipped.length < raw.length;
      const insert = this.insert ??= this.db.prepare('INSERT INTO content(hash,codec,body,bytes,refs) VALUES (?,?,?,?,0)');
      insert.run(hash, compressed ? 'zlib' : 'raw', compressed ? zipped : raw, raw.length);
    }
    return hash;
  }

  pack(seq, text, verify = false) {
    const raw = Buffer.from(text, 'utf8');
    if (!raw.length || raw.length > maxBytes || raw.toString('utf8') !== text) throw corrupt();
    const snapshot = JSON.parse(text);
    let bodyHash = null, payload = raw;
    // Split the original body only if JSON reassembly is exactly reversible.
    // Unusual historical encodings keep their entire original byte stream.
    if (typeof snapshot?.body === 'string' && snapshot.body && JSON.stringify(snapshot) === text) {
      const body = Buffer.from(snapshot.body, 'utf8');
      if (body.toString('utf8') === snapshot.body) {
        bodyHash = this.putContent(body);
        snapshot.body = null;
        payload = Buffer.from(JSON.stringify(snapshot), 'utf8');
      }
    }
    const hash = this.putContent(payload);
    const unlink = this.unlink ??= this.db.prepare('DELETE FROM commit_content WHERE seq=?');
    const link = this.link ??= this.db.prepare('INSERT INTO commit_content VALUES (?,?,?,?)');
    const clear = this.clear ??= this.db.prepare("UPDATE commits SET data='' WHERE seq=?");
    unlink.run(seq);
    link.run(seq, hash, bodyHash, checksum(raw));
    clear.run(seq);
    if (verify && this.read({ data: '', contentSeq: seq }) !== text) throw corrupt();
    this.sweepUnused();
  }
}

/** Keep searchable metadata in place; the current and historical bodies share addresses. */
export function migrateCurrent(store, { rollback = false } = {}) {
  const history = store.historyContent;
  if (history.current === !rollback) return { changed: 0, active: history.current };
  if (!history.active) throw new Error('Current content requires packed history.');
  store.db.exec('PRAGMA secure_delete=ON');
  try {
    return store._transaction(() => {
      if (!rollback) {
        store.db.exec(`CREATE TABLE record_content (
          id TEXT PRIMARY KEY, hash TEXT NOT NULL REFERENCES content(hash), original_hash TEXT NOT NULL, bytes INTEGER NOT NULL
        );
        CREATE INDEX record_content_hash ON record_content(hash);
        CREATE TRIGGER record_content_add AFTER INSERT ON record_content BEGIN
          UPDATE content SET refs=refs+1 WHERE hash=NEW.hash;
        END;
        CREATE TRIGGER record_content_drop AFTER DELETE ON record_content BEGIN
          UPDATE content SET refs=refs-1 WHERE hash=OLD.hash;
        END;
        CREATE TRIGGER record_content_forget AFTER DELETE ON records BEGIN
          DELETE FROM record_content WHERE id=OLD.id;
        END;`);
        history.current = true;
      }
      const read = store.db.prepare('SELECT rowid AS pos,id,body,data FROM records WHERE rowid>? ORDER BY rowid LIMIT 32');
      const update = store.db.prepare('UPDATE records SET body=?,data=? WHERE id=?');
      let changed = 0, cursor = 0;
      for (;;) {
        const rows = read.all(cursor);
        if (!rows.length) break;
        for (const row of rows) {
          cursor = row.pos;
          if (rollback) {
            const value = history.readRecord(row);
            if (JSON.parse(row.data).body !== null) continue;
            update.run(value.body, JSON.stringify(value), row.id);
          } else {
            const [body, data] = history.recordColumns(row.id, row.body, row.data);
            if (data === row.data) continue;
            update.run(body, data, row.id);
            if (JSON.stringify(history.readRecord({ id: row.id, data })) !== row.data) throw corrupt();
          }
          changed++;
        }
      }
      if (rollback) {
        store.db.exec(`DROP TRIGGER record_content_forget;
          DELETE FROM record_content; DROP TABLE record_content;`);
        history.sweepUnused();
      }
      if (store.db.prepare('PRAGMA foreign_key_check').get()) throw corrupt();
      store.db.prepare("UPDATE vault_meta SET value=? WHERE key='schema'").run(rollback ? '2' : '3');
      history.current = !rollback;
      return { changed, active: history.current };
    });
  } catch (error) {
    history.current = rollback;
    throw error;
  } finally { store.db.exec('PRAGMA secure_delete=OFF'); }
}

/** The caller owns an exclusive offline maintenance window on this copy. */
export function migrateHistory(store, { rollback = false } = {}) {
  const history = store.historyContent;
  if (rollback && history.current) throw new Error('Restore current records before rolling back history.');
  if (history.active === !rollback) return { changed: 0, active: history.active };
  store.db.exec('PRAGMA secure_delete=ON');
  try {
    return store._transaction(() => {
      if (!rollback) {
        store.db.exec(`CREATE TABLE content (hash TEXT PRIMARY KEY, codec TEXT NOT NULL, body BLOB NOT NULL,
          bytes INTEGER NOT NULL CHECK(bytes>0), refs INTEGER NOT NULL CHECK(refs>=0));
          CREATE INDEX content_unused ON content(refs) WHERE refs=0;
          CREATE TABLE commit_content (seq INTEGER PRIMARY KEY REFERENCES commits(seq) ON DELETE CASCADE,
          hash TEXT NOT NULL REFERENCES content(hash), body_hash TEXT REFERENCES content(hash), original_hash TEXT NOT NULL);
          CREATE INDEX commit_content_hash ON commit_content(hash);
          CREATE INDEX commit_content_body ON commit_content(body_hash) WHERE body_hash IS NOT NULL;
          CREATE TRIGGER commit_content_add AFTER INSERT ON commit_content BEGIN
            UPDATE content SET refs=refs+1 WHERE hash=NEW.hash;
            UPDATE content SET refs=refs+1 WHERE hash=NEW.body_hash;
          END;
          CREATE TRIGGER commit_content_drop AFTER DELETE ON commit_content BEGIN
            UPDATE content SET refs=refs-1 WHERE hash=OLD.hash;
            UPDATE content SET refs=refs-1 WHERE hash=OLD.body_hash;
          END;`);
        history.active = true;
      }
      let changed = 0, cursor = 0;
      const get = store.db.prepare('SELECT seq,data FROM commits WHERE seq>? ORDER BY seq LIMIT 32');
      for (;;) {
        const rows = get.all(cursor);
        if (!rows.length) break;
        for (const row of rows) {
          cursor = row.seq;
          if (rollback) {
            if (row.data !== '') continue;
            const raw = history.read({ data: '', contentSeq: cursor });
            store.db.prepare('UPDATE commits SET data=? WHERE seq=?').run(raw, cursor);
          } else history.pack(cursor, row.data, true);
          changed++;
        }
      }
      if (rollback) {
        store.db.exec('DROP TABLE commit_content; DROP TABLE content');
        store.db.prepare('DELETE FROM vault_meta WHERE key=?').run(marker);
      } else {
        if (store.db.prepare('PRAGMA foreign_key_check').get()) throw corrupt();
        store.db.prepare('INSERT INTO vault_meta VALUES (?,?)').run(marker, '1');
      }
      history.active = !rollback;
      return { changed, active: history.active };
    });
  } catch (error) {
    history.active = rollback;
    throw error;
  } finally { store.db.exec('PRAGMA secure_delete=OFF'); }
}
