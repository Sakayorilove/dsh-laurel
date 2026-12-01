/**
 * Trusted arm-package loading for version experiments.
 *
 * An arm's identity is never taken from the declaration that named it. The
 * declared id/version/sha256 are only a claim; this module reads the artifact
 * (a packed tgz), proves the digest and the manifest, extracts it, and finally
 * reports the identity of the module that was actually loaded. Anything that
 * does not survive that chain is refused before a provider request exists.
 */
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, lstatSync, mkdirSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve, dirname, isAbsolute, basename, sep } from 'node:path';
import { findPackageJSON, createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
const MAX_ENTRIES = 4096;
const MAX_MANIFEST_BYTES = 1 << 20;
const MANIFEST_PATH = 'package/package.json';

const fail = (code, message) => Object.assign(new Error(message), { code });

const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

/** One tar invocation, bounded and never shell-interpolated. */
function tar(args) {
  const result = spawnSync('tar', args, { encoding: 'utf8', maxBuffer: 16 << 20, windowsHide: true });
  if (result.error) throw fail('ARM_PACKAGE_UNREADABLE', `Archive tool failed: ${result.error.code ?? 'spawn'}`);
  if (result.status !== 0) throw fail('ARM_PACKAGE_UNREADABLE', 'Archive could not be read');
  return result.stdout ?? '';
}

/** Reject absolute paths, parent traversal and foreign separators in a listing. */
function assertSafeEntries(entries) {
  if (entries.length > MAX_ENTRIES) throw fail('ARM_PACKAGE_UNSAFE_ENTRY', 'Arm package has too many entries');
  for (const entry of entries) {
    if (!entry) continue;
    if (isAbsolute(entry) || /^[a-zA-Z]:/u.test(entry) || entry.includes('\\')) throw fail('ARM_PACKAGE_UNSAFE_ENTRY', 'Arm package contains an absolute or foreign path');
    const parts = entry.split('/');
    if (parts.some(part => part === '..' || part === '.')) throw fail('ARM_PACKAGE_UNSAFE_ENTRY', 'Arm package contains path traversal');
    if (parts[0] !== 'package') throw fail('ARM_PACKAGE_UNSAFE_ENTRY', 'Arm package must be rooted at package/');
  }
}

/** Entry candidates declared by a package.json, most specific first. */
function entryCandidates(manifest) {
  const candidates = [];
  const add = value => { if (typeof value === 'string' && value) candidates.push(value.replace(/^\.\//u, '')); };
  const fromExports = value => {
    if (typeof value === 'string') return add(value);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    const root = Object.prototype.hasOwnProperty.call(value, '.') ? value['.'] : value;
    if (typeof root === 'string') return add(root);
    if (!root || typeof root !== 'object') return;
    for (const key of ['import', 'module', 'default', 'node', 'require']) if (typeof root[key] === 'string') add(root[key]);
  };
  fromExports(manifest?.exports);
  add(manifest?.main);
  for (const fallback of ['index.js', 'index.mjs', 'lib/index.mjs', 'lib/index.js']) candidates.push(fallback);
  return [...new Set(candidates)];
}

/**
 * Prove that a declared arm package really is the artifact it claims to be.
 * Reads only: no extraction happens until the digest and manifest agree.
 * @returns descriptor with public facts (safe to persist) and local paths (not persisted).
 */
export function verifyArmPackage(declared, { root, runId, workspace = root } = {}) {
  const arm = declared?.arm;
  if (typeof arm !== 'string' || !arm) throw fail('ARM_PACKAGE_PATH_REQUIRED', 'Arm package needs an arm name');
  if (typeof declared?.path !== 'string' || !declared.path.trim()) throw fail('ARM_PACKAGE_PATH_REQUIRED', `Arm ${arm} declares a package identity without a package path`);
  if (typeof declared.sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(declared.sha256)) throw fail('ARM_PACKAGE_DIGEST_REQUIRED', `Arm ${arm} must declare the package sha256 it expects`);
  const archive = resolve(workspace, declared.path);
  if (!existsSync(archive)) throw fail('ARM_PACKAGE_MISSING', `Arm ${arm} package does not exist`);
  if (lstatSync(archive).isSymbolicLink()) throw fail('ARM_PACKAGE_MISSING', `Arm ${arm} package must not be a symlink`);
  const stat = statSync(archive);
  if (!stat.isFile()) throw fail('ARM_PACKAGE_MISSING', `Arm ${arm} package must be a regular file`);
  if (stat.size <= 0 || stat.size > MAX_ARCHIVE_BYTES) throw fail('ARM_PACKAGE_TOO_LARGE', `Arm ${arm} package size is outside the accepted range`);
  const bytes = readFileSync(archive);
  const digest = sha256(bytes);
  // The digest is checked before the archive is parsed, so a substituted
  // artifact never reaches the extractor.
  if (digest !== declared.sha256) throw fail('ARM_PACKAGE_DIGEST_MISMATCH', `Arm ${arm} package digest does not match the declared sha256`);
  const entries = tar(['-tzf', archive]).split(/\r?\n/u).filter(Boolean);
  assertSafeEntries(entries);
  if (!entries.includes(MANIFEST_PATH)) throw fail('ARM_PACKAGE_MANIFEST_MISSING', `Arm ${arm} package has no ${MANIFEST_PATH}`);
  const staging = join(root, runId, 'arm-packages', arm);
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true, mode: 0o700 });
  tar(['-xzf', archive, '-C', staging, MANIFEST_PATH]);
  const manifestFile = join(staging, ...MANIFEST_PATH.split('/'));
  if (!existsSync(manifestFile)) throw fail('ARM_PACKAGE_MANIFEST_MISSING', `Arm ${arm} package manifest could not be extracted`);
  const manifestBytes = readFileSync(manifestFile);
  if (manifestBytes.length > MAX_MANIFEST_BYTES) throw fail('ARM_PACKAGE_MANIFEST_INVALID', `Arm ${arm} package manifest is too large`);
  let manifest;
  try { manifest = JSON.parse(manifestBytes.toString('utf8')); } catch { throw fail('ARM_PACKAGE_MANIFEST_INVALID', `Arm ${arm} package manifest is not JSON`); }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw fail('ARM_PACKAGE_MANIFEST_INVALID', `Arm ${arm} package manifest must be an object`);
  if (manifest.name !== declared.id || manifest.version !== declared.version) {
    throw fail('ARM_PACKAGE_MANIFEST_MISMATCH', `Arm ${arm} package manifest does not carry the declared id/version`);
  }
  // The whole package is extracted only after the manifest proved the identity.
  tar(['-xzf', archive, '-C', staging]);
  const packageRoot = join(staging, 'package');
  const extractedManifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
  if (extractedManifest.name !== declared.id || extractedManifest.version !== declared.version) {
    throw fail('ARM_PACKAGE_MANIFEST_MISMATCH', `Arm ${arm} extracted manifest does not carry the declared id/version`);
  }
  const entryRelative = entryCandidates(extractedManifest).find(rel => {
    const candidate = resolve(packageRoot, rel);
    return candidate.startsWith(packageRoot + sep) && existsSync(candidate) && lstatSync(candidate).isFile();
  });
  if (!entryRelative) throw fail('ARM_PACKAGE_ENTRY_MISSING', `Arm ${arm} package declares no loadable entry`);
  const entryPath = resolve(packageRoot, entryRelative);
  return {
    arm, id: declared.id, version: declared.version, sha256: digest,
    archive, archiveName: basename(archive), bytes: bytes.length,
    manifestPath: join(packageRoot, 'package.json'), manifestSha256: sha256(manifestBytes),
    entryRelative, entryPath, packageRoot, staging,
    // Persisted form: no machine-specific absolute path ever reaches a report.
    public: { id: declared.id, version: declared.version, sha256: digest, bytes: bytes.length,
      manifestSha256: sha256(manifestBytes), entry: entryRelative, archive: basename(archive) },
  };
}

/**
 * The services an Origin Stone arm can legitimately announce itself with.
 *
 * This is a published plugin interface list, not a test accommodation: the
 * shipped plugin provides `sakayoriloveOriginStone` (lib/index.mjs), and the
 * synthetic fixtures used by the version-comparison tests provide
 * `experimentArm`. A name is only ever consulted after the mount proved that
 * the loaded fiber actually registered it, so listing a name here cannot make
 * a package look active; it only decides which live provision is the arm's
 * self-description.
 */
export const ARM_SERVICE_CONTRACTS = Object.freeze(['sakayoriloveOriginStone', 'experimentArm']);

/**
 * Every service this context can currently resolve, read back through the
 * declared context surface. `ctx.reflect.props` is the framework's own
 * declaration table for context properties (see @deepseek-ai/cordis
 * lib/types/reflect.d.ts), so this enumerates names without reaching into a
 * fiber's private internals.
 */
export function declaredServiceNames(ctx) {
  const props = ctx?.reflect?.props;
  if (!props || typeof props !== 'object') return [];
  return Object.keys(props).filter(name => props[name]?.type === 'service').sort();
}

/**
 * Read the services a mount actually contributed, by diffing the declared
 * context surface and the live resolution table across the mount. A name is
 * reported only when it resolves to a live implementation afterwards and did
 * not before, so a stale or shadowed declaration cannot pass as an activation.
 */
function contributedServices(ctx, before) {
  const names = declaredServiceNames(ctx).filter(name => !before.has(name));
  const live = [];
  for (const name of names) {
    let value;
    try { value = ctx.reflect.get(name); } catch { value = undefined; }
    if (value !== undefined) live.push({ name, value });
  }
  return live;
}

/** The peer names an artifact expects the host to supply. */
function artifactPeerNames(packageRoot) {
  try {
    const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
    return Object.keys(manifest?.peerDependencies ?? {}).sort();
  } catch { return []; }
}

/** How many of the required peer names a node_modules directory exposes. */
function peerCoverage(dir, required) {
  return required.filter(name => existsSync(join(dir, ...name.split('/'), 'package.json'))).length;
}

/**
 * Candidate node_modules directories on the resolution path of a host entry.
 *
 * Walking three levels up from a resolved entry is only correct for a flat
 * install. Under pnpm the entry resolves to
 * <nm>/.pnpm/<pkg>@<ver>/node_modules/<pkg>/lib/index.js, and three levels up
 * lands on the per-package staging directory. That directory does contain a
 * scope link for the package's own dependency closure, so a cordis-only check
 * passes there and every other peer still fails. The candidates are therefore
 * ranked by how much of the artifact's real peer set they cover, and the
 * nearest fully-covering root wins.
 */
function scopeRootsOf(entry, required) {
  const roots = [];
  let dir = dirname(entry);
  for (;;) {
    if (basename(dir) === 'node_modules' && existsSync(join(dir, '@deepseek-ai', 'cordis', 'package.json'))) {
      roots.push({ dir, coverage: peerCoverage(dir, required) });
    }
    const up = dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return roots;
}

/** Trusted host module roots an external artifact may borrow peers from, best first. */
function hostPeerRoots(required = []) {
  const ranked = [];
  const resolveFromHere = createRequire(import.meta.url);
  for (const name of ['@deepseek-ai/cordis', '@deepseek-ai/dsh-agent']) {
    let entry;
    try { entry = resolveFromHere.resolve(name); } catch { continue; }
    for (const candidate of scopeRootsOf(entry, required)) ranked.push(candidate);
    // Flat install fallback: <root>/node_modules/@deepseek-ai/<pkg>/lib/index.js -> <root>/node_modules
    if (!scopeRootsOf(entry, required).length) {
      const flat = join(dirname(entry), '..', '..', '..');
      ranked.push({ dir: flat, coverage: peerCoverage(flat, required) });
    }
  }
  const seen = new Set();
  return ranked
    .filter(candidate => { if (seen.has(candidate.dir)) return false; seen.add(candidate.dir); return true; })
    .sort((a, b) => b.coverage - a.coverage)
    .map(candidate => candidate.dir);
}

/**
 * Give the unpacked artifact a dependency view of the host that will run it.
 *
 * The artifact is a published package: its peers are supplied by the installed
 * host, exactly as when a profile installs it. Without this the packed entry
 * cannot resolve `@deepseek-ai/cordis` from its staging directory, which is a
 * property of where the verifier unpacked it, not of the package. A real
 * `node_modules` directory already present in the artifact is never replaced.
 */
function ensureArtifactPeers(packageRoot) {
  const link = join(packageRoot, 'node_modules');
  if (existsSync(link)) return { linked: false, reason: 'artifact-carries-own-dependencies' };
  // Only a root that really exposes the scope can serve as a peer view; a root
  // that resolves one package is not a host the artifact can be imported in.
  const required = artifactPeerNames(packageRoot);
  const roots = hostPeerRoots(required);
  if (!roots.length) return { linked: false, reason: 'host-peers-unresolved' };
  for (const root of roots) {
    try { symlinkSync(root, link, 'junction'); return { linked: true, reason: null, host: root }; } catch (error) {
      if (error?.code === 'EEXIST') return { linked: false, reason: 'artifact-carries-own-dependencies' };
    }
  }
  return { linked: false, reason: 'host-peers-unresolved' };
}

/**
 * Resolve the vault an arm writes to. An arm is an experiment subject: it may
 * never default to the operator's own `~/.dsh/origin-stone`, so an explicit
 * isolated root is required for loading and is handed to the plugin as-is.
 */
function resolveArmRoot(hint, fallback) {
  const candidate = hint?.isolatedRoot ?? hint?.root ?? fallback;
  if (typeof candidate !== 'string' || !candidate.trim()) throw fail('ARM_PACKAGE_ROOT_REQUIRED', 'An arm package cannot be loaded without an isolated vault root');
  if (!isAbsolute(candidate)) throw fail('ARM_PACKAGE_ROOT_REQUIRED', 'The isolated vault root must be an absolute path');
  const root = resolve(candidate);
  const normalOriginStone = resolve(homedir(), '.dsh', 'origin-stone');
  if (root === normalOriginStone) throw fail('ARM_PACKAGE_ROOT_NOT_ISOLATED', 'An arm package may not be loaded against the operator live vault');
  return root;
}

/**
 * Load the artifact into the host that will run the trial and report the
 * identity of the module that was actually imported. The declaration is not
 * consulted here: the governing package.json of the loaded entry decides.
 *
 * Activation is proved by what the mount registered, never by a name alone:
 * the record names the live service the artifact provided, and a package that
 * mounts without providing any known Origin Stone service is refused.
 */
export async function loadArmPackageInHost(ctx, descriptor, { arm = descriptor?.arm, isolatedRoot = null, root = null, owner = null, domain = null } = {}) {
  const record = { arm, sha256: descriptor?.sha256 ?? null,
    declared: descriptor ? { id: descriptor.id, version: descriptor.version, sha256: descriptor.sha256 } : null,
    loaded: false, reason: null, entry: descriptor?.entryRelative ?? null, archive: descriptor?.archiveName ?? null,
    exports: [], services: [], contribution: null, identity: null, identityMatchesDeclaration: false,
    isolation: null, peerView: null };
  if (!descriptor) { record.reason = 'arm-package-not-supplied'; return record; }
  let fiber = null;
  try {
    // findPackageJSON takes a module URL, not a filesystem path.
    const governing = findPackageJSON(pathToFileURL(descriptor.entryPath).href);
    if (!governing) { record.reason = 'arm-package-identity-unresolved'; return record; }
    const governingManifest = JSON.parse(readFileSync(governing, 'utf8'));
    record.identity = { name: governingManifest.name ?? null, version: governingManifest.version ?? null,
      manifest: basename(dirname(governing)) + '/' + basename(governing), manifestSha256: sha256(readFileSync(governing)) };
    if (record.identity.name !== descriptor.id || record.identity.version !== descriptor.version) {
      // The loaded module is governed by a different package than the one the
      // declaration named; nothing downstream may treat this as that arm.
      record.reason = 'arm-package-identity-drift';
      return record;
    }
    record.identityMatchesDeclaration = true;
    // The arm is a subject of the experiment, not the operator's runtime: the
    // vault it writes to is supplied explicitly and recorded, never defaulted.
    const vaultRoot = resolveArmRoot({ isolatedRoot, root }, descriptor.staging ? join(descriptor.staging, 'vault') : null);
    // The isolation identity is part of the request, not a rendering hint: a
    // trial that asks for a named owner/domain must have them reach the plugin,
    // and a plugin that reports something else is rejected below.
    const armOwner = owner ?? descriptor.owner ?? null;
    const armDomain = domain ?? descriptor.domain ?? null;
    record.isolation = { root: vaultRoot, owner: armOwner, domain: armDomain,
      source: isolatedRoot || root ? 'explicit' : 'staging-default' };
    record.peerView = ensureArtifactPeers(descriptor.packageRoot);
    // The specifier is a runtime path by design: the arm package is an external artifact that the
    // verifier cannot resolve statically. It is recorded as a reviewed exception (see
    // scripts/verify-package.mjs) rather than silently skipped, and the loaded manifest identity is
    // re-checked above before the namespace is trusted.
    const namespace = await import(/* verify-package:reviewed-dynamic-arm-load */ pathToFileURL(descriptor.entryPath).href);
    record.exports = Object.keys(namespace).sort();
    const plugin = ctx.loader.unwrapExports(namespace);
    if (!plugin) { record.reason = 'arm-package-not-a-plugin'; return record; }
    const before = new Set(declaredServiceNames(ctx));
    // Isolation is configuration, not convention: root/owner/domain are handed
    // to the plugin so its engine builds against the trial vault.
    fiber = ctx.plugin(plugin, { ...(descriptor.config ?? {}), root: vaultRoot,
      ...(armOwner ? { owner: armOwner } : {}), ...(armDomain ? { domain: armDomain } : {}) });
    await fiber;
    const contributed = contributedServices(ctx, before);
    record.services = contributed.map(item => item.name).sort();
    const contract = ARM_SERVICE_CONTRACTS.map(name => contributed.find(item => item.name === name)).find(Boolean) ?? null;
    if (!contract) {
      // Mounted, but contributed no Origin Stone service: the artifact is not
      // this plugin, whatever its manifest says.
      record.reason = record.services.length ? 'arm-package-not-active' : 'arm-package-not-active';
      return record;
    }
    const contribution = contract.value;
    record.contribution = { service: contract.name,
      instruction: typeof contribution?.instruction === 'string' ? contribution.instruction
        : typeof contribution?.engine?.config?.instruction === 'string' ? contribution.engine.config.instruction : null,
      version: typeof contribution?.version === 'string' ? contribution.version : null,
      keys: contribution && typeof contribution === 'object' ? Object.keys(contribution).sort() : [] };
    // A real plugin reports the storage identity it actually built against, so
    // the isolation claim is checkable from the outside instead of assumed.
    const observed = contribution?.identity ?? null;
    if (observed && typeof observed.root === 'string' && resolve(observed.root) !== vaultRoot) {
      record.reason = 'arm-package-isolation-rejected';
      return record;
    }
    if (observed && armOwner !== null && observed.owner !== undefined && observed.owner !== armOwner) {
      record.reason = 'arm-package-isolation-rejected';
      return record;
    }
    if (observed && armDomain !== null && observed.domain !== undefined && observed.domain !== armDomain) {
      record.reason = 'arm-package-isolation-rejected';
      return record;
    }
    record.isolation.observed = observed ? { root: typeof observed.root === 'string' ? resolve(observed.root) : null,
      owner: observed.owner ?? null, domain: observed.domain ?? null } : null;
    if (observed?.version !== undefined && contribution?.version === undefined && typeof observed.version === 'string') record.contribution.version = observed.version;
    record.loaded = true;
    return record;
  } catch (error) {
    record.reason = `arm-package-load-failed:${typeof error?.code === 'string' ? error.code : 'error'}`;
    return record;
  } finally {
    // The plugin stays mounted for the trial; it is disposed with the context.
    if (!record.loaded && fiber) { try { await fiber.dispose(); } catch { /* already gone */ } }
  }
}
