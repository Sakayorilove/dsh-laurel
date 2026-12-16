/**
 * 原子替换：tmp → rename，对 Windows 的瞬时占用做有界重试。
 *
 * 为什么不能直接 `renameSync`：Windows 上只要目标文件被**任何**句柄打开着，
 * rename 就返回 EPERM；Linux 上同样的调用完全合法（rename 只换目录项，不动 inode）。
 * 于是「写 tmp、再 rename 覆盖正式文件」这个在 Linux 上验证过的原子写法，在 Windows
 * 上会因为 Defender 扫描、OneDrive 同步、或本进程另一个读者恰好持有目标而间歇失败。
 * 这是只在 WSL / Linux 里跑测试**结构上看不见**的一类 bug。
 *
 * 实测（本机 Windows 11，C: 与 D: 均一致）：
 *   rename over open-read  → EPERM
 *   rename over open-write → EPERM
 *   linkSync（锁用）       → OK
 *   dir fsync              → EPERM（blob.mjs 已单独兜住）
 * 而重试版本在同一个竞争条件下成功（约 90ms 内重试通过）。
 *
 * 只重试 EPERM / EBUSY / EACCES —— 持有者通常几十毫秒就放开。
 * 其它错误（ENOSPC、EXDEV 跨设备、ENOENT）立即抛出，不掩盖真实问题。
 */

import { renameSync } from 'node:fs'

const TRANSIENT = new Set(['EPERM', 'EBUSY', 'EACCES'])

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    // 不支持 SharedArrayBuffer 的运行时：放弃等待，靠剩余重试兜底
  }
}

/**
 * @param {string} tmp 已写好、已 fsync 的临时路径
 * @param {string} dest 正式路径
 * @param {{attempts?: number, delayMs?: number}} [options] 默认总计约 300ms 的重试预算
 */
export function replaceFileSync(tmp, dest, { attempts = 20, delayMs = 15 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return renameSync(tmp, dest)
    } catch (error) {
      if (!TRANSIENT.has(error?.code) || attempt >= attempts) throw error
      sleepSync(delayMs)
    }
  }
}
