#!/usr/bin/env node
/**
 * 跨平台启动项目声明的 pnpm。
 *
 * 为什么需要这一层：Windows 上 pnpm 通常是 `pnpm.cmd`（以及给 PowerShell 的
 * `pnpm.ps1`）。Python 的 `subprocess.run(['pnpm', ...])` 和 Node 的
 * `spawnSync('pnpm', ...)` 都只找可执行文件，找不到 .cmd，于是发布检查在
 * “执行 pnpm”这一步直接失败 —— 而不是在真正要检查的内容上失败。
 *
 * 这里只做一件事：找到 pnpm，并在 Windows 上通过 cmd.exe 启动 .cmd。
 * 退出码原样传回，stdout/stderr 默认直通。
 *
 * 用法：node scripts/run-pnpm.mjs <pnpm 参数...>
 * 也可被其它构建脚本 import：runPnpm(args, options)。
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const WINDOWS = process.platform === 'win32'

function unique(values) {
  return [...new Set(values.filter(Boolean))]
}

/** 在 PATH 中找 pnpm；Windows 上优先 .cmd / .exe，而不是 .ps1。 */
export function findPnpm({ env = process.env } = {}) {
  if (env.PNPM_BIN) {
    if (!existsSync(env.PNPM_BIN)) throw new Error('PNPM_BIN 指向的文件不存在：' + env.PNPM_BIN)
    return env.PNPM_BIN
  }
  if (!WINDOWS) return 'pnpm'

  const names = ['pnpm.cmd', 'pnpm.exe', 'pnpm']
  const directories = unique((env.PATH || env.Path || '').split(delimiter))
  for (const name of names) {
    for (const directory of directories) {
      const candidate = join(directory.replace(/^"|"$/g, ''), name)
      if (existsSync(candidate)) return candidate
    }
  }
  // 让调用方看到和直接 spawn 一样的 ENOENT，而不是静默跳过检查。
  return names[0]
}

function quoteForCmd(value) {
  if (value === '') return '""'
  if (!/[\s"&|<>^()%!]/.test(value)) return value
  return '"' + value.replace(/"/g, '""') + '"'
}

/**
 * 运行 pnpm。
 * @param {string[]} args
 * @param {import('node:child_process').SpawnSyncOptions} [options]
 */
export function runPnpm(args, options = {}) {
  const command = findPnpm({ env: options.env || process.env })
  const spawnOptions = { stdio: 'inherit', ...options }
  if (WINDOWS && /\.(?:cmd|bat)$/i.test(command)) {
    const line = [command, ...args].map(quoteForCmd).join(' ')
    return spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', line], spawnOptions)
  }
  if (WINDOWS && /\.(?:cjs|mjs|js)$/i.test(command)) {
    return spawnSync(process.execPath, [command, ...args], spawnOptions)
  }
  return spawnSync(command, args, spawnOptions)
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  const result = runPnpm(process.argv.slice(2))
  if (result.error) {
    console.error('无法启动 pnpm：' + result.error.message)
    process.exit(result.error.code === 'ENOENT' ? 127 : 1)
  }
  process.exit(result.status ?? 1)
}
