window.__ModuleLoader__.load({
  id: 'dsh-prompt-forge',
  factory(require) {
    const React = require('react')


// ---- protocol.js ----
// Both bundles use the same descriptors. The Host resolves the live Agent
// and applies the gateway's access checks before invoking the draft endpoint.
//
// One endpoint carries every operation (`options`, `forge`, `record`). A cached
// browser half therefore can never ask for a wire method that an older host
// does not have -- the failure that looks like "the button does nothing".
const forgeJson = { mode: 'src-json' }
const forgeCodec = (name, type, accepts) => ({
  mode: 'strict',
  typeSymbol: name.includes('#') ? name : 'dsh-prompt-forge#' + name,
  jsonSchema: { type },
  create: () => ({
    parse(value) {
      if (!accepts(value)) throw new TypeError('Expected ' + name)
      return value
    },
  }),
})
const forgeRequest = forgeCodec('Request', 'object', (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && typeof value.op === 'string')
const forgeSession = forgeCodec('@deepseek-ai/dsh-session/types#SessionId', 'string', (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= 256)
const forgeParameter = { name: 'request', wire: 'request', source: 'json', codec: forgeRequest }

const FORGE_REMOTE = {
  package: 'dsh-prompt-forge',
  descriptors: ['library', 'draft'].map((method) => ({
    id: 'dsh-prompt-forge/' + method,
    service: 'promptForge',
    namespace: 'promptForge',
    method,
    invocation: { kind: 'direct' },
    parameters: method === 'draft'
      ? [{ name: 'agent', wire: 'agentId', source: 'lookup', lookup: 'agent', codec: forgeSession }, forgeParameter]
      : [forgeParameter],
    cancellation: { parameter: 'signal' },
    result: forgeJson,
  })),
}

/**
 * Only the library import/export has a size ceiling, because it is a file the
 * user picks. There is deliberately **no draft length limit**: a prompt is
 * prose, and a plugin that refuses one for being long is a plugin people
 * uninstall. The model's own context window is the real ceiling.
 */
const MAX_IMPORT_CHARS = 256000

// ---- edits.js ----
const FORGE_MODES = ['polish', 'structure']

function applyDraftEdits(source, edits) {
  let result = ''
  let cursor = 0
  for (const { start, before, after } of edits) {
    if (!Number.isInteger(start) || start < cursor || typeof before !== 'string' || !before
      || typeof after !== 'string' || source.slice(start, start + before.length) !== before) return null
    result += source.slice(cursor, start) + after
    cursor = start + before.length
  }
  return result + source.slice(cursor)
}

// Reuse the active session's projected messages. Only explicit references in a
// draft need history, and the rewrite never receives thinking or tool output.
function recentDraftContext(source, session) {
  if (!/(?:刚才|上一轮|上[一两]版|上面|前面|第二套|第[一二三四五\d]+个方案|接着|继续|按之前|\b(?:above|earlier|previous|continue|option (?:two|\d+))\b)/iu.test(source)) return []
  let messages
  try { messages = session?.deriveMessages?.() } catch { return [] }
  if (!Array.isArray(messages)) return []
  const recent = []
  let remaining = 3200
  for (let i = messages.length - 1; i >= 0 && i >= messages.length - 32 && recent.length < 6 && remaining > 0; i--) {
    const { role, content, source: origin } = messages[i]
    if (role !== 'user' && role !== 'assistant') continue
    if (origin?.kind && origin.kind !== (role === 'user' ? 'user' : 'model')) continue
    if (!Array.isArray(content)) continue
    const limit = Math.min(900, remaining)
    let text = ''
    for (const block of content) {
      if (block.type !== 'text' || typeof block.text !== 'string') continue
      text += (text ? '\n' : '') + block.text.slice(0, limit - text.length)
      if (text.length >= limit) break
    }
    text = text.trim()
    if (!text) continue
    recent.push({ role, text })
    remaining -= text.length
  }
  return recent.reverse()
}

// ---- client-logic.js ----
/**
 * Pure helpers for the composer button. No DOM, no React, no `window`.
 *
 * This file exists so the browser half can be unit-tested with `node --test`
 * like the host half. `tools/build-forge.mjs` flattens it into
 * `lib/client.js` inside the `window.__ModuleLoader__.load` wrapper, so it must
 * not import anything and must not touch browser globals.
 *
 * @module dsh-prompt-forge/client-logic
 */

/**
 * Snapshot the composer so a slow model reply cannot land on the wrong draft.
 *
 * `rich` covers everything the plain-text draft does not: attachments, quotes,
 * references, command chips. A rich composer is never overwritten, because
 * `setDraft` would silently drop those parts.
 *
 * @param {any} state - `shell.state.getSnapshot()`
 * @param {any} document - `shell.draftSnapshot`
 * @returns {{ text: string, phase: string, revision: number, attachments: string, rich: boolean } | null}
 */
function compilerSnapshot(state, document) {
  if (typeof state?.draft !== 'string' || !Number.isInteger(state.draftRev)) return null
  return {
    text: state.draft,
    phase: state.phase,
    revision: state.draftRev,
    attachments: JSON.stringify(state.attachmentIds ?? []),
    rich: !document || document.text !== state.draft || !!document.command
      || (document.references?.length ?? 0) > 0 || (document.quotes?.length ?? 0) > 0
      || (state.occurrences?.length ?? 0) > 0,
  }
}

/**
 * Whether the composer still holds exactly the draft the request was made for.
 *
 * Revision alone is not enough: a host may bump the revision without the text
 * changing (paste + undo), and the text alone is not enough either (the same
 * sentence re-typed). Both must match, and the editor must still be plain.
 *
 * @param {{ text: string, phase: string, revision: number, attachments: string, rich: boolean } | null | undefined} captured
 * @param {{ text: string, phase: string, revision: number, attachments: string, rich: boolean } | null | undefined} live
 * @returns {boolean}
 */
function sameComposerDraft(captured, live) {
  return !!captured && !!live && captured.phase === 'plain' && live.phase === 'plain'
    && captured.revision === live.revision && captured.text === live.text
    && captured.rich === live.rich && captured.attachments === live.attachments
}

/**
 * Code-point count, so a Chinese character counts as one and an emoji counts as
 * one. This matches the counter the composer already shows; showing a different
 * number for the same text is what makes a "120 → 148 字" line untrustworthy.
 *
 * @param {string} text
 * @returns {number}
 */
function chars(text) {
  return typeof text === 'string' ? [...text].length : 0
}

// ---- settings.js ----
const forgeField = {
  display: 'block', width: '100%', boxSizing: 'border-box',
  color: 'var(--dsw-alias-label-primary)', background: 'var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-base))',
  border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)',
  padding: '8px', font: 'inherit',
}
const forgeControl = { ...forgeField, width: 'auto', cursor: 'pointer' }

const TASK_TEXT = { plugin: '写插件', engineering: '项目工程', discuss: '聊天沟通', ui: 'UI 许愿', delivery: '对外表达', general: '通用' }
const MODEL_TEXT = {
  'deepseek-v4.1-flash-1017': 'DeepSeek-V4.1-Flash-1017',
  'gpt-6.2-sol': 'GPT-6.2 Sol',
  any: '通用',
}

function newTemplate() {
  return {
    id: 'style_custom_format',
    name: '自定义预设',
    version: 1,
    kind: 'rewrite',
    targetModel: 'any',
    taskKind: 'general',
    match: { anyOf: [['关键词', 'keyword']], minScore: 1 },
    slots: [],
    guide: '按以下重点改写用户的草稿，保留所有具体路径、标识符与约束。不要加长内容。',
    render: '目标：<清晰陈述目标>\n\n约束：\n- <不能改动的边界>\n\n验收：<完成判据>',
    antiPatterns: ['不要擅自替用户补全未说明的业务逻辑。'],
    policy: { strength: 'rewrite', askAtMost: 2, neverInvent: true },
  }
}

function makeForgeSettings(React, callLibrary, hooks = {}) {
  const { createElement: h, useEffect, useState, useRef } = React
  return function ForgeSettings() {
    const [library, setLibrary] = useState(null)
    const [tab, setTab] = useState('presets')
    const [editor, setEditor] = useState(null)
    const [binding, setBinding] = useState({ path: '', templateId: '' })
    const [busy, setBusy] = useState(false)
    const [notice, setNotice] = useState('')
    const [confirm, setConfirm] = useState(null)
    const [usage, setUsage] = useState(null)
    const pending = useRef(null)

    const request = async (input) => {
      if (pending.current) {
        setNotice('上一个操作仍在进行中，请稍候。')
        return null
      }
      const controller = new AbortController()
      pending.current = controller
      setBusy(true)
      setNotice('')
      try {
        const result = await callLibrary(input, controller.signal)
        if (controller.signal.aborted) return null
        if (result.kind === 'error') {
          setNotice(({
            conflict: '内容有冲突，请刷新或换一个 ID。',
            invalid: '请检查预设格式。',
            storage: '预设库读写失败，原文件已保留。',
          }[result.code] ?? '操作失败。') + ' ' + (result.detail ?? ''))
          return null
        }
        if (result.kind === 'library') {
          setLibrary(result)
          if (input?.op !== 'list') hooks.onLibraryUpdated?.()
        }
        if (result.kind === 'usage') setUsage(result)
        return result
      } catch {
        if (!controller.signal.aborted) setNotice('连不上提示词锻造台。')
        return null
      } finally {
        if (pending.current === controller) pending.current = null
        if (!controller.signal.aborted) setBusy(false)
      }
    }

    useEffect(() => {
      void request({ op: 'list' })
      return () => {
        pending.current?.abort()
        pending.current = null
      }
    }, [])

    useEffect(() => {
      if (tab === 'usage' && !usage) void request({ op: 'usage' })
    }, [tab])

    const button = (label, onClick, disabled = false) => h('button', {
      type: 'button', style: forgeControl, disabled: busy || disabled, onClick,
    }, label)
    const row = { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }
    const field = (label, node) => h('label', { style: { display: 'grid', gap: '4px' } }, label, node)
    const muted = { margin: 0, color: 'var(--dsw-alias-label-secondary)', fontSize: '12px', lineHeight: '1.6' }
    const tabBtn = (id, label) => h('button', {
      key: id,
      type: 'button',
      onClick: () => setTab(id),
      style: {
        ...forgeControl,
        border: '1px solid ' + (tab === id ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)'),
        color: tab === id ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-label-primary)',
        borderRadius: '999px',
        padding: '4px 12px',
      },
    }, label)

    function start(item, duplicate = false) {
      const template = item ? structuredClone(item) : newTemplate()
      const { slots, match, antiPatterns, policy, ...fields } = template
      if (duplicate) {
        fields.id += '_copy'
        fields.name += '（副本）'
        delete fields.builtin
      }
      setEditor({
        fields: {
          ...fields,
          targetModel: fields.targetModel ?? 'any',
          taskKind: fields.taskKind ?? 'general',
          guide: fields.guide ?? '',
          strength: policy?.strength === 'off' ? 'off' : 'rewrite',
          antiPatternsText: Array.isArray(antiPatterns) ? antiPatterns.join('\n') : '',
        },
        slots: JSON.stringify(slots ?? [], null, 2),
        match: JSON.stringify(match ?? { anyOf: [], minScore: 1 }, null, 2),
        policy: policy ?? { strength: 'rewrite', askAtMost: 2, neverInvent: true },
        expectedVersion: item && !duplicate ? item.version : null,
      })
    }

    async function save() {
      let slots
      let match
      try {
        slots = JSON.parse(editor.slots)
        match = JSON.parse(editor.match)
      } catch {
        setNotice('匹配规则或兼容槽位需要有效的 JSON。')
        return
      }
      const { strength, antiPatternsText, ...fields } = editor.fields
      const antiPatterns = antiPatternsText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
      const template = {
        ...fields,
        kind: slots.length > 0 && !fields.guide.trim() ? 'slot' : 'rewrite',
        slots,
        match,
        antiPatterns,
        policy: { ...editor.policy, strength: strength === 'off' ? 'off' : 'rewrite' },
      }
      if (await request({ op: 'save', revision: library.revision, template, expectedVersion: editor.expectedVersion })) {
        setEditor(null)
        setNotice('预设已保存。')
      }
    }

    async function exportLibrary() {
      const result = await request({ op: 'export' })
      if (!result) return
      const url = URL.createObjectURL(new Blob([result.text], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'prompt-forge-library.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    async function readImport(event) {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      if (file.size > MAX_IMPORT_CHARS * 3) {
        setNotice('文件过大。')
        return
      }
      try {
        setConfirm({ kind: 'import', text: await file.text(), name: file.name })
      } catch {
        setNotice('无法读取文件。')
      }
    }

    function editorField(key, label, long = false, rows = 4) {
      return field(label, h(long ? 'textarea' : 'input', {
        style: forgeField, value: editor.fields[key] ?? '',
        ...(long ? { rows } : {}),
        readOnly: key === 'id' && editor.expectedVersion !== null,
        onChange: (event) => setEditor({ ...editor, fields: { ...editor.fields, [key]: event.target.value } }),
      }))
    }

    function PresetsTab() {
      return h('div', { style: { display: 'grid', gap: '12px' } },
        h('div', { style: row },
          button('新建预设', () => start(), !library),
          button('补齐内置预设', () => request({ op: 'restoreBuiltins', revision: library.revision }), !library),
          button('导出 JSON', exportLibrary, !library),
          button('刷新', () => request({ op: 'list' })),
          field('导入 JSON', h('input', { type: 'file', accept: '.json,application/json', disabled: busy || !library, onChange: readImport }))),
        h('p', { style: muted }, '十个内置预设：五个任务 × 两个模型各一套措辞。点「优化」时按当前模型自动选，不需要手动挑。'),
        h('ul', { style: { listStyle: 'none', padding: 0, margin: 0 } },
          ...((library?.templates ?? []).map((item) =>
            h('li', { key: item.id, style: { ...row, paddingBlock: '8px', borderBottom: '1px solid var(--dsw-alias-border-l2)' } },
              h('span', { style: { marginInlineEnd: 'auto' } },
                `${item.name} · ${MODEL_TEXT[item.targetModel] ?? '通用'} · ${TASK_TEXT[item.taskKind] ?? item.taskKind} · v${item.version}`
                + `${item.policy?.strength === 'off' ? '（已停用）' : ''}`),
              button('编辑', () => start(item)),
              button('复制', () => start(item, true)),
              button('删除', () => setConfirm({ kind: 'delete', item })))))),
        editor && h('fieldset', { style: { display: 'grid', gap: '8px', borderColor: 'var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)' } },
          h('legend', null, editor.expectedVersion === null ? '新建预设' : '编辑预设'),
          editorField('name', '名称'),
          editorField('id', '预设 ID'),
          h('div', { style: row },
            field('适用模型', h('select', {
              style: forgeControl, value: editor.fields.targetModel,
              onChange: (event) => setEditor({ ...editor, fields: { ...editor.fields, targetModel: event.target.value } }),
            },
            h('option', { value: 'deepseek-v4.1-flash-1017' }, 'DeepSeek-V4.1-Flash-1017'),
            h('option', { value: 'gpt-6.2-sol' }, 'GPT-6.2 Sol'),
            h('option', { value: 'any' }, '通用（任何模型）'))),
            field('任务类型', h('select', {
              style: forgeControl, value: editor.fields.taskKind,
              onChange: (event) => setEditor({ ...editor, fields: { ...editor.fields, taskKind: event.target.value } }),
            },
            ...['plugin', 'engineering', 'discuss', 'ui', 'delivery', 'general'].map((id) =>
              h('option', { key: id, value: id }, TASK_TEXT[id] ?? id)))),
            field('启用状态', h('select', {
              style: forgeControl, value: editor.fields.strength,
              onChange: (event) => setEditor({ ...editor, fields: { ...editor.fields, strength: event.target.value } }),
            },
            h('option', { value: 'rewrite' }, '启用'),
            h('option', { value: 'off' }, '停用（不参与路由）')))),
          editorField('guide', '改写指令（给改写模型看）', true, 5),
          editorField('render', '输出骨架', true, 6),
          editorField('antiPatternsText', '避坑清单（每行一条）', true, 3),
          h('details', null,
            h('summary', { style: { cursor: 'pointer', color: 'var(--dsw-alias-label-secondary)' } }, '高级：关键词与兼容槽位 JSON'),
            h('div', { style: { display: 'grid', gap: '8px', marginTop: '8px' } },
              field('匹配关键词 JSON', h('textarea', {
                style: forgeField, rows: 4, value: editor.match,
                onChange: (event) => setEditor({ ...editor, match: event.target.value }),
              })),
              field('兼容槽位 JSON', h('textarea', {
                style: forgeField, rows: 3, value: editor.slots,
                onChange: (event) => setEditor({ ...editor, slots: event.target.value }),
              })))),
          h('div', { style: row }, button('保存预设', save), button('取消编辑', () => setEditor(null)))))
    }

    function BindingsTab() {
      return h('fieldset', { style: { display: 'grid', gap: '8px', borderColor: 'var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)' } },
        h('legend', null, '项目绑定'),
        h('p', { style: muted }, '输入绝对路径。* 匹配一级目录，** 匹配多级目录。绑定优先于模型默认预设——识别错任务时，用这里固定一个预设。'),
        h('div', { style: { ...row, alignItems: 'end' } },
          h('div', { style: { flex: '1 1 280px' } },
            field('项目路径', h('input', {
              style: forgeField, value: binding.path,
              onChange: (event) => setBinding({ ...binding, path: event.target.value }),
            }))),
          hooks.pickDirectory && button('选择目录…', async () => {
            const picked = await hooks.pickDirectory()
            if (picked) setBinding((prev) => ({ ...prev, path: picked }))
          })),
        field('预设', h('select', {
          style: forgeField, value: binding.templateId,
          onChange: (event) => setBinding({ ...binding, templateId: event.target.value }),
        },
        h('option', { value: '' }, '选择预设'),
        ...(library?.templates ?? []).map((item) => h('option', { key: item.id, value: item.id }, item.name)))),
        button('保存绑定', async () => {
          if (await request({ op: 'bind', revision: library.revision, ...binding })) setNotice('项目绑定已保存。')
        }, !binding.path.trim() || !binding.templateId),
        ...(library?.bindings ?? []).map((item) => h('div', { key: item.id, style: row },
          h('span', null, item.id + ' → ' + (library.templates.find((t) => t.id === item.templateId)?.name ?? item.templateId)),
          button('移除绑定', () => request({ op: 'unbind', revision: library.revision, path: item.id })))))
    }

    function UsageTab() {
      if (!usage) return h('p', { style: muted }, '正在读取本地使用记录…')
      const ok = usage.forge?.ok ?? 0
      const fail = usage.forge?.fail ?? 0
      const total = ok + fail
      return h('div', { style: { display: 'grid', gap: '12px' } },
        h('p', { style: muted }, '只记成功/失败/还原的次数，不记草稿内容，不上传。还原次数高说明措辞不合适，可以改上面预设里的「改写指令」。'),
        h('div', { style: { display: 'flex', gap: '16px', flexWrap: 'wrap' } },
          ...[
            ['改写成功', ok],
            ['改写失败', fail],
            ['还原', usage.restores],
            ['成功率', total === 0 ? '—' : Math.round((ok / total) * 100) + '%'],
          ].map(([label, value]) => h('div', { key: label, style: { minWidth: '88px' } },
            h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)' } }, label),
            h('div', { style: { fontSize: '20px' } }, String(value))))))
    }

    return h('div', { style: { display: 'grid', gap: '12px', color: 'var(--dsw-alias-label-primary)' } },
      h('h2', { style: { margin: 0 } }, '提示词锻造台'),
      h('p', { style: muted }, '输入框旁边一个「优化」按钮：按当前模型和任务类型重写这段请求，直接替换输入框，按「还原」退回原话。不自动发送。'),
      h('div', { style: row },
        tabBtn('presets', `预设 ${library?.templates?.length ?? 0}`),
        tabBtn('bindings', '项目绑定'),
        tabBtn('usage', '使用情况')),
      notice && h('div', { role: 'status', style: { fontSize: '12px' } }, notice),
      confirm && h('div', { style: { ...row, border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 'var(--dsw-radius-md)', padding: '8px' } },
        confirm.kind === 'import'
          ? h('span', null, '导入 ' + confirm.name + '。替换导入会覆盖当前预设与绑定。')
          : h('span', null, '删除「' + confirm.item.name + '」及其项目绑定？'),
        confirm.kind === 'import'
          ? ['merge', 'replace'].map((mode) => h('span', { key: mode }, button(
            mode === 'merge' ? '合并导入' : '替换导入', async () => {
              if (await request({ op: 'import', mode, text: confirm.text, revision: library.revision })) {
                setConfirm(null)
                setEditor(null)
                setNotice('已导入。')
              }
            })))
          : button('确认删除', async () => {
            if (await request({ op: 'delete', revision: library.revision, id: confirm.item.id, expectedVersion: confirm.item.version })) {
              if (editor?.fields.id === confirm.item.id) setEditor(null)
              setConfirm(null)
              setNotice('预设已删除。')
            }
          }),
        button('取消', () => setConfirm(null))),
      tab === 'presets' ? PresetsTab() : tab === 'bindings' ? BindingsTab() : UsageTab())
  }
}

// ---- client.js ----
/**
 * Browser half.
 *
 * Suggestions stay next to the draft. Applying selected edits validates the
 * live composer again and records the exact original in the undo journal.
 */

const copyByLocale = {
  zh: {
    run: '轻润色',
    structure: '整理结构',
    apply: '应用所选',
    discard: '取消',
    before: '原文',
    after: '建议',
    replacement: '改为',
    remove: '删除这段',
    usedContext: '已参考近期对话',
    stop: '停止',
    undo: '还原',
    done: (before, after, count) => `已应用 ${count} 处 · ${before} → ${after} 字`,
    busy: '正在改写',
    unchanged: '这段已经够清楚，没有改写建议。',
    titlePlain: '理顺语句和标点，保留原来的语气与要求',
    titleStructure: '把已有要求分组、分段或列成清单',
    errors: {
      disabled: '改写已关闭（设置 → 提示词锻造台）。',
      storage: '预设库读不出来，输入框没动。',
      'model-unavailable': '当前会话没有可用模型。',
      'model-failed': '模型请求失败，输入框没动。',
      'model-invalid': '模型没返回可用的文字，输入框没动。',
      'model-limit': '模型输出不完整，原稿已保留。',
      'model-unsafe-edit': '建议改动了原文里的关键内容，原稿已保留。',
      'model-context': '草稿超出模型的上下文窗口了。',
      'model-rate-limit': '被限流了，过一会儿再试。',
      'model-auth': '模型提供方拒绝访问，检查一下模型配置。',
      'template-missing': '这个预设被删了。',
      'invalid-draft': '输入框是空的。',
      cancelled: '已停止，输入框没动。',
    },
    connectFailed: '连不上锻造台。装完插件要重启宿主。',
    draftChanged: '草稿已变更，这次建议没有写入。',
    richChanged: '输入框里有附件或引用，不能直接替换。',
    optionsFailed: '读不到预设信息，仍可改写。',
    dismiss: '知道了',
  },
  en: {
    run: 'Polish',
    structure: 'Organize',
    apply: 'Apply selected',
    discard: 'Cancel',
    before: 'Original',
    after: 'Suggestion',
    replacement: 'Replace with',
    remove: 'Remove this text',
    usedContext: 'Used recent conversation',
    stop: 'Stop',
    undo: 'Undo',
    done: (before, after, count) => `Applied ${count} · ${before} → ${after} chars`,
    busy: 'Rewriting',
    unchanged: 'The model found nothing worth changing.',
    titlePlain: 'Smooth wording and punctuation while keeping your voice and requirements',
    titleStructure: 'Group existing requirements into paragraphs or a list',
    errors: {
      disabled: 'Rewriting is disabled in Settings.',
      storage: 'The preset library cannot be read; draft unchanged.',
      'model-unavailable': 'No active model is configured for this session.',
      'model-failed': 'Model request failed; draft unchanged.',
      'model-invalid': 'The model returned no usable text; draft unchanged.',
      'model-limit': 'The model output was incomplete. Your original draft is intact.',
      'model-unsafe-edit': 'A suggestion changed protected content. Your original draft is intact.',
      'model-context': 'The draft exceeds the model context window.',
      'model-rate-limit': 'Rate limited; try again shortly.',
      'model-auth': 'Provider rejected authentication; check the session model.',
      'template-missing': 'That preset was deleted.',
      'invalid-draft': 'The draft is empty.',
      cancelled: 'Stopped; draft unchanged.',
    },
    connectFailed: 'Prompt Forge is unreachable. Restart the host after installing.',
    draftChanged: 'The draft changed. The suggestions were not applied.',
    richChanged: 'The draft has attachments or quotes; it cannot be replaced.',
    optionsFailed: 'Preset info unavailable; rewriting still works.',
    dismiss: 'Dismiss',
  },
}

const palette = {
  text: 'var(--dsw-alias-label-primary, inherit)',
  dim: 'var(--dsw-alias-label-secondary, #6b6b6b)',
  faint: 'var(--dsw-alias-label-tertiary, #8a8a8a)',
  line: 'var(--dsw-alias-border-secondary, rgba(127,127,127,.28))',
  surf2: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06))',
  surf3: 'var(--dsw-alias-bg-layer-3, rgba(127,127,127,.10))',
  accent: 'var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary))',
  ok: 'var(--dsw-alias-state-success-primary, var(--dsw-alias-brand-primary))',
  warn: 'var(--dsw-alias-state-warn-primary, var(--dsw-alias-label-primary))',
  err: 'var(--dsw-alias-state-error-primary, var(--dsw-alias-label-primary))',
}

const S = {
  run: (disabled) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    height: '26px',
    padding: '0 11px',
    borderRadius: '999px',
    border: '1px solid color-mix(in oklab, ' + palette.accent + ' 45%, transparent)',
    background: disabled ? 'transparent' : 'color-mix(in oklab, ' + palette.accent + ' 14%, transparent)',
    color: disabled ? palette.faint : palette.accent,
    font: 'inherit',
    fontSize: '12px',
    fontWeight: 500,
    lineHeight: 1,
    cursor: disabled ? 'default' : 'pointer',
    transition: 'background 120ms ease, color 120ms ease',
  }),
  stop: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    height: '26px',
    padding: '0 11px',
    borderRadius: '999px',
    border: '1px solid color-mix(in oklab, ' + palette.err + ' 45%, transparent)',
    background: 'color-mix(in oklab, ' + palette.err + ' 12%, transparent)',
    color: palette.err,
    font: 'inherit',
    fontSize: '12px',
    fontWeight: 500,
    lineHeight: 1,
    cursor: 'pointer',
    fontVariantNumeric: 'tabular-nums',
  },
  link: {
    border: 'none',
    background: 'transparent',
    color: palette.faint,
    font: 'inherit',
    fontSize: '11px',
    padding: '2px 4px',
    cursor: 'pointer',
    textDecoration: 'underline',
    textUnderlineOffset: '2px',
  },
}

const keyPrefixFor = (home) => 'dsh-prompt-forge:' + (home ?? '') + ':v2'

/** Journal entries are stored with LF, so a Windows CRLF draft still matches. */
const normalizeDraft = (text) => String(text).replace(/\r\n?/g, '\n')

function readJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    const value = JSON.parse(raw)
    return Array.isArray(fallback) ? (Array.isArray(value) ? value : fallback) : value
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // A full quota must never break a rewrite.
  }
}

function getCopy(locale) {
  return String(locale).startsWith('en') ? copyByLocale.en : copyByLocale.zh
}

/**
 * Undo journal, newest first.
 *
 * `applied` is what the composer held right after the rewrite, so a journal
 * entry can be matched against the live draft after a reload. An entry whose
 * `applied` no longer matches is stale and is skipped rather than offered.
 */
function createJournal(prefix) {
  const key = prefix + ':undo'
  return {
    /** Updated from `options.keepOriginals`; a config value must not be dead. */
    keep: 200,
    all: () => readJson(key, []).filter((item) => item && typeof item.text === 'string' && typeof item.applied === 'string'),
    push(entry) {
      const keep = this.keep
      if (keep <= 0) return
      const rest = this.all().filter((item) => item.sessionId !== entry.sessionId || item.applied !== entry.applied)
      const next = [entry, ...rest]
      const kept = []
      let chars = 0
      for (const item of next) {
        chars += item.text.length + item.applied.length
        if (chars > 400000) break
        kept.push(item)
        if (kept.length >= keep) break
      }
      writeJson(key, kept)
    },
    clear() {
      writeJson(key, [])
    },
    key,
  }
}

function createSessionStore(sessionId, prefix) {
  const journal = createJournal(prefix)
  const listeners = new Set()
  let runtime = { callDraft: null, callLibrary: null, inputActions: null, liveInput: null, locale: 'zh' }
  let pending = null
  let optionsReq = null
  let noticeTimer = null
  let state = {
    options: null,
    busy: null,
    proposal: null,
    notice: null,
    journal: journal.all(),
  }

  const emit = () => {
    for (const fn of listeners) fn()
  }
  const setState = (patch) => {
    state = typeof patch === 'function' ? patch(state) : { ...state, ...patch }
    emit()
  }
  const t = () => getCopy(runtime.locale)

  function notify(text, tone = 'info', ms = 0) {
    if (noticeTimer) clearTimeout(noticeTimer)
    noticeTimer = null
    setState({ notice: { text, tone } })
    if (ms > 0) {
      noticeTimer = setTimeout(() => {
        noticeTimer = null
        setState({ notice: null })
      }, ms)
    }
  }

  function record(events) {
    try {
      const call = runtime.callDraft?.({ op: 'record', events }, undefined)
      if (call && typeof call.catch === 'function') call.catch(() => {})
    } catch { /* counters never break the composer */ }
  }

  function loadOptions() {
    if (!runtime.callDraft) return
    optionsReq?.abort()
    const controller = new AbortController()
    optionsReq = controller
    runtime.callDraft({ op: 'options', locale: String(runtime.locale).startsWith('en') ? 'en' : 'zh' }, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      if (result.kind === 'options') {
        if (Number.isFinite(result.keepOriginals)) journal.keep = result.keepOriginals
        setState({ options: result })
      }
      else notify(t().optionsFailed, 'error')
    }, () => {
      if (!controller.signal.aborted) setState({ options: null })
    })
  }

  function writeDraft(text, snapshot) {
    const current = runtime.liveInput?.()
    if (!sameComposerDraft(snapshot, current) || current.rich || current.attachments !== '[]' || !runtime.inputActions?.setDraft) return false
    runtime.inputActions.setDraft(text)
    runtime.inputActions?.persistDraft?.()
    return true
  }

  async function run(mode) {
    if (pending || !runtime.callDraft || !runtime.liveInput) return
    const copy = t()
    const snapshot = runtime.liveInput()
    if (!snapshot || snapshot.phase !== 'plain' || !snapshot.text.trim()) return
    if (snapshot.rich || snapshot.attachments !== '[]') {
      notify(copy.richChanged, 'error')
      return
    }
    const controller = new AbortController()
    pending = controller
    setState({ busy: mode, proposal: null, notice: null })
    try {
      const result = await runtime.callDraft({ op: 'forge', text: snapshot.text, mode }, controller.signal)
      if (controller.signal.aborted) return
      if (result.kind !== 'draft') {
        notify(copy.errors[result.code] ?? copy.connectFailed, 'error')
        return
      }
      const current = runtime.liveInput?.()
      if (!sameComposerDraft(snapshot, current)) {
        notify(copy.draftChanged, 'error')
        return
      }
      if (!Array.isArray(result.edits) || result.truncated) {
        notify(copy.errors['model-invalid'], 'error')
        return
      }
      if (result.edits.length === 0) {
        notify(copy.unchanged, 'info', 4000)
        return
      }
      setState({ proposal: { snapshot, result, selected: result.edits.map(() => true) } })
    } catch {
      if (!controller.signal.aborted) notify(copy.connectFailed, 'error')
    } finally {
      if (pending === controller) {
        pending = null
        setState({ busy: null })
      }
    }
  }

  function applySelected() {
    const proposal = state.proposal
    if (!proposal) return
    const { snapshot, result, selected } = proposal
    const edits = result.edits.filter((_, index) => selected[index])
    if (edits.length === 0) return
    setState({ proposal: null })
    const text = applyDraftEdits(snapshot.text, edits)
    if (!text?.trim() || text === snapshot.text) {
      notify(t().errors['model-invalid'], 'error')
      return
    }
    if (!writeDraft(text, snapshot)) {
      notify(t().draftChanged, 'error')
      return
    }
    const again = state.journal.some((item) => item.sessionId === sessionId && item.applied === normalizeDraft(snapshot.text))
    journal.push({ sessionId, text: snapshot.text, applied: normalizeDraft(text), at: Date.now() })
    record([{ k: 'forge-accept', task: result.task, family: result.targetModel, channel: result.channel, n: edits.length }])
    if (again) record([{ k: 'forge-again', task: result.task, family: result.targetModel, channel: result.channel }])
    setState({ journal: journal.all() })
    notify(t().done(chars(snapshot.text), chars(text), edits.length), 'ok', 6000)
  }

  function stop() {
    if (!pending) return
    pending.abort()
    pending = null
    setState({ busy: null })
    notify(t().errors.cancelled, 'info', 3000)
  }

  /**
   * Put the user's own words back.
   *
   * The entry is matched on `applied`, not on "the last rewrite": if the user
   * edited the rewritten text, undo must not fire, because it would discard the
   * edit to restore something older.
   */
  function undo(observedDraft) {
    const snapshot = runtime.liveInput?.()
    if (!snapshot || snapshot.phase !== 'plain') return
    const entry = state.journal.find((item) => item.sessionId === sessionId && item.applied === normalizeDraft(observedDraft))
    if (!entry || normalizeDraft(snapshot.text) !== entry.applied) return
    if (!writeDraft(entry.text, snapshot)) {
      notify(t().richChanged, 'error')
      return
    }
    record([{ k: 'forge-undo' }])
    setState({ journal: journal.all(), notice: null, proposal: null })
  }

  return {
    getSnapshot: () => state,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    bindRuntime(next) {
      const localeChanged = runtime.locale !== next.locale
      runtime = next
      if (!state.options || localeChanged) loadOptions()
    },
    refreshOptions: loadOptions,
    dispose() {
      pending?.abort()
      pending = null
      optionsReq?.abort()
      optionsReq = null
      if (noticeTimer) clearTimeout(noticeTimer)
      noticeTimer = null
      state = { ...state, busy: null, proposal: null, notice: null }
    },
    run,
    applySelected,
    toggleEdit(index) {
      const proposal = state.proposal
      if (!proposal) return
      setState({ proposal: { ...proposal, selected: proposal.selected.map((checked, i) => i === index ? !checked : checked) } })
    },
    discard: () => setState({ proposal: null }),
    stop,
    undo,
    dismiss: () => {
      if (noticeTimer) clearTimeout(noticeTimer)
      noticeTimer = null
      setState({ notice: null })
    },
    entryFor: (draft) => state.journal.find((item) => item.sessionId === sessionId && item.applied === normalizeDraft(draft)),
  }
}

function makeForgeComposer(React) {
  const { createElement: h, useEffect, useState } = React

  function useSessionStore(store, props) {
    const [snap, setSnap] = useState(() => store.getSnapshot())
    useEffect(() => store.subscribe(() => setSnap(store.getSnapshot())), [store])
    store.bindRuntime({
      callDraft: props.callDraft,
      callLibrary: props.callLibrary,
      inputActions: props.inputActions,
      liveInput: props.liveInput,
      locale: props.locale ?? 'zh',
    })
    return snap
  }

  /** Seconds since the request started, for the stop button. */
  function useElapsed(active) {
    const [seconds, setSeconds] = useState(0)
    useEffect(() => {
      if (!active) {
        setSeconds(0)
        return undefined
      }
      const started = Date.now()
      const id = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500)
      return () => clearInterval(id)
    }, [active])
    return seconds
  }

  function Toolbar(props) {
    const observed = props.useInput((state) => state)
    const snap = useSessionStore(props.store, props)
    const copy = getCopy(props.locale)
    const elapsed = useElapsed(!!snap.busy)

    useEffect(() => () => props.store.dispose(), [props.store])

    const plain = observed.phase === 'plain'
    const empty = !observed.draft.trim()
    const busy = !!snap.busy
    const disabled = empty || !plain || (observed.attachmentIds?.length ?? 0) > 0 || snap.options?.rewriteEnabled === false
    const entry = plain && !busy ? props.store.entryFor(observed.draft) : undefined

    return h('div', { style: { display: 'inline-flex', gap: '5px', alignItems: 'center' } },
      h('button', {
        type: 'button',
        disabled: !busy && disabled,
        title: busy ? copy.busy : copy.titlePlain,
        'aria-label': busy ? copy.stop : copy.run,
        onClick: () => { if (busy) props.store.stop(); else void props.store.run('polish') },
        style: busy ? S.stop : S.run(disabled),
      },
      busy ? `${copy.stop} ${elapsed}s` : copy.run),
      !busy && h('button', {
        type: 'button',
        disabled,
        title: copy.titleStructure,
        onClick: () => void props.store.run('structure'),
        style: { ...S.link, textDecoration: 'none', cursor: disabled ? 'default' : 'pointer' },
      }, copy.structure),
      entry
        ? h('button', {
            type: 'button',
            onClick: () => props.store.undo(observed.draft),
            style: S.link,
            title: copy.undo,
          }, copy.undo)
        : null)
  }

  function DraftSuggestions({ proposal, store, copy }) {
    const body = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 }
    return h('section', {
      'aria-label': copy.after,
      style: { display: 'grid', gap: '8px', fontSize: '12px', color: palette.text, padding: '2px 16px 8px' },
    },
    h('ol', { style: { display: 'grid', gap: '4px', margin: 0, padding: 0, listStyle: 'none', maxHeight: 'min(240px, 35vh)', overflowY: 'auto' } },
      proposal.result.edits.map((edit, index) => h('li', { key: edit.start, style: { padding: '6px 8px', borderLeft: '1px solid ' + palette.line } },
        h('label', { style: { display: 'flex', alignItems: 'center', gap: '6px', color: palette.dim } },
          h('input', {
            type: 'checkbox', checked: proposal.selected[index], onChange: () => store.toggleEdit(index),
          }), copy.after + ' ' + (index + 1)),
        h('p', { style: { ...body, color: palette.dim } }, copy.before + ' · ', edit.before),
        h('p', { style: body }, copy.replacement + ' · ', edit.after || copy.remove),
      ))),
    h('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
      h('button', {
        type: 'button', disabled: !proposal.selected.some(Boolean),
        onClick: store.applySelected, style: S.run(!proposal.selected.some(Boolean)),
      }, copy.apply),
      h('button', { type: 'button', onClick: store.discard, style: S.link }, copy.discard),
      proposal.result.usedContext && h('span', { style: { color: palette.dim } }, copy.usedContext)))
  }

  function StatusLine(props) {
    const snap = useSessionStore(props.store, props)
    const copy = getCopy(props.locale)
    const elapsed = useElapsed(!!snap.busy)

    if (snap.proposal) return h(DraftSuggestions, { proposal: snap.proposal, store: props.store, copy })
    if (!snap.busy && !snap.notice) return null
    const color = snap.busy ? palette.dim
      : snap.notice?.tone === 'error' ? palette.err
        : snap.notice?.tone === 'ok' ? palette.ok : palette.dim

    return h('div', {
      role: 'status',
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '0 2px 6px',
        fontSize: '11.5px',
        lineHeight: '1.5',
        color,
        minHeight: '18px',
      },
    },
    h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
      snap.busy ? `${copy.busy}… ${elapsed}s` : snap.notice?.text),
    snap.busy
      ? h('button', {
          type: 'button',
          onClick: () => props.store.stop(),
          style: { ...S.link, marginLeft: 'auto', color: palette.faint },
        }, copy.stop)
      : h('button', {
          type: 'button',
          onClick: () => props.store.dismiss(),
          style: { ...S.link, marginLeft: 'auto', textDecoration: 'none', color: palette.faint },
          'aria-label': copy.dismiss,
        }, '×'))
  }

  return { Toolbar, StatusLine }
}

async function applyClient(ctx, { React }) {
  await ctx.remote.$mount(FORGE_REMOTE)
  const remote = ctx.get('remote.promptForge')
  if (!remote) throw new Error('Prompt Forge Remote namespace is unavailable')
  const { Toolbar, StatusLine } = makeForgeComposer(React)
  const unwrap = (result) => {
    if (!result?.ok) throw new Error(result?.error?.message ?? 'Prompt Forge unavailable')
    return result.value
  }
  const callLibrary = async (request, signal) => unwrap(await remote.library(request, signal))

  const localeService = ctx.get('locale')
  let activeLocale = localeService?.getLocale?.()?.locale ?? 'zh'
  const localeListeners = new Set()
  if (typeof localeService?.subscribe === 'function') {
    ctx.effect(() => localeService.subscribe(() => {
      activeLocale = localeService.getLocale?.()?.locale ?? 'zh'
      for (const fn of localeListeners) fn(activeLocale)
    }))
  }

  const prefix = keyPrefixFor(ctx.remote.$host?.home)
  const stores = new Map()
  const storeFor = (sessionId) => {
    let store = stores.get(sessionId)
    if (!store) {
      store = createSessionStore(sessionId, prefix)
      stores.set(sessionId, store)
    }
    return store
  }

  const notifyLibraryUpdated = () => {
    for (const store of stores.values()) store.refreshOptions()
  }

  const makeSlotProps = (sessionId) => ({
    sessionId,
    store: storeFor(sessionId),
    callLibrary,
    callDraft: async (request, signal) => unwrap(await remote.draft(sessionId, request, signal)),
    liveInput: () => {
      const binding = ctx.sessions.binding(sessionId)
      if (!binding) return null
      const shell = ctx.conversation.input.for(binding.ctx)
      return compilerSnapshot(shell.state.getSnapshot(), shell.draftSnapshot)
    },
  })

  function withLocale(Component) {
    return function ForgeSession(props) {
      const [locale, setLocale] = React.useState(activeLocale)
      React.useEffect(() => {
        localeListeners.add(setLocale)
        return () => localeListeners.delete(setLocale)
      }, [])
      return React.createElement(Component, { ...props, locale, key: props.sessionId })
    }
  }

  const uiWorkspace = ctx.get('uiWorkspace')
  const pickDirectory = typeof uiWorkspace?.pickDirectory === 'function'
    ? () => uiWorkspace.pickDirectory()
    : null

  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'dsh-prompt-forge',
    order: 70,
    label: () => String(activeLocale).startsWith('en') ? 'Prompt Forge' : '提示词锻造台',
  }, makeForgeSettings(React, callLibrary, { onLibraryUpdated: notifyLibraryUpdated, pickDirectory })))

  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'dsh-prompt-forge',
    order: 20,
    inject: makeSlotProps,
  }, withLocale(Toolbar)))

  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'dsh-prompt-forge',
    order: 30,
    inject: makeSlotProps,
  }, withLocale(StatusLine)))
}

    return {
      inject: ['slots', 'remote', 'sessions', 'conversation'],
      apply(ctx) {
        return applyClient(ctx, { React })
      },
    }
  },
})
