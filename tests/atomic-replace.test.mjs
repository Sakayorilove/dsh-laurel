import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, openSync, closeSync, renameSync, rmSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * 这组用例针对一个**只在 Windows 上成立**的失败：目标文件被任何句柄打开时，
 * rename 返回 EPERM；Linux 上同样调用合法。原来 13 处原子写都直接 renameSync，
 * 于是在 Windows 上会被 Defender / OneDrive / 并发读者打成间歇失败，
 * 而在 WSL/Linux 里跑测试永远看不见。
 *
 */
const implementations = [
  ['control-center', '../lib/atomic-replace.js'],
]

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'laurel-atomic-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

/** 子进程打开目标并持有一段时间，模拟杀软/同步客户端的短暂占用。 */
function holdOpen(path, ms) {
  const child = spawn(process.execPath, ['-e',
    `const fs=require('fs');const fd=fs.openSync(process.argv[1],'r');` +
    `setTimeout(()=>{try{fs.closeSync(fd)}catch{}},Number(process.argv[2]))`,
    path, String(ms)], { stdio: 'ignore' })
  return child
}

/** 这个平台的 rename 是否真的会被打开着的句柄挡住。 */
function renameBlockedByOpenHandle(dir) {
  const target = join(dir, 'probe-target')
  writeFileSync(target, 'v1')
  const fd = openSync(target, 'r')
  try {
    writeFileSync(join(dir, 'probe-tmp'), 'v2')
    renameSync(join(dir, 'probe-tmp'), target)
    return false
  } catch (error) {
    return error?.code === 'EPERM'
  } finally {
    try { closeSync(fd) } catch { /* ignore */ }
  }
}

for (const [name, specifier] of implementations) {
  const { replaceFileSync } = await import(specifier)

  test(`${name}: 替换内容并在成功后删除临时文件`, (t) => {
    const dir = fixture(t)
    const dest = join(dir, 'state.json')
    writeFileSync(dest, '{"v":1}')
    const tmp = join(dir, 'state.json.tmp')
    writeFileSync(tmp, '{"v":2}')
    replaceFileSync(tmp, dest)
    assert.equal(readFileSync(dest, 'utf8'), '{"v":2}')
    assert.equal(existsSync(tmp), false)
  })

  test(`${name}: 目标被打开时靠重试完成替换`, async (t) => {
    const dir = fixture(t)
    const dest = join(dir, 'ledger.json')
    writeFileSync(dest, '{"v":1}')
    const child = holdOpen(dest, 150)
    t.after(() => child.kill())
    await new Promise((resolve) => setTimeout(resolve, 60)) // 等子进程拿到句柄
    const tmp = join(dir, 'ledger.json.tmp')
    writeFileSync(tmp, '{"v":2}')
    // 预算 30 × 15ms = 450ms，够覆盖 150ms 的占用
    replaceFileSync(tmp, dest, { attempts: 30, delayMs: 15 })
    assert.equal(readFileSync(dest, 'utf8'), '{"v":2}')
  })

  test(`${name}: 非瞬时错误立即抛出，不做无意义重试`, (t) => {
    const dir = fixture(t)
    const started = Date.now()
    assert.throws(
      () => replaceFileSync(join(dir, 'missing.tmp'), join(dir, 'dest.json')),
      (error) => error?.code === 'ENOENT',
    )
    // 立刻失败，不该吃满 300ms 的重试预算
    assert.ok(Date.now() - started < 200, 'ENOENT 不该触发重试')
  })

  test(`${name}: 占用一直不释放时最终抛出，且重试有界`, (t) => {
    const dir = fixture(t)
    if (!renameBlockedByOpenHandle(dir)) return t.skip('此平台的 rename 不被打开句柄阻挡，无法复现该竞争')
    const dest = join(dir, 'stuck.json')
    writeFileSync(dest, '{"v":1}')
    const fd = openSync(dest, 'r')
    t.after(() => { try { closeSync(fd) } catch { /* ignore */ } })
    const tmp = join(dir, 'stuck.json.tmp')
    writeFileSync(tmp, '{"v":2}')
    const started = Date.now()
    assert.throws(() => replaceFileSync(tmp, dest, { attempts: 3, delayMs: 10 }), (error) => error?.code === 'EPERM')
    assert.ok(Date.now() - started >= 30, '应当经过 3 次退避才放弃')
  })
}
