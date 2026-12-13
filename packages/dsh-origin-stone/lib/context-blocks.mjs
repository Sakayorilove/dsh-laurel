import { randomUUID, createHash } from 'node:crypto';
import { estimateTokens } from './context.mjs';
import { planFold as planFoldPolicy, planCardFolds, renderFoldCard, resolveV2, residencyOf } from './context-v2.mjs';
import { commandExit } from './working-context.mjs';
import { boundedToolCard, BOUNDED_CARD_MARKER } from './bounded-tools.mjs';
import { normalizeEvent, visibleText, PACKAGE as CONTEXT_PACKAGE, PLUGIN as CONTEXT_PLUGIN } from './adapter.mjs';

/** A prepared block may still be committed by `reconcile`; only a stale one is unrecoverable. */
const PREPARED_GRACE_MS = 10 * 60 * 1000;

/** Bounds for rebuilding a fork checkpoint's own originals. A checkpoint that
 *  shadows more than this is left exactly as the host wrote it: the plugin does
 *  not claim coverage it has not archived, and it does not spend an unbounded
 *  foreground page on someone else's log. */
export const INHERIT_MAX_EVENTS = 1024;
export const INHERIT_MAX_BYTES = 32 * 1024 * 1024;
/** How much one foreground pass may archive. A pass never costs more than this,
 *  and the next safe step continues from the durable records it left behind. */
export const INHERIT_PAGE_EVENTS = 128;
export const INHERIT_PAGE_BYTES = 6 * 1024 * 1024;

/** Log event types this plugin is willing to reproduce as the model-visible original. */
const VISIBLE_EVENT_TYPES = new Set(['user/message', 'assistant/message', 'tool/call', 'tool/result']);

/** Provenance kinds that may be read back as an original.
 *
 *  `host-visible-event` is an event this session saw on its own surface.
 *  `fork-inherited-event` is an event this session inherited from a host fork
 *  checkpoint and archived itself, under the checkpoint that vouches for it.
 *  `host-history-import` is a row another maintenance pass copied from a different
 *  session's log; it is *not* this session's own surface and is therefore never a
 *  readable original here — importing more rows must not widen what the model can
 *  quote back as this conversation.
 */
const READABLE_SOURCE_KINDS = new Set(['host-visible-event', 'fork-inherited-event']);

const readableKind = metadata => READABLE_SOURCE_KINDS.has(metadata?.sourceKind);

/** Appended to a tool-bearing summary so the model knows the exact originals are
 * readable by block ID. Shared with fork validation: the host's native summary
 * carries the text before this hint, while the card carries it after. */
export const ARCHIVE_HINT = '\nExact tool results remain archived. Use dsh_origin_stone context_read with a case-sensitive literal query to find the earliest matching tool result in this session, or add this block ID to narrow the search. Do not rerun tools to recover output.';

// The placeholder has the exact length of the UUID allocated by stage(), so
// shrink preflight prices the final block without persisting an unused record.
export const contextBlockBody = (text, id = 'context-block-00000000-0000-0000-0000-000000000000') => `<origin-stone-block id="${id}">\n${text}\n</origin-stone-block>`;

/** Block cards are plugin-owned user messages. They must never claim the native
 *  'compact-checkpoint' producer kind: DSH only admits that kind inside an open
 *  compaction bracket, so a bare append makes the whole session log unloadable.
 *  Older 0.5.x logs did use it; readers still accept the tag from either kind. */
export function blockCardId(event) {
  if (event?.type !== 'user/message') return undefined;
  const kind = event.data.source?.kind;
  if (kind !== 'compact-checkpoint' && kind !== 'dsh-origin-stone') return undefined;
  const text = event.data.content?.filter(block => block.type === 'text').map(block => block.text).join('\n') ?? '';
  return text.match(/<origin-stone-block id="(context-block-[a-f0-9-]+)">/u)?.[1];
}

/** Derived working notes share the original archive's ACL, revisions and erasure graph. */
export class ContextBlocks {
  constructor(engine) { this.engine = engine; this.store = engine.store; }
  list(access, limit = 100) {
    this.store._assert(access);
    const rows = this.store.db.prepare("SELECT id FROM records WHERE json_extract(data,'$.metadata.view')='context-block' AND json_extract(data,'$.owner')=? AND json_extract(data,'$.domain')=? AND mode=? AND json_extract(data,'$.scope.session')=? ORDER BY rowid DESC LIMIT ?")
      .all(access.owner, access.domain, access.mode ?? 'real', access.session, limit);
    return this.store._withEvidenceReader(access, read => rows.map(row => read(row.id)).filter(Boolean));
  }
  stage(summary, args, control, access) {
    this.engine.contexts.validateCheckpoint(args, access);
    const id = `context-block-${randomUUID()}`;
    const text = contextBlockBody(summary.text, id);
    return this.store.put({ id, kind: 'STATE', status: 'active', title: 'Context working block', body: text,
      scope: { level: 'session', session: access.session, ...(access.project ? { project: access.project } : {}), ...(access.workspace ? { workspace: access.workspace } : {}) },
      sources: summary.coverage.map(({ id, version }) => ({ id, version })), dependencies: summary.coverage.map(({ id, version }) => ({ id, version })),
      metadata: { view: 'context-block', excludedFromIndependentSupport: true, provenance: 'derived-context-working-note',
        state: 'prepared', contextEpoch: control.epoch, tier: 1, parentIds: [], retired: false, coverage: summary.coverage, envelope: summary.envelope,
        checkedBy: 'context-source-coverage-v1', checkedAt: new Date().toISOString(), goal: 'Bounded working context, not semantic certification', steps: [],
        originalSeqs: args.originalSeqs, generation: args.generation, throughSeq: args.throughSeq, mandatoryIds: summary.mandatoryIds,
        unknownOperations: summary.unknownOperations, structuralValidated: true, semanticVerified: false } }, access);
  }
  validate(id, access, epoch, committed = true, read) {
    if (!read) return this.store._withEvidenceReader(access, reader => this.validate(id, access, epoch, committed, reader));
    const item = read(id);
    if (!item || item.record.metadata?.view !== 'context-block' || item.record.scope.session !== access.session) throw new Error('Block unavailable in this session');
    const { record } = item, meta = record.metadata;
    if (record.status !== 'active' || item.status !== 'verified' || meta.contextEpoch !== epoch || committed && meta.state !== 'committed') throw new Error('Block requires review or belongs to another ownership epoch');
    for (const ref of meta.coverage) {
      const source = read(ref.id);
      if (!source || source.record.version !== ref.version || source.record.hash !== ref.hash || source.status !== ref.status || source.record.status !== 'active') throw new Error('Block source changed or is unavailable');
    }
    return item;
  }
  commit(id, compactionId, access, epoch) {
    const item = this.validate(id, access, epoch, false);
    if (item.record.metadata.state === 'committed') {
      if (item.record.metadata.compactionId !== compactionId) throw new Error('Block transaction identity conflict');
      return item.record;
    }
    return this.store.revise(id, item.record.version, { ...item.record, metadata: { ...item.record.metadata, state: 'committed', compactionId } }, access);
  }
  /** Native commit and plugin persistence are separate; replay only exact prepared payloads. */
  reconcile(session, access, epoch) {
    this.store._assert(access);
    const pending = this.store.db.prepare(`SELECT r.id FROM records r
      WHERE r.status NOT IN ('deleted','revoked') AND r.mode=?
        AND json_extract(r.data,'$.owner')=? AND json_extract(r.data,'$.domain')=?
        AND json_extract(r.data,'$.scope.session')=?
        AND json_extract(r.data,'$.metadata.view')='context-block'
        AND json_extract(r.data,'$.metadata.contextEpoch')=?
        AND (json_extract(r.data,'$.metadata.state')='prepared' OR (
          json_extract(r.data,'$.metadata.provenance')='deterministic-fold-pointer'
          AND json_extract(r.data,'$.metadata.state')='committed'
          AND EXISTS (
            SELECT 1 FROM json_each(r.data,'$.metadata.parentIds') parent
            JOIN records child ON child.id=parent.value
            WHERE child.status='active' AND COALESCE(json_extract(child.data,'$.metadata.retired'),0) != 1
          )
        )) ORDER BY r.rowid DESC LIMIT 1000`).all(access.mode ?? 'real', access.owner, access.domain, access.session, epoch);
    let native;
    const nativeMatch = item => {
      if (!native) {
        native = new Map();
        for (let seq = 0; seq < session.seq; seq++) {
          const event = session.eventAt(seq);
          if (event.type === 'compaction/summary') native.set(event.data.compactionId, event.data);
        }
      }
      return [...native.values()].find(row => row.summary?.some(block => block.type === 'text' && block.text === item.record.body)
        && JSON.stringify(row.shadowedSeqs) === JSON.stringify(item.record.metadata.originalSeqs));
    };
    const recovered = [];
    const folds = [];
    for (const { id } of pending) {
      const item = this.store.read(id, access);
      const meta = item?.record.metadata;
      if (!meta || meta.contextEpoch !== epoch) continue;
      // Fold records are plugin-owned: they never wait for a native compaction summary.
      if (meta.provenance === 'deterministic-fold-pointer') { folds.push(item); continue; }
      if (meta.state !== 'prepared') continue;
      const found = nativeMatch(item);
      if (found) recovered.push(this.commit(item.record.id, found.compactionId, access, epoch).id);
    }
    // Fold is written in three steps (intent record → surface seats → commit). A crash
    // between them must converge to exactly one of two states: the card is committed and
    // every child is retired, or the seats are back and the intent is aborted.
    for (const item of folds) {
      const meta = item.record.metadata;
      if (meta.state === 'committed') { this.retireFoldChildren(meta.parentIds ?? [], item.record.id, access); continue; }
      if (meta.state !== 'prepared') continue;
      if (this.cardOnSurface(session, item.record.id)) {
        try {
          const committed = this.store.revise(item.record.id, item.record.version, { ...item.record, metadata: { ...meta, state: 'committed', checkedAt: new Date().toISOString() } }, access);
          this.retireFoldChildren(committed.metadata.parentIds ?? [], committed.id, access);
          recovered.push(committed.id);
        } catch { /* still prepared: the next turn retries instead of resurfacing children */ }
        continue;
      }
      // No card: this is a pre-surface crash or a surface that was partially rewritten.
      const restored = this.restoreFoldSeats(session, access, item.record.id, meta.parentIds ?? []);
      if (!restored && Date.now() - Date.parse(meta.checkedAt ?? '') < PREPARED_GRACE_MS) continue;
      this.abortFold(item.record, access, 'reconcile: no fold card on the surface');
    }
    return recovered;
  }
  cardOnSurface(session, id) {
    for (const seq of session.surface.nodes) if (blockCardId(session.eventAt(seq)) === id) return true;
    return false;
  }
  /** Put the original child cards back where fold notices were written. */
  restoreFoldSeats(session, access, foldId, parentIds) {
    const pattern = new RegExp(`<origin-stone-fold into="${foldId}" block="([^"]+)"/>`);
    let restored = 0;
    for (const seq of [...session.surface.nodes]) {
      const event = session.eventAt(seq);
      if (event?.type !== 'user/message') continue;
      const text = (event.data.content ?? []).filter(block => block.type === 'text').map(block => block.text).join('\n');
      const childId = text.match(pattern)?.[1];
      if (!childId || !parentIds.includes(childId)) continue;
      const item = this.store.read(childId, access);
      if (!item) continue;
      session.append('user/message', { id: `origin-stone-fold-restore-${randomUUID()}`, role: 'user', content: [{ type: 'text', text: item.record.body }],
        source: { kind: 'dsh-origin-stone', form: 'block', compactionId: item.record.metadata.compactionId } },
        { surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq }, sourceEventSeqs: [seq] });
      restored++;
    }
    return restored;
  }
  /** Idempotent retirement; a failure is retried by the next reconcile pass. */
  retireFoldChildren(parentIds, foldId, access) {
    for (const childId of parentIds) {
      const current = this.store.read(childId, access);
      if (!current || current.record.metadata.retired === true) continue;
      try { this.store.revise(childId, current.record.version, { ...current.record,
        metadata: { ...current.record.metadata, retired: true, foldedInto: foldId, foldedAt: new Date().toISOString() } }, access); }
      catch { /* keep going: one stubborn child must not strand the rest */ }
    }
  }
  abortFold(record, access, reason) {
    try { this.store.revise(record.id, record.version, { ...record,
      metadata: { ...record.metadata, state: 'aborted', retired: true, abortedReason: reason, abortedAt: new Date().toISOString() } }, access); }
    catch { /* the intent record stays prepared and reconcile retries it */ }
  }
  visible(session, access, epoch) {
    const cards = [];
    for (const seq of session.surface.nodes) {
      const event = session.eventAt(seq);
      const id = blockCardId(event);
      if (id) cards.push({ event, id });
    }
    this.retainedInherited = [];
    if (!cards.length) return [];
    const cut = this.inheritedCut(session);
    return this.store._withEvidenceReader(access, read => {
      const items = [];
      for (const { event, id } of cards) {
        try { items.push(this.validateSurfaceCard(event, id, access, epoch, read)); }
        catch (error) {
          // A host fork hands over a card whose derived record this session may not
          // have written yet. Three cases are genuinely different and the vault —
          // not this pass's memory — decides which one it is:
          //
          //   unbound  the checkpoint's originals were never archived here. Keep the
          //            host's card exactly as written and say why it cannot resolve.
          //   pending  a rebuild was attempted in this pass and hit a real limit.
          //            Keep it for the next pass instead of throwing away a summary.
          //   orphaned the originals WERE archived and the binding is gone, so the
          //            card no longer describes anything true. Withdraw it.
          //
          // That last case is the one a fork plus revocation must never get wrong:
          // "not read yet" and "no longer true" cannot share an answer.
          if (this.inheritedCheckpoint(session, event, cut, id)) {
            const binding = this.inheritBinding(session, event, cut, id, access);
            if (binding !== 'orphaned') {
              const pending = this.bindPending?.find(row => row.id === id);
              this.retainedInherited.push({ id, seq: event.seq, binding, reason: pending?.reason ?? error.message });
              continue;
            }
          }
          throw error;
        }
      }
      return items;
    });
  }
  /** Inclusive end of the host-copied prefix of a fork; null for an ordinary session. */
  inheritedCut(session) {
    if (session?.header?.isSeeded !== true) return null;
    let cut = null;
    for (let seq = 0; seq < session.seq; seq++) {
      const event = session.eventAt(seq);
      if (event?.type === 'session/end-seed' && event.data?.inherited === true) cut = seq;
    }
    return cut;
  }
  /** The card and its native compaction summary are both inside the inherited
   * prefix. The host may re-wrap the card in its own checkpoint text, so exact
   * text equality is not available; the trusted match is the compaction identity
   * plus the plugin block id appearing in that same native summary. */
  inheritedCheckpoint(session, event, cut, id) {
    if (cut === null || event.seq > cut || event.type !== 'user/message'
      || event.data.source?.kind !== 'compact-checkpoint') return false;
    const compactionId = event.data.source.compactionId;
    for (let seq = 0; seq <= cut; seq++) {
      const row = session.eventAt(seq);
      if (row?.type !== 'compaction/summary' || row.data.compactionId !== compactionId) continue;
      return (row.data.summary ?? []).some(block => block.type === 'text' && typeof block.text === 'string' && block.text.includes(id));
    }
    return false;
  }
  validateSurfaceCard(event, id, access, epoch, read) {
    const item = this.validate(this.localCardId(id, access, read) ?? id, access, epoch, false, read);
    const meta = item.record.metadata;
    // A fold writes its verified parent card last, after replacing every other
    // seat. Only metadata settlement remains if that last database write fails.
    const recoverable = meta.state === 'prepared' && meta.provenance === 'deterministic-fold-pointer';
    const seat = this.cardSeat(event, id);
    if (!(meta.state === 'committed' || recoverable) || meta.compactionId !== event.data.source.compactionId
      || seat !== item.record.body) {
      throw new Error('Native block was changed by another writer or is not ready');
    }
    return item;
  }
  /** The exact block body a card carries.
   *
   *  A card this plugin wrote holds the body and nothing else. A card the *host*
   *  copied into a fork wraps that same body in its own preamble and trailing
   *  note, so equality on the whole message would reject a checkpoint that is in
   *  fact unchanged. Both cases are decided by one structural parse — exactly one
   *  opening tag for this id, its matching closing tag, and the span between them
   *  compared byte for byte with the stored body — never by substring search. */
  cardSeat(event, id) {
    const text = event?.data?.content?.filter(block => block.type === 'text').map(block => block.text).join('\n');
    if (typeof text !== 'string') return null;
    const open = `<origin-stone-block id="${id}">`;
    const at = text.indexOf(open);
    if (at < 0 || text.indexOf(open, at + open.length) >= 0) return null;
    const close = '</origin-stone-block>';
    const end = text.indexOf(close, at + open.length);
    if (end < 0 || text.indexOf(close, end + close.length) >= 0) return null;
    return text.slice(at, end + close.length);
  }
  /** The compaction summary the host copied with this card, inside the inherited prefix. */
  inheritedSummary(session, event, cut) {
    if (cut === null || event?.seq > cut || event.type !== 'user/message'
      || event.data.source?.kind !== 'compact-checkpoint') return null;
    const compactionId = event.data.source.compactionId;
    for (let seq = 0; seq <= cut; seq++) {
      const row = session.eventAt(seq);
      if (row?.type === 'compaction/summary' && row.data.compactionId === compactionId) return row.data;
    }
    return null;
  }
  /** The exact ordered source identity a checkpoint vouches for.
   *
   *  The host records, per summary, the surface sequence it replaced. That list is
   *  the authority: it is not reconstructed from text and it is not widened to a
   *  range. A nested plugin card inside the list is expanded through its own
   *  summary so the identity always ends at real log events. Anything outside the
   *  inherited boundary, repeated, or unreadable makes the whole list unusable
   *  instead of yielding a partial one that would certify a truncated block. */
  inheritedSources(session, cut, summary) {
    const maxBytes = this.engine.config.archiveMaxBytes ?? this.engine.config.maxEventBytes;
    const rows = [];
    const skipped = { empty: 0, plugin: 0, host: 0 };
    const seen = new Set();
    const nested = compactionId => {
      for (let seq = 0; seq <= cut; seq++) {
        const row = session.eventAt(seq);
        if (row?.type === 'compaction/summary' && row.data.compactionId === compactionId) return row.data;
      }
      return null;
    };
    const walk = data => {
      for (const seq of data?.shadowedSeqs ?? []) {
        if (!Number.isSafeInteger(seq) || seq < 0 || seq > cut) return null;
        if (seen.has(seq)) continue;
        seen.add(seq);
        const event = session.eventAt(seq);
        if (!event) return null;
        const id = blockCardId(event);
        const inner = id && event.data?.source?.kind === 'compact-checkpoint' ? nested(event.data.source.compactionId) : null;
        if (inner) { if (!walk(inner)) return null; continue; }
        // Host bookkeeping that this plugin never reproduces as an original.
        if (!VISIBLE_EVENT_TYPES.has(event.type)) { skipped.host++; continue; }
        const message = event.type === 'user/message' ? event.data : event.data?.message;
        const source = message?.source;
        if (source?.plugin === CONTEXT_PACKAGE || source?.kind === CONTEXT_PACKAGE || source?.kind === CONTEXT_PLUGIN) {
          skipped.plugin++; continue;
        }
        // An event with no model-visible text has nothing to reproduce. That is not
        // the same as an event whose text this plugin refuses to store: the first
        // is absent, the second would make the block uncertifiable.
        const hasText = event.type === 'tool/call' ? true : Boolean(visibleText(message?.content)?.trim());
        if (!hasText) { skipped.empty++; continue; }
        const row = normalizeEvent(session, event, maxBytes);
        if (!row) return null;
        if (row.omitted) return null;
        rows.push(row);
      }
      return rows;
    };
    const out = walk(summary);
    return out ? { rows: out, skipped } : null;
  }
  /** Exact ordered log sequences a checkpoint vouches for, with nested cards expanded.
   *  Structural only: no text is normalized, so this is also usable to tell "nothing
   *  archived yet" from "archived once and no longer valid". */
  inheritedEventSeqs(session, cut, summary) {
    const out = [];
    const seen = new Set();
    const nested = compactionId => {
      for (let seq = 0; seq <= cut; seq++) {
        const row = session.eventAt(seq);
        if (row?.type === 'compaction/summary' && row.data.compactionId === compactionId) return row.data;
      }
      return null;
    };
    const walk = data => {
      for (const seq of data?.shadowedSeqs ?? []) {
        if (!Number.isSafeInteger(seq) || seq < 0 || seq > cut) return null;
        if (seen.has(seq)) continue;
        seen.add(seq);
        const event = session.eventAt(seq);
        if (!event) return null;
        const id = blockCardId(event);
        const inner = id && event.data?.source?.kind === 'compact-checkpoint' ? nested(event.data.source.compactionId) : null;
        if (inner) { if (!walk(inner)) return null; continue; }
        if (VISIBLE_EVENT_TYPES.has(event.type)) out.push(seq);
      }
      return out;
    };
    return walk(summary);
  }
  /** What this session's own vault says about a card, decided only from durable
   *  evidence — never from a cache of what the last pass happened to do.
   *
   *  `bound`    — the session owns a record for it and it satisfies the checkpoint.
   *  `pending`  — a rebuild was attempted in this pass and could not finish.
   *  `orphaned` — this session archived the checkpoint's originals before, so a
   *               binding did exist; its absence now means the record was erased or
   *               invalidated. The host's card must not keep pretending to be true.
   *  `unbound`  — nothing of this checkpoint has ever been archived here.
   */
  inheritBinding(session, event, cut, id, access) {
    if (this.localCardId(id, access)) return 'bound';
    // Durable evidence first. If this session has archived any original the
    // checkpoint vouches for, a binding *did* exist here, whatever a retry in this
    // pass then ran into. That ordering is what keeps a revoked source from being
    // downgraded to "not read yet" merely because the rebuild also failed.
    const summary = this.inheritedSummary(session, event, cut);
    const seqs = summary ? this.inheritedEventSeqs(session, cut, summary) : null;
    if (seqs && seqs.length) {
      const archived = seqs.some(seq => this.store._raw(this.engine.captureId({ id: `${session.id}:${seq}` }, access)));
      if (archived) return 'orphaned';
    }
    if (this.bindPending?.some(row => row.id === id)) return 'pending';
    return 'unbound';
  }
  /** The record this session owns for a card.
   *
   *  Normally that is the card's own id. A fork can hand this session a card whose
   *  id is already taken by the parent's record in the same library — the parent is
   *  frequently the same profile, hence the same vault. The child then writes its
   *  own binding under an id derived from (this session, card), so it neither reads
   *  nor overwrites the parent's row: no parent scope is opened and no parent
   *  revision is borrowed. */
  localCardId(cardId, access, read = id => this.store.read(id, access)) {
    if (typeof cardId !== 'string' || !cardId) return null;
    if (read(cardId)) return cardId;
    const derived = this.derivedCardId(cardId, access);
    return read(derived) ? derived : null;
  }
  derivedCardId(cardId, access) {
    const hex = createHash('sha256').update(`${access.session}\u0000${cardId}`, 'utf8').digest('hex');
    return `context-block-${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  }
  /** Rebuild the missing local binding for every inherited checkpoint card.
   *
   *  The binding is a prepared block record that is committed in the same pass and
   *  is also recoverable by `reconcile` from the host's own summary, so a restart
   *  re-derives the same identity instead of trusting an in-memory cache. The
   *  parent library is never opened and the parent scope is never guessed: every
   *  input comes from the child's own log and every record lands in the child's
   *  own scope, marked with the checkpoint that vouches for it. */
  bindInheritedCards(session, access, epoch) {
    this.bindPending = [];
    this.boundInherited = [];
    const cut = this.inheritedCut(session);
    if (cut === null) return { bound: [], pending: [] };
    const cards = [];
    for (const seq of session.surface.nodes) {
      const event = session.eventAt(seq);
      const id = blockCardId(event);
      if (id && event.seq <= cut) cards.push({ event, id });
    }
    for (const { event, id } of cards) {
      if (this.localCardId(id, access)) continue;
      let outcome;
      try { outcome = this.bindInheritedCard(session, event, cut, id, access, epoch); }
      catch (error) { outcome = { state: 'pending', reason: `绑定失败：${error.stack ?? error.message}` }; }
      if (outcome.state === 'bound') this.boundInherited.push({ id, seq: event.seq });
      else this.bindPending.push({ id, seq: event.seq, reason: outcome.reason });
    }
    return { bound: this.boundInherited, pending: this.bindPending };
  }
  bindInheritedCard(session, event, cut, id, access, epoch) {
    const summary = this.inheritedSummary(session, event, cut);
    if (!summary) return { state: 'pending', reason: '继承边界内找不到对应的压缩摘要' };
    const seat = this.cardSeat(event, id);
    if (!seat) return { state: 'pending', reason: '卡片不包含可解析的块正文' };
    const text = (summary.summary ?? []).filter(block => block.type === 'text').map(block => block.text).find(body => body === seat);
    if (!text) return { state: 'pending', reason: '卡片正文与该压缩摘要不一致' };
    const sources = this.inheritedSources(session, cut, summary);
    if (!sources) return { state: 'pending', reason: '压缩摘要遮蔽的事件不完整或超出继承边界' };
    const { rows, skipped } = sources;
    if (rows.length > INHERIT_MAX_EVENTS) return { state: 'pending', reason: `遮蔽事件 ${rows.length} 条，超过前台归档上限 ${INHERIT_MAX_EVENTS}` };
    const bytes = rows.reduce((total, row) => total + row.text.length, 0);
    if (bytes > INHERIT_MAX_BYTES) return { state: 'pending', reason: `遮蔽原文 ${bytes} 字，超过前台归档上限 ${INHERIT_MAX_BYTES}` };
    // Archive in bounded pages that survive a restart, not one unbounded
    // foreground transaction. Progress is read back from the vault itself
    // (`captureId` is deterministic), so nothing here needs an in-memory cursor:
    // each pass continues exactly where the durable records stop, and the block is
    // written only once every original it certifies is present and verified.
    const missing = [];
    const refs = [];
    for (const row of rows) {
      const recordId = this.engine.captureId(row, access);
      const item = this.store.read(recordId, access);
      if (item) { refs.push({ id: recordId, version: item.record.version, hash: item.record.hash, status: item.status }); continue; }
      if (this.store._raw(recordId)) return { state: 'pending', reason: `第 ${row.seq} 条原文已撤回或擦除，继承块不再成立` };
      missing.push(row);
    }
    if (missing.length) {
      const page = [];
      let bytes = 0;
      for (const row of missing) {
        if (page.length >= INHERIT_PAGE_EVENTS || bytes + row.text.length > INHERIT_PAGE_BYTES) break;
        page.push(row); bytes += row.text.length;
      }
      this.store._transaction(() => {
        for (const row of page) {
          const saved = this.engine.archiveInheritedEvent(row, access, id);
          if (saved?.captured || saved?.reason === 'already-recorded') continue;
          throw new Error(`第 ${row.seq} 条原文未能完整归档（${saved?.reason ?? 'unknown'}）`);
        }
      });
      if (missing.length > page.length) {
        return { state: 'pending',
          reason: `分页归档中：本轮 ${page.length} 条，已完成 ${rows.length - missing.length + page.length}/${rows.length}`,
          progress: { total: rows.length, archived: rows.length - missing.length + page.length, page: page.length } };
      }
      // The page completed the set; read the settled identities straight back.
      for (const row of page) {
        const recordId = this.engine.captureId(row, access);
        const item = this.store.read(recordId, access);
        if (!item) return { state: 'pending', reason: `第 ${row.seq} 条归档后不可读` };
        refs.push({ id: recordId, version: item.record.version, hash: item.record.hash, status: item.status });
      }
    }
    const ordered = rows.map(row => refs.find(ref => ref.id === this.engine.captureId(row, access)));
    if (ordered.some(ref => !ref)) return { state: 'pending', reason: '覆盖身份与日志顺序不一致' };
    refs.length = 0;
    refs.push(...ordered);
    const throughSeq = Math.max(...rows.map(row => row.seq));
    const recordId = this.derivedCardId(id, access);
    // One atomic write, already settled: the checkpoint this record describes is
    // the host's own and is on the surface now, so there is no separate native
    // commit to wait for. A crash either keeps the whole binding or none of it.
    this.store.put({ id: recordId, kind: 'STATE', status: 'active', title: 'Context working block', body: text,
      scope: { level: 'session', session: access.session, ...(access.project ? { project: access.project } : {}), ...(access.workspace ? { workspace: access.workspace } : {}) },
      // The same evidence links a locally staged block carries: the block is not
      // "verified" on its own words, it is verified *against* these sources.
      sources: refs.map(({ id: sourceId, version }) => ({ id: sourceId, version })),
      dependencies: refs.map(({ id: sourceId, version }) => ({ id: sourceId, version })),
      metadata: { view: 'context-block', excludedFromIndependentSupport: true, provenance: 'host-fork-inherited-checkpoint',
        state: 'committed', compactionId: summary.compactionId, contextEpoch: epoch, tier: 1, parentIds: [], retired: false, coverage: refs,
        inheritedFrom: { compactionId: summary.compactionId, cardSeq: event.seq, inheritedCut: cut },
        inheritedSkipped: skipped,
        checkedBy: 'context-inherited-checkpoint-v1', checkedAt: new Date().toISOString(),
        goal: 'Bounded working context, not semantic certification', steps: [],
        originalSeqs: summary.shadowedSeqs, generation: 0, throughSeq, structuralValidated: true, semanticVerified: false } }, access);
    return { state: 'bound' };
  }
  /** Withdraw checkpoint summaries whose block no longer validates.
   *  A source change must stop the stale summary from being sent, but it must not
   *  become a permanent request failure: replacing the single checkpoint node with an
   *  explicit withdrawal notice removes the old text without reusing changed sources. */
  withdraw(session, access, epoch) {
    const withdrawn = [];
    const cut = this.inheritedCut(session);
    for (const seq of [...session.surface.nodes]) {
      const event = session.eventAt(seq);
      const id = blockCardId(event);
      if (!id) continue;
      let reason;
      try { this.validateSurfaceCard(event, id, access, epoch); continue; }
      catch (error) { reason = error.message; }
      // Keep a host checkpoint only while this session has nothing of it to be
      // stale: never archived, or a rebuild that failed for a stated reason in
      // this same pass. Once the vault shows it archived those originals, the card
      // is withdrawn — sending it would present facts this session can no longer
      // substantiate.
      if (this.inheritedCheckpoint(session, event, cut, id)
        && this.inheritBinding(session, event, cut, id, access) !== 'orphaned') continue;
      // A prepared block may still be committed by reconcile after a native switch or restart.
      // Only a prepared block that outlived its recovery grace is treated as unrecoverable.
      const item = this.store.read(this.localCardId(id, access) ?? id, access);
      if (item?.record?.metadata?.state === 'prepared' && Date.now() - Date.parse(item.record.metadata.checkedAt ?? '') < PREPARED_GRACE_MS) continue;
      const notice = `<origin-stone-recovery block="${id}">先前压缩生成的上下文块已撤回：其来源记录在压缩后被修改、撤回或删除，当前摘要不再可信。为避免继续把已变更或已删除的内容当作上下文，该摘要不再发送。更早的原文仍保存在会话日志中，但当前视图不再展开；需要时请重新整理上下文，或从任务与记忆记录重新获取。技术原因：${reason}</origin-stone-recovery>`;
      try {
        session.append('user/message', { id: `origin-stone-withdrawn-${randomUUID()}`, role: 'user',
          content: [{ type: 'text', text: notice }],
          source: { kind: 'dsh-origin-stone', form: 'notice', summary: '源石 上下文块撤回' } },
          { surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq }, sourceEventSeqs: [seq] });
      } catch { continue; }
      withdrawn.push({ id, seq, reason });
    }
    return withdrawn;
  }
  /** Resident blocks in fold order, as the policy layer expects them. */
  residency(access, config = {}, session) {
    const visible = session ? new Set(session.surface.nodes.map(seq => blockCardId(session.eventAt(seq)))
      .filter(Boolean).flatMap(id => [id, this.derivedCardId(id, access)])) : null;
    const rows = this.list(access, 1000).filter(item => item.record.metadata.state === 'committed' && item.record.metadata.retired !== true)
      .filter(item => !visible || visible.has(item.record.id))
      .map(item => ({ id: item.record.id, tier: item.record.metadata.tier ?? 1, tokens: estimateTokens(item.record.body),
        throughSeq: item.record.metadata.throughSeq ?? item.record.metadata.originalSeqs?.at(-1) ?? 0,
        title: item.record.title, coverageCount: item.record.metadata.coverage?.length ?? 0 }));
    return { rows, residency: residencyOf(rows, config) };
  }
  /**
   * Card-on-card folds. A folded card is itself a foldable block; the cost that
   * accumulates is the *number* of cards, not the size of any one card, so this
   * channel deliberately does not ask the residency budget first (that is exactly
   * why `foldPlan` never fired: residency stayed below `residentTokens` while the
   * cards became the largest resident cost).
   *
   * Children are real block IDs, so `context_read({ blockId })` still resolves
   * every source after the fold; adjacency comes from the surface order with
   * user/assistant turns as boundaries, never from a text heuristic.
   */
  cardFoldPlans(access, config = {}, state = {}, session) {
    const c = resolveV2(config);
    if (c.foldAdjacentCards === false) return [];
    const { rows, residency } = this.residency(access, config, session);
    if (!rows.length) return [];
    const nodes = session ? session.surface.nodes : [];
    const position = new Map();
    const boundaries = [];
    nodes.forEach((seq, index) => {
      const event = session.eventAt(seq);
      const id = blockCardId(event);
      if (id) { if (!position.has(id)) position.set(id, index); return; }
      // Plugin-owned notices are bookkeeping, not the user narrowing the task.
      if (['dsh-origin-stone', 'dsh-origin-stone-guidance', 'compact-checkpoint'].includes(event?.data?.source?.kind)) return;
      if (event?.type === 'user/message' || event?.type === 'assistant/message') boundaries.push(index);
    });
    const at = id => (position.has(id) ? position.get(id) : -1);
    const crossesBoundary = (from, to) => from >= 0 && to >= 0 && boundaries.some(index => index > from && index < to);
    const cards = rows.map((row, index) => {
      const previous = rows[index - 1];
      return { id: row.id, tokens: row.tokens, throughSeq: row.throughSeq,
        firstSeq: row.throughSeq, title: row.title, coverageCount: row.coverageCount,
        adjacentStart: index > 0 && !crossesBoundary(at(previous.id), at(row.id)) };
    });
    const planned = planCardFolds(cards, config, { ...state, residency });
    return planned.filter(fold => !state.skipped?.has(JSON.stringify(fold.blockIds))
      && !fold.blockIds.some(id => state.preservedBlockIds?.has(id)))
      .map(fold => ({ fold: { blockIds: fold.blockIds, fromTier: fold.fromTier, tier: fold.tier,
        single: fold.single, pointerBudget: fold.pointerBudget, gain: fold.gain, removed: fold.removed,
        reason: fold.reason, cardChannel: true }, residency, cardFold: fold }));
  }
  /** Deterministic fold decision; the host decides when to execute it. */
  foldPlan(access, config = {}, state = {}, session) {
    const { rows, residency } = this.residency(access, config, session);
    const { lastFoldResidentTokens, ...policy } = state;
    if (lastFoldResidentTokens !== undefined) {
      policy.sinceFoldTokens = Math.max(0, residency.residentTokens - lastFoldResidentTokens);
    }
    const decision = { ...planFoldPolicy(rows, config, policy), rows, residency };
    // The budget-gated path wins when it fires. The card channel is the independent
    // trigger for the case it cannot see: a resident window inside budget that is
    // nevertheless mostly made of cards.
    if (decision.fold) return decision;
    const cardFolds = this.cardFoldPlans(access, config, policy, session);
    return cardFolds.length ? { ...decision, cardFolds } : decision;
  }
  /**
   * Bound the rendered **body** of resident tool outputs, in place.
   *
   * Unlike `applyFold`, this is not a residency decision: the seat is kept, the
   * node count is kept, the neighbouring seats are kept and the tool-call
   * pairing is kept (the replacement event is still a `tool/result` with the
   * same `toolCallId`/`isError`). Only the text the model sees is bounded, and
   * only past `contextMaxResidentToolTokens`. The full original goes into the
   * store as a block, byte for byte, so `context_read({ blockId })` still
   * returns the untouched output (evidence requirement: bounded ≠ lost).
   *
   * Best effort by construction: any store/surface failure leaves the seat
   * exactly as it was and is reported in `skipped`, never thrown — a bound that
   * cannot be written must not break a turn.
   */
  boundResidentTools(session, access, epoch, options = {}) {
    const maxTokens = Number(options.maxTokens ?? 0);
    const report = { bounded: [], skipped: [], freedTokens: 0 };
    if (!(maxTokens > 0) || !session || !Array.isArray(session.surface?.nodes)) return report;
    const retain = Math.max(0, Number(options.retainNodes ?? 0));
    if (retain === 0) return report;
    const nodes = session.surface.nodes;
    const from = Math.max(0, nodes.length - retain);
    const pending = [];
    for (let index = from; index < nodes.length; index += 1) {
      const seq = nodes[index];
      const event = session.eventAt?.(seq);
      if (event?.type !== 'tool/result') continue;
      const message = event.data?.message;
      const content = message?.content;
      if (message?.isError !== false || !message.toolCallId || !Array.isArray(content)
        || content.length !== 1 || content[0]?.type !== 'text' || typeof content[0].text !== 'string') continue;
      const body = content[0].text;
      if (!body) continue;
      // Idempotence: never bound the same seat twice (a second bound would be a
      // no-op in size but a fresh prefix rewrite every turn, and a new block per
      // turn). The marker survives even if the host drops `source`.
      if (event?.data?.source?.form === 'bounded-tool' || body.includes(BOUNDED_CARD_MARKER)) continue;
      const callId = message.toolCallId;
      const blockId = `origin-stone-bounded-${randomUUID()}`;
      const card = boundedToolCard(body, {
        maxTokens,
        locator: `${blockId} range=${seq}:${seq}`,
        label: `工具输出${callId ? ` ${callId}` : ''} @ seat ${seq}（原地收窄，位置与配对不变）`,
      });
      if (!card.bounded) continue;
      pending.push({ seq, event, body, callId, blockId, card });
    }
    if (!pending.length) return report;
    const scope = { level: 'session', session: access.session, ...(access.project ? { project: access.project } : {}), ...(access.workspace ? { workspace: access.workspace } : {}) };
    for (const item of pending) {
      let archived;
      try {
        archived = this.store.put({ id: item.blockId, kind: 'STATE', status: 'active', title: `Resident tool output (bounded, seat ${item.seq})`, body: item.body, scope,
          sources: [], dependencies: [],
          metadata: { view: 'context-block', excludedFromIndependentSupport: true, provenance: 'deterministic-bounded-tool', state: 'committed',
            contextEpoch: epoch, boundedSeq: item.seq, boundedCallId: item.callId, boundedOriginalTokens: item.card.originalTokens, boundedCardTokens: item.card.cardTokens,
            coverage: [], visibleThrough: 'pointer-only', checkedBy: 'bounded-tools-v1', checkedAt: new Date().toISOString(),
            goal: 'Bounded resident tool output; the untouched original stays readable by this block id',
            steps: [], originalSeqs: [item.seq], mandatoryIds: [], generation: 1, structuralValidated: true, semanticVerified: false } }, access);
      } catch (error) {
        report.skipped.push({ seq: item.seq, reason: `store: ${String(error?.message ?? error).slice(0, 160)}` });
        continue;
      }
      const surfaceOp = { op: 'replace', startSeq: item.seq, endSeq: item.seq };
      try {
        // Keep it a tool result: the native summary must still see a tool/result
        // at this seat, and the call/result pairing must stay intact. All other
        // fields are carried over untouched as required by DSH. The card
        // marker in content provides idempotence without changing source.
        session.append('tool/result', { ...(item.event.data ?? {}),
          message: { ...item.event.data.message, content: [{ type: 'text', text: item.card.text }] } },
          { surfaceOp, sourceEventSeqs: [item.seq] });
      } catch (error) {
        const reason = `surface: ${String(error?.message ?? error).slice(0, 160)}`;
        if (archived) this.abortFold(archived, access, reason);
        report.skipped.push({ seq: item.seq, reason });
        continue;
      }
      report.bounded.push({ seq: item.seq, blockId: item.blockId, originalTokens: item.card.originalTokens, cardTokens: item.card.cardTokens,
        gainTokens: item.card.originalTokens - item.card.cardTokens, salientCount: item.card.salientCount, as: 'tool/result' });
      report.freedTokens += item.card.originalTokens - item.card.cardTokens;
    }
    return report;
  }

  /** Fold several committed blocks into one pointer block and shrink their surface nodes. */
  applyFold(session, access, epoch, plan, config = {}) {
    const target = plan?.fold;
    if (!target) return null;
    const children = target.blockIds.map(id => this.validate(id, access, epoch));
    for (const child of children) if (child.record.metadata.retired === true) throw new Error('Block is already folded');
    const seats = new Map();
    for (const seq of session.surface.nodes) {
      const event = session.eventAt(seq);
      const id = blockCardId(event);
      if (id) seats.set(id, { seq, event });
    }
    const usable = children.filter(child => seats.has(child.record.id));
    // A single card may be folded alone when it is itself over its residency budget:
    // it is a pointer, so re-rendering it smaller loses no evidence (the child keeps
    // its own ID and the new block inherits its coverage).
    if (usable.length < (target.single ? 1 : 2) || usable.length !== children.length) return null;
    const id = `context-block-${randomUUID()}`;
    const pointerBudget = Number.isSafeInteger(target.pointerBudget) && target.pointerBudget > 0
      ? target.pointerBudget : resolveV2(config).maxCardTokens;
    const pointer = renderFoldCard(usable.map(child => ({ id: child.record.id, tokens: estimateTokens(child.record.body),
      firstSeq: Math.min(...child.record.metadata.originalSeqs ?? [0]), throughSeq: child.record.metadata.throughSeq ?? 0,
      coverageCount: child.record.metadata.coverage?.length ?? 0, title: child.record.title })), { ...config, maxCardTokens: pointerBudget });
    const merged = new Map();
    for (const child of usable) for (const ref of child.record.metadata.coverage) merged.set(ref.id, ref);
    const constraints = new Map();
    for (const child of usable) for (const ref of child.record.metadata.envelope?.exactConstraints ?? []) {
      const pin = merged.get(ref.id), source = pin && this.store.read(ref.id, access)?.record;
      if (!source || source.version !== ref.version || source.metadata.actor !== 'user'
        || !Number.isSafeInteger(ref.start) || !Number.isSafeInteger(ref.end) || ref.start < 0 || ref.end <= ref.start
        || source.body.slice(ref.start, ref.end) !== ref.quote) throw new Error('Fold exact constraint lost its original source span');
      // Repeated identical wording is navigation duplication. Keep the latest
      // literal occurrence; never decide semantic equivalence or supersession.
      const prior = constraints.get(ref.quote);
      if (!prior || source.metadata.sequence >= prior.sequence) constraints.set(ref.quote,
        { id: ref.id, version: ref.version, start: ref.start, end: ref.end, quote: ref.quote, sequence: source.metadata.sequence });
    }
    const exactConstraints = [...constraints.values()].sort((a, b) => a.sequence - b.sequence);
    const actions = new Map();
    for (const child of usable) for (const action of child.record.metadata.envelope?.exactActions ?? []) {
      const call = merged.has(action.call?.id) && this.store.read(action.call.id, access)?.record;
      const result = merged.has(action.result?.id) && this.store.read(action.result.id, access)?.record;
      const preview = action.result?.preview;
      const toolError = typeof result?.metadata.isError === 'boolean' ? result.metadata.isError : null;
      const exitCode = result ? commandExit(result.body) : null;
      const state = toolError === true || exitCode !== null && exitCode !== 0 ? 'returned-error'
        : toolError === null ? 'returned-unknown' : 'returned-outcome-unverified';
      const validExcerpt = part => part && Number.isSafeInteger(part.start) && Number.isSafeInteger(part.end)
        && part.start >= 0 && part.end >= part.start && part.end <= result.body.length
        && result.body.slice(part.start, part.end) === part.text;
      if (!call || !result || call.version !== action.call.version || result.version !== action.result.version
        || call.body !== action.call.body || call.metadata.toolCallId !== action.callId || result.metadata.toolCallId !== action.callId
        || action.result.toolError !== toolError || action.state !== state
        || action.result.exitCode !== undefined && action.result.exitCode !== exitCode
        || !validExcerpt(preview) || action.result.errorTail && !validExcerpt(action.result.errorTail)) throw new Error('Fold exact action lost its original source');
      const previous = actions.get(action.callId);
      if (previous && JSON.stringify(previous.action) !== JSON.stringify(action)) throw new Error('Fold exact action identity conflict');
      actions.set(action.callId,{ action, sequence: call.metadata.sequence ?? 0 });
    }
    const exactActions = [...actions.values()].sort((a,b) => a.sequence-b.sequence).map(row => row.action);
    // The complete call/result pair is a cold ledger. Keeping it in the
    // parent card duplicates large arguments and can make a valid fold fail
    // its own card budget. The card carries stable IDs and bounded previews,
    // while context_read can retrieve the exact source records on demand.
    const maxCardTokens = Math.max(resolveV2(config).maxCardTokens,
      Number.isSafeInteger(target.pointerBudget) && target.pointerBudget > 0 ? target.pointerBudget : 0);
    const constraintText = exactConstraints.length ? '\n逐字用户约束（按原文顺序保留，更正以用户的明确适用范围为准；有疑义先回读原文）：\n' + JSON.stringify({ exactConstraints }) : '';
    const outcomes = new Map();
    for (const ref of merged.values()) {
      const source = this.store.read(ref.id, access)?.record;
      if (!source || source.version !== ref.version || source.hash !== ref.hash) throw new Error('Fold operation coverage changed');
      const { eventType, toolCallId, isError } = source.metadata;
      if (!toolCallId) continue;
      if (eventType === 'tool/call' && !outcomes.has(toolCallId)) outcomes.set(toolCallId, 'unknown');
      if (eventType === 'tool/result') {
        const exit = commandExit(source.body);
        outcomes.set(toolCallId, isError === true || exit !== null && exit !== 0 ? 'returned-error'
          : isError === false ? 'returned-outcome-unverified' : 'returned-unknown');
      }
    }
    for (const action of exactActions) outcomes.set(action.callId, action.state);
    const errors = [...outcomes.values()].filter(state => state === 'returned-error').length;
    const unknown = [...outcomes.values()].filter(state => state === 'unknown' || state === 'returned-unknown').length;
    const actionVerb = [...outcomes.values()].includes('unknown') ? '收录' : '已返回';
    const actionText = outcomes.size ? `\n${actionVerb} ${outcomes.size} 条工具动作，其中失败 ${errors} 条、结果未知 ${unknown} 条。工具返回不代表任务成功。找本会话最早的工具结果时，用 context_read 只传原文字面片段 query。本块仅覆盖部分历史，按块 ID 只查块内来源。按记录 ID 和版本可回读原文。禁止为找回输出而重复执行。` : '';
    let cardText = pointer.text + constraintText + actionText;
    if (estimateTokens(contextBlockBody(cardText, id)) > maxCardTokens) {
      cardText = '已折叠的较早上下文。按本块 ID 用 context_read 回读原文。' + constraintText + actionText;
    }
    if (estimateTokens(contextBlockBody(cardText, id)) > maxCardTokens) {
      throw Object.assign(new Error('Fold exact constraints or required navigation exceed card budget; original blocks retained'), { code: 'CONTEXT_FOLD_REQUIRED_BUDGET' });
    }
    // Spend the remaining space on failures/unknowns first, then newer actions.
    const previews = [...exactActions].reverse().sort((a, b) =>
      Number(a.state === 'returned-outcome-unverified') - Number(b.state === 'returned-outcome-unverified'));
    for (const action of previews) {
      const entry = { callId: action.callId, state: action.state, tool: JSON.parse(action.call.body).name,
        call: { id: action.call.id, version: action.call.version },
        result: { id: action.result.id, version: action.result.version, preview: action.result.preview.text } };
      const line = '\n' + JSON.stringify(entry);
      if (estimateTokens(contextBlockBody(cardText + line, id)) > maxCardTokens) continue;
      cardText += line;
    }
    const card = { text: cardText, tokens: estimateTokens(cardText) };
    const text = `<origin-stone-block id="${id}">\n${card.text}\n</origin-stone-block>`;
    const firstSeq = Math.min(...usable.map(child => Math.min(...child.record.metadata.originalSeqs ?? [0])));
    const throughSeq = Math.max(...usable.map(child => child.record.metadata.throughSeq ?? 0));
    const [head, ...rest] = [...usable].reverse();
    const notice = child => `<origin-stone-fold into="${id}" block="${child.record.id}"/>该较早上下文块已并入 ${id}，原文可按块ID回读。`;
    const beforeBytes = usable.reduce((n,child) => n + estimateTokens(child.record.body),0);
    const afterBytes = estimateTokens(text) + rest.reduce((n,child) => n + estimateTokens(notice(child)),0);
    // Net-gain gate. The budget-gated path keeps the historical `minShrinkTokens`
    // floor (tightened, never loosened, by the gain-floor key); the card channel uses
    // the gain floor itself, because a card-on-card fold is priced against the card
    // budget, not against a tier-1 residency shrink.
    const c = resolveV2(config);
    const gainFloor = target.cardChannel
      ? (c.foldGainFloorTokens > 0 ? c.foldGainFloorTokens : c.minShrinkTokens)
      : Math.max(c.minShrinkTokens, c.foldGainFloorTokens);
    if (beforeBytes - afterBytes < gainFloor) {
      throw Object.assign(new Error('Fold card and notices do not reduce resident material enough; original blocks retained'),{code:'CONTEXT_FOLD_NO_NET_SHRINK'});
    }
    const scope = { level: 'session', session: access.session, ...(access.project ? { project: access.project } : {}), ...(access.workspace ? { workspace: access.workspace } : {}) };
    const metadata = { view: 'context-block', excludedFromIndependentSupport: true, provenance: 'deterministic-fold-pointer', state: 'prepared',
      contextEpoch: epoch, compactionId: id, tier: target.tier, parentIds: usable.map(child => child.record.id), retired: false,
      coverage: [...merged.values()], visibleThrough: 'pointer-only', checkedBy: 'context-fold-v2', checkedAt: new Date().toISOString(),
      goal: 'Bounded working context; folded children stay readable', steps: [], originalSeqs: usable.flatMap(child => child.record.metadata.originalSeqs ?? []),
      generation: Math.max(...usable.map(child => child.record.metadata.generation ?? 0)), throughSeq,
      mandatoryIds: [...new Set(usable.flatMap(child => child.record.metadata.mandatoryIds ?? []))], envelope: { exactConstraints,
        ...(exactActions.length ? { exactActions } : {}), operations: [...outcomes].map(([id, outcome]) => ({ id, outcome })) },
      unknownOperations: [...new Set(usable.flatMap(child => child.record.metadata.unknownOperations ?? []))], structuralValidated: true, semanticVerified: false };
    // Phase 1: register the intent before touching the surface. A store failure here
    // leaves the conversation byte-for-byte unchanged, which is the only safe failure.
    const record = this.store.put({ id, kind: 'STATE', status: 'active', title: `Context fold (tier ${target.tier})`, body: text, scope,
      sources: [...merged.values()].map(({ id: sourceId, version }) => ({ id: sourceId, version })),
      dependencies: [...merged.values()].map(({ id: sourceId, version }) => ({ id: sourceId, version })), metadata }, access);
    // Phase 2: replace every child node in place; the newest seat carries the fold card.
    try {
      for (const child of rest) {
        const seat = seats.get(child.record.id);
        session.append('user/message', { id: `origin-stone-fold-${randomUUID()}`, role: 'user', content: [{ type: 'text', text: notice(child) }],
          source: { kind: 'dsh-origin-stone', form: 'notice', summary: '源石 上下文折叠' } }, { surfaceOp: { op: 'replace', startSeq: seat.seq, endSeq: seat.seq }, sourceEventSeqs: [seat.seq] });
      }
      const seat = seats.get(head.record.id);
      session.append('user/message', { id: `origin-stone-fold-${randomUUID()}`, role: 'user', content: [{ type: 'text', text }],
        source: { kind: 'dsh-origin-stone', form: 'block', compactionId: id } }, { surfaceOp: { op: 'replace', startSeq: seat.seq, endSeq: seat.seq }, sourceEventSeqs: [seat.seq] });
    } catch (error) {
      // Roll back seats already replaced, then retire the intent. If even the rollback
      // fails, reconcile restores the notices on the next turn from the same intent.
      try {
        this.restoreFoldSeats(session, access, id, usable.map(child => child.record.id));
        this.abortFold(record, access, `surface: ${String(error.message ?? error).slice(0, 160)}`);
      } catch { /* preserve the prepared intent so reconcile can still restore the seats */ }
      throw new Error(`Fold surface replacement failed: ${error.message}`);
    }
    // Phase 3: commit. If this fails the card is already on the surface with a prepared
    // record; reconcile finishes the commit instead of resurrecting the children.
    try {
      const committed = this.store.revise(id, record.version, { ...record, metadata: { ...record.metadata, state: 'committed' } }, access);
      this.retireFoldChildren(usable.map(child => child.record.id), committed.id, access);
      return { blockId: committed.id, tier: target.tier, parents: usable.map(child => child.record.id), tokens: card.tokens, residency: this.residency(access, config, session).residency };
    } catch (error) {
      throw new Error(`Fold commit deferred to reconcile: ${error.message}`);
    }
  }
  read(args, access, epoch, allowance, session) {
    const direct = args.recordId !== undefined;
    const block = args.blockId !== undefined;
    const userMessage = args.sourceType === 'user-message';
    const assistantMessage = args.sourceType === 'assistant-message';
    if (args.sourceType !== undefined && !userMessage && !assistantMessage) throw new TypeError('Unknown context source type');
    if (assistantMessage && !direct) throw new TypeError('An assistant original requires its exact record ID and version');
    if (userMessage && allowance < 512) return { status: 'budget-refused', availableTokens: Math.max(0, allowance) };
    if ((direct && block) || (!direct && args.version !== undefined)
      || (!direct && !block && args.query === undefined)) throw new TypeError('Choose blockId, recordId+version, or a current-session literal query');
    if (args.query !== undefined && (typeof args.query !== 'string' || !args.query.trim() || args.query.length > 200 || args.cursor)) {
      throw new TypeError('Use a literal query of 1..200 characters or a cursor');
    }
    if (!direct && !block) return userMessage ? this.findUserOriginal(args, access, allowance) : this.findToolOriginal(args, access, allowance);
    if (direct) {
      const item = this.store.read(args.recordId, access);
      const source = item?.record;
      if (!Number.isSafeInteger(args.version) || item?.status !== 'verified' || source?.status !== 'active'
        || source.version !== args.version || source.kind !== 'E' || !readableKind(source.metadata)
        || !(userMessage ? this.isSessionUserOriginal(item, access) : assistantMessage
          ? source.metadata.eventType === 'assistant/message' && source.metadata.actor === 'assistant' && source.metadata.session === access.session
          : source.metadata.eventType === 'tool/result'))
        throw new Error('Archived source unavailable at requested version');
      const coverage = [{ id: source.id, version: source.version, hash: source.hash }];
      if (args.query !== undefined) {
        const match = source.body.indexOf(args.query);
        if (match < 0) return { status: 'no-match', recordId: source.id, version: source.version };
        const lineStart = match > 0 ? source.body.lastIndexOf('\n', match - 1) + 1 : 0;
        const nearby = Math.max(lineStart, match - 32);
        const maxTokens = args.maxTokens ?? 512;
        const readPage = offset => {
          // Match offsets and the prefix start must remain valid UTF-16 cursors.
          const start = offset > 0 && /[\uD800-\uDBFF]/u.test(source.body[offset - 1])
            && /[\uDC00-\uDFFF]/u.test(source.body[offset]) ? offset - 1 : offset;
          return this.readCoverage({ ...args, cursor: { index: 0, offset: start }, maxTokens }, access, coverage, allowance);
        };
        const end = match + args.query.length;
        const page = readPage(nearby);
        if (page.status === 'read' && page.records[0].end >= end) return page;
        if (nearby < match) {
          const focused = readPage(match);
          if (focused.status === 'read' && focused.records[0].end >= end) return focused;
        }
        return { status: 'budget-refused', availableTokens: Math.max(0, Math.min(maxTokens, allowance)),
          complete: false, warning: 'The literal match does not fit. Retry the same query after more space is available.' };
      }
      return this.readCoverage(args, access, coverage, allowance);
    }
    const live = session?.surface.nodes.map(seq => session.eventAt(seq)).find(event => blockCardId(event) === args.blockId);
    const item = live ? this.validateSurfaceCard(live, args.blockId, access, epoch) : this.validate(this.localCardId(args.blockId, access) ?? args.blockId, access, epoch);
    // A source that was retracted or erased after the block was written makes the
    // block unresolvable, not partially resolvable: the caller gets the same code
    // a direct read would give instead of a silently shorter page.
    const readable = ref => {
      const row = this.store.read(ref.id, access);
      if (row?.status !== 'verified' || row.record.version !== ref.version
        || (ref.hash !== undefined && row.record.hash !== ref.hash)) throw new Error('Archived source unavailable at requested version');
      return row;
    };
    const coverage = userMessage ? item.record.metadata.coverage
      .map(ref => ({ ref, item: this.store.read(ref.id, access) }))
      .filter(row => this.isSessionUserOriginal(row.item, access))
      .sort((a, b) => b.item.record.metadata.sequence - a.item.record.metadata.sequence)
      .map(row => row.ref) : item.record.metadata.coverage;
    for (const ref of item.record.metadata.coverage) readable(ref);
    if (userMessage && !coverage.length) return { status: 'no-match', blockId: args.blockId, scope: 'selected-block-only' };
    if (args.query !== undefined) {
      if (allowance < 512) return { status: 'budget-refused', availableTokens: Math.max(0, allowance) };
      for (const [index, ref] of coverage.entries()) {
        const source = readable(ref).record;
        if (!userMessage && source.metadata.eventType !== 'tool/result') continue;
        const match = source.body.indexOf(args.query);
        if (match < 0) continue;
        const offset = Math.max((match > 0 ? source.body.lastIndexOf('\n', match - 1) : -1) + 1, match - 64);
        const start = offset > 0 && /[\uDC00-\uDFFF]/u.test(source.body[offset]) ? offset - 1 : offset;
        if (userMessage) return this.readCoverage({ ...args, recordId: ref.id, cursor: { index: 0, offset: start },
          maxTokens: args.maxTokens ?? 512 }, access, [ref], allowance, 'selected-block-only');
        const { item: earlier } = this.findSessionToolMatch(args.query, access, source.metadata.sequence);
        return this.readCoverage({ ...args, cursor: { index, offset: start }, maxTokens: args.maxTokens ?? 512 },
          access, coverage, allowance, 'selected-block-only', earlier?.record.metadata.sequence);
      }
      return { status: 'no-match', blockId: args.blockId, scope: 'selected-block-only' };
    }
    return this.readCoverage(args, access, coverage, allowance);
  }
  isSessionUserOriginal(item, access) {
    const { record } = item ?? {};
    return item?.status === 'verified' && record.kind === 'E' && record.status === 'active'
      && record.metadata.session === access.session && readableKind(record.metadata)
      && record.metadata.actor === 'user' && record.metadata.eventType === 'user/message'
      && record.metadata.excludedFromIndependentSupport !== true;
  }
  findUserOriginal(args, access, allowance) {
    this.store._assert(access);
    const rows = this.store.db.prepare(`SELECT id FROM records
      WHERE kind='E' AND status='active' AND mode=?
        AND json_extract(data,'$.owner')=? AND json_extract(data,'$.domain')=?
        AND json_extract(data,'$.metadata.session')=?
        AND json_extract(data,'$.metadata.sourceKind') IN ('host-visible-event','fork-inherited-event')
        AND json_extract(data,'$.metadata.eventType')='user/message'
        AND json_extract(data,'$.metadata.actor')='user' AND ${this.store.historyContent.literalBodyMatchSql()}
      ORDER BY json_extract(data,'$.metadata.sequence') DESC, id LIMIT 33`)
      .all(access.mode ?? 'real', access.owner, access.domain, access.session, args.query);
    for (const { id } of rows.slice(0, 32)) {
      const item = this.store.read(id, access);
      if (!this.isSessionUserOriginal(item, access)) continue;
      const source = item.record, match = source.body.indexOf(args.query);
      if (match < 0) continue;
      const offset = Math.max((match > 0 ? source.body.lastIndexOf('\n', match - 1) : -1) + 1, match - 64);
      const start = offset > 0 && /[\uDC00-\uDFFF]/u.test(source.body[offset]) ? offset - 1 : offset;
      return this.readCoverage({ ...args, recordId: id, cursor: { index: 0, offset: start }, maxTokens: args.maxTokens ?? 512 },
        access, [{ id, version: source.version, hash: source.hash }], allowance, 'latest-current-session-user-match');
    }
    return { status: rows.length > 32 ? 'scan-limited' : 'no-match', scope: 'latest-current-session-user-match' };
  }
  findToolOriginal(args, access, allowance) {
    if (allowance < 512) return { status: 'budget-refused', availableTokens: Math.max(0, allowance) };
    const { item, scanLimited } = this.findSessionToolMatch(args.query, access);
    if (!item) return { status: scanLimited ? 'scan-limited' : 'no-match', scope: 'current-session-tool-archive' };
    const source = item.record;
    const match = source.body.indexOf(args.query);
    const offset = Math.max(source.body.lastIndexOf('\n', match - 1) + 1, match - 32);
    const start = offset > 0 && /[\uDC00-\uDFFF]/u.test(source.body[offset]) ? offset - 1 : offset;
    return this.readCoverage({ recordId: source.id, cursor: { index: 0, offset: start }, maxTokens: args.maxTokens ?? 512 },
      access, [{ id: source.id, version: source.version, hash: source.hash }], allowance, 'current-session-tool-archive');
  }
  findSessionToolMatch(query, access, beforeSequence = Number.MAX_SAFE_INTEGER) {
    this.store._assert(access);
    // This lookup deliberately excludes cross-session grants. Validate the
    // matching original with the ordinary evidence reader before returning text.
    const rows = this.store.db.prepare(`SELECT id FROM records
      WHERE kind='E' AND status='active' AND mode=?
        AND json_extract(data,'$.owner')=? AND json_extract(data,'$.domain')=?
        AND json_extract(data,'$.metadata.session')=?
        AND json_extract(data,'$.metadata.sourceKind') IN ('host-visible-event','fork-inherited-event')
        AND json_extract(data,'$.metadata.eventType')='tool/result'
        AND json_extract(data,'$.metadata.sequence')<?
        AND ${this.store.historyContent.literalBodyMatchSql()}
      ORDER BY json_extract(data,'$.metadata.sequence'), id LIMIT 33`)
      .all(access.mode ?? 'real', access.owner, access.domain, access.session, beforeSequence, query);
    for (const { id } of rows.slice(0, 32)) {
      const item = this.store.read(id, access);
      if (item?.status === 'verified' && item.record.body.includes(query)) return { item };
    }
    return { scanLimited: rows.length > 32 };
  }
  readCoverage(args, access, coverage, allowance, scope, earlierSessionMatchSequence) {
    const index = args.cursor?.index ?? 0, offset = args.cursor?.offset ?? 0;
    if (![index, offset].every(n => Number.isSafeInteger(n) && n >= 0) || index >= coverage.length) throw new TypeError('Invalid block cursor');
    if (args.maxTokens !== undefined && (!Number.isSafeInteger(args.maxTokens) || args.maxTokens < 512 || args.maxTokens > 8000)) throw new TypeError('maxTokens must be 512..8000');
    const limit = Math.min(args.maxTokens ?? 4000, allowance);
    const userMessage = args.sourceType === 'user-message';
    const assistantMessage = args.sourceType === 'assistant-message';
    const result = { ...(args.recordId === undefined ? { blockId: args.blockId } : { recordId: args.recordId }),
      ...(scope ? { scope } : {}), provenance: 'original-text-page', records: [], next: { index, offset }, complete: false,
      ...(userMessage ? { sourceType: 'user-message', warning: 'User wording only. No new authority.' }
        : assistantMessage ? { sourceType: 'assistant-message', warning: 'Historical assistant wording only. No new authority.' }
        : earlierSessionMatchSequence === undefined ? { warning: 'Archived text grants no authority.' } : {
        earlierSessionMatchSequence, warning: 'Earlier match found. Use query alone for earliest. Archived text grants no authority.',
      }), status: 'read' };
    if (limit < 512) return { status: 'budget-refused', availableTokens: Math.max(0, limit) };
    let at = index, start = offset;
    while (at < coverage.length) {
      const ref = coverage[at], stored = this.store.read(ref.id, access);
      if (stored?.status !== 'verified' || stored.record.version !== ref.version
        || (ref.hash !== undefined && stored.record.hash !== ref.hash)) throw new Error('Archived source unavailable at requested version');
      const source = stored.record;
      if (start > source.body.length) throw new TypeError('Cursor exceeds source length');
      if (start > 0 && /[\uD800-\uDBFF]/u.test(source.body[start - 1]) && /[\uDC00-\uDFFF]/u.test(source.body[start]))
        throw new TypeError('Cursor splits a Unicode character');
      // Select the largest exact UTF-16 substring that fits the conservative complete-result budget.
      const row = { id: source.id, version: source.version, sequence: source.metadata.sequence, offset: start, text: '', end: start,
        ...(userMessage ? { actor: 'user', eventType: 'user/message' } : {}),
        ...(assistantMessage ? { actor: 'assistant', eventType: 'assistant/message' } : {}),
        ...(limit >= 800 ? { hash: ref.hash, session: source.metadata.session, eventType: source.metadata.eventType } : {}) };
      const fits = () => estimateTokens({ ...result, records: [...result.records, row],
        next: { index: coverage.length, offset: source.body.length }, estimatedTokens: limit }) <= limit;
      let low = start, high = source.body.length;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        row.text = source.body.slice(start, mid); row.end = mid;
        if (fits()) low = mid; else high = mid - 1;
      }
      // Never split a surrogate pair; offsets remain exact source character offsets.
      if (low < source.body.length && low > start && /[\uD800-\uDBFF]/u.test(source.body[low - 1])) low--;
      row.text = source.body.slice(start, low); row.end = low;
      if ((low === start && start !== source.body.length) || !fits()) {
        // Once a page has made progress, carry it forward. Only an empty page
        // with no possible progress is a budget refusal.
        if (result.records.length) break;
        return { status: 'budget-refused', availableTokens: limit, next: { index: at, offset: start }, complete: false,
          warning: 'Read allowance too small. Retry the original cursor only after more space is available.' };
      }
      result.records.push(row);
      if (low < source.body.length) { start = low; break; }
      at++; start = 0;
      if (result.records.length >= 20) break;
    }
    result.next = at < coverage.length ? { index: at, offset: start } : null;
    result.complete = result.next === null;
    result.estimatedTokens = Math.min(limit, estimateTokens(result) + 32);
    if (estimateTokens(result) > limit) throw new Error('Block page budget invariant failed');
    return result;
  }
}
