// Host compatibility corridor and the startup guard that enforces it.
//
// The corridor is declared exactly once, here. package.json mirrors
// HOST_CORRIDOR.range in `engines.dsh` and in every @deepseek-ai/dsh-* peer
// dependency; tests/host-compatibility.test.mjs asserts that mirror, so the
// install-time claim and the runtime claim cannot drift apart. Adding a host
// release is a deliberate one-line act in this module plus that mirror.
//
// Nothing in this module may throw: the guard runs before the plugin is usable,
// so an unreadable or unparsable host must degrade to a reported `unknown`
// rather than fail plugin loading.
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { observedHostIdentity } from './host-identity.mjs';

/** Declared compatibility corridor for the DSH host. */
const DESKTOP_RC = '0.3.0-rc.1';
export const HOST_CORRIDOR = Object.freeze({
  /** The published claim. Mirrored verbatim in package.json. */
  range: `^0.2.2-rc.5 || ${DESKTOP_RC}`,
  /** Executable form of `range`: the declared line, at or above this floor, with
   *  prereleases admitted only inside the floor's own patch tuple — plain npm
   *  caret semantics for a prerelease-floored caret range. */
  floor: '0.2.2-rc.5',
  line: Object.freeze({ major: 0, minor: 2 }),
});

/** Host releases this build was actually exercised against, with the exact scope
 *  of that evidence. Nothing outside this list was verified: the corridor only
 *  decides whether the plugin is willing to load and to touch host internals. */
export const AUDITED_HOST_VERSIONS = Object.freeze({
  '0.2.2-rc.5': 'native compaction ownership plus the regression suites named in the 0.7.0-alpha.16 changelog, on this build\'s development host',
  '0.2.2-rc.3': 'native automatic-compaction adapter identity only (inherited audit)',
  [DESKTOP_RC]: 'Windows Desktop installation, Web mount, tool turn, scoped compaction ownership and checkpoint framing',
});

/** Host releases whose host internals this build may suppress. Kept in this
 *  module so every version fact of the plugin has one owner. */
export const NATIVE_CONTROL_AUDITED_VERSIONS = new Set(Object.keys(AUDITED_HOST_VERSIONS));

/** What each verdict means for the user-visible feature set. */
const CONSEQUENCE = Object.freeze({
  verified: 'native automatic-compaction ownership is available',
  unaudited: 'native automatic-compaction ownership stays gated by the per-version audited set; memory, recall and compaction planning are unaffected',
  unsupported: 'native automatic-compaction control is disabled; memory, recall and compaction planning remain available',
  unknown: 'native automatic-compaction control stays gated by the per-version audited set; memory, recall and compaction planning remain available',
});

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/u;
const NUMERIC = /^\d+$/u;
const pluginRequire = createRequire(import.meta.url);

/** Parse `major.minor.patch[-prerelease][+build]`. Build metadata is ignored for
 *  precedence, as in semver. Returns null instead of throwing for anything else,
 *  because the observed value comes from a manifest the plugin does not control. */
export function parseHostVersion(value) {
  if (typeof value !== 'string') return null;
  const match = VERSION.exec(value.trim());
  if (!match) return null;
  // Semver forbids leading zeros in the core tuple and forbids empty or
  // leading-zero numeric prerelease identifiers. `0.2.02` is not a version npm
  // could ever install, so it must not be treated as one here either.
  if ([match[1], match[2], match[3]].some(part => part.length > 1 && part.startsWith('0'))) return null;
  const prerelease = match[4] ? match[4].split('.') : [];
  if (prerelease.some(id => id === '' || (NUMERIC.test(id) && id.length > 1 && id.startsWith('0')))) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), prerelease };
}

/** Canonical `major.minor.patch[-prerelease]`, the key form of AUDITED_HOST_VERSIONS. */
export function canonicalHostVersion(value) {
  const version = parseHostVersion(value);
  if (!version) return null;
  return `${version.major}.${version.minor}.${version.patch}${version.prerelease.length ? `-${version.prerelease.join('.')}` : ''}`;
}

/** Semver precedence for two parsed versions. */
export function compareHostVersions(left, right) {
  for (const key of ['major', 'minor', 'patch']) if (left[key] !== right[key]) return left[key] < right[key] ? -1 : 1;
  if (!left.prerelease.length || !right.prerelease.length) {
    if (left.prerelease.length === right.prerelease.length) return 0;
    return left.prerelease.length ? -1 : 1; // a release outranks its own prereleases
  }
  const length = Math.max(left.prerelease.length, right.prerelease.length);
  for (let index = 0; index < length; index++) {
    const a = left.prerelease[index], b = right.prerelease[index];
    if (a === undefined) return -1;
    if (b === undefined) return 1;
    const numericA = NUMERIC.test(a), numericB = NUMERIC.test(b);
    if (numericA && numericB) { if (Number(a) !== Number(b)) return Number(a) < Number(b) ? -1 : 1; continue; }
    if (numericA !== numericB) return numericA ? -1 : 1; // numeric identifiers rank below alphanumeric ones
    if (a !== b) return a < b ? -1 : 1;
  }
  return 0;
}

/** Corridor verdict for an observed host release. Total and pure: never throws.
 *  verified    — inside the corridor and actually exercised (audited)
 *  unaudited   — inside the corridor, no evidence recorded for that release
 *  unsupported — outside the declared corridor
 *  unknown     — no release could be observed, or it was not parsable */
export function corridorVerdict(value) {
  const version = parseHostVersion(value);
  if (!version) return { state: 'unknown', admitted: false, reason: value === undefined || value === null || value === ''
    ? 'the running DSH host release could not be observed' : `the observed host release ${JSON.stringify(String(value))} is not a parsable version` };
  const canonical = canonicalHostVersion(value);
  if (canonical === DESKTOP_RC) return AUDITED_HOST_VERSIONS[canonical]
    ? { state: 'verified', admitted: true, reason: null }
    : { state: 'unaudited', admitted: true, reason: `no verification evidence is recorded for host ${canonical}` };
  const { major, minor } = HOST_CORRIDOR.line;
  if (version.major !== major || version.minor !== minor) return { state: 'unsupported', admitted: false,
    reason: `host ${canonical} is outside ${HOST_CORRIDOR.range}` };
  const floor = parseHostVersion(HOST_CORRIDOR.floor);
  const order = compareHostVersions(version, floor);
  if (order < 0) return { state: 'unsupported', admitted: false,
    reason: `host ${canonicalHostVersion(value)} is below the corridor floor ${HOST_CORRIDOR.floor}` };
  if (version.prerelease.length && (version.major !== floor.major || version.minor !== floor.minor || version.patch !== floor.patch))
    return { state: 'unsupported', admitted: false,
      reason: `the prerelease ${canonicalHostVersion(value)} is not admitted by ${HOST_CORRIDOR.range}, which only admits prereleases of ${HOST_CORRIDOR.floor}` };
  return AUDITED_HOST_VERSIONS[canonical]
    ? { state: 'verified', admitted: true, reason: null }
    : { state: 'unaudited', admitted: true, reason: `no verification evidence is recorded for host ${canonical}` };
}

/** Read a bounded manifest. Size-capped for the same reason host identity is:
 *  the manifest is re-read on every observation and must not be a memory hazard. */
function boundedManifest(file) {
  if (statSync(file).size > 65536) throw new Error('Host manifest is not bounded');
  const metadata = JSON.parse(readFileSync(file, 'utf8'));
  if (typeof metadata?.version !== 'string' || !metadata.version) throw new Error('Host manifest carries no version');
  return { name: typeof metadata.name === 'string' ? metadata.name : null, version: metadata.version };
}

/** Observe the running host release from the most authoritative source available.
 *  Sources are tried in order and every failure is recorded rather than raised,
 *  so a host whose manifest cannot be read degrades to `unknown` instead of
 *  breaking plugin activation.
 *
 *  Attempt records deliberately carry an error code and a source name only: an
 *  exception message from a resolver can contain an absolute installation path,
 *  and this status is public surface. */
export function observeHostRelease(options = {}) {
  const env = options.env ?? process.env;
  const resolve = options.resolve ?? (specifier => pluginRequire.resolve(specifier));
  const readManifest = options.readManifest ?? boundedManifest;
  const attempts = [];
  const override = typeof env?.ORIGIN_STONE_HOST_VERSION === 'string' ? env.ORIGIN_STONE_HOST_VERSION.trim() : '';
  // Explicit override for operators and tests. It replaces observation only: it
  // cannot admit a host to host-internal features, because the per-version
  // audited gate below is a separate condition that no environment variable
  // touches.
  if (override) return /^(?:unavailable|unknown|none)$/iu.test(override)
    ? { version: null, source: 'env-override-unavailable', attempts }
    : { version: override, source: 'env-override', attempts };
  // 1. The installed CLI manifest; the same authoritative source host identity uses.
  try {
    const identity = observedHostIdentity(env);
    if (identity.hostIdentity === 'installed-cli-manifest') return { version: identity.host, source: 'installed-cli-manifest', attempts };
    attempts.push({ source: 'installed-cli-manifest', error: 'no-readable-host-manifest' });
  } catch (error) { attempts.push({ source: 'installed-cli-manifest', error: String(error?.code ?? 'unavailable') }); }
  // 2. A resolvable @deepseek-ai/dsh manifest (some deployments install it as a dependency).
  try {
    const manifest = readManifest(resolve('@deepseek-ai/dsh/package.json'));
    if (manifest.name === '@deepseek-ai/dsh' && parseHostVersion(manifest.version)) return { version: manifest.version, source: 'resolved-host-manifest', attempts };
    attempts.push({ source: 'resolved-host-manifest', error: 'name-or-version-mismatch' });
  } catch (error) { attempts.push({ source: 'resolved-host-manifest', error: String(error?.code ?? 'unavailable') }); }
  // 3. The installed host cohort peer. Weaker evidence than the host's own manifest:
  //    it reports the cohort this installation resolved, which is exactly the
  //    manifest the native compaction adapter is already audited against. The
  //    status carries this source name, so a weaker observation is never
  //    presented as if the host manifest had been read.
  try {
    const manifest = readManifest(resolve('@deepseek-ai/dsh-compaction-basic/package.json'));
    if (parseHostVersion(manifest.version)) return { version: manifest.version, source: 'cohort-peer-manifest', attempts };
    attempts.push({ source: 'cohort-peer-manifest', error: 'unparsable-version' });
  } catch (error) { attempts.push({ source: 'cohort-peer-manifest', error: String(error?.code ?? 'unavailable') }); }
  return { version: null, source: 'unavailable', attempts };
}

function compatibilityDiagnostic(observation, verdict, auditedScope) {
  const detail = verdict.reason ? ` (${verdict.reason})` : auditedScope ? ` (audited: ${auditedScope})` : '';
  return `running DSH host ${observation.version ?? 'unknown'} observed via ${observation.source}; declared corridor ${HOST_CORRIDOR.range}; `
    + `verdict ${verdict.state}${detail}. Consequence: ${CONSEQUENCE[verdict.state]}.`;
}

/** Full startup status: what was observed, where, and what it unlocks.
 *  `vetoed` is the single switch the fail-closed gates read. Only an observed
 *  release that falls outside the corridor vetoes host-internal features: an
 *  unobservable host is not evidence *against* the host, and the per-version
 *  audited set below is still consulted, so this guard can never silently
 *  disable native ownership in a deployment whose manifest simply cannot be
 *  read — nor silently enable it on a host that was observed out of corridor. */
export function hostCompatibility(options = {}) {
  return compatibilityFromRelease(observeHostRelease(options));
}

/** Pure form of hostCompatibility(), for callers and tests that already observed. */
export function compatibilityFromRelease(observation) {
  const verdict = corridorVerdict(observation?.version);
  const canonical = canonicalHostVersion(observation?.version);
  const auditedScope = canonical ? AUDITED_HOST_VERSIONS[canonical] ?? null : null;
  return Object.freeze({
    corridor: HOST_CORRIDOR.range,
    floor: HOST_CORRIDOR.floor,
    hostVersion: observation?.version ?? null,
    versionSource: observation?.source ?? 'unavailable',
    state: verdict.state,
    auditedScope,
    vetoed: verdict.state === 'unsupported',
    reason: verdict.reason ?? null,
    attempts: Object.freeze([...(observation?.attempts ?? [])]),
    diagnostic: compatibilityDiagnostic(observation ?? { version: null, source: 'unavailable' }, verdict, auditedScope),
    observedAt: new Date().toISOString(),
  });
}
