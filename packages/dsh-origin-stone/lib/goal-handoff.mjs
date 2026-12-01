import { accessFor } from './adapter.mjs'

const MAX_EVENTS = 20_000
const SESSION_ID = /session-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/giu
const OPENING = /^(?:请)?(?:接续|续接|继续)\s*(?:会话\s*)?`?(session-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})`?(?=\s|[，。；,.!！]|$)/iu
const INHERIT = /(?:^|[。！？；.!?;\n])\s*(?:请)?继承目标[。！.!]?\s*$/u

function sourceId({ messages, step }) {
  if (step !== 1) return
  const direct = messages.filter(message => message.role === 'user' && message.source?.kind === 'user')
  if (direct.length !== 1) return
  const text = direct[0].content.filter(block => block.type === 'text').map(block => block.text).join('\n').trim()
  const id = OPENING.exec(text)?.[1]
  if (id && INHERIT.test(text) && !/(?:不要|不得|无需|不必|别)继承目标/u.test(text)
    && [...text.matchAll(SESSION_ID)].length === 1) return id.toLowerCase()
}

function sameRootProject(header, id, target, identity) {
  return header?.id === id && header.origin !== 'subagent' && (header.delegationDepth ?? 0) === 0
    && typeof header.cwd === 'string' && accessFor({ id, header }, identity).workspace === target.workspace
}

async function readStoredGoal(persistence, projections, id, target, identity, signal) {
  const handle = await persistence.open(id, 'read', { signal })
  try {
    if (!sameRootProject(handle.header, id, target, identity)) return { status: 'scope-mismatch' }
    const { events } = await handle.read(0, MAX_EVENTS + 1, { signal })
    if (events.length > MAX_EVENTS) return { status: 'source-too-large' }
    // Use the host's strict reducer; a stale wire value can survive a replay failure.
    const { checkpoint } = projections.restore({}, events, 0, handle.header, handle.inheritedEventCount)
    const state = checkpoint.goal?.val
    if (!state || state.failure !== null) return { status: 'source-unverified' }
    return { goal: state.current && { ...state.current.goal, roundsStarted: state.current.roundsStarted } }
  } finally {
    await handle.close()
  }
}

/** Establish a fresh host goal under explicit current human authority. Never restore source activation. */
export async function inheritGoal(ctx, payload, identity, canCommit) {
  const id = sourceId(payload)
  if (!id) return
  const { agent, signal } = payload
  const agents = ctx.get('agents')
  const service = name => agent.ctx?.get?.(name) ?? ctx.get(name)
  const goals = service('goals')
  const persistence = service('sessionPersistence')
  const projections = service('sessionProjections')
  const target = accessFor(agent, identity)
  const result = (status, extra) => ({ status, sourceSession: id, ...extra })
  if (id === target.session || agents?.get(agent.id) !== agent
    || !sameRootProject(agent.session.header, target.session, target, identity)) return result('scope-mismatch')
  if (!goals) return result('host-unavailable')
  if (goals.get(agent)) return result('target-already-has-goal')

  const source = agents.get(id)
  let goal
  if (source) {
    if (!sameRootProject(source.session.header, id, target, identity)) return result('scope-mismatch')
    goal = goals.get(source)
    if (source.status !== 'idle' || goal?.activation === 'armed') return result('source-still-active')
  } else {
    if (!persistence || !projections) return result('host-unavailable')
    const readSignal = AbortSignal.any([signal, AbortSignal.timeout(4_000)])
    let stored
    try {
      stored = await readStoredGoal(persistence, projections, id, target, identity, readSignal)
      readSignal.throwIfAborted()
    } catch {
      signal.throwIfAborted()
      return result('source-unavailable')
    }
    if (stored.status) return result(stored.status)
    if (agents.get(id)) return result('source-changed')
    goal = stored.goal
  }
  if (goal?.phase !== 'active') return result('no-active-source-goal')
  if (!Number.isSafeInteger(goal.maxGoalRounds) || !Number.isSafeInteger(goal.roundsStarted) || goal.roundsStarted < 0)
    return result('source-unverified')
  const remaining = goal.maxGoalRounds - goal.roundsStarted
  if (!Number.isSafeInteger(remaining) || remaining < 1) return result('source-rounds-exhausted')
  if (typeof goal.objective !== 'string' || !goal.objective.trim() || goal.objective.length > 4_000)
    return result('source-unverified')
  signal.throwIfAborted()
  if (!canCommit() || agents.get(agent.id) !== agent) return
  if (goals.get(agent)) return result('target-already-has-goal')
  let created
  try { created = goals.create(agent, { objective: goal.objective, maxGoalRounds: remaining }) }
  catch { return result('target-commit-unverified') }
  return result('inherited', { sourceGoal: goal.id, sourceRevision: goal.revision,
    targetGoal: created.id, objective: created.objective, remainingRounds: remaining })
}

export function goalHandoffNotice(result) {
  return '源石目标接续结果：' + JSON.stringify(result) + '\n'
    + (result.status === 'inherited'
      ? '本会话已经建立目标，不要重复创建。先按本轮要求核对任务书、进度和当前实际结果，再推进未完成项。继承目标不证明旧步骤已完成，不转移权限，不重放工具。'
      : '本次未确认继承目标。不要猜测源目标、重复创建或以另一目标冒充已继承；继续本轮可核实的工作，并在汇报中区分继承状态与实际进展。')
}
