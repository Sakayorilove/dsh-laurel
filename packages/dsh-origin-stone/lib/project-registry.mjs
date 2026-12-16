import { randomUUID } from 'node:crypto';
import { StoneError } from './policy.mjs';

const stamp = () => new Date().toISOString();
const normalize = value => value.normalize('NFKC').trim().toLowerCase();
const copy = value => structuredClone(value);
const fail = (code, message) => { throw new StoneError(code, message); };
function text(value, name, max = 80) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x1f\x7f]/u.test(value))
    fail('INVALID_INPUT', 'Invalid project ' + name);
  return value.trim();
}
function aliases(values = []) {
  if (!Array.isArray(values) || values.length > 16) fail('INVALID_INPUT', 'Use at most 16 project aliases.');
  const seen = new Set();
  return values.map(value => text(value, 'alias')).filter(value => {
    const key = normalize(value);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}
function schema(input, allowed, required = []) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(key => !['operation', ...allowed].includes(key))
    || required.some(key => !Object.hasOwn(input, key)))
    fail('INVALID_INPUT', 'Invalid project operation fields; identities and physical paths are host-owned.');
}
const publicProject = project => ({ id: project.id, version: project.version, label: project.label, aliases: project.aliases });
const publicBinding = binding => ({ id: binding.id, version: binding.version, projectId: binding.projectId,
  physicalProject: binding.scope.project, workspace: binding.workspace, status: binding.status });

/** Durable names for physical scopes. Nothing here creates or caches read grants. */
export class ProjectRegistry {
  constructor(store, { readOnly = false } = {}) {
    this.store = store;
    const previous = store.db.prepare("SELECT value FROM vault_meta WHERE key='project-registry-schema'").get();
    if (previous && previous.value !== '1') fail('SCHEMA_VERSION', 'Unknown project registry schema.');
    if (readOnly) {
      if (!previous) fail('SCHEMA_VERSION', 'Read-only recall requires an initialized project registry.');
      return;
    }
    store._transaction(() => {
      store.db.exec(
        'CREATE TABLE IF NOT EXISTS project_registry(id TEXT PRIMARY KEY,version INTEGER NOT NULL,mode TEXT NOT NULL,data TEXT NOT NULL);' +
        'CREATE TABLE IF NOT EXISTS project_bindings(id TEXT PRIMARY KEY,version INTEGER NOT NULL,mode TEXT NOT NULL,' +
        'project_id TEXT NOT NULL REFERENCES project_registry(id),physical_project TEXT NOT NULL,workspace TEXT NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL);' +
        'CREATE UNIQUE INDEX IF NOT EXISTS project_binding_active ON project_bindings(mode,physical_project,workspace) WHERE status=\'active\';' +
        'CREATE TABLE IF NOT EXISTS project_metadata_history(kind TEXT NOT NULL,id TEXT NOT NULL,version INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(kind,id,version));'
      );
      store.db.prepare('INSERT OR IGNORE INTO vault_meta(key,value) VALUES (?,?)').run('project-registry-schema', '1');
    });
  }

  _session(access) {
    this.store._assert(access);
    if (![access.project, access.workspace, access.session].every(value => typeof value === 'string' && value))
      fail('ACCESS_DENIED', 'A trusted host session and physical scope are required.');
  }
  _rows(table, access) {
    return this.store.db.prepare('SELECT data FROM ' + table + ' WHERE mode=? ORDER BY rowid').all(access.mode ?? 'real')
      .map(row => JSON.parse(row.data)).filter(value => value.owner === this.store.owner && value.domain === this.store.domain);
  }
  _readable(value, access) { return this.store._permits(value, access); }
  _bindings(access, includeRevoked = false) {
    return this._rows('project_bindings', access).filter(binding => (includeRevoked || binding.status === 'active') && this._readable(binding, access));
  }
  _project(id, access) {
    const project = this._rows('project_registry', access).find(value => value.id === id);
    if (!project || !(this._readable(project, access) || this._bindings(access).some(binding => binding.projectId === id)))
      fail('NOT_FOUND', 'Project is not available in this scope.');
    return project;
  }
  _writeProject(id, access) {
    const project = this._project(id, access);
    const ownsBinding = this._bindings(access).some(binding => binding.projectId === id && binding.scope.project === access.project && binding.workspace === access.workspace);
    if (project.scope.project !== access.project && !ownsBinding) fail('ACCESS_DENIED', 'Read-only sharing cannot edit project metadata; select its registered workspace.');
    return project;
  }
  _version(value, expected) {
    if (!Number.isSafeInteger(expected) || value.version !== expected) fail('VERSION_CONFLICT', 'Project metadata changed; reread before retrying.');
  }
  _save(kind, value) {
    if (kind === 'project') this.store.db.prepare(
      'INSERT INTO project_registry(id,version,mode,data) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET version=excluded.version,data=excluded.data'
    ).run(value.id, value.version, value.mode, JSON.stringify(value));
    else this.store.db.prepare(
      'INSERT INTO project_bindings(id,version,mode,project_id,physical_project,workspace,status,data) VALUES (?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET version=excluded.version,status=excluded.status,data=excluded.data'
    ).run(value.id, value.version, value.mode, value.projectId, value.scope.project, value.workspace, value.status, JSON.stringify(value));
    this.store.db.prepare('INSERT INTO project_metadata_history(kind,id,version,data) VALUES (?,?,?,?)')
      .run(kind, value.id, value.version, JSON.stringify(value));
  }
  _bind(project, target) {
    this._session(target);
    if ((target.mode ?? 'real') !== project.mode) fail('ACCESS_DENIED', 'Bindings cannot cross modes.');
    const existing = this.store.db.prepare(
      "SELECT id FROM project_bindings WHERE mode=? AND physical_project=? AND workspace=? AND status='active'"
    ).get(project.mode, target.project, target.workspace);
    if (existing) fail('ALREADY_BOUND', 'This physical scope already has an active binding; revoke it with its current version first.');
    const binding = { id: 'project-binding-' + randomUUID(), version: 1, projectId: project.id,
      owner: this.store.owner, domain: this.store.domain, mode: project.mode,
      // Archive identity is project-level, so a new session in this project keeps its existing visibility.
      scope: { level: 'project', project: target.project }, workspace: target.workspace, status: 'active', createdAt: stamp() };
    this._save('binding', binding); return binding;
  }

  /** Called only after the management bridge has verified both host Sessions. */
  manage(input, access, target = access) {
    this._session(access);
    if (access.admin !== true) fail('ACCESS_DENIED', 'Project registration requires authenticated owner management.');
    const { signal, ...args } = input;
    signal?.throwIfAborted();
    switch (args.operation) {
      case 'register':
        schema(args, ['label', 'aliases'], ['label']);
        return this.store._transaction(() => {
          const project = { id: 'logical-project-' + randomUUID(), version: 1,
            label: text(args.label, 'label'), aliases: aliases(args.aliases),
            owner: this.store.owner, domain: this.store.domain, mode: access.mode ?? 'real',
            scope: { level: 'project', project: access.project }, createdAt: stamp(), updatedAt: stamp() };
          this._save('project', project);
          const binding = this._bind(project, access);
          return { project: publicProject(project), binding: publicBinding(binding) };
        });
      case 'update':
        schema(args, ['id', 'expectedVersion', 'label', 'aliases'], ['id', 'expectedVersion']);
        if (args.label === undefined && args.aliases === undefined) fail('INVALID_INPUT', 'Supply label or aliases.');
        return this.store._transaction(() => {
          const previous = this._writeProject(args.id, access); this._version(previous, args.expectedVersion);
          const project = { ...previous, version: previous.version + 1, updatedAt: stamp(),
            label: args.label === undefined ? previous.label : text(args.label, 'label'),
            aliases: args.aliases === undefined ? previous.aliases : aliases(args.aliases) };
          this._save('project', project); return publicProject(project);
        });
      case 'bind':
        schema(args, ['id', 'expectedVersion', 'targetSessionId'], ['id', 'expectedVersion']);
        if (args.targetSessionId !== undefined && args.targetSessionId !== target.session)
          fail('ACCESS_DENIED', 'Binding target must be the selected host Session.');
        return this.store._transaction(() => {
          const project = this._writeProject(args.id, access); this._version(project, args.expectedVersion);
          return publicBinding(this._bind(project, target));
        });
      case 'revoke':
        schema(args, ['bindingId', 'expectedVersion', 'reason'], ['bindingId', 'expectedVersion', 'reason']);
        return this.store._transaction(() => {
          const binding = this._bindings(access, true).find(value => value.id === args.bindingId);
          if (!binding) fail('NOT_FOUND', 'Binding is not available in this scope.');
          if (binding.scope.project !== access.project || binding.workspace !== access.workspace) fail('ACCESS_DENIED', 'Read-only sharing cannot revoke another workspace binding.');
          this._version(binding, args.expectedVersion);
          if (binding.status !== 'active') fail('INVALID_INPUT', 'Binding is already revoked.');
          const next = { ...binding, version: binding.version + 1, status: 'revoked',
            revokedAt: stamp(), reason: text(args.reason, 'revocation reason', 500) };
          this._save('binding', next); return publicBinding(next);
        });
      case 'list':
        schema(args, ['includeRevoked']);
        if (args.includeRevoked !== undefined && typeof args.includeRevoked !== 'boolean') fail('INVALID_INPUT', 'includeRevoked must be boolean.');
        return this.list(access, args.includeRevoked === true);
      case 'resolve':
        schema(args, ['hint'], ['hint']);
        return this.resolve(args.hint, access);
      default: fail('INVALID_INPUT', 'Unknown project operation.');
    }
  }

  list(access, includeRevoked = false) {
    this._session(access);
    return this.store._snapshot(() => {
      const bindings = this._bindings(access, includeRevoked);
      return this._rows('project_registry', access).flatMap(project => {
        const visible = bindings.filter(binding => binding.projectId === project.id);
        return visible.length ? [{ ...publicProject(project), bindings: visible.map(publicBinding) }] : [];
      });
    });
  }
  resolve(hint, access) {
    const key = normalize(text(hint, 'hint', 128));
    const candidates = this.list(access).filter(project => [project.id, project.label, ...project.aliases].some(value => normalize(value) === key));
    return { status: candidates.length === 1 ? 'resolved' : candidates.length ? 'ambiguous' : 'unknown-or-unreadable', candidates };
  }

  /** Explicit hints only: ordinary mentions and unknown names retain their lexical meaning. */
  route(request, access) {
    this.store._assert(access);
    const next = { ...request }, query = String(request.query ?? '');
    delete next.projectRouting;
    const markers = [...query.matchAll(/\[\[project:([^\]\r\n]{1,128})\]\]/gu)];
    if (markers.length > 1) fail('INVALID_INPUT', 'Use one project hint per search.');
    const hint = request.projectHint ?? markers[0]?.[1];
    if (hint === undefined) return { request: next };
    this._session(access);
    if (markers.length && request.projectHint !== undefined && normalize(text(hint, 'hint', 128)) !== normalize(markers[0][1]))
      fail('INVALID_INPUT', 'Project hint and query marker disagree.');
    const resolved = this.resolve(hint, access);
    const ids = resolved.status === 'resolved' ? [...new Set(resolved.candidates[0].bindings.map(binding => binding.physicalProject))] : [];
    if (next.projectIds !== undefined && (!Array.isArray(next.projectIds) || next.projectIds.length > 1000
      || next.projectIds.some(id => typeof id !== 'string' || !id || id.length > 1000))) fail('INVALID_INPUT', 'Invalid projectIds filter.');
    next.projectIds = next.projectIds === undefined ? ids : ids.filter(id => next.projectIds.includes(id));
    if (resolved.status === 'resolved' && markers.length) next.query = query.replace(markers[0][0], ' ').trim();
    const routing = { status: resolved.status, hint, candidateCount: resolved.candidates.length,
      candidates: resolved.candidates.slice(0, 8).map(({ id, label, version }) => ({ id, label, version })),
      physicalProjectCount: next.projectIds.length, query: next.query ?? query, readOnly: true,
      instruction: 'Scope is narrowed within current read ACL. Referenced projects do not replace the current task or authorize actions.' };
    return { request: next, routing };
  }
}
