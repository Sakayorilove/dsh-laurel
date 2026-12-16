import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pin = record => ({ id: record.id, version: record.version, hash: record.hash });
const openStates = new Set(['open', 'investigating', 'fix_applied', 'verification_pending', 'unresolved', 'reopened']);
const roles = new Set(['symptom', 'goal', 'attempt', 'fix', 'verification', 'context']);
const boundedText = (value, max = 4000) => String(value ?? '').trim().slice(0, max);
const matches = (meta, access) => meta.binding.project === access.project && meta.binding.workspace === access.workspace
  && (meta.binding.task ? meta.binding.task === access.task : meta.binding.session === access.session && !access.task);

/** Source-pinned repair history. An observed successful tool result is never itself a resolved problem. */
export class ProblemEpisodeService {
  constructor(engine) { this.engine = engine; this.store = engine.store; this.running = new Map(); }

  reserveCall(access, input, outputTokens = 2000) {
    const estimatedTokens = Math.ceil(Buffer.byteLength(JSON.stringify(input)) / 2) + outputTokens;
    return this.engine.memoryScheduler?.reserve(access, estimatedTokens, this.engine.config.contextTimeoutMs ?? 45000) !== false;
  }

  get(id, access) {
    const item = this.store.read(id, access);
    if (!item || item.record.metadata?.view !== 'problem-episode') throw new Error('Problem episode unavailable');
    return { ...item, episode: structuredClone(item.record.metadata.episode) };
  }

  list(args = {}, access) {
    const page = this.store.page(access, { view: 'problem-episode', cursor: args.cursor, limit: Math.min(100, args.limit ?? 30),
      predicate: item => !args.currentOnly || matches(item.record.metadata.episode, access) });
    return { items: page.items.map(item => ({ id: item.record.id, version: item.record.version, status: item.status,
      title: item.record.title, episode: structuredClone(item.record.metadata.episode) })), nextCursor: page.nextCursor };
  }

  originals(refs, access) {
    if (!Array.isArray(refs) || !refs.length || refs.length > 128) throw new Error('Episode requires 1..128 source references');
    return refs.map(ref => {
      const item = this.store.read(typeof ref === 'string' ? ref : ref.id, access);
      const record = item?.record;
      if (!record || item.status !== 'verified' || record.kind !== 'E' || record.metadata.sourceKind !== 'host-visible-event'
        || record.mode !== 'real' || record.metadata.synthetic === true
        || record.metadata.project !== access.project || record.metadata.workspace !== access.workspace
        || (record.metadata.task ?? null) !== (access.task ?? null)
        || !access.task && record.metadata.session !== access.session) throw Object.assign(new Error('Episode source is unavailable, not an independent original or belongs to another task'), { code: 'SOURCE_MISMATCH' });
      if (typeof ref === 'object' && (ref.version !== record.version || ref.hash && ref.hash !== record.hash)) throw Object.assign(new Error('Episode source changed'), { code: 'SOURCE_MISMATCH' });
      return record;
    });
  }

  save(record, episode, access) {
    const refs = [...new Map(episode.events.map(event => [event.source.id, event.source])).values()];
    return this.store.revise(record.id, record.version, { body: JSON.stringify(episode),
      metadata: { ...record.metadata, episode }, sources: refs.map(({ id, version }) => ({ id, version })) }, access);
  }

  /** Durable local capture order for one exact original version. */
  observationOrder(record) {
    return this.store.db.prepare('SELECT MIN(seq) AS seq FROM commits WHERE id=? AND version=?')
      .get(record.id, record.version)?.seq ?? null;
  }

  /** Compare captured originals without comparing sequence numbers across sessions. */
  observedAfter(later, earlier) {
    if (later.id === earlier.id) return false;
    const a = earlier.metadata, b = later.metadata;
    if (a.session === b.session) return Number.isSafeInteger(a.sequence)
      && Number.isSafeInteger(b.sequence) && b.sequence > a.sequence;
    // Cross-session evidence is authorized only through the existing shared task binding.
    if (!a.task || a.task !== b.task || a.project !== b.project || a.workspace !== b.workspace) return false;
    const first = this.observationOrder(earlier), second = this.observationOrder(later);
    return Number.isSafeInteger(first) && Number.isSafeInteger(second) && second > first;
  }

  start(args, access, { historical = false } = {}) {
    if (!access.project || !access.workspace || !access.session) throw new Error('Episode requires trusted project, workspace and session');
    const sources = this.originals(args.sources ?? [], access);
    const id = `problem-episode-${digest([access.owner, access.domain, access.mode ?? 'real', access.project, access.workspace, access.task ?? access.session, sources[0].id]).slice(0, 40)}`;
    const existing = this.store.read(id, access); if (existing) return existing.record;
    const episode = { schemaVersion: 1, binding: { project: access.project, workspace: access.workspace, session: access.session, task: access.task ?? null },
      goal: boundedText(args.goal) || 'Original goal must be checked against captured user/task evidence',
      symptom: boundedText(args.symptom) || sources[0].body.slice(0, 1500), state: historical ? 'archived' : 'open', causeStatus: 'unknown',
      ...(historical ? { historicalRecovery: true, resolutionUnknown: true } : {}),
      environment: structuredClone(access.environment ?? {}), events: sources.map((r, index) => ({ role: index ? 'context' : 'symptom', source: pin(r) })),
      attempts: [], derivedMethods: [], verification: null, createdAt: new Date().toISOString() };
    return this.store.put({ id, kind: 'E', title: boundedText(args.title ?? episode.symptom, 200), body: JSON.stringify(episode),
      scope: { level: 'project', project: access.project }, sources: sources.map(({ id, version }) => ({ id, version })),
      metadata: { view: 'problem-episode', sourceKind: 'problem-episode-v1', episode,
        checkedObject: 'Recorded repair episode and source identities; semantic resolution requires independent review' } }, access);
  }

  append(args, access) {
    const { record, episode } = this.get(args.id, access);
    if (!matches(episode, access)) throw new Error('Episode does not belong to the current task');
    if (args.expectedVersion !== undefined && args.expectedVersion !== record.version) throw new Error('Episode changed; reread before updating');
    if (!openStates.has(episode.state)) throw new Error('Reopen a resolved or archived episode before adding evidence');
    const role = args.role ?? 'attempt'; if (!roles.has(role)) throw new Error('Unknown episode event role');
    const sources = this.originals(args.sources, access);
    const added = sources.filter(source => !episode.events.some(event => event.source.id === source.id && event.source.version === source.version && event.role === role));
    if (!added.length) return record;
    if (episode.events.length + added.length > 128) throw new Error('Episode source bound reached; split this problem into a new episode');
    episode.events.push(...added.map(source => ({ role, source: pin(source) })));
    if (role === 'attempt') episode.attempts.push(...added.map(source => ({ source: pin(source),
      observedResult: source.metadata.eventType === 'tool/result' ? source.metadata.isError === true ? 'failed' : source.metadata.isError === false ? 'returned' : 'unknown' : 'not-observed' })));
    episode.state = role === 'fix' ? 'fix_applied' : role === 'verification' ? 'verification_pending' : 'investigating';
    episode.updatedAt = new Date().toISOString(); delete episode.lastAttempt;
    return this.save(record, episode, access);
  }

  /** Automatic observation continues a full segment; an archived segment is not a resolved problem. */
  observeAppend(item, source, role, access) {
    const duplicate = item.episode.events.some(event => event.source.id === source.id && event.source.version === source.version && event.role === role);
    if (item.episode.events.length < 128 || duplicate) return this.append({ id: item.id, sources: [pin(source)], role }, access);
    this.store._assert(access);
    return this.store._transaction(() => {
      const previous = this.store._authorizeWrite(item.id, access);
      this.store._checkVersion(previous, item.version);
      const prior = structuredClone(previous.metadata.episode);
      if (!matches(prior, access) || !openStates.has(prior.state)) throw new Error('Episode changed before automatic continuation');
      // Carry the original symptom and user goal, not all incidental attempts. Every older
      // original remains in its bounded segment and the ordinary archive for exact readback.
      const symptom = prior.events.find(event => event.role === 'symptom');
      const goal = prior.events.find(event => this.store.read(event.source.id, access)?.record.metadata.actor === 'user');
      const anchors = [...new Map([symptom, goal].filter(Boolean).map(event => [event.source.id, event])).values()];
      this.originals([...anchors.map(event => event.source), pin(source)], access);
      const id = `problem-episode-${digest([previous.id, source.id, source.version, role]).slice(0, 40)}`;
      if (this.store._raw(id)) throw new Error('Episode continuation identity already exists; reread current segments');
      const now = new Date().toISOString();
      const archived = { ...prior, state: 'archived', continuedBy: id, updatedAt: now };
      const archivedRecord = this.store._normalize({ ...previous, body: JSON.stringify(archived),
        metadata: { ...previous.metadata, episode: archived } }, access, previous);
      const episode = { schemaVersion: 1, binding: structuredClone(prior.binding), goal: prior.goal, symptom: prior.symptom,
        state: 'investigating', causeStatus: 'unknown', environment: structuredClone(prior.environment),
        events: [...anchors, { role, source: pin(source) }],
        attempts: role === 'attempt' ? [{ source: pin(source), observedResult: source.metadata.eventType === 'tool/result'
          ? source.metadata.isError === true ? 'failed' : source.metadata.isError === false ? 'returned' : 'unknown' : 'not-observed' }] : [],
        derivedMethods: [], verification: null, createdAt: now,
        ...(prior.reopenedSources ? { reopenedSources: structuredClone(prior.reopenedSources) } : {}),
        continuation: { rootId: prior.continuation?.rootId ?? previous.id, previous: pin(archivedRecord),
          ordinal: (prior.continuation?.ordinal ?? 0) + 1, historyRequiresReadback: true } };
      const next = this.store._normalize({ id, kind: 'E', title: previous.title, body: JSON.stringify(episode),
        scope: structuredClone(previous.scope), sources: episode.events.map(event => ({ id: event.source.id, version: event.source.version })),
        metadata: { view: 'problem-episode', sourceKind: 'problem-episode-v1', episode,
          checkedObject: 'Automatic bounded continuation; prior attempts remain readable and resolution is unverified' } }, access);
      // Use the same authorization, normalization, journal and invalidation primitives as
      // put/revise, inside one transaction so a crash never leaves two active segments.
      this.store._save(next, 'create');
      this.store._save(archivedRecord, 'revise');
      this.store._propagate(previous.id, 'Episode continued in a new bounded segment.');
      return structuredClone(next);
    });
  }

  /** Called only after capture. Conservative association leaves concurrent ambiguous problems separate. */
  observe(record, access) {
    if (!record || record.metadata?.sourceKind !== 'host-visible-event') return null;
    const settings = this.engine.settings({}, access);
    if (settings.paused || settings.experienceLearningEnabled === false) return null;
    const current = this.list({ currentOnly: true, limit: 100 }, access).items;
    if (record.metadata.eventType === 'tool/result' && record.metadata.isError === true) {
      const source = this.store.read(record.id, access); if (!source || source.status !== 'verified') return null;
      const existing = current.find(item => item.episode.events.some(event => event.source.id === record.id));
      if (existing) return existing;
      const recent = this.store.search('', access, { kind: 'E', limit: 100, sourceKind: 'host-visible-event',
        originSession: access.session, actors: ['user'] }).filter(item => item.status === 'verified'
        && item.record.metadata?.sourceKind === 'host-visible-event' && item.record.metadata.actor === 'user'
        && item.record.metadata.session === access.session && (item.record.metadata.task ?? null) === (access.task ?? null)
        && item.record.metadata.sequence < record.metadata.sequence).sort((a, b) => b.record.metadata.sequence - a.record.metadata.sequence)[0]?.record;
      const open = current.filter(item => openStates.has(item.episode.state));
      if (open.length === 1 && recent && open[0].episode.events.find(event => this.store.read(event.source.id, access)?.record.metadata.actor === 'user')?.source.id === recent.id
        && open[0].episode.events.some(event => {
          if (event.role !== 'symptom') return false;
          const source = this.store.read(event.source.id, access)?.record;
          return source?.body === record.body && source.metadata.toolName === record.metadata.toolName;
        })) return this.observeAppend(open[0], record, 'attempt', access);
      return this.start({ sources: [record.id, ...(recent ? [recent.id] : [])], goal: recent?.body, symptom: record.body }, access);
    }
    const eligible = current.filter(item => openStates.has(item.episode.state));
    if (eligible.length !== 1 || !['tool/call', 'tool/result', 'assistant/message', 'user/message'].includes(record.metadata.eventType)) return null;
    return this.observeAppend(eligible[0], record, record.metadata.actor === 'user' ? 'context' : 'attempt', access);
  }

  transition(args, access, state) {
    const { record, episode } = this.get(args.id, access);
    if (!matches(episode, access)) throw new Error('Episode does not belong to this task');
    if (args.expectedVersion !== undefined && args.expectedVersion !== record.version) throw new Error('Episode changed');
    episode.state = state; episode.updatedAt = new Date().toISOString(); delete episode.lastAttempt;
    if (state === 'reopened') {
      episode.reopenedSources = episode.events.map(event => event.source.id);
      episode.verification = null; delete episode.derivationAttempt;
      this.engine.skills?.suspendMethods?.(episode.derivedMethods.map(ref => ref.id), access, 'Problem reopened');
    }
    return this.save(record, episode, access);
  }

  async process(args, access, agent) {
    const key = `${access.owner}:${access.domain}:${args.id}`;
    if (this.running.has(key)) return { state: 'already-processing', id: args.id };
    const promise = this._process(args, access, agent); this.running.set(key, promise);
    try { return await promise; } finally { this.running.delete(key); }
  }

  async _process(args, access, agent) {
    args.signal?.throwIfAborted();
    const { record, episode } = this.get(args.id, access);
    if (!matches(episode, access)) throw new Error('Episode task binding changed');
    if (episode.state === 'archived') return { state: 'archived', id: record.id };
    const refs = [...new Map(episode.events.map(event => [event.source.id, event.source])).values()];
    const originals = this.originals(refs, access), fingerprint = digest(refs);
    if (episode.lastAttempt?.fingerprint === fingerprint && episode.state !== 'resolved_verified' && !args.force) return { state: episode.state, id: record.id, reason: 'No new evidence since prior bounded review' };
    if (episode.derivationAttempt === fingerprint && !args.force) return { state: episode.state, id: record.id, reason: 'Method derivation already attempted for this source version' };
    if (!this.engine.runtime?.reviewProblemEpisode) return { state: 'verification_pending', id: record.id, reason: 'AI review route unavailable; originals retained' };
    if (Buffer.byteLength(JSON.stringify(originals)) > (this.engine.config.experienceReviewBytes ?? 96000)) return { state: 'verification_pending', id: record.id, reason: 'Episode exceeds bounded review input; split or provide a narrower original set' };
    // Independent review is an engine constraint, not a caller convention: the session that
    // produced the evidence cannot also certify it. Without this, any direct episodes.process
    // call (the tool surface, idle derivation) could self-approve.
    const producerSessions = new Set(originals.map(original => original.metadata?.session).filter(session => typeof session === 'string'));
    const reviewerSession = agent?.session?.id;
    if (typeof reviewerSession === 'string' && producerSessions.has(reviewerSession)) {
      // A scheduler that owns an independent review context can supply it explicitly; otherwise
      // this stays a blocker rather than silently reviewing the producer's own work.
      if (typeof args.reviewer !== 'function') {
        return { state: 'verification_pending', id: record.id, blocked: 'independent-reviewer-unavailable',
          reason: 'Independent review required; the producing session cannot review its own evidence' };
      }
    }
    if (!this.reserveCall(access, { episode, originals })) return { state: 'budget-held', id: record.id };
    const review = await (typeof args.reviewer === 'function'
      ? args.reviewer({ episode: structuredClone(episode), originals, signal: args.signal })
      : this.engine.runtime.reviewProblemEpisode({ episode: structuredClone(episode), originals, signal: args.signal }, agent));
    args.signal?.throwIfAborted();
    if (this.get(record.id, access).record.version !== record.version) throw new Error('Episode changed during review; discard late result');
    this.originals(refs, access);
    if (!review || !['resolved', 'unresolved', 'unknown'].includes(review.outcome) || !boundedText(review.reason)) throw new Error('Malformed episode review');
    const validIds = new Set(originals.map(r => r.id));
    const verificationIds = [...new Set(review.verificationIds ?? [])], fixIds = [...new Set(review.fixIds ?? [])];
    if ([...verificationIds, ...fixIds].some(id => !validIds.has(id))) throw new Error('Episode review introduced an unavailable source');
    const fixes = fixIds.map(id => originals.find(r => r.id === id));
    const verifications = verificationIds.map(id => originals.find(r => r.id === id));
    // Sequence numbers are comparable only inside one captured session. A model cannot
    // promote a failed result or a self-report to an applied fix, or reuse old checks after reopening.
    const passed = review.outcome === 'resolved' && review.originalGoalVerified === true && fixes.length > 0 && verifications.length > 0
      && fixes.every(r => r.metadata.actor === 'tool' && (r.metadata.eventType === 'tool/call'
        || r.metadata.eventType === 'tool/result' && r.metadata.isError === false))
      && verifications.every(r => r.metadata.actor === 'tool' && r.metadata.eventType === 'tool/result' && r.metadata.isError === false
        && !episode.reopenedSources?.includes(r.id)
        && fixes.every(fix => this.observedAfter(r, fix)));
    episode.lastAttempt = { fingerprint, at: new Date().toISOString(), reason: boundedText(review.reason) };
    episode.state = passed ? 'resolved_verified' : review.outcome === 'unresolved' ? 'unresolved' : 'verification_pending';
    episode.verification = passed ? { reviewer: 'ai-source-review-v1', checkedObject: 'Original goal and observed verification in this episode only',
      verification: verificationIds.map(id => pin(originals.find(r => r.id === id))), fix: fixIds.map(id => pin(originals.find(r => r.id === id))),
      limitations: boundedText(review.limitations) || 'No claim of general applicability or causal attribution', reason: boundedText(review.reason) } : null;
    let current = this.save(record, episode, access);
    if (!passed || args.extract === false) return { state: episode.state, id: current.id, version: current.version, review };
    if (!this.engine.runtime?.proposeMemories || originals.length > 30) return { state: episode.state, id: current.id, version: current.version, methodState: 'bounded-extraction-deferred' };
    if (!this.reserveCall(access, originals, this.engine.config.extractionTokens ?? 1400)) return { state: 'budget-held', id: current.id, resolved: true };
    const extracted = await this.engine._extract({ records: originals.map(r => r.id), eventType: 'successful-procedure', signal: args.signal }, access, agent, `episode:${record.id}:${fingerprint}`);
    const methods = [], skillResults = [], methodResults = [];
    for (const candidate of extracted.candidates.filter(r => r.kind === 'METHOD').slice(0, 1)) {
      args.signal?.throwIfAborted(); this.originals(refs, access);
      const alreadyAdopted = this.store.read(candidate.id, access);
      if (!(alreadyAdopted?.record.status === 'active' && alreadyAdopted.status === 'verified') && !this.reserveCall(access, { candidate, originals })) return { state: 'budget-held', id: current.id, resolved: true };
      const adopted = alreadyAdopted?.record.status === 'active' && alreadyAdopted.status === 'verified' ? { state: 'committed' }
        : await this.engine.automaticMemory.consider(candidate, access, agent, { signal: args.signal, originals: originals.map(pin),
          guard: () => { if (this.get(record.id, access).record.version !== current.version) throw new Error('Episode changed before method admission'); } });
      methodResults.push({ id: candidate.id, state: adopted.state, ...(adopted.code ? { code: adopted.code } : {}), ...(adopted.reason ? { reason: adopted.reason } : {}) });
      if (adopted.state === 'committed') {
        const method = this.store.read(candidate.id, access).record; methods.push(pin(method));
        const settings = this.engine.settings({}, access);
        if (settings.skillGenerationEnabled !== false && this.engine.skills) {
          try {
            const generated = this.engine.skills.generate({ id: method.id }, access);
            const skill = settings.skillAutoActivate !== false ? this.engine.skills.activate({ id: generated.id }, access) : generated;
            skillResults.push({ id: skill.id, state: skill.state });
          } catch (error) { skillResults.push({ methodId: method.id, state: 'deferred', reason: String(error.message).slice(0, 1000) }); }
        }
      }
    }
    const latest = this.get(record.id, access);
    if (latest.record.version !== current.version) throw new Error('Episode changed during skill preparation');
    episode.derivedMethods = [...new Map([...episode.derivedMethods, ...methods].map(ref => [ref.id, ref])).values()];
    episode.derivationAttempt = fingerprint;
    episode.skillResults = skillResults;
    episode.methodResults = methodResults;
    current = this.save(current, episode, access);
    return { state: episode.state, id: current.id, version: current.version, methods, skills: skillResults, methodResults, methodState: methods.length ? 'verified-and-adopted' : 'candidate-or-insufficient-evidence' };
  }

  async processPending(access, agent, options = {}) {
    const settings = this.engine.settings({}, access);
    if (settings.paused || settings.experienceLearningEnabled === false) return { state: 'disabled' };
    const next = this.list({ currentOnly: true, limit: 100 }, access).items.find(item => (openStates.has(item.episode.state) || item.episode.state === 'resolved_verified' && !item.episode.derivationAttempt)
      && item.episode.events.some(event => { const source = this.store.read(event.source.id, access); return source?.record.metadata.eventType === 'tool/result' && source.record.metadata.isError === false; })
      && (item.episode.state === 'resolved_verified' || item.episode.lastAttempt?.fingerprint !== digest([...new Map(item.episode.events.map(event => [event.source.id, event.source])).values()])));
    return next ? this.process({ id: next.id, ...options }, access, agent) : { state: 'idle' };
  }

  dispatch(operation, args, access, agent) {
    if (operation === 'list') return this.list(args, access);
    if (operation === 'get') return this.get(args.id, access);
    if (operation === 'start') return this.start(args, access);
    if (operation === 'append') return this.append(args, access);
    if (operation === 'reopen' || operation === 'archive') return this.transition(args, access, operation === 'reopen' ? 'reopened' : 'archived');
    if (operation === 'process') return this.process(args, access, agent);
    throw new Error('Unknown problem episode operation');
  }
}
