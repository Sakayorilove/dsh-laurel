/** Laurel presentation settings and live DSH shell hooks. */
export const LAUREL_SETTINGS_REVISION = '0.6'

export function createLaurelExperience({ ctx, workbench, controllerFactory }) {
  const pc = workbench.pc
  const frames = new Set(), listeners = new Set(), tagged = new Map()
  let chromeObserver, moduleController, offModules, stopModules, chromeFrame = 0
  const tag = (el, name) => { if (!el) return; const cls = 'lx-' + name; if (!el.classList.contains(cls)) { el.classList.add(cls); if (!tagged.has(el)) tagged.set(el, new Set()); tagged.get(el).add(cls) } }
  const chromeNodes = 'nav, [data-slot="sidebar"], [data-conversation-content], [data-chat-flow-kind="user"], [data-chat-flow-kind="steering"], header, pre, [class*="_bubble"]'
  const containsChrome = node => node.nodeType === 1 && (node.matches(chromeNodes) || node.querySelector(chromeNodes))
  let stencilColumn, stencilLayer, stencilImage, appearancePreview
  function projectChrome() {
    chromeFrame = 0
    if (dead) return
    const nav = document.querySelector('[data-slot="sidebar"] nav') || document.querySelector('nav[aria-label="Global panels"],nav[aria-label="全局面板"],nav[class*="_panelList"]')
    const sidebar = nav?.closest('[data-slot="sidebar"]') || nav?.parentElement
    stencilColumn = sidebar?.closest('[class*="_sidebarCol"]')
    tag(sidebar, 'sidebar')
    tag(stencilColumn, 'sidebar-column')
    for (const el of document.querySelectorAll('[data-conversation-content]')) {
      tag(el.parentElement, 'conversation')
      tag(el.parentElement?.querySelector('header'), 'conversation-header')
    }
    for (const el of document.querySelectorAll('[data-chat-flow-kind="user"] [class*="_bubble"], [data-chat-flow-kind="steering"] [class*="_bubble"]')) tag(el, 'user-bubble')
    for (const el of document.querySelectorAll('[data-conversation-content] pre')) tag(el, 'code')
    for (const [el] of tagged) if (!el.isConnected) tagged.delete(el)
    wallpaper.refresh()
    if (stencilLayer?.parentElement !== stencilColumn) paintStencil()
  }
  function scheduleChrome() { if (!chromeFrame && !dead) chromeFrame = requestAnimationFrame(projectChrome) }
  let prefs = pc.getSnapshot(), modules = [], sheet, opener, section = 'appearance', pendingModule, dead = false, migrating = false, off, observer
  let editingMode, saving = false, importing = false
  let settingsWindow; const settingsWindowState = { floating: false, rect: null }
  const pages = { appearance: '主题与侧栏', composer: '输入框', wallpaper: '壁纸与阴影', share: '样式分享', diagnostics: '关于' }
  let materialState = 'checking'
  const displayPreferences = () => appearancePreview ? { ...prefs, ...appearancePreview } : prefs
  const hostMode = () => document.body.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light'
  const wallpaper = createLaurelWallpaper({ getPreferences: displayPreferences })
  function paintAppearance() {
    if (dead) return
    const value = displayPreferences()
    paintCenterV06Palette(value.themeColors, value.sidebarRadius, value.composerAppearance)
    wallpaper.apply(value)
    paintStencil()
  }
  function paintStencil() {
    if (dead || !stencilColumn?.isConnected) {
      stencilLayer?.remove()
      return
    }
    if (!stencilLayer) {
      stencilLayer = document.createElement('div')
      stencilLayer.className = 'lx-sidebar-stencil'
      stencilLayer.setAttribute('aria-hidden', 'true')
      stencilLayer.inert = true
      stencilImage = document.createElement('img')
      stencilImage.alt = ''
      stencilImage.draggable = false
      stencilLayer.append(stencilImage)
    }
    if (stencilLayer.parentElement !== stencilColumn) stencilColumn.prepend(stencilLayer)
    const value = displayPreferences()
    const { style, opacity, blur, size } = value.sidebarStencil
    const depth = value.depth / 100
    const radius = blur + depth * 8
    const color = document.body.hasAttribute('data-ds-dark-theme') ? 'dark' : 'light'
    const isOrbit = style === 'orbit'
    const src = `/laurel-center/art/center-v06/sidebar-stencil-${isOrbit ? 'orbit-' : ''}${color}.webp`
    if (stencilImage.getAttribute('src') !== src) stencilImage.src = src
    stencilLayer.style.setProperty('--stencil-scale', size / 100)
    stencilLayer.style.setProperty('--stencil-ratio', isOrbit ? '274 / 336' : '444 / 858')
    stencilLayer.style.setProperty('--stencil-inset', isOrbit ? `${Math.min(44, 44 * (100 - size) / 60)}px` : '0px')
    stencilImage.style.opacity = opacity / 100 * (1 - depth * 0.5)
    stencilImage.style.filter = radius ? `blur(${radius}px)` : 'none'
  }
  const state = () => ({ revision: LAUREL_SETTINGS_REVISION, preferences: displayPreferences(), colorMode: hostMode(), materialState })
  function apply() {
    if (dead) return
    const s = state()
    for (const frame of frames) { try { frame(s) } catch { /* A frame may have just unmounted. */ } }
    for (const fn of listeners) fn(s)
    paintAppearance()
    render()
  }
  function feedback(message, error = true) { const el = sheet?.querySelector('#lx-feedback'); if (el) { el.textContent = message; el.dataset.error = String(error) } }
  async function update(patch) {
    const result = await pc.update(patch)
    const current = pc.getSnapshot()
    if (result?.saved === false || current.error) throw Error(result?.error || current.error)
    feedback('已保存，立即生效', false)
  }
  /** 0.6 is the only design: a theme write either restates it or is refused, never repainted. */
  async function change(patch) {
    if (patch.theme && patch.theme !== 'center-v06') throw Error('主题已固定为 0.6 基石')
    const next = { ...patch }
    delete next.theme
    if (!Object.keys(next).length) return
    await update(next)
  }
  function activate(tab) {
    section = Object.hasOwn(pages, tab) ? tab : 'appearance'
    render()
    sheet.querySelector('.lx-body').scrollTop = 0
    sheet.querySelector('[data-lx-page]:not([hidden]) h3')?.focus({ preventScroll: true })
  }
  function stage(patch, message = '未保存的预览') {
    if (saving || prefs.loading) return
    appearancePreview = { ...appearancePreview, ...patch }
    apply()
    feedback(message, false)
  }
  function setModeValue(group, value) {
    const mode = editingMode || hostMode()
    stage({ [group]: { ...displayPreferences()[group], [mode]: value } })
  }
  function editControl(el) {
    const { appearanceGroup: group, appearanceKey: key } = el.dataset
    if (!group) return
    const value = el.type === 'range' ? el.valueAsNumber : el.type === 'checkbox' ? el.checked : el.value
    const current = displayPreferences()[group]
    if (appearanceModeScoped(group)) {
      setModeValue(group, { ...current[editingMode || hostMode()], [key]: value })
    } else {
      stage({ [group]: key ? { ...current, [key]: value } : value })
    }
  }
  async function save(current) {
    if (!appearancePreview || saving || importing) return
    saving = true
    render()
    feedback('正在保存…', false)
    try {
      const result = await pc.update(appearancePreview, { optimistic: false })
      if (!current.isConnected) return
      if (result.saved) current.close()
      else feedback('未能保存，请重试')
    } catch {
      if (current.isConnected) feedback('未能保存，请重试')
    } finally {
      saving = false
      if (current === sheet) render()
    }
  }
  function showConversation() {
    try {
      const layout = ctx.get?.('layout')
      if (layout?.panelInfo?.getSnapshot?.().activePanelId === 'laurel-center') layout.selectPanel(null)
    } catch { /* An unavailable layout service leaves the host view in place. */ }
  }
  function attachStyleSharing(current) {
    const page = current.querySelector('[data-lx-page="share"]')
    const input = page.querySelector('#lx-share-input')
    const file = page.querySelector('#lx-share-file')
    const fallback = page.querySelector('#lx-share-copy')
    const active = () => current === sheet && current.open && !saving && !prefs.loading
    function preview(text) {
      if (!active()) return
      try {
        stage(importLaurelStyle(text, displayPreferences().wallpaper), '已预览导入样式，点「保存」应用')
      } catch (error) { feedback(error.message) }
    }
    file.addEventListener('change', async () => {
      const selected = file.files[0]
      file.value = ''
      if (!active() || !selected || importing) return
      if (selected.size > LAUREL_STYLE_MAX_LENGTH) { feedback('样式配置太大'); return }
      importing = true
      render()
      try { preview(await selected.text()) }
      catch { if (active()) feedback('无法读取配置文件') }
      finally {
        if (current === sheet) { importing = false; render() }
      }
    })
    page.addEventListener('click', async event => {
      const action = event.target.closest('button')?.dataset.lxShare
      if (!action || !active() || importing) return
      if (action === 'preview') { preview(input.value); return }
      if (action === 'download') {
        const blob = new Blob([exportLaurelStyle(displayPreferences())], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = 'laurel-style.json'
        page.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        return
      }
      const code = exportLaurelStyle(displayPreferences(), true)
      try {
        await navigator.clipboard.writeText(code)
        if (active()) { fallback.hidden = true; feedback('分享码已复制', false) }
      } catch {
        if (!active()) return
        fallback.hidden = false
        fallback.value = code
        fallback.focus()
        fallback.select()
        feedback('分享码已选中，按 Ctrl+C 复制', false)
      }
    })
  }
  function open(tab = 'appearance', field) {
    if (dead) return
    if (sheet && !sheet.open) closeSheet(sheet)
    if (!sheet) {
      opener = document.activeElement
      sheet = document.createElement('dialog')
      sheet.className = 'lx-settings'
      sheet.id = 'laurel-ui-settings'
      sheet.dataset.laurelUiSettings = ''
      sheet.setAttribute('aria-labelledby', 'lx-title')
      sheet.innerHTML = `<header class="lx-header"><h2 id="lx-title">UI 设置</h2><div class="lx-window-actions"><button type="button" data-lx-window-toggle>悬浮调整</button><button type="button" data-lx-window-reset hidden>复位位置</button></div></header>
        <nav class="lx-nav" aria-label="设置分类">${Object.entries(pages).map(([key, title]) => `<button type="button" data-lx-tab="${key}">${title}</button>`).join('')}</nav>
        <div class="lx-body">
          <div class="lx-mode">
            <label for="palette-mode">配色模式<select id="palette-mode" aria-describedby="palette-hint"><option value="light">日间</option><option value="dark">夜间</option></select></label>
            <p id="palette-hint"></p>
          </div>
          ${appearanceSections()}${wallpaper.html()}
          <section data-lx-page="share" hidden>
            <h3 tabindex="-1">样式分享</h3>
            <fieldset><legend>导出当前样式</legend>
              <p>分享日夜配色、印纹、输入框、阴影和壁纸效果。壁纸图片留在本机。</p>
              <div class="lx-actions"><button type="button" data-lx-share="copy">复制分享码</button><button type="button" data-lx-share="download">下载配置文件</button></div>
              <textarea id="lx-share-copy" class="lx-share-text" aria-label="分享码" rows="3" readonly hidden></textarea>
            </fieldset>
            <fieldset><legend>导入样式</legend>
              <label for="lx-share-input">粘贴分享码或配置 JSON</label>
              <textarea id="lx-share-input" class="lx-share-text" rows="4" maxlength="${LAUREL_STYLE_MAX_LENGTH}" spellcheck="false"></textarea>
              <div class="lx-actions"><button type="button" data-lx-share="preview">预览粘贴的样式</button>
                <label class="lx-file-button">选择配置文件<input id="lx-share-file" type="file" accept=".json,application/json"></label></div>
            </fieldset>
          </section>
          <section data-lx-page="diagnostics" hidden><h3 tabindex="-1">诊断与关于</h3><dl id="lx-diagnostics"></dl></section>
        </div>
        <footer class="lx-foot"><span id="lx-feedback" role="status" aria-live="polite"></span><div class="lx-actions">
          <button type="button" data-lx-close>关闭</button><button type="button" data-lx-save>保存</button></div></footer>`
      const current = sheet
      document.body.append(current)
      wallpaper.attach(current, { stage, feedback, setImporting(value) { importing = value; render() } })
      attachStyleSharing(current)
      current.addEventListener('input', e => editControl(e.target))
      current.addEventListener('change', e => {
        if (e.target.id === 'palette-mode') { editingMode = e.target.value; render() }
      })
      current.addEventListener('cancel', e => { if (saving) e.preventDefault() })
      current.addEventListener('click', e => {
        const b = e.target.closest('button')
        if (b?.hasAttribute('data-lx-close')) current.close()
        if (b?.hasAttribute('data-lx-save')) void save(current)
        if (b?.dataset.lxTab) activate(b.dataset.lxTab)
        const group = b?.dataset.lxResetMode
        if (group) setModeValue(group, group === 'themeColors' ? {} : normalizeComposerAppearance()[editingMode || hostMode()])
      })
      settingsWindow = createSettingsWindow(current, settingsWindowState, () => closeSheet(current), showConversation)
      settingsWindow.show()
    }
    activate(tab)
    if (field) document.getElementById('lx-' + field)?.focus()
  }
  function closeSheet(current) {
    if (sheet !== current) return
    settingsWindow?.dispose()
    sheet = settingsWindow = null
    current.remove()
    appearancePreview = editingMode = undefined
    importing = false
    apply()
    if (opener?.getClientRects().length) opener.focus({ preventScroll: true })
  }
  function render() {
    if (!sheet) return
    wallpaper.render(sheet)
    renderAppearanceControls(sheet, displayPreferences(), editingMode || hostMode(), hostMode())
    for (const b of sheet.querySelectorAll('[data-lx-tab]')) b.setAttribute('aria-current', b.dataset.lxTab === section ? 'page' : 'false')
    for (const page of sheet.querySelectorAll('[data-lx-page]')) page.hidden = page.dataset.lxPage !== section
    sheet.querySelector('.lx-mode').hidden = !['appearance', 'composer'].includes(section)
    sheet.querySelector('[data-lx-save]').disabled = saving || importing || !appearancePreview
    sheet.querySelector('[data-lx-close]').disabled = saving
    for (const fields of sheet.querySelectorAll('fieldset')) fields.disabled = saving || prefs.loading
    if (section !== 'diagnostics') return
    const dl = sheet.querySelector('#lx-diagnostics'); dl.replaceChildren()
    for (const [k, v] of [['界面修订','0.6'],['插件包',BUNDLE_VERSION],['保存状态',prefs.error ? '保存失败：' + prefs.error : prefs.saving ? '保存中' : prefs.saved ? '已保存' : '未确认'],['素材状态',materialState]]) {
      const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; dl.append(dt, dd)
    }
  }
  function openModule(id) {
    pendingModule = id; sheet?.close(); try { ctx.get?.('layout')?.selectPanel?.('laurel-center') } catch {}
    window.dispatchEvent(new CustomEvent('laurel:v05-module', { detail: { id } }))
  }
  const onOpen = e => open(e.detail?.section || 'appearance', e.detail?.field)
  return {
    start() {
      dead = false; const style = document.createElement('style'); style.dataset.laurelSettingsStyle = LAUREL_SETTINGS_REVISION; style.textContent = LAUREL_SETTINGS_CSS; document.head.append(style)
      mountCenterV06Shell(document.documentElement, true)
      off = pc.subscribe(value => {
        prefs = value; apply()
        // Old theme ids from 0.1–0.5 collapse onto the only remaining design.
        if (!value.loading && !value.error && value.theme !== 'center-v06' && !migrating) {
          migrating = true; void update({ theme: 'center-v06' }).catch(() => {}).finally(() => { migrating = false })
        }
      })
      observer = new MutationObserver(apply); observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
      window.addEventListener('laurel:open-settings', onOpen)
      if (controllerFactory) { moduleController = controllerFactory(); offModules = moduleController.subscribe(value => { modules = value.rows; render() }); stopModules = moduleController.start() }
      chromeObserver = new MutationObserver(records => {
        const structuralChange = records.some(record => {
          if (record.type === 'childList') {
            return [...record.addedNodes, ...record.removedNodes].some(containsChrome)
          }
          if (record.attributeName === 'aria-label') return record.target.matches('nav')
          const classes = tagged.get(record.target)
          return classes && [...classes].some(cls => !record.target.classList.contains(cls))
        })
        if (structuralChange) scheduleChrome()
      })
      chromeObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-label'] })
      projectChrome()
      apply()
      void fetch('/laurel-center/materials/status.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => { materialState = v?.available ? '完整' : Object.values(v?.features || {}).some(Boolean) ? '外观可用，部分装饰缺失' : '未安装'; render() }).catch(() => { materialState = 'unavailable'; render() })
      return () => {
        dead = true; paintStencil(); mountCenterV06Shell(document.documentElement, false); wallpaper.dispose()
        off?.(); chromeObserver?.disconnect()
        offModules?.(); stopModules?.(); moduleController?.stop(); cancelAnimationFrame(chromeFrame)
        for (const [el, classes] of tagged) for (const cls of classes) el.classList.remove(cls); tagged.clear()
        observer.disconnect()
        window.removeEventListener('laurel:open-settings', onOpen)
        settingsWindow?.dispose(); settingsWindow = null; sheet?.remove(); sheet = null
        frames.clear(); listeners.clear()
        style.remove(); document.documentElement.removeAttribute('data-laurel-revision')
      }
    },
    open, change, update, snapshot: state, apply,
    subscribeFrame(fn) { frames.add(fn); fn(state()); return () => frames.delete(fn) },
    setModules(rows) { modules = rows; render() },
    takePendingModule() { const id = pendingModule; pendingModule = null; return id },
  }
}
