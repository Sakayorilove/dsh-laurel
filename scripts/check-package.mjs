#!/usr/bin/env node
/**
 * 轻量安装包成员检查：不需要 Python 或 Gitleaks，Windows / Linux 都能跑。
 *
 * 发布前的完整检查仍是 `pnpm run privacy:release`；这一步只负责回答一个
 * 更快的问题：这次 `pnpm pack` 打出来的 tgz 里，有没有不该出现的本机文件。
 *
 * 用法：
 *   node scripts/check-package.mjs --dir builds
 *   node scripts/check-package.mjs builds/laurel-center-1.9.4.tgz
 *   PACK_DIR=... node scripts/check-package.mjs
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const REQUIRED = [
  'package.json',
  'lib/index.js',
  'lib/client.js',
  'cordis.patch.yml',
  'locale/en.json',
  'locale/zh.json',
  'icon.svg',
  'README.md',
  'LICENSE',
  'THIRD-PARTY.md',
  'release-catalog.json',
]
const FORBIDDEN_PARTS = new Set([
  '.git', 'node_modules', 'packages', 'tests', 'test', 'scripts', 'evidence',
  'private-local', '.local',
  'AGENTS.local.md', 'CLAUDE.local.md', '.privacy-guard.rules.json',
  '.privacy-guard-baseline.json', '.gitleaksignore',
])

function argumentsFrom(argv) {
  const dirFlag = argv.indexOf('--dir')
  if (dirFlag >= 0) return { dir: argv[dirFlag + 1] }
  const file = argv.find((value) => !value.startsWith('-'))
  return file ? { file } : {}
}

function defaultDirectory() {
  // CI 用 PACK_DIR；本机布局可能把 builds 放在仓库外（与 source 同级）。
  for (const candidate of ['builds', join('..', 'builds')]) {
    if (existsSync(candidate) && statSync(candidate).isDirectory()) return candidate
  }
  return 'builds'
}

function findArchive(directory) {
  if (!existsSync(directory) || !statSync(directory).isDirectory()) {
    throw new Error('安装包目录不存在：' + directory)
  }
  const archives = readdirSync(directory)
    .filter((name) => name.startsWith('laurel-center-') && name.endsWith('.tgz') && !name.startsWith('laurel-center-migration-'))
    .map((name) => join(directory, name))
    .filter((path) => statSync(path).isFile())
  if (archives.length === 0) throw new Error('目录里没有 .tgz：' + directory)
  if (archives.length > 1) throw new Error('目录里有多个 .tgz，请显式指定：' + archives.join(', '))
  return archives[0]
}

function listMembers(archive) {
  const tar = spawnSync('tar', ['-tzf', archive], { encoding: 'utf8' })
  if (tar.error) throw new Error('找不到 tar，无法检查安装包成员：' + tar.error.message)
  if (tar.status !== 0) throw new Error('tar 读取安装包失败：' + (tar.stderr || tar.stdout))
  return tar.stdout.split(/\r?\n/).filter(Boolean)
}

const args = argumentsFrom(process.argv.slice(2))
const archive = resolve(args.file || findArchive(resolve(args.dir || process.env.PACK_DIR || defaultDirectory())))
const members = listMembers(archive)
const problems = []
const seen = new Set()

for (const raw of members) {
  if (raw.endsWith('/')) continue
  if (raw.includes('\\')) problems.push('成员使用反斜杠路径：' + raw)
  const parts = raw.split('/')
  if (parts[0] !== 'package' || parts.length < 2) {
    problems.push('成员不在 package/ 根下：' + raw)
    continue
  }
  const name = parts.slice(1).join('/')
  if (name.split('/').some((part) => part === '..' || part === '.')) problems.push('成员包含路径穿越：' + raw)
  const lowered = name.toLowerCase()
  if (seen.has(lowered)) problems.push('成员重复（按大小写不敏感比较）：' + name)
  seen.add(lowered)
  for (const part of name.split('/')) {
    if (FORBIDDEN_PARTS.has(part)) problems.push('成员包含私有/开发目录：' + name)
  }
  if (/^\.env/.test(name) && name !== '.env.example') problems.push('成员包含环境文件：' + name)
}

for (const required of REQUIRED) {
  if (!seen.has(required.toLowerCase())) problems.push('缺少必需成员：' + required)
}

if (problems.length > 0) {
  console.error('安装包检查失败：' + archive)
  for (const problem of problems) console.error('  - ' + problem)
  process.exit(1)
}
console.log('安装包检查通过：' + archive + '（' + members.length + ' 个条目）')
