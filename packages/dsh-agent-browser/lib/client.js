/**
 * dsh-agent-browser — client half (P1 skeleton).
 *
 * Registers the `agent-browser` sidebar tab type and runs the command loop that
 * the host tools drive. All page access goes through the renderer-owned
 * <webview>: the desktop shell approves one guest per lease, and everything the
 * host needs is a script the renderer runs inside that guest.
 */
window.__ModuleLoader__.load({
  id: 'dsh-agent-browser',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const TAB_ID = 'dsh-agent-browser'
    const KIND = 'agent-browser'
    const BUILD = 'p1-' + Date.now()
    const API = '/agent-browser/api'

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

    function normalizeUrl(value) {
      const text = String(value ?? '').trim()
      if (text === '') return undefined
      // Local files: DSH's document preview cannot host the annotation layer, so
      // the agent browser accepts file:// (and bare Windows paths) directly.
      if (/^file:\/\//i.test(text)) {
        try { return new URL(text).href } catch { return undefined }
      }
      if (/^[a-zA-Z]:[\\/]/.test(text)) return 'file:///' + text.replace(/\\/g, '/')
      // "localhost:3000" parses as a URL with protocol "localhost:", so treat host:port first.
      const hostPort = /^[\w.-]+:\d+([/?#]|$)/.test(text)
      if (!hostPort) {
        try {
          const url = new URL(text)
          if (url.protocol === 'http:' || url.protocol === 'https:') return url.href
          return undefined
        } catch { /* not a URL; try a bare host below */ }
      }
      if (/^[\w.-]+(:\d+)?([/?#]|$)/.test(text)) {
        try { return new URL('https://' + text).href } catch { return undefined }
      }
      return undefined
    }

    // ---- page scripts (stringified into the guest; keep them self-contained) ----

    function collectSnapshot(options) {
      const interactiveSelector = 'button,a[href],input,textarea,select,summary,[role="button"],[role="link"],[role="checkbox"],[role="radio"],[role="switch"],[role="tab"],[role="menuitem"],[role="option"],[contenteditable="true"],[contenteditable=""],[tabindex]'
      const visible = (el) => {
        const style = getComputedStyle(el)
        if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false
        if (Number(style.opacity) === 0) return false
        const rect = el.getBoundingClientRect()
        if (rect.width < 2 || rect.height < 2) return false
        if (el.closest('[aria-hidden="true"]') !== null) return false
        return true
      }
      for (const old of document.querySelectorAll('[data-dsh-ref]')) old.removeAttribute('data-dsh-ref')
      const selector = options.interactiveOnly === false ? 'body *' : interactiveSelector
      const candidates = Array.from(document.querySelectorAll(selector))
      const lines = []
      const budget = Math.max(500, Math.min(20000, Number(options.maxChars) || 8000))
      let used = 0
      let count = 0
      let truncated = false
      for (const el of candidates) {
        if (count >= 300) { truncated = true; break }
        if (!visible(el)) continue
        const tag = el.tagName.toLowerCase()
        const role = el.getAttribute('role') || ''
        const type = el.getAttribute('type') || ''
        let label = String(el.getAttribute('aria-label') || el.getAttribute('placeholder') || (type === 'password' ? '' : el.value) || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim()
        if (label.length > 80) label = label.slice(0, 80) + '…'
        const href = tag === 'a' && el.href ? ' → ' + el.href : ''
        const checked = (tag === 'input' && (type === 'checkbox' || type === 'radio')) ? (el.checked ? ' [checked]' : ' [unchecked]') : ''
        const ref = 'e' + count
        el.setAttribute('data-dsh-ref', ref)
        count += 1
        const line = '- ' + (role || tag) + (label === '' ? '' : ' "' + label + '"') + checked + ' [ref=' + ref + ']' + href
        used += line.length + 1
        if (used > budget) { truncated = true; break }
        lines.push(line)
      }
      return {
        text: lines.join('\n'),
        count,
        candidates: candidates.length,
        truncated,
        title: document.title,
        url: location.href,
        readyState: document.readyState,
      }
    }

    function clickRef(ref) {
      const el = document.querySelector('[data-dsh-ref="' + String(ref).replace(/"/g, '') + '"]')
      if (el === null) return { ok: false, error: 'ref not found: ' + String(ref) }
      el.scrollIntoView({ block: 'center', inline: 'center' })
      try { el.focus() } catch (error) { /* not focusable */ }
      try { el.click() } catch (error) {
        el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }))
      }
      return {
        ok: true,
        tag: el.tagName.toLowerCase(),
        text: String(el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        href: el.href || null,
      }
    }

    function typeInto(ref, text, submit) {
      const el = document.querySelector('[data-dsh-ref="' + String(ref).replace(/"/g, '') + '"]')
      if (el === null) return { ok: false, error: 'ref not found: ' + String(ref) }
      el.focus()
      const value = String(text)
      const editable = el.matches('input, textarea')
      if (editable) {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
        setter.call(el, value)
      } else if (el.isContentEditable) {
        el.textContent = value
      } else {
        return { ok: false, error: 'element is not an input, textarea, or contenteditable: ' + el.tagName.toLowerCase() }
      }
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      if (submit === true) {
        const form = el.form || el.closest('form')
        if (form !== null && typeof form.requestSubmit === 'function') form.requestSubmit()
        else el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))
      }
      return { ok: true, value: editable ? el.value : el.textContent, tag: el.tagName.toLowerCase() }
    }

    function pressKey(key) {
      const allowed = ['Enter', 'Escape', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']
      if (!allowed.includes(key)) return { ok: false, error: 'key not allowed: ' + String(key) }
      const el = document.activeElement || document.body
      const init = { key: key === ' ' ? 'Space' : key, code: key === ' ' ? 'Space' : key, bubbles: true, cancelable: true }
      el.dispatchEvent(new KeyboardEvent('keydown', init))
      el.dispatchEvent(new KeyboardEvent('keyup', init))
      return { ok: true, target: el.tagName.toLowerCase() }
    }

    function scrollPage(dy, ref) {
      const before = Math.round(window.scrollY)
      if (ref) {
        const el = document.querySelector('[data-dsh-ref="' + String(ref).replace(/"/g, '') + '"]')
        if (el === null) return { ok: false, error: 'ref not found: ' + String(ref) }
        el.scrollIntoView({ block: 'center', inline: 'center' })
      } else {
        window.scrollBy(0, Number(dy) || 0)
      }
      // Chromium commits the scroll offset on later tasks; smooth scrolling settles
      // after an animation, so wait until the offset stops changing.
      return new Promise((resolve) => {
        const started = Date.now()
        let last = before
        let stable = 0
        const done = () => resolve({ ok: true, scrollY: Math.round(window.scrollY), scrollHeight: document.documentElement.scrollHeight })
        const tick = () => {
          const now = Math.round(window.scrollY)
          if (now === last) stable += 1
          else { stable = 0; last = now }
          if (stable >= 2 || Date.now() - started > 450) { done(); return }
          setTimeout(tick, 40)
        }
        setTimeout(tick, 0)
      })
    }

    function waitForCondition(text, selector, budgetMs) {
      return new Promise((resolve) => {
        const started = Date.now()
        const matches = () => {
          if (selector !== undefined && selector !== null && selector !== '') {
            try { if (document.querySelector(selector) === null) return false } catch (error) { return false }
          }
          if (typeof text === 'string' && text !== '') {
            if (!document.body.innerText.includes(text)) return false
          }
          return true
        }
        if ((text === undefined || text === '') && (selector === undefined || selector === '')) {
          setTimeout(() => resolve({ ok: true, waitedMs: Date.now() - started, matched: true }), budgetMs)
          return
        }
        const tick = () => {
          if (matches()) { resolve({ ok: true, waitedMs: Date.now() - started, matched: true }); return }
          if (Date.now() - started > budgetMs) { resolve({ ok: false, waitedMs: Date.now() - started, matched: false }); return }
          setTimeout(tick, 120)
        }
        tick()
      })
    }

    /** Compose an IIFE call for a stringified page script with real positional arguments. */
    function invokeScript(fn, args) {
      return '(' + fn.toString() + ')(' + JSON.stringify(args).slice(1, -1) + ')'
    }

    // ---- annotation overlay (injected into the guest page) ----

    /**
     * Install the in-page annotation layer: a fixed canvas with rectangle/pen
     * modes, an element picker, a color palette, and a floating note box. It is
     * self-contained because it is stringified and run inside the guest page; it
     * talks back only through `window.__dshAnnot.drain()` polled by the panel.
     */
    function installAnnotationOverlay() {
      const KEY = '__dshAnnot'
      const COLORS = ['#ff3b30', '#ffcc00', '#34c759', '#0a84ff']
      if (window[KEY]) return window[KEY].activate({})
      let mode = 'rect'
      let color = COLORS[0]
      let active = false
      let passthrough = false
      let note = null
      let hovered = null
      let elementDown = null
      const shapes = []
      const events = []
      const outlines = []
      let current = null

      const root = document.createElement('div')
      root.setAttribute('data-dsh-annotation', '1')
      root.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:12px/1.5 system-ui,"Segoe UI","Microsoft YaHei",sans-serif;'

      const canvas = document.createElement('canvas')
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;cursor:crosshair;'
      root.appendChild(canvas)
      const context = canvas.getContext('2d')

      const toolbar = document.createElement('div')
      toolbar.style.cssText = 'position:absolute;top:10px;right:10px;display:flex;align-items:center;gap:3px;padding:4px;border-radius:9px;background:rgba(30,30,32,.95);color:#fff;box-shadow:0 6px 20px rgba(0,0,0,.4);pointer-events:auto;'
      root.appendChild(toolbar)

      const modeButtons = {}
      const colorButtons = []
      const makeButton = (label, title, onClick) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = label
        button.title = title
        button.style.cssText = 'border:0;background:transparent;color:#e9e9e9;font:12px/1 system-ui,sans-serif;padding:5px 7px;border-radius:6px;cursor:pointer;'
        button.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); onClick() })
        toolbar.appendChild(button)
        return button
      }
      const divider = () => {
        const line = document.createElement('span')
        line.style.cssText = 'width:1px;height:16px;background:#4a4a4a;margin:0 2px;'
        toolbar.appendChild(line)
      }
      const refreshToolbar = () => {
        for (const [key, button] of Object.entries(modeButtons)) {
          button.style.background = key === mode ? 'rgba(255,255,255,.18)' : 'transparent'
        }
        for (const { button, value } of colorButtons) {
          button.style.boxShadow = value === color ? '0 0 0 2px #fff' : 'none'
        }
      }
      for (const [key, label, title] of [['rect', '矩形', '拖动框选批注区域'], ['pen', '画笔', '自由涂画后批注'], ['element', '选元素', '点选网页元素进行提问']]) {
        modeButtons[key] = makeButton(label, title, () => setMode(key))
      }
      divider()
      for (const value of COLORS) {
        const dot = document.createElement('button')
        dot.type = 'button'
        dot.title = '标记颜色 ' + value
        dot.style.cssText = 'width:16px;height:16px;border:0;border-radius:50%;cursor:pointer;padding:0;background:' + value
        dot.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); color = value; refreshToolbar() })
        toolbar.appendChild(dot)
        colorButtons.push({ button: dot, value })
      }
      divider()
      makeButton('撤销', '撤销上一笔画', () => { shapes.pop(); redraw() })
      makeButton('退出', '退出批注模式（Esc）', () => deactivate())

      const size = () => ({ w: window.innerWidth, h: window.innerHeight })
      const resize = () => {
        const { w, h } = size()
        const ratio = window.devicePixelRatio || 1
        canvas.width = Math.max(1, Math.round(w * ratio))
        canvas.height = Math.max(1, Math.round(h * ratio))
        redraw()
      }
      const drawShape = (shape) => {
        context.strokeStyle = shape.color
        context.lineWidth = 3
        context.lineCap = 'round'
        context.lineJoin = 'round'
        if (shape.kind === 'rect') {
          context.strokeRect(shape.x + 0.5, shape.y + 0.5, shape.w, shape.h)
          return
        }
        context.beginPath()
        shape.points.forEach((point, index) => {
          if (index === 0) context.moveTo(point.x, point.y)
          else context.lineTo(point.x, point.y)
        })
        context.stroke()
      }
      const redraw = () => {
        context.setTransform(1, 0, 0, 1, 0, 0)
        context.clearRect(0, 0, canvas.width, canvas.height)
        const ratio = window.devicePixelRatio || 1
        context.setTransform(ratio, 0, 0, ratio, 0, 0)
        for (const shape of shapes) drawShape(shape)
        if (current !== null) drawShape(current)
      }
      const bboxOf = (shape) => {
        if (shape.kind === 'rect') {
          const x = Math.min(shape.x, shape.x + shape.w)
          const y = Math.min(shape.y, shape.y + shape.h)
          return { x, y, w: Math.abs(shape.w), h: Math.abs(shape.h) }
        }
        let x0 = Infinity
        let y0 = Infinity
        let x1 = -Infinity
        let y1 = -Infinity
        for (const point of shape.points) {
          x0 = Math.min(x0, point.x); y0 = Math.min(y0, point.y)
          x1 = Math.max(x1, point.x); y1 = Math.max(y1, point.y)
        }
        return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
      }
      const describeElement = (element) => {
        const rect = element.getBoundingClientRect()
        const text = String(element.innerText || element.value || element.getAttribute('aria-label') || element.getAttribute('alt') || element.getAttribute('placeholder') || '')
          .replace(/\s+/g, ' ').trim().slice(0, 160)
        return {
          tag: element.tagName.toLowerCase(),
          text,
          selector: element.tagName.toLowerCase() + (element.id ? '#' + element.id : ''),
          rect: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
        }
      }

      const closeNote = () => {
        if (note !== null) { note.box.remove(); note = null }
      }
      const openNote = (rect, at, elementInfo) => {
        closeNote()
        const box = document.createElement('div')
        box.setAttribute('data-dsh-annotation-note', '1')
        box.style.cssText = 'position:fixed;z-index:2147483647;width:252px;padding:9px;border-radius:10px;background:#1f1f22;color:#eee;box-shadow:0 10px 30px rgba(0,0,0,.5);pointer-events:auto;'
        const left = Math.min(Math.max(8, at.x - 24), size().w - 270)
        const top = Math.min(Math.max(56, at.y - 12), size().h - 170)
        box.style.left = left + 'px'
        box.style.top = top + 'px'
        const title = document.createElement('div')
        title.style.cssText = 'font-size:11px;color:#bdbdbd;margin-bottom:6px;'
        title.textContent = elementInfo === null ? '对这块区域提问' : '对 ' + elementInfo.tag + ' 元素提问'
        const textarea = document.createElement('textarea')
        textarea.placeholder = '写下问题或批注，Ctrl+Enter 确定'
        textarea.style.cssText = 'width:100%;height:58px;box-sizing:border-box;resize:none;border:1px solid #3c3c40;border-radius:6px;background:#26262a;color:#f0f0f0;font:12px/1.5 system-ui,sans-serif;padding:6px;outline:none;'
        const actions = document.createElement('div')
        actions.style.cssText = 'display:flex;gap:6px;justify-content:flex-end;margin-top:7px;'
        const cancel = document.createElement('button')
        cancel.type = 'button'
        cancel.textContent = '取消'
        cancel.style.cssText = 'border:1px solid #3c3c40;background:transparent;color:#cfcfcf;font-size:11px;padding:3px 9px;border-radius:5px;cursor:pointer;'
        const confirmEvent = () => {
          const text = textarea.value.trim()
          events.push({
            kind: 'annotation',
            mode: elementInfo === null ? 'region' : 'element',
            note: text,
            rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
            pageTitle: document.title,
            url: location.href,
            element: elementInfo,
          })
          closeNote()
          deactivate()
        }
        const confirm = document.createElement('button')
        confirm.type = 'button'
        confirm.textContent = '确定'
        confirm.style.cssText = 'border:0;background:#2f6fed;color:#fff;font-size:11px;padding:3px 10px;border-radius:5px;cursor:pointer;'
        cancel.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); closeNote() })
        confirm.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); confirmEvent() })
        textarea.addEventListener('keydown', (event) => {
          event.stopPropagation()
          if (event.key === 'Escape') { event.preventDefault(); closeNote() }
          if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); confirmEvent() }
        })
        actions.appendChild(cancel)
        actions.appendChild(confirm)
        box.appendChild(title)
        box.appendChild(textarea)
        box.appendChild(actions)
        root.appendChild(box)
        note = { box }
        setTimeout(() => textarea.focus(), 0)
      }

      const clearHover = () => {
        for (const entry of outlines.splice(0)) {
          entry.element.style.outline = entry.outline
          entry.element.style.outlineOffset = entry.offset
        }
        hovered = null
      }
      const highlight = (element) => {
        if (hovered === element) return
        clearHover()
        if (element === null || root.contains(element)) return
        hovered = element
        outlines.push({ element, outline: element.style.outline, offset: element.style.outlineOffset })
        element.style.outline = '2px solid ' + color
        element.style.outlineOffset = '-2px'
      }

      const pointOf = (event) => ({ x: event.clientX, y: event.clientY })
      canvas.addEventListener('pointerdown', (event) => {
        if (!active || passthrough || mode === 'element') return
        event.preventDefault(); event.stopPropagation()
        try { canvas.setPointerCapture(event.pointerId) } catch (error) { /* synthetic pointers */ }
        const point = pointOf(event)
        current = mode === 'rect'
          ? { kind: 'rect', x: point.x, y: point.y, w: 0, h: 0, color }
          : { kind: 'pen', points: [point], color }
        redraw()
      })
      canvas.addEventListener('pointermove', (event) => {
        if (current === null || !active || passthrough) return
        const point = pointOf(event)
        if (current.kind === 'rect') { current.w = point.x - current.x; current.h = point.y - current.y }
        else current.points.push(point)
        redraw()
      })
      canvas.addEventListener('pointerup', (event) => {
        if (current === null || !active || passthrough) return
        event.preventDefault(); event.stopPropagation()
        shapes.push(current)
        const box = bboxOf(current)
        current = null
        redraw()
        if (box.w < 4 && box.h < 4) {
          // A plain click: annotate the element under the cursor instead of a dot.
          const element = document.elementFromPoint(event.clientX, event.clientY)
          if (element !== null && !root.contains(element)) {
            const info = describeElement(element)
            openNote(info.rect, pointOf(event), info)
            return
          }
        }
        openNote(box, pointOf(event), null)
      })

      const onHover = (event) => {
        if (!active || passthrough || mode !== 'element') return
        highlight(document.elementFromPoint(event.clientX, event.clientY))
      }
      const onElementDown = (event) => {
        if (!active || passthrough || mode !== 'element') return
        if (root.contains(event.target)) return
        event.preventDefault(); event.stopPropagation()
        elementDown = pointOf(event)
      }
      const onElementUp = (event) => {
        if (!active || passthrough || mode !== 'element' || elementDown === null) return
        event.preventDefault(); event.stopPropagation()
        elementDown = null
        const element = document.elementFromPoint(event.clientX, event.clientY)
        clearHover()
        if (element === null || root.contains(element)) return
        const info = describeElement(element)
        openNote(info.rect, pointOf(event), info)
      }
      const onWheel = (event) => {
        if (!active || passthrough) return
        event.preventDefault()
      }
      const onKeyDown = (event) => {
        if (!active) return
        if (event.key === ' ' && !(event.target instanceof HTMLTextAreaElement) && !(event.target instanceof HTMLInputElement)) {
          event.preventDefault()
          passthrough = true
          canvas.style.pointerEvents = 'none'
          toolbar.style.opacity = '.45'
          return
        }
        if (event.key === 'Escape' && !(event.target instanceof HTMLTextAreaElement)) {
          event.preventDefault()
          if (note !== null) closeNote()
          else deactivate()
        }
      }
      const onKeyUp = (event) => {
        if (!active || event.key !== ' ') return
        passthrough = false
        toolbar.style.opacity = '1'
        syncPointerEvents()
      }

      function syncPointerEvents() {
        canvas.style.pointerEvents = active && !passthrough && mode !== 'element' ? 'auto' : 'none'
      }
      function setMode(next) {
        mode = next
        syncPointerEvents()
        refreshToolbar()
        if (next !== 'element') clearHover()
      }

      const listeners = () => {
        document.addEventListener('mousemove', onHover, true)
        document.addEventListener('pointerdown', onElementDown, true)
        document.addEventListener('pointerup', onElementUp, true)
        document.addEventListener('wheel', onWheel, { capture: true, passive: false })
        window.addEventListener('keydown', onKeyDown, true)
        window.addEventListener('keyup', onKeyUp, true)
        window.addEventListener('resize', resize)
      }
      const unlisteners = () => {
        document.removeEventListener('mousemove', onHover, true)
        document.removeEventListener('pointerdown', onElementDown, true)
        document.removeEventListener('pointerup', onElementUp, true)
        document.removeEventListener('wheel', onWheel, true)
        window.removeEventListener('keydown', onKeyDown, true)
        window.removeEventListener('keyup', onKeyUp, true)
        window.removeEventListener('resize', resize)
      }

      const state = () => ({ active, mode, color, shapes: shapes.length, queued: events.length })
      const activate = (options) => {
        if (options && options.mode) mode = options.mode
        if (!active) {
          active = true
          if (!root.isConnected) document.documentElement.appendChild(root)
          root.style.display = ''
          resize()
          listeners()
        }
        setMode(mode)
        return state()
      }
      function deactivate() {
        active = false
        passthrough = false
        closeNote()
        clearHover()
        unlisteners()
        root.style.display = 'none'
        return state()
      }
      const api = {
        activate,
        deactivate,
        drain: () => events.splice(0, events.length),
        state,
        setMode,
        setColor: (value) => { if (COLORS.includes(value)) color = value; refreshToolbar(); return color },
        simulate: (spec) => {
          events.push({
            kind: 'annotation',
            mode: 'region',
            note: String(spec && spec.note ? spec.note : '测试批注'),
            rect: spec && spec.rect ? spec.rect : { x: 40, y: 60, w: 320, h: 220 },
            pageTitle: document.title,
            url: location.href,
            element: null,
          })
          deactivate()
          return true
        },
        destroy: () => { deactivate(); root.remove(); delete window[KEY] },
      }
      window[KEY] = api
      return activate({})
    }

    function waitForEvent(element, event, ms) {
      return new Promise((resolve, reject) => {
        let timer
        const cleanup = () => {
          clearTimeout(timer)
          element.removeEventListener(event, onEvent)
          element.removeEventListener('did-fail-load', onFail)
        }
        const onEvent = (payload) => { cleanup(); resolve(payload) }
        const onFail = (payload) => {
          if (payload && payload.isMainFrame === false) return
          if (payload && payload.errorCode === -3) return
          cleanup()
          reject(new Error(`did-fail-load ${payload && payload.errorCode} ${payload && payload.errorDescription}`))
        }
        timer = setTimeout(() => { cleanup(); reject(new Error(`timeout waiting for ${event} (${ms}ms)`)) }, ms)
        element.addEventListener(event, onEvent, { once: true })
        element.addEventListener('did-fail-load', onFail)
      })
    }

    function Panel(props) {
      const { sessionId, host, inputActions } = props
      const instanceId = React.useMemo(() => 'i' + Math.random().toString(36).slice(2, 8), [])
      const clientId = 'panel:' + String(sessionId ?? 'unknown') + ':' + BUILD + ':' + instanceId
      const [tabs, setTabs] = React.useState([])
      const [activeId, setActiveId] = React.useState(undefined)
      const [address, setAddress] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const hostRef = React.useRef(null)
      const bridgeRef = React.useRef(undefined)
      const framesRef = React.useRef(new Map())
      const tabsRef = React.useRef([])
      const activeRef = React.useRef(undefined)
      const counterRef = React.useRef(0)
      const mountedRef = React.useRef(true)
      const annotateTimerRef = React.useRef(undefined)

      const publish = () => {
        if (!mountedRef.current) return
        setTabs(tabsRef.current.map(tab => ({ ...tab })))
        setActiveId(activeRef.current)
        const frame = activeRef.current === undefined ? undefined : framesRef.current.get(activeRef.current)
        if (frame !== undefined) setAddress(frame.url || '')
        else setAddress('')
      }

      const frameOf = (tabId) => {
        const key = tabId ?? activeRef.current
        if (key === undefined) throw new Error('没有活动标签页')
        const frame = framesRef.current.get(key)
        if (frame === undefined) throw new Error('标签页不存在: ' + key)
        return frame
      }

      const observe = (frame) => {
        try {
          const url = typeof frame.element.getURL === 'function' ? frame.element.getURL() : ''
          if (url && !url.startsWith('about:blank')) frame.url = url
          const title = typeof frame.element.getTitle === 'function' ? frame.element.getTitle() : ''
          if (title) frame.title = title
        } catch { /* a navigating guest may have no frame yet */ }
        const row = tabsRef.current.find(tab => tab.tabId === frame.tabId)
        if (row !== undefined) {
          row.url = frame.url
          row.title = frame.title
        }
        publish()
      }

      const loadUrl = async (frame, url) => {
        const target = normalizeUrl(url)
        if (target === undefined) throw new Error('不支持的地址（只接受 http/https）: ' + String(url))
        if (!frame.ready) await waitForEvent(frame.element, 'dom-ready', 10_000)
        await frame.element.loadURL(target)
        frame.url = target
        try { frame.title = frame.element.getTitle() || frame.title } catch { /* ignore */ }
        return { url: frame.url, title: frame.title }
      }

      const createTab = async (url) => {
        const bridge = bridgeRef.current
        if (bridge === undefined) throw new Error('桌面桥不可用')
        if (tabsRef.current.length >= 4) throw new Error('最多 4 个标签页')
        const reservation = await bridge.acquire('dsh-agent-browser')
        const tabId = 't' + (++counterRef.current)
        const element = document.createElement('webview')
        element.setAttribute('name', reservation.lease)
        element.setAttribute('partition', reservation.partition)
        element.setAttribute('allowpopups', '')
        element.setAttribute('src', 'about:blank#' + reservation.lease)
        element.setAttribute('data-sidebar-browser-frame', 'webview')
        element.style.position = 'absolute'
        element.style.inset = '0'
        element.style.width = '100%'
        element.style.height = '100%'
        element.style.background = '#ffffff'
        element.style.display = 'none'
        const frame = { tabId, element, lease: reservation.lease, ready: false, url: '', title: '新标签页', stopOpen: undefined }
        framesRef.current.set(tabId, frame)
        // window.open / target=_blank from the guest becomes another tab here.
        try {
          frame.stopOpen = bridge.onOpenRequested(reservation.lease, (target) => {
            if (target) createTab(target).catch((error) => setNotice('新窗口打开失败: ' + String((error && error.message) || error)))
          })
        } catch (error) { /* bridge without open forwarding */ }
        element.addEventListener('dom-ready', () => { frame.ready = true })
        for (const event of ['did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'page-title-updated']) {
          element.addEventListener(event, () => observe(frame))
        }
        element.addEventListener('did-fail-load', (payload) => {
          if (payload && payload.isMainFrame === false) return
          setNotice(`加载失败 ${payload && payload.errorCode} ${payload && payload.errorDescription}`)
          observe(frame)
        })
        const ready = waitForEvent(element, 'dom-ready', 10_000)
        if (!hostRef.current) throw new Error('面板容器未挂载')
        hostRef.current.appendChild(element)
        await ready
        if (!mountedRef.current) { element.remove(); await Promise.resolve(bridge.release(frame.lease)).catch(() => {}); throw new Error('面板已关闭') }
        tabsRef.current.push({ tabId, title: frame.title, url: frame.url })
        selectTab(tabId)
        if (url !== undefined) await loadUrl(frame, url)
        return { tabId, url: frame.url, title: frame.title }
      }

      const closeTab = async (tabId) => {
        const key = tabId ?? activeRef.current
        const frame = key === undefined ? undefined : framesRef.current.get(key)
        if (frame === undefined) return { closed: false }
        framesRef.current.delete(key)
        tabsRef.current = tabsRef.current.filter(tab => tab.tabId !== key)
        try { if (typeof frame.stopOpen === 'function') frame.stopOpen() } catch { /* ignore */ }
        try { frame.element.remove() } catch { /* already detached */ }
        const bridge = bridgeRef.current
        if (bridge !== undefined) await Promise.resolve(bridge.release(frame.lease)).catch(() => {})
        if (activeRef.current === key) activeRef.current = tabsRef.current.length > 0 ? tabsRef.current[tabsRef.current.length - 1].tabId : undefined
        for (const [id, candidate] of framesRef.current) candidate.element.style.display = id === activeRef.current ? 'flex' : 'none'
        publish()
        return { closed: true, tabId: key }
      }

      const selectTab = (tabId) => {
        activeRef.current = tabId
        for (const [key, frame] of framesRef.current) frame.element.style.display = key === tabId ? 'flex' : 'none'
        publish()
      }

      const runCommand = async (command) => {
        try {
          switch (command.kind) {
            case 'ping':
              return { ok: true, value: { build: BUILD, clientId, tabs: tabsRef.current.length, activeTabId: activeRef.current ?? null, url: activeRef.current ? (framesRef.current.get(activeRef.current)?.url ?? null) : null } }
            case 'whoami': {
              const rect = hostRef.current && typeof hostRef.current.getBoundingClientRect === 'function'
                ? hostRef.current.getBoundingClientRect()
                : null
              return {
                ok: true,
                value: {
                  instanceId,
                  clientId,
                  build: BUILD,
                  tabCount: tabsRef.current.length,
                  tabs: tabsRef.current.map(tab => ({ tabId: tab.tabId, url: tab.url, title: tab.title })),
                  hostConnected: Boolean(hostRef.current && hostRef.current.isConnected),
                  visibility: document.visibilityState,
                  rect: rect === null ? null : { w: Math.round(rect.width), h: Math.round(rect.height), top: Math.round(rect.top) },
                },
              }
            }
            case 'reveal':
              return { ok: true, value: host.reveal(sessionId) }
            case 'openPreview': {
              let tabId
              const existing = activeRef.current === undefined ? undefined : framesRef.current.get(activeRef.current)
              if (existing !== undefined) {
                await loadUrl(existing, command.url)
                tabId = existing.tabId
              } else {
                const opened = await createTab(command.url)
                tabId = opened.tabId
              }
              let annotation = null
              if (command.annotate !== false) annotation = await startAnnotation()
              return { ok: true, value: { tabId, url: command.url, annotation } }
            }
            case 'annotate.start':
              return { ok: true, value: await startAnnotation() }
            case 'annotate.stop':
              await stopAnnotation()
              return { ok: true, value: { stopped: true } }
            case 'annotate.status': {
              const frame = framesRef.current.get(activeRef.current)
              if (frame === undefined) return { ok: true, value: { overlay: null, reason: 'no-tab' } }
              const overlay = await frame.element.executeJavaScript('window.__dshAnnot ? window.__dshAnnot.state() : null', false)
              return {
                ok: true,
                value: {
                  overlay,
                  input: null,
                },
              }
            }
            case 'annotate.simulate': {
              const frame = framesRef.current.get(activeRef.current)
              if (frame === undefined) throw new Error('没有活动标签页')
              await frame.element.executeJavaScript('window.__dshAnnot ? window.__dshAnnot.simulate(' + JSON.stringify({ note: command.note, rect: command.rect }) + ') : false', false)
              startAnnotationPolling()
              return { ok: true, value: { queued: true } }
            }
            case 'status':
              return { ok: true, value: { build: BUILD, activeTabId: activeRef.current ?? null, tabs: tabsRef.current.map(tab => ({ tabId: tab.tabId, url: tab.url, title: tab.title })) } }
            case 'ensureTab': {
              const tabId = tabsRef.current[0]?.tabId ?? (await createTab()).tabId
              return { ok: true, value: { tabId } }
            }
            case 'open': {
              const opened = await createTab(command.url)
              return { ok: true, value: opened }
            }
            case 'close':
              return { ok: true, value: await closeTab(command.tabId) }
            case 'switch': {
              const tabId = String(command.tabId ?? '')
              if (!framesRef.current.has(tabId)) throw new Error('标签页不存在: ' + tabId)
              selectTab(tabId)
              return { ok: true, value: { tabId, url: framesRef.current.get(tabId).url, title: framesRef.current.get(tabId).title } }
            }
            case 'navigate': {
              const frame = frameOf(command.tabId)
              const result = await loadUrl(frame, command.url)
              return { ok: true, value: { tabId: frame.tabId, ...result } }
            }
            case 'back': {
              const frame = frameOf(command.tabId)
              if (frame.element.canGoBack()) frame.element.goBack()
              return { ok: true, value: { tabId: frame.tabId } }
            }
            case 'forward': {
              const frame = frameOf(command.tabId)
              if (frame.element.canGoForward()) frame.element.goForward()
              return { ok: true, value: { tabId: frame.tabId } }
            }
            case 'reload': {
              const frame = frameOf(command.tabId)
              frame.element.reload()
              return { ok: true, value: { tabId: frame.tabId } }
            }
            case 'eval': {
              const frame = frameOf(command.tabId)
              const value = await frame.element.executeJavaScript(String(command.script ?? ''), false)
              return { ok: true, value: { tabId: frame.tabId, value } }
            }
            case 'snapshot': {
              const frame = frameOf(command.tabId)
              const script = invokeScript(collectSnapshot, [{
                interactiveOnly: command.interactiveOnly !== false,
                maxChars: command.maxChars || 8000,
              }])
              const value = await frame.element.executeJavaScript(script, false)
              return { ok: true, value: { tabId: frame.tabId, ...value } }
            }
            case 'click': {
              const frame = frameOf(command.tabId)
              const outcome = await frame.element.executeJavaScript(invokeScript(clickRef, [String(command.ref ?? '')]), false)
              if (!outcome || outcome.ok !== true) return { ok: false, error: (outcome && outcome.error) || 'click failed' }
              await sleep(350)
              observe(frame)
              return { ok: true, value: { tabId: frame.tabId, ...outcome, url: frame.url, title: frame.title } }
            }
            case 'type': {
              const frame = frameOf(command.tabId)
              const outcome = await frame.element.executeJavaScript(invokeScript(typeInto, [String(command.ref ?? ''), String(command.text ?? ''), command.submit === true]), false)
              if (!outcome || outcome.ok !== true) return { ok: false, error: (outcome && outcome.error) || 'type failed' }
              await sleep(command.submit === true ? 500 : 120)
              observe(frame)
              return { ok: true, value: { tabId: frame.tabId, ...outcome, url: frame.url, title: frame.title } }
            }
            case 'press': {
              const frame = frameOf(command.tabId)
              const outcome = await frame.element.executeJavaScript(invokeScript(pressKey, [String(command.key ?? '')]), false)
              if (!outcome || outcome.ok !== true) return { ok: false, error: (outcome && outcome.error) || 'press failed' }
              await sleep(250)
              observe(frame)
              return { ok: true, value: { tabId: frame.tabId, ...outcome, url: frame.url, title: frame.title } }
            }
            case 'scroll': {
              const frame = frameOf(command.tabId)
              const outcome = await frame.element.executeJavaScript(invokeScript(scrollPage, [Number(command.dy) || 0, command.ref === undefined ? null : String(command.ref)]), false)
              if (!outcome || outcome.ok !== true) return { ok: false, error: (outcome && outcome.error) || 'scroll failed' }
              return { ok: true, value: { tabId: frame.tabId, ...outcome } }
            }
            case 'waitFor': {
              const frame = frameOf(command.tabId)
              const budget = Math.max(100, Math.min(20000, Number(command.ms) || 15000))
              const text = typeof command.text === 'string' ? command.text : ''
              const selector = typeof command.selector === 'string' ? command.selector : ''
              const script = invokeScript(waitForCondition, [text, selector, budget])
              const outcome = await frame.element.executeJavaScript(script, false)
              return { ok: true, value: { tabId: frame.tabId, ...outcome } }
            }
            case 'screenshot': {
              const frame = frameOf(command.tabId)
              const image = await frame.element.capturePage()
              const dataUrl = typeof image?.toDataURL === 'function' ? image.toDataURL() : ''
              const match = /^data:(image\/[a-z+]+);base64,(.*)$/.exec(dataUrl)
              if (match === null) throw new Error('截图失败：capturePage 未返回图像')
              return { ok: true, value: { tabId: frame.tabId, mime: match[1], base64: match[2], url: frame.url, title: frame.title } }
            }
            default:
              return { ok: false, error: 'unknown command: ' + String(command.kind) }
          }
        } catch (error) {
          return { ok: false, error: String((error && error.message) || error) }
        }
      }

      // ---- annotation -> composer draft ---------------------------------------

      const pasteImageToComposer = (file) => {
        const transfer = new DataTransfer()
        transfer.items.add(file)
        let event
        try { event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }) }
        catch (error) { event = new ClipboardEvent('paste', { bubbles: true, cancelable: true }) }
        if (event.clipboardData === null || event.clipboardData === undefined) {
          try { Object.defineProperty(event, 'clipboardData', { value: transfer }) } catch (error) { /* frozen */ }
        }
        document.dispatchEvent(event)
        return event.defaultPrevented
      }

      const insertDraftText = (text) => {
        if (inputActions === undefined) return 'unavailable'
        try {
          const span = typeof inputActions.captureInsertion === 'function' ? inputActions.captureInsertion() : undefined
          if (span !== undefined && typeof inputActions.insertText === 'function' && inputActions.insertText(text, span)) return 'inserted'
        } catch (error) { /* fall through to the quote path */ }
        try { if (typeof inputActions.insertQuote === 'function' && inputActions.insertQuote(text)) return 'quoted' } catch (error) { /* ignore */ }
        return 'failed'
      }

      const cropFrame = async (frame, rect) => {
        const image = await frame.element.capturePage()
        const dataUrl = image !== undefined && typeof image.toDataURL === 'function' ? image.toDataURL() : ''
        if (dataUrl === '') throw new Error('页面截图为空（面板不可见？）')
        const bitmap = await new Promise((resolve, reject) => {
          const picture = new Image()
          picture.onload = () => resolve(picture)
          picture.onerror = () => reject(new Error('截图解码失败'))
          picture.src = dataUrl
        })
        const viewport = await frame.element.executeJavaScript('({ w: window.innerWidth, h: window.innerHeight })', false)
        const scale = bitmap.width / Math.max(1, viewport.w)
        const pad = 12
        const x = Math.max(0, Math.floor((rect.x - pad) * scale))
        const y = Math.max(0, Math.floor((rect.y - pad) * scale))
        const w = Math.max(8, Math.min(bitmap.width - x, Math.ceil((rect.w + pad * 2) * scale)))
        const h = Math.max(8, Math.min(bitmap.height - y, Math.ceil((rect.h + pad * 2) * scale)))
        const surface = document.createElement('canvas')
        surface.width = w
        surface.height = h
        surface.getContext('2d').drawImage(bitmap, x, y, w, h, 0, 0, w, h)
        const blob = await new Promise(resolve => surface.toBlob(resolve, 'image/png'))
        if (blob === null) throw new Error('裁剪失败')
        return { blob, w, h }
      }

      const handleAnnotationEvent = async (frame, event) => {
        try {
          setNotice('正在把批注放进会话输入框…')
          let shot
          if (event.rect !== undefined && event.rect !== null && event.rect.w > 2 && event.rect.h > 2) shot = await cropFrame(frame, event.rect)
          let pasted = false
          if (shot !== undefined) {
            const file = new File([shot.blob], 'annotation-' + Date.now() + '.png', { type: 'image/png' })
            pasted = pasteImageToComposer(file)
          }
          const lines = []
          if (typeof event.note === 'string' && event.note.trim() !== '') lines.push(event.note.trim())
          lines.push('— 批注自《' + String(event.pageTitle || '') + '》' + String(event.url || ''))
          if (event.element !== null && event.element !== undefined) lines.push('元素：' + event.element.selector + ' ' + String(event.element.text || ''))
          const textResult = insertDraftText(lines.join('\n'))
          setNotice('批注已发送：截图' + (pasted ? '已附加' : '未附加') + (shot === undefined ? '（无区域）' : '（' + shot.w + '×' + shot.h + '）') + '，文字 ' + textResult)
        } catch (error) {
          setNotice('批注同步失败：' + String((error && error.message) || error))
        }
      }

      const stopAnnotationPolling = () => {
        if (annotateTimerRef.current !== undefined) {
          clearInterval(annotateTimerRef.current)
          annotateTimerRef.current = undefined
        }
      }
      const startAnnotationPolling = () => {
        stopAnnotationPolling()
        annotateTimerRef.current = setInterval(() => {
          const frame = activeRef.current === undefined ? undefined : framesRef.current.get(activeRef.current)
          if (frame === undefined) { stopAnnotationPolling(); return }
          frame.element.executeJavaScript('window.__dshAnnot ? JSON.stringify({ events: window.__dshAnnot.drain(), active: window.__dshAnnot.state().active }) : null', false)
            .then((raw) => {
              if (raw === null || raw === undefined) { stopAnnotationPolling(); return }
              const parsed = JSON.parse(raw)
              for (const item of parsed.events) handleAnnotationEvent(frame, item)
              if (parsed.active !== true) stopAnnotationPolling()
            })
            .catch(() => { /* a navigating guest has no frame */ })
        }, 450)
      }
      const startAnnotation = async () => {
        const frame = activeRef.current === undefined ? undefined : framesRef.current.get(activeRef.current)
        if (frame === undefined) { setNotice('先打开一个网页再批注'); return { active: false } }
        try {
          const state = await frame.element.executeJavaScript('(' + installAnnotationOverlay.toString() + ')()', false)
          setNotice('批注模式：矩形/画笔/选元素，空格临时操作网页，Esc 退出')
          startAnnotationPolling()
          return state
        } catch (error) {
          setNotice('批注注入失败：' + String((error && error.message) || error))
          return { active: false, error: String((error && error.message) || error) }
        }
      }
      const stopAnnotation = async () => {
        const frame = activeRef.current === undefined ? undefined : framesRef.current.get(activeRef.current)
        if (frame !== undefined) {
          try { await frame.element.executeJavaScript('window.__dshAnnot && window.__dshAnnot.deactivate()', false) } catch (error) { /* ignore */ }
        }
        stopAnnotationPolling()
        setNotice('已退出批注模式')
      }

      React.useEffect(() => {
        mountedRef.current = true
        const carrier = window.dshDesktop
        bridgeRef.current = carrier && carrier.browser ? carrier.browser : undefined
        const lifetime = new AbortController()
        const { signal } = lifetime
        const post = (path, body) => fetch(API + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal,
        })
        const loop = async () => {
          while (!signal.aborted) {
            try {
              const response = await post('/poll', {
                clientId,
                version: BUILD,
                tabs: tabsRef.current.map(tab => ({ tabId: tab.tabId, url: tab.url, title: tab.title, active: tab.tabId === activeRef.current })),
              })
              if (signal.aborted) break
              if (!response.ok) {
                setNotice('命令通道不可用 HTTP ' + response.status)
                await sleep(1500)
                continue
              }
              const data = await response.json()
              if (signal.aborted) break
              if (data.command) {
                const outcome = await runCommand(data.command)
                await post('/result', { clientId, id: data.command.id, ...outcome })
              }
            } catch (error) {
              if (signal.aborted) break
              setNotice('命令通道中断，重试中…')
              await sleep(1500)
            }
          }
        }
        loop()
        return () => {
          lifetime.abort()
          mountedRef.current = false
          stopAnnotationPolling()
          for (const frame of framesRef.current.values()) {
            try { if (typeof frame.stopOpen === 'function') frame.stopOpen() } catch { /* ignore */ }
            try { frame.element.remove() } catch { /* ignore */ }
            if (bridgeRef.current !== undefined) Promise.resolve(bridgeRef.current.release(frame.lease)).catch(() => {})
          }
          framesRef.current.clear()
          tabsRef.current = []
        }
      }, [])

      const submit = (event) => {
        if (event && event.preventDefault) event.preventDefault()
        const frame = activeRef.current === undefined ? undefined : framesRef.current.get(activeRef.current)
        const target = normalizeUrl(address)
        if (frame === undefined || target === undefined) { setNotice('地址无效'); return }
        setNotice('')
        loadUrl(frame, target).catch(error => setNotice(String((error && error.message) || error)))
      }

      const addTab = () => {
        setNotice('')
        createTab(undefined).catch(error => setNotice(String((error && error.message) || error)))
      }

      const navigateBack = () => { const frame = frameOf(undefined); if (frame.element.canGoBack()) frame.element.goBack() }
      const navigateForward = () => { const frame = frameOf(undefined); if (frame.element.canGoForward()) frame.element.goForward() }
      const reloadActive = () => { const frame = frameOf(undefined); frame.element.reload() }

      const buttonStyle = { width: 26, height: 26, flex: 'none', cursor: 'pointer', border: 0, borderRadius: 6, background: 'transparent', color: 'var(--dsw-alias-label-secondary)', fontSize: 14 }

      return h('div', {
        style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)' },
      },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 4, padding: '5px 6px', borderBottom: '1px solid var(--dsw-alias-border-l3)', flex: 'none' } },
      h('button', { style: buttonStyle, title: '后退', onClick: navigateBack }, '‹'),
      h('button', { style: buttonStyle, title: '前进', onClick: navigateForward }, '›'),
      h('button', { style: buttonStyle, title: '刷新', onClick: reloadActive }, '⟳'),
      h('form', { style: { flex: '1 1 auto', minWidth: 0, display: 'flex' }, onSubmit: submit },
      h('input', {
        value: address,
        onChange: (event) => setAddress(event.target.value),
        placeholder: '输入网址后回车',
        spellCheck: false,
        style: { flex: '1 1 auto', minWidth: 0, height: 26, padding: '0 8px', fontSize: 12, borderRadius: 6, border: '1px solid var(--dsw-alias-border-l3)', background: 'var(--dsw-alias-bg-base)', color: 'var(--dsw-alias-label-primary)' },
      })),
      h('button', { style: buttonStyle, title: '批注当前网页（矩形/画笔/选元素）', onClick: () => { startAnnotation() } }, '✎'),
      h('button', { style: buttonStyle, title: '新建标签页', onClick: addTab }, '+')),
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 4, padding: '0 6px 4px', flex: 'none', overflowX: 'auto' } },
      tabs.map(tab => h('button', {
        key: tab.tabId,
        onClick: () => selectTab(tab.tabId),
        style: {
          display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: 180, padding: '2px 8px', fontSize: 11,
          borderRadius: 6, cursor: 'pointer', border: '1px solid ' + (tab.tabId === activeId ? 'var(--dsw-alias-border-l2)' : 'transparent'),
          background: tab.tabId === activeId ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
          color: 'var(--dsw-alias-label-secondary)', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
        },
      },
      h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, tab.title || tab.url || '新标签页'),
      h('span', {
        role: 'button', title: '关闭标签页',
        onClick: (event) => { event.stopPropagation(); closeTab(tab.tabId).catch(() => {}) },
        style: { opacity: 0.7, padding: '0 2px' },
      }, '×'))),
      h('span', { style: { marginLeft: 'auto', fontSize: 10, color: 'var(--dsw-alias-label-quaternary)' } }, notice !== '' ? notice : (bridgeRef.current === undefined ? '桌面桥不可用' : ''))),
      h('div', { ref: hostRef, style: { position: 'relative', flex: '1 1 auto', minHeight: 0, display: 'flex' } },
      tabs.length === 0 ? h('div', { style: { margin: 'auto', color: 'var(--dsw-alias-label-tertiary)', fontSize: 12 } }, '点击 + 新建标签页') : null))
    }

    /**
     * Header action contributed to DSH's document preview tabs: serve the previewed
     * file over loopback and open it in the agent browser with annotation on, because
     * the document preview renderer cannot host the annotation layer.
     */
    function PreviewAnnotateAction(props) {
      const absolutePath = props !== undefined && typeof props.absolutePath === 'string' ? props.absolutePath : undefined
      const focusBrowserTab = props !== undefined ? props.focusBrowserTab : undefined
      const [phase, setPhase] = React.useState('idle')
      if (absolutePath === undefined) return null
      const run = async () => {
        if (phase === 'busy') return
        setPhase('busy')
        try {
          const sessionId = focusBrowserTab()
          const response = await fetch(API + '/preview', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ path: absolutePath, sessionId }),
          })
          const data = await response.json()
          setPhase(data !== undefined && data.ok === true ? 'done' : 'error')
        } catch (error) {
          setPhase('error')
        }
      }
      const text = phase === 'busy' ? '打开中…' : phase === 'done' ? '已打开' : phase === 'error' ? '失败重试' : '批注'
      return h('button', {
        type: 'button',
        title: '用 Agent 浏览器打开并批注这个文件',
        onClick: run,
        style: {
          height: 24, padding: '0 8px', marginLeft: 4, fontSize: 11, borderRadius: 6,
          border: '1px solid var(--dsw-alias-border-l3)', background: 'transparent',
          color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', gap: 4,
        },
      }, h('span', { 'aria-hidden': true, style: { fontSize: 13 } }, '✎'), h('span', null, text))
    }

    return {
      __test: { BUILD, normalizeUrl, collectSnapshot, clickRef, typeInto, pressKey, scrollPage, waitForCondition, waitForEvent, invokeScript, installAnnotationOverlay },
      inject: ['slots', 'sidebarRight', 'sidebarRightTabs'],
      apply(ctx) {
        const sidebar = ctx.sidebarRight
        const focusBrowserTab = () => {
          const sessionId = sidebar.mounted.getSnapshot()
          if (sessionId === undefined) throw new Error('当前会话的侧栏尚未就绪')
          if (!sidebar.isExpanded() || sidebar.active()?.kind !== KIND) sidebar.openTab(KIND)
          return sessionId
        }
        const host = {
          reveal(sessionId) {
            if (sidebar.mounted.getSnapshot() !== sessionId) return { revealed: false }
            focusBrowserTab()
            return { revealed: true }
          },
        }

        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: TAB_ID,
          kind: KIND,
          multiple: false,
          keepMounted: true,
          title: () => 'Agent 浏览器',
          guide: [{
            id: 'open',
            order: 60,
            title: () => 'Agent 浏览器',
            description: () => '可被智能体操作的浏览器',
          }],
        }), 'dsh-agent-browser: type')

        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab',
          key: TAB_ID,
        }, (props) => h(Panel, { ...props, host }))), 'dsh-agent-browser: body')

        ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document.actions', () => ctx.slots.register({
          name: 'sidebar.right.tab.document.actions',
          id: 'agent-browser-annotate',
          order: 40,
        }, (props) => h(PreviewAnnotateAction, { ...props, focusBrowserTab }))), 'dsh-agent-browser: preview action')

        if (window.dshDesktop?.browser !== undefined) ctx.effect(() => {
          let listening
          const sync = () => {
            listening?.abort()
            listening = undefined
            const sessionId = sidebar.mounted.getSnapshot()
            if (sessionId === undefined || document.visibilityState === 'hidden') return
            listening = new AbortController()
            const { signal } = listening
            const url = `${API}/activation?sessionId=${encodeURIComponent(sessionId)}`
            const listen = async () => {
              while (!signal.aborted) {
                try {
                  const response = await fetch(url, { signal })
                  if (!response.ok) throw new Error('HTTP ' + response.status)
                  const request = await response.json()
                  if (!signal.aborted && request.open === true) focusBrowserTab()
                } catch {
                  if (!signal.aborted) await sleep(1500)
                }
              }
            }
            void listen()
          }
          const unsubscribe = sidebar.mounted.subscribe(sync)
          document.addEventListener('visibilitychange', sync)
          sync()
          return () => {
            unsubscribe()
            document.removeEventListener('visibilitychange', sync)
            listening?.abort()
          }
        }, 'dsh-agent-browser: activation listener')
      },
    }
  },
})
