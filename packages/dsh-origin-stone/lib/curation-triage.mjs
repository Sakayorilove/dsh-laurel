import { createHash } from 'node:crypto';
import { hammingHex, NEAR_DUPLICATE_SIMHASH, normalizeBody, shingleHashes, simhashHex } from './fingerprint.mjs';
import { isInternalMemory } from './memory-maintenance.mjs';

/**
 * Deterministic triage: decide, without a model, which captured events could ever
 * become a memory.
 *
 * The rules mirror what the maintenance scheduler already does — the same
 * `isInternalMemory` test, the same 4096-byte original bound, the same
 * `host-visible-event` requirement — so this classifies exactly the population
 * the scheduler would consider, and never invents a second definition of
 * eligible. Offline comparison measures exact repeats and potential near-duplicates
 * without changing the production scheduler or discarding source evidence.
 *
 * The output is a denominator, not a decision. Nothing here writes, deletes or
 * promotes; it reports how much of a vault is structurally incapable of becoming
 * memory, so a later stage can be sized against a measured number instead of an
 * assumed one.
 */

export const DEFAULT_MAX_ORIGINAL_BYTES = 4096;

/** Applied in this order; the first match is the reason recorded. */
export const EXCLUSION_RULES = Object.freeze([
  'not-original',
  'internal-record',
  'non-real-mode',
  'non-participant-actor',
  'empty-body',
  'tool-request-only',
  'mechanical-mutation-receipt',
  'quoted-file-snapshot',
  'oversized',
  'exact-duplicate',
  'near-duplicate',
]);

/**
 * The lanes the maintenance scheduler actually reads from. It alternates between
 * `user` and `tool` and never scans the assistant lane, so an assistant message
 * is not a memory the model would ever have been asked about.
 */
const PARTICIPANT_ACTORS = Object.freeze(['user', 'tool']);

const digest = body => createHash('sha256').update(body).digest('hex');

const isOriginal = record => record?.kind === 'E' && record?.metadata?.sourceKind === 'host-visible-event';

/**
 * The one reason this record can never become a memory, or null when it can.
 *
 * `seen` maps a body hash to the first record that carried it, and is only
 * consulted for records that survived the earlier rules: calling a duplicate of
 * an internal record a duplicate would overstate how much content is redundant.
 */
const hostPath = String.raw`(?:[a-zA-Z]:[\\/]|/)[^<>\r\n]+`;
const editReceipt = new RegExp(`^The file ${hostPath} has been updated successfully\\.(?:\\r?\\n)?$`, 'u');
const writeReceipt = new RegExp(`^<path>${hostPath}</path>\\r?\\n<type>file</type>\\r?\\n<content>\\r?\\n(?:Created|Updated) file\\r?\\n</content>(?:\\r?\\n)?$`, 'u');
const fileSnapshot = new RegExp(`^<path>${hostPath}</path>\\r?\\n<type>file</type>\\r?\\n<content>\\r?\\n\\d+[\\t: ][\\s\\S]*\\r?\\n</content>(?:\\r?\\n)?$`, 'u');

function evidenceLane(record) {
  const { eventType, actor, toolName, isError } = record.metadata;
  if (actor !== 'tool') return null;
  if (eventType === 'tool/call') return 'tool-request-only';
  if (eventType !== 'tool/result' || isError !== false) return null;
  if (toolName === 'edit' && editReceipt.test(record.body) || toolName === 'write' && writeReceipt.test(record.body)) return 'mechanical-mutation-receipt';
  // A verbatim file read is an attached source. Its contents do not establish that a procedure ran or that a convention was approved.
  if (toolName === 'read' && fileSnapshot.test(record.body)) return 'quoted-file-snapshot';
  return null;
}

export function firstExclusion(record, { maxOriginalBytes = DEFAULT_MAX_ORIGINAL_BYTES, seen, evidenceOnly = false } = {}) {
  if (!isOriginal(record)) return 'not-original';
  if (isInternalMemory(record)) return 'internal-record';
  if ((record.mode ?? 'real') !== 'real') return 'non-real-mode';
  if (!PARTICIPANT_ACTORS.includes(record.metadata?.actor ?? record.subject)) return 'non-participant-actor';
  const body = typeof record.body === 'string' ? record.body : '';
  if (!body.trim()) return 'empty-body';
  if (evidenceOnly) {
    const { actor, eventType } = record.metadata;
    if (actor === 'user' && eventType === 'user/message') return null;
    const lane = evidenceLane(record);
    if (lane) return lane;
  }
  if (Buffer.byteLength(body, 'utf8') > maxOriginalBytes) return 'oversized';
  if (seen?.has(digest(body))) return 'exact-duplicate';
  return null;
}

/**
 * Accumulate a triage over records, one at a time.
 *
 * Streaming rather than array-based because the vault is larger than the report:
 * a 68k-record vault needs a hash per eligible body, not a parsed copy of every
 * record held live at once.
 */
export function createTriage({ maxOriginalBytes = DEFAULT_MAX_ORIGINAL_BYTES, compareNearby = false, excludeNearDuplicates = compareNearby, evidenceOnly = false } = {}) {
  if (!Number.isSafeInteger(maxOriginalBytes) || maxOriginalBytes < 1) throw new RangeError('Invalid original byte bound');
  const seen = new Map();
  const bands = new Map();
  const excluded = new Map(EXCLUSION_RULES.map(rule => [rule, { records: 0, bytes: 0 }]));
  const totals = { records: 0, bytes: 0, eligible: 0, eligibleBytes: 0, duplicateBytes: 0 };

  return {
    add(record) {
      const body = typeof record?.body === 'string' ? record.body : '';
      const bytes = Buffer.byteLength(body, 'utf8');
      totals.records += 1;
      totals.bytes += bytes;
      let reason = firstExclusion(record, { maxOriginalBytes, evidenceOnly });
      const userOriginal = evidenceOnly && record?.metadata?.actor === 'user' && record.metadata.eventType === 'user/message';
      const key = compareNearby && !reason && !userOriginal ? segmentKey(record) : null;
      const lane = key === null ? null : JSON.stringify([key, record.metadata?.actor ?? record.subject,
        record.metadata?.eventType, record.metadata?.toolName, record.metadata?.isError]);
      const exact = reason || userOriginal ? null : !compareNearby ? digest(body) : lane === null ? null : JSON.stringify([lane, digest(body)]);
      if (!reason && exact !== null && seen.has(exact)) reason = 'exact-duplicate';
      if (!reason && excludeNearDuplicates && lane !== null && nearby(bands, lane, body)) reason = 'near-duplicate';
      if (reason) {
        const bucket = excluded.get(reason);
        bucket.records += 1; bucket.bytes += bytes;
        if (reason === 'exact-duplicate') {
          const held = seen.get(exact);
          held.copies += 1; totals.duplicateBytes += bytes;
        }
        return reason;
      }
      if (exact !== null) seen.set(exact, { id: record.id, copies: 1 });
      totals.eligible += 1; totals.eligibleBytes += bytes;
      return null;
    },
    report() {
      const groups = [...seen.values()].filter(entry => entry.copies > 1);
      return {
        maxOriginalBytes,
        totals: {
          records: totals.records,
          megabytes: toMb(totals.bytes),
          eligibleRecords: totals.eligible,
          eligibleMegabytes: toMb(totals.eligibleBytes),
        },
        excluded: Object.fromEntries(EXCLUSION_RULES.map(rule => [rule, {
          records: excluded.get(rule).records, megabytes: toMb(excluded.get(rule).bytes),
        }])),
        duplicates: {
          groups: groups.length,
          redundantCopies: groups.reduce((sum, entry) => sum + entry.copies - 1, 0),
          megabytes: toMb(totals.duplicateBytes),
          largestGroups: groups.sort((a, b) => b.copies - a.copies).slice(0, 5).map(entry => ({ id: entry.id, copies: entry.copies })),
        },
        eligibleShare: totals.records ? round(totals.eligible / totals.records, 4) : 0,
      };
    },
  };
}

/** Stable stratified sample; only local references, never evidence text, enter the report. */
export function createTriageAudit({ samplesPerBucket = 6, seed = 'curation-triage-audit-v1' } = {}) {
  if (!Number.isSafeInteger(samplesPerBucket) || samplesPerBucket < 1 || samplesPerBucket > 100) throw new RangeError('Invalid sample count');
  const strata = new Map();
  const allowedEvents = new Set(['user/message', 'assistant/message', 'tool/call', 'tool/result']);
  return {
    add(record, reason) {
      const event = allowedEvents.has(record.metadata?.eventType) ? record.metadata.eventType : 'other';
      const status = record.metadata?.isError === true ? 'error' : record.metadata?.isError === false ? 'ok' : 'unknown';
      const key = `${event}:${status}:${reason ?? 'eligible'}`;
      if (!strata.has(key)) strata.set(key, { count: 0, bytes: 0, samples: [] });
      const bucket = strata.get(key);
      bucket.count++;
      const bytes = Buffer.byteLength(record.body ?? '');
      bucket.bytes += bytes;
      const rank = digest(JSON.stringify([seed, record.id, record.version]));
      if (bucket.samples.length < samplesPerBucket || rank < bucket.samples.at(-1).rank) {
        bucket.samples.push({ id: record.id, version: record.version, bytes, rank });
        bucket.samples.sort((a, b) => a.rank.localeCompare(b.rank));
        bucket.samples.splice(samplesPerBucket);
      }
    },
    report({ includeReferences = false } = {}) {
      return Object.fromEntries([...strata.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, bucket]) =>
        [key, { count: bucket.count, bytes: bucket.bytes,
          ...(includeReferences ? { samples: bucket.samples.map(({ rank, ...sample }) => sample) } : {}) }]));
    },
  };
}

/**
 * The M1 gate from the design: if more than a quarter of captured events survive
 * triage, the gate is not doing enough work and the model stage must not be built
 * on top of it. Returned as a verdict rather than a number so the caller cannot
 * quietly ignore it.
 */
export function gateVerdict(report, { limit = 0.25 } = {}) {
  const totals = report?.totals;
  const share = totals?.records ? totals.eligibleRecords / totals.records : report?.eligibleShare ?? 0;
  return {
    limit,
    share,
    pass: share <= limit,
    verdict: share <= limit ? 'within-limit' : 'stop-and-redesign-triage',
  };
}

function nearby(index, lane, body) {
  const shingles = shingleHashes(normalizeBody(body));
  if (shingles.length < 8) return false;
  const signature = simhashHex(shingles);
  // At Hamming distance <= 3, at least one of four disjoint bands is identical.
  const keys = [0, 4, 8, 12].map((offset, band) => JSON.stringify([lane, band, signature.slice(offset, offset + 4)]));
  const candidates = new Set(keys.flatMap(key => [...(index.get(key) ?? [])]));
  for (const candidate of candidates) if (hammingHex(signature, candidate) <= NEAR_DUPLICATE_SIMHASH) return true;
  for (const key of keys) {
    if (!index.has(key)) index.set(key, new Set());
    index.get(key).add(signature);
  }
  return false;
}

export function segmentKey(record) {
  const meta = record?.metadata;
  const session = meta?.session ?? record?.scope?.session;
  if (typeof session !== 'string' || !session || (record.mode ?? 'real') !== 'real') return null;
  return JSON.stringify([session, meta?.project, meta?.workspace, meta?.task, record.scope ?? null, record.environment ?? null]);
}

export function segmentSource(record) {
  return { id: record.id, version: record.version, sequence: record.metadata.sequence,
    actor: record.metadata.actor, body: record.body };
}

/** An offline budget estimate for complete source envelopes in original session order. */
export function createSegmentEstimate({ maxRecords = 64, maxBytes = 24576, includePlan = false } = {}) {
  if (![maxRecords, maxBytes].every(n => Number.isSafeInteger(n) && n > 0) || maxBytes < 2) throw new RangeError('Invalid segment bounds');
  const groups = new Map();
  let unplanned = 0;
  return {
    add(record) {
      const key = segmentKey(record), sequence = record.metadata?.sequence;
      if (key === null || !Number.isSafeInteger(sequence) || sequence < 0) { unplanned++; return; }
      const bytes = Buffer.byteLength(JSON.stringify(segmentSource(record)), 'utf8');
      if (bytes + 2 > maxBytes) { unplanned++; return; }
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ sequence, bytes, ...(includePlan ? { id: record.id, version: record.version } : {}) });
    },
    report() {
      let segments = 0, planned = 0, inputBytes = 0;
      const plan = [];
      for (const [key, group] of groups) {
        let count = 0, bytes = 2, sources = [];
        const flush = () => {
          if (!count) return;
          segments++; inputBytes += bytes;
          if (includePlan) plan.push({ binding: JSON.parse(key), sources, bytes });
          count = 0; bytes = 2; sources = [];
        };
        for (const item of group.sort((a, b) => a.sequence - b.sequence)) {
          if (count && (count >= maxRecords || bytes + 1 + item.bytes > maxBytes)) flush();
          bytes += item.bytes + (count ? 1 : 0);
          if (includePlan) sources.push({ id: item.id, version: item.version });
          count++; planned++;
        }
        flush();
      }
      return { segments, planned, unplanned, inputBytes, maxRecords, maxBytes, ...(includePlan ? { plan } : {}) };
    },
  };
}

function round(value, places = 1) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

/** Bytes to megabytes, rounded for a report. */
const toMb = bytes => round(bytes / 1048576);
