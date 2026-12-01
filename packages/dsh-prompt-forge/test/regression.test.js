/**
 * Behaviour that failed in a real host, in a shipped build, or that would take
 * the composer down with it. Each case names the defect it prevents.
 *
 * Run: node --test packages/dsh-prompt-forge/test/regression.test.js
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { BUILTIN_TEMPLATES } from '../src/builtins.js'
import { chooseTemplate } from '../src/index.js'
import { createLibrary } from '../src/library.js'
import { rewriteDraft } from '../src/rewrite.js'
import { applyDraftEdits } from '../src/edits.js'

const snapshot = { templates: BUILTIN_TEMPLATES, bindings: [], originals: [] }

const routingCases = [
  ['deepseek-v4.1-flash-1017', 'preset_1017_engineering', '修复 DSH 崩溃，接口别动，跑通回归测试。'],
  ['deepseek-v4.1-flash-1017', 'preset_1017_ui', '用 Three.js 写一个单文件 index.html 的 3D 东京塔。'],
  ['deepseek-v4.1-flash-1017', 'preset_1017_ui', '尽你最大能力做一个 3D 动画，做到极致。'],
  ['deepseek-v4.1-flash-1017', 'preset_1017_discuss', '今天天气不错，随便聊聊。'],
  ['deepseek-v4.1-flash-1017', 'preset_1017_plugin', '写个 DSH 插件，在输入框旁边加一个按钮。'],
  ['gpt-6.2-sol', 'preset_sol_engineering', '重构这个模块的配置读取接口，保留现有测试。'],
  ['gpt-6.2-sol', 'preset_sol_ui', '给 DSH 做一套日夜两版的 UI 主题页面，保留原排版。'],
  ['gpt-6.2-sol', 'preset_sol_delivery', '帮我写一封对外说明邮件，发给合作方。'],
  ['gpt-6.2-sol', 'preset_sol_engineering', 'Look into this repository issue.'],
]

for (const [family, expectedId, text] of routingCases) {
  test(`routing [${family}]: ${text}`, () => {
    const pick = chooseTemplate(text, snapshot, undefined, undefined, family)
    assert.equal(pick?.template.id, expectedId)
  })
}

/** A model that returns exactly one reply and one finish reason. */
function fakeLlm(reply, finish = { kind: 'stop' }) {
  let seen
  return {
    seen: () => seen,
    prepareCall: async (config, _signal, configure) => {
      seen = config
      assert.equal(configure, undefined)
      return {
        config,
        stream: async function* stream() {
          if (reply.length > 0) yield { type: 'text-delta', text: reply }
          yield { type: 'finish', reason: finish }
        },
      }
    },
  }
}

const agent = { id: 'agent-1', model: { current: () => ({ provider: 'p', model: 'm' }) }, options: {} }
const preset = BUILTIN_TEMPLATES.find((t) => t.id === 'preset_sol_engineering')

test('a long draft is accepted: no character ceiling on the way in', async () => {
  // 40k characters is far past the 12,000 the 0.4 build rejected with
  // "invalid-draft", which is the complaint that started 0.5.
  const source = '麻烦你把解码逻辑抽成函数。' + '把这段逻辑抽成函数，保留现有行为。'.repeat(2400)
  const reply = JSON.stringify({ edits: [{ before: '麻烦你把解码逻辑抽成函数。', after: '请把解码逻辑抽成函数。' }] })
  const llm = fakeLlm(reply)
  const result = await rewriteDraft({ llm, agent, source, template: preset })
  assert.equal(result.kind, 'draft')
  assert.equal(result.text, source.replace('麻烦你', '请'))
  assert.equal('maxTokens' in llm.seen(), false)
})

test('a terminating length reason rejects even complete-looking edits', async () => {
  const source = '写一份说明。'
  const reply = JSON.stringify({ edits: [{ before: source, after: '写一份清楚的说明。' }] })
  const result = await rewriteDraft({ llm: fakeLlm(reply, { kind: 'max-tokens' }), agent, source })
  assert.deepEqual(result, { kind: 'error', code: 'model-limit' })
})

test('a short rewrite leaves the output budget to the host and keeps the session reasoning setting', async () => {
  const reasoningAgent = { ...agent, model: { current: () => ({ provider: 'p', model: 'm', reasoningEffort: 'high' }) } }
  const llm = fakeLlm('{"edits":[]}')
  const result = await rewriteDraft({ llm, agent: reasoningAgent, source: '整理一下。' })
  assert.equal(result.kind, 'draft')
  assert.deepEqual(llm.seen(), { provider: 'p', model: 'm', reasoningEffort: 'high' })
})

test('a failed model call returns an error code and no partial text', async () => {
  const result = await rewriteDraft({
    llm: fakeLlm('半截话', { kind: 'error', failure: { status: 500 } }),
    agent,
    source: '改一下',
    template: preset,
  })
  assert.equal(result.kind, 'error')
  assert.equal(result.code, 'model-failed')
  assert.equal('text' in result, false)
})

test('rate limit and auth failures are named, not collapsed', async () => {
  const rate = await rewriteDraft({
    llm: fakeLlm('x', { kind: 'error', failure: { status: 429 } }),
    agent,
    source: '改一下',
    template: preset,
  })
  assert.equal(rate.code, 'model-rate-limit')

  const auth = await rewriteDraft({
    llm: fakeLlm('x', { kind: 'error', failure: { status: 401 } }),
    agent,
    source: '改一下',
    template: preset,
  })
  assert.equal(auth.code, 'model-auth')
})

test('an empty reply is invalid output, not an empty draft that would wipe the composer', async () => {
  const result = await rewriteDraft({ llm: fakeLlm('   '), agent, source: '改一下', template: preset })
  assert.equal(result.kind, 'error')
  assert.equal(result.code, 'model-invalid')
})

test('a missing model is reported before any network work', async () => {
  const result = await rewriteDraft({ llm: fakeLlm('x'), agent: { id: 'a' }, source: '改一下' })
  assert.equal(result.kind, 'error')
  assert.equal(result.code, 'model-unavailable')
})

test('cancellation wins over a late reply', async () => {
  const controller = new AbortController()
  controller.abort()
  const result = await rewriteDraft({
    llm: fakeLlm('迟到的结果'),
    agent,
    source: '改一下',
    template: preset,
    signal: controller.signal,
  })
  assert.equal(result.kind, 'error')
  assert.equal(result.code, 'cancelled')
})

test('suggestions address independent exact spans with unchanged text between them', async () => {
  const source = '就是说请修一下刷新崩溃。只改 src/refresh.ts，别动导航。然后就是运行 pnpm test。'
  const edits = [
    { before: '然后就是运行', after: '然后运行' },
    { before: '就是说请修一下', after: '请修复' },
  ]
  const result = await rewriteDraft({ llm: fakeLlm(JSON.stringify({ edits })), agent, source })
  assert.equal(result.text, '请修复刷新崩溃。只改 src/refresh.ts，别动导航。然后运行 pnpm test。')
  assert.equal(applyDraftEdits(source, [result.edits[1]]), source.replace('然后就是运行', '然后运行'))
  assert.equal(applyDraftEdits('新稿' + source, result.edits), null)
})

test('a declared no-op keeps the exact input', async () => {
  const source = '  改按钮。\n'
  const result = await rewriteDraft({ llm: fakeLlm('{"edits":[]}'), agent, source })
  assert.equal(result.unchanged, true)
  assert.equal(result.text, source)
})

test('a malformed, missing, repeated or overlapping anchor is rejected', async () => {
  const source = '改按钮。再改颜色。改按钮。'
  for (const reply of [
    '这是不相关的回答',
    JSON.stringify({ edits: [{ before: '不存在', after: '方案' }] }),
    JSON.stringify({ edits: [{ before: '改按钮', after: '改控件' }] }),
    JSON.stringify({ edits: [{ before: '。再改', after: '，再改' }, { before: '再改颜色', after: '再改配色' }] }),
  ]) {
    const result = await rewriteDraft({ llm: fakeLlm(reply), agent, source })
    assert.deepEqual(result, { kind: 'error', code: 'model-invalid' }, reply)
  }
})

test('edits cannot silently drop protected facts, quoted text, or prohibitions', async () => {
  const source = '走 PhotoCraft，版本 v1.2.3，更新 src/refresh.ts，别动导航，保留 `rpcId`。运行 pnpm test。'
  for (const [before, after] of [
    ['PhotoCraft', 'MCP'],
    ['1.2.3', '1.2.4'],
    ['refresh', 'report'],
    ['别动', '移动'],
    ['rpcId', 'id'],
    ['pnpm test', 'pnpm build'],
  ]) {
    const result = await rewriteDraft({ llm: fakeLlm(JSON.stringify({ edits: [{ before, after }] })), agent, source })
    assert.deepEqual(result, { kind: 'error', code: 'model-unsafe-edit' }, before)
  }
})

test('an explicit reference can use bounded text from the current session only', async () => {
  const ref = { ...agent, session: { deriveMessages: () => [
    { role: 'system', content: [{ type: 'text', text: 'hidden' }] },
    { role: 'assistant', source: { kind: 'model' }, content: [
      { type: 'thinking', text: 'thinking' },
      { type: 'text', text: '第二套是墨蓝夜间配色。' },
    ] },
    { role: 'tool', content: [{type: 'text', text: 'tool output'}] },
  ] } }
  let call
  const llm = { prepareCall: async (config) => ({
    config,
    stream: async function* stream(args) {
      call = args
      yield { type: 'text-delta', text: '{"edits":[]}' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }) }
  for (const [source, mode, hasContext] of [['刚才第二套继续，按钮不要动。', 'polish', true], ['只改按钮。', 'structure', false]]) {
    const result = await rewriteDraft({ llm, agent: ref, source, mode })
    const payload = JSON.parse(call.messages[0].content[0].text)
    assert.equal(result.usedContext, hasContext)
    assert.equal(call.reasoningEffort, undefined)
    assert.match(call.system, hasContext ? /Light polish/ : /Organize existing material/)
    assert.deepEqual(payload.recent, hasContext ? [{ role: 'assistant', text: '第二套是墨蓝夜间配色。' }] : undefined)
  }
})

test('a fresh profile gets all ten presets and can bind one', () => {
  const home = mkdtempSync(join(tmpdir(), 'forge-cold-'))
  try {
    const library = createLibrary(home)
    const listed = library.request({ op: 'list' })
    assert.equal(listed.templates.length, 10)
    const ids = listed.templates.map((t) => t.id).sort()
    assert.deepEqual(ids, [
      'preset_1017_delivery', 'preset_1017_discuss', 'preset_1017_engineering', 'preset_1017_plugin', 'preset_1017_ui',
      'preset_sol_delivery', 'preset_sol_discuss', 'preset_sol_engineering', 'preset_sol_plugin', 'preset_sol_ui',
    ])
    const bound = library.request({
      op: 'bind', revision: listed.revision, path: 'C:/sandbox/prompts', templateId: 'preset_1017_plugin',
    })
    assert.equal(bound.bindings[0].templateId, 'preset_1017_plugin')

    const pick = chooseTemplate('随便写点什么', bound, 'C:/sandbox/prompts', undefined, 'deepseek-v4.1-flash-1017')
    assert.equal(pick.template.id, 'preset_1017_plugin')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('a deleted preset falls back to another one instead of returning nothing', () => {
  const home = mkdtempSync(join(tmpdir(), 'forge-del-'))
  try {
    const library = createLibrary(home)
    const listed = library.request({ op: 'list' })
    const target = listed.templates.find((t) => t.id === 'preset_1017_ui')
    const after = library.request({
      op: 'delete', revision: listed.revision, id: target.id, expectedVersion: target.version,
    })
    assert.equal(after.templates.some((t) => t.id === 'preset_1017_ui'), false)
    const pick = chooseTemplate('把首页配色改好看一点', after, undefined, undefined, 'deepseek-v4.1-flash-1017')
    assert.ok(pick?.template, 'still routes somewhere')
    assert.notEqual(pick.template.id, 'preset_1017_ui')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
