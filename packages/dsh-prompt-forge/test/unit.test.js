/**
 * Unit tests for the pure layer: presets, classification, routing, storage,
 * rewrite cleaning, and the composer helpers.
 *
 * Run: node --test packages/dsh-prompt-forge/test/unit.test.js
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { BUILTIN_TEMPLATES, PRESET_TASKS, presetIdFor } from '../src/builtins.js'
import { TASKS, CHANNELS, detectTask, detectChannel } from '../src/classify.js'
import { chooseTemplate, detectModelFamily, matchesPattern } from '../src/index.js'
import { createLibrary } from '../src/library.js'
import { normalizeTemplate } from '../src/templates.js'
import { Config, DEFAULTS } from '../src/schema.js'
import { buildSystem, cleanRewrite, parseChangeHeader } from '../src/rewrite.js'
import { chars } from '../src/client-logic.js'
import { resolveDshHome, storePaths } from '../src/store.js'

const snapshotOf = (templates = BUILTIN_TEMPLATES, bindings = []) => ({ templates, bindings, originals: [] })

test('ten built-in presets: five tasks x two model families', () => {
  assert.equal(BUILTIN_TEMPLATES.length, 10)
  const for1017 = BUILTIN_TEMPLATES.filter((t) => t.targetModel === 'deepseek-v4.1-flash-1017')
  const forSol = BUILTIN_TEMPLATES.filter((t) => t.targetModel === 'gpt-6.2-sol')
  assert.equal(for1017.length, 5)
  assert.equal(forSol.length, 5)
  for (const task of TASKS) {
    assert.equal(for1017.some((t) => t.taskKind === task), true, `1017 covers ${task}`)
    assert.equal(forSol.some((t) => t.taskKind === task), true, `Sol covers ${task}`)
  }
})

test('every preset has guidance, a skeleton, and at least one anti-pattern', () => {
  for (const preset of BUILTIN_TEMPLATES) {
    assert.ok(preset.guide.length > 40, `${preset.id} has a usable guide`)
    assert.ok(preset.render.length > 40, `${preset.id} has a usable skeleton`)
    assert.ok((preset.antiPatterns?.length ?? 0) > 0, `${preset.id} lists anti-patterns`)
    assert.equal(preset.policy.strength, 'rewrite')
  }
})

test('the two families are worded differently, not copied', () => {
  for (const task of PRESET_TASKS) {
    const a = BUILTIN_TEMPLATES.find((t) => t.id === presetIdFor('deepseek-v4.1-flash-1017', task))
    const b = BUILTIN_TEMPLATES.find((t) => t.id === presetIdFor('gpt-6.2-sol', task))
    assert.ok(a && b, `${task} has both families`)
    assert.notEqual(a.guide, b.guide, `${task}: guides differ`)
    assert.notEqual(a.render, b.render, `${task}: skeletons differ`)
  }
})

test('1017 presets name a stopping point; Sol presets carry no length instruction', () => {
  const stops = /不要继续|做到这里|停下来|停止|验收|完成判据|跑通|自检|收尾|完成前|只问我一个|不要多写|就停/
  // A length *ceiling* is the thing Sol does not need; naming 「请简洁」 as a
  // forbidden instruction (Sol's own preset does) is not a ceiling.
  const lengthWords = /尽量简短|写得简短|保持简短|不要超过\s*\d+\s*字|控制在\s*\d+\s*字|as short as possible|keep it under \d+ words/
  for (const preset of BUILTIN_TEMPLATES.filter((t) => t.targetModel === 'deepseek-v4.1-flash-1017')) {
    assert.ok(stops.test(preset.guide + preset.render), `${preset.id} names a stopping point`)
  }
  for (const preset of BUILTIN_TEMPLATES.filter((t) => t.targetModel === 'gpt-6.2-sol')) {
    assert.ok(!lengthWords.test(preset.guide + preset.render), `${preset.id} has no length instruction`)
  }
})

test('normalizeTemplate rejects malformed input and accepts a legacy slot template', () => {
  assert.ok('issues' in normalizeTemplate(null))
  assert.ok('issues' in normalizeTemplate({ id: 'Bad-Id', name: 'x', render: 'y' }))
  assert.ok('issues' in normalizeTemplate({ id: 'ok_id', name: 'x', render: '' }))

  const legacy = normalizeTemplate({
    id: 'legacy_style',
    name: 'Legacy',
    slots: [{ key: 'goal', label: '目标', required: true, cues: ['想要'] }],
    render: '目标：{{goal}}',
  })
  assert.equal('template' in legacy, true)
  assert.equal(legacy.template.kind, 'slot')
  assert.equal(legacy.template.slots[0].key, 'goal')

  const rewrite = normalizeTemplate({ id: 'plain_style', name: 'Plain', render: '目标：x', guide: '保留细节' })
  assert.equal(rewrite.template.kind, 'rewrite')
  assert.deepEqual(rewrite.template.slots, [])
})

test('task classification lets meta-intent win over subject matter', () => {
  assert.equal(detectTask('我想聊聊要不要重写这个插件').task, 'discuss')
  assert.equal(detectTask('写个 DSH 插件，在输入框旁边加按钮').task, 'plugin')
  assert.equal(detectTask('登录页按钮点着没反应').task, 'engineering')
  assert.equal(detectTask('把首页配色改好看一点').task, 'ui')
  assert.equal(detectTask('帮我写一封对外说明邮件').task, 'delivery')
  assert.equal(detectTask('今天天气不错').task, 'general')
})

test('routing follows (model family, task) and flags an unknown task', () => {
  const pick = (text, family) => chooseTemplate(text, snapshotOf(), undefined, undefined, family)
  assert.equal(pick('写个插件在输入框旁边', 'deepseek-v4.1-flash-1017').template.id, 'preset_1017_plugin')
  assert.equal(pick('登录页按钮点着没反应', 'gpt-6.2-sol').template.id, 'preset_sol_engineering')
  assert.equal(pick('把首页配色改好看一点', 'deepseek-v4.1-flash-1017').template.id, 'preset_1017_ui')

  const unknown = pick('zxqv', 'deepseek-v4.1-flash-1017')
  assert.equal(unknown.generic, true)
  assert.equal(unknown.template.id, 'preset_1017_engineering')
})

test('an explicit preset beats routing; a project binding beats routing', () => {
  const pinned = chooseTemplate('登录页按钮点着没反应', snapshotOf(), 'C:/sandbox/app', 'preset_1017_ui', 'gpt-6.2-sol')
  assert.equal(pinned.template.id, 'preset_1017_ui')

  const bound = chooseTemplate('登录页按钮点着没反应', snapshotOf(BUILTIN_TEMPLATES, [
    { id: 'c:/sandbox/**', templateId: 'preset_sol_delivery' },
  ]), 'C:/sandbox/app', undefined, 'gpt-6.2-sol')
  assert.equal(bound.template.id, 'preset_sol_delivery')
  assert.equal(bound.bound, true)
})

test('a disabled preset is never selected', () => {
  const templates = BUILTIN_TEMPLATES.map((t) => (t.id === 'preset_sol_engineering'
    ? { ...t, policy: { ...t.policy, strength: 'off' } }
    : t))
  const pick = chooseTemplate('登录页按钮点着没反应', snapshotOf(templates), undefined, undefined, 'gpt-6.2-sol')
  assert.notEqual(pick?.template.id, 'preset_sol_engineering')
})

test('model family detection covers both ids plus unknown', () => {
  assert.equal(detectModelFamily('deepseek-v4.1-flash-1017'), 'deepseek-v4.1-flash-1017')
  assert.equal(detectModelFamily('DeepSeek-V4.1-Flash'), 'deepseek-v4.1-flash-1017')
  assert.equal(detectModelFamily('gpt-6.2-sol'), 'gpt-6.2-sol')
  assert.equal(detectModelFamily('gpt-6.2'), 'gpt-6.2-sol')
  assert.equal(detectModelFamily('claude-x'), 'any')
  assert.equal(detectModelFamily(undefined), 'any')
})

test('glob binding respects segment boundaries', () => {
  assert.equal(matchesPattern('C:\\sandbox\\app\\src', 'c:/sandbox/**'), true)
  assert.equal(matchesPattern('C:/sandbox/app', 'c:/sandbox/*'), true)
  assert.equal(matchesPattern('C:/sandbox/app/src', 'c:/sandbox/*'), false)
  assert.equal(matchesPattern('C:/sandboxX/app', 'c:/sandbox/*'), false)
})

test('config accepts a legacy patch and normalises mode', () => {
  const legacy = Config['~standard'].validate({ mode: 'slot', diagnose: true, allowRewrite: true })
  assert.equal(legacy.value.mode, 'rewrite')
  assert.equal('issues' in Config['~standard'].validate({ mode: 'nope' }), true)
  assert.equal('issues' in Config['~standard'].validate({ unknownKey: 1 }), true)
  assert.equal(Config['~standard'].validate({}).value.mode, DEFAULTS.mode)
})

test('cleanRewrite strips a fence and one opener, and keeps the body intact', () => {
  assert.equal(cleanRewrite('```\n目标：改按钮\n```'), '目标：改按钮')
  assert.equal(cleanRewrite('以下是优化后的提示词：\n\n目标：改按钮'), '目标：改按钮')
  assert.equal(cleanRewrite("Here's the rewritten prompt:\n\nGoal: fix it"), 'Goal: fix it')
  assert.equal(cleanRewrite('目标：改按钮\n约束：别动导航'), '目标：改按钮\n约束：别动导航')
  assert.equal(cleanRewrite('   '), '')
})

test('cleanRewrite does not eat a body that merely starts with 优化', () => {
  const text = '优化按钮的点击区域，别动颜色。'
  assert.equal(cleanRewrite(text), text)
})

test('chars counts code points, so the before/after number matches the composer', () => {
  assert.equal(chars('abc'), 3)
  assert.equal(chars('按钮'), 2)
  assert.equal(chars(''), 0)
  assert.equal(chars('按钮ab'), 4)
  assert.equal(chars('👍'), 1)
})

test('library round-trips templates and bindings without a cards key', () => {
  const home = mkdtempSync(join(tmpdir(), 'forge-unit-'))
  try {
    const library = createLibrary(home)
    const initial = library.request({ op: 'list' })
    assert.equal(initial.kind, 'library')
    assert.equal(initial.templates.length, 10)
    assert.equal('cards' in initial, false)

    const bound = library.request({ op: 'bind', revision: initial.revision, path: 'C:/sandbox/app', templateId: 'preset_1017_ui' })
    assert.equal(bound.kind, 'library')
    assert.equal(bound.bindings.length, 1)

    const stale = library.request({ op: 'bind', revision: initial.revision, path: 'C:/sandbox/other', templateId: 'preset_1017_ui' })
    assert.equal(stale.kind, 'error')
    assert.equal(stale.code, 'conflict')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('library rejects the removed card operation instead of silently ignoring it', () => {
  const home = mkdtempSync(join(tmpdir(), 'forge-unit-'))
  try {
    const library = createLibrary(home)
    const revision = library.request({ op: 'list' }).revision
    const result = library.request({ op: 'saveCard', revision, id: 'ui_render', patch: {} })
    assert.equal(result.kind, 'error')
    assert.equal(result.code, 'invalid')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('library survives a corrupt file by refusing instead of throwing', () => {
  const home = mkdtempSync(join(tmpdir(), 'forge-unit-'))
  try {
    mkdirSync(join(home, 'prompt-forge'), { recursive: true })
    writeFileSync(join(home, 'prompt-forge', 'library.json'), '{ not json', 'utf8')
    const result = createLibrary(home).request({ op: 'list' })
    assert.equal(result.kind, 'error')
    assert.equal(result.code, 'storage')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('store paths live under the harness home', () => {
  const paths = storePaths('/tmp/home')
  assert.equal(paths.dir, join('/tmp/home', 'prompt-forge'))
  assert.ok(paths.templates.endsWith('templates.json'))
  assert.equal(typeof resolveDshHome(), 'string')
})

test('the change header is split from the body and kept for the status line', () => {
  const parsed = parseChangeHeader('改动：+终点线 +验收\n\n把按钮修好，跑一遍测试。')
  assert.equal(parsed.declared, true)
  assert.equal(parsed.unchanged, false)
  assert.deepEqual(parsed.changes, ['+终点线', '+验收'])
  assert.equal(parsed.body, '把按钮修好，跑一遍测试。')
  assert.equal(cleanRewrite('改动：−矛盾\n\n目标：改按钮'), '目标：改按钮')
})

test('改动：无 means no replacement, not an empty draft', () => {
  const parsed = parseChangeHeader('改动：无\n\n目标：改按钮')
  assert.equal(parsed.declared, true)
  assert.equal(parsed.unchanged, true)
  assert.deepEqual(parsed.changes, [])
})

test('a reply without a header is still usable and is marked undeclared', () => {
  const parsed = parseChangeHeader('目标：改按钮\n约束：别动导航')
  assert.equal(parsed.declared, false)
  assert.deepEqual(parsed.changes, [])
  assert.equal(parsed.body, '目标：改按钮\n约束：别动导航')
})

test('the header parser survives fences, openers and English change lines', () => {
  assert.equal(parseChangeHeader('```\n改动：+终点线\n\n改按钮\n```').body, '改按钮')
  assert.deepEqual(parseChangeHeader('Changes: +finish line\n\nFix it.').changes, ['+finish line'])
  assert.equal(parseChangeHeader('以下是改写：\n改动：+验收\n\n跑 npm test').body, '跑 npm test')
})

test('light polish is the default and structure changes the editing instructions', () => {
  assert.match(buildSystem(), /Light polish/)
  assert.match(buildSystem('structure'), /Organize existing material/)
  assert.equal(buildSystem('unknown'), buildSystem())
})

test('channel routing defaults to wish and only bounds engineering work', () => {
  assert.equal(detectChannel('今天天气不错，随便聊聊'), 'wish')
  assert.equal(detectChannel('把首页配色改好看一点'), 'wish')
  assert.equal(detectChannel('帮我写一封对外说明邮件'), 'wish')
  assert.equal(detectChannel('登录页按钮点着没反应'), 'execute')
  assert.equal(detectChannel('写个 DSH 插件，在输入框旁边加按钮'), 'execute')
  assert.equal(detectChannel('随便说点什么', 'general'), 'wish')
})

test('config accepts a channel pin and rejects an unknown one', () => {
  assert.equal(Config['~standard'].validate({}).value.channel, 'auto')
  assert.equal(Config['~standard'].validate({ channel: 'execute' }).value.channel, 'execute')
  assert.equal('issues' in Config['~standard'].validate({ channel: 'sometimes' }), true)
})
