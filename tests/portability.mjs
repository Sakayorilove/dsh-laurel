import { mkdtempSync, rmSync, writeFileSync, readlinkSync, symlinkSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * 平台能力探测。
 *
 * 这几条用例原本假定 POSIX：能随便建符号链接、文件模式里带执行位。
 * Windows 上两者都可能不成立（建链接要开发者模式或管理员；NTFS 不存 POSIX 执行位），
 * 于是「在开发者自己的机器上 `pnpm test` 必然红 4 条」—— 那不是代码坏了，
 * 是断言把一个平台特性当成了普遍事实。
 *
 * 探测而不是判断 `process.platform === 'win32'`：WSL 里 process.platform 仍是 linux，
 * 而开启了开发者模式的 Windows 真的能建链接。能不能做，试一次最准。
 */

function probe(fn) {
  const root = mkdtempSync(join(tmpdir(), 'laurel-probe-'))
  try {
    return fn(root)
  } catch {
    return false
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** 不需要提权就能创建符号链接。 */
export function canSymlink() {
  return probe((root) => {
    const target = join(root, 'target.txt')
    writeFileSync(target, 'x')
    symlinkSync(target, join(root, 'link.txt'))
    return true
  })
}

/** 符号链接保存的目标文本原样可读（Windows 会把 POSIX 绝对路径改写成盘符路径）。 */
export function symlinkKeepsTarget(target) {
  return probe((root) => {
    const link = join(root, 'link')
    symlinkSync(target, link)
    return readlinkSync(link) === target
  })
}

/** 文件系统会保存 POSIX 执行位。 */
export function hasExecBit() {
  return probe((root) => {
    const file = join(root, 'probe.sh')
    writeFileSync(file, '#!/bin/sh\n', { mode: 0o755 })
    return (statSync(file).mode & 0o111) !== 0
  })
}
