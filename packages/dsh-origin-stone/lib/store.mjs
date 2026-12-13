import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync, readdirSync, lstatSync, realpathSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { hash as cryptoHash, randomUUID } from 'node:crypto';
import { KINDS, MODES, AUTHORIZED_GRANTS, StoneError, checkIdentity, permits, validateScope, compareEnvironment, tokens, checkConditions } from './policy.mjs';
import { ScopeService } from './scope.mjs';
import { ProjectRegistry } from './project-registry.mjs';
import { HistoryContent } from './storage-v3.mjs';

const digest = value => cryptoHash('sha256', value);
const json = value => JSON.stringify(value);
const clone = value => JSON.parse(json(value));
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, canonical(value[k])])) : value;
const now = () => new Date().toISOString();
const MAX_BODY = 8 * 1024 * 1024;
// Materialized copies of the four scope axes. They exist so recall can preselect rows
// without parsing the record JSON on every candidate; `data` stays authoritative for
// authorization (see _authorizeWrite) and SQL remains a preselection only.
const SCOPE_COLUMNS = ['scope_level', 'scope_project', 'scope_workspace', 'scope_session'];
const SCOPE_MARKER_KEY = 'schema-scope-columns';
const SCOPE_BACKFILL_BATCH = 500;
const SCOPE_BACKFILL_VERSION = 1;
const SCOPE_BACKUP_NAME = 'stone.sqlite.bak-scope-columns-v1';
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const hasItems = value => Array.isArray(value) && value.length > 0;
const propagationReferences = alias => `
  SELECT json_extract(ref.value,'$.id') AS target_id,${alias}.id AS dependent_id
    FROM json_each(${alias}.data,'$.sources') ref WHERE json_type(ref.value,'$.id')='text'
  UNION
  SELECT json_extract(ref.value,'$.id'),${alias}.id
    FROM json_each(${alias}.data,'$.dependencies') ref WHERE json_type(ref.value,'$.id')='text'`;

/** A transactional evidence vault. No method executes external commands or models. */
export class StoneStore {
  constructor({ root, owner, domain, readOnly = false }) {
    if (![root, owner, domain].every(hasText)) throw new StoneError('INVALID_INPUT', 'root, owner and domain are required.');
    this.root = resolve(root); this.owner = owner; this.domain = domain; this.closed = false; this.readOnly = readOnly;
    if (!readOnly) mkdirSync(this.root, { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(join(this.root, 'stone.sqlite'), { readOnly });
    try {
      const meta = this.db.prepare("SELECT name FROM sqlite_master WHERE name='vault_meta'").get();
      const version = meta ? this.db.prepare("SELECT value FROM vault_meta WHERE key='schema'").get()?.value : undefined;
      if (meta && version === undefined) throw new StoneError('SCHEMA_VERSION', 'Existing vault has no schema identity; refusing implicit recovery.');
      if (version !== undefined && !['1', '2', '3'].includes(version)) throw new StoneError('SCHEMA_VERSION', 'Unknown vault schema; no downgrade or mutation attempted.');
      const binding = meta ? this.db.prepare("SELECT value FROM vault_meta WHERE key='binding'").get()?.value : undefined;
      if (binding && binding !== json({ owner, domain })) throw new StoneError('DOMAIN_MISMATCH', 'This vault is bound to another owner or runtime domain.');
      if (readOnly) {
        if (!['2', '3'].includes(version) || binding !== json({ owner, domain })) throw new StoneError('SCHEMA_VERSION', 'Read-only recall requires an initialized vault.');
        this.scopeColumns = this._detectScopeColumns();
        this.scope = new ScopeService(this);
        this.projects = new ProjectRegistry(this, { readOnly: true });
        this.historyContent = new HistoryContent(this.db);
        return;
      }
      this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=OFF; PRAGMA journal_size_limit=67108864;');
      // A staging file can only exist when an earlier migration was interrupted before verification.
      // It is never a rollback point, so reclaim it once the vault is known to be past migration.
      if (version !== '1') this._discardStagedSnapshots();
      if (version === '1') {
        // Stage under a name the snapshot pattern cannot match. A process killed mid-VACUUM then
        // leaves an unattributable `.partial` file that is never mistaken for a rollback point,
        // instead of a half-written `pre-schema-2-*.sqlite` that blocks every later erasure forever.
        const id = randomUUID(), backup = join(this.root, `pre-schema-2-${id}.sqlite`), staging = join(this.root, `.pre-schema-2-${id}.partial`);
        try {
          this.db.exec(`VACUUM INTO '${staging.replaceAll("'", "''")}'`); chmodSync(staging, 0o600);
          const snapshot = new DatabaseSync(staging, { readOnly: true });
          try { if (snapshot.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new StoneError('MIGRATION_BACKUP', 'Migration snapshot integrity check failed; source schema retained.'); }
          finally { snapshot.close(); }
          renameSync(staging, backup);
        } catch (error) {
          // Never leave a half-written staging file behind when this attempt fails in-process.
          for (const candidate of [staging, `${staging}-wal`, `${staging}-shm`, `${staging}-journal`]) unlinkSync(candidate, { throwIfNoEntry: false });
          throw error;
        }
        this.migrationBackup = backup;
      }
      this._transaction(() => {
        this.db.exec(`
      CREATE TABLE IF NOT EXISTS vault_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, version INTEGER NOT NULL, kind TEXT NOT NULL,
        status TEXT NOT NULL, mode TEXT NOT NULL, body TEXT NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS records_kind_status_mode ON records(mode,kind,status);
      CREATE INDEX IF NOT EXISTS records_view_mode ON records(mode,json_extract(data,'$.metadata.view'));
      CREATE INDEX IF NOT EXISTS records_outcome_method ON records(mode,json_extract(data,'$.metadata.view'),json_extract(data,'$.metadata.method.id'),json_extract(data,'$.metadata.method.version'));
      CREATE INDEX IF NOT EXISTS records_claim_type ON records(mode,kind,status,json_extract(data,'$.metadata.claimType'));
      CREATE INDEX IF NOT EXISTS records_invalidated_by ON records(json_extract(data,'$.metadata.invalidatedBy'))
        WHERE json_extract(data,'$.metadata.invalidatedBy') IS NOT NULL;
      CREATE INDEX IF NOT EXISTS records_original_actor ON records(mode,kind,json_extract(data,'$.metadata.sourceKind'),json_extract(data,'$.metadata.actor'));
      CREATE INDEX IF NOT EXISTS records_original_session ON records(mode,json_extract(data,'$.metadata.session'),kind,status)
        WHERE json_extract(data,'$.metadata.session') IS NOT NULL;
      CREATE TABLE IF NOT EXISTS record_edges(source_id TEXT NOT NULL,target_id TEXT NOT NULL,type TEXT NOT NULL, PRIMARY KEY(source_id,target_id,type));
      CREATE INDEX IF NOT EXISTS record_edges_incoming ON record_edges(target_id,type);
      CREATE TRIGGER IF NOT EXISTS record_edges_insert AFTER INSERT ON records BEGIN
        INSERT OR REPLACE INTO record_edges(source_id,target_id,type) SELECT NEW.id,json_extract(value,'$.id'),json_extract(value,'$.type')
          FROM json_each(NEW.data,'$.links') WHERE NEW.status NOT IN ('deleted','revoked');
      END;
      CREATE TRIGGER IF NOT EXISTS record_edges_update AFTER UPDATE ON records BEGIN
        DELETE FROM record_edges WHERE source_id=OLD.id;
        INSERT OR REPLACE INTO record_edges(source_id,target_id,type) SELECT NEW.id,json_extract(value,'$.id'),json_extract(value,'$.type')
          FROM json_each(NEW.data,'$.links') WHERE NEW.status NOT IN ('deleted','revoked');
      END;
      CREATE TRIGGER IF NOT EXISTS record_edges_delete AFTER DELETE ON records BEGIN DELETE FROM record_edges WHERE source_id=OLD.id; END;
      CREATE TABLE IF NOT EXISTS propagation_refs (target_id TEXT NOT NULL, dependent_id TEXT NOT NULL,
        PRIMARY KEY(target_id,dependent_id)) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS propagation_refs_dependent ON propagation_refs(dependent_id);
      CREATE TRIGGER IF NOT EXISTS propagation_refs_insert AFTER INSERT ON records
        WHEN NEW.status NOT IN ('deleted','revoked') BEGIN
        INSERT OR IGNORE INTO propagation_refs(target_id,dependent_id) ${propagationReferences('NEW')};
      END;
      CREATE TRIGGER IF NOT EXISTS propagation_refs_update AFTER UPDATE ON records BEGIN
        DELETE FROM propagation_refs WHERE dependent_id=OLD.id;
        INSERT OR IGNORE INTO propagation_refs(target_id,dependent_id)
          SELECT target_id,dependent_id FROM (${propagationReferences('NEW')})
          WHERE NEW.status NOT IN ('deleted','revoked');
      END;
      CREATE TRIGGER IF NOT EXISTS propagation_refs_delete AFTER DELETE ON records BEGIN
        DELETE FROM propagation_refs WHERE dependent_id=OLD.id;
      END;
      CREATE TABLE IF NOT EXISTS revisions (id TEXT NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL,
        PRIMARY KEY(id,version));
      CREATE TABLE IF NOT EXISTS commits (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL,
        version INTEGER NOT NULL, action TEXT NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS commits_identity ON commits(id,version);
      CREATE VIRTUAL TABLE IF NOT EXISTS record_search USING fts5(id UNINDEXED, tokens);
      CREATE TABLE IF NOT EXISTS scope_grants(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS scope_grant_history(id TEXT NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(id,version));
      CREATE TABLE IF NOT EXISTS review_attention(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS maintenance(seq INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS memory_work(binding TEXT NOT NULL, source_id TEXT NOT NULL, version INTEGER NOT NULL,
        hash TEXT NOT NULL, job_id TEXT, state TEXT NOT NULL, next_at INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(binding,source_id));
      CREATE TABLE IF NOT EXISTS memory_scan(binding TEXT NOT NULL, channel TEXT NOT NULL, cursor TEXT NOT NULL, PRIMARY KEY(binding,channel));
      CREATE TABLE IF NOT EXISTS memory_budget(binding TEXT NOT NULL, window TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0,
        reserved_tokens INTEGER NOT NULL DEFAULT 0, reserved_ms INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(binding,window));
        `);
        if (!this.db.prepare("SELECT value FROM vault_meta WHERE key='relation-index-v1'").get()) {
          this.db.exec("INSERT OR REPLACE INTO record_edges(source_id,target_id,type) SELECT r.id,json_extract(j.value,'$.id'),json_extract(j.value,'$.type') FROM records r,json_each(r.data,'$.links') j WHERE r.status NOT IN ('deleted','revoked')");
          this.db.prepare('INSERT INTO vault_meta(key,value) VALUES (?,?)').run('relation-index-v1','1');
        }
        if (version === '1') {
          for (const table of ['records', 'revisions', 'commits']) for (const row of this.db.prepare(`SELECT rowid AS migrationRow,data FROM ${table}`).all()) {
            const record = JSON.parse(row.data);
            if (record.owner !== owner || record.domain !== domain || record.hash !== digest(record.body)
              || !KINDS.includes(record.kind) || !Array.isArray(record.sources) || !Array.isArray(record.dependencies)) throw new StoneError('MIGRATION_INVALID', 'Existing evidence failed migration validation; original schema retained.');
            if (record.metadata?.sourceKind === 'engine-outcome-v1' && record.metadata.conditions && !Array.isArray(record.metadata.conditions)) {
              record.metadata.environmentConditions = record.metadata.conditions; delete record.metadata.conditions;
              this.db.prepare(`UPDATE ${table} SET data=? WHERE rowid=?`).run(json(record), row.migrationRow);
            }
          }
          this.db.prepare('INSERT INTO maintenance(action,at,data) VALUES (?,?,?)').run('schema-1-to-2', now(), json({ backup: this.migrationBackup, checked: ['records', 'revisions', 'commits'] }));
        }
        if (!this.db.prepare("SELECT value FROM vault_meta WHERE key='propagation-refs-v1'").get()) {
          for (const field of ['sources', 'dependencies']) {
            this.db.exec(`INSERT OR IGNORE INTO propagation_refs(target_id,dependent_id)
              SELECT json_extract(ref.value,'$.id'),r.id FROM records r,json_each(r.data,'$.${field}') ref
              WHERE r.status NOT IN ('deleted','revoked') AND json_type(ref.value,'$.id')='text'`);
          }
          this.db.prepare('INSERT INTO vault_meta(key,value) VALUES (?,?)').run('propagation-refs-v1','1');
        }
        this.db.prepare('INSERT OR IGNORE INTO vault_meta(key,value) VALUES (?,?)').run('binding', json({ owner, domain }));
        this.db.prepare('INSERT INTO vault_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run('schema', version === '3' ? '3' : '2');
        this._prepareScopeColumns();
      });
    // The migration is committed, so any staging file from this or an earlier interrupted attempt is
    // dead weight. Reclaim it now instead of waiting for the next open, so the leak window is zero.
    if (version === '1') this._discardStagedSnapshots();
    // SQLite's general secure_delete does not by itself purge old FTS segment entries.
    this.db.exec("INSERT INTO record_search(record_search, rank) VALUES ('secure-delete', 1)");
    this.db.exec("CREATE INDEX IF NOT EXISTS records_kind ON records(kind,mode)");
    this._startScopeBackfill();
      this.scope = new ScopeService(this);
      this.projects = new ProjectRegistry(this);
      this.historyContent = new HistoryContent(this.db);
    } catch (error) { this.db.close(); this.closed = true; throw error; }
  }

  /** Column state is consulted at recall time; an un-migrated or half-migrated vault
   *  always keeps the legacy JSON predicate, so a stopped backfill only costs speed. */
  _detectScopeColumns() {
    const names = new Set(this.db.prepare('PRAGMA table_info(records)').all().map(row => row.name));
    if (!SCOPE_COLUMNS.every(name => names.has(name))) return 'none';
    const marker = this._scopeMarker();
    return marker?.version === SCOPE_BACKFILL_VERSION && marker.status === 'complete' ? 'ready' : 'mixed';
  }

  _scopeMarker() {
    const row = this.db.prepare('SELECT value FROM vault_meta WHERE key=?').get(SCOPE_MARKER_KEY);
    if (!row) return null;
    try { const value = JSON.parse(row.value); return value && typeof value === 'object' ? value : null; } catch { return null; }
  }

  _writeScopeMarker(value) {
    this.db.prepare('INSERT INTO vault_meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .run(SCOPE_MARKER_KEY, json(value));
  }

  _createScopeIndexes() {
    const existing = new Set(this.db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='records'").all().map(row => row.name));
    if (!existing.has('records_scope_chain')) this.db.exec('CREATE INDEX records_scope_chain ON records(scope_level,scope_project,scope_workspace,scope_session)');
    // `records_scope_session` may already name a legacy expression index on this vault;
    // never replace an existing index, use a distinct name for the materialized column.
    if (!existing.has('records_scope_session_column')) this.db.exec('CREATE INDEX records_scope_session_column ON records(scope_session)');
  }

  /** Runs inside the constructor transaction: schema change is atomic with the marker. */
  _prepareScopeColumns() {
    const names = new Set(this.db.prepare('PRAGMA table_info(records)').all().map(row => row.name));
    for (const name of SCOPE_COLUMNS) if (!names.has(name)) this.db.exec(`ALTER TABLE records ADD COLUMN ${name} TEXT`);
    const marker = this._scopeMarker();
    const rows = Number(this.db.prepare('SELECT COUNT(*) AS n FROM records').get().n);
    if (marker?.version === SCOPE_BACKFILL_VERSION && marker.status === 'complete') {
      this.scopeColumns = 'ready';
      this._createScopeIndexes();
      return;
    }
    if (rows === 0) {
      this.scopeColumns = 'ready';
      this._createScopeIndexes();
      this._writeScopeMarker({ version: SCOPE_BACKFILL_VERSION, status: 'complete', at: now(), rows: 0 });
      return;
    }
    this.scopeColumns = 'mixed';
    this._scopeBackfillCursor = Number.isSafeInteger(marker?.cursor) && marker.cursor >= 0 ? marker.cursor : 0;
    this._scopeBackfillRows = Number.isSafeInteger(marker?.rows) && marker.rows >= 0 ? marker.rows : 0;
    this._scopeBackfillStartedAt = marker?.startedAt ?? now();
    this._writeScopeMarker({ version: SCOPE_BACKFILL_VERSION, status: 'running', cursor: this._scopeBackfillCursor,
      rows: this._scopeBackfillRows, startedAt: this._scopeBackfillStartedAt, updatedAt: now() });
  }

  /** One-time, resumable backfill. Batches yield to the event loop and never hold the
   *  vault open; an interrupted run resumes from the stored rowid cursor. */
  _startScopeBackfill() {
    if (this.scopeColumns !== 'mixed' || this.closed) return;
    // A ref'd 0ms timer yields to I/O and wakes libuv immediately. An unref'd
    // setImmediate does not wake the loop while the host is idle, which throttled this
    // loop to the host timer cadence (measured 97.6s vs 12.9s of batch work).
    const wait = () => new Promise(resolve => setTimeout(resolve, 0));
    const retry = () => new Promise(resolve => { const handle = setTimeout(resolve, 500); handle.unref?.(); });
    const task = (async () => {
      // Let the constructor return before the one-time backup and the first batch: the
      // async body would otherwise run synchronously up to the first await.
      await wait();
      try { this._ensureScopeBackup(); } catch (error) { this.scopeBackfillError = error; return; }
      let busy = 0;
      while (!this.closed && this.scopeColumns === 'mixed') {
        try {
          const finished = this._scopeBackfillBatch();
          this.scopeBackfillError = null;
          if (finished) return;
          busy = 0;
        } catch (error) {
          if (/locked|busy/iu.test(String(error?.message ?? '')) && ++busy <= 20) { await retry(); continue; }
          this.scopeBackfillError = error; return;
        }
        await wait();
      }
    })();
    this.scopeBackfill = task;
    task.catch(() => {});
  }

  /** A rollback point is created before the first row is rewritten. It is a plain
   *  snapshot, so restoring it (plus reverting the code) is a complete rollback. */
  _ensureScopeBackup() {
    if (this.scopeBackupPath) return this.scopeBackupPath;
    if (process.env.STONE_SCOPE_BACKUP === '0') return null;
    const target = join(this.root, SCOPE_BACKUP_NAME);
    if (existsSync(target)) { this.scopeBackupPath = target; return target; }
    const staging = join(this.root, `.scope-columns-backup-${randomUUID()}.partial`);
    try {
      this.db.exec(`VACUUM INTO '${staging.replaceAll("'", "''")}'`);
      chmodSync(staging, 0o600);
      const snapshot = new DatabaseSync(staging, { readOnly: true });
      try { if (snapshot.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new StoneError('MIGRATION_BACKUP', 'Scope column backup integrity check failed.'); }
      finally { snapshot.close(); }
      try { renameSync(staging, target); }
      catch (error) { if (!existsSync(target)) throw error; unlinkSync(staging, { throwIfNoEntry: false }); }
    } catch (error) {
      for (const candidate of [staging, `${staging}-wal`, `${staging}-shm`, `${staging}-journal`]) unlinkSync(candidate, { throwIfNoEntry: false });
      throw error instanceof StoneError ? error : new StoneError('MIGRATION_BACKUP', `Scope column migration backup failed: ${error?.message ?? error}`);
    }
    this.scopeBackupPath = target;
    return target;
  }

  _scopeBackfillBatch() {
    const rows = this.db.prepare('SELECT rowid AS rid FROM records WHERE rowid>? ORDER BY rowid LIMIT ?').all(this._scopeBackfillCursor, SCOPE_BACKFILL_BATCH);
    if (!rows.length) { this._finishScopeBackfill(); return true; }
    const last = Number(rows[rows.length - 1].rid);
    this._transaction(() => {
      this.db.prepare(`UPDATE records SET scope_level=json_extract(data,'$.scope.level'),scope_project=json_extract(data,'$.scope.project'),
        scope_workspace=json_extract(data,'$.scope.workspace'),scope_session=json_extract(data,'$.scope.session')
        WHERE rowid>? AND rowid<=?`).run(this._scopeBackfillCursor, last);
      this._scopeBackfillRows += rows.length;
      this._writeScopeMarker({ version: SCOPE_BACKFILL_VERSION, status: 'running', cursor: last,
        rows: this._scopeBackfillRows, startedAt: this._scopeBackfillStartedAt, updatedAt: now() });
    });
    this._scopeBackfillCursor = last;
    if (rows.length < SCOPE_BACKFILL_BATCH) { this._finishScopeBackfill(); return true; }
    return false;
  }

  _finishScopeBackfill() {
    this._transaction(() => {
      this._createScopeIndexes();
      this._writeScopeMarker({ version: SCOPE_BACKFILL_VERSION, status: 'complete', at: now(), rows: this._scopeBackfillRows });
    });
    this.scopeColumns = 'ready';
  }

  _transaction(fn) {
    if (this.closed) throw new StoneError('CLOSED', 'Vault is closed.');
    this.db.exec('BEGIN IMMEDIATE'); this.inTransaction = true;
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (error) { try { this.db.exec('ROLLBACK'); } catch {} throw error; }
    finally { this.inTransaction = false; }
  }

  _snapshot(fn) {
    if (this.closed) throw new StoneError('CLOSED', 'Vault is closed.');
    // A read-only worker must not hold a snapshot for the lifetime of a pack
    // query: a long read transaction prevents every WAL checkpoint.
    if (this.readOnly) return fn();
    if (this.inTransaction) return fn();
    this.db.exec('BEGIN'); this.inTransaction = true;
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (error) { try { this.db.exec('ROLLBACK'); } catch {} throw error; }
    finally { this.inTransaction = false; }
  }

  /** Parse rows one at a time; `.all()` kept both every string and every object alive. */
  _parsed(sql, ...args) {
    const out = [];
    for (const row of this.db.prepare(sql).iterate(...args)) out.push(JSON.parse(this.historyContent.read(row)));
    return out;
  }

  *_currentRows(sql, ...args) {
    for (const row of this.db.prepare(sql).iterate(...args)) yield this.historyContent.readRecord(row);
  }

  _historyRows() {
    // `commits` is the authoritative history and a strict superset of `revisions`,
    // so it is read first. `records` stays as the second pass: a commit that went
    // missing must not take the current version down with it.
    const out = new Map();
    for (const row of this.db.prepare(this.historyContent.select()).iterate()) {
      const value = JSON.parse(this.historyContent.read(row)); out.set(`${value.id}@${value.version}`, value);
    }
    for (const row of this.db.prepare('SELECT data FROM records').iterate()) {
      const value = this.historyContent.readRecord(row); const key = `${value.id}@${value.version}`;
      if (!out.has(key)) out.set(key, value);
    }
    return [...out.values()];
  }

  _assert(access) { if (this.closed) throw new StoneError('CLOSED', 'Vault is closed.'); checkIdentity(access, this.owner, this.domain); }
  _permits(record, access) {
    // Direct scope matches require no grants. Never trust caller-supplied grants.
    const { owner, domain, mode, project, workspace, session, task } = access;
    return permits(record, { owner, domain, mode, project, workspace, session, task }, this.owner, this.domain)
      || permits(record, this.scope.resolve(access), this.owner, this.domain);
  }
  #currentRecord;
  #historicalRecord;
  #legacyRecord;
  #normalizing;
  #decoded;
  // Only reuse decoding, never an authorization result. Match SQLite's exact
  // current JSON on every read. Packed rows must verify their external content.
  beginDecoding() {
    const pool = { rows:new Map(), digests:new WeakMap(), bytes:0 };
    this.#decoded = pool;
    return () => { if (this.#decoded === pool) this.#decoded = undefined; };
  }
  _decodeOriginal(row) {
    const pool = this.#decoded;
    if (!pool || !row || this.historyContent.current || row.data.length < 512) return this.historyContent.readRecord(row);
    const item = pool.rows.get(row.data);
    if (item) return item;
    const value = this.historyContent.readRecord(row);
    if (value.kind === 'E' && pool.bytes + row.data.length < 8 * 1024 * 1024) {
      pool.rows.set(row.data,value);
      pool.bytes += row.data.length;
    }
    return value;
  }
  _bodyDigest(record) {
    const pool = this.#decoded;
    if (!pool || record.kind !== 'E') return digest(record.body);
    const entry = pool.digests.get(record);
    if (entry?.body === record.body) return entry.hash;
    const hash = digest(record.body);
    pool.digests.set(record,{body:record.body,hash});
    return hash;
  }
  _raw(id, version, currentRecord) {
    const cache = this.#normalizing;
    if (!cache) return this._loadRaw(id, version, currentRecord);
    if (!cache.has(id)) cache.set(id, new Map());
    const versions = cache.get(id);
    if (!versions.has(version)) versions.set(version, this._loadRaw(id, version, currentRecord));
    return versions.get(version);
  }
  _loadRaw(id, version, currentRecord) {
    const current = this.#currentRecord ??= this.db.prepare('SELECT data FROM records WHERE id=?');
    if (version === undefined) {
      const row = current.get(id);
      return this._decodeOriginal(row);
    }
    // Every version lives once, in `commits`. `revisions` used to hold a second
    // copy of each superseded version, which measured 613 MB of a 2.9 GB vault;
    // `(id,version)` is unique there and no version exists only in `revisions`.
    const historical = this.#historicalRecord ??= this.db.prepare('SELECT seq AS contentSeq,data FROM commits WHERE id=? AND version=? LIMIT 1');
    const row = historical.get(id, version);
    if (row) return this.historyContent.active || this.historyContent.current
      ? JSON.parse(this.historyContent.read(row)) : this._decodeOriginal(row);
    // New records no longer duplicate their current version into revisions.
    // The authoritative current row remains readable through the fallback.
    if (currentRecord?.version === version) return currentRecord;
    const latest = current.get(id);
    if (latest) { const value = this.historyContent.readRecord(latest); if (value.version === version) return value; }
    const legacy = (this.#legacyRecord ??= this.db.prepare('SELECT data FROM revisions WHERE id=? AND version=?')).get(id, version);
    if (legacy) return JSON.parse(legacy.data);
    return null;
  }

  _authorize(id, access) {
    this._assert(access);
    const record = this._raw(id);
    if (!record || !this._permits(record, access) || record.status === 'deleted') {
      throw new StoneError('NOT_FOUND', 'Record is not available in this scope.');
    }
    return record;
  }

  _authorizeWrite(id, access) {
    const record = this._authorize(id, access);
    validateScope(record.scope, access);
    return record;
  }

  _checkVersion(record, expectedVersion) {
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion !== record.version) {
      throw new StoneError('VERSION_CONFLICT', 'The record changed; read its latest version before retrying.');
    }
  }

  _normalize(input, access, previous) {
    if (!this.inTransaction || input?.kind !== 'STATE') return this._normalizeRecord(input, access, previous);
    const outer = this.#normalizing;
    this.#normalizing = new Map();
    try { return this._normalizeRecord(input, access, previous); }
    finally { this.#normalizing = outer; }
  }
  _normalizeRecord(input, access, previous) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new StoneError('INVALID_INPUT', 'A record object is required.');
    if (!KINDS.includes(input.kind)) throw new StoneError('INVALID_INPUT', 'Unknown record kind.');
    if (!hasText(input.title) || input.title.length > 500 || !hasText(input.body) || Buffer.byteLength(input.body) > MAX_BODY) {
      throw new StoneError('INVALID_INPUT', 'Record title and body are required and must fit the size limits.');
    }
    if (input.id !== undefined && (!hasText(input.id) || input.id.length > 200 || /[\x00-\x1f]/.test(input.id))) throw new StoneError('INVALID_INPUT', 'Invalid record id.');
    const mode = input.mode ?? access.mode ?? 'real';
    if (!MODES.includes(mode) || mode !== (access.mode ?? 'real')) throw new StoneError('ACCESS_DENIED', 'Cannot write records in another execution mode.');
    const timestamp = now();
    const times = clone(input.times ?? {});
    for (const field of ['spoken', 'event', 'validFrom', 'validTo']) {
      if (times[field] !== undefined && (!hasText(times[field]) || !Number.isFinite(Date.parse(times[field])))) {
        throw new StoneError('INVALID_INPUT', `Invalid ${field} time.`);
      }
    }
    times.spoken ??= previous?.times?.spoken ?? timestamp;
    if (input.kind === 'E' && (times.event === undefined && !previous?.times?.event
      || previous?.times?.eventEstimated === true && (times.event === undefined || times.event === previous.times.event))) {
      times.eventEstimated = true;
    } else {
      delete times.eventEstimated;
    }
    times.event ??= previous?.times?.event ?? timestamp;
    times.validFrom ??= previous?.times?.validFrom ?? times.event;
    times.revised = timestamp;
    if (times.validTo && Date.parse(times.validTo) <= Date.parse(times.validFrom)) throw new StoneError('INVALID_INPUT', 'validTo must follow validFrom.');
    const record = {
      id: previous?.id ?? input.id ?? `stone-${randomUUID()}`, version: (previous?.version ?? 0) + 1,
      owner: this.owner, domain: this.domain, kind: input.kind, title: input.title, body: input.body,
      hash: digest(input.body), scope: validateScope(input.scope, access), subject: input.subject ?? null,
      times, environment: clone(input.environment ?? {}), sources: [], dependencies: [], supportGroups: [],
      links: clone(input.links ?? []), metadata: clone(input.metadata ?? {}), mode,
      status: input.status ?? (input.kind === 'E' ? 'active' : 'candidate'),
      createdAt: previous?.createdAt ?? timestamp, updatedAt: timestamp,
    };
    checkConditions(record.metadata.conditions ?? [], {});
    if (times.sequence !== undefined && (!Number.isSafeInteger(times.sequence) || times.sequence < 0)) throw new StoneError('INVALID_INPUT', 'Session sequence must be a nonnegative integer.');
    if (record.metadata.retention !== undefined) {
      const retention = record.metadata.retention;
      if (!retention || typeof retention !== 'object' || Object.keys(retention).some(key => !['expiresAt', 'hold'].includes(key))
        || retention.expiresAt !== undefined && !Number.isFinite(Date.parse(retention.expiresAt))
        || retention.hold !== undefined && typeof retention.hold !== 'boolean') throw new StoneError('INVALID_INPUT', 'Invalid retention policy.');
    }
    if (!Array.isArray(record.links) || record.links.length > 100) throw new StoneError('INVALID_INPUT', 'Relations must be a bounded array.');
    record.links = record.links.map(link => {
      if (link?.relation && !link.type && ['branch-of', 'merged-from', 'continuation-of'].includes(link.relation)) link = { ...link, type: link.relation };
      if (!link || typeof link !== 'object' || !['association', 'refutes', 'alternative', 'condition', 'branch-of', 'merged-from', 'continuation-of'].includes(link.type)
        || !hasText(link.id) || link.id === record.id || Object.keys(link).some(key => !['id', 'version', 'type', 'reason', 'relation'].includes(key))
        || link.reason !== undefined && !hasText(link.reason)) throw new StoneError('INVALID_INPUT', 'Invalid typed relation; support belongs in sources/supportGroups.');
      const target = this._authorize(link.id, access);
      const version = link.version ?? target.version;
      if (!Number.isSafeInteger(version) || !this._raw(target.id, version)) throw new StoneError('INVALID_INPUT', 'Relation version is unavailable.');
      return { id: target.id, version, type: link.type, ...(link.reason ? { reason: link.reason } : {}) };
    });
    if (!['candidate', 'active', 'review', 'revoked'].includes(record.status)) throw new StoneError('INVALID_INPUT', 'Invalid record status.');
    if (previous && (record.kind !== previous.kind || record.mode !== previous.mode || json(record.scope) !== json(previous.scope))) {
      throw new StoneError('INVALID_INPUT', 'Kind, mode and scope are immutable; create a separate referenced record.');
    }
    for (const source of input.sources ?? []) {
      if (!source || !hasText(source.id) || source.id === record.id) throw new StoneError('INVALID_INPUT', 'Invalid or cyclic source.');
      const current = this._authorize(source.id, access);
      const version = source.version ?? current.version;
      const origin = this._raw(source.id, version);
      if (!origin || origin.status === 'deleted') throw new StoneError('INVALID_INPUT', 'Source version is unavailable.');
      const ref = { id: source.id, version };
      if (source.quote !== undefined) {
        if (!hasText(source.quote)) throw new StoneError('INVALID_INPUT', 'Source quote must be nonempty.');
        const start = source.start ?? origin.body.indexOf(source.quote);
        const end = source.end ?? start + source.quote.length;
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || origin.body.slice(start, end) !== source.quote) {
          throw new StoneError('SOURCE_MISMATCH', 'The quoted text does not match the stated source location.');
        }
        if (source.start === undefined && origin.body.indexOf(source.quote, start + 1) !== -1) throw new StoneError('SOURCE_AMBIGUOUS', 'Repeated quote needs an explicit start and end.');
        Object.assign(ref, { quote: source.quote, start, end });
      } else if (source.start !== undefined || source.end !== undefined) {
        throw new StoneError('INVALID_INPUT', 'Source offsets require an exact quote.');
      }
      if (!record.sources.some(value => value.id === ref.id && value.version === ref.version && value.start === ref.start)) record.sources.push(ref);
    }
    for (const dependency of input.dependencies ?? []) {
      if (!dependency || !hasText(dependency.id) || dependency.id === record.id) throw new StoneError('INVALID_INPUT', 'Invalid dependency.');
      const source = this._authorize(dependency.id, access);
      const version = dependency.version ?? source.version;
      if (!this._raw(source.id, version)) throw new StoneError('INVALID_INPUT', 'Dependency version is unavailable.');
      if (!record.dependencies.some(value => value.id === source.id)) record.dependencies.push({ id: source.id, version });
    }
    // A later revision must not create a new path back to its own identity.
    const queue = [...record.sources, ...record.dependencies].map(ref => ref.id);
    const visited = new Set();
    while (queue.length) {
      const id = queue.shift();
      if (id === record.id) throw new StoneError('DEPENDENCY_CYCLE', 'Evidence and dependency relations must be acyclic.');
      if (visited.has(id)) continue; visited.add(id);
      const ancestor = this._raw(id);
      if (ancestor) queue.push(...ancestor.sources.map(ref => ref.id), ...ancestor.dependencies.map(ref => ref.id));
    }
    const sourceIds = new Set(record.sources.map(value => value.id));
    for (const group of input.supportGroups ?? []) {
      if (!hasItems(group) || group.some(id => !sourceIds.has(id))) throw new StoneError('INVALID_INPUT', 'Support groups must reference declared sources.');
      record.supportGroups.push([...new Set(group)]);
    }
    if (record.status === 'active') {
      const failures = this._activationFailures(record, access);
      if (failures.length) { record.status = 'candidate'; record.metadata.activationBlocked = failures; }
      else {
        delete record.metadata.activationBlocked;
        delete record.metadata.reviewReason;
        delete record.metadata.invalidatedBy;
      }
    }
    return record;
  }

  _activationFailures(record, access) {
    if (record.kind === 'E') return [];
    const failures = [];
    const metadata = record.metadata;
    if (metadata.checkedBy === 'evidence-maintainer-v1') {
      const proof = metadata.machineReview, receipt = proof?.receiptId && this._raw(proof.receiptId);
      let patch; try { patch = receipt && JSON.parse(receipt.body); } catch {}
      if (!proof || proof.bodyHash !== record.hash || proof.policy !== 'evidence-maintainer-v1'
        || receipt?.metadata?.view !== 'memory-patch' || !this._permits(receipt, access)
        || patch?.target?.id !== record.id || patch?.target?.hash !== record.hash || !['staged', 'committed'].includes(patch?.state)) failures.push('Machine attestation requires a matching trusted staged/committed patch.');
    }
    if (!record.sources.length) failures.push('No source evidence.');
    const healthy = record.sources.filter(ref => {
      const value = this._evaluate(ref.id, access, {}, new Set());
      return value && value.status === 'verified' && value.record.version === ref.version;
    });
    if (!healthy.length) failures.push('No current, readable source.');
    if (record.supportGroups.length && !record.supportGroups.some(group => group.every(id => healthy.some(ref => ref.id === id)))) failures.push('No complete current support group.');
    if (!hasText(metadata.checkedBy) || !hasText(metadata.checkedAt) || !Number.isFinite(Date.parse(metadata.checkedAt))) failures.push('Missing explicit review attestation.');
    if (record.kind === 'STATE') {
      if (!hasText(metadata.goal) || !Array.isArray(metadata.steps)) failures.push('State requires a goal and execution steps.');
    }
    if (record.kind === 'CLAIM') {
      if (!['preference', 'rule', 'fact', 'report', 'inference', 'setting', 'interpretation'].includes(metadata.claimType)) failures.push('Claim type is required.');
      if (metadata.claimType === 'fact' && metadata.verification?.outcome !== 'passed') failures.push('Facts need a named verification outcome.');
      if (metadata.claimType === 'preference' && (!hasText(metadata.preferenceKey) || metadata.preferenceKey.length > 200)) failures.push('Preferences need an explicit reviewed preferenceKey before becoming a current default.');
      if (!record.subject) failures.push('Claim subject is required.');
      if (metadata.memoryRule) {
        const validation = metadata.ruleValidation;
        const signature = digest(json({ body: record.body, rule: metadata.memoryRule }));
        const evidence = validation?.evidenceId && healthy.some(ref => ref.id === validation.evidenceId) ? this._raw(validation.evidenceId) : null;
        if (!validation || validation.outcome !== 'passed' || validation.ruleHash !== signature
          || !evidence || evidence.metadata.ruleValidation?.ruleHash !== signature || evidence.metadata.ruleValidation?.outcome !== 'passed'
          || evidence.metadata.ruleValidation?.negativeCases < 1 || evidence.metadata.ruleValidation?.regressionCases < 1) failures.push('Memory processing rules need current, version-bound positive/negative/regression validation.');
      }
    }
    if (record.kind === 'METHOD' || record.kind === 'FLOW') {
      const contract = metadata.contract;
      const userConvention = record.kind === 'FLOW' && record.subject === 'user' && metadata.explicitConvention === true
        && healthy.length === record.sources.length && healthy.every(ref => {
          const source = this._raw(ref.id);
          return source?.kind === 'E' && source.metadata?.actor === 'user'
            && (source.metadata.sourceKind === 'host-visible-event' && source.metadata.eventType === 'user/message'
              || source.metadata.sourceKind === 'personal-convention-excerpt-v1')
            && source.body.includes(record.body);
        });
      const contractComplete = !!contract && hasItems(contract.steps) && Array.isArray(contract.prerequisites)
        && typeof contract.expected === 'string' && Array.isArray(contract.failureBoundaries);
      if (userConvention) {
        // A user convention must never claim an ORDER of steps the user did not state.
        // This gate used to run only for contracts with an EMPTY field, so a
        // complete-looking contract carrying invented placeholder steps (A-F and
        // similar) was admitted as an active convention. The order check is therefore
        // unconditional for user conventions. Individual spans stay advisory: derived
        // and paraphrased items are legitimate, and rejecting them would discard the
        // user's real convention. Only the sequence must be traceable to the original.
        if (!contractComplete) failures.push('Incomplete user workflow contract.');
        else {
          let offset = -1;
          for (const step of contract.steps) {
            const title = typeof step === 'string' ? step : step?.title;
            if (!hasText(title)) { failures.push('User workflow contract contains an unsupported step.'); break; }
            const next = record.body.indexOf(title, offset + 1);
            if (next < 0) { failures.push('User workflow steps changed order or are not traceable to the user original.'); break; }
            offset = next;
          }
        }
      } else if (!contractComplete || !hasItems(contract.prerequisites) || !hasText(contract.expected) || !hasItems(contract.failureBoundaries)) failures.push('Incomplete reusable contract.');
      if (record.kind === 'METHOD' && (metadata.validation?.outcome !== 'passed' || !healthy.some(ref => ref.id === metadata.validation?.evidenceId))) failures.push('Methods require a passed validation tied to readable current evidence.');
      if (record.kind === 'FLOW' && metadata.explicitConvention !== true) failures.push('A repeated pattern does not establish an explicit convention.');
    }
    for (const dependency of record.dependencies) {
      const value = this._evaluate(dependency.id, access, {}, new Set());
      if (!value || value.status !== 'verified' || value.record.version !== dependency.version) failures.push('Dependency needs review.');
    }
    return failures;
  }

  _materialize(record, data = json(record)) {
    const scope = record.scope ?? {};
    const [body, stored] = this.historyContent.recordColumns(record.id, record.body, data);
    (this.writeCurrent ??= this.db.prepare(`INSERT INTO records(id,version,kind,status,mode,body,data,scope_level,scope_project,scope_workspace,scope_session) VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET version=excluded.version,kind=excluded.kind,status=excluded.status,mode=excluded.mode,body=excluded.body,data=excluded.data,
        scope_level=excluded.scope_level,scope_project=excluded.scope_project,scope_workspace=excluded.scope_workspace,scope_session=excluded.scope_session`))
      .run(record.id, record.version, record.kind, record.status, record.mode, body, stored,
        scope.level ?? null, scope.project ?? null, scope.workspace ?? null, scope.session ?? null);
  }

  _save(record, action) {
    const data = json(record);
    this._materialize(record, data);
    // The superseded version is already in `commits`, written on the save that
    // created it. Writing a second copy into `revisions` was the vault's largest
    // duplicated payload, so `records` now holds the current version and `commits`
    // holds every version.
    const commit = (this.writeCommit ??= this.db.prepare('INSERT INTO commits(id,version,action,at,data) VALUES (?,?,?,?,?)')).run(record.id, record.version, action, now(), data);
    if (this.historyContent.active) this.historyContent.pack(commit.lastInsertRowid, data);
    (this.deleteSearch ??= this.db.prepare('DELETE FROM record_search WHERE id=?')).run(record.id);
    if (!['revoked', 'deleted'].includes(record.status)) (this.writeSearch ??= this.db.prepare('INSERT INTO record_search(id,tokens) VALUES (?,?)')).run(record.id, tokens(`${record.title} ${record.body}`).join(' '));
  }

  put(input, access) {
    this._assert(access);
    return this._transaction(() => this._put(input, access));
  }

  /** Trusted compound writes share the ordinary authorization and idempotency contract. */
  _put(input, access) {
    this._assert(access);
    if (!this.inTransaction) throw new Error('Compound put requires a transaction');
      if (input?.id && this._raw(input.id)) {
        const previous = this._authorize(input.id, access);
        // Capture retries are idempotent only for identical immutable archive content and location.
        if (previous.kind === 'E' && input.kind === 'E' && previous.body === input.body
          && previous.title === input.title && previous.subject === (input.subject ?? null)
          && json(previous.scope) === json(input.scope)
          && (json(previous.environment) === json(input.environment ?? {})
            || previous.metadata.sourceKind === 'host-history-import' && input.metadata?.sourceKind === 'host-visible-event')
          && json(previous.metadata.origin ?? null) === json(input.metadata?.origin ?? null)) return previous;
        throw new StoneError('ALREADY_EXISTS', 'Use optimistic revision to change an existing record.');
      }
      const record = this._normalize(input, access);
      this._save(record, 'create'); return { ...clone({ ...record, body: null }), body: record.body };
  }

  revise(id, expectedVersion, patch, access) {
    this._assert(access);
    return this._transaction(() => {
      const previous = this._authorizeWrite(id, access); this._checkVersion(previous, expectedVersion);
      const record = this._normalize({ ...previous, ...patch, id }, access, previous);
      this._save(record, 'revise'); this._propagate(id, 'Source revised.');
      return clone(record);
    });
  }

  retract(id, expectedVersion, reason, access) {
    if (!hasText(reason)) throw new StoneError('INVALID_INPUT', 'A retraction reason is required.');
    this._assert(access);
    return this._transaction(() => {
      const previous = this._authorizeWrite(id, access); this._checkVersion(previous, expectedVersion);
      const record = { ...previous, version: previous.version + 1, status: 'revoked', updatedAt: now(),
        times: { ...previous.times, revised: now() }, metadata: { ...previous.metadata, retractionReason: reason } };
      this._save(record, 'retract'); this._propagate(id, reason); return clone(record);
    });
  }

  _hasHealthySupport(record, changedId) {
    if (!record.supportGroups.length) return false;
    return record.supportGroups.some(group => group.every(id => {
      if (id === changedId) return false;
      const source = this._raw(id);
      const ref = record.sources.find(value => value.id === id);
      return source && source.status === 'active' && ref && source.version === ref.version;
    }));
  }

  _propagate(changedId, reason) {
    const queue = [changedId], visited = new Set();
    // Read only indexed dependents. Finish each small batch before writing to the same tables.
    const dependents = this.db.prepare(`SELECT r.rowid AS position,r.id FROM propagation_refs p
      CROSS JOIN records r ON r.id=p.dependent_id
      WHERE p.target_id=? AND r.rowid>? ORDER BY r.rowid LIMIT 32`);
    for (const sourceId of queue) {
      if (visited.has(sourceId)) continue;
      visited.add(sourceId);
      const sourceVersion = this._raw(sourceId)?.version;
      let position = 0;
      for (;;) {
        const rows = dependents.all(sourceId, position);
        for (const row of rows) {
          if (row.id === changedId || visited.has(row.id)) continue;
          const record = this._raw(row.id);
          if (!record || ['revoked', 'deleted'].includes(record.status)) continue;
          const hard = record.dependencies.some(ref => ref.id === sourceId && sourceVersion !== ref.version);
          const supporting = record.sources.some(ref => ref.id === sourceId);
          if (!hard && (!supporting || this._hasHealthySupport(record, sourceId))) continue;
          if (!hard && record.supportGroups.length === 0 && record.kind === 'E') continue;
          const update = { ...record, version: record.version + 1, status: 'review', updatedAt: now(),
            times: { ...record.times, revised: now() }, metadata: { ...record.metadata, reviewReason: reason, invalidatedBy: sourceId } };
          this._save(update, 'invalidate'); queue.push(record.id);
        }
        if (rows.length < 32) break;
        position = rows.at(-1).position;
      }
    }
  }

  _evaluate(id, access, options, path, budget = { remaining: 4096 }, snapshot) {
    if (--budget.remaining < 0) throw new StoneError('EVIDENCE_BUDGET', 'Evidence graph exceeds the bounded read budget; split the request.');
    const raw = snapshot?.raw ?? ((id, version) => this._raw(id, version));
    const current = raw(id);
    if (!current || current.status === 'deleted' || !this._permits(current, access)) return null;
    if (path.has(id) || path.size > 40) return { record: current, status: 'insufficient', reasons: ['Cyclic or excessive evidence chain.'], sources: [] };
    const record = options.version === undefined ? current : raw(id, options.version);
    if (!record || record.status === 'deleted' || !this._permits(record, access)) return null;
    path = new Set([...path, id]);
    const reasons = []; let status = 'verified';
    const mark = (next, reason) => { if (next === 'insufficient' || status === 'verified') status = next; reasons.push(reason); };
    if (record.hash !== (snapshot ? snapshot.digest(record) : this._bodyDigest(record))) mark('insufficient', 'Content hash mismatch.');
    if (current.status === 'revoked') mark('insufficient', 'Record was revoked.');
    if (record.status === 'candidate') mark('insufficient', 'Candidate has not passed activation checks.');
    if (current.status === 'review' || record.status === 'review') mark('historical', 'Dependencies or evidence require review.');
    if (current.version !== record.version) mark('historical', 'A historical record version was requested.');
    if (options.subject !== undefined && options.subject !== record.subject) mark('insufficient', 'Subject does not match.');
    const at = options.at === undefined ? Date.now() : Date.parse(options.at);
    if (!Number.isFinite(at)) throw new StoneError('INVALID_INPUT', 'Invalid evaluation time.');
    if (Date.parse(record.times.validFrom) > at || record.times.validTo && Date.parse(record.times.validTo) <= at) mark('historical', 'Record is outside its validity interval.');
    for (const reason of compareEnvironment(record.environment, options.environment ?? access.environment)) mark('historical', reason);
    for (const reason of checkConditions(record.metadata.conditions ?? [], { ...access, environment: options.environment ?? access.environment })) mark('historical', reason);
    const sources = []; const evaluations = new Map();
    for (const ref of record.sources) {
      const source = this._evaluate(ref.id, access, { version: ref.version }, path, budget, snapshot);
      // A broad summary cannot leak the contents of an inaccessible narrow source.
      if (!source) return null;
      const latest = raw(ref.id);
      let sourceStatus = source.status;
      if (latest?.version !== ref.version && sourceStatus === 'verified') sourceStatus = 'historical';
      if (ref.quote !== undefined && source.record.body.slice(ref.start, ref.end) !== ref.quote) sourceStatus = 'insufficient';
      evaluations.set(ref.id, sourceStatus);
      sources.push({ ...ref, hash: source.record.hash, status: sourceStatus, rootIds: source.record.kind === 'E'
        ? [`content:${source.record.hash}`] : source.sources.flatMap(value => value.rootIds ?? []) });
    }
    const hasSupport = record.supportGroups.length > 0;
    const healthySupport = hasSupport && record.supportGroups.some(group => group.every(id => evaluations.get(id) === 'verified'));
    if (hasSupport && !healthySupport) mark('insufficient', 'No complete current support group.');
    if (!hasSupport) for (const source of sources) {
      if (source.status !== 'verified') mark(source.status, 'Source is unavailable, changed, or outside current conditions.');
    }
    for (const ref of record.dependencies) {
      const dependency = this._evaluate(ref.id, access, {}, path, budget, snapshot);
      if (!dependency) return null;
      if (dependency.status !== 'verified' || dependency.record.version !== ref.version) mark('historical', 'Required dependency changed or needs review.');
    }
    for (const link of record.links ?? []) if (link.type === 'refutes') {
      const counter = raw(link.id);
      if (counter && this._permits(counter, access) && counter.status === 'active' && counter.version === link.version) mark('insufficient', 'Recorded counterevidence requires explicit conflict resolution.');
    }
    if (record.kind === 'E' && status === 'verified') reasons.push('Verified archive identity and content; this does not establish objective truth.');
    if (record.kind !== 'E' && status === 'verified') reasons.push('Source integrity and recorded review attestation checked; semantic truth is not automatically proven.');
    const visible = path.size === 1 ? { ...clone({ ...record, body: null }), body: record.body } : record;
    if (path.size === 1) visible.links = (visible.links ?? []).filter(link => { const target = raw(link.id); return target && this._permits(target, access) && target.status !== 'deleted'; });
    return { record: visible, status, reasons: [...new Set(reasons)], sources,
      rootEvidenceCount: new Set(sources.flatMap(value => value.rootIds ?? [])).size };
  }

  read(id, access, options = {}) {
    this._assert(access);
    if (!hasText(id)) throw new StoneError('INVALID_INPUT', 'Record id is required.');
    return this._snapshot(() => this._evaluate(id, access, options, new Set()));
  }

  /** A synchronous, read-only validation pass. Never retain rows between snapshots. */
  _withEvidenceReader(access, fn) {
    this._assert(access);
    return this._snapshot(() => {
      const rows = new Map(), hashes = new WeakMap();
      const snapshot = {
        raw: (id, version) => {
          if (!rows.has(id)) rows.set(id, new Map());
          const versions = rows.get(id);
          if (!versions.has(version)) versions.set(version, this._raw(id, version, versions.get(undefined)));
          return versions.get(version);
        },
        digest: record => {
          if (!hashes.has(record)) hashes.set(record, this._bodyDigest(record));
          return hashes.get(record);
        },
      };
      try { return fn(id => this._evaluate(id, access, {}, new Set(), undefined, snapshot)); }
      finally { rows.clear(); }
    });
  }

  search(query, access, options = {}) {
    this._assert(access);
    return this._snapshot(() => this._search(query, access, options));
  }

  /** SQL preselection never grants access; every returned row is re-checked by _evaluate.
   *  With `columns`, materialized scope columns replace the per-row JSON parse. Rows whose
   *  columns are still NULL (un-migrated vault, interrupted backfill, or a direct SQL
   *  insert) keep the legacy JSON branch, so preselection stays a superset of authorized
   *  rows. The optional `superset` is an index-only rowid set used to bound window scans. */
  _scopeFilter(access, { columns = false } = {}) {
    const resolved = this.scope.resolve(access);
    const levels = { global: [], project: ['project'], workspace: ['project','workspace'], session: ['project','workspace','session'], task: ['project','workspace','task'] };
    const granted = resolved[AUTHORIZED_GRANTS] ?? [];
    const build = value => {
      const branches = [], params = [];
      for (const [level, axes] of Object.entries(levels)) {
        const matches = [];
        const own = axes.map(axis => { params.push(access[axis] ?? null); return `${value(axis)}=?`; });
        matches.push(own.length ? `(${own.join(' AND ')})` : '1');
        for (const grant of granted) {
          if (!axes.length) continue;
          const clauses = axes.map(axis => { params.push(access[axis] ?? null, grant.source[axis] ?? null); return `(${value(axis)}=? OR ${value(axis)}=?)`; });
          params.push(grant.source.project); clauses.push(`${value('project')}=?`);
          if (level !== 'project') { params.push(grant.source.workspace ?? null); clauses.push(`${value('workspace')}=?`); }
          matches.push(`(${clauses.join(' AND ')})`);
        }
        branches.push(`(${value('level')}='${level}' AND (${matches.join(' OR ')}))`);
      }
      return { sql: `(${branches.join(' OR ')})`, params };
    };
    const json = build(axis => `json_extract(r.data,'$.scope.${axis}')`);
    if (!columns || this.scopeColumns === 'none') return json;
    const materialized = build(axis => axis === 'task' ? `json_extract(r.data,'$.scope.task')` : `r.scope_${axis}`);
    const arms = [], armParams = [];
    for (const [level, axes] of Object.entries(levels)) {
      const arm = [`scope_level='${level}'`];
      for (const axis of axes) {
        if (axis === 'task') continue;
        const values = [access[axis] ?? null, ...granted.map(grant => grant.source[axis] ?? null)];
        arm.push(`scope_${axis} IN (${values.map(() => '?').join(',')})`); armParams.push(...values);
      }
      arms.push(`SELECT rowid FROM records WHERE ${arm.join(' AND ')}`);
    }
    arms.push('SELECT rowid FROM records WHERE scope_level IS NULL');
    return {
      sql: `(${materialized.sql} OR (r.scope_level IS NULL AND ${json.sql}))`,
      params: [...materialized.params, ...json.params],
      superset: { sql: arms.join(' UNION '), params: armParams },
    };
  }

  /** SQL preselection never grants access; every returned row still passes _evaluate. */
  _filters(options = {}, alias = 'r') {
    const clauses = [`${alias}.status != 'deleted'`], params = [];
    const field = name => `${alias}.${name}`;
    const metadata = key => `json_extract(${alias}.data,'$.metadata.${key}')`;
    const list = (expression, values, label) => {
      if (values === undefined) return;
      if (!Array.isArray(values) || !values.length || values.length > 1000 || values.some(v => typeof v !== 'string' || !v || v.length > 1000)) throw new StoneError('INVALID_INPUT', `Invalid ${label} filter`);
      clauses.push(`${expression} IN (${values.map(() => '?').join(',')})`); params.push(...values);
    };
    const kinds = options.kinds ?? (options.kind === undefined ? undefined : [options.kind]);
    if (kinds && kinds.some(kind => !KINDS.includes(kind))) throw new StoneError('INVALID_INPUT', 'Unknown search record kind.');
    list(field('kind'), kinds, 'kind');
    if (options.exactKeys !== undefined) {
      const keys = options.exactKeys;
      if (!Array.isArray(keys) || !keys.length || keys.length > 8 || keys.some(key => typeof key !== 'string' || !key || key.length > 256))
        throw new StoneError('INVALID_INPUT', 'Invalid exact search keys');
      const placeholders = keys.map(() => '?').join(',');
      clauses.push(`(${[field('id'), metadata('toolCallId'), metadata('toolName'), metadata('taskId'), metadata('origin.id')].map(name => `${name} IN (${placeholders})`).join(' OR ')})`);
      for (let index = 0; index < 5; index++) params.push(...keys);
    }
    if (options.recordVersion !== undefined) {
      if (!Number.isSafeInteger(options.recordVersion) || options.recordVersion < 1) throw new StoneError('INVALID_INPUT', 'Invalid record version filter');
      clauses.push(`${field('version')}=?`); params.push(options.recordVersion);
    }
    for (const [key, operator] of [['eventAfter', '>='], ['eventBefore', '<']]) if (options[key] !== undefined) {
      const date = options[key];
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:T[\d:.+-]+Z?)?$/u.test(date) || !Number.isFinite(Date.parse(date)))
        throw new StoneError('INVALID_INPUT', `Invalid ${key} date`);
      clauses.push(`julianday(COALESCE(json_extract(${alias}.data,'$.times.event'),json_extract(${alias}.data,'$.createdAt'))) ${operator} julianday(?)`);
      params.push(date);
    }
    if (options.projectIds !== undefined) {
      if (Array.isArray(options.projectIds) && options.projectIds.length === 0) clauses.push('0');
      else list(`json_extract(${alias}.data,'$.scope.project')`, options.projectIds, 'project');
      if (options.includeGlobal === true) clauses[clauses.length - 1] = '(' + clauses.at(-1) + ` OR json_extract(${alias}.data,'$.scope.level')='global')`;
    }
    const statuses = options.recordStatuses ?? options.statuses;
    if (statuses && (!Array.isArray(statuses) || statuses.some(s => !['candidate','active','review','revoked'].includes(s)))) throw new StoneError('INVALID_INPUT', 'Invalid record statuses');
    list(field('status'), statuses, 'record status');
    if (!options.includeInactive) clauses.push(`${field('status')} != 'revoked'`);
    for (const key of ['view','sourceKind','originSession']) if (options[key] !== undefined) {
      if (typeof options[key] !== 'string' || !options[key] || options[key].length > 1000) throw new StoneError('INVALID_INPUT', `Invalid ${key} filter`);
      clauses.push(`${metadata(key === 'originSession' ? 'session' : key)}=?`); params.push(options[key]);
    }
    list(metadata('sourceKind'), options.sourceKinds, 'source kind');
    list(metadata('actor'), options.actors, 'actor');
    list(metadata('claimType'), options.claimTypes, 'claim type');
    list(metadata('state'), options.taskStates, 'task state');
    list(metadata('method.id'), options.methodIds, 'method');
    if (options.methodVersion !== undefined) {
      if (!Number.isSafeInteger(options.methodVersion) || options.methodVersion < 1) throw new StoneError('INVALID_INPUT', 'Invalid method version');
      clauses.push(`${metadata('method.version')}=?`); params.push(options.methodVersion);
    }
    if (options.states !== undefined) {
      list(`json_extract(CASE WHEN json_valid(${field('body')}) THEN ${field('body')} ELSE '{}' END,'$.state')`, options.states, 'job state');
    }
    return { clauses, params };
  }

  /** Bounded candidate windows, stable insertion cursor, current ACL/version revalidation. */
  page(access, options = {}, checkpoints) {
    this._assert(access);
    const { limit = 100, cursor, predicate, query = '', maxWords = 256 } = options;
    // Callers that need a deeper scan ask for it explicitly; automatic recall passes its
    // own narrow budget. The default keeps the historical window.
    const maxScan = options.maxScan ?? Math.max(512, limit + 1), maxBytes = options.maxBytes ?? 32 * 1024 * 1024;
    const maxMillis = options.maxMillis ?? 40;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000 || !Number.isSafeInteger(maxScan) || maxScan < 1 || maxScan > 10000
      || !Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 128 * 1024 * 1024 || !Number.isFinite(maxMillis) || maxMillis <= 0 || maxMillis > 1000
      || !Number.isSafeInteger(maxWords) || maxWords < 1 || maxWords > 256) throw new StoneError('INVALID_INPUT', 'Invalid page work budget');
    if (typeof query !== 'string' || query.length > 10000 || predicate !== undefined && typeof predicate !== 'function') throw new StoneError('INVALID_INPUT', 'Invalid page query');
    const terms = tokens(query), filters = this._filters(options), scope = this._scopeFilter(access, { columns: true });
    const signature = checkpoints ? null : digest(json(canonical({ ...options, limit: undefined, cursor: undefined, predicate: undefined, maxScan: undefined, maxBytes: undefined, maxMillis: undefined,
      access: [access.owner, access.domain, access.mode ?? 'real', access.project, access.workspace, access.session, access.task, access.environment] })));
    let position;
    try { position = checkpoints?.position ?? (cursor ? JSON.parse(Buffer.from(cursor, 'base64url').toString()) : null); } catch { throw new Error('Invalid page cursor'); }
    const termOffset = position?.termOffset ?? 0;
    if (position && ((!checkpoints && position.signature !== signature) || !Number.isSafeInteger(position.upper) || !Number.isSafeInteger(position.before)
      || !Number.isSafeInteger(termOffset) || termOffset < 0 || termOffset % maxWords !== 0 || termOffset && termOffset >= terms.length)) throw new Error('Invalid page cursor');
    // Bound each FTS query. Subsequent windows share the original insertion snapshot.
    const words = terms.slice(termOffset, termOffset + maxWords);
    const hasMoreTerms = termOffset + maxWords < terms.length;
    return this._snapshot(() => {
      const upper = position?.upper ?? Number(this.db.prepare('SELECT COALESCE(MAX(rowid),0) AS n FROM records').get().n);
      const ranked = options.ranking === 'query-coverage' && words.length > 0 && !options.includeInactive;
      if (ranked && position && position.rank !== null && (!Number.isSafeInteger(position.rank) || position.rank < 0)) throw new Error('Invalid page cursor');
      let before = position?.before ?? upper + 1, afterRank = position?.rank ?? null, scanned = 0, scannedBytes = 0, reason = null;
      // Query coverage is stable across inserts, unlike corpus-wide bm25. Keep
      // the insertion snapshot and use rowid as the deterministic tie breaker.
      const coverageRank = ranked ? '(' + words.slice(0, 128).map(word =>
        `CASE WHEN instr(' '||record_search.tokens||' ', ' ${word.replaceAll("'", "''")} ')>0 THEN 2 ELSE 0 END`).join('+')
        + "+CASE WHEN json_extract(r.data,'$.metadata.actor')='user' THEN 1 ELSE 0 END)" : '';
      const continuation = ranked ? `(? IS NULL OR ${coverageRank}<? OR (${coverageRank}=? AND r.rowid<?))` : 'r.rowid<?';
      const clauses = ['r.rowid<=?', continuation, 'r.mode=?', scope.sql, ...filters.clauses];
      const params = [upper, ...(ranked ? [afterRank, afterRank, afterRank, before] : [before]), access.mode ?? 'real', ...scope.params, ...filters.params];
      // A window query ("newest limit rows in scope") otherwise walks the whole vault and
      // sorts. Once the columns are complete the rowid superset is index-only, so the
      // planner can drive from it directly and stop after the limit. Ranked/FTS and
      // filter-bearing queries keep the plain planner choice; results are identical
      // because the scope predicate above remains in the WHERE clause.
      const window = this.scopeColumns === 'ready' && scope.superset && !words.length && !ranked && !filters.params.length ? scope.superset : null;
      if (window) { clauses.push(`r.rowid IN (${window.sql})`); params.push(...window.params); }
      let from = window ? 'records r NOT INDEXED' : 'records r', score = '';
      if (words.length && !options.includeInactive) {
        from = 'record_search JOIN records r ON r.id=record_search.id';
        clauses.push('record_search MATCH ?'); params.push(words.map(w => `"${w.replaceAll('"','""')}"`).join(' OR '));
        score = ranked ? `, ${coverageRank} AS score` : ', bm25(record_search) AS score';
      } else if (query.trim() && !words.length) return { items: [], nextCursor: null, coverage: { complete: true, scanned: 0, scannedBytes: 0 }, snapshot: upper };
      const size = 'length(CAST(r.data AS BLOB))';
      const bytes = this.historyContent.current ? `COALESCE((SELECT bytes FROM record_content WHERE id=r.id),${size})` : size;
      const statement = this.db.prepare(`SELECT r.rowid AS position,r.id,${bytes} AS bytes${score} FROM ${from} WHERE ${clauses.join(' AND ')} ORDER BY ${ranked ? 'score DESC,' : ''}r.rowid DESC LIMIT ?`);
      const items = [], started = performance.now();
      let more = false;
      outer: for (;;) {
        if (ranked) { params[1] = afterRank; params[2] = afterRank; params[3] = afterRank; params[4] = before; }
        else params[1] = before;
        // The bounded fetch includes one lookahead; it never materializes the entire hit table.
        const batchSize = Math.min(128, maxScan - scanned + 1);
        const rows = statement.all(...params, batchSize);
        if (!rows.length) break;
        for (const row of rows) {
          if (scanned >= maxScan || scannedBytes + Number(row.bytes) > maxBytes || scanned > 0 && performance.now() - started >= maxMillis) {
            more = true; reason = scanned >= maxScan ? 'candidate-budget' : scannedBytes + Number(row.bytes) > maxBytes ? 'byte-budget' : 'time-budget'; break outer;
          }
          const previous = before, previousRank = afterRank;
          before = Number(row.position); if (ranked) afterRank = Number(row.score); scanned++; scannedBytes += Number(row.bytes);
          const item = this._evaluate(row.id, access, options, new Set());
          if (item && words.length && options.includeInactive) {
            const terms = new Set(tokens(`${item.record.title} ${item.record.body}`));
            if (!words.some(word => terms.has(word))) continue;
          }
          if (!item || options.verifiedOnly && item.status !== 'verified' || predicate && !predicate(item)) continue;
          if (items.length === limit) { before = previous; afterRank = previousRank; more = true; reason = 'result-limit'; break outer; }
          items.push(score ? { ...item, relevance: ranked ? row.score : -row.score } : item);
          checkpoints?.items.push([before, afterRank]);
        }
        if (rows.length < batchSize) break;
      }
      if (score && !ranked) items.sort((a,b) => b.relevance - a.relevance || a.record.id.localeCompare(b.record.id));
      if (checkpoints) checkpoints.next = more ? [before, afterRank] : null;
      const next = more ? { upper, before, signature, termOffset, ...(ranked ? { rank: afterRank } : {}) }
        : hasMoreTerms ? { upper, before: upper + 1, signature, termOffset: termOffset + maxWords, ...(ranked ? { rank: null } : {}) } : null;
      return { items, nextCursor: next && !checkpoints ? Buffer.from(json(next)).toString('base64url') : null, snapshot: upper,
        coverage: { complete: !next, scanned, scannedBytes, maxScan, maxBytes, maxMillis, terms: words.length, totalTerms: terms.length, termOffset,
          reason: reason ?? (hasMoreTerms ? 'term-budget' : null),
          ranking: ranked ? 'query-coverage-first-128-terms' : score ? 'within-scanned-window' : 'insertion-order', timing: 'Cooperative checks between record evaluations; not a hard SQLite execution deadline' },
        consistency: 'Insertion snapshot; every page revalidates current versions and permissions' };
    });
  }

  /** Traversable, indexed relations are retrieval hints, never independent support. */
  associate(id, access, { types = ['association'], depth = 1, limit = 30, maxScan = 256, cursor } = {}) {
    this._assert(access);
    if (!hasText(id) || !Array.isArray(types) || !types.length || types.some(type => !['association','refutes','alternative','condition'].includes(type))
      || !Number.isSafeInteger(depth) || depth < 1 || depth > 5 || !Number.isSafeInteger(limit) || limit < 1 || limit > 200
      || !Number.isSafeInteger(maxScan) || maxScan < 1 || maxScan > 10000) throw new StoneError('INVALID_INPUT', 'Invalid relation bounds');
    return this._snapshot(() => {
      const root = this._evaluate(id, access, {}, new Set());
      if (!root) return { candidates: [], truncated: false, nextCursor: null, coverage: { complete: false, reason: 'source-unavailable', scanned: 0 } };
      const signature = digest(json([id,root.record.version,types,depth,access.owner,access.domain,access.mode ?? 'real',access.project,access.workspace,access.session,access.task]));
      let state;
      try { state = cursor ? JSON.parse(Buffer.from(cursor,'base64url').toString()) : null; } catch { throw new Error('Invalid relation cursor'); }
      if (state && (state.signature !== signature || !Array.isArray(state.queue) || !Array.isArray(state.visited) || state.visited.length > 2000 || !Number.isSafeInteger(state.upper))) throw new Error('Invalid relation cursor');
      const upper = state?.upper ?? Number(this.db.prepare('SELECT COALESCE(MAX(rowid),0) AS n FROM record_edges').get().n);
      const queue = state?.queue ?? [{id,level:0,before:0}], visited = new Set(state?.visited ?? [id]);
      const candidates = []; let scanned = 0, reason = null;
      const statement = this.db.prepare(`SELECT rowid AS position,source_id,target_id,type FROM record_edges
        WHERE rowid>? AND rowid<=? AND (source_id=? OR target_id=?) AND type IN (${types.map(() => '?').join(',')}) ORDER BY rowid LIMIT ?`);
      outer: while (queue.length) {
        const current = queue[0];
        if (typeof current.id !== 'string' || !Number.isSafeInteger(current.level) || !Number.isSafeInteger(current.before)) throw new Error('Invalid relation cursor');
        if (current.level >= depth || !this._evaluate(current.id,access,{},new Set())) { queue.shift(); continue; }
        const batchSize = Math.min(128,maxScan-scanned+1);
        const rows = statement.all(current.before,upper,current.id,current.id,...types,batchSize);
        for (const row of rows) {
          if (scanned >= maxScan || candidates.length >= limit || visited.size >= 2000) { reason = visited.size >= 2000 ? 'graph-budget' : scanned >= maxScan ? 'candidate-budget' : 'result-limit'; break outer; }
          scanned++; current.before = Number(row.position);
          const outgoing = row.source_id === current.id, targetId = outgoing ? row.target_id : row.source_id;
          if (visited.has(targetId)) continue;
          const item = this._evaluate(targetId,access,{},new Set());
          if (!item) continue;
          visited.add(targetId);
          candidates.push({...item,relation:{from:current.id,type:row.type,direction:outgoing?'outgoing':'incoming'},candidateOnly:true});
          queue.push({id:targetId,level:current.level+1,before:0});
        }
        if (rows.length < batchSize) queue.shift();
      }
      const complete = !queue.length;
      return { candidates, truncated: !complete,
        nextCursor: !complete && reason !== 'graph-budget' ? Buffer.from(json({signature,upper,queue,visited:[...visited]})).toString('base64url') : null,
        coverage: { complete, scanned, maxScan, reason, consistency: 'Link insertion snapshot; current access and record versions rechecked' } };
    });
  }

  /** Explicit correction creates a new identity and preserves the old source/history. */
  correct(id, expectedVersion, replacement, access) {
    this._assert(access);
    if (access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Corrections require authenticated owner review.');
    if (!replacement || !hasText(replacement.reason) || !replacement.record || typeof replacement.record !== 'object') throw new StoneError('INVALID_INPUT', 'Correction record and reason are required.');
    return this._transaction(() => {
      const previous = this._authorizeWrite(id, access); this._checkVersion(previous, expectedVersion);
      if (replacement.record.id === id || replacement.record.kind === 'E') throw new StoneError('INVALID_INPUT', 'Keep original archives; correct with a separate derived record and explicit evidence.');
      if (replacement.record.id && this._raw(replacement.record.id)) throw new StoneError('ALREADY_EXISTS', 'Correction identity already exists.');
      const next = this._normalize({ ...replacement.record, metadata: { ...replacement.record.metadata, correctionOf: { id, version: expectedVersion }, correctionReason: replacement.reason } }, access);
      if (next.status !== 'active') throw new StoneError('CORRECTION_UNVERIFIED', 'Replacement did not pass activation checks; propose it separately for review.');
      this._save(next, 'correction-create');
      // The original archive remains a record of what was said; derived conclusions are superseded.
      const old = { ...previous, version: previous.version + 1, status: previous.kind === 'E' ? previous.status : 'revoked', updatedAt: now(),
        times: { ...previous.times, revised: now() }, metadata: { ...previous.metadata, correctedBy: next.id, correctionReason: replacement.reason } };
      this._save(old, 'correction-supersede'); this._propagate(id, replacement.reason);
      return { previous: clone(old), replacement: clone(next) };
    });
  }

  _search(query, access, options) {
    const page = this.page(access, { ...options, query, limit: options.limit ?? 30,
      predicate: item => !['memory-job','memory-patch','memory-decision','memory-map','memory-watermark'].includes(item.record.metadata?.view)
        && !['memory-maintenance-v1','memory-maintenance-v2'].includes(item.record.metadata?.sourceKind) });
    // Existing library consumers retain an Array. Transport uses search_page to serialize coverage explicitly.
    Object.defineProperties(page.items, { coverage: { value: page.coverage }, nextCursor: { value: page.nextCursor } });
    return page.items;
  }

  outcomeCandidates(methods, access) {
    const items = [], pages = [];
    for (const method of methods.filter(r => ['METHOD','FLOW'].includes(r.kind))) {
      const hits = this.search('', access, { kind: 'E', view: 'outcome', sourceKind: 'engine-outcome-v1',
        methodIds: [method.id], methodVersion: method.version, statuses: ['active'], verifiedOnly: true, limit: 1000 });
      items.push(...hits); pages.push({ methodId: method.id, ...hits.coverage, nextCursor: hits.nextCursor });
    }
    return { ids: items.slice(0,1000).map(i => i.record.id), complete: items.length <= 1000 && pages.every(p => p.complete), pages };
  }

  erase(id, expectedVersion, access) {
    this._assert(access);
    this.db.exec('PRAGMA secure_delete=ON');
    let tombstone;
    try { tombstone = this._transaction(() => this._erase(id, expectedVersion, access)); }
    finally { this.db.exec('PRAGMA secure_delete=OFF'); }
    this.db.exec("INSERT INTO record_search(record_search) VALUES ('optimize'); PRAGMA wal_checkpoint(PASSIVE)");
    return clone(tombstone);
  }

  /** Reclaim interrupted migration staging files; they were never a usable rollback point. */
  _discardStagedSnapshots() {
    const root = realpathSync(this.root), discarded = [];
    for (const name of readdirSync(this.root)) {
      if (!/^\.pre-schema-2-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.partial(?:-(?:wal|shm|journal))?$/u.test(name)) continue;
      const path = join(this.root, name), stat = lstatSync(path, { throwIfNoEntry: false });
      if (!stat || !stat.isFile() || stat.isSymbolicLink() || dirname(realpathSync(path)) !== root) continue;
      unlinkSync(path); discarded.push(name);
    }
    if (discarded.length) this.discardedStagedSnapshots = discarded;
    return discarded;
  }

  /** Retire only this vault's affected, identifiable automatic migration snapshots. */
  _retireMigrationSnapshots(ids) {
    const root = realpathSync(this.root), affected = [], unreadable = [];
    for (const name of readdirSync(this.root)) {
      if (!/^pre-schema-2-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.sqlite$/u.test(name)) continue;
      const path = join(this.root, name), stat = lstatSync(path);
      if (!stat.isFile() || stat.isSymbolicLink() || dirname(realpathSync(path)) !== root) continue;
      let backup;
      try {
        backup = new DatabaseSync(path, { readOnly: true });
        const meta = backup.prepare("SELECT value FROM vault_meta WHERE key='binding'").get();
        const binding = meta && JSON.parse(meta.value);
        const schema = backup.prepare("SELECT value FROM vault_meta WHERE key='schema'").get()?.value;
        if (binding?.owner !== this.owner || binding.domain !== this.domain || !['1', '2'].includes(schema)) continue;
        const contains = backup.prepare('SELECT 1 AS present FROM revisions WHERE id=? UNION ALL SELECT 1 FROM records WHERE id=? LIMIT 1');
        if (ids.some(id => contains.get(id, id))) affected.push({ name, path });
      } catch {
        // A snapshot that cannot be read cannot be shown to exclude the deleted evidence, so it is
        // not a usable rollback point. Retiring it is safe: live records are untouched by retirement,
        // and leaving it would otherwise block every later erasure with no exit.
        unreadable.push({ name, path });
      } finally { backup?.close(); }
    }
    // This intentionally retires rollback snapshots before live deletion. If a later
    // SQLite transaction fails, live records roll back but these snapshots stay retired.
    // Unreadable snapshots are retired as well, but reported separately so the caller can record
    // that no verified rollback point covered this deletion.
    const retire = [...affected, ...unreadable];
    const paths = retire.flatMap(({ path }) => [path, `${path}-wal`, `${path}-shm`, `${path}-journal`].filter(candidate => {
      const stat = lstatSync(candidate, { throwIfNoEntry: false });
      if (!stat) return false;
      if (!stat.isFile() || stat.isSymbolicLink() || dirname(realpathSync(candidate)) !== root) throw new StoneError('MIGRATION_BACKUP_UNVERIFIED', 'Automatic snapshot companion is not a regular file within this vault; deletion stopped.');
      return true;
    }));
    for (const path of paths) unlinkSync(path);
    this.unverifiedSnapshotsRetired = unreadable.map(item => item.name);
    return affected.map(item => item.name);
  }

  _erase(id, expectedVersion, access) {
      const previous = this._authorizeWrite(id, access); this._checkVersion(previous, expectedVersion);
      const cascade = new Set([id]);
      // Historical derivation edges also count: replacing a source later must not
      // leave an old private summary recoverable through the revision log.
      const all = this._historyRows();
      let changed = true;
      while (changed) {
        changed = false;
        for (const value of all) if (!cascade.has(value.id) && [...value.sources, ...value.dependencies].some(ref => cascade.has(ref.id))) {
          cascade.add(value.id); changed = true;
        }
      }
      const retiredMigrationBackups = this._retireMigrationSnapshots([...cascade]);
      // Recovery segments are disposable derived text, not authoritative records.
      // Clear them inside the erasure transaction, including when no runtime is
      // mounted (retention and offline owner management use this path too).
      if (this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='context_recovery'").get())
        this.db.prepare("DELETE FROM context_recovery WHERE kind='segment'").run();
      const tombstones = new Map();
      for (const target of cascade) {
        if(this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='capture_processing'").get())
          this.db.prepare('DELETE FROM capture_processing WHERE source_id=?').run(target);
        this.db.prepare('DELETE FROM review_attention WHERE id=?').run(target);
        this.db.prepare('DELETE FROM memory_work WHERE source_id=? OR job_id=?').run(target, target);
        const value = this._raw(target);
        const deleted = { ...value, version: value.version + 1, title: '[deleted]', body: '', hash: digest(''), status: 'deleted',
          subject: null, sources: [], dependencies: [], supportGroups: [], links: [], metadata: {}, environment: {}, updatedAt: now() };
        tombstones.set(target, deleted); this._save(deleted, 'erase');
      }
      // Rewrite all retained snapshots and quotes: deletion must not survive through provenance copies.
      for (const table of ['records', 'revisions', 'commits']) {
        const key = table === 'records' ? 'id' : table === 'revisions' ? 'rowid' : 'seq';
        for (const row of this.db.prepare(`SELECT ${key} AS key,data FROM ${table}`).all()) {
          const original = table === 'records' && this.historyContent.current ? json(this.historyContent.readRecord(row))
            : this.historyContent.read(table === 'commits' ? { data: row.data, contentSeq: row.key } : row);
          let value = JSON.parse(original);
          if (tombstones.has(value.id)) value = { ...tombstones.get(value.id), version: value.version };
          else {
            if (!(value.sources ?? []).some(ref => cascade.has(ref.id)) && !(value.links ?? []).some(link => cascade.has(link.id))) continue;
            value.sources = (value.sources ?? []).map(ref => cascade.has(ref.id) ? { id: ref.id, version: ref.version, erased: true } : ref);
            value.links = (value.links ?? []).filter(link => !cascade.has(link.id));
          }
          const next = json(value);
          if (next === original) continue;
          if (table === 'commits' && this.historyContent.active) this.historyContent.pack(row.key, next);
          else if (table === 'records' && this.historyContent.current) this._materialize(value, next);
          else this.db.prepare(`UPDATE ${table} SET data=? WHERE ${key}=?`).run(next, row.key);
        }
      }
      if (this.historyContent.current) this.historyContent.sweepUnused();
      return { ...tombstones.get(id), erasedIds: [...cascade], ...(retiredMigrationBackups.length ? { retiredMigrationBackups, migrationRollbackRetired: true } : {}) };
  }

  /** Retention is explicit policy, never a byproduct of low recall frequency. */
  setRetention(id, expectedVersion, policy, access) {
    this._assert(access);
    if (access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Retention policy requires authenticated owner review.');
    if (!policy || typeof policy !== 'object' || Array.isArray(policy) || Object.keys(policy).some(key => !['expiresAt', 'hold'].includes(key))
      || policy.expiresAt !== undefined && (!hasText(policy.expiresAt) || !Number.isFinite(Date.parse(policy.expiresAt)))
      || policy.hold !== undefined && typeof policy.hold !== 'boolean') throw new StoneError('INVALID_INPUT', 'Invalid retention policy.');
    return this._transaction(() => {
      const previous = this._authorizeWrite(id, access); this._checkVersion(previous, expectedVersion);
      if (previous.metadata.view === 'settings' || previous.metadata.sourceKind === 'owner-management-settings') throw new StoneError('INVALID_INPUT', 'Control settings are managed through their dedicated service.');
      const record = { ...previous, version: previous.version + 1, updatedAt: now(), times: { ...previous.times, revised: now() },
        metadata: { ...previous.metadata, retention: clone(policy) } };
      this._save(record, 'retention-policy'); this._propagate(id, 'Retention policy version changed; source text is preserved.'); return clone(record);
    });
  }

  retention({ dryRun = true, at = now(), expectedPlan } = {}, access) {
    this._assert(access);
    if (access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Retention requires authenticated owner review.');
    if (typeof dryRun !== 'boolean' || !hasText(at) || !Number.isFinite(Date.parse(at))) throw new StoneError('INVALID_INPUT', 'Invalid retention request.');
    const run = () => {
      const candidates = [...this._currentRows("SELECT data FROM records WHERE status!='deleted'")]
        .filter(record => { try { validateScope(record.scope, access); } catch { return false; }
          const policy = record.metadata.retention; return record.mode === (access.mode ?? 'real') && policy?.expiresAt
            && !policy.hold && Date.parse(policy.expiresAt) <= Date.parse(at); });
      // A held descendant protects the entire deletion closure, including historical derivations.
      const versions = this._historyRows();
      const planned = []; const held = [];
      for (const candidate of candidates) {
        const closure = new Set([candidate.id]); let changed = true;
        while (changed) { changed = false; for (const record of versions) if (!closure.has(record.id)
          && [...record.sources, ...record.dependencies].some(ref => closure.has(ref.id))) { closure.add(record.id); changed = true; } }
        if ([...closure].some(id => this._raw(id)?.metadata.retention?.hold)) held.push(candidate.id);
        else planned.push({ id: candidate.id, version: candidate.version, cascadeIds: [...closure], cascade: [...closure].map(id => ({ id, version: this._raw(id)?.version })) });
      }
      if (!dryRun && expectedPlan !== undefined && json(expectedPlan) !== json(planned)) throw new StoneError('VERSION_CONFLICT', 'Retention scope changed since preview; preview again before deleting.');
      const erasedIds = new Set();
      const retiredMigrationBackups = [];
      if (!dryRun) for (const item of planned) if (!erasedIds.has(item.id)) {
        const erased = this._erase(item.id, item.version, access);
        for (const id of erased.erasedIds) erasedIds.add(id);
        retiredMigrationBackups.push(...(erased.retiredMigrationBackups ?? []));
      }
      const result = { dryRun, at, planned, held, erasedIds: [...erasedIds], ...(retiredMigrationBackups.length ? { retiredMigrationBackups, migrationRollbackRetired: true } : {}) };
      if (!dryRun) this.db.prepare('INSERT INTO maintenance(action,at,data) VALUES (?,?,?)').run('retention', now(), json(result));
      return result;
    };
    const result = dryRun ? this._snapshot(run) : (() => {
      this.db.exec('PRAGMA secure_delete=ON');
      try { return this._transaction(run); } finally { this.db.exec('PRAGMA secure_delete=OFF'); }
    })();
    if (!dryRun) this.db.exec("INSERT INTO record_search(record_search) VALUES ('optimize'); PRAGMA wal_checkpoint(PASSIVE)");
    return result;
  }

  export(access, options = {}) {
    this._assert(access);
    return this._snapshot(() => ({ schemaVersion: 2, owner: this.owner, domain: this.domain, exportedAt: now(),
      records: this.db.prepare('SELECT id FROM records ORDER BY id').all()
        .map(({ id }) => this._evaluate(id, access, {}, new Set())).filter(Boolean).map(value => value.record),
      ...(options.history ? { history: this.db.prepare(this.historyContent.select('seq,action,at,', 'ORDER BY seq')).all().flatMap(row => {
        const value = JSON.parse(this.historyContent.read(row));
        if (value.status === 'deleted' || !this._permits(value, access)) return [];
        const view = this._evaluate(value.id, access, { version: value.version }, new Set());
        return view ? [{ seq: row.seq, action: row.action, at: row.at, record: view.record }] : [];
      }) } : {}),
    }));
  }

  /** Rebuild only derived search material; records and commit history remain authoritative. */
  rebuildIndex() {
    return this._transaction(() => {
      this.db.exec('DELETE FROM record_search'); let count = 0;
      for (const row of this.db.prepare("SELECT data FROM records WHERE status NOT IN ('revoked','deleted')").all()) {
        const record = this.historyContent.readRecord(row);
        if (record.hash !== digest(record.body)) throw new StoneError('CONTENT_CORRUPT', 'Cannot index corrupted content.');
        this.db.prepare('INSERT INTO record_search(id,tokens) VALUES (?,?)').run(record.id, tokens(`${record.title} ${record.body}`).join(' ')); count++;
      }
      return { indexed: count };
    });
  }

  /** Restore materialized current records from validated transactional commits. */
  rebuildRecords() {
    return this._transaction(() => {
      const latest = new Map();
      for (const row of this.db.prepare(this.historyContent.select('', 'ORDER BY seq')).iterate()) {
        const record = JSON.parse(this.historyContent.read(row));
        if (record.owner !== this.owner || record.domain !== this.domain || record.hash !== digest(record.body)) throw new StoneError('CONTENT_CORRUPT', 'Commit identity or content hash is invalid.');
        latest.set(record.id, record);
      }
      this.db.exec('DELETE FROM records; DELETE FROM record_search;');
      for (const record of latest.values()) {
        this._materialize(record);
        if (!['revoked', 'deleted'].includes(record.status)) this.db.prepare('INSERT INTO record_search(id,tokens) VALUES (?,?)').run(record.id, tokens(`${record.title} ${record.body}`).join(' '));
      }
      if (this.historyContent.current) this.historyContent.sweepUnused();
      return { rebuilt: latest.size };
    });
  }

  /** Recover disposable views and lost revision rows; authoritative history is never guessed. */
  recover(access) {
    this._assert(access);
    if (access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Vault recovery requires authenticated owner review.');
    return this._transaction(() => {
      const snapshots = this._parsed(this.historyContent.select('', 'ORDER BY seq'));
      const latest = new Map(); const versions = new Map();
      for (const record of snapshots) {
        if (record.owner !== this.owner || record.domain !== this.domain || record.hash !== digest(record.body)
          || !Number.isSafeInteger(record.version) || record.version !== (versions.get(record.id) ?? 0) + 1) throw new StoneError('CONTENT_CORRUPT', 'Recovery history is corrupt or has a version gap.');
        versions.set(record.id, record.version); latest.set(record.id, record);
      }
      const grants = this.db.prepare('SELECT data FROM scope_grant_history ORDER BY rowid').all().map(row => JSON.parse(row.data));
      const grantLatest = new Map();
      for (const grant of grants) {
        if (grant.owner !== this.owner || grant.domain !== this.domain || grant.version !== (grantLatest.get(grant.id)?.version ?? 0) + 1) throw new StoneError('CONTENT_CORRUPT', 'Grant recovery history is invalid.');
        grantLatest.set(grant.id, grant);
      }
      this.db.exec('DELETE FROM records; DELETE FROM revisions; DELETE FROM record_search; DELETE FROM scope_grants;');
      // Superseded versions are not rewritten here: every one of them is already a
      // commit, and `revisions` is no longer read.
      for (const record of latest.values()) {
        this._materialize(record);
        if (!['revoked', 'deleted'].includes(record.status)) this.db.prepare('INSERT INTO record_search(id,tokens) VALUES (?,?)').run(record.id, tokens(`${record.title} ${record.body}`).join(' '));
      }
      if (this.historyContent.current) this.historyContent.sweepUnused();
      for (const grant of grantLatest.values()) this.db.prepare('INSERT INTO scope_grants(id,version,data) VALUES (?,?,?)').run(grant.id, grant.version, json(grant));
      const result = { records: latest.size, history: snapshots.length, grants: grantLatest.size };
      this.db.prepare('INSERT INTO maintenance(action,at,data) VALUES (?,?,?)').run('recover-derived-views', now(), json(result)); return result;
    });
  }

  /** Reclaim WAL space when no long reader is active. Safe to call while the vault is open. */
  checkpoint(mode = 'PASSIVE', { wait = true } = {}) {
    if (this.closed) throw new StoneError('CLOSED', 'Vault is closed.');
    const statement = mode === 'TRUNCATE' ? 'TRUNCATE' : 'PASSIVE';
    const checkpoint = this.db.prepare(`PRAGMA wal_checkpoint(${statement})`);
    if (wait) return checkpoint.get();
    return this._withoutBusyWait(() => checkpoint.get());
  }

  _withoutBusyWait(fn) {
    const { timeout } = this.db.prepare('PRAGMA busy_timeout').get();
    this.db.exec('PRAGMA busy_timeout=0');
    try { return fn(); }
    finally { this.db.exec(`PRAGMA busy_timeout=${timeout}`); }
  }

  /**
   * Retire the legacy `revisions` table.
   *
   * A row is eligible only when a commit contains the same identity and bytes.
   * Count eligible rows in the preview and delete them in bounded batches.
   */
  compactRevisions({ limit = 5000, dryRun = false } = {}) {
    if (this.closed) throw new StoneError('CLOSED', 'Vault is closed.');
    if (!dryRun && (!Number.isSafeInteger(limit) || limit < 1 || limit > 100000)) {
      throw new StoneError('INVALID_INPUT', 'Invalid revision compaction batch.');
    }
    const matching = `FROM revisions r WHERE EXISTS (
      SELECT 1 FROM commits c WHERE c.id=r.id AND c.version=r.version AND c.data=r.data
    )`;
    if (dryRun) {
      if (!this.historyContent.active) {
        return { planned: this.db.prepare(`SELECT COUNT(*) AS count ${matching}`).get().count };
      }
      let planned = 0;
      for (const _rowid of this.#matchingPackedRevisions()) planned++;
      return { planned };
    }
    return this._transaction(() => {
      if (!this.historyContent.active) {
        const result = this.db.prepare(`DELETE FROM revisions WHERE rowid IN (
          SELECT r.rowid ${matching} ORDER BY r.rowid LIMIT ?
        )`).run(limit);
        return { deleted: result.changes };
      }
      const eligible = [];
      for (const rowid of this.#matchingPackedRevisions()) {
        eligible.push(rowid);
        if (eligible.length === limit) break;
      }
      const remove = this.db.prepare('DELETE FROM revisions WHERE rowid=?');
      let deleted = 0;
      for (const rowid of eligible) deleted += remove.run(rowid).changes;
      return { deleted };
    });
  }

  *#matchingPackedRevisions() {
    const commits = this.db.prepare(this.historyContent.select('', 'WHERE c.id=? AND c.version=?'));
    for (const revision of this.db.prepare('SELECT rowid,id,version,data FROM revisions ORDER BY rowid').iterate()) {
      const sameBytes = commits.all(revision.id, revision.version).some(row => this.historyContent.read(row) === revision.data);
      if (sameBytes) yield revision.rowid;
    }
  }

  /** Bounded cleanup, intended for idle maintenance rather than a request path. */
  compactVault({ batch = 2000, maxBatches = 50 } = {}) {
    let deleted = 0, batches = 0;
    for (; batches < maxBatches;) {
      batches++;
      const result = this.compactRevisions({ limit: batch });
      deleted += result.deleted;
      if (result.deleted < batch) break;
    }
    const checkpoint = this.checkpoint('PASSIVE');
    if (deleted) this.db.prepare('INSERT INTO maintenance(action,at,data) VALUES (?,?,?)')
      .run('compact-revisions', now(), json({ deleted, batches, checkpoint }));
    return { deleted, batches, checkpoint };
  }

  close() { if (!this.closed) { this.db.close(); this.closed = true; } }
}

export { StoneError } from './policy.mjs';
