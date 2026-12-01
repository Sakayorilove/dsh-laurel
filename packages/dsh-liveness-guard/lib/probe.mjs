/**
 * 客观存活探针（liveness probe）。
 *
 * 判据不是"模型觉得慢"，而是三条**可测量**的硬信号，任一在增长就说明这次调用还在推进：
 *   1. 进程 CPU 时间（TotalProcessorTime）—— 实测：计算循环 2s 涨 2563ms，Start-Sleep 涨 0ms；
 *   2. 输出字节偏移（job 的 output.total）—— 生产者还在往外写；
 *   3. 进度行（job 的 progress）—— 生产者主动报告阶段。
 *
 * 探不到进程时**如实返回 unknown**，绝不把"没权限/查不到"当成"卡死"。
 *
 * @module dsh-liveness-guard/probe
 */

/** 一次样本：某时刻对某进程/任务的观测。 */
export const SAMPLE = Object.freeze({
  /** 采到 CPU 时间（毫秒）。 */
  ok: 'ok',
  /** 进程已不存在（正常结束或被杀）。 */
  gone: 'gone',
  /** 查不到，原因见 note（不视为卡死）。 */
  unknown: 'unknown',
})

/**
 * 用一次 PowerShell 调用同时取回所有目标进程的 CPU 时间，避免每进程一次 96ms 的开销。
 *
 * 只取 CPU 时间与存在性；不碰命令行内容，不读文件。
 *
 * @param pids - 目标进程 id 列表。
 * @param run - 执行函数：(file, args, timeoutMs) => stdout 文本；由调用方注入（便于测试）。
 * @returns Map<pid, {state, cpuMs}>，缺失的 pid 视为 unknown。
 */
export function sampleCpu(pids, run) {
  const wanted = [...new Set(pids.filter((p) => Number.isInteger(p) && p > 0))]
  const out = new Map()
  for (const pid of wanted) out.set(pid, { state: SAMPLE.unknown, cpuMs: null, note: 'not sampled' })
  if (wanted.length === 0) return out

  // 单个脚本查全部：Get-Process 对不存在的 id 会报错，逐个包 try。
  // 键必须是**字符串**：ConvertTo-Json 拒绝以整数为键的 hashtable（实测报
  // "Keys must be strings"，这是 0.1.x 采样全失败的真正原因）。
  const script = [
    '$r=@{};',
    ...wanted.map((pid) => `try { $r['${pid}'] = (Get-Process -Id ${pid} -ErrorAction Stop).TotalProcessorTime.TotalMilliseconds } catch { $r['${pid}'] = 'gone' };`),
    '$r | ConvertTo-Json -Compress',
  ].join(' ')

  let text
  try {
    text = run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], 8000)
  } catch (error) {
    for (const pid of wanted) {
      out.get(pid).note = `probe failed: ${String(error?.message ?? error).slice(0, 120)}`
    }
    return out
  }

  let parsed
  try {
    parsed = JSON.parse(String(text).trim() || '{}')
  } catch {
    for (const pid of wanted) out.get(pid).note = 'unparsable probe output'
    return out
  }

  for (const pid of wanted) {
    const raw = parsed?.[String(pid)]
    const slot = out.get(pid)
    if (raw === 'gone') { slot.state = SAMPLE.gone; slot.note = 'process exited'; continue }
    const n = Number(raw)
    if (Number.isFinite(n)) { slot.state = SAMPLE.ok; slot.cpuMs = n; slot.note = '' }
    else slot.note = 'no cpu reading'
  }
  return out
}

/**
 * 把"pwsh.exe 进程"与具体工具调用对应起来。
 *
 * 宿主不把 pid 暴露给 `tools/execute` 包装器（`SubprocessHandle` 无 pid），所以按命令行匹配。
 * **不依赖父子关系**：实测 pwsh 的父进程可能是 Electron 的 `DeepSeek Assistant`，
 * 而插件跑在别的进程里，用 `process.pid` 当父进程会永远匹配不到。
 *
 * 匹配策略（按可靠性排序）：
 * 1. 命令里的**文件路径**（`.mjs/.js/.py/.ps1/...`）——最独特，也最不容易被截断；
 * 2. 否则取命令里最长的连续非空白片段；
 * 3. 都命中不了就返回空，由调用方按 unknown 处理。
 *
 * 实测：CIM 的 CommandLine 对长命令会被截断/规范化，所以拿"整段命令前缀"去
 * `includes` 会失败（日志里就是"候选 2 个，指纹未命中"）。路径片段更稳。
 *
 * @param command - 本次调用的 pwsh 命令文本。
 * @param _parentPid - 保留参数以兼容调用方；已不参与匹配（见上）。
 * @param list - 返回 [{pid,parentPid,createdAt,commandLine}] 的查询函数（调用方注入）。
 * @returns 候选 pid 数组，最可能者在前。
 */
export function matchPwshProcess(command, _parentPid, list) {
  const normalizedCommand = normalize(command)
  if (!normalizedCommand) return []
  const needles = fingerprintsOf(normalizedCommand)
  if (needles.length === 0) return []

  let procs
  try {
    procs = list() ?? []
  } catch {
    return []
  }
  const usable = procs.filter((p) => p && typeof p.commandLine === 'string')
  // 排除探针自身派生的 powershell（它的命令行里也带着被查询脚本的路径，会污染匹配）。
  const notProbe = usable.filter((p) => !/Get-CimInstance|TotalProcessorTime/.test(String(p.commandLine)))
  const pool = notProbe.length ? notProbe : usable
  // 逐个指纹试，先严后松；命中即停，避免误配到别的进程。
  for (const needle of needles) {
    const hit = pool
      .filter((p) => normalize(p.commandLine).includes(needle))
      .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
      .map((p) => p.pid)
    if (hit.length) return hit
  }
  return []
}

/** 生成候选指纹：文件路径优先，其次最长片段。 */
function fingerprintsOf(normalized) {
  const out = []
  // 1. 路径类片段：带扩展名的文件，最独特。
  const pathRe = /[^\s'"`;|&()]+\.(?:mjs|cjs|js|ts|py|ps1|psm1|sh|bat|cmd|exe|json|ya?ml|toml)\b/gi
  for (const m of normalized.matchAll(pathRe)) {
    const p = m[0].trim()
    if (p.length >= 6) out.push(p)
  }
  // 2. 兜底：最长的连续非空白片段。
  const tokens = normalized.split(/[\s'"`;|&()]+/).filter((t) => t.length >= 8)
  if (tokens.length) {
    const longest = tokens.reduce((best, t) => (t.length > best.length ? t : best), '')
    out.push(longest)
  }
  // 去重保序
  return [...new Set(out)]
}

/** 归一化命令行：去空白、统一斜杠，避免编码前言/换行导致的假不匹配。 */
function normalize(text) {
  return String(text ?? '').replace(/\s+/g, ' ').replace(/[\\/]+/g, '/').trim()
}

/** 相同的进程树才可比较累计 CPU；子进程出现或退出时先重新建立基线。 */
export function processTreeSample(processes, root) {
  const live = processes.find((p) => p.pid === root.pid && p.createdAt === root.createdAt)
  if (!live) return {}
  const byParent = new Map()
  for (const p of processes) {
    if (!byParent.has(p.parentPid)) byParent.set(p.parentPid, [])
    byParent.get(p.parentPid).push(p)
  }
  const matched = new Set([live.pid])
  const tree = [live]
  for (const parent of tree) {
    for (const child of byParent.get(parent.pid) ?? []) {
      if (matched.has(child.pid) || child.createdAt < parent.createdAt) continue
      matched.add(child.pid)
      tree.push(child)
    }
  }
  if (!tree.every((p) => Number.isFinite(p.cpuMs) && Number.isFinite(p.createdAt))) return {}
  return {
    processKey: tree.map((p) => `${p.pid}:${p.createdAt}`).sort().join(','),
    cpuMs: tree.reduce((total, p) => total + p.cpuMs, 0),
  }
}

/**
 * 判定一次"静默窗口"内的活死状态。
 *
 * @param samples - 窗口内按时间排序的样本，每项 {cpuMs, outputTotal, progress}。
 * @param cfg - 阈值：cpuDeltaMs（多少毫秒 CPU 算"有推进"）、outputDeltaBytes。
 * @returns {{verdict:'alive'|'dead'|'unknown', reason:string, evidence:string[]}}
 */
export function judge(samples, cfg) {
  const evidence = []
  const [first, last] = samples.slice(-2)
  if (!first || !last) {
    return { verdict: 'unknown', reason: '样本不足（窗口内少于 2 次有效采样）', evidence }
  }
  const delta = (a, b) => Number.isFinite(a) && Number.isFinite(b) && b >= a ? b - a : null
  const cpuDelta = first.processKey === last.processKey ? delta(first.cpuMs, last.cpuMs) : null
  const outputDelta = delta(first.outputTotal, last.outputTotal)
  const logDelta = delta(first.logBytes, last.logBytes)
  const eventDelta = delta(first.eventSeq, last.eventSeq)
  const cpuGrew = cpuDelta !== null && cpuDelta >= cfg.cpuDeltaMs
  const outGrew = outputDelta !== null && outputDelta >= cfg.outputDeltaBytes
  const logGrew = logDelta !== null && logDelta >= cfg.outputDeltaBytes
  const progressMoved = Boolean(last.progress) && last.progress !== first.progress

  if (cpuDelta !== null) evidence.push(`CPU 增量 ${Math.round(cpuDelta)}ms / ${Math.round((last.at - first.at) / 1000)}s`)
  if (outputDelta !== null) evidence.push(`输出增量 ${outputDelta} 字节`)
  if (logDelta !== null) evidence.push(`会话日志增量 ${logDelta} 字节`)
  if (eventDelta > 0) evidence.push(`会话事件增加 ${eventDelta} 条`)
  if (last.progress) evidence.push(`进度行：${String(last.progress).slice(0, 80)}`)

  if (cpuGrew || outGrew || logGrew || progressMoved || eventDelta > 0) {
    const why = [
      cpuGrew && 'CPU 在涨',
      outGrew && '输出在增长',
      logGrew && '会话日志在增长',
      eventDelta > 0 && '会话有新事件',
      progressMoved && '进度行在变',
    ].filter(Boolean).join('、')
    return { verdict: 'alive', reason: why, evidence }
  }
  if (cpuDelta === null && outputDelta === null && logDelta === null) {
    return { verdict: 'unknown', reason: '没有可比较的有效信号', evidence }
  }
  return { verdict: 'dead', reason: '连续采样的可比较信号未达到推进阈值', evidence }
}
