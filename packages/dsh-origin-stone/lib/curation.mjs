import { createHash, randomUUID } from 'node:crypto';
import { checkConditions, compareEnvironment, KINDS, StoneError, tokens, validateScope } from './policy.mjs';
import { comparisonKey, evidenceState, judge } from './verdict.mjs';
import { SECRET_PATTERNS } from './privacy-vault.mjs';

const maxSpans = 8;
const maxExcerpt = 4096;
const encode = value => JSON.stringify(value);
const digest = value => createHash('sha256').update(encode(value)).digest('hex');
const invalid = message => new StoneError('INVALID_INPUT', message);
const tables = `
  CREATE TABLE IF NOT EXISTS memory_entry (
    id TEXT PRIMARY KEY, version INTEGER NOT NULL, mode TEXT NOT NULL, dimension_key TEXT NOT NULL,
    status TEXT NOT NULL, data TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS memory_entry_dimension ON memory_entry(mode,dimension_key,status);
  CREATE TABLE IF NOT EXISTS memory_entry_source (
    entry_id TEXT NOT NULL REFERENCES memory_entry(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL, source_version INTEGER NOT NULL,
    PRIMARY KEY(entry_id,source_id,source_version)
  );
  CREATE INDEX IF NOT EXISTS memory_entry_source_reverse ON memory_entry_source(source_id,entry_id);
  CREATE TABLE IF NOT EXISTS memory_refutation (
    id TEXT PRIMARY KEY, target_id TEXT NOT NULL REFERENCES memory_entry(id) ON DELETE CASCADE,
    target_version INTEGER NOT NULL, basis_id TEXT NOT NULL REFERENCES memory_entry(id) ON DELETE CASCADE,
    basis_version INTEGER NOT NULL, kind TEXT NOT NULL, conditions TEXT NOT NULL, at TEXT NOT NULL,
    UNIQUE(target_id,target_version,basis_id,basis_version,kind)
  );
  CREATE INDEX IF NOT EXISTS memory_refutation_basis ON memory_refutation(basis_id);
  CREATE VIRTUAL TABLE IF NOT EXISTS memory_entry_search USING fts5(id UNINDEXED, terms);
  CREATE TRIGGER IF NOT EXISTS memory_entry_erase AFTER DELETE ON memory_entry BEGIN
    DELETE FROM memory_entry_search WHERE id=OLD.id;
  END;
  CREATE TRIGGER IF NOT EXISTS memory_entry_forget_source AFTER UPDATE OF status ON records
    WHEN NEW.status='deleted' BEGIN
    DELETE FROM memory_entry WHERE id IN (SELECT entry_id FROM memory_entry_source WHERE source_id=NEW.id);
  END;`;

function label(value, fallback) {
  const text = typeof value === 'string' ? value.trim() : fallback;
  if (!text || text.length > 160) throw invalid('A bounded memory dimension is required.');
  return text;
}

export class Curation {
  constructor(store, usage) { this.store = store; this.usage = usage; }

  exists() {
    return !!this.store.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='memory_entry'").get();
  }

  admit(input, access) {
    this.store._assert(access);
    if (access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Memory admission requires owner review.');
    if (!Array.isArray(input?.citations) || !input.citations.length || input.citations.length > maxSpans) throw invalid('Supply one to eight pinned source spans.');
    return this.store._transaction(() => this._admit(input, access));
  }

  _admit(input, access, { relations = true } = {}) {
    const originals = [], citations = [];
    for (const ref of input.citations) {
      if (typeof ref?.id !== 'string' || !Number.isSafeInteger(ref.version) || ref.version < 1) throw invalid('A source id and exact version are required.');
      const view = this.store._evaluate(ref.id, access, { version: ref.version }, new Set());
      if (view?.status !== 'verified') return { decision: 'reject', reasons: ['source-unavailable'] };
      const original = view.record;
      const quote = ref.quote ?? (Number.isSafeInteger(ref.start) && Number.isSafeInteger(ref.end) ? original.body.slice(ref.start, ref.end) : undefined);
      if (typeof quote !== 'string' || Buffer.byteLength(quote) > maxExcerpt) throw invalid('Supply an exact excerpt of at most 4096 bytes.');
      originals.push(original);
      citations.push({ id: ref.id, version: ref.version, quote, start: ref.start, end: ref.end });
    }
    const body = citations.map(ref => ref.quote).join('\n');
    if (Buffer.byteLength(body) > maxExcerpt) throw invalid('Combined memory excerpts exceed 4096 bytes.');
    if (SECRET_PATTERNS.some(([, pattern]) => new RegExp(pattern.source, pattern.flags).test(body))) return { decision: 'reject', reasons: ['private-evidence'] };
    const scope = validateScope(input.scope ?? originals[0].scope, access);
    const scopeFields = { global: [], project: ['project'], workspace: ['project', 'workspace'], session: ['project', 'workspace', 'session'], task: ['project', 'workspace', 'task'] };
    const conditions = input.metadata?.conditions ?? [];
    if (Buffer.byteLength(encode(conditions)) > maxExcerpt) throw invalid('Memory conditions exceed the size limit.');
    checkConditions(conditions, access);
    const kind = input.kind ?? 'CLAIM';
    if (!KINDS.includes(kind) || kind === 'E') throw invalid('A memory must have a non-event kind.');
    const environment = Object.create(null);
    for (const original of originals) for (const [key, value] of Object.entries(original.environment ?? {})) {
      if (Object.hasOwn(environment, key) && encode(environment[key]) !== encode(value)) return { decision: 'reject', reasons: ['source-environment-conflict'] };
      environment[key] = value;
    }
    const candidate = { kind, body, scope: { level: scope.level, ...Object.fromEntries(scopeFields[scope.level].map(key => [key, scope[key]])) }, environment,
      subject: input.subject == null ? null : label(input.subject), metadata: { dimension: label(input.metadata?.dimension),
        claimType: label(input.metadata?.claimType, 'extractive-observation'), conditions }, citations };
    this.store.db.exec(tables);
    this.store.db.exec("INSERT INTO memory_entry_search(memory_entry_search,rank) VALUES ('secure-delete',1)");
    const dimension = digest(comparisonKey(candidate)), mode = access.mode ?? 'real';
    const candidates = this.store.db.prepare("SELECT * FROM memory_entry WHERE mode=? AND dimension_key=? AND status='active' LIMIT 101").all(mode, dimension);
    if (candidates.length > 100) return { decision: 'reject', reasons: ['dimension-review-required'] };
    const existing = candidates.map(row => this._supported(row, access)).filter(Boolean);
    const verdict = judge(candidate, { originals, existing, access });
    if (['reject', 'duplicate'].includes(verdict.decision)) return { decision: verdict.decision, reasons: verdict.reasons };
    if (!relations && verdict.decision !== 'admit') return { decision: 'review-required', reasons: verdict.reasons };
    const at = new Date().toISOString();
    const times = verdict.spans.map(span => span.at);
    const evidenceAt = times.every(value => typeof value === 'string' && Number.isFinite(Date.parse(value)))
      ? times.sort((a, b) => Date.parse(b) - Date.parse(a))[0] : null;
    const { citations: _, ...value } = candidate;
    const entry = { ...value, id: `mem-${randomUUID()}`, version: 1, owner: this.store.owner, domain: this.store.domain,
      mode, createdAt: at, times: { event: evidenceAt }, sources: verdict.spans.map(({ quote, session, at: sourceAt, ...ref }) => ref) };
    entry.hash = digest([entry.body, entry.sources, entry.scope, entry.environment, entry.metadata]);
    this.store.db.prepare("INSERT INTO memory_entry VALUES (?,?,?,?,'active',?)").run(entry.id, entry.version, mode, dimension, encode(entry));
    const source = this.store.db.prepare('INSERT OR IGNORE INTO memory_entry_source VALUES (?,?,?)');
    for (const ref of entry.sources) source.run(entry.id, ref.id, ref.version);
    this.store.db.prepare('INSERT INTO memory_entry_search VALUES (?,?)').run(entry.id, tokens(`${entry.metadata.dimension} ${entry.body}`).join(' '));
    const linked = verdict.decision === 'supersede' ? verdict.supersedes : verdict.compared.filter(item => item.relation === 'conflict');
    const write = this.store.db.prepare('INSERT INTO memory_refutation VALUES (?,?,?,?,?,?,?,?)');
    for (const target of linked) {
      const kind = verdict.decision === 'supersede' ? 'superseded' : 'contradicted';
      write.run(randomUUID(), target.id, target.version, entry.id, entry.version, kind, encode(conditions), at);
      if (kind === 'superseded') this.store.db.prepare("UPDATE memory_entry SET status='superseded' WHERE id=? AND version=?").run(target.id, target.version);
    }
    return { decision: verdict.decision, entry: this._project(this._row(entry.id), access) };
  }

  _row(id) { return this.store.db.prepare('SELECT * FROM memory_entry WHERE id=?').get(id); }

  _supported(row, access, { activeSource = true } = {}) {
    if (!row) return null;
    const entry = JSON.parse(row.data);
    if (!this.store._permits(entry, access)) return null;
    const excerpts = [];
    for (const ref of entry.sources) {
      const source = this.store._evaluate(ref.id, access, { version: ref.version }, new Set());
      if (!source || activeSource && source.status !== 'verified') return null;
      excerpts.push(source.record.body.slice(ref.start, ref.end));
    }
    return excerpts.join('\n') === entry.body ? entry : null;
  }

  _project(row, access) {
    const sourceCurrent = this._supported(row, access);
    const entry = sourceCurrent ?? (access.admin === true ? this._supported(row, access, { activeSource: false }) : null);
    if (!entry) return null;
    const all = this.store.db.prepare(`SELECT * FROM memory_refutation
      WHERE (target_id=? AND target_version=?) OR (basis_id=? AND basis_version=?)`).all(entry.id, entry.version, entry.id, entry.version);
    const refutations = [];
    for (const ref of all) {
      const peer = this._row(ref.target_id === entry.id ? ref.basis_id : ref.target_id);
      if (peer?.status === 'withdrawn' || !this._supported(peer, access)) continue;
      refutations.push({ targetId: ref.target_id, targetVersion: ref.target_version, basisId: ref.basis_id,
        basisVersion: ref.basis_version, kind: ref.kind, conditions: JSON.parse(ref.conditions), at: ref.at });
    }
    const contested = all.some(ref => {
      if (ref.kind !== 'contradicted') return false;
      const peer = this._row(ref.target_id === entry.id ? ref.basis_id : ref.target_id);
      if (peer?.status !== 'active') return false;
      // A hidden peer still blocks recall. A source proven stale no longer does.
      return JSON.parse(peer.data).sources.every(source => {
        const current = this.store._raw(source.id);
        return current?.version === source.version && !['deleted', 'revoked'].includes(current.status);
      });
    });
    const applicable = !compareEnvironment(entry.environment, access.environment).length && !checkConditions(entry.metadata.conditions, access).length;
    if (!access.admin && (row.status !== 'active' || contested || !applicable || !sourceCurrent)) return null;
    const usageCount = access.admin ? this.usage?.summary(entry.id).recalls ?? 0 : 0;
    const aged = Date.now() - Date.parse(entry.createdAt) > 180 * 86400000;
    const orphanEligible = access.admin && row.status === 'active' && !!sourceCurrent && aged && !usageCount && !all.length
      && !this.store.db.prepare('SELECT 1 FROM propagation_refs WHERE target_id=? LIMIT 1').get(entry.id)
      && entry.sources.every(ref => {
        const source = this.store._raw(ref.id);
        return source && source.metadata?.actor !== 'user' && source.metadata?.eventType !== 'user/message' && source.metadata?.retention?.hold !== true;
      });
    return { ...entry, status: !sourceCurrent ? 'source-changed' : !applicable ? 'outside-conditions' : row.status,
      evidenceState: evidenceState({ usageCount, refutations: contested ? [{}] : [], lastReadAt: orphanEligible ? entry.createdAt : null }), usageCount, refutations };
  }

  list({ query = '', limit = 20, cursor, orphans = false } = {}, access) {
    this.store._assert(access);
    if (typeof query !== 'string' || query.length > 512 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50
      || cursor !== undefined && (!Number.isSafeInteger(cursor) || cursor < 1) || typeof orphans !== 'boolean') throw invalid('Invalid curation page.');
    if (orphans && access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Retention review requires authenticated owner access.');
    if (!this.exists()) return { entries: [], nextCursor: null, scanned: 0 };
    const terms = tokens(query).slice(0, 32).map(term => `"${term}"`).join(' OR ');
    if (query.trim() && !terms) return { entries: [], nextCursor: null, scanned: 0 };
    return this.store._snapshot(() => {
      const mode = access.mode ?? 'real', before = cursor ?? Number.MAX_SAFE_INTEGER;
      const rows = terms ? this.store.db.prepare(`SELECT e.rowid AS position,e.* FROM memory_entry_search s
        JOIN memory_entry e ON s.id=e.id WHERE memory_entry_search MATCH ? AND e.mode=? AND e.rowid<? ORDER BY e.rowid DESC LIMIT 201`).all(terms, mode, before)
        : this.store.db.prepare('SELECT rowid AS position,* FROM memory_entry WHERE mode=? AND rowid<? ORDER BY rowid DESC LIMIT 201').all(mode, before);
      const entries = [];
      let scanned = 0;
      for (const row of rows.slice(0, 200)) {
        scanned++;
        const projected = this._project(row, access);
        if (projected && (!orphans || projected.evidenceState === 'orphan')) entries.push(projected);
        if (entries.length === limit) break;
      }
      return { entries, nextCursor: rows.length > scanned ? rows[scanned - 1].position : null, scanned };
    });
  }

  read(id, access) {
    this.store._assert(access);
    if (typeof id !== 'string') throw invalid('A memory id is required.');
    return this.exists() ? this.store._snapshot(() => this._project(this._row(id), access)) : null;
  }

  withdraw(id, version, access) {
    this.store._assert(access);
    if (access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Memory withdrawal requires owner review.');
    if (!this.exists()) return null;
    return this.store._transaction(() => {
      const row = this._row(id), entry = this._supported(row, access, { activeSource: false });
      if (!entry) return null;
      validateScope(entry.scope, access);
      if (entry.version !== version) throw new StoneError('VERSION_CONFLICT', 'The memory has changed.');
      this.store.db.prepare("UPDATE memory_entry SET status='withdrawn' WHERE id=?").run(id);
      return { id, version, status: 'withdrawn' };
    });
  }
}
