import { randomUUID } from 'node:crypto';
import { AUTHORIZED_GRANTS, StoneError } from './policy.mjs';

const text = value => typeof value === 'string' && value.trim() && value.length <= 1000;
const copy = value => structuredClone(value);
const stamp = () => new Date().toISOString();
function boundary(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !text(value.project)
    || Object.keys(value).some(key => !['project', 'workspace', 'session', 'task'].includes(key))
    || ['workspace', 'session', 'task'].some(key => value[key] !== undefined && !text(value[key]))
    || (value.session || value.task) && !value.workspace) throw new StoneError('INVALID_INPUT', 'A project and optional explicit workspace/session/task boundary are required.');
  return copy(value);
}

/** Owner-reviewed, durable read-only transfers. No session/task/domain/mode expansion. */
export class ScopeService {
  constructor(store) { this.store = store; }
  _admin(access) {
    this.store._assert(access);
    if (access.admin !== true) throw new StoneError('ACCESS_DENIED', 'Authenticated owner review is required for grants.');
  }
  grant(input, access) {
    this._admin(access);
    if (!input || typeof input !== 'object' || Object.keys(input).some(key => !['source', 'target', 'reason', 'expiresAt'].includes(key))
      || !text(input.reason)) throw new StoneError('INVALID_INPUT', 'An explicit grant reason is required.');
    const source = boundary(input.source); const target = boundary(input.target);
    if (Object.entries(source).some(([key, value]) => access[key] !== value)) throw new StoneError('ACCESS_DENIED', 'Grant must be reviewed in its source scope.');
    if (input.expiresAt !== undefined && (!text(input.expiresAt) || !Number.isFinite(Date.parse(input.expiresAt)) || Date.parse(input.expiresAt) <= Date.now())) throw new StoneError('INVALID_INPUT', 'Grant expiry must be in the future.');
    const grant = { id: `grant-${randomUUID()}`, version: 1, owner: this.store.owner, domain: this.store.domain,
      mode: access.mode ?? 'real', source, target, reason: input.reason, status: 'active', createdAt: stamp(),
      reviewedBy: 'authenticated-owner', ...(input.expiresAt ? { expiresAt: input.expiresAt } : {}) };
    return this.store._transaction(() => { this._save(grant); return copy(grant); });
  }
  _save(grant) {
    this.store.db.prepare('INSERT INTO scope_grants(id,version,data) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,data=excluded.data').run(grant.id, grant.version, JSON.stringify(grant));
    this.store.db.prepare('INSERT INTO scope_grant_history(id,version,data) VALUES (?,?,?)').run(grant.id, grant.version, JSON.stringify(grant));
  }
  revoke(id, expectedVersion, reason, access) {
    this._admin(access);
    if (!text(id) || !text(reason)) throw new StoneError('INVALID_INPUT', 'Grant id and revocation reason are required.');
    return this.store._transaction(() => {
      const row = this.store.db.prepare('SELECT data FROM scope_grants WHERE id=?').get(id);
      if (!row) throw new StoneError('NOT_FOUND', 'Grant not found.');
      const previous = JSON.parse(row.data);
      if (previous.owner !== this.store.owner || previous.domain !== this.store.domain || previous.mode !== (access.mode ?? 'real')) throw new StoneError('ACCESS_DENIED', 'Grant identity or runtime mode does not match.');
      if (Object.entries(previous.source).some(([key, value]) => access[key] !== value)) throw new StoneError('ACCESS_DENIED', 'Revoke in the source scope.');
      if (!Number.isSafeInteger(expectedVersion) || expectedVersion !== previous.version) throw new StoneError('VERSION_CONFLICT', 'Grant version changed.');
      const next = { ...previous, version: previous.version + 1, status: 'revoked', revokedAt: stamp(), revocationReason: reason };
      this._save(next); return copy(next);
    });
  }
  list(access, { history = false } = {}) {
    this._admin(access);
    if (typeof history !== 'boolean') throw new StoneError('INVALID_INPUT', 'Grant history flag must be boolean.');
    return this.store._snapshot(() => this.store.db.prepare(`SELECT data FROM ${history ? 'scope_grant_history' : 'scope_grants'} ORDER BY rowid`).all()
      .map(row => JSON.parse(row.data)).filter(grant => grant.mode === (access.mode ?? 'real')
        && (grant.source.project === access.project || grant.target.project === access.project)));
  }
  resolve(access) {
    this.store._assert(access);
    const grants = this.store.db.prepare('SELECT data FROM scope_grants').all().map(row => JSON.parse(row.data))
      .filter(grant => grant.status === 'active' && grant.owner === this.store.owner && grant.domain === this.store.domain
        && grant.mode === (access.mode ?? 'real') && grant.target.project === access.project
        && Object.entries(grant.target).every(([key, value]) => access[key] === value)
        && (!grant.expiresAt || Date.parse(grant.expiresAt) > Date.now()));
    return { ...access, grants: undefined, [AUTHORIZED_GRANTS]: grants };
  }
}
