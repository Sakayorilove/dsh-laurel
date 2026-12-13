import { assertMemoryCandidate } from './memory-contract.mjs';
import { ReviewAttention, proposalIdentity } from './review-attention.mjs';
import { VERSION } from './version.mjs';
import { createHash } from 'node:crypto';
import { StoneStore } from './store.mjs';
import { WorkModeService } from './work-modes.mjs';
import { ProblemEpisodeService } from './problem-episodes.mjs';
import { ManagedSkillRegistry } from './managed-skills.mjs';
import { accessFor } from './adapter.mjs';
import { UsageLedger } from './usage-ledger.mjs';
import { ContextAccounting } from './context-accounting.mjs';
import { ActivityMonitor, activityResult } from './activity.mjs';
import { ArchiveCoverage } from './archive-coverage.mjs';
import { PrivacyVault } from './privacy-vault.mjs';
import { CaptureProcessing, captureEventTypes } from './capture-processing.mjs';
import { architectureTopology } from './architecture.mjs';
import { TaskService } from './tasks.mjs';
import { TaskBindings } from './task-binding.mjs';
import { ContextService, estimateTokens } from './context.mjs';
import { recallCandidates, fitRecallProjection, recallApplicability } from './recall.mjs';
import { normalizeScopedSearch, normalizeSearchQueries, scopedArchiveRecall } from './scoped-recall.mjs';
import { LearningService } from './learning.mjs';
import { MemoryMaintenance, isInternalMemory } from './memory-maintenance.mjs';
import { MemoryBundles } from './memory-bundles.mjs';
import { MemoryConsolidation } from './memory-consolidation.mjs';
import { MemoryRules } from './memory-rules.mjs';
import { selectMethods } from './selection.mjs';
import { ExperienceViews } from './views.mjs';
import { createLiveTrialRuntime } from './experiment-runtime.mjs';
import { OPERATIONS } from './protocol.mjs';
import { contextControl } from './context-control.mjs';
import { RecallUsage, recordRecallUsage } from './curation-usage.mjs';
import { Curation } from './curation.mjs';
import { CurationBatch } from './curation-batch.mjs';
import { FingerprintIndex } from './fingerprint-index.mjs';
import { isRuleValidationEvidence } from './provenance.mjs';
import { AutomaticMemory, isMaintenanceControl, isLocalExceptionText } from './automatic-memory.mjs';
import { MemoryScheduler } from './memory-scheduler.mjs';
import { KnowledgeOrganization } from './knowledge-organization.mjs';
import { FUNCTIONAL_KEYS, functionalDefaults, patchFunctionalSettings, functionalSchema } from './functional-settings.mjs';

export { VERSION } from './version.mjs';
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clone = value => JSON.parse(JSON.stringify(value));
const visibleEvents = new Set(['user/message', 'assistant/message', 'tool/call', 'tool/result']);
const defaultSettings = Object.freeze({ paused: false, captureEnabled: true, recallEnabled: true, maintenanceEnabled: true, maxContextTokens: 3000, contextMode: 'managed', contextEpoch: 0,
  aiProvider: '', aiModel: '', aiReviewEnabled: true, workModesEnabled: true, contextualRecallEnabled: true,
  experienceLearningEnabled: true, skillGenerationEnabled: true, skillAutoActivate: true,
  resultReductionEnabled: true, cachedPreparationEnabled: true });
const forbiddenMetadata = ['admissionKey', 'checkedBy', 'checkedAt', 'verification', 'validation', 'explicitConvention', 'activationBlocked', 'invalidatedBy', 'measurement', 'machineReview', 'outcomeReview', 'organized', 'memoryPriority', 'role', 'workMode'];

function archiveScope(access) {
  if (access.project) return { level: 'project', project: access.project };
  throw new Error('An explicit project identity is required');
}
function assertAdmin(access) { if (access.admin !== true) throw new Error('This action requires the authenticated owner management interface'); }
function checkSignal(args) { args?.signal?.throwIfAborted(); }
function scrubProposal(input, access) {
  const next = clone(input);
  if (typeof next.id === 'string' && /^(?:origin-stone-settings$|event-|mem-|checkpoint-|context-block-|outcome-|quality-|maintenance-|problem-episode-|managed-skill-|work-mode-|personal-convention-|memory-(?:candidate|patch|decision|map|watermark)-)/.test(next.id)) throw new Error('This record identity is reserved for a trusted internal service');
  if (isMaintenanceControl(next) || ['problem-episode', 'managed-skill', 'work-mode', 'work-mode-binding', 'settings', 'task', 'checkpoint', 'context-block', 'outcome', 'processing-rule', 'evaluation-report', 'evaluation-suite', 'quality-observation', 'memory-job'].includes(next.metadata?.view)
    || ['owner-quality-observation-v1', 'memory-maintenance-v1'].includes(next.metadata?.sourceKind)) throw new Error('Use the dedicated service for internal records');
  next.status = 'candidate'; next.mode = access.mode ?? 'real';
  next.scope ??= archiveScope(access);
  next.metadata ??= {};
  for (const key of forbiddenMetadata) delete next.metadata[key];
  next.metadata.proposedBy = access.admin ? 'owner-management' : 'model-tool';
  if (next.kind === 'E') {
    delete next.metadata.origin; delete next.metadata.actor;
    next.metadata.sourceKind = 'unverified-proposal';
  }
  return next;
}

/** Host-neutral facade. ACL context always comes from the trusted caller, not JSON tool arguments. */
export class StoneEngine {
  constructor(options) {
    // A tier-owned key carries no schema default, so a host that resolved the schema may
    // still hand the key over explicitly set to `undefined`. Dropping those keeps the
    // tier bundle resolved by `functionalDefaults` authoritative instead of overwritten
    // by an empty value.
    const deployment = Object.fromEntries(Object.entries(options ?? {}).filter(([, value]) => value !== undefined));
    this.config = { ...defaultSettings, ...functionalDefaults(deployment), ...deployment };
    this.deploymentSettings = { ...this.config };
    this.store = new StoneStore(options);
    this.projects = this.store.projects;
    this.archive = new ArchiveCoverage(this.store, options);
    this.privacy = new PrivacyVault({ root: this.store.root, koffiDir: options.koffiDir ?? null });
    this.usageLedger = new UsageLedger(this.store);
    this.contextAccounting = new ContextAccounting(this.store, this.usageLedger);
    this.usageLedger.pricing = this.contextAccounting;
    this.activity = new ActivityMonitor();
    this.tasks = new TaskService(this.store);
    this.bindings = new TaskBindings(this.store);
    this.contexts = new ContextService(this.store, { maxTokens: options.maxContextTokens ?? 3000,
      outputReserve: options.outputReserve ?? 4096, safetyReserve: options.safetyReserve ?? 2048 });
    this.recallUsage = new RecallUsage(this.store);
    this.curation = new Curation(this.store, this.recallUsage);
    this.curationBatch = new CurationBatch(this);
    this.fingerprints = new FingerprintIndex(this.store);
    // The automatic pack is the other recall surface besides model search; it records
    // usage through the same table so both channels are counted in one place.
    this.learning = new LearningService(this.store);
    this.rules = new MemoryRules(this.store);
    this.views = new ExperienceViews(this);
    this.memory = new MemoryMaintenance(this);
    this.memoryBundles = new MemoryBundles(this);
    this.memoryConsolidation = new MemoryConsolidation(this);
    this.automaticMemory = new AutomaticMemory(this);
    this.memoryScheduler = new MemoryScheduler(this, this.config);
    this.organization = new KnowledgeOrganization(this);
    this.contexts.organization = this.organization;
    this.workModes = new WorkModeService(this.store, { candidateLimit: options.workModeCandidateLimit ?? 40, maxPages: options.workModeMaxPages ?? 4 });
    this.contexts.workModes = this.workModes;
    this.episodes = new ProblemEpisodeService(this);
    this.captureProcessing = new CaptureProcessing(this);
    this.skills = new ManagedSkillRegistry(this);
    this.reviews = new ReviewAttention(this);
    this.runtime = null;
    this.costs = { operations: 0, elapsedMs: 0, capturedBytes: 0, injectedEstimatedTokens: 0 };
    this.contextByScope = new Map();
    // Rehydrate through the canonical reader, including provenance checks.
    this.applyFunctionalSettings(this.settings({}, { owner: this.store.owner, domain: this.store.domain, mode: 'real', admin: true }));
  }

  applyFunctionalSettings(values) {
    for (const key of FUNCTIONAL_KEYS) if (values[key] !== undefined) this.config[key] = values[key];
    if (this.contexts) Object.assign(this.contexts.config, { maxTokens: values.maxContextTokens, outputReserve: values.outputReserve, safetyReserve: values.safetyReserve });
  }

  /** Bind executable/model capabilities from the trusted host, never from tool JSON. */
  setRuntime(runtime) {
    this.runtime = runtime;
    if (runtime?.trials && this.learning.setRuntime) this.learning.setRuntime(runtime.trials);
    return this;
  }

  resolveAccess(access) { return this.bindings.resolve(access); }

  /** Semantic extraction proposes source-pinned records; it cannot activate them. */
  extract(args, access, agent) {
    return this.activity.run('extract', 'candidates', access, () => this._extract(args, access, agent), result => ({
      ...activityResult(result), count: result.candidates.length, unit: '条', detail: activityResult(result).status === 'succeeded' ? 'candidate-only' : 'review-required',
      metrics: [{ label: '原文', value: args.records.length, unit: '条' }, { label: '候选', value: result.candidates.length, unit: '条' }],
    }));
  }

  async _extract(args, access, agent, receiptKey) {
    args.signal?.throwIfAborted();
    if (typeof this.runtime?.proposeMemories !== 'function') throw new Error('Semantic extraction requires the connected host model runtime');
    if (!Array.isArray(args.records) || !args.records.length || args.records.length > 30) throw new Error('Extraction requires 1–30 explicit source records');
    const originals = args.records.map(value => this.store.read(typeof value === 'string' ? value : value.record?.id ?? value.id, access));
    if (originals.some(item => !item || item.record.kind !== 'E' || item.status !== 'verified')) throw new Error('Extraction source is missing or requires review');
    const sourceMap = new Map(originals.map(item => [item.record.id, item.record]));
    const result = await this.runtime.proposeMemories({ records: originals.map(item => item.record), eventType: args.eventType, signal: args.signal }, agent);
    args.signal?.throwIfAborted();
    if (!result || !Array.isArray(result.proposals) || result.proposals.length > 20) throw new Error('Invalid host extraction response');
    const prepared = result.proposals.map(input => {
      if (!input || !['CLAIM', 'METHOD', 'FLOW'].includes(input.kind) || !Array.isArray(input.sources) || !input.sources.length) throw new Error('Extraction must return a sourced candidate kind');
      for (const reference of input.sources) {
        const original = sourceMap.get(reference.id);
        if (!original || reference.version !== original.version || typeof reference.quote !== 'string' || !reference.quote.trim() || !original.body.includes(reference.quote)) throw new Error('Extraction introduced a mismatched source or quote');
        const current = this.store.read(original.id, access);
        if (!current || current.record.version !== original.version || current.record.hash !== original.hash || current.status !== 'verified') throw new Error('Extraction sources changed during inference; discard the late result');
      }
      const sourceRecords = input.sources.map(ref => sourceMap.get(ref.id)).sort((a, b) => Date.parse(b.times.event) - Date.parse(a.times.event));
      const latest = sourceRecords[0];
      assertMemoryCandidate(input, access, sourceRecords);
      const exception = input.metadata?.eventType === 'exception' || (result.events ?? []).some(event => event.type === 'exception' && event.sourceIds?.some(id => input.sources.some(ref => ref.id === id)))
        || sourceRecords.some(record => isLocalExceptionText(record.body));
      if (exception && sourceRecords.some(record => record.metadata.session !== access.session)) return null;
      const local = exception ? { level: access.task ? 'task' : 'session', project: access.project, workspace: access.workspace,
        ...(access.task ? { task: access.task } : { session: access.session }) } : undefined;
      if (exception && (!access.session || !access.project || !access.workspace)) throw new Error('An exception requires a trusted session and workspace');
      return { ...input, environment: latest.environment, scope: local ?? archiveScope(access),
        times: { spoken: latest.times.spoken, event: latest.times.event, validFrom: latest.times.validFrom, sequence: latest.metadata.sequence ?? latest.times.sequence },
        metadata: { ...input.metadata, ...(exception ? { eventType: 'exception', applicability: { session: access.session, ...(access.task ? { task: access.task } : {}) } } : {}),
        session: latest.metadata.session, sequence: latest.metadata.sequence ?? latest.times.sequence, proposedBy: 'host-model-extractor',
        extractorVersion: 'semantic-candidate-v1', eventType: exception ? 'exception' : input.metadata?.eventType ?? args.eventType ?? 'explicit-extraction',
        triggerEventType: args.eventType ?? 'explicit-extraction', semanticVerified: false } };
    }).filter(Boolean);
    const candidates = prepared.map(input => {
      const clean = scrubProposal(input, access);
      clean.metadata.proposedBy = 'host-model-extractor';
      if (receiptKey) {
        clean.id = `memory-candidate-${digest([receiptKey, clean.kind, clean.body, clean.sources])}`;
        const existing = this.store.read(clean.id, access);
        if (existing) return existing.record;
      }
      return this._putCandidate(clean, access);
    });
    return { candidates, events: result.events ?? [], status: result.status ?? 'candidates-created',
      usage: result.usage ?? null, activationAllowed: false };
  }

  _measure(fn) {
    const started = performance.now();
    try { return fn(); }
    finally { this.costs.operations++; this.costs.elapsedMs += performance.now() - started; }
  }

  settings(args = {}, access) {
    if (args.operation === 'update') return this.activity.run('settings', 'settings', access,
      () => this._settings(args, access), activityResult, { global: true });
    return this._settings(args, access);
  }

  contextControl(access) { return contextControl(this.config, this.settings({}, access)); }

  /**
   * The operator-declared price for the trusted experiment route, or null. Never derived from the
   * bundled reseller catalog: a reference price cannot bound a paid run, so absence stays absent.
   */
  experimentPriceFor(agent, access) {
    let selection = null;
    try { selection = agent?.model?.current?.() ?? null; } catch { selection = null; }
    const configured = this.config.experimentPrice;
    if (!configured || !selection?.provider || !selection?.model) return null;
    if (configured.provider !== selection.provider || configured.model !== selection.model) return null;
    return configured;
  }

  _settings(args = {}, access) {
    const id = 'origin-stone-settings';
    const existing = this.store.read(id, access);
    const configured = Object.fromEntries([...new Set([...Object.keys(defaultSettings), ...FUNCTIONAL_KEYS])].map(key => [key, this.deploymentSettings[key]]));
    const trusted = existing?.record.status === 'active' && existing.status === 'verified' && existing.record.metadata?.view === 'settings';
    const values = { ...configured, ...(trusted ? existing.record.metadata.values : existing ? { paused: true, captureEnabled: false, recallEnabled: false } : {}) };
    const auxiliaryCallsLocked = this.deploymentSettings.auxiliaryCallsEnabled === false;
    const effective = preferences => ({
      ...preferences,
      auxiliaryCallsLocked,
      auxiliaryCallsEnabled: !auxiliaryCallsLocked && preferences.auxiliaryCallsEnabled,
    });
    if (!args.operation || args.operation === 'get') return effective(values);
    if (args.operation !== 'update') throw new Error('Unknown settings operation');
    assertAdmin(access);
    if (auxiliaryCallsLocked && args.auxiliaryCallsEnabled === true) {
      throw new Error('辅助模型调用已由宿主配置关闭');
    }
    const next = patchFunctionalSettings(values, args);
    if (args.contextEpoch !== undefined) throw new Error('contextEpoch is managed internally');
    if (args.contextMode !== undefined) {
      if (!['managed', 'external'].includes(args.contextMode)) throw new Error('contextMode must be managed or external');
      next.contextMode = args.contextMode;
      if (next.contextMode !== values.contextMode) next.contextEpoch = values.contextEpoch + 1;
    }
    for (const key of ['paused', 'captureEnabled', 'recallEnabled', 'maintenanceEnabled', 'workModesEnabled', 'contextualRecallEnabled', 'experienceLearningEnabled', 'skillGenerationEnabled', 'skillAutoActivate', 'resultReductionEnabled', 'cachedPreparationEnabled']) {
      if (args[key] !== undefined) {
        if (typeof args[key] !== 'boolean') throw new Error(`${key} must be boolean`);
        next[key] = args[key];
      }
    }
    if (args.aiReviewEnabled === false) throw new Error('Routine review is managed by AI; unsupported conclusions remain pending');
    next.aiReviewEnabled = true;
    for (const key of ['aiProvider', 'aiModel']) if (args[key] !== undefined) {
      if (typeof args[key] !== 'string' || args[key].length > 300 || /[\x00-\x1f]/.test(args[key])) throw new TypeError(`${key} must be a bounded model identifier`);
      next[key] = args[key].trim();
    }
    if (!!next.aiProvider !== !!next.aiModel) throw new TypeError('Choose both provider and model, or follow the current session');
    if (existing && args.expectedVersion !== undefined && args.expectedVersion !== existing.record.version) throw new Error('Settings changed; reread before saving');
    const observation = this.store.put({ kind: 'E', title: 'Owner changed automatic memory settings', body: JSON.stringify(next),
      scope: { level: 'global' }, metadata: { sourceKind: 'owner-management-settings', actor: 'owner' } }, access);
    const data = { kind: 'STATE', title: 'Automatic memory settings', body: JSON.stringify(next), scope: { level: 'global' }, status: 'active',
      sources: [{ id: observation.id }], metadata: { view: 'settings', goal: 'Owner-controlled automatic memory behavior', steps: [],
        values: next, checkedBy: 'owner-management', checkedAt: new Date().toISOString() } };
    if (existing) this.store.revise(id, existing.record.version, data, access); else this.store.put({ ...data, id }, access);
    const active = effective(next);
    this.applyFunctionalSettings(active);
    this.captureProcessing.resume();
    this.runtime?.functionalSettingsChanged?.(effective(values), active, access);
    if (next.contextEpoch !== values.contextEpoch) this.runtime?.contextSettingsChanged?.(access);
    if (next.paused || !next.maintenanceEnabled) this.memory.interrupt(access);
    this.runtime?.learningSettingsChanged?.(values, next, access);
    return active;
  }

  /**
   * Lift credentials out of a captured body before anything downstream reads it.
   *
   * The vault is optional by design. A host that cannot seal still captures the
   * event, with every credential-shaped value replaced by an explicit marker:
   * `os-secret://withheld`. It never falls back to storing the value, and it
   * never drops the event, so a broken vault degrades the record rather than
   * interrupting the task or leaking the secret.
   */
  redactForCapture(text) {
    if (this.config.privacyVaultEnabled === false) return { text, refs: [], withheld: 0, reason: null, disabled: true };
    return this.privacy.redactOrWithhold(text, { purpose: 'capture' });
  }

  capture(event, access) {
    const settings = this.settings({}, access);
    if (settings.paused || !settings.captureEnabled || !event || !visibleEvents.has(event.type)
      || ['plugin', 'system', 'memory', 'injected'].includes(event.sourceKind) || event.toolName === 'dsh_origin_stone'
      || event.toolName?.startsWith('sakayorilove_origin_stone') || typeof event.text !== 'string' || !event.text.trim()) return this._capture(event, access);
    return this.activity.run('capture', 'archive', access, id => this._capture(event, access, id), result => ({
      status: result.captured ? 'succeeded' : 'cancelled', ...(result.captured ? { count: 1, unit: '条', detail: 'archive-checked',
        metrics: [{ label: '原文', value: 1, unit: '条' }, { label: '候选', value: result.proposals.length, unit: '条' }] } : {}),
    }));
  }

  _capture(event, access, activityId, historical = false, inherited = null) {
    return this._measure(() => {
      const settings = this.settings({}, access);
      if (settings.paused || !settings.captureEnabled) return { captured: false, reason: 'capture-paused' };
      if (!event || !visibleEvents.has(event.type)) return { captured: false, reason: 'non-visible-event' };
      if (event.sourceKind === 'plugin' || event.sourceKind === 'system' || event.sourceKind === 'memory' ||
        event.sourceKind === 'injected' || event.toolName === 'dsh_origin_stone' || event.toolName?.startsWith('sakayorilove_origin_stone')) return { captured: false, reason: 'self-or-system-context' };
      if (typeof event.text !== 'string' || !event.text.trim()) return { captured: false, reason: 'no-visible-content' };
      if (!event.id || !access.session || !Number.isSafeInteger(event.seq) || event.seq < 0) throw new Error('Capture requires durable event ID, session and sequence');
      // Credentials leave the body here, before anything downstream reads it. The
      // record, the archive's text comparison and the knowledge layer must all see
      // one identical string, or every credential-bearing event would be archived
      // as changed content.
      if (historical && this.store._raw(this.captureId(event, access))) return { captured: false, reason: 'already-recorded' };
      this.archive.assertWriteCapacity();
      const guarded = this.redactForCapture(event.text);
      const seen = guarded.text === event.text ? event : { ...event, text: guarded.text };
      const actor = event.actor ?? (event.type === 'user/message' ? 'user' : event.type.startsWith('tool/') ? 'tool' : 'assistant');
      if (!['user', 'assistant', 'tool'].includes(actor)) throw new Error('Invalid visible actor');
      const id = this.captureId(event, access);
      if (!historical) this.archive.observe(seen, access);
      this.activity.progress(activityId, 'archive');
      const types = historical ? null : captureEventTypes(event.type, actor, seen.text, event.isError);
      const write = () => {
      const original = this.store._put({ id, kind: 'E', title: `${event.type} / ${event.seq}`,
        body: seen.text, scope: archiveScope(access), subject: actor,
        times: event.time == null ? {} : { spoken: event.time, event: event.time },
        environment: access.environment ?? {}, metadata: { actor, eventType: event.type, session: access.session, task: access.task ?? null,
          project: access.project, workspace: access.workspace,
          sequence: event.seq, origin: { session: access.session, id: event.id, seq: event.seq },
          toolCallId: event.toolCallId ?? null, toolName: event.toolName ?? null, isError: event.isError ?? null,
          sourceKind: inherited ? 'fork-inherited-event' : historical ? 'host-history-import' : 'host-visible-event',
          ...(inherited ? { inheritedBinding: inherited } : {}),
          checkedObject: 'Recorded visible event and content identity, not objective truth' } }, access);
      this.archive.observe(seen, access, original, this.config.archiveChunkBytes ?? 524288);
      if (!historical && original.metadata.sourceKind === 'host-visible-event') {
        this.captureProcessing.enqueue(original, access, types, settings.experienceLearningEnabled);
      }
      return original;
      };
      const record = historical ? write() : this.store._transaction(write);
      if (historical) return { captured: true, record };
      this.activity.progress(activityId, 'store');
      this.costs.capturedBytes += Buffer.byteLength(seen.text);
      if (guarded.refs.length || guarded.withheld) this.costs.credentialsLifted = (this.costs.credentialsLifted ?? 0) + guarded.refs.length + guarded.withheld;
      const proposals = this._extractLiteralCandidate(record, seen, access);
      const { proposals: processed = [], ...processing } = this.captureProcessing.drain(access);
      proposals.push(...processed.filter(candidate => candidate.sources.some(source => source.id === record.id)));
      return { captured: true, record, proposals, processing };
    });
  }

  captureId(event, access) {
    return `event-${digest({ owner: access.owner, domain: access.domain, mode: access.mode ?? 'real', session: access.session, event: event.id }).slice(0, 40)}`;
  }

  archiveHistoricalEvent(event, access) {
    if (!this.store.inTransaction) throw new Error('Historical capture requires a page transaction');
    return this._capture(event, access, undefined, true);
  }

  /**
   * Archive one event that this session inherited from a host fork checkpoint.
   *
   * The record stays in the child's own scope and carries the checkpoint that
   * vouches for it, so a reader can require "the card that is still valid" rather
   * than "any imported row". The parent library is never opened and the parent's
   * scope is never guessed: the only input is the child's own log.
   */
  archiveInheritedEvent(event, access, bindingId) {
    if (typeof bindingId !== 'string' || !bindingId) throw new Error('Inherited capture requires the checkpoint that vouches for it');
    return this._capture(event, access, undefined, true, bindingId);
  }

  _extractLiteralCandidate() {
    // Visible events are already archived. Keywords and raw failures alone do
    // not constitute an interpreted, reusable memory requiring owner review.
    return [];
  }

  activitySnapshot(access) {
    const snapshot = this.activity.snapshot(access);
    return { ...snapshot, inputReading:this.runtime?.inputReading?.(access)??null,
      events: [...snapshot.events, ...this.captureProcessing.activity(access)] };
  }

  search(query, access, options = {}) {
    return this._measure(() => this.store._snapshot(() => {
      const routed = this.projects.route({ ...options, query: String(query ?? '') }, access);
      const hits = this.store.search(routed.request.query ?? '', access, routed.request);
      // Ordinary search must agree with read(): a non-owner view never receives an
      // internal record it cannot open. Owner management keeps the archive contract
      // and reaches these records through their dedicated operations.
      const visible = access.admin ? hits : hits.filter(item => !isInternalMemory(item.record));
      if (visible !== hits) Object.defineProperties(visible, { coverage: { value: hits.coverage }, nextCursor: { value: hits.nextCursor } });
      if (routed.routing) Object.defineProperty(visible, 'projectRouting', { value: routed.routing });
      return visible;
    }));
  }

  /** Bounded model view; owner search and exact read retain the original archive contract. */
  modelSearch(args, access, messages = [], finalize = result => result) {
    checkSignal(args);
    if (args.collection === 'curated') return this.curatedSearch(args, access, finalize);
    if (args.originSessions !== undefined) {
      const scoped = normalizeScopedSearch(args);
      const ceiling = this.settings({}, access).maxContextTokens;
      const budget = Math.min(scoped.maxTokens ?? ceiling, ceiling);
      return this._measure(() => this.store._snapshot(() => scopedArchiveRecall(this.store, scoped, access, budget, args.signal)));
    }
    if (args.queries !== undefined) {
      const { queries, ...rest } = args;
      args = { ...rest, query: normalizeSearchQueries(args.query, queries).join(' ') };
    }
    const limit = args.limit ?? 10;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw new Error('search.limit must be 1..1000');
    const settings = this.settings({}, access), budget = Math.min(args.maxTokens ?? settings.maxContextTokens, settings.maxContextTokens);
    if (!Number.isSafeInteger(budget) || budget < 1) throw new Error('search.maxTokens must be a positive integer within the recall budget');
    const { result, pool } = this._measure(() => this.store._snapshot(() => {
      const routed = this.projects.route(args, access);
      args = routed.request;
      const pool = recallCandidates(this.store, { ...args, ranking: 'query-coverage', includeNeighbours: budget >= 2400,
        candidateLimit: Math.min(limit, Math.max(1, Math.floor(budget / 400))), messages }, access), selected = [];
      const coverage = { complete: (pool.scanCoverage ?? []).every(page => page.complete), channels: (pool.scanCoverage ?? []).map(({channel,complete,reason,nextCursor}) => ({channel,complete,reason:reason ?? null,nextCursor:nextCursor ?? null})) };
      const envelope = { coverage, nextCursor: pool.nextCursor ?? null, ...(routed.routing ? { projectRouting: routed.routing } : {}) };
      const references = pool.map(item => ({ id: item.record.id, version: item.record.version, reason: 'response-budget-or-result-limit' }));
      const payloadBudget = budget - estimateTokens({ ...envelope, omitted: references, projectionComplete: false, remainingCandidates: pool.length, candidatePoolIsBounded: true });
      const wrap = item => projection => ({ record: { ...projection,
        ...(args.originSession || args.recordVersion || args.eventAfter || args.eventBefore || item.retrievalChannel
          ? { hash: item.record.hash } : {}),
        status: item.record.status, evidenceStatus: item.status }, status: item.status,
        ...(item.status !== 'verified' ? { reasons: item.reasons } : {}), rootEvidenceCount: item.rootEvidenceCount ?? 0,
        ...(item.relation ? { retrieval: item.relation } : {}) });
      const response = entries => {
        const ids = new Set(entries.map(item => item.record.id)), omitted = references.filter(ref => !ids.has(ref.id));
        const records = entries.map((entry, index) => index === entries.length - 1
          ? { ...entry, remainingCandidates: Math.max(0, pool.length - entries.length), candidatePoolIsBounded: true } : entry);
        return { records, ...envelope, omitted, projectionComplete: omitted.length === 0 };
      };
      for (const [index, item] of pool.entries()) {
        if (selected.length >= limit) break;
        const remaining = payloadBudget - estimateTokens(selected);
        const share = Math.floor(remaining / Math.min(2, limit - selected.length, pool.length - index));
        const value = { ...item.record, state: item.record.status, status: item.status,
          ...(routed.routing || item.record.scope?.project && item.record.scope.project !== access.project
            ? { applicability: recallApplicability(item.record), referenceOnly: item.record.scope?.project !== access.project } : {}),
          ...(item.record.metadata?.excludedFromIndependentSupport === true || isRuleValidationEvidence(item.record)
            ? { independentSupport: false, auditOnly: true, provenance: isRuleValidationEvidence(item.record) ? 'synthetic' : item.record.metadata.provenance ?? 'non-independent-audit' } : {}) };
        const complete = projection => response([...selected, wrap(item)(projection)]);
        let projection = fitRecallProjection(value, item.record, args.query, share, wrap(item));
        // Equal shares and provisional references must not reject a record that
        // fits the actual response. Selected records no longer need omitted refs.
        if (!projection || estimateTokens(complete(projection)) > budget)
          projection = fitRecallProjection(value, item.record, args.query, budget, complete);
        if (!projection) continue;
        selected.push(wrap(item)(projection));
      }
      if (pool.length && !selected.length) throw new Error('Matching records exceed the search response budget; narrow the query or use read with a known source ID.');
      checkSignal(args);
      const result = response(selected);
      if (estimateTokens(result) > budget) throw new Error('Search coverage and source references exceed the response budget; narrow the query or increase maxTokens.');
      return { result, pool };
    }));
    const delivered = finalize(result);
    this.recordUsage(pool, delivered.records, access, { purpose: 'search' });
    return delivered;
  }

  curatedSearch(args, access, finalize) {
    if (Object.keys(args).some(key => !['collection', 'query', 'queries', 'limit', 'maxTokens', 'cursor', 'signal'].includes(key)))
      throw new TypeError('Curated search accepts only query, queries, limit, maxTokens and cursor.');
    const query = args.queries === undefined ? args.query : normalizeSearchQueries(args.query, args.queries).join(' ');
    if (args.cursor !== undefined && (typeof args.cursor !== 'string' || !/^\d+$/.test(args.cursor))) throw new TypeError('Invalid memory cursor.');
    const ceiling = this.settings({}, access).maxContextTokens;
    const budget = Math.min(args.maxTokens ?? ceiling, ceiling);
    if (!Number.isSafeInteger(budget) || budget < 128) throw new TypeError('Curated recall requires at least 128 tokens.');
    const page = this.curation.list({ query, limit: args.limit ?? 10, cursor: args.cursor === undefined ? undefined : Number(args.cursor) }, { ...access, admin: false });
    const records = [], omitted = [];
    const result = { collection: 'curated', records, omitted, nextCursor: page.nextCursor === null ? null : String(page.nextCursor), recallState: 'incomplete' };
    const reserved = page.entries.map(({ id, version }) => ({ id, version }));
    for (const entry of page.entries) {
      const { id, version, kind, body, scope, sources, times } = entry;
      const item = { record: { id, version, kind, body, scope, sources, times }, status: 'source-checked' };
      if (estimateTokens({ ...result, records: [...records, item], omitted: reserved }) > budget) omitted.push({ id, version });
      else records.push(item);
    }
    result.recallState = records.length ? 'found' : omitted.length || result.nextCursor !== null ? 'incomplete' : 'abstain';
    while (omitted.length && estimateTokens(result) > budget) omitted.pop();
    if (estimateTokens(result) > budget) throw new Error('Memory references exceed the response budget; lower the result limit.');
    checkSignal(args);
    const delivered = finalize(result);
    this.recordUsage(records, delivered.records, access, { purpose: 'curated-search' });
    return delivered;
  }

  /**
   * Record recall usage without letting bookkeeping affect the answer.
   *
   * `pool` supplies the retrieval channel per record (discovery hits carry it),
   * `delivered` names what was returned for the model. A failure is caught and reported to
   * the activity monitor rather than thrown: the caller is mid-recall and the user
   * is waiting for an answer, so losing a counter must not cost the response.
   */
  recordUsage(pool, delivered, access, { purpose = null } = {}) {
    try {
      const channels = new Map();
      for (const item of pool ?? []) if (item?.record?.id) channels.set(item.record.id, item.retrievalChannel);
      const items = (delivered ?? []).map(entry => {
        const id = entry?.id ?? entry?.record?.id;
        const version = entry?.version ?? entry?.record?.version;
        return { record: { id, version }, retrievalChannel: channels.get(id) };
      }).filter(item => item.record.id && Number.isSafeInteger(item.record.version));
      if (!items.length) return null;
      const result = recordRecallUsage(this.recallUsage, items, access, { purpose });
      const failed = Object.values(result).find(row => row?.reason?.startsWith('write-failed:'));
      if (failed) throw new Error(failed.reason);
      return result;
    } catch (error) {
      this.costs.usageErrors = (this.costs.usageErrors ?? 0) + 1;
      this.lastUsageError = String(error?.message ?? error).slice(0, 200);
      const activity = this.activity.start('recall', '当前会话的模型请求', access);
      this.activity.finish(activity, 'unknown', { detail: 'recall-usage-unavailable', technical: 'OPTIONAL_PLUGIN_FAILURE', phase: 'recall-usage' });
      return null;
    }
  }
  read(id, access, options = {}) { return this._measure(() => {
    if (typeof id === 'string' && /^mem-[a-f\d-]{36}$/u.test(id)) {
      const entry = this.curation.read(id, access);
      return entry && (options.version === undefined || entry.version === options.version) ? { record: entry, status: 'source-checked', sources: entry.sources } : null;
    }
    const item = this.store.read(id, access, options);
    return !access.admin && isInternalMemory(item?.record) ? null : item;
  }); }
  propose(input, access) { return this._measure(() => {
    if ((input.sources ?? []).some(ref => isInternalMemory(this.store.read(ref.id, access)?.record))) throw new Error('Maintenance results are not independent memory evidence');
    return this._putCandidate(scrubProposal(input, access), access);
  }); }

  _putCandidate(input, access) {
    const normalized = this.store._normalize(input, access);
    const admissionKey = proposalIdentity({ ...normalized, times: input.times ?? {} });
    for (const row of this.store.db.prepare("SELECT id FROM records WHERE kind=? AND status NOT IN ('deleted','revoked') AND json_extract(data,'$.metadata.admissionKey')=?").all(normalized.kind, admissionKey)) {
      const current = this.store.read(row.id, access);
      if (current && proposalIdentity({ ...current.record, times:input.times ?? {} }) === admissionKey) return current.record;
    }
    normalized.metadata.admissionKey = admissionKey;
    return this.store.put(normalized, access);
  }

  _sourceChanged(ids, access, erase = false) {
    const affected = new Set(ids);
    this.runtime?.summarySegments?.clear();
    this.runtime?.summaryFailures?.clear();
    this.runtime?.efficiency?.clear();
    // Persistent erasure already happens atomically in the store. Revision and
    // withdrawal also invalidate disposable segments; failure is reported by
    // the caller and cannot restore the previous source as authority.
    try { this.runtime?.contextRecovery?.invalidate(); }
    catch (error) { this.runtime?.failure?.('context-recovery-storage', error); }
    // Propagation is committed by the store before external experiment artifacts are invalidated.
    const dependents = this.store.db.prepare("SELECT id FROM records WHERE json_extract(data,'$.metadata.invalidatedBy')=?");
    for (const id of affected) for (const row of dependents.iterate(id)) affected.add(row.id);
    this.archive.invalidate([...affected], access, erase);
    this.learning.invalidateSources([...affected], { erase }, access);
    this.skills.invalidateSources?.([...affected], access, { erase });
    this.workModes.invalidateSources?.([...affected], access, { erase });
    for (const [key, value] of this.contextByScope) if (value.sourceIds.some(id => affected.has(id))) this.contextByScope.delete(key);
  }

  revise(id, expectedVersion, patch, access) {
    return this._measure(() => {
      const current = this.store.read(id, access);
      if (!current) throw new Error('Record unavailable');
      if (isInternalMemory(current.record) || isInternalMemory(patch)) throw new Error('Use memory maintenance for internal records');
      if (current.record.metadata?.sourceKind === 'owner-management-settings') throw new Error('Use the settings operation for control records');
      if (!access.admin && current.record.status !== 'candidate') throw new Error('Formal records require owner review; submit a new correction candidate');
      if (['task', 'checkpoint', 'context-block', 'settings', 'quality-observation'].includes(current.record.metadata?.view)) throw new Error('Use the dedicated task, checkpoint, quality or settings operation');
      if (current.record.kind === 'E' && !access.admin) throw new Error('Original archives can only be corrected through owner management');
      const clean = clone(patch ?? {});
      delete clean.id; delete clean.kind; delete clean.scope; delete clean.mode; delete clean.owner; delete clean.domain;
      clean.status = 'candidate';
      clean.metadata = { ...current.record.metadata, ...(clean.metadata ?? {}) };
      if (clean.metadata.view === 'quality-observation' || clean.metadata.sourceKind === 'owner-quality-observation-v1') throw new Error('Use the dedicated quality observation service');
      for (const field of forbiddenMetadata) delete clean.metadata[field];
      if (current.record.kind === 'E') clean.metadata.correction = { originalVersion: current.record.version, by: 'owner-management', at: new Date().toISOString() };
      const result = this.store.revise(id, expectedVersion, clean, access);
      this._sourceChanged([id], access);
      return result;
    });
  }

  approve(args, access) {
    assertAdmin(access);
    const item = this.store.read(args.id, access);
    if (!item) throw new Error('Record unavailable');
    if (isInternalMemory(item.record)) throw new Error('Maintenance jobs are not approvable assertions');
    if (item.record.metadata?.view === 'quality-observation') throw new Error('Use the dedicated quality observation service');
    if (item.record.kind === 'E' && item.record.metadata?.view === 'outcome' && item.record.metadata.sourceKind === 'engine-outcome-v1') {
      const result = this.learning.reviewOutcome(args, access);
      this._sourceChanged([args.id], access);
      if (result.method) this._sourceChanged([result.method.id], access);
      return result;
    }
    if (item.record.metadata?.view === 'settings' || item.record.metadata?.sourceKind === 'owner-management-settings') throw new Error('Use the settings operation for control records');
    const attestation = args.attestation;
    if (!attestation || ['scope', 'basis', 'limitations'].some(key => typeof attestation[key] !== 'string' || !attestation[key].trim())) throw new Error('Approval requires review scope, basis and limitations');
    const metadata = { ...item.record.metadata, checkedBy: 'authenticated-owner-review', checkedAt: new Date().toISOString(),
      attestation: clone(attestation) };
    let preferencePatch = {};
    if (args.preference !== undefined) {
      if (item.record.kind !== 'CLAIM' || metadata.claimType !== 'preference' || !args.preference || typeof args.preference !== 'object'
        || Object.keys(args.preference).some(key => !['key', 'subject', 'validFrom'].includes(key))
        || typeof args.preference.key !== 'string' || !args.preference.key.trim() || args.preference.key.length > 200
        || typeof args.preference.subject !== 'string' || !args.preference.subject.trim() || args.preference.subject.length > 500
        || args.preference.validFrom !== undefined && !Number.isFinite(Date.parse(args.preference.validFrom))) throw new Error('Preference review needs a bounded key, subject and optional effective time');
      metadata.preferenceKey = args.preference.key.trim();
      preferencePatch = { subject: args.preference.subject.trim(), ...(args.preference.validFrom ? { times: { ...item.record.times, validFrom: args.preference.validFrom } } : {}) };
    }
    // Store gates still require contracts/evidence. Attestation does not manufacture missing validation.
    if (args.validation) metadata.validation = clone(args.validation);
    if (args.verification) metadata.verification = clone(args.verification);
    if (args.explicitConvention === true) metadata.explicitConvention = true;
    const record = this.store.revise(args.id, args.expectedVersion, { ...preferencePatch, status: 'active', metadata }, access);
    this._sourceChanged([args.id], access);
    return { record, activated: record.status === 'active', checkedObject: attestation.scope,
      warning: 'Owner review and exact source matching do not establish universal truth or future compatibility' };
  }

  retract(id, version, reason, access) {
    return this._measure(() => {
      const item = this.store.read(id, access);
      if (!item) throw new Error('Record unavailable');
      if (isInternalMemory(item.record)) throw new Error('Use memory maintenance cancellation');
      if (!access.admin && (item.record.status !== 'candidate' || item.record.kind === 'E')) throw new Error('Formal or original records require owner review; submit a correction candidate');
      if (item.record.metadata?.view === 'settings' || item.record.metadata?.sourceKind === 'owner-management-settings') throw new Error('Use the settings operation for control records');
      const result = this.store.retract(id, version, String(reason ?? 'Withdrawn for review'), access);
      this._sourceChanged([id], access);
      return result;
    });
  }
  erase(id, version, access) {
    assertAdmin(access);
    const item = this.store.read(id, access);
    if (item?.record.metadata?.view === 'settings' || item?.record.metadata?.sourceKind === 'owner-management-settings') throw new Error('Use the settings operation for control records');
    return this._measure(() => {
      const result = this.store.erase(id, version, access);
      this._sourceChanged(result.erasedIds, access, true);
      return result;
    });
  }
  export(access, options = {}) { assertAdmin(access); return this._measure(() => this.store.export(access, options)); }

  context(request = {}, access, hostBudget) {
    const settings = this.settings({}, access);
    if (settings.paused || !settings.recallEnabled) return this._context(request, access, hostBudget);
    return this.activity.run('context', 'context', access, () => this._context(request, access, hostBudget), result => ({
      ...activityResult(result), count: result.records.length, unit: '条', detail: activityResult(result).status === 'succeeded' ? result.records.length ? 'context-prepared' : 'context-empty' : 'review-required',
      metrics: [{ label: '参考记录', value: result.records.length, unit: '条' }, { label: '估计参考用量', value: result.budget.memoryTokens, unit: 'token' }],
    }));
  }

  _context(request = {}, access, hostBudget) {
    return this._measure(() => {
      const settings = this.settings({}, access);
      if (settings.paused || !settings.recallEnabled) return { text: '', records: [], omitted: [], budget: { state: 'recall-paused', memoryTokens: 0 } };
      const pack = this.contexts.pack({ ...request, workModesEnabled: settings.workModesEnabled, contextualRecallEnabled: settings.contextualRecallEnabled, maxTokens: Math.min(request.maxTokens ?? settings.maxContextTokens, settings.maxContextTokens) }, access, hostBudget);
      this.rememberContext(pack, access);
      return pack;
    });
  }

  rememberContext(pack, access) {
    this.costs.injectedEstimatedTokens += pack.budget.memoryTokens;
    this.contextByScope.set(digest({ owner: access.owner, domain: access.domain, project: access.project,
      workspace: access.workspace, session: access.session, task: access.task, mode: access.mode ?? 'real' }), { digest: pack.digest, sourceIds: pack.records.map(record => record.id), budget: pack.budget,
      omittedCount: pack.omitted.length, criticalOmissions: pack.criticalOmissions.length });
  }

  task(operation, args, access) { return this._measure(() => {
    if (operation === 'select' || operation === 'bind') return this.bindings.select(args.id, access);
    if (operation === 'current') return this.bindings.current(access);
    if (operation === 'clear') return this.bindings.clear(access);
    const result = this.tasks.dispatch(operation, args, access);
    if (operation === 'start' && access.session && access.project && access.workspace) this.bindings.select(result.id, access);
    if (operation === 'update' || operation === 'merge' && result.applied) this._sourceChanged([args.id], access);
    return result;
  }); }

  manageProjects(args, access, agent, targetAgent) {
    this.store._assert(access);
    assertAdmin(access);
    const identity = { owner: this.store.owner, domain: this.store.domain };
    const trusted = this.resolveAccess(accessFor(agent, identity, true));
    if (['owner', 'domain', 'mode', 'project', 'workspace', 'session', 'task'].some(key => access[key] !== trusted[key]))
      throw new Error('Project management access must match the current trusted host Session');
    const target = args.targetSessionId === undefined ? trusted : this.resolveAccess(accessFor(targetAgent, identity, true));
    if (args.targetSessionId !== undefined && target.session !== args.targetSessionId)
      throw new Error('Project binding target must match the verified host Session');
    return this.projects.manage(args, trusted, target);
  }

  /** Dispatch owner-controlled sharing without accepting caller-supplied ACL elevation. */
  scopes(args, access) {
    assertAdmin(access);
    if (args.operation === 'grant') return this.store.scope.grant({ source: args.source, target: args.target, reason: args.reason,
      ...(args.expiresAt ? { expiresAt: args.expiresAt } : {}) }, access);
    if (args.operation === 'revoke') {
      const result = this.store.scope.revoke(args.id, args.expectedVersion, args.reason, access);
      this.workModes.invalidateScope(result.source, access);
      this.runtime?.efficiency?.clear(); this.skills.notify();
      return result;
    }
    if (!args.operation || args.operation === 'list') return this.store.scope.list(access, { history: args.history === true });
    throw new Error('Unknown scope operation');
  }

  processingRules(args, access) {
    const operation = args.operation ?? 'list';
    if (operation === 'propose') { const input = args.record ?? args; return this.rules.propose({ ...input, scope: input.scope ?? archiveScope(access) }, access); }
    if (operation === 'revise') { assertAdmin(access); const result = this.rules.revise(args.id, args.expectedVersion, args.record ?? args, access); this._sourceChanged([args.id], access); return result; }
    if (operation === 'process') return this.rules.process(args.event ?? args, access);
    if (operation === 'validate') { assertAdmin(access); const result = this.rules.validate(args.id, args.expectedVersion, args.evidence, access); this._sourceChanged([args.id], access); return result; }
    if (operation === 'activate') { assertAdmin(access); const result = this.rules.activate(args.id, args.expectedVersion, access); this._sourceChanged([args.id], access); return result; }
    if (operation === 'list') return this.store.search('', access, { kinds: ['CLAIM', 'METHOD'], includeInactive: true, limit: 100 }).filter(item => ['processing-rule', 'rule'].includes(item.record.metadata?.view));
    throw new Error('Unknown processing-rule operation');
  }

  select(args, access) {
    const candidates = this.store.search(args.query ?? '', access, { kind: args.kind ?? 'METHOD', limit: 100 });
    const outcomes = this.store.outcomeCandidates(candidates.map(item => item.record), access);
    return { ...selectMethods(candidates, access,
      { query: args.query ?? '', maxCost: args.maxCost, tools: access.availableTools ?? [], environment: access.environment ?? {},
        reader: id => this.store.read(id, access), outcomeIds: outcomes.ids, outcomeComplete: outcomes.complete }), outcomeCoverage: outcomes };
  }

  associate(args, access, agent) {
    if (args.operation !== 'semantic') return this.store.associate(args.id, access, args);
    return this._associateSemantically(args, access, agent);
  }

  async _associateSemantically(args, access, agent) {
    if (typeof this.runtime?.relateMemories !== 'function') throw new Error('Semantic association requires the connected host model runtime');
    if (typeof args.query !== 'string' || !args.query.trim() || args.query.length > 2000) throw new Error('Semantic association needs a bounded nonempty query');
    const limit = args.limit ?? 8;
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new Error('Semantic association limit must be 1..20');
    if (args.ids !== undefined && (!Array.isArray(args.ids) || args.ids.length > 100 || args.ids.some(id => typeof id !== 'string'))) throw new Error('Semantic source IDs must be a bounded array');
    const pool = args.ids ? [...new Set(args.ids)].map(id => this.store.read(id, access)).filter(Boolean)
      : this.store.search('', access, { limit: 1000 });
    const records = [], originals = new Map(); let bytes = 0;
    for (const item of pool) {
      const record = item.record;
      const value = { id: record.id, version: record.version, kind: record.kind, title: record.title,
        body: record.body.slice(0, 800), excerpt: record.body.length > 800, evidenceStatus: item.status };
      const size = Buffer.byteLength(JSON.stringify(value));
      if (records.length >= 40 || bytes + size > 18000) break;
      records.push(value); originals.set(record.id, item); bytes += size;
    }
    if (!records.length) return { candidates: [], candidateOnly: true, suppliesSupport: false, examined: 0 };
    const result = await this.runtime.relateMemories({ query: args.query, records, limit, signal: args.signal }, agent);
    args.signal?.throwIfAborted();
    if (!Array.isArray(result?.matches) || result.matches.length > limit) throw new Error('Invalid bounded semantic association response');
    const seen = new Set();
    const candidates = result.matches.map(match => {
      const original = originals.get(match?.id);
      if (!original || seen.has(match.id) || typeof match.reason !== 'string' || match.reason.length > 2000 ||
          match.score !== undefined && (!Number.isFinite(match.score) || match.score < 0 || match.score > 1)) throw new Error('Semantic association introduced an unknown or invalid candidate');
      seen.add(match.id);
      const current = this.store.read(match.id, access);
      if (!current || current.record.version !== original.record.version || current.record.hash !== original.record.hash || current.status !== original.status) throw new Error('Semantic association source changed or became unavailable; discard late candidates');
      return { ...current, retrieval: { kind: 'host-model-semantic-candidate', candidateOnly: true, suppliesSupport: false,
        reason: match.reason, relevance: match.score ?? null, excerptCompared: true, requiresExactRead: true } };
    });
    return { candidates, candidateOnly: true, suppliesSupport: false, examined: records.length,
      catalogTruncated: records.length < pool.length || !args.ids && pool.length === 1000,
      inputBytes: bytes, scope: 'Current canonical-reader permissions; bounded recent catalog or explicit IDs',
      warning: 'Semantic relevance is fallible. It neither changes evidence status nor establishes support or factual truth.' };
  }

  diagnostics(access) {
    const visible = this.store.search('', access, { limit: 200 });
    const counts = Object.fromEntries(['E', 'STATE', 'CLAIM', 'METHOD', 'FLOW'].map(kind => [kind, visible.filter(item => item.record.kind === kind).length]));
    const modelService = !!this.runtime?.ctx?.get?.('llm');
    const cachedContext = this.contextByScope.get(digest({ owner: access.owner, domain: access.domain, project: access.project,
      workspace: access.workspace, session: access.session, task: access.task, mode: access.mode ?? 'real' }));
    let lastContext = null;
    try { if (cachedContext?.sourceIds.every(id => ['verified', 'source-checked'].includes(this.read(id, { ...access, admin: false })?.status))) lastContext = cachedContext; }
    catch { /* A revoked grant or stale cache cannot supply scoped diagnostic identifiers. */ }
    return { version: VERSION, architecture: '0.8', counts, totalVisible: visible.length, countLimit: 200, operations: OPERATIONS,
      archiveCoverage: this.archive.report(access), captureProcessing: this.captureProcessing.report(access),
      settings: this.settings({}, access), settingsSchema: functionalSchema(), contextControl: this.contextControl(access), usage: this.usageLedger.report(access),
      capabilities: { evidenceStore: true, exactRead: true, correctionPropagation: true, taskContinuation: true,
        boundedContext: true, checkpointRestore: true, isolatedRetrievalReplay: true, ownerManagement: true,
        automaticMemoryMaintenance: modelService && this.settings({}, access).maintenanceEnabled,
        persistedSharing: !!this.store.scope, semanticCandidateExtraction: modelService && this.config.extraction !== false,
        automaticContext: modelService && this.contextControl(access).automaticCompaction && this.runtime?.nativeCompactionAvailable?.(access) === true && this.runtime?.nativeAutomaticSupported?.(access) === true,
        automaticDeliveryReview: modelService && this.config.deliveryCheck !== false,
        taskExperiments: !!this.learning.evaluations?.runtime || modelService, versionedProcessingRules: true, restrictedPersonaPort: true,
        semanticFactCertification: false, learnedController: false, personality: false, modelWeightTraining: false },
      costs: { scope: 'unavailable',
        reason: 'Engine-lifetime local counters are not partitioned by access scope and are not exposed. Provider accounting is the separate persisted scoped usage report; missing local measurements are not zero.' },
      lastContext,
      warning: 'Local correctness tests do not prove long-term task gains. Desktop GUI acceptance is a separate stage.' };
  }

  dispatch(action, args = {}, access, trustedAgent, trustedProjectTarget) {
    checkSignal(args);
    const routes = {
      work_mode: () => {
        const op = args.operation ?? 'list';
        if (op === 'resolve') return this.workModes.resolve({ ...args, semanticEnabled: this.settings({}, access).contextualRecallEnabled }, access,
          { relate: input => this.runtime.relateMemories(input, trustedAgent) });
        if (!['list', 'discover', 'define', 'disable'].includes(op)) throw new Error('Unknown work mode operation');
        if (op === 'disable') assertAdmin(access);
        return this.workModes[op](args, access);
      },
      episode: () => this.episodes.dispatch(args.operation ?? 'list', args, access, trustedAgent),
      skill: () => this.skills.dispatch(args.operation ?? 'list', args, access, trustedAgent),
      projects: () => this.manageProjects(args, access, trustedAgent, trustedProjectTarget),
      architecture: () => { assertAdmin(access); return args.operation === 'topology' ? { topology: architectureTopology(), activity: { available: false, events: [] }, archiveCoverage: null } : { topology: architectureTopology(), activity: this.activitySnapshot(access), archiveCoverage: this.archive.report(access) }; },
      archive: () => { assertAdmin(access); return args.operation === 'read' ? this.archive.readPage(args, access) : this.archive.report(access); },
      curation: () => {
        assertAdmin(access);
        switch (args.operation ?? 'list') {
          case 'list': return this.curation.list(args, access);
          case 'read': return this.curation.read(args.id, access);
          case 'admit': return this.curation.admit(args.candidate, access);
          case 'withdraw': return this.curation.withdraw(args.id, args.version, access);
          case 'backfill-status': return this.curationBatch.status(access, this.runtime && trustedAgent ? JSON.stringify(this.runtime.auxiliaryRoute(trustedAgent)) : null);
          case 'backfill-review': return this.curationBatch.review(access, args);
          case 'backfill-prepare': {
            const route = args.confirm === true && this.runtime && trustedAgent ? JSON.stringify(this.runtime.auxiliaryRoute(trustedAgent)) : null;
            if (args.confirm === true && !route) throw new Error('Backfill requires a configured model in a live host session.');
            const result = this.curationBatch.prepare(access, { dryRun: args.confirm !== true, route, maxSegments: args.maxSegments });
            if (result.created && trustedAgent) this.memoryScheduler.schedule(access, trustedAgent);
            return result;
          }
          case 'backfill-retry': {
            const result = this.curationBatch.retryInterrupted(access);
            if (result.requeued && trustedAgent) this.memoryScheduler.schedule(access, trustedAgent);
            return result;
          }
          default: throw new TypeError('Unknown curation operation.');
        }
      },
      context_status: () => this.runtime.contextTool('context_status', args, trustedAgent),
      context_request: () => this.runtime.contextTool('context_request', args, trustedAgent),
      context_read: () => this.runtime.contextTool('context_read', args, trustedAgent),
      search: () => { const hits = this.search(args.query ?? '', access, { limit: args.limit, kind: args.kind, kinds: args.kinds, statuses: args.statuses, includeInactive: args.includeInactive, cursor: args.cursor, projectHint: args.projectHint });
        return { records: [...hits], coverage: hits.coverage, nextCursor: hits.nextCursor, ...(hits.projectRouting ? { projectRouting: hits.projectRouting } : {}) }; },
      read: () => {
        if (!access.admin && (args.environment !== undefined || args.at !== undefined)) throw new Error('Model reads cannot override the current environment or time; use version for explicit historical reads');
        return this.read(args.id, access, { version: args.version, subject: args.subject, environment: args.environment, at: args.at });
      },
      propose: () => this.propose(args.record ?? args.input ?? args, access),
      revise: () => this.revise(args.id, args.expectedVersion, args.patch, access),
      approve: () => this.approve(args, access),
      retract: () => this.retract(args.id, args.expectedVersion, args.reason, access),
      erase: () => this.erase(args.id, args.expectedVersion, access),
      export: () => this.export(access, { history: args.history === true }),
      diagnostics: () => this.diagnostics(access),
      context_usage: () => {
        assertAdmin(access);
        if (args.operation === 'refresh-catalog') return this.contextAccounting.catalog.refresh();
        if (args.operation === 'price-templates') return { templates: this.contextAccounting.catalog.templates() };
        if (args.operation === 'reset-price') return this.contextAccounting.resetPrice(args.provider, args.model, access);
        if (args.operation === 'set-price') return this.contextAccounting.setPrice(args.price, access);
        if (!args.operation || args.operation === 'report') return this.contextAccounting.report(access, { scope: args.scope, period: args.period });
        throw new TypeError('Unknown context accounting operation');
      },
      memory: () => this.memory.dispatch(args, access, trustedAgent),
      review: () => this.reviews.dispatch(args, access),
      knowledge: () => {
        const value = this.memory.knowledge(args, access);
        if (access.admin) return value;
        if (args.operation === 'diagnostics') return { records: value.records, topics: value.topics, bounded: true, scanLimit: 1000, automaticRepair: false };
        const maxTokens = Math.min(args.maxTokens ?? 2000, this.settings({}, access).maxContextTokens);
        if (!Number.isSafeInteger(maxTokens) || maxTokens < 256) throw new Error('Knowledge budget must be at least 256');
        if (estimateTokens(value) <= maxTokens) return value;
        if (value.topics) {
          const topics = [];
          for (const topic of value.topics) { if (estimateTokens({ topics: [...topics, topic], bounded: true, remaining: value.topics.length }) > maxTokens) break; topics.push(topic); }
          return { topics, bounded: true, remaining: value.topics.length - topics.length, refineQuery: true };
        }
        const refs = [...Object.values(value.sections).flat(), ...value.pending].map(record => ({ id: record.id, version: record.version, title: record.title, state: record.state, navigationOnly: true }));
        const records = [];
        for (const ref of refs) { if (estimateTokens({ records: [...records, ref], remaining: refs.length, navigationOnly: true }) > maxTokens) break; records.push(ref); }
        return { records, remaining: refs.length - records.length, navigationOnly: true, read: 'Use read(id,version) for full content; candidates are not active constraints' };
      },
      context: () => this.context(args, access),
      task: () => this.task(args.operation ?? 'get', args, access),
      checkpoint: () => this.contexts.checkpoint(args, access),
      restore: () => this.contexts.restore(args, access),
      answer_check: () => this.contexts.answerCheck(args, access),
      replay: () => this._measure(() => this.learning.run(args, access)),
      outcome: () => this._measure(() => { const result = this.learning.outcome(args, access); if (result.method) this._sourceChanged([result.method.id], access); return result; }),
      utility: () => this.learning.utility(args, access),
      associate: () => this.associate(args, access, trustedAgent),
      select: () => this.select(args, access),
      scope: () => this.scopes(args, access),
      route: () => this.views.route(args, access),
      audit: () => this.views.audit(args, access),
      persona: () => this.views.persona(args, access),
      rules: () => this.processingRules(args, access),
      extract: () => this.extract(args, access, trustedAgent),
      correct: () => { assertAdmin(access); if (isInternalMemory(this.store.read(args.id, access)?.record)) throw new Error('Use memory maintenance'); const result = this.store.correct(args.id, args.expectedVersion, args.replacement ?? args.patch, access); this._sourceChanged([args.id], access); return result; },
      retention: () => { assertAdmin(access);
        if (args.operation === 'policy') { const result = this.store.setRetention(args.id, args.expectedVersion, args.policy, access); this._sourceChanged([args.id], access); return result; }
        const result = this.store.retention(args, access); if (!result.dryRun) this._sourceChanged(result.erasedIds, access, true); return result; },
      recover: () => { assertAdmin(access); return this.store.recover(access); },
      experiment: () => { assertAdmin(access);
        if (trustedAgent && !this.settings({}, access).auxiliaryCallsEnabled) {
          throw Object.assign(new Error('Origin Stone auxiliary model calls are disabled'), { code: 'AUXILIARY_DISABLED' });
        }
        const auxiliarySignal = trustedAgent ? this.runtime?.auxiliaryCallSignal?.() : undefined;
        const signal = auxiliarySignal && args.signal ? AbortSignal.any([auxiliarySignal, args.signal]) : auxiliarySignal ?? args.signal;
        // A live run must bound money from an operator-declared price for the exact route. Without
        // one the shared budget cannot admit anything, so the projection stays fail-closed rather
        // than inventing a price from a reseller catalog.
        const price = args.price ?? this.experimentPriceFor(trustedAgent, access);
        // A paid experiment must also name the authorization it spends against. Without a stable
        // identity every re-run mints a fresh allowance, which is the defect the ledger exists to
        // prevent; this is refused before any provider context is created.
        if (trustedAgent && args.sharedBudget && typeof args.authorizationId !== 'string') {
          throw Object.assign(new Error('A paid experiment requires authorizationId so a re-run cannot mint a fresh allowance'),
            { code: 'MISSING_AUTHORIZATION_ID' });
        }
        return this.learning.experiment(args, access, { signal,
          ...(trustedAgent ? { runtime: createLiveTrialRuntime(trustedAgent, price ? { price } : {}) } : {}) }); },
      evaluation: () => { assertAdmin(access); const result = this.learning.evaluation(args.operation, args, access);
        if (args.operation === 'revoke-observation') this._sourceChanged([args.id], access);
        return result; },
      settings: () => this.settings(args, access),
    };
    if (!Object.hasOwn(routes, action)) throw new Error(`Unknown origin-stone action: ${action}`);
    const mutations = new Set(['propose', 'revise', 'approve', 'retract', 'erase', 'checkpoint', 'replay', 'outcome', 'correct', 'recover', 'experiment']);
    const operation = args.operation;
    const monitored = mutations.has(action)
      || action === 'memory' && ['create', 'cancel', 'budget'].includes(operation)
      || action === 'task' && ['start', 'update', 'fork', 'merge', 'select', 'bind', 'clear'].includes(operation)
      || action === 'scope' && ['grant', 'revoke'].includes(operation)
      || action === 'rules' && ['propose', 'revise', 'process', 'validate', 'activate'].includes(operation)
      || action === 'associate' && operation === 'semantic'
      || action === 'retention' && (operation === 'policy' || args.dryRun === false)
      || action === 'evaluation' && ['observe', 'revoke-observation', 'propose-rule', 'review-rule', 'freeze', 'delete-report'].includes(operation);
    if (!monitored) return routes[action]();
    const destinations = { propose: 'candidates', task: 'task', scope: 'scope', rules: 'rules',
      checkpoint: '当前会话的上下文与源石检查点', experiment: 'evaluation', evaluation: 'evaluation' };
    return this.activity.run(action, destinations[action] ?? 'store', access, routes[action], result => {
      const outcome = activityResult(result), metrics = [];
      const record = result?.kind && typeof result.id === 'string' ? result
        : result?.record?.kind && typeof result.record.id === 'string' ? result.record : null;
      if (record) metrics.push({ label: '结果记录', value: 1, unit: '条' });
      if (action === 'task' && Array.isArray(record?.metadata?.steps)) metrics.push({ label: '任务步骤', value: record.metadata.steps.length, unit: '项' });
      if (Array.isArray(result?.erasedIds)) metrics.push({ label: '清除记录', value: result.erasedIds.length, unit: '条' });
      if (Array.isArray(result?.conflicts)) metrics.push({ label: '冲突', value: result.conflicts.length, unit: '项' });
      if (action === 'scope' && typeof result?.id === 'string') metrics.push({ label: '授权结果', value: 1, unit: '项' });
      if (Array.isArray(result?.candidates)) metrics.push({ label: '候选', value: result.candidates.length, unit: '条' });
      return { ...outcome, ...(metrics.length ? { metrics } : {}), ...(Array.isArray(result?.candidates)
        ? { count: result.candidates.length, unit: '条', detail: outcome.status === 'succeeded' ? 'candidate-only' : 'review-required' } : {}) };
    });
  }

  close() { this.captureProcessing.close(); this.memoryScheduler.close(); this.memory.close(); this.skills.close(); this.activity.close(); this.store.close(); }
}
