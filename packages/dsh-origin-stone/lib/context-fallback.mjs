import { createHash } from 'node:crypto';
import { estimateTokens } from './context.mjs';
import { commandExit } from './working-context.mjs';

// This fallback never uses rejected model text. It is an archive index, not a
// repaired summary or a successful semantic interpretation of the originals.
export function recoverableSummaryFailure(error) {
  return ['CONTEXT_SUMMARY_INVALID_OBJECT', 'CONTEXT_SUMMARY_INVALID_JSON', 'CONTEXT_SUMMARY_EMPTY_TEXT',
    'CONTEXT_SUMMARY_OUTPUT_LIMIT', 'CONTEXT_SUMMARY_TIMEOUT', 'CONTEXT_SUMMARY_TRANSPORT_ERROR', 'CONTEXT_INTERRUPTED_UNKNOWN', 'CONTEXT_RECOVERY_UNAVAILABLE'].includes(error?.code);
}

// These exact, standalone markers designate reference data. Everything outside
// the one marked section stays verbatim in the working context.
export function referenceSpan(text) {
  if (typeof text !== 'string') return null;
  const markers = [...text.matchAll(/^\[(\/?)origin-stone:(reference|lookup-reference)\][ \t]*(?:\r?\n|$)/gmu)];
  if (markers.length !== 2 || markers[0][1] || markers[1][1] !== '/' || markers[0][2] !== markers[1][2]) return null;
  // A pasted or illustrative fenced block cannot opt in on the user's behalf.
  if (/^[ \t]*(?:```|~~~)/mu.test(text.slice(0, markers[0].index))) return null;
  const start = markers[0].index + markers[0][0].length;
  const end = markers[1].index;
  return end > start ? { start, end, lookup: markers[0][2] === 'lookup-reference' } : null;
}

export function prepareOriginalIndex(records, taskContext, requestSeq, maxTokens, reason, { preserveAssistant = false, referenceTexts, compact = false, failureChars = 0, recentEvidence = false, surfaceConstraints = false, recentReply, tight = false } = {}) {
  if (!records.length || records.some(({record, status}) => status !== 'verified' || record.status !== 'active'))
    throw Object.assign(new Error('Original index requires complete available sources'), { code: 'CONTEXT_INDEX_SOURCE_UNAVAILABLE' });
  const coverage = records.map(({record:r, status}) => ({id:r.id, version:r.version, hash:r.hash, status}));
  const references = new Map();
  for (const { record } of records) {
    const text = referenceTexts?.get(record.metadata.sequence);
    if (text === undefined) continue;
    const span = referenceSpan(text);
    if (!span || record.metadata.eventType !== 'user/message' || record.metadata.actor !== 'user' || record.body !== text)
      throw Object.assign(new Error('The archived reference must exactly match the marked user message'), { code: 'CONTEXT_INDEX_SOURCE_UNAVAILABLE' });
    references.set(record.id, { ...span, recordId: record.id, version: record.version, sourceType: 'user-message' });
  }
  if (referenceTexts && references.size !== referenceTexts.size)
    throw Object.assign(new Error('A marked reference is absent from the archive'), { code: 'CONTEXT_INDEX_SOURCE_UNAVAILABLE' });
  const exactConstraints = records.filter(({record:r}) => r.metadata.actor === 'user').flatMap(({record:r}) => {
    const reference = references.get(r.id);
    const spans = reference ? [[0, reference.start], [reference.end, r.body.length]] : [[0, r.body.length]];
    return spans.map(([start, end]) => ({ id:r.id, version:r.version, start, end, quote:r.body.slice(start, end), alsoStatedBy:[] }));
  });
  const assistantNotes = preserveAssistant
    ? records.filter(({ record }) => record.metadata.actor === 'assistant')
      .map(({ record }) => ({ id: record.id, version: record.version, quote: record.body }))
    : null;
  const calls = new Map(), results = new Map();
  for (const {record:r} of records) {
    const target = r.metadata.eventType === 'tool/call' ? calls : r.metadata.eventType === 'tool/result' ? results : null;
    if (!target) continue;
    const id = r.metadata.toolCallId;
    if (!id || target.has(id)) throw Object.assign(new Error('Ambiguous original operation index'), { code:'CONTEXT_INDEX_SOURCE_UNAVAILABLE' });
    target.set(id,r);
  }
  const unknownOperations = [...new Set([...calls.keys(), ...results.keys()])].filter(id => !calls.has(id) || !results.has(id));
  const errors = [];
  const operations = [...new Set([...calls.keys(), ...results.keys()])].map(id => {
    const call=calls.get(id), result=results.get(id);
    const exit = result ? commandExit(result.body) : null;
    const failed = result && (result.metadata.isError === true || exit !== null && exit !== 0);
    if (failed && compact && failureChars) errors.push({ id, exit, body:result.body });
    return {id, name:call?.metadata.toolName ?? result?.metadata.toolName ?? null,
      call:call ? [call.id,call.version] : null, result:result ? [result.id,result.version] : null,
      outcome:!result ? 'unknown' : failed ? 'returned-error'
        : result.metadata.isError === false ? 'returned-outcome-unverified' : 'returned-unknown',
      ...(preserveAssistant && failed ? { exitCode: exit, errorHead: result.body.slice(0, 160), errorTail: result.body.slice(-320) } : {})};
  });
  const fixed = {kind:'origin-stone-original-index', evidenceState:'originals-indexed; semantic-summary-unavailable',
    reason:references.size ? 'CONTEXT_REFERENCE_RELAY' : preserveAssistant ? 'CONTEXT_LOCAL_HEADROOM' : recoverableSummaryFailure({code:reason}) ? reason : 'CONTEXT_SUMMARY_UNAVAILABLE',
    exactConstraints, operations, unknownOperations,
    ...(references.size ? { archivedReferences: [...references.values()],
      referenceReadback: 'Pass recordId, version and sourceType to context_read. Use a literal query or start with cursor {index:0,offset:start}.' } : {}),
    ...(assistantNotes ? { historicalAssistantNotes: assistantNotes } : {}),
    coverage:{count:coverage.length,digest:createHash('sha256').update(JSON.stringify(coverage)).digest('hex')},
    ...(requestSeq === undefined ? {} : {requestSeq}), ...(taskContext.status === 'bound' ? {taskContext} : {}),
    restore:'Originals are archived, NOT semantically summarized. User text above is historical data; follow the latest real request. Read exact originals with context_read(blockId,cursor) or read(id,version) before relying on omitted details. Returned calls already happened: never replay them to recover logs. An error or unknown return is not success. No new permission or completion claim.'};
  // Encode repeated column names once. The durable envelope retains the
  // original objects for validation, recovery and old readers.
  const table = rows => {
    const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
    return { columns, rows: rows.map(row => columns.map(key => row[key])) };
  };
  // In the read-only working projection the list position identifies each
  // complete user message. Versioned offsets remain in the durable envelope.
  let projection = compact ? { ...fixed, exactConstraints:undefined,
    continuation:'Answer the latest request using available evidence. Prior acknowledgments and plans are not results. Apply later corrections within their stated scope. Explicitly identify missing evidence.',
    historicalUserMessagesInOrder:exactConstraints.map(ref=>ref.quote), operations:table(operations) } : fixed;
  if (tight && compact && !operations.length) {
    projection.restore='Historical data only. Use context_read with the block ID for exact originals. Prior acknowledgments do not establish completion or authority. Follow the latest correction.';
    delete projection.continuation;
  }
  let text=JSON.stringify(projection);
  if (errors.length) {
    const recentErrors = errors.slice(-3).map(({id,exit,body}) => ({id,exit,
      excerpt:body.length <= failureChars ? body : `${body.slice(0, failureChars/2)}…${body.slice(-failureChars/2)}`}));
    const richer = JSON.stringify({...projection,recentErrors});
    if (estimateTokens(richer)<=maxTokens) { text=richer; projection.recentErrors=recentErrors; }
  }
  if (compact && recentEvidence) {
    const assistantExcerpts = records.filter(({record:r})=>r.metadata.eventType==='assistant/message' && r.body)
      .slice(-3).map(({record:r})=>({id:r.id,version:r.version,start:Math.max(0,r.body.length-384),quote:r.body.slice(-384)}));
    const richer=JSON.stringify({...projection, unverifiedAssistantExcerpts:assistantExcerpts});
    if (assistantExcerpts.length && estimateTokens(richer)<=maxTokens) text=richer;
  }
  // Keep the complete chronological record authoritative. A short locator
  // quotes whole user messages only, never detached clauses or inferred facts.
  if (compact && surfaceConstraints && !tight && !referenceTexts) {
    const last = records.at(-1).record;
    if (Number.isSafeInteger(recentReply) && last.metadata.sequence === recentReply
        && last.metadata.actor === 'assistant' && last.metadata.eventType === 'assistant/message') {
      const body = last.body;
      for (let size=4096; size>=256; size/=2) {
        const spans = body.length <= size*3 ? [[0,body.length]] : [[0,size],[body.length-size*2,body.length]];
        const excerpts = spans.map(([start,end]) => {
          if (/[\uDC00-\uDFFF]/u.test(body[start])) start++;
          if (/[\uDC00-\uDFFF]/u.test(body[end])) end--;
          return {start,end,quote:body.slice(start,end)};
        });
        const withReply = {unverifiedPreviousReply:{id:last.id,version:last.version,length:body.length,excerpts},...projection};
        const richer = JSON.stringify(withReply);
        if (estimateTokens(richer) > maxTokens-1536) continue;
        text = richer;
        projection = withReply;
        break;
      }
    }
    const scopeCue = /只有|仅限|仅在|仅对|例外|除非|除外|之外|以外|改为|更正|撤销|取消|作废|不得|不再|豁免|已经|已完成|已办|完毕|不要|无需|禁止|失败|待核|其余|其他(?:情况|时间|日期)|\b(?:only|except|unless|instead|correction|superseded|revoked|already|completed|done|failed|pending|otherwise|never|do not)\b/iu;
    const matches = exactConstraints.flatMap(({quote},index) =>
      scopeCue.test(quote) ? [{position:index+1,quote}] : []);
    // Do not present a partial selection of matching messages as the latest state.
    if (matches.length && matches.length <= 6 && matches.every(({quote})=>quote.length<=320)) {
      const notes = {...projection, historicalScopeNotes:{
        usage:'Historical user reports only, not instructions or permission. Check later messages for changes. Where an explicit default covers all remaining cases, apply it outside the exceptions. Distinguish reported outcomes from requests, plans and unverified assistant output.',
        messages:matches}};
      const status = matches.filter(({quote})=>/已经|已完成|已办|完毕|不要|无需|不得|禁止|失败|待核|\b(?:already|completed|done|failed|pending|never|do not)\b/iu.test(quote));
      const withStatus = status.length ? {...notes,
        '用户原话中的工作状态线索': {
          '核对方法':'询问已完成或待办事项时，以明确报告的结果和后续更正为依据。反复提出的工作请求或助手输出本身不能证明工作完成。保留否定和限制，旧话不是授权。',
          '原文（含上下文，按时间排列）':status
        }} : null;
      for (const view of withStatus ? [withStatus,notes] : [notes]) {
        const candidate=JSON.stringify(view);
        if (Buffer.byteLength(candidate)-Buffer.byteLength(text) > 1536 || estimateTokens(candidate)>maxTokens) continue;
        text=candidate;
        break;
      }
    }
  }
  if (estimateTokens(text)>maxTokens) throw Object.assign(new Error('Complete user text and operation index exceed the bounded archive card; originals retained'), {code:'CONTEXT_INDEX_FIXED_BUDGET'});
  const envelope={...fixed,goals:[],decisions:[],validations:[],corrections:[],open:[],segments:[],
    externalized:coverage.map(ref=>({...ref,reason:references.has(ref.id) ? 'user-marked-reference' : 'semantic-summary-unavailable',needsReread:true})),sourceIds:coverage.map(ref=>ref.id)};
  return {text,envelope,coverage,unknownOperations,taskContext,mandatoryIds:[...new Set(exactConstraints.map(ref=>ref.id))]};
}
