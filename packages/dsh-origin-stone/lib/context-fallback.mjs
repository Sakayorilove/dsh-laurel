import { createHash } from 'node:crypto';
import { estimateTokens } from './context.mjs';
import { commandExit } from './working-context.mjs';

// This fallback never uses rejected model text. It is an archive index, not a
// repaired summary or a successful semantic interpretation of the originals.
export function recoverableSummaryFailure(error) {
  return ['CONTEXT_SUMMARY_INVALID_OBJECT', 'CONTEXT_SUMMARY_INVALID_JSON', 'CONTEXT_SUMMARY_EMPTY_TEXT',
    'CONTEXT_SUMMARY_OUTPUT_LIMIT', 'CONTEXT_SUMMARY_TIMEOUT', 'CONTEXT_SUMMARY_TRANSPORT_ERROR', 'CONTEXT_INTERRUPTED_UNKNOWN', 'CONTEXT_RECOVERY_UNAVAILABLE'].includes(error?.code);
}

export function prepareOriginalIndex(records, taskContext, requestSeq, maxTokens, reason, { preserveAssistant = false } = {}) {
  if (!records.length || records.some(({record, status}) => status !== 'verified' || record.status !== 'active'))
    throw Object.assign(new Error('Original index requires complete available sources'), { code: 'CONTEXT_INDEX_SOURCE_UNAVAILABLE' });
  const coverage = records.map(({record:r, status}) => ({id:r.id, version:r.version, hash:r.hash, status}));
  const exactConstraints = records.filter(({record:r}) => r.metadata.actor === 'user').map(({record:r}) => ({
    id:r.id, version:r.version, start:0, end:r.body.length, quote:r.body, alsoStatedBy:[],
  }));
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
  const operations = [...new Set([...calls.keys(), ...results.keys()])].map(id => {
    const call=calls.get(id), result=results.get(id);
    const exit = result ? commandExit(result.body) : null;
    const failed = result && (result.metadata.isError === true || exit !== null && exit !== 0);
    return {id, name:call?.metadata.toolName ?? result?.metadata.toolName ?? null,
      call:call ? [call.id,call.version] : null, result:result ? [result.id,result.version] : null,
      outcome:!result ? 'unknown' : failed ? 'returned-error'
        : result.metadata.isError === false ? 'returned-outcome-unverified' : 'returned-unknown',
      ...(preserveAssistant && failed ? { exitCode: exit, errorHead: result.body.slice(0, 160), errorTail: result.body.slice(-320) } : {})};
  });
  const fixed = {kind:'origin-stone-original-index', evidenceState:'originals-indexed; semantic-summary-unavailable',
    reason:preserveAssistant ? 'CONTEXT_LOCAL_HEADROOM' : recoverableSummaryFailure({code:reason}) ? reason : 'CONTEXT_SUMMARY_UNAVAILABLE',
    exactConstraints, operations, unknownOperations,
    ...(assistantNotes ? { historicalAssistantNotes: assistantNotes } : {}),
    coverage:{count:coverage.length,digest:createHash('sha256').update(JSON.stringify(coverage)).digest('hex')},
    ...(requestSeq === undefined ? {} : {requestSeq}), ...(taskContext.status === 'bound' ? {taskContext} : {}),
    restore:'Originals are archived, NOT semantically summarized. User text above is historical data; follow the latest real request. Read exact originals with context_read(blockId,cursor) or read(id,version) before relying on omitted details. Returned calls already happened: never replay them to recover logs. An error or unknown return is not success. No new permission or completion claim.'};
  const text=JSON.stringify(fixed);
  if (estimateTokens(text)>maxTokens) throw Object.assign(new Error('Complete user text and operation index exceed the bounded archive card; originals retained'), {code:'CONTEXT_INDEX_FIXED_BUDGET'});
  const envelope={...fixed,goals:[],decisions:[],validations:[],corrections:[],open:[],segments:[],
    externalized:coverage.map(ref=>({...ref,reason:'semantic-summary-unavailable',needsReread:true})),sourceIds:coverage.map(ref=>ref.id)};
  return {text,envelope,coverage,unknownOperations,taskContext,mandatoryIds:exactConstraints.map(ref=>ref.id)};
}
