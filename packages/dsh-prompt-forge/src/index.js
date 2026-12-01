/**
 * dsh-prompt-forge -- host half.
 *
 * Model-tailored prompt rewriting for DSH:
 *  - detects the active session model family (DeepSeek-V4.1-Flash-1017 vs
 *    GPT-6.2 Sol) and the task family of the draft, then routes to the matching
 *    preset, or honours a session/project pin;
 *  - never touches `agent/pre-step` and never sends on the user's behalf: the
 *    only side effect is the composer draft, replaced on explicit click;
 *  - has no draft length ceiling. The model's context window is the ceiling.
 *
 * There is exactly one model call (`forge`) and one cheap path that costs
 * nothing (classification, which happens locally inside the same call).
 */

import { Config, DEFAULTS } from './schema.js'
import { scoreTemplate } from './match.js'
import { createLibrary } from './library.js'
import { rewriteDraft } from './rewrite.js'
import { FORGE_MODES } from './edits.js'
import { localizeBuiltinTemplate, presetIdFor } from './builtins.js'
import { detectChannel, detectTask, TASKS } from './classify.js'
import { createTelemetry } from './telemetry.js'
import { FORGE_REMOTE } from './protocol.js'
import { resolveDshHome } from './store.js'

export const name = 'dsh-prompt-forge'
export const inject = ['commands', 'typert']

/**
 * Detect the target model family from a DSH model identifier.
 * @param {string | undefined} modelId
 * @returns {'deepseek-v4.1-flash-1017' | 'gpt-6.2-sol' | 'any'}
 */
export function detectModelFamily(modelId) {
  const id = typeof modelId === 'string' ? modelId.toLowerCase() : ''
  if (!id) return 'any'
  if (/(?:gpt-?6\.?2|6\.2[-_ ]?sol|\bsol\b)/.test(id)) return 'gpt-6.2-sol'
  if (/(?:1017|v4\.?1[-_ ]?flash|deepseek-v4\.1)/.test(id)) return 'deepseek-v4.1-flash-1017'
  return 'any'
}

/**
 * Pick a preset for a message.
 *
 * Priority: explicit pin -> project binding -> (model family, task family) ->
 * cue scoring -> the family's engineering preset, flagged `generic`.
 *
 * @param {string} text
 * @param {import('./store.js').StoreSnapshot} snapshot
 * @param {string} [workspacePath]
 * @param {string} [selectedId]
 * @param {'deepseek-v4.1-flash-1017' | 'gpt-6.2-sol' | 'any'} [modelFamily]
 * @param {string} [forcedTask]
 * @returns {{ template: import('./templates.js').Template, score: number, hits: string[], bound: boolean, task: string, generic: boolean } | undefined}
 */
export function chooseTemplate(text, snapshot, workspacePath, selectedId, modelFamily = 'any', forcedTask) {
  const templates = snapshot?.templates ?? []
  const resolvedTask = TASKS.includes(forcedTask) ? forcedTask : detectTask(text).task
  const preferred = [selectedId, ...boundTemplateIds(snapshot, workspacePath)]
    .map((id) => templates.find((item) => item.id === id)).find(Boolean)
  if (preferred) {
    return {
      template: preferred,
      ...scoreTemplate(text, preferred),
      bound: preferred.id !== selectedId,
      task: resolvedTask,
      generic: false,
    }
  }

  const active = templates.filter((t) => t.policy?.strength !== 'off')
  if (active.length === 0) return undefined

  const familyCompatible = modelFamily === 'any'
    ? active
    : active.filter((t) => !t.targetModel || t.targetModel === 'any' || t.targetModel === modelFamily)
  const pool = familyCompatible.length > 0 ? familyCompatible : active

  const presetId = modelFamily !== 'any' && resolvedTask !== 'general'
    ? presetIdFor(modelFamily, resolvedTask)
    : undefined
  const preset = presetId
    ? pool.find((t) => t.id === presetId) ?? active.find((t) => t.id === presetId)
    : undefined
  if (preset) {
    return { template: preset, score: 1, hits: ['task:' + resolvedTask], bound: false, task: resolvedTask, generic: false }
  }

  if (resolvedTask !== 'general') {
    const custom = pool.find((t) => t.taskKind === resolvedTask && t.builtin !== true)
    if (custom) {
      return { template: custom, score: 1, hits: ['task:' + resolvedTask], bound: false, task: resolvedTask, generic: false }
    }
  }

  let best
  for (const template of pool) {
    const result = scoreTemplate(text, template)
    if (!result.matched) continue
    const candidate = {
      template,
      score: result.score,
      hits: result.hits,
      bound: false,
      familyMatch: modelFamily !== 'any' && template.targetModel === modelFamily ? 1 : 0,
      taskPriority: template.taskKind === 'bounded' ? 2
        : ['creative', 'frontend', 'delivery'].includes(template.taskKind) ? 1 : 0,
    }
    if (best === undefined || isBetter(candidate, best)) best = candidate
  }
  if (best) {
    return { template: best.template, score: best.score, hits: best.hits, bound: false, task: resolvedTask, generic: false }
  }

  const engineeringPresetId = modelFamily !== 'any' ? presetIdFor(modelFamily, 'engineering') : undefined
  const fallback = (engineeringPresetId
    ? pool.find((t) => t.id === engineeringPresetId) ?? active.find((t) => t.id === engineeringPresetId)
    : undefined)
    ?? (modelFamily !== 'any'
      ? pool.find((t) => t.targetModel === modelFamily && t.taskKind === 'engineering')
        ?? pool.find((t) => t.targetModel === modelFamily)
      : undefined)
    ?? pool.find((t) => t.taskKind === 'engineering')
    ?? pool[0]

  // `generic: true` is the honest signal that no task was recognised, so the
  // client can say which preset it used instead of implying a tailored match.
  return fallback
    ? { template: fallback, score: 0, hits: [], bound: false, task: resolvedTask, generic: true }
    : undefined
}

function isBetter(candidate, current) {
  if (candidate.score !== current.score) return candidate.score > current.score
  if (candidate.taskPriority !== current.taskPriority) return candidate.taskPriority > current.taskPriority
  return candidate.familyMatch > current.familyMatch
}

/**
 * Template ids bound to a workspace path, most specific pattern first.
 * @param {import('./store.js').StoreSnapshot} snapshot
 * @param {string} [workspacePath]
 * @returns {string[]}
 */
export function boundTemplateIds(snapshot, workspacePath) {
  if (typeof workspacePath !== 'string' || workspacePath.length === 0) return []
  /** @type {{ id: string, exact: boolean, literals: number, globstar: number, wildcards: number }[]} */
  const hits = []
  for (const binding of snapshot.bindings) {
    const pattern = String(binding.id).replace(/\\/g, '/').replace(/\/+$/, '')
    if (pattern.length === 0) continue
    if (matchesPattern(workspacePath, pattern)) {
      const parts = pattern.split('/')
      hits.push({
        id: binding.templateId,
        exact: !pattern.includes('*') && pattern.toLowerCase() === workspacePath
          .replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase(),
        literals: parts.filter((part) => part && !part.includes('*')).length,
        globstar: parts.filter((part) => part === '**').length,
        wildcards: parts.filter((part) => part === '*').length,
      })
    }
  }
  hits.sort((a, b) => Number(b.exact) - Number(a.exact) || b.literals - a.literals
    || a.globstar - b.globstar || a.wildcards - b.wildcards)
  return hits.map((h) => h.id)
}

/**
 * Glob match for a workspace path. `**` spans segments, `*` stays inside one.
 * @param {string} value
 * @param {string} pattern
 * @returns {boolean}
 */
export function matchesPattern(value, pattern) {
  const normalizedValue = String(value).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  const normalizedPattern = String(pattern).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  if (normalizedPattern.length === 0) return false

  const names = normalizedValue.split('/')
  const segments = normalizedPattern.split('/')
  const memo = new Map()
  function match(i, j) {
    const key = i + ':' + j
    if (memo.has(key)) return memo.get(key)
    let ok
    if (j === segments.length) ok = i === names.length
    else if (segments[j] === '**') ok = match(i, j + 1) || (i < names.length && match(i + 1, j))
    else ok = i < names.length && (segments[j] === '*' || names[i] === segments[j]) && match(i + 1, j + 1)
    memo.set(key, ok)
    return ok
  }
  return match(0, 0)
}

/**
 * @param {import('./context.js').PluginContext} ctx
 * @param {Partial<typeof DEFAULTS>} [rawConfig]
 */
export function apply(ctx, rawConfig) {
  const validated = Config['~standard'].validate(rawConfig ?? {})
  if ('issues' in validated) {
    throw new Error(`dsh-prompt-forge: invalid config -- ${validated.issues.map((i) => i.message).join('; ')}`)
  }
  const config = { ...DEFAULTS, ...validated.value }

  const home = resolveDshHome()
  const telemetry = createTelemetry(home)
  const library = createLibrary(home, { usage: () => telemetry.summary() })

  /**
   * The single endpoint. `options` is a local read; `forge` is the one model
   * call; `record` is a counter write.
   *
   * @param {any} agent
   * @param {any} input
   * @param {AbortSignal} [signal]
   */
  async function draft(agent, input, signal) {
    if (!config.enabled || config.mode === 'off') return { kind: 'error', code: 'disabled' }

    // The usage log needs no library read: a broken library must not stop the
    // counters, and counters must never be the reason a message is blocked.
    if (input?.op === 'record') {
      return { kind: 'ok', count: telemetry.record(input.events) }
    }

    const workspacePath = agent?.session?.header?.cwd
    const selection = agent?.model?.current?.() ?? agent?.options
    const modelFamily = detectModelFamily(selection?.model)

    let state
    try {
      state = library.read()
    } catch {
      return { kind: 'error', code: 'storage' }
    }

    if (input?.op === 'options') {
      const boundId = config.autoBind ? boundTemplateIds(state, workspacePath)[0] ?? null : null
      // A stable default per family, so the composer can name the preset a
      // click will use before it is pressed.
      const defaultPick = chooseTemplate('', state, config.autoBind ? workspacePath : undefined, null, modelFamily, 'engineering')
      return {
        kind: 'options',
        workspacePath: workspacePath ?? '',
        modelId: selection?.model ?? '',
        modelFamily,
        templates: state.templates.map(({ id, name, targetModel, taskKind }) => ({
          id,
          name,
          targetModel: targetModel ?? 'any',
          taskKind: taskKind ?? 'general',
        })),
        boundTemplateId: boundId,
        defaultStyleId: defaultPick?.template.id ?? null,
        defaultStyleName: defaultPick?.template.name ?? null,
        rewriteEnabled: config.allowRewrite,
        keepOriginals: config.keepOriginals,
        channelMode: config.channel,
        defaultChannel: config.channel === 'auto' ? detectChannel('') : config.channel,
      }
    }

    if (input?.op !== 'forge' || typeof input.text !== 'string' || !input.text.trim()) {
      return { kind: 'error', code: 'invalid-draft' }
    }
    if (!config.allowRewrite) return { kind: 'error', code: 'disabled' }
    if (input.mode != null && !FORGE_MODES.includes(input.mode)) return { kind: 'error', code: 'invalid-mode' }
    if (input.templateId != null && !state.templates.some((item) => item.id === input.templateId)) {
      return { kind: 'error', code: 'template-missing' }
    }

    const pick = chooseTemplate(
      input.text,
      state,
      config.autoBind ? workspacePath : undefined,
      input.templateId,
      modelFamily,
      TASKS.includes(input.task) ? input.task : undefined,
    )
    if (pick?.template.policy.strength === 'off') return { kind: 'error', code: 'disabled' }

    const locale = ['zh', 'en'].includes(input.locale)
      ? input.locale
      : (/[a-z]/i.test(input.text) && !/\p{Script=Han}/u.test(input.text) ? 'en' : config.locale)
    const localizedStyle = pick ? localizeBuiltinTemplate(pick.template, locale) : undefined
    const channel = config.channel === 'auto' ? detectChannel(input.text, pick?.task) : config.channel
    const result = await rewriteDraft({
      llm: ctx.get('llm'), agent, source: input.text, template: localizedStyle, channel, mode: input.mode, signal,
    })

    if (result.kind === 'draft') {
      telemetry.record([{ k: 'forge-ok', task: pick?.task, family: modelFamily }])
      return {
        ...result,
        channel,
        styleId: localizedStyle?.id ?? null,
        styleName: localizedStyle?.name ?? null,
        targetModel: localizedStyle?.targetModel ?? 'any',
        task: pick?.task ?? 'general',
        generic: pick?.generic === true,
        keepOriginals: config.keepOriginals,
      }
    }
    if (result.code === 'cancelled') return result
    telemetry.record([{ k: 'forge-fail', task: pick?.task, family: modelFamily }])
    return result
  }

  const service = {
    library: (request) => library.request(request),
    draft,
    usage: () => telemetry.summary(),
    config: () => ({ ...config }),
  }

  service.typertRemote = Object.freeze({ service, serviceKey: 'promptForge', namespace: 'promptForge' })
  ctx.provide('promptForge', service)
  ctx.typert?.register({
    package: FORGE_REMOTE.package,
    face: 'host',
    model: 'manual',
    schemas: [],
    invocations: FORGE_REMOTE.descriptors,
  })

  const commands = ctx.get('commands')
  if (commands === undefined) {
    throw new Error("dsh-prompt-forge: the command registry is missing despite inject: ['commands']")
  }
  ctx.effect(() => commands.register({
    definitionId: 'dsh-prompt-forge',
    name: 'forge',
    description: '轻润色这条请求',
    input: { hint: '要润色的请求' },
    recordInput: false,
    async handler(invocation) {
      const raw = (invocation.rawInput ?? '').replace(/^[ \t]/, '')
      if (raw.trim().length === 0) {
        return { kind: 'error', text: '用法：/forge <你的请求>' }
      }
      const result = await draft(invocation.agent, { op: 'forge', text: raw }, invocation.signal)
      if (result.kind === 'draft') {
        return { kind: 'success', text: result.text }
      }
      return { kind: 'error', text: {
        disabled: '模型改写已关闭（设置 → 提示词锻造台）。',
        storage: '预设库读取失败，原话未改动。',
        'model-unavailable': '当前会话没有可用模型。',
        'model-invalid': '模型没返回可用的文字，你的字还在。',
        'model-limit': '模型输出不完整，你的字还在。',
        'model-unsafe-edit': '候选稿改动了原文里的关键内容，你的字还在。',
        'model-context': '草稿超出模型上下文窗口。',
        'template-missing': '这个预设已停用或删除。',
        'invalid-draft': '草稿是空的。',
        'model-rate-limit': '被限流，稍后再试。',
        'model-auth': '模型提供方拒绝访问，请检查会话模型配置。',
      }[result.code] ?? '模型改写失败，你的字还在。' }
    },
  }), 'dsh-prompt-forge: /forge command')
}

export { Config, DEFAULTS }
