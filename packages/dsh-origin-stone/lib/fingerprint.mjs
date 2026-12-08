import { createHash } from 'node:crypto';

/**
 * Content fingerprints: a content address, a SimHash, and a MinHash signature.
 *
 * These exist so that "is this the same text we already hold?" can be answered
 * without a model and without comparing every pair of bodies. Nothing here reads
 * or writes a vault; the callers (triage, curation, storage) decide what a
 * similarity means. Keeping the arithmetic pure is what lets it be tested and
 * re-run against a vault of tens of thousands of records.
 *
 * Two conventions deserve to be stated up front because the rest of the file is
 * unreadable without them:
 *
 * 1. Everything is 32-bit integer arithmetic (`Math.imul` + `>>> 0`). A 64-bit
 *    BigInt hash per shingle would be simpler to read and roughly twenty times
 *    slower, and the backfill has to fingerprint a 68k-record vault in under a
 *    minute.
 * 2. The signature is a *sample*, not a proof. MinHash estimates Jaccard
 *    similarity; SimHash is a locality-sensitive sketch whose Hamming distance
 *    correlates with cosine similarity. Both can be wrong about a pair. Every
 *    consumer therefore treats a similarity as a candidate signal, never as a
 *    decision that deletes or merges content on its own.
 */

/** Token shingle width. Five words is the usual choice: long enough to ignore
 *  shared boilerplate, short enough to survive an edited sentence. */
export const SHINGLE_SIZE = 5;
/** MinHash signature length. */
export const MINHASH_SIZE = 128;
export const SIMHASH_BITS = 64;
/**
 * Bounded work per body. A 4096-byte tool result yields a few hundred shingles;
 * only the large bodies (43% of the vault's bytes, from the WP-04 report) reach
 * this cap, and for those the sample is the document prefix. The alternative —
 * fingerprinting every shingle of an 8 MB body — would make the backfill ratio
 * depend on the largest record rather than on the number of records.
 */
export const MAX_SHINGLES = 256;
/** Similarity thresholds from the design. 3/64 bits is the literature default; */
export const NEAR_DUPLICATE_SIMHASH = 3;
/** Jaccard ≥ 0.80 counts as the same content; 0.60–0.80 is recorded as related. */
export const NEAR_DUPLICATE_JACCARD = 0.8;
export const RELATED_JACCARD = 0.6;

const MASK32 = 0xffffffff;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** The murmur3 finalizer. Cheap, well-mixed, and used consistently so a shingle
 *  hash computed here matches the one computed during a later backfill. */
export function mix32(value) {
  let x = value >>> 0;
  x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

/**
 * Normalize text for *comparison only*.
 *
 * NFKC folds full-width punctuation and compatibility forms; lower-casing folds
 * case; collapsing whitespace folds reflowed or re-indented copies. None of this
 * touches what is stored — the vault keeps the original bytes, and reading one
 * back gives the exact source.
 *
 * Line-number prefixes are stripped only when *every* non-empty line carries one.
 * A partially numbered body is ordinary prose that happens to contain "12:" at
 * the start of a line, and rewriting it would invent a similarity that does not
 * exist in the text.
 */
export function normalizeBody(body) {
  const text = typeof body === 'string' ? body : '';
  const lines = text.split('\n');
  const numbered = lines.filter(line => line.trim());
  const prefixed = numbered.length > 1 && numbered.every(line => /^\s*\d+[:|\t]/.test(line));
  const stripped = prefixed ? lines.map(line => line.replace(/^\s*\d+[:|\t]\s?/, '')) : lines;
  return stripped.join('\n').normalize('NFKC').replace(/\s+/gu, ' ').trim().toLowerCase();
}

/** The content address of the normalized text, as the design's `content.hash`
 *  column expects. Two bodies that differ only in formatting share it. */
export function contentHash(body) {
  return createHash('sha256').update(normalizeBody(body), 'utf8').digest('hex');
}

/** The content address of the exact bytes. Storage must round-trip byte for byte,
 *  so it cannot use the normalized address; record hashes use this one. */
export function exactHash(body) {
  return createHash('sha256').update(typeof body === 'string' ? body : '', 'utf8').digest('hex');
}

/**
 * Ordered tokens: ASCII-ish word runs kept as written, and CJK runs cut into
 * overlapping bigrams (single characters stand alone).
 *
 * This deliberately mirrors `policy.tokens` — same vocabulary, same boundary
 * rules — but keeps order and repeats. A set of unique tokens cannot describe
 * shingles, and a fingerprint over a different vocabulary than the one recall
 * searches would classify duplicates that search never considers the same.
 */
export function tokenize(text) {
  const normalized = String(text ?? '').normalize('NFKC').toLowerCase();
  const out = [];
  for (const match of normalized.matchAll(/[a-z0-9_./-]+|[\p{Script=Han}]+/gu)) {
    const run = match[0];
    if (/^\p{Script=Han}+$/u.test(run)) {
      if (run.length === 1) out.push(run);
      for (let index = 0; index + 1 < run.length; index++) out.push(run.slice(index, index + 2));
    } else if (/[a-z0-9]/.test(run)) out.push(run);
  }
  return out;
}

function fnv1a32(token) {
  let hash = FNV_OFFSET;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash;
}

/**
 * Unique shingle hashes in document order, bounded by `limit`.
 *
 * The rolling hash removes the outgoing token's contribution exactly rather than
 * recomputing the window: `h * BASE + next - old * BASE^k` is the same integer
 * mod 2^32, and BASE being odd is the only property needed for that to hold.
 */
export function shingleHashes(text, { size = SHINGLE_SIZE, limit = MAX_SHINGLES } = {}) {
  const words = tokenize(text);
  if (!words.length) return new Uint32Array(0);
  const hashes = words.map(fnv1a32);
  const width = Math.max(1, Math.min(size, hashes.length));
  let power = 1;
  for (let i = 1; i < width; i++) power = Math.imul(power, FNV_PRIME) >>> 0;
  let rolling = 0;
  for (let i = 0; i < width; i++) rolling = (Math.imul(rolling, FNV_PRIME) + hashes[i]) >>> 0;
  const seen = new Set();
  const out = [];
  for (let start = 0; start + width <= hashes.length; start++) {
    if (start > 0) {
      const drop = Math.imul(hashes[start - 1], power) >>> 0;
      rolling = (Math.imul((rolling - drop) >>> 0, FNV_PRIME) + hashes[start + width - 1]) >>> 0;
    }
    const shingle = mix32(rolling);
    if (seen.has(shingle)) continue;
    seen.add(shingle);
    out.push(shingle);
    if (out.length >= limit) break;
  }
  return Uint32Array.from(out);
}

/**
 * SimHash over the shingle hashes, as a 16-character lowercase hex string.
 *
 * Each feature votes +1 or -1 on each of 64 bit positions; the sign of the total
 * decides the bit. The high 32 bits come from a re-mix of the same feature hash,
 * which is what makes the sketch 64 bits wide without a 64-bit integer type.
 */
export function simhashHex(features) {
  const weights = new Int32Array(SIMHASH_BITS);
  for (const feature of features) {
    const low = mix32(feature);
    const high = mix32(feature ^ 0x9e3779b9);
    for (let bit = 0; bit < 32; bit++) {
      weights[bit] += (low >>> bit) & 1 ? 1 : -1;
      weights[32 + bit] += (high >>> bit) & 1 ? 1 : -1;
    }
  }
  let low = 0, high = 0;
  for (let bit = 0; bit < 32; bit++) {
    if (weights[bit] > 0) low |= 1 << bit;
    if (weights[32 + bit] > 0) high |= 1 << bit;
  }
  return (high >>> 0).toString(16).padStart(8, '0') + (low >>> 0).toString(16).padStart(8, '0');
}

/**
 * MinHash signature: for each of the 128 permutations, the smallest permuted
 * feature hash. An empty body yields every entry saturated, so its similarity to
 * any non-empty body is 0 rather than an accident of a zero minimum.
 */
export function minhashSignature(features, { size = MINHASH_SIZE } = {}) {
  const signature = new Uint32Array(size).fill(MASK32);
  if (!features.length) return signature;
  const seeds = new Uint32Array(size);
  for (let index = 0; index < size; index++) seeds[index] = mix32(index + 0x9e3779b9);
  for (const feature of features) {
    for (let index = 0; index < size; index++) {
      const permuted = mix32(feature ^ seeds[index]);
      if (permuted < signature[index]) signature[index] = permuted;
    }
  }
  return signature;
}

/** Estimated Jaccard similarity: the share of signature positions that agree. */
export function jaccard(a, b) {
  if (!a?.length || !b?.length || a.length !== b.length) return 0;
  let agree = 0;
  for (let index = 0; index < a.length; index++) if (a[index] === b[index]) agree += 1;
  return agree / a.length;
}

const fixedSimhash = /^[0-9a-f]{16}$/i;

function countBits32(bits) {
  bits -= (bits >>> 1) & 0x55555555;
  bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
  return Math.imul((bits + (bits >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** Hamming distance between two hexadecimal SimHash values. */
export function hammingHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return Number.POSITIVE_INFINITY;
  if (a.length === 16 && b.length === 16 && fixedSimhash.test(a) && fixedSimhash.test(b)) {
    return countBits32(parseInt(a.slice(0, 8), 16) ^ parseInt(b.slice(0, 8), 16)) +
      countBits32(parseInt(a.slice(8), 16) ^ parseInt(b.slice(8), 16));
  }
  let distance = 0;
  let difference = BigInt(`0x${a || '0'}`) ^ BigInt(`0x${b || '0'}`);
  while (difference) { distance += Number(difference & 1n); difference >>= 1n; }
  return distance;
}

/**
 * Everything a caller needs about one body.
 *
 * `hash` is the normalized content address (identical formatting collapses);
 * `exactHash` is the byte address; `shingleCount` is how many shingles the
 * signatures actually saw, which is what the `content_fingerprint` row records
 * so a later audit can tell a thin sample from a full one.
 */
export function fingerprint(body, options = {}) {
  const text = typeof body === 'string' ? body : '';
  const normalized = normalizeBody(text);
  const features = shingleHashes(normalized, options);
  return {
    hash: contentHash(text),
    exactHash: exactHash(text),
    simhash: simhashHex(features),
    minhash: minhashSignature(features, options),
    shingleCount: features.length,
    normalizedCharacters: normalized.length,
    bytes: Buffer.byteLength(text, 'utf8'),
  };
}

/**
 * How two fingerprints relate.
 *
 * The order matters: byte identity is reported as exact, then the two sketches
 * get a vote. SimHash catches reordered or lightly edited copies that share few
 * shingles; Jaccard catches paraphrases that move enough words to flip bits. A
 * pair that passes either test is a duplicate; a pair in the 0.6–0.8 band is
 * reported as related so the caller can record the association without claiming
 * the bodies are the same.
 */
export function similarity(left, right) {
  if (!left || !right) return { relation: 'distinct', simhashDistance: Number.POSITIVE_INFINITY, jaccard: 0 };
  if (left.exactHash && left.exactHash === right.exactHash) {
    return { relation: 'exact', simhashDistance: 0, jaccard: 1 };
  }
  const distance = hammingHex(left.simhash, right.simhash);
  const estimate = jaccard(left.minhash, right.minhash);
  const relation = distance <= NEAR_DUPLICATE_SIMHASH || estimate >= NEAR_DUPLICATE_JACCARD ? 'near-duplicate'
    : estimate >= RELATED_JACCARD ? 'related' : 'distinct';
  return { relation, simhashDistance: distance, jaccard: Number(estimate.toFixed(4)) };
}
