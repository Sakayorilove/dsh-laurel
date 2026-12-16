import { normalizeBody } from './fingerprint.mjs';
import { isInternalMemory } from './memory-maintenance.mjs';

/**
 * Deterministic verdicts: the stage that costs no model call.
 *
 * A candidate memory is admitted only when a machine can say where it came from
 * (an exact span of an original), what it applies to (a scope derivable from that
 * original), and how it relates to what is already held (the same statement, a
 * later statement in the same dimension, or a contradiction). Everything here is
 * a function of the candidate, the originals it cites, and the existing entries
 * — no clock-shaped surprises, no network, no model.
 *
 * The engine never writes. It returns a decision and the reasons for it, so the
 * caller can persist both. That split is what makes the judgments re-runnable:
 * when the rules change, the same inputs produce a new verdict and the old one is
 * still in the log.
 */

/** What the caller should do with a candidate. */
export const DECISIONS = Object.freeze(['admit', 'duplicate', 'supersede', 'conflict', 'reject']);

/** The four states of section 4.4, in their display order. */
export const EVIDENCE_STATES = Object.freeze(['verified', 'contested', 'pending-evidence', 'orphan']);
export const STATE_RANK = Object.freeze({ verified: 1, contested: 2, 'pending-evidence': 3, orphan: 4 });

/** Reasons a candidate is refused outright. Each is a property of the candidate,
 *  not of the corpus, so the same input always produces the same code. */
export const REJECTIONS = Object.freeze({
  NO_CITATION: 'no citation supplied',
  SOURCE_UNAVAILABLE: 'cited original is not among the supplied originals',
  SOURCE_VERSION: 'cited version does not match the supplied original',
  SOURCE_INELIGIBLE: 'cited source is not an active visible original',
  QUOTE_NOT_FOUND: 'quote is not a substring of the cited original',
  QUOTE_AMBIGUOUS: 'quote occurs more than once and offsets were not given',
  OFFSETS_DISAGREE: 'start/end do not match the quote in the cited original',
  QUOTE_TOO_SHORT: 'quote carries no content after normalization',
  SCOPE_NOT_DERIVABLE: 'asserted scope cannot be derived from the cited original',
  DIMENSION_MISSING: 'a claim that can supersede needs a stable dimension',
});

/** The comparison axes of a memory: two entries with the same key talk about the
 *  same thing, and only then can one replace or contradict the other. */
export function comparisonKey(record) {
  const meta = record?.metadata ?? {};
  return {
    kind: record?.kind ?? null,
    subject: typeof record?.subject === 'string' ? record.subject.trim() : null,
    dimension: meta.dimension ?? meta.preferenceKey ?? null,
    claimType: meta.claimType ?? null,
    conditions: JSON.stringify(canonical(meta.conditions ?? [])),
    scope: JSON.stringify(canonical(record?.scope ?? {})),
    environment: JSON.stringify(canonical(record?.environment ?? {})),
  };
}

/** Two records claim the same dimension when every comparison axis agrees. */
export function sameDimension(left, right) {
  const a = comparisonKey(left), b = comparisonKey(right);
  return ['kind', 'subject', 'dimension', 'claimType', 'conditions', 'scope', 'environment'].every(axis => a[axis] === b[axis]);
}

/** The same statement in the same dimension. Normalized bodies compare equal, so
 *  reformatting is not a new memory and a real rewording is. */
export function equivalent(left, right) {
  return sameDimension(left, right) && normalizeBody(left?.body ?? '') === normalizeBody(right?.body ?? '');
}

/**
 * Validate one citation against the supplied originals.
 *
 * The contract is deliberately stricter than "the quote appears somewhere": a
 * quote that occurs twice does not identify a span, and a citation with offsets
 * that disagree with its own text is a fabrication that happens to be a
 * substring. Either case is refused, because a memory whose provenance cannot be
 * re-derived is not a memory the vault should hold.
 *
 * Returns `{ ok: true, span }` or `{ ok: false, code, detail }`. The span is
 * always the resolved offsets, never the model's, so downstream code has one
 * source of truth for where the text lives.
 */
export function validateCitation(citation, originals) {
  const supplied = Array.isArray(originals) ? originals : [];
  if (!citation || typeof citation !== 'object') return reject(REJECTIONS.NO_CITATION);
  const versions = supplied.filter(item => item && item.id === citation.id);
  if (!versions.length) return reject(REJECTIONS.SOURCE_UNAVAILABLE);
  const record = Number.isSafeInteger(citation.version) && citation.version > 0 && versions.find(item => item.version === citation.version);
  if (!record) return reject(REJECTIONS.SOURCE_VERSION);
  if (record.kind !== 'E' || record.status !== 'active' || record.metadata?.sourceKind !== 'host-visible-event'
    || record.metadata?.excludedFromIndependentSupport === true || isInternalMemory(record)) return reject(REJECTIONS.SOURCE_INELIGIBLE);
  const body = typeof record.body === 'string' ? record.body : '';
  const quote = typeof citation.quote === 'string' ? citation.quote : '';
  if (!quote.trim()) return reject(REJECTIONS.QUOTE_TOO_SHORT);
  if (!body.includes(quote)) return reject(REJECTIONS.QUOTE_NOT_FOUND);

  const first = body.indexOf(quote);
  const hasOffsets = citation.start !== undefined || citation.end !== undefined;
  if (hasOffsets) {
    const start = citation.start, end = citation.end;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end > body.length
      || body.slice(start, end) !== quote) return reject(REJECTIONS.OFFSETS_DISAGREE);
    return accept(record, quote, start, end);
  }
  if (body.indexOf(quote, first + 1) !== -1) return reject(REJECTIONS.QUOTE_AMBIGUOUS);
  return accept(record, quote, first, first + quote.length);
}

function accept(record, quote, start, end) {
  return { ok: true, span: { id: record.id, version: record.version, quote, start, end,
    session: record.metadata?.session ?? null, at: record.times?.eventEstimated ? null : record.times?.event ?? null } };
}

function reject(code) {
  return { ok: false, code, detail: code };
}

const AXES = ['project', 'workspace', 'session', 'task'];
const LEVEL_AXES = { global: [], project: ['project'], workspace: ['project', 'workspace'],
  session: ['project', 'workspace', 'session'], task: ['project', 'workspace', 'task'] };

/**
 * A scope is derivable when the candidate does not claim less specificity than
 * its source. Narrowing is allowed (a session-scoped fact taken from a
 * project-scoped original still says where it holds); broadening is not, because
 * that is how a local exception silently becomes a global rule. Extra axes the
 * source does not constrain must match the runtime identity, otherwise the
 * candidate is inventing an address where none was observed.
 */
export function scopeDerivable(candidateScope, originalScope, access = {}) {
  const candidate = candidateScope ?? {}, source = originalScope ?? {};
  const scopeAxes = scope => scope.level == null ? AXES : Object.hasOwn(LEVEL_AXES, scope.level) ? LEVEL_AXES[scope.level] : null;
  const required = scopeAxes(candidate), sourceAxes = scopeAxes(source);
  const incomplete = (scope, axes) => scope.level != null && axes.some(axis => typeof scope[axis] !== 'string' || !scope[axis]);
  if (required === null || sourceAxes === null || incomplete(candidate, required) || incomplete(source, sourceAxes)) {
    return { ok: false, axis: 'level', reason: 'invalid-scope' };
  }
  for (const axis of AXES) {
    const value = required.includes(axis) ? candidate[axis] : undefined;
    const from = sourceAxes.includes(axis) ? source[axis] : undefined;
    if (value === undefined || value === null) {
      if (from !== undefined && from !== null) return { ok: false, axis, reason: 'broadens' };
      continue;
    }
    if (from !== undefined && from !== null) {
      if (value !== from) return { ok: false, axis, reason: 'mismatch' };
      continue;
    }
    if (access[axis] !== value) {
      return { ok: false, axis, reason: 'unobserved' };
    }
  }
  return { ok: true };
}

/**
 * The relationship between a candidate and one existing entry.
 *
 * `newer` is decided from evidence times, never from wall-clock order of arrival:
 * a candidate quoting an earlier original than the entry it would replace cannot
 * be a correction of it. When the times are the same or unknown, the pair is a
 * conflict — two statements about one dimension that the machine cannot order are
 * exactly what a human-free pipeline must not resolve by guessing.
 */
/** The time a record speaks for: when the evidence was produced, not when the row
 *  was written. `validFrom` is the entry's own claim about its validity; the
 *  event time of the cited original is the fallback for a candidate. */
export function recordTime(record) {
  return record?.times?.validFrom ?? record?.times?.event ?? null;
}

export function relationship(candidate, existing, { candidateAt = recordTime(candidate), existingAt = recordTime(existing) } = {}) {
  if (!sameDimension(candidate, existing)) return 'distinct';
  if (normalizeBody(candidate.body ?? '') === normalizeBody(existing.body ?? '')) return 'equivalent';
  const left = toMillis(candidateAt);
  const right = toMillis(existingAt);
  if (left !== null && right !== null && left > right) return 'supersede';
  if (left !== null && right !== null && left < right) return 'superseded-by';
  return 'conflict';
}

/**
 * Judge one candidate.
 *
 * Order of checks is the design's order: citations first (nothing else matters
 * about an unverifiable claim), then scope, then the corpus comparison. The
 * result carries every reason found rather than the first, so a caller can log
 * why a candidate was refused without re-running the engine.
 *
 * `existing` may be supplied as the comparanda only — the caller is expected to
 * have narrowed it with an index, not to hand over the whole vault.
 */
export function judge(candidate, { originals = [], existing = [], access = {} } = {}) {
  const reasons = [];
  const citations = Array.isArray(candidate?.citations) ? candidate.citations : [];
  if (!citations.length) return refuse([REJECTIONS.NO_CITATION]);
  const spans = [];
  for (const citation of citations) {
    const checked = validateCitation(citation, originals);
    if (!checked.ok) return refuse([checked.code], { spans: [] });
    spans.push(checked.span);
  }
  const cited = [...new Map(spans.map(span => [JSON.stringify([span.id, span.version]), span])).values()];
  const derivations = cited.map(span => {
    const origin = originals.find(item => item?.id === span.id && item.version === span.version);
    return { span, ...scopeDerivable(candidate.scope, origin?.scope, access) };
  });
  const failure = derivations.find(derivation => !derivation.ok);
  if (failure) {
    return refuse([`${REJECTIONS.SCOPE_NOT_DERIVABLE}:${failure.reason}`], { spans });
  }
  const dimension = candidate?.metadata?.dimension ?? candidate?.metadata?.preferenceKey;
  if (typeof dimension !== 'string' || !dimension.trim()) return refuse([REJECTIONS.DIMENSION_MISSING], { spans });

  const candidateAt = latestTime(cited.map(span => span.at));
  const compared = [];
  for (const entry of existing) {
    const relation = relationship(candidate, entry, { candidateAt });
    if (relation === 'distinct') continue;
    compared.push({ id: entry.id, version: entry.version, relation });
  }
  const duplicate = compared.find(entry => entry.relation === 'equivalent');
  if (duplicate) return { decision: 'duplicate', spans, compared, reasons: [...reasons, 'same statement already held'] };
  const conflict = compared.find(entry => entry.relation === 'conflict');
  if (conflict) return { decision: 'conflict', spans, compared, reasons: [...reasons, 'rival statement in the same dimension'] };
  const supersedes = compared.filter(entry => entry.relation === 'supersede');
  const superseded = compared.filter(entry => entry.relation === 'superseded-by');
  if (superseded.length) return { decision: 'reject', spans, compared, reasons: [...reasons, 'candidate is older than a held statement'] };
  if (supersedes.length) return { decision: 'supersede', spans, compared, supersedes, reasons };
  return { decision: 'admit', spans, compared, reasons };
}

function refuse(reasons, extra = {}) {
  return { decision: 'reject', spans: [], compared: [], reasons, ...extra };
}

/**
 * The evidence state of one entry, from three independent signals.
 *
 * `pending-evidence` is a normal state, not a to-do: a memory nobody has needed
 * yet is not a failure of the memory. Only `orphan` — never used, never cited,
 * older than the retention horizon — enters the review queue, and it enters it
 * rather than being deleted.
 */
export function evidenceState({ usageCount = 0, refutations = [], lastReadAt = null, now = Date.now(), orphanAfterDays = 180 } = {}) {
  if (Array.isArray(refutations) && refutations.some(refutation => refutation && refutation.resolved !== true)) return 'contested';
  if (usageCount > 0) return 'verified';
  const last = toMillis(lastReadAt);
  if (last !== null && now - last > orphanAfterDays * 86400000) return 'orphan';
  return 'pending-evidence';
}

export const stateRank = state => STATE_RANK[state] ?? 5;

function toMillis(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

function latestTime(values) {
  const times = values.map(toMillis);
  return times.length && times.every(time => time !== null) ? Math.max(...times) : null;
}

function canonical(value) {
  return Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, canonical(value[key])]))
    : value;
}
