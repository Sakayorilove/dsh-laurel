/** Wallpaper lives below content; blur/opacity never touch text or controls. */
function shadowControls(slot, label) {
  return `<div class="lx-shadow-row">
    ${slot === 'sidebar' ? '<label>阴影方向<select id="lx-shadow-sidebar-direction" aria-label="侧栏阴影方向"><option value="left">向左 · 侧栏一侧</option><option value="right">向右 · 会话一侧</option></select></label>' : ''}
    ${[['strength','阴影强度',60,'%'],['distance','阴影距离',32,' px']].map(([key, text, max, unit]) => `<label>${text}<input type="range" min="0" max="${max}" data-lx-shadow-range="${slot}" data-lx-shadow-key="${key}" aria-label="${label}${text}"><output data-unit="${unit}"></output></label>`).join('')}
  </div>`
}

export function createLaurelWallpaper({ getPreferences }) {
  const layers = new Map(), edgeShadows = new Map(), observed = new Set()
  const resize = new ResizeObserver(updateGeometry)
  let globalLayers = [], shadowEdges = [], closed = false
  let wallpaper, shadows, depth
  const names={global:'全局壁纸',sidebar:'侧边栏壁纸',conversation:'会话区壁纸'}
  const field=(slot,title)=>`<fieldset data-lx-wallpaper-slot="${slot}"><legend>${title}</legend><div class="lx-wallpaper-preview" data-lx-wallpaper-preview="${slot}" aria-hidden="true"></div><p data-lx-wallpaper-name="${slot}">尚未选择图片</p><div class="lx-actions"><label class="lx-file-button">选择本机图片<input type="file" accept="image/png,image/jpeg,image/webp" data-lx-wallpaper-file="${slot}"></label><button type="button" data-lx-wallpaper-clear="${slot}">清除图片</button></div><label>铺放方式<select data-lx-wallpaper-fit="${slot}" aria-label="${title}铺放方式"><option value="cover">等比铺满（裁切边缘）</option><option value="fill">拉伸铺满</option><option value="contain">完整显示（模糊延展）</option><option value="tile">原图平铺</option></select></label>${[['blur','模糊',40,'px'],['opacity','图片不透明度',100,'%']].map(([key,label,max,unit])=>`<label>${label}<input type="range" min="0" max="${max}" step="1" data-lx-wallpaper-range="${slot}" data-lx-wallpaper-key="${key}" aria-label="${title}${label}"><output data-unit="${unit}"></output></label>`).join('')}</fieldset>`
  const html = () => `<section data-lx-page="wallpaper" hidden><h3 tabindex="-1">壁纸与界面阴影</h3>
    <fieldset><legend>壁纸模式</legend>
      <label>启用壁纸<input type="checkbox" id="lx-wallpaper-enabled"></label>
      <label>设置方式<select id="lx-wallpaper-mode"><option value="global">全局 · 共用一张壁纸</option><option value="separate">分开 · 侧栏和会话独立设置</option></select></label>
      <p>两种模式分别保留图片与参数。支持 PNG、JPEG 和 WebP。</p></fieldset>
    ${Object.entries(names).map(([slot, title]) => field(slot, title)).join('')}
    <fieldset><legend>侧栏右边缘阴影</legend>${shadowControls('sidebar', '侧栏')}</fieldset>
    <fieldset><legend>会话顶栏下沿阴影</legend>${shadowControls('header', '会话顶栏')}</fieldset>
    <button type="button" id="lx-shadows-reset">关闭全部阴影</button>
  </section>`
  function style(node,key,value){if(node.style.getPropertyValue(key)!==value)node.style.setProperty(key,value)}
  // Keep reads together. The observer only updates out-of-flow layers and
  // never changes the size of an observed element.
  function updateGeometry() {
    if (closed) return
    const { innerWidth: width, innerHeight: height } = window
    const rects = new Map()
    const rect = el => {
      if (!rects.has(el)) rects.set(el, el.getBoundingClientRect())
      return rects.get(el)
    }
    const origins = globalLayers.map(([target, layer]) => [layer, rect(target)])
    const edges = shadowEdges.map(({ target, owner, kind, edge, settings }) => {
      const r = rect(target), { distance, strength } = settings
      const blur = Math.max(2, distance * 1.5), reach = Math.ceil(distance / 2 + blur * 2 + 2)
      const horizontal = edge === 'down'
      const left = horizontal ? Math.max(0, r.left) : edge === 'left' ? Math.max(r.left, r.right - reach) : r.right
      const top = horizontal ? r.bottom : Math.max(0, r.top)
      const w = horizontal ? Math.min(width, r.right) - left : edge === 'left' ? r.right - left : Math.min(reach, width - left)
      const h = horizontal ? Math.min(reach, height - top, (owner ? rect(owner).bottom : height) - top) : Math.min(height, r.bottom) - top
      if (r.width <= 1 || r.height <= 0 || left < 0 || top < 0 || w <= 0 || h <= 0) return null
      // Extend the inset outside the clip so only the designated edge paints.
      const far = -reach * 2 + 'px'
      const inset = horizontal ? `0px ${far} ${far} ${far}` : edge === 'left' ? `${far} 0px ${far} ${far}` : `${far} ${far} ${far} 0px`
      const x = edge === 'left' ? -distance : edge === 'right' ? distance : 0
      const y = horizontal ? distance : 0
      const shadow = `inset ${x}px ${y}px ${blur}px ${-distance / 2}px rgb(0 0 0 / ${strength / 100})`
      return { target, kind, edge, left, top, w, h, inset, shadow }
    })
    for (const [layer, r] of origins) {
      style(layer, '--lx-wallpaper-left', `${-r.left}px`)
      style(layer, '--lx-wallpaper-top', `${-r.top}px`)
    }
    const active = new Set()
    for (const geometry of edges) {
      if (!geometry) continue
      const { target, kind, edge, left, top, w, h, inset, shadow } = geometry
      let layer = edgeShadows.get(target)
      if (!layer) {
        layer = document.createElement('div')
        layer.className = `lx-edge-shadow lx-${kind}-shadow`
        layer.setAttribute('aria-hidden', 'true')
        layer.inert = true
        const ink = document.createElement('div')
        ink.className = 'lx-edge-shadow-ink'
        layer.append(ink)
        document.body.append(layer)
        edgeShadows.set(target, layer)
      }
      active.add(target)
      if (layer.dataset.edge !== edge) layer.dataset.edge = edge
      for (const [key, value] of Object.entries({ left, top, width: w, height: h })) style(layer, key, `${value}px`)
      style(layer.firstElementChild, 'inset', inset)
      style(layer.firstElementChild, 'box-shadow', shadow)
    }
    for (const [target, layer] of edgeShadows) {
      if (!active.has(target)) { layer.remove(); edgeShadows.delete(target) }
    }
  }
  function updateWallpaperLayer(el, settings, global) {
    let layer = layers.get(el)
    if (layer?.parentElement !== el) { layer?.remove(); layer = null }
    if (!layer) {
      layer = document.createElement('div')
      layer.className = 'lx-wallpaper-layer'
      layer.setAttribute('aria-hidden', 'true')
      layer.inert = true
      const img = document.createElement('img')
      img.alt = ''
      img.draggable = false
      img.onerror = () => { layer.hidden = true }
      img.onload = () => { layer.hidden = false }
      layer.append(img)
      el.prepend(layer)
      layers.set(el, layer)
    }
    el.classList.add('lx-wallpaper-surface')
    layer.toggleAttribute('data-global', global)
    const img = layer.firstElementChild, url = '/api/laurel-center/wallpapers/' + settings.image
    if (img.getAttribute('src') !== url) img.src = url
    const { fit } = settings
    const blur = settings.blur + depth * 20
    const opacity = String(settings.opacity / 100 * (1 - depth * 0.35))
    style(img, 'object-fit', fit === 'fill' || fit === 'contain' ? fit : 'cover')
    style(img, 'opacity', opacity)
    style(img, 'filter', `blur(${blur}px)`)
    style(img, '--lx-wallpaper-overscan', `${blur * 3}px`)
    img.hidden = fit === 'tile'
    let extra = layer.querySelector('.lx-wallpaper-extra')
    if (fit === 'contain' || fit === 'tile') {
      if (!extra) {
        extra = document.createElement('div')
        extra.className = 'lx-wallpaper-extra'
        layer.append(extra)
      }
      const extraBlur = fit === 'contain' ? Math.max(20, settings.blur) + depth * 20 : blur
      style(extra, 'background-image', `url("${url}")`)
      style(extra, 'background-position', 'center')
      style(extra, 'background-repeat', fit === 'tile' ? 'repeat' : 'no-repeat')
      style(extra, 'background-size', fit === 'tile' ? 'auto' : 'cover')
      style(extra, 'filter', `blur(${extraBlur}px)`)
      style(extra, 'opacity', opacity)
      style(extra, '--lx-wallpaper-overscan', `${extraBlur * 3}px`)
    } else extra?.remove()
    return layer
  }
  function refresh() {
    if (closed || !wallpaper) return
    const side = document.querySelector('.lx-sidebar-column') || document.querySelector('.lx-sidebar')
    const conversations = document.querySelectorAll('.lx-conversation')
    const global = wallpaper.mode === 'global', active = new Set()
    globalLayers = []
    for (const target of [...(side ? [side] : []), ...conversations]) {
      const settings = wallpaper[global ? 'global' : target === side ? 'sidebar' : 'conversation']
      if (!wallpaper.enabled || !settings.image) continue
      const layer = updateWallpaperLayer(target, settings, global)
      active.add(target)
      if (global) globalLayers.push([target, layer])
    }
    for (const [target, layer] of layers) {
      if (active.has(target)) continue
      layer.remove()
      target.classList.remove('lx-wallpaper-surface')
      layers.delete(target)
    }
    shadowEdges = []
    if (side && shadows.sidebar.strength) shadowEdges.push({ target: side, kind: 'sidebar', edge: shadows.sidebar.direction, settings: shadows.sidebar })
    if (shadows.header.strength) {
      for (const target of document.querySelectorAll('.lx-conversation-header')) {
        shadowEdges.push({ target, owner: target.closest('.lx-conversation'), kind: 'header', edge: 'down', settings: shadows.header })
      }
    }
    const targets = new Set(globalLayers.map(([target]) => target))
    for (const { target, owner } of shadowEdges) {
      targets.add(target)
      if (owner) targets.add(owner)
    }
    if (targets.size) targets.add(document.documentElement)
    for (const el of observed) {
      if (!targets.has(el)) { resize.unobserve(el); observed.delete(el) }
    }
    for (const el of targets) {
      if (!observed.has(el)) { resize.observe(el, { box: 'border-box' }); observed.add(el) }
    }
    if (targets.size || edgeShadows.size) updateGeometry()
  }
  function apply(value = getPreferences()) {
    if (closed) return
    wallpaper = normalizeWallpaper(value.wallpaper)
    shadows = normalizeShadows(value.shadows)
    depth = value.depth / 100 || 0
    const root = document.documentElement
    const { distance, strength } = shadows.composer
    if (strength) style(root, '--lx-shadow-composer', `0 0 ${Math.max(2, distance)}px rgb(0 0 0 / ${strength / 100})`)
    else root.style.removeProperty('--lx-shadow-composer')
    // Keep the glass plugin's sidebar wallpaper state in sync with preferences.
    const current = wallpaper[wallpaper.mode === 'global' ? 'global' : 'sidebar']
    const on = Boolean(wallpaper.enabled && current.image)
    style(root, '--lx-wall-on', on ? '1' : '0')
    root.toggleAttribute('data-lx-wall-on', on)
    style(root, '--lx-wall-blur', `${current.blur || 0}px`)
    style(root, '--lx-wall-opacity', String(current.opacity || 100))
    style(root, '--lx-tint-step', (0.05 * ((current.opacity || 100) / 100)).toFixed(3))
    const enabled = wallpaper.enabled ? 'on' : 'off'
    if (root.dataset.lxWallpaper !== enabled) root.dataset.lxWallpaper = enabled
    refresh()
  }
  function render(sheet){
    const p=getPreferences(),w=normalizeWallpaper(p.wallpaper),s=normalizeShadows(p.shadows)
    sheet.querySelector('#lx-shadow-sidebar-direction').value=s.sidebar.direction
    sheet.querySelector('#lx-wallpaper-enabled').checked=w.enabled
    sheet.querySelector('#lx-wallpaper-mode').value=w.mode
    for(const slot of Object.keys(names)){
      sheet.querySelector(`[data-lx-wallpaper-fit="${slot}"]`).value=w[slot].fit
      sheet.querySelector(`[data-lx-wallpaper-slot="${slot}"]`).hidden=w.mode==='global'?slot!=='global':slot==='global'
      const img=sheet.querySelector(`[data-lx-wallpaper-preview="${slot}"]`)
      img.style.backgroundImage=w[slot].image?`url("/api/laurel-center/wallpapers/${w[slot].image}")`:'none'
      const name=sheet.querySelector(`[data-lx-wallpaper-name="${slot}"]`)
      const text=w[slot].image?'已保存在本机 · '+w[slot].image.slice(0,12):'尚未选择图片'
      if(name.textContent!==text)name.textContent=text
      sheet.querySelector(`[data-lx-wallpaper-clear="${slot}"]`).disabled=!w[slot].image
    }
    for(const el of sheet.querySelectorAll('[data-lx-wallpaper-range],[data-lx-shadow-range]')){
      const slot=el.dataset.lxWallpaperRange||el.dataset.lxShadowRange,key=el.dataset.lxWallpaperKey||el.dataset.lxShadowKey,v=(el.dataset.lxWallpaperRange?w:s)[slot][key]
      el.value=v
      updateUiSettingOutput(el)
    }
  }
  function patchRange(el){const p=getPreferences();if(el.dataset.lxWallpaperRange){const w=normalizeWallpaper(p.wallpaper);w[el.dataset.lxWallpaperRange][el.dataset.lxWallpaperKey]=+el.value;return {wallpaper:w}}if(el.dataset.lxShadowRange){const s=normalizeShadows(p.shadows);s[el.dataset.lxShadowRange][el.dataset.lxShadowKey]=+el.value;return {shadows:s}}return null}
  async function importFile(file){
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>30*1024*1024)throw Error('请选择 30 MB 以内的 PNG、JPEG 或 WebP 图片')
    const bitmap=await createImageBitmap(file)
    let blob
    try {
      if(bitmap.width*bitmap.height>80000000)throw Error('图片尺寸过大，请使用 8000 万像素以内的图片')
      const scale=Math.min(1,2560/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
      blob=await new Promise(r=>canvas.toBlob(r,'image/webp',.88))
      if(!blob||blob.type!=='image/webp'||blob.size>3*1024*1024)throw Error('图片优化后仍超过 3 MB，请换一张较小的图片')
    }finally{bitmap.close()}
    const response=await fetch('/api/laurel-center/wallpapers',{method:'POST',credentials:'same-origin',headers:{'x-laurel-ui':'1','content-type':'image/webp'},body:blob,signal:AbortSignal.timeout(15000)}),body=await response.json()
    if(!response.ok||!body.ok)throw Error(body.error||'图片未能保存')
    return body.image
  }
  function attach(sheet, { stage, feedback, setImporting }) {
    let importing = false
    const updateWallpaper = change => {
      const wallpaper = normalizeWallpaper(getPreferences().wallpaper)
      change(wallpaper)
      stage({ wallpaper })
    }
    async function upload(file, slot) {
      if (!file || importing) return
      importing = true
      setImporting(true)
      feedback('正在导入本机图片…', false)
      try {
        const image = await importFile(file)
        if (!closed && sheet.isConnected) updateWallpaper(w => { w[slot].image = image; w.enabled = true })
      } catch (error) {
        if (sheet.isConnected) feedback('未能导入：' + error.message)
      } finally {
        importing = false
        if (sheet.isConnected) setImporting(false)
      }
    }
    sheet.addEventListener('input', e => {
      const patch = patchRange(e.target)
      if (patch) stage(patch)
    })
    sheet.addEventListener('change',e=>{
      const el = e.target
      if (el.id === 'lx-wallpaper-mode') updateWallpaper(w => { w.mode = el.value })
      if (el.id === 'lx-wallpaper-enabled') updateWallpaper(w => { w.enabled = el.checked })
      if (el.dataset.lxWallpaperFit) updateWallpaper(w => { w[el.dataset.lxWallpaperFit].fit = el.value })
      if (el.id === 'lx-shadow-sidebar-direction') {
        const shadows = normalizeShadows(getPreferences().shadows)
        shadows.sidebar.direction = el.value
        stage({ shadows })
      }
      if (el.dataset.lxWallpaperFile) {
        const file = el.files?.[0]
        el.value = ''
        void upload(file, el.dataset.lxWallpaperFile)
      }
    })
    sheet.addEventListener('click', e => {
      const button = e.target.closest('button')
      if (button?.dataset.lxWallpaperClear && !importing) updateWallpaper(w => { w[button.dataset.lxWallpaperClear].image = '' })
      if (button?.id === 'lx-shadows-reset') stage({ shadows: normalizeShadows() })
    })
  }
  return {
    html, attach, render, apply, refresh,
    dispose() {
      closed = true
      resize.disconnect()
      observed.clear()
      globalLayers = []
      shadowEdges = []
      for (const layer of edgeShadows.values()) layer.remove()
      edgeShadows.clear()
      for (const [target, layer] of layers) {
        layer.remove()
        target.classList.remove('lx-wallpaper-surface')
      }
      layers.clear()
      const root = document.documentElement
      delete root.dataset.lxWallpaper
      root.removeAttribute('data-lx-wall-on')
      for (const key of ['--lx-shadow-composer', '--lx-wall-on', '--lx-wall-blur', '--lx-wall-opacity', '--lx-tint-step']) root.style.removeProperty(key)
    },
  }
}
