/** Also recognize persisted pre-marker routing reports without rewriting their history. */
export const isRuleValidationEvidence = record => record?.kind === 'E' && record.metadata?.sourceKind === 'rule-validator-v1';
export const hasOutcomeReview = record => record?.metadata?.outcomeReview?.status === 'approved' && record.metadata.checkedBy === 'authenticated-owner-review'
  || record?.metadata?.outcomeReview?.status === 'machine-observed' && record.metadata.checkedBy === 'evidence-maintainer-v1'
    && record.metadata.machineReview?.policy === 'observed-contract-output-v1';

/** Provenance follows canonical, versioned evidence; a retelling cannot wash a synthetic origin. */
export function evidenceProvenance(store, items, access) {
  const unavailable = () => new Error('Observation provenance is unavailable or exceeds bounded evidence traversal');
  if (!Array.isArray(items) || !items.length) throw unavailable();
  const visited = new Set(); let synthetic = false; let excluded = false;
  const walk = (item, depth = 0) => {
    if (!item?.record || depth > 40 || visited.size >= 4096) throw unavailable();
    // Re-read even root snapshots: previous verification does not preserve current ACL,
    // validity or version after revocation, expiry or a source correction.
    const current = store.read(item.record.id, access, { version: item.record.version });
    if (current?.status !== 'verified' || current.record.version !== item.record.version
      || current.record.hash !== item.record.hash) throw unavailable();
    const record = current.record, key = `${record.id}:${record.version}`;
    if (visited.has(key)) return;
    visited.add(key);
    const meta = record.metadata ?? {};
    if (record.mode !== 'real' || meta.synthetic === true || meta.syntheticExperiment === true || meta.countsAsRealExperience === false || isRuleValidationEvidence(record)) synthetic = true;
    if (meta.excludedFromIndependentSupport === true || ['delivery-check', 'outcome', 'quality-observation'].includes(meta.view) ||
      ['origin-stone-internal-audit', 'engine-outcome-v1', 'owner-quality-observation-v1'].includes(meta.sourceKind)) excluded = true;
    for (const ref of [...(record.sources ?? []), ...(record.dependencies ?? [])]) walk(store.read(ref.id, access, { version: ref.version }), depth + 1);
  };
  for (const item of items) walk(item);
  return synthetic ? 'synthetic' : excluded ? 'non-independent-audit' : 'real-observation';
}

/** Historical outcome labels are attestations, not a cache of current source provenance. */
export function outcomeSourceProvenance(store, item, access) {
  const refs = item?.record?.sources ?? [];
  if (!refs.length) return 'unavailable';
  const current = { read(id, caller, options) {
    const source = store.read(id, caller, options);
    return source?.status === 'verified' && source.record.version === options?.version ? source : null;
  } };
  try {
    return evidenceProvenance(current, refs.map(ref => current.read(ref.id, access, { version: ref.version })), access);
  } catch {
    // Missing, stale or over-budget sources cannot justify current benefit or automatic reuse.
    return 'unavailable';
  }
}
