// 控制中心 0.6 · 基石：页面行为与宿主桥接。
// DOM 结构与样式来自设计稿（1600×900 固定舞台），这里只负责数据、交互与缩放。
import { CENTER_STAGE_WIDTH, CENTER_STAGE_HEIGHT, normalizeCenterLayout } from '../../../presentation-model.js'

(function () {
  'use strict'

  var $ = function (s, r) { return (r || document).querySelector(s) }
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)) }
  var body = document.body
  var stage = $('#stage'), list = $('#list'), deck = $('#deck')
  var registry = $('.reg')
  var deckAction = $('#d-act')

  var host = null
  var rows = []
  var byId = new Map()
  var rowElements = new Map()
  var curId = null
  var detailId = null
  var settingsId = null
  var deckSignature = ''
  var deckFrame = 0
  var stageScale = 1
  var pinned = false
  var filter = 'all'
  var query = ''
  var active = true
  var hideTimer = 0, toastTimer = 0, state = {}

  // ---------------- 舞台等比缩放 ----------------
  function fit() {
    var scale = Math.min(1, window.innerWidth / CENTER_STAGE_WIDTH, window.innerHeight / CENTER_STAGE_HEIGHT)
    if (scale <= 0) return
    stage.style.transform = 'translate(-50%,-50%) scale(' + scale + ')'
    stageScale = scale
    window.__scale = scale
    queueDeckPosition()
  }

  // ---------------- 数据归一化 ----------------
  function pick(o) {
    for (var i = 1; i < arguments.length; i++) {
      var v = arguments[i]
      if (v !== undefined && v !== null && v !== '') return v
    }
    return ''
  }

  function normalize(row, index) {
    var title = row.title && typeof row.title === 'object' ? row.title : {}
    var d = row.desc && typeof row.desc === 'object' ? row.desc : row.summary && typeof row.summary === 'object' ? row.summary : {}
    var nameZh = pick(row, title.zh, row.nameZh, typeof row.title === 'string' ? row.title : '', row.label, row.id)
    var nameEn = pick(row, title.en, row.nameEn, row.en && row.en.title, typeof row.en === 'string' ? row.en : '', '')
    var installed = row.installed !== false && row.state !== 'missing'
    var version = pick(row, row.version, row.installedVersion, '')
    var latest = pick(row, row.latestVersion, row.latest && row.latest.version, row.update && row.update.version, row.availableVersion, '')
    return {
      id: row.id,
      idx: index + 1,
      zh: String(nameZh || row.id || ''),
      en: String(nameEn || ''),
      ver: String(version || (installed ? '—' : '')),
      latest: String(latest),
      upd: installed && row.updateAvailable === true ? String(latest) : '',
      installAvailable: !installed && row.installAvailable === true && !!latest,
      installed: installed,
      enabled: row.enabled === true,
      missing: !installed,
      incompatible: row.incompatible === true,
      settingsId: row.settingsId || '',
      fiberPhase: row.fiberPhase || '',
      reason: row.reason || '',
      desc: pick(row, d.zh, typeof row.desc === 'string' ? row.desc : '', d.en, row.summary && row.summary.zh, ''),
      raw: row
    }
  }

  function statusOf(r) {
    if (r.missing) return { text: '未装', solid: false, cls: 'b' }
    if (r.upd) return { text: '可更新', solid: true, cls: 'a' }
    // 兼容性只在「装了但跑不起来」时才是一种状态；未装模块标不兼容没有意义，
    // 具体原因留给右侧浮层的说明。
    if (r.enabled && r.fiberPhase === 'failed') return { text: '运行失败', solid: true, cls: 'a' }
    if (r.enabled) return { text: '已启用', solid: true, cls: 'a' }
    if (r.installed) return { text: '已装', solid: true, cls: 'b' }
    return { text: '未启用', solid: false, cls: 'b' }
  }

  function pad(n) { return (n < 10 ? '0' : '') + n }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
    })
  }

  var icons = {
    'origin-stone': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/><path d="M12 4v3m0 10v3M4 12h3m10 0h3"/>',
    'auto-continue': '<path d="m4 7 5 5-5 5m8-10 5 5-5 5"/>',
    'liveness-guard': '<path d="M9 3H4v18h5m6-18h5v18h-5M7 12h10"/>',
    'evidence-gate': '<path d="m12 3 8 3v6c0 5-3.6 7.7-8 9-4.4-1.3-8-4-8-9V6zM12 9v6"/>',
    'prompt-forge': '<path d="M6 17h12m-10 0a4 4 0 0 1 8 0m-4-12v2M5 20h14"/>',
    'agent-browser': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18m-6 0v10"/>',
    'laurel': '<path d="m12 3 9 9-9 9-9-9zm0 5 4 4-4 4-4-4z"/>',
    'reasoning-scroll': '<path d="M5 5h14M5 10h14M5 15h9m2 2 3 3 3-3"/>'
  }

  function rowIcon(r) {
    var shape = Object.hasOwn(icons, r.id) ? icons[r.id] : '<path d="m12 3 9 5v8l-9 5-9-5V8zm-9 5 9 5 9-5m-9 5v8"/>'
    return '<svg class="module-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square">' + shape + '</svg>'
  }

  // ---------------- 列表 ----------------
  function rowMarkup(r) {
    var st = statusOf(r)
    var dot = st.solid ? '<span class="d"></span>' : '<span class="d h"></span>'
    var off = r.installed && !r.enabled ? ' offmark' : ''
    return '<button type="button" class="row' + off + '" data-id="' + esc(r.id) + '">' +
      '<span class="no num">' + pad(r.idx) + '</span>' +
      '<span class="row-label">' + rowIcon(r) + '<span><span class="nm">' + esc(r.zh) +
      '</span><span class="en2 en">' + esc(r.en) + '</span></span></span>' +
      '<i class="slot"><i class="stain"></i><i class="stamp"></i></i>' +
      '<span class="rt"><span class="vs num">' + esc(r.ver) + '</span>' +
      '<span class="st">' + dot + st.text + '</span></span></button>'
  }

  function renderRows() {
    for (var [id, el] of rowElements) {
      if (byId.has(id)) continue
      el.remove()
      rowElements.delete(id)
    }
    var template = document.createElement('template')
    var next = list.firstElementChild
    rows.forEach(function (r) {
      var el = rowElements.get(r.id)
      var markup = rowMarkup(r)
      if (!el || el.rowMarkup !== markup) {
        template.innerHTML = markup
        var fresh = template.content.firstElementChild
        if (!el) {
          el = fresh
          rowElements.set(r.id, el)
        } else {
          el.replaceChildren(...fresh.childNodes)
          el.classList.toggle('offmark', fresh.classList.contains('offmark'))
        }
        el.rowMarkup = markup
      }
      if (el !== next) list.insertBefore(el, next)
      next = el.nextElementSibling
    })
    applyFilter()
    updateCounts()
    select(curId)
  }

  function updateCounts() {
    var installed = rows.filter(function (r) { return r.installed && !r.missing }).length
    var updates = rows.filter(function (r) { return r.upd }).length
    var missing = rows.filter(function (r) { return r.missing }).length
    var total = rows.length
    var head = $$('.top .r .st b')
    if (head[0]) head[0].textContent = pad(installed)
    if (head[1]) head[1].textContent = pad(updates)
    var hd = $('.reg .hd .c b')
    if (hd) hd.textContent = pad(total)
    var chips = { all: total, installed: installed, update: updates, missing: missing }
    $$('.chips .chip').forEach(function (c) {
      var b = c.querySelector('b')
      if (b) b.textContent = pad(chips[c.dataset.f] || 0)
    })
  }

  // ---------------- 右侧浮层 ----------------
  function queueDeckPosition() {
    if (!detailId || deckFrame) return
    deckFrame = requestAnimationFrame(function () {
      deckFrame = 0
      var row = rowElements.get(detailId)
      if (!row || row.hidden) return
      var stageRect = stage.getBoundingClientRect()
      var listRect = list.getBoundingClientRect()
      var anchor = Math.max(listRect.top, Math.min(row.getBoundingClientRect().top, listRect.bottom))
      var minTop = registry.getBoundingClientRect().top
      var maxTop = Math.min(stageRect.bottom, window.innerHeight) - 12 * stageScale - deck.getBoundingClientRect().height
      var top = Math.max(minTop, Math.min(anchor, maxTop))
      deck.style.setProperty('--deck-top', (top - stageRect.top) / stageScale + 'px')
    })
  }

  new ResizeObserver(queueDeckPosition).observe(deck)
  list.addEventListener('scroll', queueDeckPosition, { passive: true })

  function renderDeck(r) {
    var st = statusOf(r)
    var dep = pick(r.raw, r.raw.dependency && r.raw.dependency.id, r.raw.depends, r.raw.dep, '—')
    var hostVer = pick(r.raw, r.raw.host, r.raw.hostVersion, state.store?.hostVersion, state.host, '—')
    var signature = JSON.stringify([r.id, r.idx, rows.length, r.en, r.zh, st, r.desc, r.reason,
      r.ver, r.upd, r.installAvailable, r.enabled, r.installed, r.incompatible, r.fiberPhase, r.settingsId, state.busy, dep, hostVer])
    if (deckSignature === signature) return
    deckSignature = signature
    $('#d-idx').textContent = pad(r.idx) + ' / ' + pad(rows.length)
    $('#d-en').textContent = r.en || 'MODULE'
    $('#d-name').textContent = r.zh
    $('#d-tags').innerHTML =
      '<div class="tg ' + st.cls + '"><span class="d"></span>' + st.text + '</div>' +
      '<div class="tg b">' + (r.installed ? (r.enabled ? '已启用' : '未启用') : '未安装') + '</div>'
    var desc = r.desc || '该模块没有提供说明。'
    if (r.incompatible && r.reason) desc = r.reason
    $('#d-desc').textContent = desc

    var inv = r.upd ? ' class="inv"' : ''
    $('#d-spec').innerHTML =
      '<div><s>当前版本 / VERSION</s><b>' + esc(r.ver || '—') + '</b></div>' +
      '<div' + inv + '><s>可用更新 / UPDATE</s><b>' + (r.upd ? '● ' + esc(r.upd) : '—') + '</b></div>' +
      '<div><s>依赖 / DEPENDS</s><b class="cnv">' + esc(dep) + '</b></div>' +
      '<div><s>宿主 / HOST</s><b>' + esc(hostVer) + '</b></div>'

    var caps = [
      ['01', '启用状态', r.enabled ? 'ON' : 'OFF'],
      ['02', '载入状态', String(r.fiberPhase || (r.installed ? 'idle' : '—'))],
      ['03', '设置项', r.settingsId ? '可配置' : '无']
    ]
    $('#d-caps').innerHTML = caps.map(function (c) {
      var cls = c[2] === 'ON' ? 'on' : c[2] === 'OFF' ? 'off' : ''
      return '<div class="cap"><s>' + c[0] + '</s><span>' + esc(c[1]) + '</span><b class="' + cls + '">' + esc(c[2]) + '</b></div>'
    }).join('')

    var actionLabel = r.missing
      ? (r.installAvailable ? '安装模块' : '打开模块商店')
      : r.upd ? '更新至 ' + r.upd : ''
    $('#d-actl').textContent = actionLabel
    deckAction.hidden = !actionLabel
    deckAction.disabled = !!state.busy && (r.installAvailable || !!r.upd)
  }

  function showCard(id, keep) {
    if (settingsId || (!keep && pinned)) return
    var r = byId.get(id)
    if (!r || !matches(r)) return
    clearTimeout(hideTimer)
    pinned = !!keep
    detailId = id
    renderDeck(r)
    queueDeckPosition()
    deck.inert = false
    deck.classList.add('show')
    if (keep) $('#d-close').focus({ preventScroll: true })
  }

  function hideCard() {
    clearTimeout(hideTimer)
    detailId = null
    pinned = false
    deck.inert = true
    deck.classList.remove('show')
  }

  function queueHide() {
    clearTimeout(hideTimer)
    if (!pinned && !deck.contains(document.activeElement)) hideTimer = setTimeout(hideCard, 170)
  }

  list.addEventListener('pointerover', function (e) {
    var el = e.target.closest('.row')
    if (el && e.pointerType === 'mouse' && !el.contains(e.relatedTarget)) showCard(el.dataset.id)
  })
  list.addEventListener('pointerleave', queueHide)
  deck.addEventListener('pointerenter', function () { clearTimeout(hideTimer) })
  deck.addEventListener('pointerleave', queueHide)
  deck.addEventListener('focusin', function () { clearTimeout(hideTimer) })
  deck.addEventListener('focusout', function (e) { if (!deck.contains(e.relatedTarget) && !pinned) hideCard() })
  function closePreview() {
    var row = rowElements.get(detailId)
    hideCard()
    row?.focus({ preventScroll: true })
  }
  $('#d-close').addEventListener('click', closePreview)

  // ---------------- 选中 / 设置 ----------------
  function select(id) {
    curId = id
    for (var [rowId, el] of rowElements) {
      el.classList.toggle('sel', rowId === id)
      el.tabIndex = rowId === id ? 0 : -1
    }
  }

  var moduleSwitch = $('#s-toggle')

  function refreshSettings(r) {
    moduleSwitch.setAttribute('aria-checked', String(r.enabled))
    moduleSwitch.disabled = !!state.busy || (r.incompatible && !r.enabled)
    moduleSwitch.textContent = r.enabled ? '停用模块' : '启用模块'
  }
  moduleSwitch.addEventListener('click', function () {
    var r = byId.get(settingsId)
    if (r && !moduleSwitch.disabled) host?.toggle?.(r.id, !r.enabled)
  })

  function openSettings(id) {
    var r = byId.get(id)
    if (!r) return
    if (r.missing) { showCard(id, true); return }
    if (settingsId === id) return
    hideCard()
    settingsId = id
    select(id)
    refreshSettings(r)
    $('#s-idx').textContent = pad(r.idx) + ' / ' + pad(rows.length)
    $('#s-name').textContent = r.zh + ' · 设置'
    var box = $('#s-list')
    box.innerHTML = ''
    var nativeMount = document.createElement('div')
    nativeMount.className = 'native-mount'
    box.appendChild(nativeMount)
    body.classList.add('setmode')
    host?.openDetail?.(id, nativeMount)
    $('#s-back').focus({ preventScroll: true })
  }

  function closeSettings() {
    var row = rowElements.get(settingsId)
    settingsId = null
    body.classList.remove('setmode')
    host?.closeDetail?.()
    row?.focus({ preventScroll: true })
  }

  function runAction(id) {
    var r = byId.get(id)
    if (!r) return
    if (r.missing) {
      if (r.installAvailable) act('install', r)
      else host?.openStore?.()
      return
    }
    if (r.upd) act('update', r)
  }

  function act(kind, r) {
    if (state.busy) return
    if (host && typeof host.storeAction === 'function') {
      host.storeAction(kind, r.id, kind === 'install' ? r.latest : r.upd)
      toast(kind === 'install' ? '正在安装 · ' + r.zh : '正在更新 · ' + r.zh)
      return
    }
    toast('模块商店不可用')
  }

  function toast(text) {
    var el = $('#toast')
    el.textContent = text
    el.classList.add('on')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(function () { el.classList.remove('on') }, 1900)
  }

  // ---------------- 筛选与搜索 ----------------
  function matches(r) {
    if (filter === 'installed' && !(r.installed && !r.missing)) return false
    if (filter === 'update' && !r.upd) return false
    if (filter === 'missing' && !r.missing) return false
    if (!query) return true
    var q = query.toLowerCase()
    return (r.zh + ' ' + r.en + ' ' + r.id).toLowerCase().indexOf(q) >= 0
  }

  function applyFilter() {
    var visible = rows.filter(matches)
    for (var [id, el] of rowElements) el.hidden = !matches(byId.get(id))
    if (!visible.some(function (r) { return r.id === curId })) select(visible[0]?.id || null)
    if (detailId && !visible.some(function (r) { return r.id === detailId })) hideCard()
    $('#emptyhint').hidden = visible.length > 0
    queueDeckPosition()
  }

  // The host owns the shared settings window and sends the current center layout.
  var ui = normalizeCenterLayout()
  var solidEdge = false
  function applyUi() {
    document.documentElement.style.setProperty('--edge-r', ui.edgeRight + 'px')
    document.documentElement.style.setProperty('--edge-b', ui.edgeBottom + 'px')
    body.classList.toggle('solid-edge', solidEdge)
  }
  $('#uisetbtn').addEventListener('click', function () { host?.openSettings?.('appearance') })
  if ($('#s-back')) $('#s-back').addEventListener('click', closeSettings)

  $$('.chips .chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      filter = chip.dataset.f
      $$('.chips .chip').forEach(function (c) {
        c.classList.toggle('on', c === chip)
        c.setAttribute('aria-pressed', String(c === chip))
      })
      applyFilter()
    })
  })

  var q = $('#q')
  $('#search-key').textContent = /Mac/i.test(navigator.platform) ? '⌘K' : 'Ctrl+K'
  if (q) {
    q.addEventListener('input', function () { query = q.value.trim(); applyFilter() })
  }
  $('#clearf').addEventListener('click', function () {
    q.value = ''; query = ''
    $('.chip[data-f="all"]').click()
    q.focus()
  })

  $$('.edgeset .seg b').forEach(function (b) {
    b.addEventListener('click', function () {
      solidEdge = b.dataset.edge === 'solid'
      $$('.edgeset .seg b').forEach(function (x) { x.classList.toggle('on', x === b) })
      applyUi()
    })
  })

  list.addEventListener('click', function (e) {
    var el = e.target.closest('.row')
    if (!el || settingsId === el.dataset.id) return
    if (settingsId) closeSettings()
    select(el.dataset.id)
    if (e.pointerType === 'touch') showCard(el.dataset.id, true)
    else openSettings(el.dataset.id)
  })

  deckAction.addEventListener('click', function () { if (detailId) runAction(detailId) })

  // ---------------- 键盘 ----------------
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (settingsId) { closeSettings(); return }
      if (e.target === q) { q.value = ''; query = ''; applyFilter(); q.blur(); return }
      if (detailId) closePreview()
      return
    }
    if (settingsId || e.target.closest?.('input,textarea,select,[contenteditable]')) return
    if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault(); if (q) q.focus(); return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!list.contains(e.target) && e.target !== body) return
      var visible = Array.from(list.children).filter(function (el) { return !el.hidden })
      if (!visible.length) return
      e.preventDefault()
      var at = -1
      visible.forEach(function (el, i) { if (el.dataset.id === curId) at = i })
      var next = visible[Math.max(0, Math.min(visible.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]
      select(next.dataset.id)
      next.focus({ preventScroll: true })
      next.scrollIntoView({ block: 'nearest' })
      showCard(next.dataset.id)
      return
    }
    if (e.key === 'Enter' && e.target === body && curId) { e.preventDefault(); openSettings(curId) }
  })

  // ---------------- 背景：视频 + 静态底图画报 + 视差 ----------------
  var video = $('#bgv')
  var bgwrap = $('.bgwrap')
  var retries = 0

  function tryPlay() {
    if (!video || !active) return
    var r = video.play()
    if (r && r.catch) r.catch(function () {})
  }

  if (video) {
    video.setAttribute('preload', 'auto')
    video.addEventListener('error', function () {
      body.classList.remove('videoPlaying')
      // 偶发的解码/取流失败（例如路由没有 Range）过几秒重试，最多三次
      if (retries < 3) {
        retries++
        setTimeout(function () { try { video.load() } catch (e) {} tryPlay() }, 6000)
      }
    })
    video.addEventListener('stalled', function () { setTimeout(tryPlay, 800) })
    video.addEventListener('ended', tryPlay)
    video.addEventListener('canplay', tryPlay)
    video.addEventListener('playing', function () { body.classList.add('videoPlaying') })
    if (!video.paused && video.readyState >= 2) body.classList.add('videoPlaying')
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tryPlay() })
    tryPlay()
  }

  // 资料面板与视频播放时保持背景稳定，保留静态壁纸空白处的视差。
  if (bgwrap && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    body.classList.add('parallax')
    var raf = 0
    window.addEventListener('mousemove', function (e) {
      if (!active || raf || body.classList.contains('videoPlaying') || e.target.closest?.('.reg,.deck,.setview,.top')) return
      raf = requestAnimationFrame(function () {
        raf = 0
        var cx = e.clientX / Math.max(1, window.innerWidth) - 0.5
        var cy = e.clientY / Math.max(1, window.innerHeight) - 0.5
        bgwrap.style.setProperty('--px', (cx * -18).toFixed(1) + 'px')
        bgwrap.style.setProperty('--py', (cy * -12).toFixed(1) + 'px')
      })
    })
  }

  // ---------------- 宿主桥 ----------------
  var ORDER = ['origin-stone', 'auto-continue', 'liveness-guard', 'evidence-gate', 'prompt-forge', 'agent-browser', 'laurel', 'reasoning-scroll']

  function sortRows(list) {
    return list.slice().sort(function (a, b) {
      var ia = ORDER.indexOf(a.id), ib = ORDER.indexOf(b.id)
      if (ia < 0) ia = 90
      if (ib < 0) ib = 90
      return ia - ib
    })
  }

  function sync(payload) {
    if (!payload || typeof payload !== 'object') return
    state = payload
    rows = sortRows((Array.isArray(payload.rows) ? payload.rows : []).filter(row => !row.retired).map(normalize))
    rows.forEach(function (r, i) { r.idx = i + 1 })
    byId = new Map(rows.map(function (r) { return [r.id, r] }))
    renderRows()
    if (detailId) renderDeck(byId.get(detailId))
    if (settingsId) {
      var settingRow = byId.get(settingsId)
      if (settingRow && settingRow.installed) refreshSettings(settingRow)
      else closeSettings()
    }
    if (payload.message) toast(String(payload.message))
  }

  // 供宿主页调试用：读当前归一化结果与原始快照
  window.__laurelCenterV06Debug = function () {
    return { rows: rows.map(function (r) { return { id: r.id, zh: r.zh, en: r.en, ver: r.ver, upd: r.upd, installed: r.installed, enabled: r.enabled, missing: r.missing, raw: r.raw } }), state: state }
  }

  window.laurelParticleControl = {
    connect: function (options) {
      host = options || {}
      var version = $('.ver')
      if (version && host.version) version.textContent = 'v' + host.version
      if (typeof host.snapshot === 'function') {
        try { sync(host.snapshot()) } catch (err) { /* 首次快照失败不阻塞渲染 */ }
      }
    },
    sync: sync,
    applyExperience: function (experience) {
      var next = normalizeCenterLayout(experience.preferences.centerLayout)
      if (ui.edgeRight === next.edgeRight && ui.edgeBottom === next.edgeBottom) return
      ui = next
      applyUi()
    },
    setActive: function (on) {
      var next = on !== false
      if (active === next) return
      active = next
      if (video) {
        if (active) tryPlay()
        else video.pause()
      }
      body.classList.toggle('paused', !active)
    },
    openModule: function (id) { if (id) openSettings(id) },
    openScene: function () { if (host && typeof host.openSettings === 'function') host.openSettings('appearance') },
    resumeMotion: function () { this.setActive(true) },
    saved: function (id) {
      var el = rowElements.get(id)
      if (el) { el.classList.add('saved'); setTimeout(function () { el.classList.remove('saved') }, 950) }
      toast('设置已保存')
    },
    dispose: function () {
      host = null
    }
  }

  window.addEventListener('resize', fit)
  new ResizeObserver(fit).observe(document.documentElement)
  fit()
  applyUi()
  renderRows()
})();
