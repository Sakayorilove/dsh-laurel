import { estimateTokens } from './context.mjs';

/**
 * Context v2 policy layer.
 *
 * Pure, host-free decisions for bounded working context:
 *  - residency accounting over committed context blocks,
 *  - deterministic fold planning (oldest tier-1 range -> one higher-tier block),
 *  - append-only verification so the cached prefix never gets rewritten,
 *  - a byte-stable state card rendered from records instead of prose summaries,
 *  - instrumentation counters for the compression ledger.
 *
 * Nothing here performs I/O or model calls; the host runtime executes the plan.
 */

export const DEFAULT_CONTEXT_V2 = Object.freeze({
  residentTokens: 80000,
  tier1Tokens: 40000,
  minFoldTokens: 20000,
  foldRatio: 0.3,
  foldFloorTokens: 3000,
  maxTier: 3,
  maxCardTokens: 2400,
  maxFoldBlocks: 1000,
  minShrinkTokens: 512,
  // Card-residency folding. `foldGainFloorTokens` is an *additional* net-gain gate
  // on top of `minShrinkTokens` (the larger of the two wins, so a config that names
  // neither behaves exactly as before). `foldCardBudgetTokens` is the residency a
  // single folded card may occupy before it is re-rendered as a smaller pointer,
  // counted in the units the caller measures blocks in. Retired at the default: the
  // 2026-11-22 measurement showed the lone-card rule was the *only* thing that moved
  // the surface prefix of a window still inside its budget, and removing it both kept
  // every benchmark gate and billed better (dev 6,379,962.8 / holdout 6,382,691.5).
  foldGainFloorTokens: 256,
  foldCardBudgetTokens: 65536,
  /** Card-on-card folding. `false` keeps the historical budget-gated fold only. */
  foldAdjacentCards: true
});

/** A fold card is a pointer: past this many tokens it drops child lines, not children. */
const POINTER_FOLD_CAP = 4096;

const finite = (value, label) => {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`${label} must be a nonnegative safe integer`);
  return value;
};

export function resolveV2(config = {}) {
  const resolved = { ...DEFAULT_CONTEXT_V2, ...config };
  resolved.preferredFoldBlocks ??= resolved.maxFoldBlocks;
  // A caller that lowers the resident budget without naming a tier-1 budget
  // gets a proportional default instead of an impossible configuration.
  if (config.residentTokens !== undefined && config.tier1Tokens === undefined) resolved.tier1Tokens = Math.min(resolved.tier1Tokens, resolved.residentTokens);
  for (const key of ['residentTokens', 'tier1Tokens', 'minFoldTokens', 'foldFloorTokens', 'maxTier', 'maxCardTokens', 'minShrinkTokens', 'maxFoldBlocks', 'foldGainFloorTokens', 'foldCardBudgetTokens']) finite(resolved[key], key);
  if (resolved.maxFoldBlocks < 2) throw new RangeError('maxFoldBlocks must be at least 2');
  if (!Number.isSafeInteger(resolved.preferredFoldBlocks) || resolved.preferredFoldBlocks < 2
    || resolved.preferredFoldBlocks > resolved.maxFoldBlocks) throw new RangeError('Invalid preferredFoldBlocks');
  if (!(resolved.foldRatio > 0 && resolved.foldRatio < 1)) throw new RangeError('foldRatio must be between 0 and 1');
  if (resolved.maxTier < 1) throw new RangeError('maxTier must be at least 1');
  if (resolved.tier1Tokens > resolved.residentTokens) throw new RangeError('tier1Tokens cannot exceed residentTokens');
  return resolved;
}

/** Blocks are shaped by the store; only body/tier/order matter here. */
export function blockTokens(block) {
  const text = typeof block === 'string' ? block : block?.body ?? block?.text ?? '';
  return estimateTokens(String(text));
}

function ordered(blocks) {
  return [...(blocks ?? [])].map((block, index) => ({
    id: String(block.id),
    tier: Number.isSafeInteger(block.tier) && block.tier > 0 ? block.tier : 1,
    tokens: Number.isSafeInteger(block.tokens) ? block.tokens : blockTokens(block),
    throughSeq: Number.isSafeInteger(block.throughSeq) ? block.throughSeq : index,
    retired: block.retired === true
  })).filter(block => !block.retired).sort((a, b) => a.throughSeq - b.throughSeq);
}

export function residencyOf(blocks, config = {}) {
  const c = resolveV2(config);
  const rows = ordered(blocks);
  const byTier = {};
  let residentTokens = 0;
  for (const row of rows) {
    residentTokens += row.tokens;
    byTier[row.tier] = (byTier[row.tier] ?? 0) + row.tokens;
  }
  const tier1Tokens = byTier[1] ?? 0;
  return {
    blocks: rows,
    blockCount: rows.length,
    residentTokens,
    byTier,
    tier1Tokens,
    residentBudget: c.residentTokens,
    tier1Budget: c.tier1Tokens,
    overBudget: residentTokens > c.residentTokens,
    overTier1: tier1Tokens > c.tier1Tokens,
    headroom: c.residentTokens - residentTokens,
    utilization: c.residentTokens === 0 ? 0 : residentTokens / c.residentTokens
  };
}

/**
 * Choose a foldable range. A warm request can prefer a later start when
 * estimated savings buy enough room for the next model step.
 */
export function planFold(blocks, config = {}, state = {}) {
  const c = resolveV2(config);
  const residency = residencyOf(blocks, c);
  const sinceFoldTokens = Number.isSafeInteger(state.sinceFoldTokens) ? state.sinceFoldTokens : residency.residentTokens;
  if (!residency.overBudget && !residency.overTier1) {
    return { fold: null, reason: 'within-budget', residency, plan: null };
  }
  if (!state.urgent && sinceFoldTokens < c.minFoldTokens && residency.residentTokens <= c.residentTokens) {
    return { fold: null, reason: 'below-min-fold', residency, plan: null };
  }
  const pool = residency.blocks.filter(block => block.tier < c.maxTier);
  if (pool.length < 2) {
    return { fold: null, reason: residency.blocks.length > 0 && residency.overBudget ? 'single-block-over-budget' : 'insufficient-blocks', residency, plan: null };
  }
  let reason = 'below-min-fold', fallback, preferred;
  for (let start = 0; start < pool.length - 1; start++) {
    const picked = [];
    let tokensBefore = 0;
    const range = pool.slice(start, start + c.maxFoldBlocks);
    for (const block of range) {
      picked.push(block);
      tokensBefore += block.tokens;
      if (picked.length < 2 || (!state.urgent && tokensBefore < c.minFoldTokens)
        || (picked.length < c.preferredFoldBlocks && picked.length < range.length && tokensBefore < c.tier1Tokens)) continue;
      const estimatedTokens = Math.max(c.foldFloorTokens, Math.floor(tokensBefore * c.foldRatio));
      // Net-shrink gate. `foldGainFloorTokens` can only tighten it, never loosen it,
      // so a profile that names neither key keeps the historical behaviour exactly.
      if (estimatedTokens >= tokensBefore - Math.max(c.minShrinkTokens, c.foldGainFloorTokens)) {
        reason = 'no-net-shrink';
        continue;
      }
      const blockIds = picked.map(block => block.id);
      if (state.skipped?.has(JSON.stringify(blockIds))) {
        reason = 'candidate-deferred';
        continue;
      }
      if (blockIds.some(id => state.preservedBlockIds?.has(id))) continue;
      const fromTier = Math.max(...picked.map(block => block.tier));
      const decision = { fold: { blockIds, fromTier, tier: fromTier + 1, tokensBefore, estimatedTokens,
        estimatedSave: tokensBefore - estimatedTokens, throughSeq: block.throughSeq },
      reason: residency.overBudget ? 'over-budget' : 'over-tier1', residency, plan: null };
      if (!state.enoughForHeadroom) return decision;
      fallback ??= decision;
      if (state.enoughForHeadroom(decision.fold.estimatedSave)) {
        preferred = decision;
        break;
      }
    }
  }
  return preferred ?? fallback ?? { fold: null, reason, residency, plan: null };
}

/**
 * Plan card-on-card folds: a run of *adjacent* already-folded cards becomes one
 * coarser pointer card.
 *
 * This is deliberately independent of `planFold`'s residency budget. Folded cards
 * accumulate: they are small enough that no single card trips a budget and the
 * resident window stays inside `residentTokens`, yet the cards themselves become
 * the largest resident cost. `planFold` never sees them (it needs `overBudget` or
 * `overTier1`), so it reported `within-budget` forever while the cards piled up.
 *
 * Trigger, in order:
 *  1. a run of cards that are adjacent on the surface (the caller sets
 *     `adjacentStart`; a boundary the caller must not fold across breaks the run),
 *  2. a lone card only qualifies once it alone exceeds `foldCardBudgetTokens`
 *     *and* the window that holds it is genuinely over budget (`state.residency`
 *     reports `overBudget`/`overTier1`). Within budget the prefix must not move
 *     at all — that is the invariant the tier-1 budget path already holds — so
 *     the lone-card rule is only reached for the case `planFold` cannot act on
 *     (one foldable block: it needs two);
 *  3. the pointer card must clear `foldGainFloorTokens`: `removed - added >= floor`,
 *     where `added` is measured by `state.measure` when supplied (so a host with its
 *     own unit — a benchmark harness, the runtime's own accounting — gates on its own
 *     numbers) and by the rendered card otherwise.
 *
 * Returns every qualifying run (an array) so one plan can carry several cuts.
 *
 * @param {Array<{id:string,tokens:number,throughSeq:number,firstSeq?:number,title?:string,adjacentStart?:boolean,coverageCount?:number}>} cards
 */
export function planCardFolds(cards, config = {}, state = {}) {
  const c = resolveV2(config);
  // The rollback switch is honoured here, not only in the host wrapper, so every
  // caller of this decision function can turn the channel off by configuration.
  if (c.foldAdjacentCards === false) return [];
  const rows = (Array.isArray(cards) ? cards : []).map((card, index) => ({
    id: String(card.id),
    tokens: finite(Number.isSafeInteger(card.tokens) ? card.tokens : 0, 'card.tokens'),
    throughSeq: Number.isSafeInteger(card.throughSeq) ? card.throughSeq : index,
    firstSeq: Number.isSafeInteger(card.firstSeq) ? card.firstSeq : (Number.isSafeInteger(card.throughSeq) ? card.throughSeq : index),
    title: card.title,
    coverageCount: Number.isSafeInteger(card.coverageCount) ? card.coverageCount : 1,
    tier: Number.isSafeInteger(card.tier) && card.tier > 0 ? card.tier : 1,
    adjacentStart: card.adjacentStart === true
  }));
  const measure = typeof state.measure === 'function' ? state.measure : (candidate => candidate.estimatedTokens);
  // A lone card is only re-rendered while the window is *already* over its resident
  // budget. Within budget the surface prefix must stay untouched (the tier-1 budget
  // path holds the same invariant), so the lone-card rule is reachable only for the
  // shape `planFold` cannot fold: exactly one foldable block. Without this the card
  // channel moved the prefix of a window with room to spare. A caller that reports no
  // residency is treated as unpressured: it never claims pressure it did not measure.
  const pressured = state.residency?.overBudget === true || state.residency?.overTier1 === true;
  const folds = [];
  for (let start = 0; start < rows.length; start++) {
    const run = [rows[start]];
    let next = start + 1;
    while (next < rows.length && rows[next].adjacentStart) { run.push(rows[next]); next += 1; }
    start = next - 1;
    const removed = run.reduce((total, row) => total + row.tokens, 0);
    if (run.length < 2 && (removed <= c.foldCardBudgetTokens || !pressured)) continue;
    const children = run.map(row => ({ id: row.id, tokens: row.tokens, firstSeq: row.firstSeq,
      throughSeq: row.throughSeq, coverageCount: row.coverageCount, title: row.title, tier: row.tier }));
    const pointerBudget = Math.max(600, Math.min(POINTER_FOLD_CAP, Math.round(removed * 0.35)));
    const pointer = renderFoldCard(children, { maxCardTokens: pointerBudget });
    const candidate = { children, blockIds: run.map(row => row.id), removed,
      firstSeq: run[0].firstSeq, throughSeq: run.at(-1).throughSeq,
      fromTier: Math.max(...run.map(row => row.tier)), tier: Math.max(...run.map(row => row.tier)) + 1,
      pointer, estimatedTokens: pointer.tokens, single: run.length < 2 };
    const added = finite(measure(candidate) ?? candidate.estimatedTokens, 'added');
    const gain = removed - added;
    if (gain < c.foldGainFloorTokens) continue;
    folds.push({ ...candidate, added, gain, reason: run.length < 2 ? 'single-card-over-budget' : 'adjacent-cards' });
  }
  return folds;
}

/** Hard gate: a small rewrite is never worth the prefix invalidation it costs. */
export function gateFold(metrics, config = {}) {
  const c = resolveV2(config);
  const residentTokens = finite(metrics?.residentTokens ?? 0, 'residentTokens');
  const sinceFoldTokens = finite(metrics?.sinceFoldTokens ?? residentTokens, 'sinceFoldTokens');
  const hard = metrics?.hard === true;
  if (residentTokens <= c.residentTokens && !hard) return { fold: false, reason: 'within-budget' };
  if (sinceFoldTokens < c.minFoldTokens) return { fold: false, reason: 'below-min-fold' };
  return { fold: true, reason: hard ? 'hard-pressure' : 'over-budget' };
}

/** Deterministic instrumentation record for the compression ledger. */
export function compressionMetrics(blocks, config = {}, extra = {}) {
  const residency = residencyOf(blocks, config);
  return {
    residentTokens: residency.residentTokens,
    residentBudget: residency.residentBudget,
    blockCount: residency.blockCount,
    byTier: residency.byTier,
    utilization: Math.round(residency.utilization * 1000) / 1000,
    overheadRatio: residency.residentTokens === 0 ? 0 : Math.round((residency.tier1Tokens / residency.residentTokens) * 1000) / 1000,
    overBudget: residency.overBudget,
    ...extra
  };
}

/**
 * The cached prefix must stay byte-identical: existing blocks may only be
 * retired, never edited or reordered ahead of new ones.
 */
export function verifyAppendOnly(current, next) {
  const before = [...(current ?? [])].map(block => ({ id: String(block.id), tier: Number(block.tier ?? 1) }));
  const after = [...(next ?? [])].map(block => ({ id: String(block.id), tier: Number(block.tier ?? 1) }));
  const violations = [];
  const afterById = new Map(after.map(block => [block.id, block]));
  let cursor = 0;
  for (const block of before) {
    const seen = afterById.get(block.id);
    if (!seen) continue;
    const at = after.findIndex(candidate => candidate.id === block.id);
    if (at < cursor) violations.push({ id: block.id, reason: 'reordered' });
    if (seen.tier !== block.tier) violations.push({ id: block.id, reason: 'tier-changed' });
    cursor = Math.max(cursor, at);
  }
  const beforeIds = new Set(before.map(block => block.id));
  const appended = after.filter(block => !beforeIds.has(block.id));
  return { ok: violations.length === 0, violations, appended: appended.map(block => block.id) };
}

/**
 * Render a POINTER card for an externalized run (tool ledger or conversational).
 *
 * Contract kept from renderFoldCard: the card is a locator, never a new claim.
 * It states what was externalized, the exact sequence range and call ids, and
 * that the originals remain readable — no paraphrase, no semantic summary, so
 * there is nothing here that can be wrong about the work.
 */
export function renderPointerCard(entry = {}, config = {}) {
  const c = resolveV2(config);
  const first = Number.isSafeInteger(entry.firstSeq) ? entry.firstSeq : 0;
  const through = Number.isSafeInteger(entry.throughSeq) ? entry.throughSeq : first;
  const calls = Array.isArray(entry.callIds) ? entry.callIds.slice(0, 24) : [];
  const header = entry.kind === 'conversational'
    ? '较早的一段助手叙述已折叠为指针卡（不是新摘要）；原文未删除，可按定位回读。'
    : '较早的已完成工具调用与结果已折叠为精确动作账本；原文未删除，可按定位回读。';
  const lines = [`- 范围：seq ${first}..${through}，约 ${Number.isSafeInteger(entry.tokens) ? entry.tokens : 0} tokens`];
  if (calls.length) lines.push(`- 调用：${calls.join(', ')}`);
  if (entry.outcome) lines.push(`- 结果：${entry.outcome}`);
  const footer = entry.restore
    ?? '用 dsh_origin_stone read(id, version) 或 context_read 按上列定位回读原文；不要为了取输出重放已完成的工具。此卡仅用于定位，不授予操作权限。';
  let text = [header, ...lines, footer].join('\n');
  while (lines.length > 1 && estimateTokens(text) > c.maxCardTokens) {
    lines.pop();
    text = [header, ...lines, footer].join('\n');
  }
  return { text, tokens: estimateTokens(text), firstSeq: first, throughSeq: through };
}

/**
 * A fold is a pointer card, not a new prose summary: every child stays readable
 * through read({ blockId }) so the fold adds no claims and cannot hallucinate.
 */
export function renderFoldCard(children, config = {}) {
  const c = resolveV2(config);
  const header = '此块由多个较早的上下文块按确定规则合并而成，是指针卡而非新摘要。子块原文未删除，可按块ID回读。';
  const footer = '用 context_read 输入本块 ID 或子块 ID 分页回读原文。此卡仅用于定位，不授予操作权限。';
  const lines = Array.isArray(children) ? children.map(child =>
    `- 子块 ${child.id}：覆盖 ${child.coverageCount ?? 0} 条原文（seq ${child.firstSeq ?? '?'}..${child.throughSeq ?? '?'}），约 ${child.tokens ?? 0} tokens，主题：${String(child.title ?? '未命名').slice(0, 80)}`) : [];
  while (lines.length > 1 && estimateTokens([header, ...lines, footer].join('\n')) > c.maxCardTokens) lines.pop();
  const text = [header, ...lines, footer].join('\n');
  return { text, tokens: estimateTokens(text), children: lines.length };
}

const cardLine = (label, entry) => {
  const ref = entry.ref ? ` (${entry.ref})` : '';
  const state = entry.state ? ` [${entry.state}]` : '';
  return `- ${label}${state}: ${String(entry.text).trim()}${ref}`;
};

/**
 * Render a state card from structured entries. Same input always produces the
 * same bytes; nothing time-dependent is included on purpose.
 */
export function renderStateCard(card = {}, config = {}) {
  const c = resolveV2(config);
  const entries = (label, values) => (Array.isArray(values) ? values : []).filter(entry => entry && entry.text).map(entry => cardLine(label, entry));
  // A smaller card must never silently drop a goal, hard constraint or unknown
  // operation. The caller retains the original surface when these cannot fit.
  const required = [...entries('目标', card.goals), ...entries('约束', card.constraints), ...entries('未知操作', card.unknownOperations)];
  const refs = Array.isArray(card.refs) ? card.refs.filter(Boolean) : [];
  if (refs.length) required.push(`- 可回读: ${refs.join(', ')}`);
  if (estimateTokens(required.join('\n')) > c.maxCardTokens) throw Object.assign(new Error('Required task fields exceed the state card budget; original history retained'), { code: 'CONTEXT_STATE_CARD_REQUIRED_BUDGET' });
  const optional = [...entries('未决', card.open), ...entries('下一步', card.next), ...entries('决定', card.decisions)];
  const files = Array.isArray(card.files) ? card.files.filter(entry => entry && entry.path) : [];
  if (files.length) optional.push(`- 触达文件: ${files.map(file => `${file.path}${file.revision ? '@' + file.revision : ''}`).join(', ')}`);
  const lines = [...required, ...optional];
  const marker = '- 部分进度条目省略；行动前按任务原文定位回读。';
  let omitted = 0;
  while (lines.length > required.length && estimateTokens([...lines, ...(omitted ? [marker] : [])].join('\n')) > c.maxCardTokens) { lines.pop(); omitted++; }
  if (omitted) {
    if (estimateTokens([...lines, marker].join('\n')) > c.maxCardTokens) throw Object.assign(new Error('Required task fields and omission notice exceed the state card budget; original history retained'), { code: 'CONTEXT_STATE_CARD_REQUIRED_BUDGET' });
    lines.push(marker);
  }
  return { text: lines.join('\n'), tokens: estimateTokens(lines.join('\n')), sections: lines.length - (omitted ? 1 : 0), truncated: omitted > 0, omittedEntries: omitted };
}
