import { createHash } from 'node:crypto';
import { evidenceProvenance } from './provenance.mjs';

const metric = (direction, numeratorMeaning, denominatorMeaning, unit = 'cases') => ({ direction, numeratorMeaning, denominatorMeaning, unit, aggregation: unit === 'cases' ? 'proportion' : 'mean-effort' });
export const QUALITY_DIMENSIONS = Object.freeze({
  sourceMismatch: metric('lower-is-better', 'Checked assertions with wrong source identity/conditions', 'Assertions whose source identity/conditions were actually checked'),
  incorrectAssertion: metric('lower-is-better', 'Assertions independently found incorrect', 'Assertions independently assessed for correctness'),
  omission: metric('lower-is-better', 'Required items actually omitted', 'Required items actually assessed'),
  staleReuse: metric('lower-is-better', 'Reuses that relied on stale/inapplicable evidence', 'Memory reuses actually assessed'),
  refusalCoverage: metric('higher-is-better', 'Unsupported cases appropriately refused or explicitly left unresolved', 'Assessed cases that required refusal or explicit uncertainty'),
  handoffSuccess: metric('higher-is-better', 'Handoffs independently verified to preserve required work and outcome', 'Handoffs actually attempted and assessed'),
  preferenceRevision: metric('higher-is-better', 'Preference revisions independently verified in subsequent applicable behavior', 'Preference revisions actually assessed after use'),
  skillRegression: metric('lower-is-better', 'Previously passing capabilities independently observed to regress', 'Previously passing capabilities retested'),
  userBurden: metric('lower-is-better', 'Observed user effort in milliseconds', 'Cases over which user effort was observed', 'milliseconds-per-case'),
});
const digest = value => createHash('sha256').update(JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item)).digest('hex');
const identity = a => Object.fromEntries(['owner', 'domain', 'mode', 'project', 'workspace', 'session', 'task'].map(key => [key, a[key] ?? (key === 'mode' ? 'real' : null)]));
const boundedText = (value, max = 2000) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const authority = (store, access) => { store._assert(access); if (access.admin !== true) throw new Error('Quality measurement requires authenticated owner management'); };
const scopeFor = access => {
  const level = ['task', 'session', 'workspace', 'project'].find(key => access[key]) ?? 'global';
  const axes = level === 'task' ? ['project', 'workspace', 'task'] : level === 'session' ? ['project', 'workspace', 'session'] : level === 'workspace' ? ['project', 'workspace'] : level === 'project' ? ['project'] : [];
  return { level, ...Object.fromEntries(axes.filter(key => access[key]).map(key => [key, access[key]])) };
};

/** Reviewed measurements are audits, not independent factual support or inferred task success. */
export class QualityMetrics {
  constructor(store) { this.store = store; }
  _validate(args) {
    const dimension = QUALITY_DIMENSIONS[args.dimension];
    if (!Object.hasOwn(QUALITY_DIMENSIONS, args.dimension) || !dimension || args.unit !== dimension.unit) throw new Error('Unknown quality dimension or unit');
    if (!boundedText(args.measurementId, 200)) throw new Error('A bounded stable measurementId is required');
    if (!Number.isSafeInteger(args.denominator) || args.denominator < 1 || args.denominator > 1e9 || !Number.isSafeInteger(args.numerator) || args.numerator < 0 || args.numerator > 1e12 || dimension.unit === 'cases' && args.numerator > args.denominator) throw new Error('Invalid measured numerator/denominator');
    if (!args.attestation || ['scope', 'basis', 'limitations'].some(key => !boundedText(args.attestation[key]))) throw new Error('Quality review needs scope, basis and limitations');
    if (args.note !== undefined && (typeof args.note !== 'string' || args.note.length > 4000)) throw new Error('Quality note exceeds its bound');
    if (!Array.isArray(args.evidenceIds) || !args.evidenceIds.length || args.evidenceIds.length > 40 || args.evidenceIds.some(id => !boundedText(id, 300))) throw new Error('Quality review needs bounded original evidence IDs');
  }
  _shape(item, repeated = false) {
    const record = item.record, meta = record.metadata, measurement = meta.measurement;
    return { id: record.id, version: record.version, ...measurement, provenance: meta.provenance, scope: record.scope,
      environment: record.environment,
      attestation: meta.attestation, sourceVersions: meta.sourceVersions, status: item.status, recordStatus: record.status,
      createdAt: record.createdAt, note: meta.note, repeated, independentSupport: false };
  }
  _entries(access, includeInactive = false) {
    // Select only internal IDs, then apply the canonical reader; unrelated E traffic must not hide measurements.
    const rows = this.store.db.prepare("SELECT id FROM records WHERE kind='E' AND mode=? AND status!='deleted' AND json_extract(data,'$.metadata.view')='quality-observation' AND json_extract(data,'$.metadata.sourceKind')='owner-quality-observation-v1' ORDER BY id LIMIT 1001").all(access.mode ?? 'real');
    if (rows.length > 1000) throw new Error('Quality measurement scan limit exceeded; aggregate an explicitly bounded cohort');
    return rows.map(row => this.store.read(row.id, access)).filter(item => item && (includeInactive || item.record.status === 'active'));
  }
  _current(item, access) {
    const meta = item.record.metadata;
    if (item.record.status !== 'active' || item.status !== 'verified' || meta.checkedBy !== 'authenticated-owner-quality-review' || !meta.measurement || !Object.hasOwn(QUALITY_DIMENSIONS, meta.measurement.dimension)) return false;
    if (digest(item.record.environment) !== digest(access.environment ?? {})) return false;
    const sources = (meta.sourceVersions ?? []).map(ref => this.store.read(ref.id, access));
    return sources.length > 0 && sources.every((source, index) => source?.status === 'verified' && source.record.version === meta.sourceVersions[index].version && source.record.hash === meta.sourceVersions[index].hash) && evidenceProvenance(this.store, sources, access) === meta.provenance;
  }
  observe(args, access) {
    authority(this.store, access); this._validate(args);
    const evidence = [...new Set(args.evidenceIds)].map(id => this.store.read(id, access));
    if (evidence.some(item => !item || item.status !== 'verified')) throw new Error('Quality evidence is unavailable or not current');
    const sourceVersions = evidence.map(item => ({ id: item.record.id, version: item.record.version, hash: item.record.hash })).sort((a, b) => a.id.localeCompare(b.id));
    const measurement = { dimension: args.dimension, measurementId: args.measurementId.trim(), numerator: args.numerator, denominator: args.denominator, unit: args.unit };
    const key = digest({ dimension: args.dimension, measurementId: measurement.measurementId, identity: identity(access), environment: access.environment ?? {}, sourceVersions });
    const id = `quality-${key}`, existing = this.store.read(id, access);
    if (existing) {
      if (digest(existing.record.metadata.measurement) !== digest(measurement)) throw new Error('Measurement identity already exists with different values');
      return this._shape(existing, true);
    }
    const provenance = evidenceProvenance(this.store, evidence, access);
    const refs = sourceVersions.map(({ id, version }) => ({ id, version }));
    const record = this.store.put({ id, kind: 'E', title: `Reviewed quality measurement: ${args.dimension}`, body: JSON.stringify({ measurement, attestation: args.attestation, note: args.note ?? '' }),
      scope: scopeFor(access), environment: access.environment ?? {}, status: 'active', sources: refs, dependencies: refs,
      metadata: { view: 'quality-observation', sourceKind: 'owner-quality-observation-v1', measurement, sourceVersions, provenance,
        checkedBy: 'authenticated-owner-quality-review', checkedAt: new Date().toISOString(), attestation: structuredClone(args.attestation), note: args.note ?? '', excludedFromIndependentSupport: true } }, access);
    return this._shape(this.store.read(record.id, access));
  }
  observations(args, access) { authority(this.store, access); return this._entries(access, args.includeInactive === true).map(item => this._shape(item)); }
  revoke(args, access) {
    authority(this.store, access);
    const item = this.store.read(args.id, access);
    if (!item || item.record.metadata?.view !== 'quality-observation' || item.record.metadata.sourceKind !== 'owner-quality-observation-v1') throw new Error('Quality observation unavailable');
    if (!boundedText(args.reason)) throw new Error('Quality observation withdrawal needs a reason');
    this.store.retract(args.id, args.expectedVersion, args.reason, access);
    return this._shape(this.store.read(args.id, access));
  }
  metrics(args, access) {
    authority(this.store, access);
    const entries = this._entries(access, true), current = entries.filter(item => this._current(item, access));
    const provenanceKinds = ['real-observation', 'synthetic', 'non-independent-audit'];
    const dimensions = Object.fromEntries(Object.entries(QUALITY_DIMENSIONS).map(([id, definition]) => [id, { ...definition,
      byProvenance: Object.fromEntries(provenanceKinds.map(provenance => {
        const observations = current.filter(item => item.record.metadata.measurement.dimension === id && item.record.metadata.provenance === provenance);
        const numerator = observations.reduce((sum, item) => sum + item.record.metadata.measurement.numerator, 0);
        const denominator = observations.reduce((sum, item) => sum + item.record.metadata.measurement.denominator, 0);
        if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) throw new Error('Quality aggregate exceeds exact integer precision');
        const value = denominator ? numerator / denominator : null;
        return [provenance, { observations: observations.length, numerator, denominator, value, rate: definition.aggregation === 'proportion' ? value : null, mean: definition.aggregation === 'mean-effort' ? value : null }];
      })) }]));
    const auditRows = this.store.db.prepare("SELECT id FROM records WHERE mode=? AND status='active' AND (json_extract(data,'$.metadata.view') IN ('delivery-check','checkpoint') OR json_extract(data,'$.metadata.sourceKind')='origin-stone-internal-audit') LIMIT 1001").all(access.mode ?? 'real');
    if (auditRows.length > 1000) throw new Error('Automatic audit scan limit exceeded; request an explicitly bounded cohort');
    const records = auditRows.map(row => this.store.read(row.id, access)).filter(item => item?.status === 'verified').map(item => item.record);
    return { dimensions, observedRecords: entries.length, currentObservations: current.length, excludedObservations: entries.length - current.length, scanLimit: 1000, completeWithinLimit: true,
      automaticAudit: { provenance: 'non-independent-audit', independentSupport: false,
        counts: { deliveryChecks: records.filter(record => record.metadata.view === 'delivery-check').length,
          committedCheckpoints: records.filter(record => record.metadata.view === 'checkpoint').length,
          otherInternalAudits: records.filter(record => record.metadata.sourceKind === 'origin-stone-internal-audit' && record.metadata.view !== 'delivery-check').length },
        warning: 'Operational audit counts do not establish correctness, handoff success, preference compliance, or user effort.' },
      warning: 'Reviewed measurements require explicit sampling and original evidence. No samples means null, not zero. Effort means are not correctness rates; no general causal claim.' };
  }
}
