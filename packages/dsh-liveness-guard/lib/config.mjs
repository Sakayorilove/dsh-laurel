/**
 * dsh-liveness-guard 的配置。
 *
 * 默认值偏保守：只对"等待类"工具执行硬钳制，pwsh 只告警不杀（避免误杀长编译/长测试）。
 */
import Schema from '@deepseek-ai/schemastery'

export const DEFAULTS = Object.freeze({
  enabled: true,
  watchTools: ['wait_agent', 'job_output', 'workflow'],
  warnTools: ['pwsh', 'terminal_send'],
  idleMs: 45_000,
  silenceWindows: 2,
  cpuDeltaMs: 150,
  outputDeltaBytes: 64,
  clampMs: 600_000,
  waitClampMs: 60_000,
  graceMs: 3_000,
  siderModel: false,
  siderProvider: '',
  siderModelId: '',
  siderTimeoutMs: 12_000,
  debug: false,
  useSessionLog: false,
})

export const Config = Schema.object({
  enabled: Schema.boolean().default(DEFAULTS.enabled)
    .description('总开关。'),
  watchTools: Schema.array(Schema.string()).default([...DEFAULTS.watchTools])
    .description('到点且判定卡死就**硬钳制**的工具（等待类）。'),
  warnTools: Schema.array(Schema.string()).default([...DEFAULTS.warnTools])
    .description('只**告警不杀**的工具（长命令类，避免误杀）。'),
  idleMs: Schema.number().min(1_000).max(1_800_000).default(DEFAULTS.idleMs)
    .description('静默多久算"可能卡了"：无新输出、无工具结果这么久就采第一次样本。'),
  silenceWindows: Schema.natural().min(1).max(10).default(DEFAULTS.silenceWindows)
    .description('连续多少个静默窗口都判定为 dead 才动手（防抖）。'),
  cpuDeltaMs: Schema.number().min(1).max(60_000).default(DEFAULTS.cpuDeltaMs)
    .description('一个静默窗口内 CPU 时间至少要涨这么多毫秒才算"在干活"。'),
  outputDeltaBytes: Schema.number().min(1).max(10_000_000).default(DEFAULTS.outputDeltaBytes)
    .description('一个静默窗口内输出至少要涨这么多字节才算"在推进"。'),
  clampMs: Schema.number().min(0).max(7_200_000).default(DEFAULTS.clampMs)
    .description('watchTools 的绝对上限：无论活死，到点都收。0 表示不设上限，只看存活。'),
  waitClampMs: Schema.number().min(0).max(7_200_000).default(DEFAULTS.waitClampMs)
    .description('wait_agent 的独立收束上限；只结束 inbox 等待。0 表示沿用 clampMs。'),
  graceMs: Schema.number().min(0).max(60_000).default(DEFAULTS.graceMs)
    .description('取消后留给工具收束的宽限期。'),
  siderModel: Schema.boolean().default(DEFAULTS.siderModel)
    .description('是否启用侧边模型复判（默认关：硬信号已足够，开它会多一次模型往返）。'),
  siderProvider: Schema.string().default(DEFAULTS.siderProvider)
    .description('侧边模型 provider（与 model id 一同显式配置）。'),
  siderModelId: Schema.string().default(DEFAULTS.siderModelId)
    .description('侧边模型 id（与 provider 一同显式配置）。'),
  siderTimeoutMs: Schema.number().min(1_000).max(120_000).default(DEFAULTS.siderTimeoutMs)
    .description('侧边模型的超时；超时则放弃复判，按硬信号结论走。'),
  debug: Schema.boolean().default(DEFAULTS.debug)
    .description('通报里附采样明细，用于首次校准。'),
  useSessionLog: Schema.boolean().default(DEFAULTS.useSessionLog)
    .description('读取当前 agent 的实时会话事件序号作为辅助存活信号。默认关。'),
})

function clamp(value, fallback, min, max) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(Math.max(n, min), max)
}

function optionalLimit(value, fallback) {
  return value === 0 ? 0 : clamp(value, fallback, 10_000, 7_200_000)
}

/** 把 patch 传来的配置补齐并夹紧；缺字段、类型错都不会让探针失效。 */
export function resolveConfig(raw) {
  const input = raw && typeof raw === 'object' ? raw : {}
  const list = (v, fallback) => {
    let arr = v
    if (typeof arr === 'string') arr = arr.split(',').map((s) => s.trim()).filter(Boolean)
    if (!Array.isArray(arr)) arr = fallback
    return arr.map((s) => String(s).trim()).filter(Boolean)
  }
  return {
    enabled: input.enabled !== false,
    watchTools: list(input.watchTools, DEFAULTS.watchTools),
    warnTools: list(input.warnTools, DEFAULTS.warnTools),
    idleMs: clamp(input.idleMs, DEFAULTS.idleMs, 1_000, 1_800_000),
    silenceWindows: Math.round(clamp(input.silenceWindows, DEFAULTS.silenceWindows, 1, 10)),
    cpuDeltaMs: clamp(input.cpuDeltaMs, DEFAULTS.cpuDeltaMs, 1, 60_000),
    outputDeltaBytes: clamp(input.outputDeltaBytes, DEFAULTS.outputDeltaBytes, 1, 10_000_000),
    clampMs: optionalLimit(input.clampMs, DEFAULTS.clampMs),
    waitClampMs: optionalLimit(input.waitClampMs, DEFAULTS.waitClampMs),
    graceMs: clamp(input.graceMs, DEFAULTS.graceMs, 0, 60_000),
    siderModel: input.siderModel === true,
    siderProvider: String(input.siderProvider ?? '').trim(),
    siderModelId: String(input.siderModelId ?? '').trim(),
    siderTimeoutMs: clamp(input.siderTimeoutMs, DEFAULTS.siderTimeoutMs, 1_000, 120_000),
    debug: input.debug === true,
    useSessionLog: input.useSessionLog === true,
  }
}
