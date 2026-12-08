import { VERSION } from './version.mjs';
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { observedHostIdentity } from './host-identity.mjs'
import { functionalSchema } from './functional-settings.mjs'
import { normalizeScopedSearch } from './scoped-recall.mjs'

export const PACKAGE = 'dsh-origin-stone'
export const PLUGIN = 'sakayorilove-origin-stone'
export const API_PATH = '/api/plugins/sakayorilove-origin-stone'
export { VERSION } from './version.mjs';
const TOOL = 'dsh_origin_stone'
const SCOPED_SEARCHES_PER_TURN = 4
const hash = value => createHash('sha256').update(value).digest('hex')

/** Resolve storage independently from the Web profile and reject inherited mismatches. */
export function runtimeIdentity(config, env = process.env, home = homedir()) {
  const normalHome = resolve(home, '.dsh')
  const inherited = env.DSH_HOME?.trim()
  if (config.domain === 'desktop' && inherited && resolve(inherited) !== normalHome) {
    throw new Error('源石：desktop 运行发现不同 DSH_HOME，拒绝连接 Web/其他 home；请清理继承环境')
  }
  const root = config.root?.trim() || join(normalHome, 'origin-stone')
  if (!isAbsolute(root)) throw new TypeError('源石：root 必须为绝对路径')
  const domain = config.domain
  const owner = config.owner?.trim() || `local:${hash(home).slice(0, 24)}`
  return { root: resolve(root), owner, domain }
}

/** Derive every security identity from a host Session, never tool arguments. */
export function accessFor(sessionOrAgent, identity, admin = false, toolSet) {
  const session = sessionOrAgent?.session ?? sessionOrAgent
  const id = session?.id
  const cwd = session?.header?.cwd ?? session?.meta?.cwd ?? session?.cwd
  if (typeof id !== 'string' || !id || typeof cwd !== 'string' || !cwd.trim()) {
    throw new Error('源石：调用缺少可信宿主会话或工作目录')
  }
  const normalized = process.platform === 'win32' ? cwd.replaceAll('\\', '/').toLowerCase().replace(/\/+$/, '') : resolve(cwd)
  const workspace = `ws:${hash(normalized).slice(0, 32)}`
  return { owner: identity.owner, domain: identity.domain, project: `project:${hash(normalized).slice(0, 32)}`, workspace,
    session: id, mode: 'real', admin,
    availableTools: availableToolsFor(sessionOrAgent, toolSet),
    environment: { platform: process.platform, node: process.versions.node, ...observedHostIdentity(), workspace },
  }
}

/** Read actual per-Agent capability visibility and current step admission, never caller JSON. */
export function availableToolsFor(agent, toolSet) {
  const tools = agent?.ctx?.tools
  if (typeof tools?.definitions !== 'function' || typeof tools?.executable !== 'function') return undefined
  return tools.definitions(agent, toolSet).filter(definition => tools.executable(definition.name, agent, toolSet))
    .map(definition => definition.name)
}

export const RECALL_NOTICE_SUMMARY = '源石：按范围核查的证据与接续状态'

function matchesRecallSource(current, reference) {
  const record = current?.record
  return record?.status === 'active' && record.version === reference.version
    && record.hash === reference.hash && current.status === reference.status
}

/** Project only plugin-owned recall notices. A legacy notice has no trusted source set. */
export function projectRecallMessages(messages, read) {
  if (!messages.some(message => message.source?.kind === PACKAGE && message.source.summary === RECALL_NOTICE_SUMMARY)) return messages
  const current = new Map()
  const projected = messages.filter(message => {
    const source = message.source
    if (source?.kind !== PACKAGE || source.summary !== RECALL_NOTICE_SUMMARY) return true
    return Array.isArray(source.recallSources) && source.recallSources.every(reference => {
      if (typeof reference?.id !== 'string') return false
      if (!current.has(reference.id)) current.set(reference.id, read(reference.id))
      return matchesRecallSource(current.get(reference.id), reference)
    })
  })
  return projected.length === messages.length ? messages : projected
}

/** Revalidate every earlier delivery even when fresh recall is empty or budget-held. */
export function reconcileRecall(engine, access, previous, view = {}) {
  const retained = []
  const invalid = []
  for (const reference of previous?.sources ?? []) {
    let current
    try { current = engine.read(reference.id, access) } catch { current = null }
    const record = current?.record
    if (!matchesRecallSource(current, reference)) {
      invalid.push({ id: reference.id, version: reference.version, currentVersion: record?.version ?? null,
        state: record?.status ?? 'unavailable', status: current?.status ?? 'unavailable' })
    } else retained.push(reference)
  }
  const fresh = typeof view.text === 'string' ? view.text : ''
  const digest = fresh ? hash(fresh) : null
  const freshDelivery = fresh.trim() && digest !== previous?.digest ? fresh : ''
  const sources = new Map(retained.map(reference => [reference.id, reference]))
  const recallSources = freshDelivery ? (view.records ?? []).map(({ id, version, hash, status }) => ({ id, version, hash, status })) : []
  for (const reference of recallSources) sources.set(reference.id, reference)
  const notice = invalid.length ? '源石依据失效公告：以下此前注入的来源已变化、撤回或不可读，不得继续把旧版本作为当前依据；需要重新回读。公告不包含已删除正文。\n' + JSON.stringify(invalid) : ''
  return { text: [notice, freshDelivery].filter(Boolean).join('\n'),
    state: { digest: freshDelivery ? digest : previous?.digest ?? null, sources: [...sources.values()] }, invalid, recallSources }
}

/** Extract visible text only. Hidden reasoning, system prompts and binary blocks never enter the archive. */
export function visibleText(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.filter(block => block && block.type === 'text' && typeof block.text === 'string').map(block => block.text).join('\n')
}

/** Normalize public persisted events without capturing provider stream/reasoning fields. */
export function normalizeEvent(session, event, maxBytes = 524288) {
  if (!event || !Number.isSafeInteger(event.seq) || !['user/message', 'assistant/message', 'tool/call', 'tool/result'].includes(event.type)) return null
  const data = event.data ?? {}
  const time = typeof event.time === 'number' && Number.isFinite(event.time) ? new Date(event.time).toISOString() : event.time
  const message = event.type === 'user/message' ? data : data.message
  const source = message?.source
  const sourceKind = source?.kind
  if (sourceKind && sourceKind !== 'user' && sourceKind !== 'human' && event.type === 'user/message') return null
  if (source?.plugin === PACKAGE || sourceKind === PACKAGE || sourceKind === PLUGIN) return null
  let actor, text, toolCallId, toolName, isError
  if (event.type === 'tool/call') {
    actor = 'tool'; toolCallId = data.callId; toolName = data.name ?? data.toolName
    if (toolName === TOOL) return null
    text = JSON.stringify({ name: toolName ?? '', arguments: data.arguments ?? data.args ?? {} })
  } else {
    actor = event.type === 'user/message' ? 'user' : event.type === 'assistant/message' ? 'assistant' : 'tool'
    text = visibleText(message?.content)
    toolCallId = message?.toolCallId ?? source?.callId ?? data.callId
    toolName = source?.name ?? source?.toolName ?? data.name
    isError = source?.isError ?? data.isError ?? message?.isError
    if (toolName === TOOL) return null
  }
  if (!text.trim()) return null
  const bytes = Buffer.byteLength(text)
  // An oversize event is not silently presented as a complete original.
  if (bytes > maxBytes) return { id: `${session.id}:${event.seq}`, type: event.type, seq: event.seq, time,
    actor, text: '', sourceKind, toolCallId, toolName, isError, omitted: true, originalBytes: bytes }
  return { id: `${session.id}:${event.seq}`, type: event.type, seq: event.seq, time, actor, text,
    sourceKind, toolCallId, toolName, isError }
}

/** Human-facing diagnostics contain live scope identifiers, never unscoped archive bodies. */
export function liveScopes(agents) {
  return (agents?.list?.() ?? []).flatMap(agent => {
    const session = agent?.session
    const workspace = session?.header?.cwd ?? session?.meta?.cwd
    return typeof workspace === 'string' ? [{ sessionId: session.id, workspace }] : []
  })
}

export const TOOL_ACTIONS = ['knowledge', 'search', 'read', 'propose', 'revise', 'retract', 'task', 'checkpoint', 'restore', 'answer_check', 'diagnostics', 'outcome', 'utility', 'associate', 'select', 'route', 'audit', 'persona', 'rules', 'extract', 'context_status', 'context_request', 'context_read', 'work_mode', 'episode', 'skill']
export const ADMIN_ACTIONS = [...TOOL_ACTIONS, 'projects', 'architecture', 'archive', 'context_usage', 'erase', 'export', 'approve', 'replay', 'scope', 'correct', 'retention', 'recover', 'experiment', 'evaluation', 'memory', 'review', 'curation']

const string = { type: 'string' }, integer = { type: 'integer' }
const operationArguments = {
  work_mode: { properties: { operation: { type: 'string', enum: ['list','discover','define','resolve'] }, id: string, expectedVersion: integer, cursor: string, limit: integer,
    aliases: { type: 'array', items: string }, attitudes: { type: 'array', items: string }, stages: { type: 'array', items: string }, latestUserText: string, query: string, goal: string, stage: string } },
  episode: { properties: { operation: { type: 'string', enum: ['list','get','start','append','reopen','archive','process'] }, id: string, expectedVersion: integer, cursor: string, limit: integer, currentOnly: {type:'boolean'}, title: string, goal: string,
    sources: {type:'array',items:{oneOf:[string,{type:'object',properties:{id:string,version:integer},required:['id'],additionalProperties:false}]}}, symptom: string, role: string, reason: string } },
  skill: { properties: { operation: { type: 'string', enum: ['list','catalog','get','load','generate','activate','pause'] }, id: string, version: integer, cursor: string, limit: integer, query: string, reason: string } },
  knowledge: { properties: { operation: { type: 'string', enum: ['index', 'read', 'diagnostics'] }, query: string, id: string, maxTokens: integer, limit: integer, cursor: string, organizedCursor: string } },
  search: { properties: { collection: { type: 'string', enum: ['curated'] }, query: string, queries: { type: 'array', items: string }, projectHint: string, originSession: string,
    originSessions: { type: 'array', items: string }, recordVersion: integer, eventAfter: string, eventBefore: string,
    limit: integer, kind: string, kinds: { type: 'array', items: string }, statuses: { type: 'array', items: string }, includeInactive: { type: 'boolean' }, maxTokens: integer, cursor: string } },
  read: { properties: { id: string, version: integer, subject: string }, required: ['id'] },
  context_status: { properties: {} },
  context_request: { properties: { candidateId: string, reason: string, protectSeqs: { type: 'array', items: integer }, keepRefs: { type: 'array', items: string, maxItems: 4 } }, required: ['candidateId', 'reason'] },
  context_read: { properties: { blockId: string, recordId: string, version: integer, query: string, sourceType: { type: 'string', enum: ['user-message', 'assistant-message'] },
    cursor: { type: 'object', properties: { index: integer, offset: integer }, required: ['index', 'offset'], additionalProperties: false }, maxTokens: integer } },
}

async function validateOperation(action, input) {
  const contract = operationArguments[action]
  if (!contract) return
  const { validateJsonSchemaValue } = await import('@deepseek-ai/dsh-tools')
  const issues = validateJsonSchemaValue({ type: 'object', additionalProperties: false, ...contract }, input, action)
  if (issues.length) throw new TypeError(`Invalid ${action} arguments: ${issues.join('; ')}; see diagnostics for this operation's parameters`)
}

function reuseVisibleSearchEvidence(result, messages) {
  if (!result.records.length) return result
  const user = messages.findLastIndex(message => message.role === 'user' && (!message.source || message.source.kind === 'user'))
  if (user === -1) return result
  const current = new Map(result.records.filter(item => item.status === 'verified' && item.record.kind === 'E')
    .map(({ record }) => [record.id, JSON.stringify(record)]))
  const calls = new Set(), seen = new Set()
  for (const message of messages.slice(user + 1)) {
    if (message.role === 'assistant') {
      for (const part of message.content ?? []) if (part.type === 'tool-call' && part.name === TOOL) calls.add(part.id)
    } else if (message.role === 'tool' && !message.isError && calls.has(message.toolCallId) && message.content?.[0]?.type === 'text') {
      let prior
      try { prior = JSON.parse(message.content[0].text) } catch { continue }
      for (const item of Array.isArray(prior?.records) ? prior.records : []) {
        if (item.status === 'verified' && current.has(item.record?.id) && current.get(item.record.id) === JSON.stringify(item.record))
          seen.add(item.record.id)
      }
    }
  }
  if (!seen.size) return result
  const records = result.records.filter(({ record }) => !seen.has(record.id))
  const reused = result.records.filter(({ record }) => seen.has(record.id))
    .map(({ record }) => ({ id: record.id, version: record.version }))
  const reply = { ...result, records, reused, ...(records.length ? {} : { progress: 'already-visible' }) }
  return Buffer.byteLength(JSON.stringify(reply)) < Buffer.byteLength(JSON.stringify(result)) ? reply : result
}

/** Raw ToolDefinition owns input validation; all outputs stay canonical JSON. */
export function toolDefinition(engine, identity, state) {
  const scopedTurns = new WeakMap()
  const collaborationHelp = ['suggest', 'apply'].includes(engine.config?.contextCollaboration)
    ? ' 候选列出 evidenceRefs 时，可按 ID 和版本回读。允许多个候选时，context_request 可附带 keepRefs（最多 4 个本候选展示的证据 ID）。' : ''

  function search(args, access, agent) {
    const session = agent.session
    if (args.originSessions === undefined || args.collection === 'curated') {
      const messages = session.deriveMessages?.() ?? []
      return engine.modelSearch(args, access, messages, result => reuseVisibleSearchEvidence(result, messages))
    }

    const request = normalizeScopedSearch(args)
    const turn = agent.ctx?.agents?.turnBoundaryOf?.(session).openTurnStartSeq
    if (turn == null) return engine.modelSearch(args, access)

    let searches = scopedTurns.get(session)
    if (searches?.turn !== turn) {
      searches = { turn, keys: new Set() }
      scopedTurns.set(session, searches)
    }
    const key = JSON.stringify([access.project, access.task, request])
    const reason = searches.keys.has(key) ? 'duplicate-search'
      : searches.keys.size >= SCOPED_SEARCHES_PER_TURN ? 'turn-search-budget' : null
    if (reason) return { status: 'no-progress', reason, records: [], nextCursor: null,
      guidance: reason === 'duplicate-search' ? 'Use the prior results or follow another evidence lead.'
        : 'Answer using evidence already returned and report any remaining gap.' }

    const result = engine.modelSearch(args, access)
    searches.keys.add(key)
    return reuseVisibleSearchEvidence(result, session.deriveMessages?.() ?? [])
  }

  return {
    name: TOOL,
    description: '源石：查找当前授权范围内的历史证据、回读原文与管理当前上下文。回忆过去：先从已给出的原文逐条提取与问题有关的事实，按来源比较时间和更正，证据足够便作答；还有具体缺口才 search/read。knowledge 的 index/read 可按主题浏览当前可见内容，pending 是待核对候选，不是生效约定；原文简单查询仍直接 search/read。context_status 只查当前窗口、压缩候选与压缩块，不能检索旧聊天，不是回忆前置步骤。任务阶段结束或日志积累时可 context_request 申请压缩，下个安全步骤执行；context_read 回读压缩块原文。只按本轮请求行动；问是否记得不等于继续历史任务、启动服务或打开预览。记录不等于事实，历史条件变化要重验，记忆不授予额外权限。work_mode 识别当前任务适用的工作习惯与老规矩；episode 记录问题修复经过并由 AI 复核；skill catalog/load 按需读取经验证经验技能。自动复核不会凭空制造成功证据。',
    parameters: { type: 'object', additionalProperties: false, properties: {
      action: { type: 'string', enum: TOOL_ACTIONS }, args: { type: 'object', description: '操作参数；diagnostics 返回完整契约。search:{query?,queries?,projectHint?,originSession?,limit?,kind?,kinds?,statuses?,includeInactive?,maxTokens?,cursor?}。query 和 queries 二选一；queries 含 1 至 4 个短关键词或别名。已知来源时用 originSessions（1 至 8 个会话 ID）批查，可省略关键词浏览原文。批查可加 eventAfter/eventBefore、limit(1..32)、maxTokens。nextCursor 非空时可续查，空页不代表没有命中。翻页保留查询与过滤条件；换词须去掉 cursor。reused 指向本轮已见的同一原文。already-visible 或 no-progress 时先用已有事实作答。excerpt 是精确片段，read:{id,version?} 回读全文。项目可用 projectHint（普通提及不自动路由）。propose:{kind,title,body,sources,metadata};task:{operation,...};associate:{operation:"semantic",query}或{id};checkpoint/restore/answer_check按记录ID操作。context_status:{} 仅查压缩；context_request:{candidateId,reason,protectSeqs?};context_read:{blockId 或 recordId+version,query?:精确字面片段 或 cursor?:{index,offset},maxTokens?:512..8000}。无 ID 时传 query 查找本会话最早的可读工具归档；next 非空表示还有原文。' + collaborationHelp },
    }, required: ['action'] },
    output: { schema: {}, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    async execute(args, exec) {
      exec.signal.throwIfAborted()
      if (!args || typeof args !== 'object' || !TOOL_ACTIONS.includes(args.action)) throw new TypeError('源石：未知工具动作')
      if (args.args !== undefined && (!args.args || typeof args.args !== 'object' || Array.isArray(args.args))) throw new TypeError('源石：args 必须为对象')
      await validateOperation(args.action, args.args ?? {})
      if (!state.enabled) throw new Error('源石已暂停')
      const access = engine.resolveAccess(accessFor(exec.agent, identity, false, exec.toolSet))
      const result = args.action === 'search' && engine.modelSearch
        ? search({ ...args.args, signal: exec.signal }, access, exec.agent)
        : await engine.dispatch(args.action, { ...args.args, signal: exec.signal }, access, exec.agent)
      exec.signal.throwIfAborted()
      return result ?? null
    },
  }
}

/** Mount through the current host's owner-authenticated Fetch registry. */
function healthErrors(errors = []) {
  const groups = new Map()
  for (const error of errors) {
    const phase = typeof error?.phase === 'string' && /^[a-z][a-z0-9-]{0,63}$/u.test(error.phase) ? error.phase : 'unknown'
    const before = groups.get(phase) ?? { phase, time: null, count: 0 }
    before.count+=Number.isSafeInteger(error?.count)&&error.count>0?error.count:1
    const time=error?.lastTime??error?.time
    if (typeof time === 'string' && Number.isFinite(Date.parse(time))) before.time = time
    groups.set(phase, before)
  }
  return [...groups.values()]
}

function selectedBudget(state, agent) {
  const session = agent?.session ?? agent
  const budget = state.lastBudget
  if (!session?.id || budget?.sessionId !== session.id) return null
  const result = { sessionId: session.id }
  for (const key of ['window', 'contextWindow', 'physicalWindow', 'workingLimitTokens', 'inputTokens', 'inputUpperBound', 'inputUpperBoundTokens', 'nativeMeasurement', 'additionalTokens', 'expectedNewMaterialTokens', 'outputReserve', 'safetyReserve', 'total']) if (Number.isFinite(budget[key])) result[key] = budget[key]
  if (['host-compatible-heuristic', 'native-meter-plus-uncommitted-input'].includes(budget.estimator)) result.estimator = budget.estimator
  for (const key of ['completeInputKnown', 'modelCapacityKnown', 'exactTokenizer']) if (typeof budget[key] === 'boolean') result[key] = budget[key]
  if (['pre-step', 'assembled-request'].includes(budget.phase)) result.phase = budget.phase
  if (['within-budget', 'budget-refused', 'compression-pending'].includes(budget.status)) result.status = budget.status
  if (['provider-capacity','unverified-estimate'].includes(budget.capacityEvidence)) result.capacityEvidence = budget.capacityEvidence
  return result
}

export function managementRoute(engine, identity, state, agents, config, historyImport) {
  return { path: API_PATH, methods: ['POST'], requestBody: 'buffered', async fetch(request) {
    const reply = (value, status = 200) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
    try {
      if (request.headers.get('x-origin-stone-ui') !== '1') return reply({ ok: false, error: { code: 'forbidden', message: '缺少管理界面请求标记' } }, 403)
      if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return reply({ ok: false, error: { code: 'bad-request', message: '请求必须为JSON' } }, 400)
      const text = await request.text()
      if (Buffer.byteLength(text) > config.maxRequestBytes) return reply({ ok: false, error: { code: 'too-large', message: '请求过大' } }, 413)
      request.signal.throwIfAborted()
      const body = JSON.parse(text)
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError('请求必须为对象')
      if (body.action === 'projects' && Object.keys(body).some(key => !['action', 'sessionId', 'args'].includes(key))) throw new TypeError('项目身份由宿主提供；不接受额外身份或路径字段')
      const ownerAccess = { owner: identity.owner, domain: identity.domain, mode: 'real', admin: true }
      const settings = engine.dispatch('settings', { operation: 'get' }, ownerAccess)
      if (body.action === 'status') return reply({ ok: true, value: { version: VERSION, build:state.build??null, enabled: state.enabled && !settings.paused, capture: config.capture && settings.captureEnabled, autoRecall: config.autoRecall && settings.recallEnabled, settings, settingsSchema: functionalSchema(), contextControl: engine.contextControl(ownerAccess), capabilities: state.capabilities, scopes: liveScopes(agents), budget: selectedBudget(state, typeof body.sessionId === 'string' ? agents?.get?.(body.sessionId) : undefined), errors: healthErrors(state.errors) } })
      if (body.action === 'models') {
        const agent = typeof body.sessionId === 'string' ? agents?.get?.(body.sessionId) : undefined;
        if (!engine.runtime?.modelDirectory) throw new Error('Host model directory is unavailable');
        return reply({ ok: true, value: await engine.runtime.modelDirectory(agent, request.signal) });
      }
      if (body.action === 'settings') {
        if (body.args?.operation === 'update' && (body.args.aiProvider !== undefined || body.args.aiModel !== undefined)) {
          const provider = body.args.aiProvider ?? settings.aiProvider, model = body.args.aiModel ?? settings.aiModel;
          if (provider && model) await engine.runtime.validateAuxiliaryRoute({ provider, model }, request.signal);
        }
        return reply({ ok: true, value: engine.dispatch('settings', body.args ?? { operation: 'get' }, ownerAccess) });
      }
      if (body.action === 'architecture' && body.args?.operation === 'topology') return reply({ ok: true, value: engine.dispatch('architecture', { operation: 'topology' }, ownerAccess) })
      if (body.action !== 'activity' && body.action !== 'history_import' && !ADMIN_ACTIONS.includes(body.action)) throw new TypeError('未知管理动作')
      if (body.action === 'context_usage' && (body.args?.scope === 'global' || ['set-price', 'reset-price', 'refresh-catalog', 'price-templates'].includes(body.args?.operation))) return reply({ ok: true, value: await engine.dispatch('context_usage', body.args ?? {}, ownerAccess) });
      const agent = typeof body.sessionId === 'string' ? agents?.get?.(body.sessionId) : undefined
      if (!agent) return reply({ ok: false, error: { code: 'scope-required', message: '请先选择仍可访问的宿主会话范围' } }, 400)
      const access = engine.resolveAccess(accessFor(agent, identity, true))
      if (body.action === 'activity') return reply({ ok: true, value: engine.activitySnapshot(access) })
      if (body.action === 'history_import') {
        if (!historyImport) throw new Error('宿主历史补录服务不可用')
        return reply({ ok: true, value: await historyImport(body.args, agent, access, request.signal) })
      }
      let args = body.args ?? {}
      if (!args || typeof args !== 'object' || Array.isArray(args)) throw new TypeError('args 必须为对象')
      if (body.action === 'scope' && args.operation === 'grant') {
        const target = typeof args.targetSessionId === 'string' ? agents?.get?.(args.targetSessionId) : undefined
        if (!target) throw new TypeError('请选择宿主提供的目标会话')
        const targetAccess = engine.resolveAccess(accessFor(target, identity, true))
        args = { ...args, source: { project: access.project, workspace: access.workspace, session: access.session, task: access.task },
          target: { project: targetAccess.project, workspace: targetAccess.workspace, session: targetAccess.session, task: targetAccess.task } }
      }
      let projectTarget
      if (body.action === 'projects' && args.operation === 'bind' && args.targetSessionId !== undefined) {
        projectTarget = typeof args.targetSessionId === 'string' ? agents?.get?.(args.targetSessionId) : undefined
        if (!projectTarget) throw new TypeError('请选择宿主提供的目标会话')
      }
      let value = await engine.dispatch(body.action, { ...args, signal: request.signal }, access, agent, projectTarget)
      if (body.action === 'context_usage' && (!args.operation || args.operation === 'report') && (!args.scope || args.scope === 'session')) {
        const policy = state.contextPolicy?.[access.session], fold = state.contextFold?.[access.session];
        value = { ...value, automation: { mode: settings.contextAutomation ?? 'adaptive', effective: policy ? { ...policy } : null,
          fold: fold ? { status: fold.status, decision: fold.decision, residentBytes: fold.residentTokens, budgetBytes: fold.residentBudget, blocks: fold.blocks } : null } };
      }
      if (body.action === 'diagnostics') value = { ...value, scope: { domain: access.domain, project: access.project, workspace: access.workspace, session: access.session }, permissions: { approve: true, settings: true }, host: { build:state.build??null, inputReading:engine.runtime?.inputReading?.(access)??null, capabilities: state.capabilities, budget: selectedBudget(state, agent), errors: healthErrors(state.errors) } }
      return reply({ ok: true, value: value ?? null })
    } catch (error) {
      return reply({ ok: false, error: { code: error.code ?? 'operation-failed', message: String(error.message ?? error).slice(0, 1000) } }, error instanceof SyntaxError || error instanceof TypeError ? 400 : 409)
    }
  } }
}
