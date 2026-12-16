/**
 * 超时/取消原语——**自带实现**，不依赖宿主的内部包。
 *
 * 为什么不 `import '@deepseek-ai/dsh-timeout'`：实测该包不在 profile 的 node_modules 里
 * （`<profile>\node_modules\@deepseek-ai\` 只有少量共享包，没有它），
 * 外部插件 import 它会直接 `Cannot find package`；宿主内部的 asar 解析顺序只是偶尔兜住，
 * 不能当作契约。插件包必须自包含才能稳定加载。
 *
 * 语义与宿主那份保持一致（见 app.asar/dsh/node_modules/@deepseek-ai/dsh-timeout/src/index.ts）：
 * 只发通知，不负责停活；`timeoutMs <= 0` 表示不设超时。
 *
 * @module dsh-liveness-guard/timeout
 */

/** 携带能力自有错误码与已到期时长的取消原因。 */
export class TimeoutReason extends Error {
  name = 'TimeoutReason'

  /**
   * @param {string} code 能力自有超时码。
   * @param {number} timeoutMs 到期的时限（毫秒）。
   */
  constructor(code, timeoutMs) {
    super(`${code} after ${timeoutMs}ms`)
    this.code = code
    this.timeoutMs = timeoutMs
  }
}

/** Node 在不被夹到 1ms 的情况下能调度的最大延时。 */
export const MAX_TIMER_DELAY_MS = 2_147_483_647

/**
 * 把上游取消与一个可识别的超时熔成一个信号。
 *
 * @param {AbortSignal|undefined} upstream 调用方的取消信号。
 * @param {number} timeoutMs 时限；`<= 0` 表示不设超时。
 * @param {string} code 盖到 TimeoutReason 上的能力自有码。
 * @returns {{signal: AbortSignal, [Symbol.dispose]: () => void}} 融合后的信号与清理器。
 */
export function deadline(upstream, timeoutMs, code) {
  if (timeoutMs <= 0) {
    return { signal: upstream ?? new AbortController().signal, [Symbol.dispose]() {} }
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_TIMER_DELAY_MS) {
    throw new Error(`deadline timeoutMs must be a positive finite number no greater than ${MAX_TIMER_DELAY_MS}`)
  }
  const timer = new AbortController()
  const id = setTimeout(() => { timer.abort(new TimeoutReason(code, timeoutMs)) }, timeoutMs)
  return {
    // AbortSignal.any 采用先中止那一方的 reason，所以竞态只有一个原因。
    signal: upstream !== undefined ? AbortSignal.any([upstream, timer.signal]) : timer.signal,
    [Symbol.dispose]() { clearTimeout(id) },
  }
}

/**
 * 从带 reason 的对象里取出本能力的超时原因。
 *
 * @param {AbortSignal|{reason?: unknown}} x 信号或任何携带 reason 的对象。
 * @param {string} [code] 给出时只匹配该码；外来码按普通取消处理。
 * @returns {TimeoutReason|undefined} 匹配的原因，否则 undefined。
 */
export function timeoutOf(x, code) {
  const reason = x?.reason
  if (!(reason instanceof TimeoutReason)) return undefined
  return code === undefined || reason.code === code ? reason : undefined
}
