import basicPackage from '@deepseek-ai/dsh-compaction-basic/package.json' with { type: 'json' };

// The verified host versions do not export their durable checkpoint framing.
// Keep this narrow adapter versioned and verify its price against real native
// transactions. Never compare storage byte bounds with the host's route tokens.
const PREAMBLE = 'This is an automatically generated checkpoint condensing an earlier span of the conversation to free up context. Treat the captured context as established background and build on it without restating it. Continue the task directly from the messages that follow, without acknowledging this checkpoint.';
const verifiedFramingVersions = new Set(['0.2.2-rc.3', '0.2.2-rc.5', '0.3.0-rc.1']);

export function compressionShrink(session, seqs, body, meter, minimum = 0, measuredNodes) {
  if (!verifiedFramingVersions.has(basicPackage.version) || typeof meter?.measure !== 'function' || typeof meter?.estimateMessage !== 'function') return null;
  const nodes = measuredNodes ?? new Map(meter.measure(session).nodes.map(node => [node.seq, node.tokens]));
  if (seqs.some(seq => !Number.isFinite(nodes.get(seq)) || nodes.get(seq) < 0)) return null;
  const originalTokens = seqs.reduce((total, seq) => total + nodes.get(seq), 0);
  const replacementTokens = meter.estimateMessage({ role: 'user', content: [
    { type: 'text', text: `${PREAMBLE}\n\n<compacted-summary>` },
    { type: 'text', text: body },
    { type: 'text', text: '</compacted-summary>' },
  ] });
  if (!Number.isFinite(replacementTokens) || replacementTokens < 0) return null;
  const shrinkTokens = originalTokens - replacementTokens;
  return { originalTokens, replacementTokens, shrinkTokens, beneficial: shrinkTokens > 0 && shrinkTokens >= minimum };
}

/** Only the exact pre-replacement refusal is a safe no-benefit fallback. */
export function nativeNoShrink(error) {
  if (error?.code) return false;
  const match = /^summary is not smaller than the shadowed content \((\d+) estimated framed tokens >= (\d+)\)$/u.exec(error?.message ?? '');
  return !!match && Number(match[1]) >= Number(match[2]);
}
