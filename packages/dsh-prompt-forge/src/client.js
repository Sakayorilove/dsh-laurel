import { FORGE_REMOTE } from './protocol.js'
import { makeForgeSettings } from './settings.js'
import { chars, compilerSnapshot, sameComposerDraft } from './client-logic.js'
import { applyDraftEdits } from './edits.js'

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

export function makeForgeComposer(React) {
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

export async function applyClient(ctx, { React }) {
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
