import { MAX_IMPORT_CHARS } from './protocol.js'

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

export function makeForgeSettings(React, callLibrary, hooks = {}) {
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
