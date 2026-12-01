import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StoneError } from './policy.mjs';

const require = createRequire(import.meta.url);

/**
 * Privacy vault — the one place a secret may be stored, and never in plaintext.
 *
 * Root trust is DPAPI in user scope, reached in-process through `koffi`, which the
 * desktop host already ships. One random AES-256 master key is created on first
 * use, wrapped by DPAPI, and held only in memory afterwards; each secret is then
 * sealed on its own with AES-256-GCM.
 *
 * Envelope:  DSH1.<b64url(nonce[12])>.<b64url(ciphertext)>.<b64url(tag[16])>
 *
 * What this buys, stated the way DPAPI documents it: another Windows user cannot
 * read the vault, and a copy of the vault file taken off this machine cannot be
 * decrypted. It does not stop a process already running as this user, an
 * administrator, or the user — all of those can call DPAPI themselves. So this is
 * a boundary around the account, not around the machine, and it is never
 * described as more than that.
 *
 * Degradation is deliberate. With no DPAPI and no usable master key the vault
 * reports why and refuses the write; it never silently stores plaintext. A failed
 * unprotect is reported as unavailable rather than treated as permission to
 * overwrite: the blob on disk may still be the only copy a restored profile can
 * read.
 */

const ENVELOPE = 'DSH1';
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const REF_BYTES = 8;
const VAULT_FILE = 'privacy.vault';
const VAULT_VERSION = 1;

/**
 * Credential shapes worth lifting out of a body. Kept aligned with the sensitive
 * -content test in automatic-memory.mjs so that a value this vault would store is
 * the same value the knowledge layer already refuses to publish.
 */
export const SECRET_PATTERNS = Object.freeze([
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g],
  ['openai-key', /\bsk-[A-Za-z0-9_-]{20,}/g],
  ['github-token', /\b(?:ghp_|gho_|ghu_|ghs_|ghr_|github_pat_)[A-Za-z0-9_]{20,}/g],
  ['aws-key-id', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ['google-key', /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ['slack-token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/g],
  ['jwt', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ['bearer', /\bBearer\s+[A-Za-z0-9._~+/-]{24,}=*/g],
  ['assigned-secret', /\b(?:api[_-]?key|apikey|password|passwd|secret|client[_-]?secret|access[_-]?token|auth[_-]?token)\s*[:=]\s*["']?[^\s"']{12,}/gi],
]);

const REF_PATTERN = /os-secret:\/\/([0-9a-f]{16})/g;

const b64u = buffer => buffer.toString('base64').replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const fromB64u = text => Buffer.from(text.replaceAll('-', '+').replaceAll('_', '/'), 'base64');

/**
 * Load koffi from wherever this install keeps it. Returns null when unavailable.
 *
 * The host ships koffi un-packed so that native code stays loadable, which is
 * why the resources path is tried before anything else. Nothing here may throw:
 * a host that moved its layout degrades the vault, it does not break the task.
 */
export function discoverKoffi(explicit) {
  const candidates = [];
  if (explicit) candidates.push(explicit);
  if (process.env.STONE_KOFFI_PATH) candidates.push(process.env.STONE_KOFFI_PATH);
  const resources = process.resourcesPath ?? (process.execPath ? join(dirname(process.execPath), 'resources') : null);
  if (resources) candidates.push(join(resources, 'app.asar.unpacked', 'dsh', 'node_modules', 'koffi'));
  const here = dirname(fileURLToPath(import.meta.url));
  for (let dir = here, depth = 0; depth < 8; depth += 1) {
    candidates.push(join(dir, 'node_modules', 'koffi'));
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  try { return require('koffi'); } catch { /* fall through to the explicit candidates */ }
  for (const candidate of candidates) {
    try {
      const manifest = join(candidate, 'package.json');
      if (JSON.parse(readFileSync(manifest, 'utf8')).name !== 'koffi') continue;
      const require = createRequire(manifest);
      return require('koffi');
    } catch { /* try the next one */ }
  }
  return null;
}

/** The built bindings, or null when this host cannot provide DPAPI at all. */
let dpapiBinding;

function createDpapi(explicit) {
  if (process.platform !== 'win32') return null;
  const koffi = discoverKoffi(explicit);
  if (!koffi) return null;
  try {
    const crypt32 = koffi.load('crypt32.dll');
    const kernel32 = koffi.load('kernel32.dll');
    koffi.struct('DATA_BLOB', { cbData: 'uint32', pbData: 'uint8*' });
    const protectRaw = crypt32.func('bool CryptProtectData(DATA_BLOB *pDataIn, const char16_t *szDataDescr, DATA_BLOB *pOptionalEntropy, void *pvReserved, void *pPromptStruct, uint32 dwFlags, _Out_ DATA_BLOB *pDataOut)');
    const unprotectRaw = crypt32.func('bool CryptUnprotectData(DATA_BLOB *pDataIn, void *ppszDataDescr, DATA_BLOB *pOptionalEntropy, void *pvReserved, void *pPromptStruct, uint32 dwFlags, _Out_ DATA_BLOB *pDataOut)');
    const localFree = kernel32.func('void *LocalFree(void *hMem)');
    // The input buffer must be handed over directly: a buffer written through
    // koffi.alloc/encode produces a blob the system DPAPI cannot read back.
    const take = out => {
      const bytes = Buffer.from(koffi.decode(out.pbData, 'uint8', out.cbData));
      localFree(out.pbData);
      return bytes;
    };
    return {
      protect(plain) {
        const out = {};
        if (!protectRaw({ cbData: plain.length, pbData: plain }, null, null, null, null, 0, out)) throw new Error('DPAPI CryptProtectData failed');
        return take(out);
      },
      /** null means "this blob is not ours to read", never "the secret is empty". */
      unprotect(wrapped) {
        const out = {};
        if (!unprotectRaw({ cbData: wrapped.length, pbData: wrapped }, null, null, null, null, 0, out)) return null;
        return take(out);
      },
    };
  } catch {
    return null;
  }
}

/**
 * DPAPI in user scope, built once per process.
 *
 * koffi registers a struct type process-wide, so binding `DATA_BLOB` twice
 * throws; every vault in this process therefore shares one binding. A failed
 * build is not cached, so a later caller that knows where koffi lives can still
 * succeed, while a successful one is never rebuilt.
 */
function loadDpapi(explicit) {
  if (dpapiBinding) return dpapiBinding;
  dpapiBinding = createDpapi(explicit);
  return dpapiBinding;
}

/** Replace a file's contents in one step, keeping the previous generation. */
function writeAtomic(target, text) {
  mkdirSync(dirname(target), { recursive: true });
  const staging = `${target}.partial`;
  const handle = openSync(staging, 'w');
  try {
    writeFileSync(handle, text, 'utf8');
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
  if (existsSync(target)) renameSync(target, `${target}.bak`);
  renameSync(staging, target);
}

export class PrivacyVault {
  /**
   * @param {object} options
   * @param {string} options.root      vault root; the privacy file lives beside the store
   * @param {string} [options.koffiDir] explicit koffi location, for hosts whose layout discovery cannot guess
   */
  constructor({ root = join(homedir(), '.dsh', 'origin-stone'), koffiDir = null } = {}) {
    this.root = root;
    this.path = join(root, VAULT_FILE);
    this.koffiDir = koffiDir;
    this.dpapi = undefined;
    this.state = null;
    this.stamp = undefined;
    this.masterKey = null;
  }

  get file() { return this.path; }

  #dpapiOrNull() {
    if (this.dpapi === undefined) this.dpapi = loadDpapi(this.koffiDir);
    return this.dpapi;
  }

  /**
   * Parse the vault, re-reading whenever the file moved on.
   *
   * Two vault objects over one file must agree, so a cached parse is only trusted
   * while the file's timestamp is unchanged. Without that, one instance keeps
   * serving entries another instance already dropped.
   */
  #read() {
    let stamp = null;
    try { stamp = statSync(this.path).mtimeMs; } catch { stamp = null; }
    if (this.state && this.stamp === stamp) return this.state;
    if (stamp === null) {
      this.state = { version: VAULT_VERSION, refSalt: b64u(randomBytes(16)), key: null, entries: {} };
      this.stamp = null;
      return this.state;
    }
    let parsed;
    try { parsed = JSON.parse(readFileSync(this.path, 'utf8')); } catch { throw new StoneError('PRIVACY_CORRUPT', 'The privacy vault is unreadable; no secret was changed.'); }
    if (parsed?.version !== VAULT_VERSION || typeof parsed?.entries !== 'object' || parsed.entries === null) {
      throw new StoneError('PRIVACY_CORRUPT', 'The privacy vault has an unsupported version; no secret was changed.');
    }
    this.state = parsed;
    this.stamp = stamp;
    return this.state;
  }

  #write() {
    writeAtomic(this.path, `${JSON.stringify(this.state, null, 2)}\n`);
    try { this.stamp = statSync(this.path).mtimeMs; } catch { this.stamp = null; }
  }

  /**
   * Resolve the master key without ever creating a second one.
   *
   * A present-but-unreadable blob is a hard stop: regenerating here would
   * discard the only copy a restored profile could still decrypt.
   */
  #master() {
    if (this.masterKey) return this.masterKey;
    const state = this.#read();
    const dpapi = this.#dpapiOrNull();
    if (!dpapi) throw new StoneError('PRIVACY_UNAVAILABLE', 'DPAPI is unavailable, so no secret can be sealed or opened on this host.');
    if (state.key?.wrapped) {
      const opened = dpapi.unprotect(fromB64u(state.key.wrapped));
      if (!opened || opened.length !== KEY_BYTES) throw new StoneError('PRIVACY_KEY_UNAVAILABLE', 'The master key cannot be unwrapped on this machine or account. It was left untouched; re-enter the affected secrets rather than replacing the vault.');
      this.masterKey = opened;
      return opened;
    }
    const created = randomBytes(KEY_BYTES);
    state.key = { alg: 'dpapi-user', id: 'k1', wrapped: b64u(dpapi.protect(created)) };
    this.#write();
    this.masterKey = created;
    return created;
  }

  /** Report the vault's real capability. Never reports "encrypted" when it is not. */
  status() {
    let state;
    try { state = this.#read(); } catch (error) { return { available: false, mode: 'unavailable', reason: error.message, entries: 0 }; }
    const dpapi = this.#dpapiOrNull();
    if (!dpapi) return { available: false, mode: 'unavailable', reason: 'DPAPI is unavailable on this host', entries: Object.keys(state.entries).length, file: this.path };
    if (!state.key?.wrapped) return { available: true, mode: 'ready', key: 'not-yet-created', entries: 0, file: this.path };
    let readable = false;
    try { readable = this.#master().length === KEY_BYTES; } catch { readable = false; }
    return { available: readable, mode: readable ? 'encrypted' : 'key-unavailable', key: state.key.id, entries: Object.keys(state.entries).length, file: this.path };
  }

  #aad(purpose, ref) { return Buffer.from(`${ENVELOPE}|${purpose}|${ref}`, 'utf8'); }

  /** Seal one value. The nonce is fresh per call; nothing here is deterministic. */
  seal(value, { purpose = 'generic', ref } = {}) {
    if (typeof value !== 'string' || !value) throw new StoneError('INVALID_INPUT', 'Only a non-empty string can be sealed.');
    const key = this.#master();
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_BYTES });
    cipher.setAAD(this.#aad(purpose, ref ?? ''));
    const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return [ENVELOPE, b64u(nonce), b64u(body), b64u(cipher.getAuthTag())].join('.');
  }

  /** Open one envelope. A tampered or foreign envelope fails loudly. */
  open(envelope, { purpose = 'generic', ref } = {}) {
    const parts = String(envelope).split('.');
    if (parts.length !== 4 || parts[0] !== ENVELOPE) throw new StoneError('PRIVACY_ENVELOPE', 'Unrecognized privacy envelope; refusing to guess.');
    const key = this.#master();
    const decipher = createDecipheriv('aes-256-gcm', key, fromB64u(parts[1]), { authTagLength: TAG_BYTES });
    decipher.setAAD(this.#aad(purpose, ref ?? ''));
    decipher.setAuthTag(fromB64u(parts[3]));
    try {
      return Buffer.concat([decipher.update(fromB64u(parts[2])), decipher.final()]).toString('utf8');
    } catch {
      throw new StoneError('PRIVACY_AUTH', 'The privacy envelope failed authentication; the value or its binding changed.');
    }
  }

  /** Stable, non-reversible handle for one value, so identical secrets share a row. */
  refFor(value, purpose = 'generic') {
    const salt = this.#read().refSalt ?? '';
    return createHash('sha256').update(`${salt}\0${purpose}\0${value}`).digest('hex').slice(0, REF_BYTES * 2);
  }

  /** Store a value and return its handle. Idempotent for the same value and purpose. */
  put(value, { purpose = 'generic', label } = {}) {
    const ref = this.refFor(value, purpose);
    const state = this.#read();
    if (!state.entries[ref]) {
      state.entries[ref] = { sealed: this.seal(value, { purpose, ref }), purpose, label: label ?? null, createdAt: new Date().toISOString() };
      this.#write();
    }
    return ref;
  }

  /** Read a stored value by handle. */
  reveal(ref, { purpose } = {}) {
    const entry = this.#read().entries[ref];
    if (!entry) throw new StoneError('PRIVACY_MISSING', 'No such privacy entry.');
    return this.open(entry.sealed, { purpose: purpose ?? entry.purpose, ref });
  }

  /** Forget one value. The ciphertext is removed; rotate the real credential too. */
  drop(ref) {
    const state = this.#read();
    if (!state.entries[ref]) return false;
    delete state.entries[ref];
    this.#write();
    return true;
  }

  /**
   * Lift every credential-shaped value out of a body, replacing each with a
   * handle. Idempotent: text that already carries handles is returned unchanged,
   * and only values this vault does not already hold are written.
   *
   * Handles are shielded while the patterns run, because the literal text
   * `os-secret://<hex>` is itself shaped like an assigned secret — `secret:`
   * followed by a long token. Without the shield a later pattern would seal an
   * earlier handle and the vault would fill with entries whose value is another
   * handle.
   */
  redact(text, { purpose = 'capture', label } = {}) {
    if (typeof text !== 'string' || !text) return { text: text ?? '', refs: [], lifted: 0 };
    const held = [];
    const shield = value => `\u0001${held.push(value) - 1}\u0001`;
    let output = text.replace(REF_PATTERN, match => shield(match));
    const refs = new Set();
    let lifted = 0;
    for (const [kind, pattern] of SECRET_PATTERNS) {
      output = output.replace(pattern, match => {
        // A match that straddles a shield is reaching across an existing handle;
        // sealing it would nest one handle inside another.
        if (match.includes('\u0001')) return match;
        const ref = this.put(match, { purpose, label: label ?? kind });
        refs.add(ref);
        lifted += 1;
        return shield(`os-secret://${ref}`);
      });
    }
    return { text: output.replace(/\u0001(\d+)\u0001/g, (_match, index) => held[Number(index)]), refs: [...refs], lifted };
  }

  /**
   * Redact, or withhold.
   *
   * A vault that cannot seal has exactly two honest options and this picks the
   * second: never fall back to plaintext, and never drop the event either. Each
   * credential-shaped value becomes an explicit marker instead, so the record
   * survives with the secret neither readable nor silently lost, and the caller
   * gets a reason to report.
   */
  redactOrWithhold(text, options = {}) {
    try {
      return { ...this.redact(text, options), withheld: 0, reason: null };
    } catch (error) {
      let withheld = 0;
      let output = typeof text === 'string' ? text : '';
      for (const [, pattern] of SECRET_PATTERNS) {
        output = output.replace(pattern, () => { withheld += 1; return 'os-secret://withheld'; });
      }
      return { text: output, refs: [], withheld, reason: error?.message ?? 'privacy vault unavailable' };
    }
  }

  /** Put handles back. Callers must have decided the read is authorized first. */
  restore(text, { purpose } = {}) {
    if (typeof text !== 'string' || !text) return text ?? '';
    return text.replace(REF_PATTERN, (_match, ref) => {
      try { return this.reveal(ref, purpose ? { purpose } : {}); } catch { return `os-secret://${ref}`; }
    });
  }

  /** Handles present in a body, without opening anything. */
  static handlesIn(text) {
    if (typeof text !== 'string') return [];
    return [...text.matchAll(REF_PATTERN)].map(match => match[1]);
  }

  /** Remove the previous generation left behind by an atomic write. */
  discardBackup() {
    const backup = `${this.path}.bak`;
    if (existsSync(backup)) { try { unlinkSync(backup); return true; } catch { return false; } }
    return false;
  }
}
