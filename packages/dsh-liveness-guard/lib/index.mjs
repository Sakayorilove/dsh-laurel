/**
 * dsh-liveness-guard — 长等待的客观存活看门狗（host 插件）。
 *
 * 延长的等待有两种收束条件：目标作业静默，或达到调用自己的绝对上限。
 * 前台 shell 默认只报告可比较的静默证据，保留原始执行结果。
 *
 * @module dsh-liveness-guard
 */
import { execFile } from 'node:child_process'
import { appendFile } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Config, resolveConfig } from './config.mjs'
import { judge, matchPwshProcess, processTreeSample } from './probe.mjs'
import { TimeoutReason, deadline, timeoutOf } from './timeout.mjs'

export { Config }
export { SAMPLE, judge, sampleCpu, matchPwshProcess } from './probe.mjs'

/** loader 诊断用的插件名。 */
export const name = 'liveness-guard'

/** 需要 `tools`（挂接）；`jobs` 用来读进度/输出偏移；`llm` 仅侧边模型开时用到。 */
export const inject = ['tools']

/** 本插件的错误码：既是 deadline 分类码，也是替换结果的 error.code。 */
export const STALL_DETECTED = 'STALL_DETECTED'

function noop() {}

function serviceOf(ctx, name) {
  // Cordis 的 get() 只取可用服务，不会让可选服务阻塞插件挂载。
  return ctx.get(name)
}

const TRACING = process.env.LIVENESS_GUARD_TRACE === '1'

/**
 * 诊断日志：写到 `~/.dsh/liveness-guard.log`。
 *
 * 为什么用文件而不是 stderr：宿主把 stderr 收进了自己的日志管道，插件看不到也找不到。
 * 落盘是唯一能确认"插件到底有没有被调用、探针拿到了什么"的办法。
 */
function traceFile(line) {
  appendFile(join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'liveness-guard.log'),
    `${new Date().toISOString()} ${line}\n`, noop)
}

function trace(label, since) {
  if (TRACING) traceFile(`[trace] ${label} +${Date.now() - since}ms`)
}

function fmtMs(ms) {
  if (!Number.isFinite(ms)) return '?'
  if (ms < 1000) return `${Math.round(ms)}ms`
  const total = Math.round(ms / 1000)
  if (total < 60) return `${total}s`
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}h${String(m).padStart(2, '0')}m`
  return `${m}m${String(s).padStart(2, '0')}s`
}

const execFileAsync = promisify(execFile)

/** 单次异步快照：只读取 pwsh 的命令行，CPU 取同一快照里的内核和用户时间。 */
async function listProcesses(signal) {
  if (process.platform !== 'win32') return []
  const exe = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = '[Console]::OutputEncoding = [Text.Encoding]::UTF8; '
    + 'Get-CimInstance Win32_Process -Property Name,ProcessId,ParentProcessId,CreationDate,CommandLine,KernelModeTime,UserModeTime | '
    + 'Select-Object Name,ProcessId,ParentProcessId,CreationDate,KernelModeTime,UserModeTime,'
    + '@{n="CommandLine";e={if ($_.Name -eq "pwsh.exe") {$_.CommandLine}}} | ConvertTo-Json -Compress'
  const { stdout } = await execFileAsync(exe, ['-NoProfile', '-NonInteractive', '-Command', script],
    { encoding: 'utf8', timeout: 4000, windowsHide: true, signal })
  return [JSON.parse(stdout.trim() || '[]')].flat().filter(Boolean).map((p) => ({
    pid: p.ProcessId,
    parentPid: p.ParentProcessId,
    createdAt: Number(/\/Date\((\d+)/.exec(p.CreationDate)?.[1] ?? Date.parse(p.CreationDate)),
    commandLine: p.CommandLine,
    name: p.Name,
    cpuMs: p.KernelModeTime == null || p.UserModeTime == null ? null
      : (Number(p.KernelModeTime) + Number(p.UserModeTime)) / 10_000,
  }))
}

/** 从工具参数里取命令文本（pwsh / terminal_send 用）。 */
function commandOf(args) {
  if (!args || typeof args !== 'object') return ''
  return typeof args.command === 'string' ? args.command
    : typeof args.text === 'string' ? args.text
      : typeof args.cmd === 'string' ? args.cmd : ''
}

/** 从工具参数里取 job id（job_output 用）。 */
function jobIdOf(args) {
  if (!args || typeof args !== 'object') return ''
  return typeof args.job_id === 'string' ? args.job_id
    : typeof args.jobId === 'string' ? args.jobId : ''
}

/** 通报区分静默判定和绝对上限；后者不证明被等待的任务卡死。 */
function buildNotice({ tool, mode, elapsed, reason, evidence = [], stopNote, sider }) {
  const head = mode === 'clamp'
    ? `⏱ liveness-guard：\`${tool}\` 已结束本次调用（等待 ${fmtMs(elapsed)}）。`
    : `⏱ liveness-guard：\`${tool}\` 运行期间出现静默窗口（总用时 ${fmtMs(elapsed)}）。`
  const lines = [head, `判定依据：${reason}。`]
  if (evidence.length) lines.push(`证据：${evidence.join('；')}。`)
  if (stopNote) lines.push(`收束：${stopNote}`)
  if (sider) lines.push(`侧边模型诊断：${sider}`)
  if (mode === 'clamp' && tool === 'wait_agent') {
    lines.push('只结束 inbox 等待，未对任何子代理发出停止信号。可以结束当前步骤，等后续通知。')
  } else if (mode === 'clamp' && tool === 'job_output') {
    lines.push('只结束本次等待，未取消后台任务。可用 job_output(wait:false) 查看当前输出。')
  }
  return lines.join('\n')
}

function clampResult(notice) {
  return {
    content: [{ type: 'text', text: notice }],
    isError: true,
    error: { message: notice, info: { name: 'StallDetectedError', code: STALL_DETECTED } },
  }
}

function untilSettled(settled, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms)
    settled.then((outcome) => { clearTimeout(timer); resolve(outcome) })
  })
}

function findJobId(exec, fromSeq) {
  if (!Number.isInteger(fromSeq) || exec.callId == null) return undefined
  const session = exec.agent.session
  return session.snapshotEvents?.(fromSeq).find((e) =>
    e.type === 'job/registered' && e.data.toolCall?.callId === exec.callId)?.data.jobId
}

/** 只在工作流或 shell 的精确调用注册了 job 时使用它，避免跨调用串信号。 */
function jobForCall(ctx, exec, jid) {
  if (!jid || !exec.agent?.id) return undefined
  try { return serviceOf(ctx, 'jobs')?.get(jid, exec.agent.id) } catch { return undefined }
}

/** 注册宿主钳制与模型可见的告警投影。 */
export function apply(ctx, rawConfig) {
  const cfg = resolveConfig(rawConfig)
  if (!cfg.enabled) return
  const watch = new Set(cfg.watchTools)
  const warn = new Set(cfg.warnTools)
  if (!watch.size && !warn.size) return
  const notices = new WeakMap()
  let sawFirstCall = false

  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()
    const key = exec.token ?? exec
    const notice = notices.get(key)
    notices.delete(key)
    if (!notice || result.isError || decision.kind !== 'accept' || Object.hasOwn(decision, 'value')) return decision
    const blocks = decision.content ?? result.content
    // 宿主只对单个文本块限长，并从开头保留；告警放在前面才不会被截掉。
    const content = exec.name === 'terminal_send' && blocks.length === 1 && blocks[0].type === 'text'
      ? [{ ...blocks[0], text: `${notice}\n\n${blocks[0].text}` }]
      : [...blocks, { type: 'text', text: notice }]
    return { ...decision, content }
  })

  ctx.on('tools/execute', async (exec, next) => {
    const tool = exec.name
    const args = exec.arguments
    if (!watch.has(tool) && !warn.has(tool)) return next()
    if (args?.run_in_background === true || (tool === 'job_output' && args?.wait !== true)) return next()
    if (!sawFirstCall && cfg.debug) {
      sawFirstCall = true
      traceFile(`已接管 tools/execute：首个目标工具=${tool} watch=${[...watch].join('/')} warn=${[...warn].join('/')} idle=${cfg.idleMs}ms`)
    }

    // 只告警优先，防止旧 profile 把同一个 pwsh 同时配置成硬钳制。
    const isClamp = watch.has(tool) && !warn.has(tool)
    const limit = isClamp ? ((tool === 'wait_agent' && cfg.waitClampMs) || cfg.clampMs) : 0
    const startedAt = Date.now()
    const upstream = exec.signal
    // engines 声明支持 Node 22，而 `using` 声明在 22 上会被解析器拒绝，
    // 这里改为显式释放（deadline 的 dispose 只做 clearTimeout）。
    const budget = deadline(upstream, limit, STALL_DETECTED)
    const stopper = new AbortController()
    const signal = isClamp ? AbortSignal.any([budget.signal, stopper.signal]) : budget.signal
    const sampling = new AbortController()
    const sampleSignal = AbortSignal.any([signal, sampling.signal])
    const fired = Promise.withResolvers()
    const onAbort = () => {
      if (timeoutOf(signal, STALL_DETECTED)) fired.resolve('limit')
    }
    if (isClamp) {
      exec.signal = signal
      signal.addEventListener('abort', onAbort, { once: true })
    }

    const command = tool === 'pwsh' ? commandOf(args) : ''
    const jobFromSeq = exec.agent?.session?.seq
    let jobId = tool === 'job_output' ? jobIdOf(args) : undefined
    let lockedProcess
    let previous
    let sampledVerdict
    let silentVerdict
    let deadStreak = 0
    let sampler

    async function takeSample() {
      const at = Date.now()
      if (!jobId && (tool === 'pwsh' || tool === 'workflow' || tool === 'terminal_send')) {
        jobId = findJobId(exec, jobFromSeq)
      }
      const job = jobForCall(ctx, exec, jobId)
      let processSample = {}
      if (command) {
        const procs = await listProcesses(sampleSignal)
        // Ambiguous fingerprints and reused PIDs are not evidence.
        if (!lockedProcess) {
          const candidates = procs.filter((p) => p.name === 'pwsh.exe' && p.createdAt >= startedAt - 100)
          const pids = matchPwshProcess(command, process.pid, () => candidates)
          if (pids.length === 1) lockedProcess = candidates.find((p) => p.pid === pids[0])
        }
        if (lockedProcess) processSample = processTreeSample(procs, lockedProcess)
      }
      return {
        at, ...processSample,
        outputTotal: job?.output?.total ?? null,
        progress: job?.progress ?? null,
        waitingOnJob: tool === 'job_output' && job?.status === 'running',
        eventSeq: cfg.useSessionLog ? exec.agent?.session?.seq : undefined,
        logBytes: cfg.useSessionLog && typeof rawConfig?.__logBytes === 'function' ? rawConfig.__logBytes() : null,
      }
    }

    // 拆成串行采样，避免慢 CIM 查询叠在一起或阻塞宿主事件循环。
    async function tick() {
      try {
        const sample = await takeSample()
        if (sampleSignal.aborted) return
        sampledVerdict = judge([previous, sample], cfg)
        if (cfg.debug) traceFile(`sample tool=${tool} verdict=${sampledVerdict.verdict} job=${jobId ?? '-'} ${sampledVerdict.evidence.join('; ')}`)
        const comparableJob = sample.waitingOnJob && previous?.waitingOnJob
        previous = sample
        deadStreak = sampledVerdict.verdict === 'dead' ? deadStreak + 1 : 0
        if (sampledVerdict.verdict === 'alive') silentVerdict = undefined
        if (deadStreak >= cfg.silenceWindows) {
          silentVerdict = sampledVerdict
          // 只有读后台任务的等待能因静默提前结束；这不会杀生产者。
          if (isClamp && comparableJob) {
            fired.resolve('stalled')
            stopper.abort(new TimeoutReason(STALL_DETECTED, Date.now() - startedAt))
          }
        }
      } catch (error) {
        previous = undefined
        deadStreak = 0
        if (!sampleSignal.aborted && TRACING) trace(`sample failed: ${error?.message ?? error}`, startedAt)
      } finally {
        if (!sampleSignal.aborted) sampler = setTimeout(tick, cfg.idleMs)
      }
    }
    if (tool === 'pwsh' || tool === 'job_output' || tool === 'workflow' || tool === 'terminal_send' || cfg.useSessionLog) {
      sampler = setTimeout(tick, cfg.idleMs)
    }

    try {
      const settled = Promise.resolve(next()).then((r) => ({ r }), (e) => ({ e }))
      const outcome = await Promise.race([settled, fired.promise])
      sampling.abort()
      clearTimeout(sampler)

      if (typeof outcome !== 'string') {
        if (Object.hasOwn(outcome, 'e')) throw outcome.e
        const terminalQuiet = tool === 'terminal_send'
          && ['inferred_idle', 'timeout'].includes(outcome.r?.value?.waitReason)
          && Date.now() - startedAt >= cfg.idleMs
        if (!isClamp && !upstream?.aborted && !outcome.r?.isError && (silentVerdict || terminalQuiet)) {
          notices.set(exec.token ?? exec, buildNotice({
            tool, mode: 'warn', elapsed: Date.now() - startedAt,
            reason: silentVerdict?.reason ?? '终端报告静默或超时，并已自行返回',
            evidence: silentVerdict?.evidence,
            stopNote: '工具已返回原始结果，未中止执行。',
          }))
        }
        return outcome.r
      }

      const settledAfterAbort = await untilSettled(settled, cfg.graceMs)
      if (upstream?.aborted) {
        if (!settledAfterAbort) throw upstream.reason
        if (Object.hasOwn(settledAfterAbort, 'e')) throw settledAfterAbort.e
        return settledAfterAbort.r
      }
      // 成功与取消竞态时，宿主自己的成功结果优先。
      if (settledAfterAbort && Object.hasOwn(settledAfterAbort, 'r')
        && !settledAfterAbort.r?.isError && settledAfterAbort.r?.error == null) return settledAfterAbort.r

      const elapsed = Date.now() - startedAt
      const reason = outcome === 'stalled' ? silentVerdict.reason : `达到本次调用的等待上限 ${fmtMs(limit)}`
      const verdict = outcome === 'stalled' ? silentVerdict : sampledVerdict
      const stopNote = settledAfterAbort
        ? '已发出取消，工具调用已收束。'
        : `已发出取消，${fmtMs(cfg.graceMs)} 内未收到收束确认。`
      const sider = cfg.siderModel ? await askSider(ctx, cfg, tool, outcome, verdict, upstream) : undefined
      if (upstream?.aborted) throw upstream.reason
      return clampResult(buildNotice({ tool, mode: 'clamp', elapsed, reason, evidence: verdict?.evidence, stopNote, sider }))
    } finally {
      budget[Symbol.dispose]()
      sampling.abort()
      clearTimeout(sampler)
      if (isClamp) {
        signal.removeEventListener('abort', onAbort)
        exec.signal = upstream
      }
    }
  })
}

/** 侧边模型只在收束之后诊断，只传判定类别，不传命令、输出或会话内容。 */
async function askSider(ctx, cfg, tool, trigger, verdict, upstream) {
  if (!cfg.siderProvider || !cfg.siderModelId) return undefined
  const llm = serviceOf(ctx, 'llm')
  if (!llm?.stream || upstream?.aborted) return undefined
  const timeout = deadline(upstream, cfg.siderTimeoutMs, 'LIVENESS_DIAGNOSTIC_TIMEOUT')
  const signal = timeout.signal
  const cancelled = Promise.withResolvers()
  const onAbort = () => cancelled.resolve(undefined)
  signal.addEventListener('abort', onAbort, { once: true })
  try {
    return await Promise.race([cancelled.promise, (async () => {
      let text = ''
      for await (const chunk of llm.stream({
        provider: cfg.siderProvider,
        model: cfg.siderModelId,
        purpose: 'liveness-guard-diag',
        messages: [{ role: 'user', content: [{ type: 'text', text:
          `工具类别：${tool}，收束触发：${trigger}，探针判定：${verdict?.verdict ?? 'unknown'}。请用一句话概括该判定的边界，不要猜测后台任务的状态。`,
        }] }],
        maxTokens: 120,
        signal,
      })) {
        if (chunk.type === 'text-delta') text += chunk.text
        if (text.length >= 300) break
      }
      return text.trim().slice(0, 300) || undefined
    })()])
  } catch {
    return undefined
  } finally {
    timeout[Symbol.dispose]()
    signal.removeEventListener('abort', onAbort)
  }
}
