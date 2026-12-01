#!/usr/bin/env node
/**
 * 跨平台启动 Python 脚本。
 *
 * 为什么需要这一层：`privacy:release` 原本写死 `python3 scripts/release-check.py`。
 * 在 Linux/macOS 上没问题；在 Windows 上 `python3` 往往是 Microsoft Store 的
 * 应用执行别名 —— 存在、能解析、但一跑就退出 9009 并提示去商店安装。
 * 结果是发布前的隐私门禁**看起来跑过了，其实什么都没检查**。
 * 对一个把「不泄露隐私」当卖点的仓库，静默跳过的门禁比没有门禁更危险。
 *
 * 所以这里按优先级试真实解释器，用 `--version` 确认它真的能跑，再执行目标脚本。
 *
 * 用法：node scripts/run-python.mjs <script.py> [...args]
 */
import { spawnSync } from 'node:child_process'

const [script, ...rest] = process.argv.slice(2)
if (!script) {
  console.error('用法：node scripts/run-python.mjs <script.py> [...args]')
  process.exit(2)
}

/** Windows 上 `py -3` 最可靠；POSIX 上是 `python3`。 */
const candidates = process.platform === 'win32'
  ? [['py', ['-3']], ['python', []], ['python3', []]]
  : [['python3', []], ['python', []]]

const tried = []
for (const [command, prefix] of candidates) {
  const probe = spawnSync(command, [...prefix, '--version'], { encoding: 'utf8' })
  // 9009 就是商店占位程序；ENOENT 是没装。两种都换下一个。
  if (probe.error || probe.status !== 0) {
    tried.push(`${command} (${probe.error ? probe.error.code : `exit ${probe.status}`})`)
    continue
  }
  const run = spawnSync(command, [...prefix, script, ...rest], { stdio: 'inherit' })
  process.exit(run.status ?? 1)
}

console.error(`未找到可用的 Python 3。已尝试：${tried.join('、')}`)
console.error('请安装 Python 3，或把 `py`/`python` 放进 PATH。')
process.exit(2)
