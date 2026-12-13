import { historyImportRoute } from './history-import.mjs'
import { HostRuntime } from './host-runtime.mjs'
import { MEMORY_CONTEXT_CONTRACT } from './host-compaction-control.mjs'
import { hostCompatibility as observeHostCompatibility } from './host-compat.mjs'
import { randomUUID } from 'node:crypto'
import { BUILD_ID } from './build-info.mjs'
import { StoneEngine } from './engine.mjs'
import { Config, resolveConfig } from './config.mjs'
import { accessFor, reconcileRecall, RECALL_NOTICE_SUMMARY, managementRoute, normalizeEvent, runtimeIdentity, toolDefinition, PACKAGE, PLUGIN, VERSION } from './adapter.mjs'
import { inheritGoal, goalHandoffNotice } from './goal-handoff.mjs'
import { AsyncRecall, prepareRecallInput } from './async-recall.mjs'
import { isDeepStrictEqual } from 'node:util'
import { AUTHORIZED_GRANTS } from './policy.mjs'
import { activityFailure } from './activity.mjs'

export { Config }
export const name = PLUGIN
export const inject = []

const AUTO_WORK_MODE_WAIT_MS = 400

async function matchWorkMode(input, relate) {
  const signal = AbortSignal.any([input.signal, AbortSignal.timeout(AUTO_WORK_MODE_WAIT_MS)])
  signal.throwIfAborted()
  let stop
  const cancelled = new Promise((_, reject) => {
    stop = () => reject(signal.reason)
    signal.addEventListener('abort', stop, { once: true })
  })
  try {
    return await Promise.race([Promise.resolve().then(() => {
      signal.throwIfAborted()
      return relate({ ...input, signal })
    }), cancelled])
  } finally {
    signal.removeEventListener('abort', stop)
  }
}

/** Connect the engine through effect-owned host extensions and the versioned
 * native automatic-compaction compatibility adapter. */
export function apply(ctx, input) {
  const deployment = resolveConfig(input)
  const identity = runtimeIdentity(deployment)
  const engine = new StoneEngine({ ...deployment, maxContextTokens: deployment.recallTokens, ...identity })
  const config = engine.config
  const state = { enabled: config.enabled, errors: [], capabilities: { capture: config.capture, recall: config.autoRecall, tools: false, management: false, fullRequestBudget: false, hostCompactionReplacement: false } }
  state.build={id:BUILD_ID,version:VERSION,loadedAt:new Date().toISOString(),instanceId:randomUUID(),boundary:'loaded-plugin-entry'}
  // Startup compatibility guard. It observes the running host release, records a
  // diagnoseable status, and gates host-internal ownership through the corridor
  // declared in lib/host-compat.mjs. An unreadable host must never fail loading:
  // observation degrades to `unknown` and every local feature keeps working.
  state.compatibility = observeHostCompatibility()
  if (state.compatibility.state !== 'verified') console.warn(`[${PACKAGE}] host-compatibility: ${state.compatibility.diagnostic}`)
  const queries = new Map()
  const delivered = new Map()
  const toolNames = new Map()
  const automaticRecall = new AsyncRecall(engine.store)
  const recallBudgetHolds = new WeakMap()
  const recallReceipts = new WeakMap()
  const RECALL_HOLD_MILLIS = 60_000
  const vaultRevision = engine.store.db.prepare('SELECT total_changes() AS local, data_version AS external FROM pragma_data_version')
  let disposed = false
  const failure = (phase, error, agent, activityReported = false) => {
    const item = { phase, message: String(error?.message ?? error).slice(0, 500), time: new Date().toISOString(),
      nonBlocking: phase !== 'stream-contract', session: (agent?.session ?? agent)?.id }
    const previous=state.errors.findLast(row=>row.phase===phase && row.message===item.message && row.session===item.session)
    if(previous) { previous.count=(previous.count??1)+1;previous.lastTime=item.time;return }
    state.errors.push(item)
    if (state.errors.length > 20) state.errors.shift()
    if (agent && !activityReported && item.nonBlocking && phase !== 'delivery-check') try {
      const access=engine.resolveAccess(accessFor(agent,identity))
      const capture = phase === 'capture' || phase === 'capture-oversize';
      const activity=engine.activity?.start(capture ? 'capture' : 'context',capture ? 'archive' : 'context',access)
      engine.activity?.finish(activity,'unknown',{technical:'OPTIONAL_PLUGIN_FAILURE',detail:'task-continues',
        phase, cause: activityFailure(error).technical})
    } catch { /* Reporting must never replace the original task outcome. */ }
    console.warn(`[${PACKAGE}] ${phase}: ${item.message}`)
  }
  const runtime = new HostRuntime(ctx, engine, identity, config, state, failure)
  engine.setRuntime?.(runtime)
  ctx.inject(['systemPrompt'], promptCtx => {
    promptCtx.systemPrompt.section({ name: 'sakayorilove-origin-stone:memory-context', order: 9500, interpolate: false,
      text: ({ scope }) => {
        if (!scope?.session || !state.enabled) return ''
        try {
          const settings = engine.settings({}, runtime.access(scope))
          return !settings.paused && (settings.captureEnabled || settings.recallEnabled) ? MEMORY_CONTEXT_CONTRACT : ''
        } catch(error) {failure('optional-system-prompt',error,scope);return ''}
      } })
  })
  ctx.on('agent/request', (payload, next) => runtime.requestConfig(payload, next), { prepend: true })
  ctx.on('agent/request-error', (payload, next) => runtime.requestError(payload, next), { prepend: true })
  ctx.on('agent/status', ({ agent, status }) => { if (status === 'idle') runtime.overflowRetries.delete(agent) })
  ctx.on('system-prompt/assemble', async (assembly, context, next) => {
    const accepted=await next();try {runtime.observeAssembly(accepted,context)}catch(error){failure('assembly-observation',error)}return accepted
  })
  ctx.on('agent/turn-stopping', async payload => {
    try { return await runtime.stopping(payload) }
    catch(error) {if(payload.signal?.aborted)throw error;failure('optional-stopping',error,payload.agent)}
    finally {try {runtime.scheduleMemory(payload.agent)}catch(error){failure('memory-schedule',error,payload.agent)}}
  })
  ctx.effect(() => () => { disposed = true; automaticRecall.close(); runtime.close(); queries.clear(); delivered.clear(); toolNames.clear(); engine.close() })
  ctx.provide('sakayoriloveOriginStone', { engine, state, runtime, version: VERSION, build:state.build, identity,
    contextControl: agent => runtime.control(runtime.access(agent)) })

  ctx.on('session/event', (session, event) => {
    if (event?.type === 'assistant/message') {
      const agent = ctx.get('agents')?.get(session.id)
      if (agent) runtime.overflowRetries.delete(agent)
    }
    if (disposed || !state.enabled || !config.capture) return
    if (['assistant/message', 'assistant/attempt'].includes(event?.type)) {
      try {
        const access = engine.resolveAccess(accessFor(session, identity)), settings = engine.settings({}, access)
        if (!settings.paused && settings.captureEnabled) engine.usageLedger.recordMain(session, event, access)
      } catch (error) { failure('usage-ledger', error) }
    }
    try {
      if (event?.type === 'compaction/summary') recallBudgetHolds.delete(session)
      if (event?.type === 'tool/call' && event.data?.callId) toolNames.set(`${session.id}:${event.data.callId}`, event.data.name ?? event.data.toolName)
      const normalized = normalizeEvent(session, event, config.archiveMaxBytes ?? config.maxEventBytes)
      if (normalized?.toolCallId && !normalized.toolName) normalized.toolName = toolNames.get(`${session.id}:${normalized.toolCallId}`)
      if (event?.type === 'tool/result' && normalized?.toolCallId) toolNames.delete(`${session.id}:${normalized.toolCallId}`)
      if (normalized?.toolName === 'dsh_origin_stone') return
      if (!normalized || normalized.omitted) {
        if (normalized?.omitted) {
          const access = engine.resolveAccess(accessFor(session, identity)), settings = engine.settings({}, access)
          if (!settings.paused && settings.captureEnabled) {
            engine.archive.assertWriteCapacity()
            engine.archive.observe(normalized, access)
            failure('capture-oversize', new Error(`event ${normalized.id} has ${normalized.originalBytes} bytes; plugin archive is incomplete; host log availability must be checked`), session)
          }
        }
        return
      }
      const access = engine.resolveAccess(accessFor(session, identity))
      engine.capture(normalized, access)
      if (normalized.actor === 'user') { queries.set(session.id, normalized.text); engine.memoryScheduler.preempt(access) }
    } catch (error) { failure('capture', error, session) }
  })

  const prepareStep = async (payload, next) => {
    if (!disposed && state.enabled) {
      if (config.capture) {
        try {
          const access=runtime.access(payload.agent)
          engine.captureProcessing.reconcile(access)
          engine.captureProcessing.drain(access)
        } catch (error) { failure('capture-processing', error, payload.agent) }
      }
      try { runtime.automaticControl(payload.agent) } catch (error) {
        if (payload.signal.aborted) throw error
        failure('automatic-context', error, payload.agent)
        if (state.context[payload.agent.session.id]?.status !== 'native-switched-checkpoint-unavailable') state.context[payload.agent.session.id] = { status: 'retained-old-surface', reason: error.message }
      }
    }
    let decision = await next()
    if (disposed || !state.enabled || decision?.kind !== 'enter') return decision
    if (payload.step === 1) try {
      const allowed = () => !disposed && state.enabled && !engine.settings({}, runtime.access(payload.agent)).paused
      const handoff = allowed() ? await inheritGoal(ctx, payload, identity, allowed) : undefined
      if (handoff) {
        if (!['inherited', 'target-already-has-goal'].includes(handoff.status))
          failure('goal-handoff', new Error(handoff.status), payload.agent)
        decision = { ...decision, messages: [...decision.messages, { id: `origin-stone-${randomUUID()}`, role: 'user',
          content: [{ type: 'text', text: goalHandoffNotice(handoff) }],
          source: { kind: `${PACKAGE}-goal-handoff`, form: 'notice', summary: '源石：目标接续结果' } }] }
      }
    } catch (error) {
      payload.signal.throwIfAborted()
      failure('goal-handoff', new Error('Source goal lookup or host goal creation failed'), payload.agent)
    }
    if (config.autoRecall) try {
      const restored = runtime.restore(payload.agent)
      if (restored) decision = { ...decision, messages: [...decision.messages, restored] }
    } catch (error) { failure('recall-restore', error, payload.agent) }
    return decision
  }

  const prepareRecall = async (payload, decision) => {
    if (!config.autoRecall) return decision
    try {
      payload.signal.throwIfAborted()
      const agent = payload.agent
      const access = engine.resolveAccess(accessFor(agent, identity))
      const recordRecall = (status, count = 0) => {
        const prior = recallReceipts.get(agent.session)
        if (status !== 'delivered' && status !== 'invalidated' && prior?.status === status && prior.task === access.task) return
        try {
          engine.contextAccounting.recordContextEvent({ kind: 'recall', status, count }, access)
          recallReceipts.set(agent.session, { status, task: access.task })
        } catch (error) { failure('context-accounting', error, agent) }
      }
      const originalMessages = decision.messages
      // The current step's own user surface wins over the last captured event: on a step with no new
      // user message the cached text is still the right query, but when the decision carries the user's
      // latest instruction the cached earlier one must not override it.
      const decisionUser = decision.messages.filter(message => message.source?.kind === 'user')
        .map(message => message.content?.filter(block => block.type === 'text').map(block => block.text).join('\n') ?? '').join('\n')
      const capturedAtStepStart = queries.get(access.session)
      const query = decisionUser.trim() ? decisionUser : capturedAtStepStart ?? ''
      const seen = new Set()
      // deriveMessages is the host's effective surface (including native shadowing), not its raw log.
      const history = [...(agent.session.deriveMessages?.() ?? []), ...decision.messages].filter(message => {
        const key = message.id ?? JSON.stringify(message)
        if (seen.has(key)) return false
        seen.add(key); return true
      })
      const messages = runtime.efficiency.recallMessages(agent, history, access)
      const settings = engine.settings({}, access)
      const recallEnabled = !settings.paused && settings.recallEnabled
      const heldUntil = recallBudgetHolds.get(agent.session) ?? 0
      const held = heldUntil > Date.now()
      if (heldUntil && !held) recallBudgetHolds.delete(agent.session)
      const generation = agent.session.surface.replaceGeneration
      const workModeResolution = recallEnabled && !held && settings.workModesEnabled
        ? await engine.workModes.resolve({ latestUserText: query, messages, signal: payload.signal,
          semanticEnabled: settings.contextualRecallEnabled && !!decisionUser.trim() }, access, {
          relate: async input => {
            try {
              return await matchWorkMode(input, scoped => runtime.relateMemories(scoped, agent))
            } catch (error) {
              payload.signal.throwIfAborted()
              failure('work-mode-semantic', error, agent)
              return undefined
            }
          },
        })
        : { status: 'suppressed', selected: [] }
      payload.signal.throwIfAborted()
      // A user message that arrived while this step was resolving supersedes the query already used;
      // the next step resolves it. Compare against the query actually used, not the current decision text.
      if (disposed) return decision
      if (queries.get(access.session) !== capturedAtStepStart || agent.session.surface.replaceGeneration !== generation) {
        if (recallEnabled) recordRecall('stale')
        return decision
      }
      const requestedQuery = workModeResolution.intent?.query ?? query
      const recallQuery = requestedQuery.length <= 10000 ? requestedQuery
        : `${requestedQuery.slice(0, 4000)}\n${requestedQuery.slice(-5999)}`
      let view = {}
      let recallStatus = recallEnabled ? held ? 'budget-held' : 'empty' : null
      if (recallEnabled && !held) {
        const capacity = await runtime.budget(agent, decision.messages, payload.signal, undefined, { forRecall: true })
        if (disposed) return decision
        if (queries.get(access.session) !== capturedAtStepStart || agent.session.surface.replaceGeneration !== generation) {
          recordRecall('stale')
          return decision
        }
        const policy = runtime.contextPolicyFor(agent, capacity)
        const adaptive = policy.adaptive && runtime.control(access).automaticCompaction
        const recallReserve = adaptive ? Math.min(capacity.output, config.outputReserve) : capacity.output
        const recallWindow = adaptive ? Math.max(0, Math.min(policy.contextWorkingLimitTokens,
          (capacity.physicalWindow ?? Infinity) - capacity.output + recallReserve)) : capacity.window
        const { inputTokens, estimator, completeInputKnown } = capacity.recallMeasurement ?? capacity
        const budget = { inputTokens, estimator, completeInputKnown }
        const input = prepareRecallInput(messages, budget)
        if (!input) {
          recallStatus = 'budget-held'
          failure('recall-input-budget', new Error('Automatic recall skipped: oversized request surface without a complete input measurement'), agent)
        } else {
          const currentSettings = engine.settings({}, access)
          if (['paused', 'recallEnabled', 'workModesEnabled', 'contextualRecallEnabled', 'maxContextTokens', 'safetyReserve'].some(key => currentSettings[key] !== settings[key])) {
            recordRecall('stale')
            return decision
          }
          const revision = vaultRevision.get()
          const grants = engine.store.scope.resolve(access)[AUTHORIZED_GRANTS]
          const { status, intent, exceptions, clarification, coverage, selected = [] } = workModeResolution
          const modePins = { status, intent, exceptions, clarification, coverage,
            selected: selected.map(({ record: { id, version, hash } }) => ({ record: { id, version, hash } })) }
          const activity = engine.activity?.start('context', 'context', access)
          const result = await automaticRecall.run({ ...input, query: recallQuery, latestUserText: recallQuery, workModeResolution: modePins,
            contextWindow: recallWindow, outputReserve: recallReserve, safetyReserve: config.safetyReserve,
            maxTokens: settings.maxContextTokens, workModesEnabled: settings.workModesEnabled,
            contextualRecallEnabled: settings.contextualRecallEnabled, bounded: true }, access, budget, payload.signal)
          if (disposed) return decision
          const currentAccess = engine.resolveAccess(accessFor(agent, identity))
          const currentScope = queries.get(access.session) === capturedAtStepStart && agent.session.surface.replaceGeneration === generation
            && isDeepStrictEqual(access, currentAccess)
          const current = currentScope && isDeepStrictEqual(revision, vaultRevision.get())
            && isDeepStrictEqual(grants, engine.store.scope.resolve(currentAccess)[AUTHORIZED_GRANTS])
          if (payload.signal.aborted) engine.activity?.finish(activity, 'cancelled', { technical: 'ABORT_ERR' })
          else if (!currentScope || result.state === 'done' && !current)
            engine.activity?.finish(activity, 'cancelled', { technical: 'RECALL_STALE', detail: 'recall-stale' })
          else if (result.state === 'done') engine.activity?.finish(activity, 'succeeded', {
            count: result.pack.records.length, unit: '条', detail: result.pack.records.length ? 'context-prepared' : 'context-empty' })
          else if (result.state === 'timeout' || result.state === 'error')
            engine.activity?.finish(activity, 'unknown', { technical: 'OPTIONAL_PLUGIN_FAILURE', detail: 'task-continues',
              phase: result.state === 'timeout' ? 'recall-slow' : 'recall-worker',
              cause: result.state === 'timeout' ? 'TIMEOUT' : 'OPERATION_FAILED' })
          else engine.activity?.finish(activity, 'cancelled', { technical: 'ABORT_ERR' })
          payload.signal.throwIfAborted()
          if (!currentScope) { recordRecall('stale'); return decision }
          if (result.state === 'timeout') {
            recallStatus = 'budget-held'
            recallBudgetHolds.set(agent.session, Date.now() + RECALL_HOLD_MILLIS)
            failure('recall-slow', new Error(`Automatic recall exceeded ${automaticRecall.deadline}ms; held for ${RECALL_HOLD_MILLIS}ms`), agent, true)
          } else if (result.state === 'budget-held') {
            recallStatus = 'budget-held'
          } else if (result.state === 'error') {
            recallStatus = 'failed'
            failure('recall-worker', new Error(result.error), agent, true)
          } else if (result.state === 'done' && current) {
            view = result.pack
            if (view.budget?.state === 'host-input-over-budget' || !view.text && view.omitted?.some(item => item.reason === 'budget')) recallStatus = 'budget-held'
            if (view.curationError) failure('curated-recall', new Error('Curated recall is temporarily unavailable'), agent)
            engine.rememberContext(view, access)
          } else recallStatus = 'stale'
        }
      }
      if (view.budget?.criticalState) {
        state.criticalContext ??= {}
        state.criticalContext[access.session] = { state: view.budget.criticalState, omitted: view.criticalOmissions.length }
        if (view.budget.criticalState === 'unsatisfiable') {
          failure('recall-critical-budget', new Error('Optional memory cannot fit; original task continues without this recall injection'), agent)
          recordRecall('budget-held')
          return { ...decision, messages: originalMessages }
        }
      } else if (state.criticalContext) delete state.criticalContext[access.session]
      const previous = delivered.get(access.session)
      const noticeVisible = previous?.noticeId && messages.some(message => message.id === previous.noticeId)
      const prior = previous && !noticeVisible && (previous.generation !== generation || history !== messages)
        ? { ...previous, digest: null, noticeId: undefined } : previous
      const delivery = reconcileRecall(engine, access, prior, view)
      payload.signal.throwIfAborted()
      // Reuse an identical, still-authorized notice on the effective surface. A new
      // invalidation or source version still requires its own delivery.
      const reusable = delivery.recallSources.length && delivery.text === view.text
        ? messages.findLast(message => message.id && message.role === 'user'
          && message.source?.kind === PACKAGE && message.source.form === 'notice'
          && message.source.summary === RECALL_NOTICE_SUMMARY
          && isDeepStrictEqual(message.source.recallSources, delivery.recallSources)
          && message.content?.length === 1 && message.content[0].type === 'text'
          && message.content[0].text === delivery.text)
        : undefined
      const text = reusable ? '' : delivery.text
      const noticeId = reusable?.id ?? (text.trim() ? `origin-stone-${randomUUID()}` : undefined)
      delivered.set(access.session, { ...delivery.state, generation,
        noticeId: delivery.state.digest !== prior?.digest ? noticeId : prior?.noticeId })
      if (!text.trim()) {
        if (recallStatus) recordRecall(recallStatus === 'empty' && (noticeVisible || view.text?.trim()) ? 'unchanged' : recallStatus)
        return decision
      }
      const activity = engine.activity?.start('recall', '当前会话的模型请求', access)
      const updated = { ...decision, messages: [...decision.messages, { id: noticeId, role: 'user',
        content: [{ type: 'text', text }], source: { kind: PACKAGE, form: 'notice', summary: RECALL_NOTICE_SUMMARY,
          recallSources: delivery.recallSources } }] }
      if (delivery.state.digest !== prior?.digest && view.records?.length) {
        engine.recordUsage([], view.records, access, { purpose: 'auto-recall' })
      }
      if (view.text?.trim() && delivery.state.digest !== prior?.digest) recordRecall('delivered', view.records?.length ?? 0)
      else recordRecall('invalidated', delivery.invalid.length)
      engine.activity?.finish(activity, 'succeeded', { metrics: [{ label: '提供文字', value: text.length, unit: '字符' }, { label: '失效来源提醒', value: delivery.invalid.length, unit: '条' }] })
      return updated
    } catch (error) {
      if (payload.signal.aborted) throw error
      failure('recall', error, payload.agent)
      return decision
    }
  }

  // Wrap downstream rewrites so the guard sees the same chunks as the durable agent stream.
  ctx.on('llm/stream', (options, next) => runtime.stream(options, next), { prepend: true })

  ctx.inject(['llm', 'agents'], runtimeCtx => {
    runtime.efficiency.register(runtimeCtx, id => runtimeCtx.agents.get(id))
  })
  ctx.on('agent/pre-step', async (payload, next) => {
    const contextBoundary = { began: performance.now(), stages: {} }
    let decision = await prepareStep(payload, next)
    if (disposed || !state.enabled || decision?.kind !== 'enter') return decision
    // Finalize recall once against the settled context surface.
    const endDecoding = engine.store.beginDecoding()
    try { await runtime.beforeStep({ ...payload, messages: decision.messages, contextBoundary }) } catch (error) {
      if (payload.signal.aborted) throw error
      failure('automatic-context', error, payload.agent)
      if (state.context[payload.agent.session.id]?.status !== 'native-switched-checkpoint-unavailable') state.context[payload.agent.session.id] = { status: 'retained-old-surface', reason: error.message }
    } finally { endDecoding(); state.runtimeMetrics.contextBoundary = { ...contextBoundary.stages, totalMs: performance.now() - contextBoundary.began } }
    decision = await prepareRecall(payload, decision)
    try {
      const guidance = runtime.takeContextGuidance(payload.agent)
      if (guidance) decision.messages = [...decision.messages, guidance]
    } catch (error) { failure('context-guidance', error, payload.agent) }
    return decision
  }, { prepend: true })
  ctx.inject(['skills'], skillCtx => {
    engine.skills.registerHost(skillCtx, agent => engine.resolveAccess(accessFor(agent, identity)))
  })
  ctx.inject(['tools'], toolCtx => {
    toolCtx.tools.register(toolDefinition(engine, identity, state))
    state.capabilities.tools = true
    toolCtx.effect(() => () => { state.capabilities.tools = false })
  })
  if (config.management) ctx.inject(['connection', 'agents'], apiCtx => {
    if (!apiCtx.connection.fetch?.register) throw new Error('源石需要当前宿主 owner-authenticated Fetch registry')
    // The host throws when an exact Fetch route path is already registered. A profile that still
    // carries an older Origin Stone composition would otherwise make this plugin fail to activate
    // entirely, so the panel could never connect. Report the collision instead of dying, and keep
    // the rest of the plugin (capture, tools, skills) working.
    try {
      apiCtx.connection.fetch.register(managementRoute(engine, identity, state, apiCtx.agents, config,
        historyImportRoute(apiCtx, engine, identity, config)))
      state.capabilities.management = true
      apiCtx.effect(() => () => { state.capabilities.management = false })
    } catch (error) {
      state.capabilities.management = false
      state.errors.push({ scope: 'management-route', code: 'MANAGEMENT_ROUTE_TAKEN',
        message: String(error?.message ?? error).slice(0, 500),
        guidance: 'Another Origin Stone entry already owns the management route in this profile; remove the duplicate bundle.' })
    }
  })
}
