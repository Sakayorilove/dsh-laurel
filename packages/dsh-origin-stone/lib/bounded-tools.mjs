import { estimateTokens } from './context.mjs';

/**
 * Bounded resident tool output.
 *
 * Design contract (2026-11-23):
 *  - A `tool/result` node inside the retain window **keeps its seat**: same
 *    position in `session.surface.nodes`, same neighbours, same tool-call
 *    pairing, still a tool result as far as the native summary is concerned.
 *    Nothing is moved out of the working window (`contextRetainToolRounds`
 *    is untouched).
 *  - Only its **rendered body** is bounded, and only when the body is past
 *    `contextMaxResidentToolTokens`. The full original stays in the store,
 *    byte for byte, and is reachable through the locator line.
 *  - The bound is a *pointer card*: head lines + salient error/stack lines +
 *    tail lines + the exact read locator. Salient lines matter because the
 *    interesting part of an oversized tool output is usually in the middle
 *    (error code, the middle frames of a stack, the line number in a compiler
 *    diagnostic) and neither head nor tail would keep it.
 *
 * Everything here is pure: no store, no session, no I/O — so the benchmark
 * arm and the unit tests can call exactly the same functions the host calls.
 */

/** First line of every bounded card; also the idempotence marker. */
export const BOUNDED_CARD_MARKER = '工具输出已按上限收窄';

/** Lines worth keeping even when they sit in the middle of a huge output. */
const SALIENT_RE = /(?:^|\s)(?:error|err|fatal|panic|exception|traceback|stack|failed|failure|denied|refused|timeout|not found|no such|cannot|unable|unhandled|rejected|throw|assert\w*|✗|×)(?:\b|:)/iu;
const SALIENT_HARD_RE = /(?:^\s*at\s+\S|:\d+:\d+|0x[0-9a-f]{4,}|exit(?:ed)?(?:\s+code)?\s*[:=]?\s*-?\d+|\bE[A-Z]{2,}\b|\b[A-Z_]{3,}_ERROR\b|\b[A-Za-z]*Error\b)/u;

const LINE_QUOTA = Object.freeze({ head: .38, tail: .38, salient: .24 });
const MIN_HEAD_LINES = 3;

/** Cheap, allocation-light split that keeps empty lines (they carry layout). */
const splitLines = text => String(text ?? '').split('\n');

/**
 * Pick the middle lines that carry the failure signal, in file order.
 * Returns [] when the output looks clean — then the caller spends the quota on
 * more head/tail instead, so a *successful* huge output is not turned into a
 * wall of noise.
 */
export function salientLines(text, limit) {
  if (!Number.isFinite(limit) || limit <= 0) return [];
  const lines = splitLines(text);
  const hits = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) continue;
    if (!SALIENT_RE.test(line) && !SALIENT_HARD_RE.test(line)) continue;
    hits.push({ index, line });
  }
  if (hits.length === 0) return [];
  // Always keep the first and the last hit (the triggering error and the final
  // verdict), then fill in between while the quota lasts.
  const picked = [];
  const push = hit => { if (hit && !picked.includes(hit)) picked.push(hit); };
  push(hits[0]);
  push(hits.at(-1));
  for (const hit of hits) {
    if (picked.length >= limit) break;
    push(hit);
  }
  if (hits.length > limit) {
    // Sample the tail of the hit list: the last frames of a stack are the ones
    // that name the failing call site.
    for (let k = 0; k < hits.length && picked.length < limit; k += 1) push(hits.at(-1 - k));
  }
  return picked
    .sort((a, b) => a.index - b.index)
    .map(hit => ({ index: hit.index, line: hit.line }));
}

/** Take whole lines from `from` while the running estimate fits `quota`. */
function takeLines(lines, from, limitIndex, quota, measure) {
  const taken = [];
  let used = 0;
  for (let index = from; index < limitIndex; index += 1) {
    const line = lines[index];
    const cost = measure(line) + 1;
    if (used + cost > quota && taken.length >= MIN_HEAD_LINES) break;
    if (used + cost > quota && taken.length > 0) break;
    taken.push(index);
    used += cost;
  }
  return { indices: taken, used };
}

/**
 * Render the bounded card for one tool output.
 *
 * @param {string} body            the original tool text (never modified)
 * @param {object} options
 *   maxTokens {number}  body ceiling in estimated tokens; <=0 disables
 *   locator   {string}  the exact read locator, e.g. `14 range=14:14`
 *   label     {string}  short identity line (tool name / call id)
 *   measure   {fn}      override the token estimate (the benchmark passes its own)
 * @returns {{text:string,bounded:boolean,originalTokens:number,cardTokens:number,salientCount:number,omittedLines:number}}
 */
export function boundedToolCard(body, options = {}) {
  const measure = typeof options.measure === 'function' ? options.measure : value => estimateTokens(value);
  const text = String(body ?? '');
  const originalTokens = measure(text);
  const maxTokens = Number(options.maxTokens ?? 0);
  const locator = String(options.locator ?? '').trim();
  const pass = { text, bounded: false, originalTokens, cardTokens: originalTokens, salientCount: 0, omittedLines: 0 };
  if (!(maxTokens > 0) || originalTokens <= maxTokens) return pass;
  if (!locator) return pass;
  const lines = splitLines(text);
  if (lines.length < 8) return pass;

  const header = `[${BOUNDED_CARD_MARKER}：约 ${originalTokens} → 正文，原文一字未删；按块 ID 精确回读即可取回逐字节相同的全文]`;
  const readLine = `[read: ${locator}]`;
  const preserveEdges = options.preserveEdges === true;
  const overhead = measure(header) + measure(readLine) + 8 + (preserveEdges && options.label ? measure(options.label) : 0);
  const budget = maxTokens - overhead;
  if (budget < 48) return pass;

  const salient = salientLines(text, Math.max(2, Math.round(budget * LINE_QUOTA.salient * 0.5)));
  const salientUsed = salient.reduce((sum, hit) => sum + measure(hit.line) + 1, 0);
  const headQuota = Math.max(12, Math.round((budget - salientUsed) * (LINE_QUOTA.head / (LINE_QUOTA.head + LINE_QUOTA.tail))));
  const tailQuota = Math.max(12, budget - salientUsed - headQuota);

  const head = takeLines(lines, 0, lines.length, headQuota, measure);
  const reversed = [...lines].reverse();
  const tailRaw = takeLines(reversed, 0, lines.length, tailQuota, measure);
  const lastHead = head.indices.length ? head.indices.at(-1) : -1;
  let tailIndices = tailRaw.indices.map(offset => lines.length - 1 - offset)
    .filter(index => index > lastHead)
    .sort((a, b) => a - b);
  // A final verdict, footer or serial is often the reason for a read. If the
  // short encoding cannot fit the required whole lines, use the legacy card.
  const requiredTail = new Set();
  if (preserveEdges) {
    if (!head.indices.some(index => lines[index].trim())) return pass;
    for (let i = lines.length - 1; i > lastHead && requiredTail.size < 2; i--) if (lines[i].trim()) requiredTail.add(i);
    tailIndices = [...new Set([...tailIndices, ...requiredTail])].sort((a, b) => a - b);
  }
  const kept = new Set([...head.indices, ...tailIndices]);
  let middle = salient.filter(hit => !kept.has(hit.index));

  const compose = (headIdx, tailIdx, mid) => {
    const parts = [header];
    if (options.label) parts.push(String(options.label));
    for (const index of headIdx) parts.push(lines[index]);
    const firstMiddle = mid.length ? mid[0].index : (tailIdx.length ? tailIdx[0] : lines.length);
    const skippedHead = firstMiddle - ((headIdx.at(-1) ?? -1) + 1);
    if (skippedHead > 0) parts.push(preserveEdges ? `… （省略 ${skippedHead} 行） …`
      : `… （省略 ${skippedHead} 行；报错/堆栈关键行已按原文保留） …`);
    for (const hit of mid) parts.push(hit.line);
    const lastMiddle = mid.length ? mid.at(-1).index : firstMiddle - 1;
    const firstTail = tailIdx.length ? tailIdx[0] : lines.length;
    const skippedTail = firstTail - (lastMiddle + 1);
    if (skippedTail > 0) parts.push(`… （省略 ${skippedTail} 行） …`);
    for (const index of tailIdx) parts.push(lines[index]);
    parts.push(readLine);
    return parts.join('\n');
  };

  let rendered = compose(head.indices, tailIndices, middle);
  // Hard guarantee: never render something bigger than the ceiling we were
  // given. Drop the least load-bearing kept lines (tail first, then the middle
  // hits, never the head) until it fits; if the skeleton itself does not fit,
  // leave the body alone.
  let guard = 0;
  while (measure(rendered) > maxTokens && guard < 96) {
    if (preserveEdges) {
      const expendableTail = tailIndices.find(index => !requiredTail.has(index));
      if (expendableTail !== undefined) tailIndices = tailIndices.filter(index => index !== expendableTail);
      else if (head.indices.length > 1 && head.indices.slice(0, -1).some(index => lines[index].trim())) head.indices.pop();
      else if (middle.length > 2) middle.splice(middle.length - 2, 1);
      else break;
    } else if (tailIndices.length > 0) tailIndices = tailIndices.slice(0, -1);
    else if (middle.length > 1) middle = middle.slice(0, -1);
    else break;
    rendered = compose(head.indices, tailIndices, middle);
    guard += 1;
  }
  if (measure(rendered) > maxTokens) return pass;
  const cardTokens = measure(rendered);
  if (cardTokens >= originalTokens) return pass;
  return {
    text: rendered, bounded: true, originalTokens, cardTokens,
    salientCount: middle.length, omittedLines: lines.length - (head.indices.length + tailIndices.length + middle.length),
  };
}

/**
 * Which surface seats should be bounded, and how much each one buys.
 * Pure: the caller supplies the surface order and the text of each node.
 *
 * @param {Array<{seq:number|string,kind:string,text:string,event?:object}>} nodes surface order
 * @param {object} options
 *   maxTokens {number}       ceiling (0 disables)
 *   retainNodes {number}     how many trailing seats stay verbatim-resident
 *   alreadyBounded {Set}     block ids / seqs already bounded (idempotence)
 *   measure {fn}             override the estimate
 * @returns {Array<{seq, index, originalTokens, cardTokens, gainTokens, card:string}>}
 */
export function planBoundedTools(nodes, options = {}) {
  const maxTokens = Number(options.maxTokens ?? 0);
  if (!(maxTokens > 0) || !Array.isArray(nodes) || nodes.length === 0) return [];
  const measure = typeof options.measure === 'function' ? options.measure : value => estimateTokens(value);
  const retain = Math.max(0, Number(options.retainNodes ?? 0));
  const from = Math.max(0, nodes.length - retain);
  const already = options.alreadyBounded instanceof Set ? options.alreadyBounded : new Set();
  const out = [];
  for (let index = from; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (!node || (node.kind !== 'tool' && node.kind !== 'tool/result')) continue;
    if (already.has(node.seq) || already.has(String(node.seq))) continue;
    const card = boundedToolCard(node.text, {
      maxTokens, measure, locator: options.locator?.(node, index) ?? `${node.seq} range=${node.seq}:${node.seq}`,
      label: options.label?.(node, index),
    });
    if (!card.bounded) continue;
    out.push({ seq: node.seq, index, originalTokens: card.originalTokens, cardTokens: card.cardTokens,
      gainTokens: card.originalTokens - card.cardTokens, card: card.text, salientCount: card.salientCount });
  }
  return out;
}

/** Size histogram for the report (advisor item 3: never bound a whole class blindly). */
export function toolSizeHistogram(nodes, options = {}) {
  const measure = typeof options.measure === 'function' ? options.measure : value => estimateTokens(value);
  const buckets = [0, 256, 512, 1024, 2048, 4096, 8192, 16384, Infinity];
  const sizes = [];
  for (const node of Array.isArray(nodes) ? nodes : []) {
    if (!node || (node.kind !== 'tool' && node.kind !== 'tool/result')) continue;
    sizes.push(measure(node.text));
  }
  const histogram = {};
  for (let k = 0; k + 1 < buckets.length; k += 1) {
    const label = `${buckets[k]}-${buckets[k + 1] === Infinity ? 'inf' : buckets[k + 1]}`;
    histogram[label] = sizes.filter(size => size >= buckets[k] && size < buckets[k + 1]).length;
  }
  return { count: sizes.length, min: Math.min(...sizes, 0), max: Math.max(...sizes, 0), histogram };
}
