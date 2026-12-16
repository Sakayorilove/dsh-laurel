import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { estimateTokens } from './context.mjs';
import { StoneError, tokens } from './policy.mjs';
import { fitRecallProjection, usefulRecallExcerpt } from './recall.mjs';

const cursorKey = randomBytes(32);
const scanLimit = 160;
const byteLimit = 8 * 1024 * 1024;
const timeLimitMs = 240;
const allowed = new Set(['originSessions', 'query', 'queries', 'limit', 'maxTokens', 'eventAfter', 'eventBefore', 'projectHint', 'cursor', 'signal']);
const isBoundedText = (value, max) => typeof value === 'string' && value.length <= max && !!value.trim() && !/[\x00-\x1f\x7f]/u.test(value);
const invalid = message => { throw new StoneError('INVALID_INPUT', message); };

export function normalizeSearchQueries(query, variants) {
  if ((query === undefined) === (variants === undefined)) invalid('Use either search.query or search.queries.');
  const requested = variants ?? [query];
  if (!Array.isArray(requested) || requested.length < 1 || requested.length > 4
    || !Array.from(requested).every(text => isBoundedText(text, 256) && !/\[\[project:/iu.test(text)))
    invalid('Use 1..4 nonempty queries up to 256 characters each and a separate projectHint when needed.');
  const queries = [...new Set(requested.map(text => text.trim()))].sort();
  const words = tokens(queries.join(' '));
  if (!words.length || words.length > 96) invalid('Use 1..96 indexed search terms.');
  return queries;
}

export function normalizeScopedSearch(args) {
  if (Object.keys(args).some(key => !allowed.has(key))) invalid('Scoped archive search only accepts explicit source IDs, one query form, projectHint, event bounds, and response controls.');
  const { originSessions, query, queries: variants, limit = 8, maxTokens, projectHint, cursor } = args;
  if (!Array.isArray(originSessions) || originSessions.length < 1 || originSessions.length > 8
    || !Array.from(originSessions).every(id => isBoundedText(id, 256) && id === id.trim()))
    invalid('search.originSessions must be an array of 1..8 exact session IDs up to 256 characters each.');
  const queries = query === undefined && variants === undefined ? [] : normalizeSearchQueries(query, variants);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 32) invalid('Scoped search.limit must be 1..32.');
  if (maxTokens !== undefined && (!Number.isSafeInteger(maxTokens) || maxTokens < 1)) invalid('search.maxTokens must be a positive integer.');
  if (projectHint !== undefined && !isBoundedText(projectHint, 128)) invalid('Invalid projectHint.');
  if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 1024 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/u.test(cursor)))
    invalid('Invalid scoped search cursor.');
  const bounds = {};
  for (const name of ['eventAfter', 'eventBefore']) {
    const date = args[name];
    if (date === undefined) continue;
    const calendarDate = typeof date === 'string' && /^(\d{4}-\d{2}-\d{2})(?:T[\d:.+-]+Z?)?$/u.exec(date)?.[1];
    if (!calendarDate || new Date(`${calendarDate}T00:00:00Z`).toJSON()?.slice(0, 10) !== calendarDate
      || !Number.isFinite(Date.parse(date)))
      invalid(`Invalid ${name} date.`);
    bounds[name] = new Date(date).toISOString();
  }
  if (bounds.eventAfter && bounds.eventBefore && bounds.eventAfter >= bounds.eventBefore) invalid('eventAfter must precede eventBefore.');
  return { originSessions: [...new Set(originSessions)].sort(), queries, limit, ...bounds,
    ...(maxTokens !== undefined ? { maxTokens } : {}), ...(projectHint !== undefined ? { projectHint: projectHint.trim() } : {}), ...(cursor !== undefined ? { cursor } : {}) };
}

const sign = (payload, scope) => createHmac('sha256', cursorKey).update(scope).update('.').update(payload).digest();

function encodeCursor(upper, positions, scope) {
  const payload = Buffer.from(JSON.stringify([upper, positions])).toString('base64url');
  return `${payload}.${sign(payload, scope).toString('base64url')}`;
}

function decodeCursor(cursor, scope) {
  const [payload, signature] = cursor.split('.');
  const provided = Buffer.from(signature, 'base64url');
  if (provided.length !== 32 || !timingSafeEqual(sign(payload, scope), provided)) invalid('Scoped search cursor expired or does not match this search.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString());
}

function scanSource(store, access, filters, query, state, work, sourcesLeft, limit, upper) {
  const { originSession: sessionId } = filters;
  const [before, rank, delivered = 0] = state || [];
  const result = { sessionId, state, positions: [], records: [], next: null, delivered };
  const page = (options, checkpoints) => {
    const remaining = work.deadline - performance.now();
    if (work.rows < 1 || work.bytes < 1 || remaining <= 0) return null;
    const result = store.page(access, { ...filters, ...options,
      maxScan: Math.max(1, Math.floor(work.rows / sourcesLeft)), maxBytes: Math.min(work.bytes, Math.max(2 * 1024 * 1024, Math.floor(work.bytes / sourcesLeft))),
      maxMillis: Math.max(1, remaining / sourcesLeft) }, checkpoints);
    work.rows -= result.coverage.scanned;
    work.bytes -= result.coverage.scannedBytes;
    return result;
  };
  const position = { upper, before: before ?? upper + 1, rank: rank ?? null };
  if (state !== null && state !== false) {
    const checkpoints = { position, items: result.positions };
    const hits = page({ query, ranking: 'query-coverage', limit }, checkpoints);
    if (!hits) return { ...result, deferred: true };
    result.records = hits.items;
    result.next = checkpoints.next;
    if (!hits.coverage.complete && hits.coverage.reason === 'byte-budget' && !hits.coverage.scanned && !result.records.length) {
      // An oversize row may fit a narrower batch. Avoid an unchanged resume.
      result.next = false;
    }
  }
  if (result.records.length) return { ...result, available: true };
  const available = page({ limit: 1, eventAfter: undefined, eventBefore: undefined }, { position: { upper, before: upper + 1 }, items: [] });
  if (!available || !available.items.length && !available.coverage.complete) return { ...result, deferred: true };
  // SQL only preselects rows. Existence is established by a verified record that
  // the caller can read. Missing and forbidden sources have identical output.
  return { ...result, available: available.items.length > 0 };
}

const pinnedRecord = (record, projection) => ({
  record: { ...projection, kind: 'E', hash: record.hash, actor: record.metadata.actor, status: record.status, evidenceStatus: 'verified',
    origin: { session: record.metadata.session, seq: record.metadata.origin?.seq ?? record.metadata.sequence },
    excerpt: projection.excerpt ?? { start: 0, end: record.body.length, totalCharacters: record.body.length, complete: true } },
  status: 'verified',
});

/** Read bounded, exact original excerpts from explicitly selected sessions. */
export function scopedArchiveRecall(store, args, access, budget, signal) {
  const { originSessions, queries, projectHint, eventAfter, eventBefore, limit, cursor } = args;
  const routed = projectHint === undefined ? null : store.projects.route({ projectHint }, access);
  const projectIds = routed?.request.projectIds;
  const scope = JSON.stringify([store.root, access.owner, access.domain, access.mode ?? 'real', access.project, access.workspace,
    access.session, access.task, access.environment, originSessions, queries, projectHint, projectIds, eventAfter, eventBefore]);
  const [upper, positions] = cursor ? decodeCursor(cursor, scope)
    : [Number(store.db.prepare('SELECT COALESCE(MAX(rowid),0) AS n FROM records').get().n), originSessions.map(() => [])];
  const filters = { kind: 'E', sourceKinds: ['host-visible-event', 'host-history-import'], statuses: ['active'], verifiedOnly: true, projectIds, eventAfter, eventBefore };
  const work = { rows: scanLimit, bytes: byteLimit, deadline: performance.now() + timeLimitMs };
  const query = queries.join(' ');
  const states = originSessions.map((originSession, index) => {
    signal?.throwIfAborted();
    return scanSource(store, access, { ...filters, originSession }, query, positions[index], work, originSessions.length - index, limit, upper);
  });
  const candidates = states.flatMap((source, index) => source.records.map((item, offset) => ({ item, index, wave: source.delivered + offset })))
    .sort((a, b) => a.wave - b.wave || (b.item.relevance ?? 0) - (a.item.relevance ?? 0) || a.index - b.index);
  const consumed = states.map(() => 0), records = [];
  const positionAfter = (source, count) => {
    if (source.deferred) return source.state;
    if (!source.available) return null;
    if (count < source.records.length) return count ? [...source.positions[count - 1], source.delivered + count] : source.state;
    if (source.state === false || source.next === false) return false;
    return source.next && [...source.next, source.delivered + count];
  };
  const envelope = (sources, nextCursor, complete, projectionComplete) => ({
    records, sources, coverage: { complete, scope: 'archive-index', capture: 'not-assessed' }, projectionComplete, nextCursor,
    ...(routed ? { projectRouting: routed.routing } : {}),
  });
  const potentialCursor = candidates.length > 1 || states.some(source => source.deferred || source.next);
  const cursorReserve = potentialCursor ? encodeCursor(upper, originSessions.map(() => [upper + 1, 193, upper]), scope) : null;
  const responseReserve = estimateTokens(envelope(originSessions.map(sessionId => ({ sessionId, status: 'unavailable' })), cursorReserve, false, false));
  const payloadBudget = budget - responseReserve;
  const target = Math.min(limit, candidates.length, Math.max(1, Math.floor(payloadBudget / 430)));
  const appendProjection = ({ item, index }, share) => {
    signal?.throwIfAborted();
    const { record } = item, wrap = projection => pinnedRecord(record, projection);
    const value = { ...record, status: item.status, state: record.status };
    const projection = fitRecallProjection(value, record, query, share, wrap);
    if (!usefulRecallExcerpt(projection, record, query)) return false;
    records.push(wrap(projection));
    consumed[index]++;
    return true;
  };
  for (const [offset, candidate] of candidates.entries()) {
    if (records.length >= target) break;
    const { item, index } = candidate;
    const source = states[index], current = source.records[consumed[index]];
    if (current !== item) continue; // Preserve a prefix of each source for resumption.
    const remaining = payloadBudget - Buffer.byteLength(JSON.stringify(records)) + 2;
    const share = Math.floor(remaining / Math.min(target - records.length, candidates.length - offset));
    appendProjection(candidate, share);
  }
  if (!records.length) {
    // A fair share may be too small for any useful long excerpt. Let the first
    // fitting source head use the rest of the budget and resume other hits later.
    candidates.some(candidate => candidate.item === states[candidate.index].records[0]
      && appendProjection(candidate, payloadBudget));
  }
  if (candidates.length && !records.length)
    throw new StoneError('SEARCH_BUDGET', 'Scoped archive results exceed the response budget. Narrow the sources or increase maxTokens.');
  const next = states.map((source, index) => positionAfter(source, consumed[index]));
  const advanced = JSON.stringify(next) !== JSON.stringify(positions);
  const nextCursor = advanced && next.some(Array.isArray) ? encodeCursor(upper, next, scope) : null;
  const sources = states.map((source, index) => {
    const status = source.records.length ? 'matched' : source.deferred || source.available && next[index] !== null ? 'incomplete'
      : source.available ? 'no-match' : 'unavailable';
    return { sessionId: source.sessionId, status };
  });
  const coverageComplete = sources.every(source => source.status === 'matched' || source.status === 'no-match')
    && states.every(source => !source.deferred && source.state !== false && source.next === null);
  const result = envelope(sources, nextCursor, coverageComplete, records.length === candidates.length);
  if (estimateTokens(result) > budget) throw new StoneError('SEARCH_BUDGET', 'Scoped archive coverage exceeds the response budget. Narrow the sources or increase maxTokens.');
  signal?.throwIfAborted();
  return result;
}
