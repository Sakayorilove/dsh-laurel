import { estimateRequest } from './request-budget.mjs';

const nativeCoverage = new WeakMap();

function checkpointCoverage(session) {
  let state = nativeCoverage.get(session);
  if (!state || state.nextSeq > session.seq) {
    state = { nextSeq: 0, entries: new Map() };
    nativeCoverage.set(session, state);
  }
  for (; state.nextSeq < session.seq; state.nextSeq++) {
    const event = session.eventAt(state.nextSeq);
    if (event?.type === 'compaction/summary') state.entries.set(event.data.compactionId, event.data.shadowedSeqs);
  }
  return state.entries;
}

/** Transient native-log expansion. No original text, tokenization input or prompt is persisted. */
export function compareContext(session, options, meter, llm, mode = 'managed') {
  const afterTokens = estimateRequest(options, meter, llm);
  const unavailable = reason => ({ afterTokens, beforeTokens: null, reducedTokens: null, baseline: 'same-requests-without-native-compaction', reason, estimator: 'host-compatible-heuristic' });
  if (mode !== 'managed') return unavailable('external-projection-unobserved');
  const messages = options.messages ?? [];
  if (!messages.some(message => message.source?.kind === 'compact-checkpoint')) return { afterTokens, beforeTokens: afterTokens,
    reducedTokens: 0, baseline: 'same-requests-without-native-compaction', reason: 'no-native-checkpoint', estimator: 'host-compatible-heuristic' };
  if (typeof session?.deriveEventMessage !== 'function' || typeof session.eventAt !== 'function') return unavailable('native-history-unavailable');
  const entries = checkpointCoverage(session);
  let visited = 0;
  const originals = new Set();
  function expand(message, chain = new Set()) {
    if (++visited > 100000) throw new Error('comparison-work-limit');
    if (message.source?.kind !== 'compact-checkpoint') return [message];
    const id = message.source.compactionId, seqs = entries.get(id);
    if (!Array.isArray(seqs) || chain.has(id)) throw new Error('native-coverage-unavailable');
    const next = new Set(chain).add(id);
    return seqs.flatMap(seq => {
      const event = session.eventAt(seq);
      if (!event) throw new Error('native-coverage-unavailable');
      const original = session.deriveEventMessage(event);
      if (!original) return [];
      if (original.source?.kind !== 'compact-checkpoint') {
        if (originals.has(seq)) throw new Error('native-coverage-overlap');
        originals.add(seq);
      }
      return expand(original, next);
    });
  }
  try {
    const beforeTokens = estimateRequest({ ...options, messages: messages.flatMap(message => expand(message)) }, meter, llm);
    return { beforeTokens, afterTokens, reducedTokens: beforeTokens - afterTokens,
      baseline: 'same-requests-without-native-compaction', reason: 'native-originals-expanded', estimator: 'host-compatible-heuristic' };
  } catch (error) { return unavailable(error.message); }
}
