// A shell process can exit unsuccessfully while the tool transport returns
// isError=false. Keep its explicit outcome outside the truncated action ledger.
export const commandExit = text => {
  const trailer = /(?:^|\n)\[exit code:\s*(-?\d+)\]\s*$/iu.exec(text);
  return trailer && Number.isSafeInteger(Number(trailer[1])) ? Number(trailer[1]) : null;
};
const failedCommand = text => commandExit(text) !== null && commandExit(text) !== 0;
function excerpt(text, start, end) {
  if (start && /[\uDC00-\uDFFF]/u.test(text[start])) start--;
  if (end < text.length && /[\uDC00-\uDFFF]/u.test(text[end])) end--;
  return {start,end,text:text.slice(start,end),complete:start===0&&end===text.length};
}

/** Tool externalization is deliberately narrower than historical
 * summarization: preserve every user request and all conversational text; select
 * only complete, text-only tool units, retaining the recent working tail. */
export function selectWorkingRegion(session, retain = 4, maxTokens = Infinity, sizeOf = event => Buffer.byteLength(JSON.stringify(event)), options = {}) {
  return scanWorkingRegion(session, retain, maxTokens, sizeOf, options).region;
}

function isUserRequest(event) {
  return event?.type === 'user/message' && ['user', 'human'].includes(event.data.source?.kind);
}

/** The recent tail stays verbatim by default. `options.retainNodes` lets the host
 *  name that tail explicitly: the 2026-11-22 win externalized the recent tool rounds
 *  as well (`contextRetainToolRounds: 0`) and relied on the exact locator in the card
 *  for readback instead of on keeping the raw output resident. 4 is the historical
 *  floor and remains the fallback whenever the option is absent. */
const tailNodes = (retain, options = {}) => Number.isSafeInteger(options.retainNodes) && options.retainNodes >= 0
  ? options.retainNodes : Math.max(4, retain);

function scanWorkingRegion(session, retain, maxTokens, sizeOf, options, userPositions) {
  const nodes = session.surface.nodes;
  let request = userPositions?.[nodes.length] ?? nodes.findLastIndex(seq => isUserRequest(session.eventAt(seq)));
  if (request < 0) return { region: null };
  const limit = options.includeHistory ? Math.max(0, nodes.length - tailNodes(retain, options))
    : Math.max(request + 1, nodes.length - tailNodes(retain, options));
  let start, end, size = 0, ledgerBytes = 1600;
  const firstIndex = options.includeHistory ? Math.max(0, options.startAt ?? 0) : Math.max(request + 1, options.startAt ?? 0);
  if (firstIndex >= limit) return { region: null };
  if (options.includeHistory) request = userPositions?.[firstIndex]
    ?? nodes.findLastIndex((seq, index) => index < firstIndex && isUserRequest(session.eventAt(seq)));
  for (let i = firstIndex; i < limit;) {
    const first = session.eventAt(nodes[i]), content = first?.data?.message?.content;
    if (start === undefined && isUserRequest(first)) request = i;
    const calls = content?.filter(b => b.type === 'tool-call');
    if (request < 0 || first?.type !== 'assistant/message' || !calls?.length || content.some(b => b.type === 'reasoning' && options.allowReasoning ? false : b.type !== 'tool-call' || !b.id || b.name === 'dsh_origin_stone')) {
      if (start !== undefined) break;
      i++; continue;
    }
    const pending = new Set(calls.map(b => b.id));
    if (pending.size !== calls.length) {
      if (start === undefined) return { region: null, nextStart: i + 1 };
      break;
    }
    let j = i + 1, valid = true;
    for (; j < limit && pending.size; j++) {
      const e = session.eventAt(nodes[j]), d = e?.data, m = d?.message;
      const callId = m?.toolCallId ?? m?.source?.callId ?? d?.callId;
      const isError = m?.source?.isError ?? d?.isError ?? m?.isError;
      if (e?.type !== 'tool/result' || !pending.delete(callId) || !options.allowFailed && isError !== false || !m?.content?.length || m.content.some(b => b.type !== 'text')
        || !options.allowFailed && failedCommand(m.content.map(b => b.text ?? '').join('\n'))) { valid = false; break; }
    }
    if (!valid || pending.size) { if (start !== undefined) break; i = Math.max(i+1,j); continue; }
    // Leave room for exact call JSON, original locators, previews and the
    // fixed ledger envelope. Oversize actions remain verbatim; later eligible
    // units can still be considered without buying a summary-model call.
    let errorCards=0;
    if(options.allowFailed)for(let at=i+1;at<j;at++) {
      const d=session.eventAt(nodes[at]).data,m=d.message;
      if((m.source?.isError??d.isError??m.isError)!==false || failedCommand(m.content.map(b=>b.text??'').join('\n')))errorCards++;
    }
    const cost = calls.reduce((n,call) => n + Buffer.byteLength(JSON.stringify(call)) * 2 + 850, errorCards*4100);
    if (ledgerBytes + cost > (options.maxLedgerBytes ?? Infinity)) {
      if (start !== undefined) break;
      i = j; continue;
    }
    ledgerBytes += cost;
    start ??= i; end = j - 1;
    for (let at=i; at<j; at++) size += sizeOf(session.eventAt(nodes[at])) + 256;
    i = j;
    if (size >= maxTokens) break;
  }
  if (start === undefined) return { region: null };
  return { region: { kind: 'working-tool-history', requestSeq: nodes[request], start: nodes[start], end: nodes[end],
    seqs: nodes.slice(start, end + 1) }, nextStart: end + 1 };
}

/** Compare separate safe runs so one tiny/oversize old tool unit cannot starve
 * a much larger completed log run. Conversational text is never selected. */
export function selectAdaptiveWorkingRegion(session, retain, maxBytes, maxLedgerBytes, sizeOf, options = {}) {
  return adaptiveWorkingRegions(session, retain, maxBytes, maxLedgerBytes, sizeOf, options)
    .sort((a,b) => b.seqs.reduce((n,s) => n + sizeOf(session.eventAt(s)),0) - a.seqs.reduce((n,s) => n + sizeOf(session.eventAt(s)),0))[0] ?? null;
}
export function adaptiveWorkingRegions(session, retain, maxBytes, maxLedgerBytes, sizeOf, options = {}) {
  const nodes = session.surface.nodes;
  const userPositions = new Int32Array(nodes.length + 1);
  let latest = -1;
  for (let index = 0; index < nodes.length; index++) {
    userPositions[index] = latest;
    if (isUserRequest(session.eventAt(nodes[index]))) latest = index;
  }
  userPositions[nodes.length] = latest;
  const regions = [];
  for (let startAt = 0; startAt < nodes.length && regions.length < 256;) {
    const { region, nextStart } = scanWorkingRegion(session, retain, maxBytes, sizeOf,
      { ...options, allowReasoning: true, maxLedgerBytes, startAt }, userPositions);
    if (region && (!options.accept || options.accept(region))) regions.push(region);
    if (nextStart === undefined) break;
    startAt = nextStart;
  }
  return regions;
}

/** Condense an older portion of the CURRENT turn without selecting its request.
 * Keep checkpoints, internal tool traffic, failed/unknown outcomes, media and the
 * recent workset as barriers. Every included tool unit must be complete; exact
 * calls are carried separately from the fallible model summary. */
export function workingSummaryRegions(session, retain, maxBytes, maxLedgerBytes, sizeOf, accept = () => true, options = {}) {
  const nodes = session.surface.nodes, regions = [];
  const request = nodes.findLastIndex(seq => {
    const e = session.eventAt(seq);
    return e?.type === 'user/message' && ['user', 'human'].includes(e.data.source?.kind);
  });
  if (request < 0) return regions;
  const limit = nodes.length - tailNodes(retain, options);
  let start, end, bytes = 0, ledgerBytes = 1600, observations = false;
  const flush = () => {
    if (start !== undefined && observations) {
      const region = { kind: 'working-summary', requestSeq: nodes[request], start: nodes[start], end: nodes[end], seqs: nodes.slice(start, end + 1) };
      if (accept(region)) regions.push(region);
    }
    start = end = undefined; bytes = 0; ledgerBytes = 1600; observations = false;
  };
  for (let i = request + 1; i < limit && regions.length < 256;) {
    const e = session.eventAt(nodes[i]), content = e?.data?.message?.content;
    const calls = content?.filter(b => b.type === 'tool-call') ?? [];
    let next = i + 1, valid = e?.type === 'assistant/message' && content?.length
      && content.every(b => ['text', 'reasoning', 'tool-call'].includes(b.type))
      && calls.every(b => b.id && b.name && b.name !== 'dsh_origin_stone');
    const pending = new Set(calls.map(b => b.id));
    if (pending.size !== calls.length) valid = false;
    while (valid && pending.size && next < limit) {
      const r = session.eventAt(nodes[next]), m = r?.data?.message;
      const id = m?.toolCallId ?? m?.source?.callId ?? r?.data?.callId;
      const error = m?.source?.isError ?? r?.data?.isError ?? m?.isError;
      valid = r?.type === 'tool/result' && pending.delete(id) && error === false && m?.content?.length
        && m.content.every(b => b.type === 'text') && !failedCommand(m.content.map(b => b.text ?? '').join('\n'));
      if (valid) next++;
    }
    if (pending.size) valid = false;
    const cost = calls.reduce((n, call) => n + Buffer.byteLength(JSON.stringify(call)) * 2 + 850, 0);
    if (!valid || 1600 + cost > maxLedgerBytes) { flush(); i = Math.max(i + 1, next); continue; }
    if (start !== undefined && (bytes >= maxBytes || ledgerBytes + cost > maxLedgerBytes)) flush();
    start ??= i; end = next - 1; ledgerBytes += cost;
    observations ||= content.some(b => b.type === 'text' && b.text?.trim());
    for (let at = i; at < next; at++) bytes += sizeOf(session.eventAt(nodes[at])) + 256;
    i = next;
  }
  if (regions.length < 256) flush();
  return regions;
}

/** Select completed CONVERSATIONAL runs (assistant narration only) for
 * pointer externalization. This is the missing counterpart to tool externalization:
 * a long research discussion is assistant text, so the tool-only selector could
 * never shrink it and the request grew without bound.
 *
 * Safety rules, kept deliberately narrower than any summarizer:
 *  - only `assistant/message` events whose content is text/reasoning only (no tool calls);
 *  - never a user/human request, so constraints and corrections stay verbatim;
 *  - never a checkpoint or an origin-stone internal notice;
 *  - a run must break at any non-conversational event, and the recent tail is retained;
 *  - the card carries exact sequence locators, so nothing becomes unreachable.
 */
export function conversationalRegions(session, retain = 4, maxBytes = 32000, sizeOf = event => Buffer.byteLength(JSON.stringify(event)), options = {}) {
  const nodes = session.surface.nodes, regions = [];
  const minRun = Number.isSafeInteger(options.minRun) ? options.minRun : 1;
  const limit = Math.max(0, nodes.length - tailNodes(retain, options));
  const isProse = seq => {
    const e = session.eventAt(seq), content = e?.data?.message?.content;
    if (e?.type !== 'assistant/message' || !Array.isArray(content) || content.length === 0) return false;
    if (content.some(block => block.type === 'tool-call')) return false;
    return content.every(block => ['text', 'reasoning'].includes(block.type));
  };
  for (let i = 0; i < limit;) {
    if (!isProse(nodes[i])) { i++; continue; }
    let j = i;
    while (j < limit && isProse(nodes[j])) j++;
    if (j - i >= minRun) {
      // Chunk by CARD budget (maxBytes applies per card, not per request). The
      // previous version packed a whole run into one card, so a long discussion
      // produced a single enormous pointer and barely shrank the request.
      let chunkStart = i, chunkBytes = 0;
      for (let k = i; k < j; k++) {
        const size = sizeOf(session.eventAt(nodes[k]));
        if (k > chunkStart && chunkBytes + size > maxBytes) {
          regions.push({ kind: 'conversational', start: nodes[chunkStart], end: nodes[k - 1], seqs: nodes.slice(chunkStart, k) });
          chunkStart = k; chunkBytes = 0;
        }
        chunkBytes += size;
      }
      if (chunkStart < j) regions.push({ kind: 'conversational', start: nodes[chunkStart], end: nodes[j - 1], seqs: nodes.slice(chunkStart, j) });
    }
    i = Math.max(j, i + 1);
  }
  return regions;
}

/** Deterministic action ledger. No model gets to decide which actions happened.
 * A successful tool transport is not a successful task or external-state proof. */
export function prepareWorkingSummary(records, taskContext, requestSeq, maxBytes, { allowFailed = false } = {}) {
  const calls = new Map(), results = new Map();
  for (const {record:r, status} of records) {
    const meta = r.metadata;
    if (status !== 'verified' || r.status !== 'active' || !meta?.toolCallId) throw new Error('Working tool original is unavailable or not a tool record');
    const target = meta.eventType === 'tool/call' ? calls : meta.eventType === 'tool/result' ? results : null;
    if (!target || target.has(meta.toolCallId)) throw new Error('Ambiguous working tool coverage');
    target.set(meta.toolCallId,r);
  }
  if (!calls.size || calls.size !== results.size) throw new Error('Working tool coverage must be fully paired');
  const exactActions = [...calls].map(([callId,call]) => {
    const result = results.get(callId);
    if (!result || !allowFailed && (result.metadata.isError !== false || failedCommand(result.body))) throw new Error('Failed or unknown tool outcomes stay verbatim');
    const body = JSON.parse(call.body);
    if (!body.name || body.name === 'dsh_origin_stone') throw new Error('Internal or unnamed tool cannot enter the working ledger');
    const toolError=typeof result.metadata.isError==='boolean'?result.metadata.isError:null, exitCode=commandExit(result.body);
    const failed=toolError===true || exitCode!==null && exitCode!==0;
    return { callId, state: failed?'returned-error':toolError===null?'returned-unknown':'returned-outcome-unverified', call: {id:call.id,version:call.version,body:call.body},
      result: {id:result.id,version:result.version,toolError, ...(allowFailed?{exitCode}:{}),
        preview:excerpt(result.body,0,Math.min(160,result.body.length)),
        ...(allowFailed && (failed || toolError === null) ? {errorTail:excerpt(result.body,Math.max(0,result.body.length-640),result.body.length)} : {})} };
  });
  const repeatedFailures=allowFailed?[...new Set(exactActions.filter(x=>x.state==='returned-error').map(x=>x.call.body))]
    .map(body=>exactActions.filter(x=>x.call.body===body&&x.state==='returned-error').map(x=>x.callId)).filter(ids=>ids.length>1):[];
  const fixed = {kind:'origin-stone-working-tool-history',requestSeq,exactActions,
    boundary:'Exact past tool calls and partial returned text only. Tool return does not establish task success; omitted output remains unknown.',
    restore:'The original user request remains verbatim outside this block. These calls already returned: do not repeat them just to recover output. Use dsh_origin_stone read(id,version) or context_read for exact originals; verify current external state before any retry. No new authorization.',
    ...(allowFailed ? {failureBoundary:'Error tails are exact partial excerpts, not complete logs or a diagnosis. Null toolError/exitCode means unknown. Permission denial stays denied; do not repeat the same denied operation without a changed authorization. Use host virtual-file tools for ASAR virtual paths; shell paths require a real filesystem path.',
      repeatedFailures:repeatedFailures.map(callIds=>({callIds,instruction:'Repeated identical failed calls: inspect exact originals and change the cause before any retry. This advisory grants no permission and does not claim recovery.'}))} : {}),
    ...(taskContext.status === 'bound' ? {taskContext} : {})};
  const text = JSON.stringify(fixed);
  if (Buffer.byteLength(text)+16 > maxBytes) throw Object.assign(new Error('Exact working action ledger exceeds budget; original tools retained'),{code:'CONTEXT_WORKING_LEDGER_BUDGET'});
  const coverage = records.map(({record:r,status})=>({id:r.id,version:r.version,hash:r.hash,status}));
  const envelope = {...fixed,goals:[],decisions:[],validations:[],corrections:[],open:[],exactConstraints:[],segments:[],
    externalized:coverage.map(ref=>({...ref,reason:'working-tool-original',needsReread:true})),sourceIds:coverage.map(ref=>ref.id)};
  return {text,envelope,coverage,unknownOperations:[],mandatoryIds:[],taskContext};
}
