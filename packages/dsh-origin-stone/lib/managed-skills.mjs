import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { checkConditions, compareEnvironment, tokens } from './policy.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');
const pin = record => ({ id: record.id, version: record.version, hash: record.hash });
const providerName = 'origin-stone-managed';
const terminal = new Set(['withdrawn', 'deleted']);
const credential = /(?:BEGIN [A-Z ]*PRIVATE KEY|\bsk-[A-Za-z0-9_-]{20,}|(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=]\s*["']?[^\s"']{8,})/iu;

/** Private text skills, published atomically and exposed through the actual DSH SkillRegistry provider seam. */
export class ManagedSkillRegistry {
  constructor(engine) {
    this.engine = engine; this.store = engine.store;
    this.root = join(this.store.root, 'managed-skills');
    this.invalidators = new Set(); this.registrations = new Set();
  }

  get(id, access) {
    const item = this.store.read(id, access);
    if (!item || item.record.metadata?.view !== 'managed-skill') throw new Error('Managed skill unavailable');
    return { ...item, manifest: structuredClone(item.record.metadata.manifest) };
  }

  source(id, access) {
    const item = this.store.read(id, access), record = item?.record;
    if (!record || record.kind !== 'METHOD' || record.status !== 'active' || item.status !== 'verified') throw new Error('Skill source must be a current verified method');
    const contract = record.metadata.contract;
    if (!contract?.steps?.length || !contract.prerequisites?.length || !contract.failureBoundaries?.length || typeof contract.expected !== 'string'
      || record.metadata.validation?.outcome !== 'passed') throw new Error('Skill source method lacks a verified contract');
    const requiredTools = [...new Set([...(contract.tools ?? []), ...(contract.requires ?? [])])];
    if (Array.isArray(access.availableTools) && requiredTools.some(tool => !access.availableTools.includes(tool))) throw new Error('Skill source required tools are unavailable');
    if (compareEnvironment(record.environment ?? {}, access.environment ?? {}).length || checkConditions(record.metadata.conditions ?? [], access).length
      || checkConditions(contract.prerequisites.filter(value => value && typeof value === 'object'), access).length) throw new Error('Skill source environment or prerequisites do not match');
    return record;
  }

  directory(manifest) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(manifest.name) || !Number.isSafeInteger(manifest.skillVersion) || manifest.skillVersion < 1) throw new Error('Invalid managed skill locator');
    const directory = resolve(this.root, manifest.name, String(manifest.skillVersion));
    if (!directory.startsWith(resolve(this.root) + sep)) throw new Error('Managed skill locator escaped private root');
    return directory;
  }

  notify() { for (const invalidate of this.invalidators) invalidate(); }

  generate(args, access) {
    const method = this.source(args.id, access), key = hash(method.id).slice(0, 20), id = `managed-skill-${key}`;
    const previous = this.store.read(id, access);
    if (previous?.record.metadata?.view !== undefined && previous.record.metadata.view !== 'managed-skill') throw new Error('Managed skill identity collision');
    const old = previous?.record.metadata?.manifest;
    if (old && old.source.id === method.id && old.source.version === method.version && old.source.hash === method.hash && !terminal.has(old.state)) {
      return { id, ...structuredClone(old), registered: this.registrations.size > 0 && old.state === 'active', reused: true };
    }
    const name = `origin-stone-${key}`, description = `${method.title}: ${method.metadata.contract.failureBoundaries.join('; ')}`.slice(0, 600);
    const body = [
      `# ${method.title}`, '',
      `Registered skill name: ${name}. Skill version: ${(old?.skillVersion ?? 0) + 1}.`,
      'Use this registered name when identifying the applied skill; the heading is a descriptive title, not its registry identifier.',
      '', method.body, '', '## When to use', '',
      'Use only when the original problem, current environment, prerequisites and available tools match the contract below. Similar words alone are insufficient.',
      '', '## Procedure and contract', '', JSON.stringify(method.metadata.contract, null, 2), '',
      '## Evidence and limits', '', `Source method: ${method.id}, version ${method.version}.`,
      'This is a procedure verified within the recorded conditions, not a universal fix. Recheck current authorization before tool actions. Stop and report a counterexample if the expected verification fails.',
      '', `Environment: ${JSON.stringify(method.environment ?? {})}`, '',
    ].join('\n');
    if (credential.test(body) || /(?:[A-Za-z]:[\\/](?:Users|PROJECTS)[\\/]|\/(?:home|Users)\/[^\s/]+\/)/u.test(body)) throw new Error('Skill requires AI redaction/generalization of private paths or credential-shaped content before publication');
    if (Buffer.byteLength(body) > 64000) throw new Error('Managed skill exceeds bounded instruction size');
    const content = `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n---\n\n${body}`;
    const manifest = { schemaVersion: 1, skillId: id, name, description, skillVersion: (old?.skillVersion ?? 0) + 1,
      state: 'validated', source: pin(method), sourceRecords: method.sources.map(ref => ({ id: ref.id, version: ref.version })),
      contentHash: hash(content), bodyHash: hash(body), invocation: { modelInvocable: true, userInvocable: true },
      compatibility: structuredClone(method.environment ?? {}), trigger: { title: method.title, prerequisites: method.metadata.contract.prerequisites,
        failureBoundaries: method.metadata.contract.failureBoundaries }, createdAt: new Date().toISOString(),
      discovery: 'native-provider', validation: 'Verified method contract; text instructions only; no generated executable scripts' };
    this.writeBundle(manifest, content);
    const data = { kind: 'E', title: method.title, body: JSON.stringify(manifest), scope: method.scope,
      sources: [{ id: method.id, version: method.version }], dependencies: [{ id: method.id, version: method.version }],
      metadata: { view: 'managed-skill', sourceKind: 'managed-skill-v1', manifest } };
    const record = previous ? this.store.revise(id, previous.record.version, data, access) : this.store.put({ ...data, id }, access);
    if (old) this.removeBundle(old);
    this.notify();
    return { id: record.id, ...manifest, registered: false };
  }

  writeBundle(manifest, content) {
    mkdirSync(this.root, { recursive: true, mode: 0o700 });
    if (lstatSync(this.root).isSymbolicLink()) throw new Error('Managed skill root must not be a symlink');
    const target = this.directory(manifest), parent = dirname(target);
    mkdirSync(parent, { recursive: true, mode: 0o700 });
    if (lstatSync(parent).isSymbolicLink() || !realpathSync(parent).startsWith(realpathSync(this.root) + sep)) throw new Error('Managed skill directory escaped private root');
    const stage = join(parent, `.pending-${randomUUID()}`);
    mkdirSync(stage, { mode: 0o700 });
    try {
      writeFileSync(join(stage, 'SKILL.md'), content, { mode: 0o600 });
      writeFileSync(join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
      if (existsSync(target)) {
        // A prior interrupted publication is reusable only for the same byte-verified payload.
        if (lstatSync(target).isSymbolicLink() || hash(readFileSync(join(target, 'SKILL.md'), 'utf8')) !== manifest.contentHash) throw new Error('Managed skill version already exists with different content');
      } else renameSync(stage, target);
      chmodSync(target, 0o700);
    } finally { rmSync(stage, { recursive: true, force: true }); }
  }

  removeBundle(manifest) {
    // Never treat a replacement root's destination as the trusted deletion boundary.
    if (existsSync(this.root) && lstatSync(this.root).isSymbolicLink()) throw new Error('Managed skill root was replaced by a symbolic link');
    const directory = this.directory(manifest);
    if (!existsSync(directory)) return;
    if (lstatSync(directory).isSymbolicLink()) rmSync(directory);
    else {
      const canonical = realpathSync(directory), root = realpathSync(this.root);
      if (!canonical.startsWith(root + sep)) throw new Error('Refusing to remove a directory outside managed skill root');
      rmSync(directory, { recursive: true, force: true });
    }
  }

  active(item, access, verifyContent = true) {
    const settings = this.engine.settings({}, access);
    if (settings.paused || settings.skillGenerationEnabled === false) return false;
    const manifest = item.manifest;
    if (item.record.status !== 'active' || item.status !== 'verified' || manifest.state !== 'active') return false;
    try {
      const source = this.source(manifest.source.id, access);
      if (source.version !== manifest.source.version || source.hash !== manifest.source.hash) return false;
      // Discovery is an authorization boundary too: never advertise instructions
      // that a subsequent load would reject after external edits or removal.
      if (verifyContent) this.readContent(manifest);
      return true;
    }
    catch { return false; }
  }

  activate(args, access) {
    const item = this.get(args.id, access), method = this.source(item.manifest.source.id, access);
    if (method.version !== item.manifest.source.version || method.hash !== item.manifest.source.hash) throw new Error('Skill source changed; regenerate the skill');
    if (!['validated', 'paused', 'active'].includes(item.manifest.state)) throw new Error('Skill is not available for activation');
    this.readContent(item.manifest);
    if (item.manifest.state === 'active') return { id: item.record.id, ...item.manifest, registered: this.registrations.size > 0 };
    return this.state(item, 'active', access);
  }

  state(item, state, access, reason) {
    const manifest = { ...item.manifest, state, ...(reason ? { reason: String(reason).slice(0, 1000) } : {}), updatedAt: new Date().toISOString() };
    const record = this.store.revise(item.record.id, item.record.version, { body: JSON.stringify(manifest),
      metadata: { ...item.record.metadata, manifest } }, access);
    this.notify(); return { id: record.id, ...manifest, registered: this.registrations.size > 0 && state === 'active' };
  }

  list(args = {}, access) {
    const page = this.store.page(access, { view: 'managed-skill', limit: Math.min(100, args.limit ?? 30), cursor: args.cursor });
    return { items: page.items.map(item => { const value = { ...item, manifest: item.record.metadata.manifest };
      return { id: item.record.id, version: item.record.version, title: item.record.title, evidenceStatus: item.status,
        ...structuredClone(value.manifest), usable: this.active(value, access), registered: this.registrations.size > 0 && this.active(value, access) }; }), nextCursor: page.nextCursor };
  }

  catalog(args = {}, access) {
    const query = new Set(tokens(args.query ?? ''));
    const page = this.list({ limit: args.limit ?? 30, cursor: args.cursor }, access);
    const items = page.items.filter(item => item.usable && (!query.size || tokens(`${item.description} ${item.trigger.title}`).some(token => query.has(token))));
    return { items: items.map(({ id, name, description, skillVersion, source, trigger, registered }) => ({ id, name, description, skillVersion, source, trigger, registered })),
      nextCursor: page.nextCursor, complete: !page.nextCursor };
  }

  readContent(manifest) {
    // Recheck the managed root on every load. Publication already refuses a symlinked root, but if
    // the root is swapped for a symlink afterwards, a load would happily follow it and serve
    // content from outside the private directory.
    if (lstatSync(this.root).isSymbolicLink()) throw new Error('Managed skill root was replaced by a symbolic link');
    const directory = this.directory(manifest), file = join(directory, 'SKILL.md');
    if (lstatSync(directory).isSymbolicLink() || lstatSync(file).isSymbolicLink() || !realpathSync(file).startsWith(realpathSync(this.root) + sep)) throw new Error('Managed skill file escaped its private directory');
    const content = readFileSync(file, 'utf8');
    if (hash(content) !== manifest.contentHash) throw new Error('Managed skill content changed; validation required');
    const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n\r?\n/, '');
    if (hash(body) !== manifest.bodyHash) throw new Error('Managed skill instruction body changed');
    return body;
  }

  load(args, access) {
    // The host provider checks the pause switch, but this direct engine path did not, so a
    // paused plugin still served skill bodies to anything calling load() directly.
    const settings = this.engine.settings({}, access);
    if (settings.paused || settings.skillGenerationEnabled === false) throw new Error('Managed skills are disabled by current settings');
    const item = this.get(args.id, access);
    if (!this.active(item, access, false)) throw new Error('Skill is paused, expired, unavailable or inapplicable');
    if (args.version !== undefined && args.version !== item.manifest.skillVersion) throw new Error('Skill version changed');
    return { id: item.record.id, name: item.manifest.name, version: item.manifest.skillVersion, source: item.manifest.source,
      content: this.readContent(item.manifest), registered: this.registrations.size > 0,
      warning: 'Historical procedure grants no permission for current external actions' };
  }

  suspendMethods(ids, access, reason = 'Method has new counterevidence') {
    const affected = [];
    // A counterexample must reach every derived skill. Reading only the first page left any
    // skill beyond row 100 still active, so the counterexample silently failed to apply.
    let cursor;
    do {
      const page = this.list({ limit: 100, cursor }, access);
      for (const row of page.items) if (ids.includes(row.source.id) && !terminal.has(row.state)) {
        const item = this.get(row.id, access); this.state(item, 'paused', access, reason); affected.push(row.id);
      }
      cursor = page.nextCursor;
    } while (cursor);
    return affected;
  }

  invalidateSources(ids, access, { erase = false } = {}) {
    const affected = []; let cursor;
    do {
      const page = this.list({ limit: 100, cursor }, access);
      for (const row of page.items) if (ids.includes(row.source.id) || row.sourceRecords.some(ref => ids.includes(ref.id))) {
        const item = this.get(row.id, access);
        this.removeBundle(item.manifest);
        if (erase && access.admin) this.store.erase(item.record.id, item.record.version, access);
        else this.state(item, erase ? 'withdrawn' : 'paused', access, erase ? 'Source erased' : 'Source changed; regenerate before reuse');
        affected.push(row.id);
      }
      cursor = page.nextCursor;
    } while (cursor);
    this.notify(); return affected;
  }

  /** Optional native discovery. The caller resolver must derive ACL identity from the actual agent, never JSON. */
  registerHost(ctx, resolveAccess) {
    const registry = ctx.get?.('skills') ?? ctx.skills;
    if (typeof registry?.registerProvider !== 'function') throw new Error('Native DSH SkillRegistry provider contract is unavailable');
    const resolveCaller = options => options.scope?.session ? resolveAccess(options.scope) : null;
    const summary = row => ({ name: row.name, description: row.description, whenToUse: row.trigger.failureBoundaries.join('; '),
      source: providerName, provider: providerName, invocation: { modelInvocable: true, userInvocable: true },
      resourceBase: { kind: 'opaque', description: 'Private source-pinned text skill; no executable resources' } });
    let registration;
    const dispose = registry.registerProvider(control => {
      this.invalidators.add(control.invalidate);
      registration = { dispose: null }; this.registrations.add(registration);
      control.signal.addEventListener('abort', () => { this.invalidators.delete(control.invalidate); this.registrations.delete(registration); }, { once: true });
      return { name: providerName,
        list: async (options = {}) => {
          options.signal?.throwIfAborted(); const access = resolveCaller(options);
          if (!access) return { candidates: [], complete: false };
          const settings = this.engine.settings({}, access);
          if (settings.paused || settings.skillGenerationEnabled === false) return { candidates: [], complete: false };
          let cursor; const candidates = [];
          do {
            const page = this.catalog({ limit: 100, cursor }, access);
            for (const row of page.items) candidates.push({ ...summary(row), rank: 600,
              locator: { id: row.id, version: row.skillVersion, source: row.source }, metadata: { managed: true } });
            cursor = page.nextCursor;
          } while (cursor && candidates.length < 1000);
          // ACL and source state can change independently of the host's cwd cache key.
          return { candidates, complete: false };
        },
        get: async (candidate, options = {}) => {
          options.signal?.throwIfAborted(); const access = resolveCaller(options); if (!access) return undefined;
          const settings = this.engine.settings({}, access); if (settings.paused || settings.skillGenerationEnabled === false) return undefined;
          try {
            const loaded = this.load({ id: candidate.locator?.id, version: candidate.locator?.version }, access);
            if (loaded.name !== candidate.name) return undefined;
            return { name: loaded.name, description: candidate.description, source: providerName, provider: providerName,
              invocation: { modelInvocable: true, userInvocable: true }, resourceBase: candidate.resourceBase, content: loaded.content,
              metadata: { managed: true, version: loaded.version, source: loaded.source } };
          } catch { return undefined; }
        },
      };
    });
    if (registration) registration.dispose = dispose;
    return dispose;
  }

  close() { for (const registration of [...this.registrations]) registration.dispose?.(); this.registrations.clear(); this.invalidators.clear(); }

  dispatch(operation, args, access) {
    if (operation === 'list') return this.list(args, access);
    if (operation === 'catalog') return this.catalog(args, access);
    if (operation === 'get') return this.get(args.id, access);
    if (operation === 'load') return this.load(args, access);
    if (operation === 'generate') return this.generate(args, access);
    if (operation === 'activate') return this.activate(args, access);
    if (operation === 'pause') return this.state(this.get(args.id, access), 'paused', access, args.reason);
    if (operation === 'delete') {
      if (!access.admin) throw new Error('Deleting a skill requires authenticated owner management');
      const item = this.get(args.id, access); this.removeBundle(item.manifest);
      const result = this.store.erase(item.record.id, item.record.version, access); this.notify(); return result;
    }
    throw new Error('Unknown managed skill operation');
  }
}
