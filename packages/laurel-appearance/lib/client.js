/**
 * laurel-appearance · 客户端半边（由 scripts/build-client.mjs 生成，不要直接改这个文件）
 *
 * 改源码请改：
 *   - lib/presentation-model.js
 *   - lib/client/settings.css
 *   - lib/client/wallpaper.mjs
 *   - lib/client/appearance-controls.mjs
 *   - lib/client/settings-window.mjs
 *   - lib/client/center-v06/shell.mjs
 *   - lib/client/library-state.mjs
 *   - lib/client/settings.mjs
 *   - lib/client/appearance-entry.mjs
 * 然后跑 `npm run build`。
 */

window.__ModuleLoader__.load({
  id: "laurel-appearance",
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports

    const CLIENT_BUNDLE_VERSION = "1.0.0"

    /* ===== 以下为内联源码。kit 与插件代码共享同一个作用域， ===== */
    /* ===== 所以 kit 导出的符号在插件代码里可以直接用。      ===== */

    /* ---------- lib/presentation-model.js ---------- */
    /** Shared host/client presentation schema. 0.6 基石 is the only design; older ids migrate to it. */
    const PRESENTATION_THEMES = Object.freeze(['center-v06'])
    const PRESENTATION_DESIGN = 'center-v06'

    /** Images are content addressed local assets, never arbitrary URLs or paths. */
    function normalizeWallpaper(value = {}) {
      const source = value && typeof value === 'object' ? value : {}
      const slot = v => ({ fit:['cover','fill','contain','tile'].includes(v?.fit)?v.fit:'cover', image: typeof v?.image === 'string' && /^[a-f0-9]{64}\.webp$/.test(v.image) ? v.image : '', blur: Number.isFinite(v?.blur) ? Math.max(0,Math.min(40,v.blur)) : 0, opacity: Number.isFinite(v?.opacity) ? Math.max(0,Math.min(100,v.opacity)) : 24 })
      return { enabled:source.enabled === true, mode:source.mode === 'separate' ? 'separate' : 'global', global:slot(source.global), sidebar:slot(source.sidebar), conversation:slot(source.conversation) }
    }
    function normalizeShadows(value = {}) {
      const slot = v => ({ strength:Number.isFinite(v?.strength) ? Math.max(0,Math.min(60,v.strength)) : 0, distance:Number.isFinite(v?.distance) ? Math.max(0,Math.min(32,v.distance)) : 8 })
      return { sidebar:{...slot(value?.sidebar),direction:value?.sidebar?.direction==='right'?'right':'left'}, header:slot(value?.header), composer:slot(value?.composer) }
    }
    function normalizeSidebarStencil(value) {
      const slider = (key, min, max, fallback) =>
        Number.isFinite(value?.[key]) ? Math.max(min, Math.min(max, Math.round(value[key]))) : fallback
      return { style: value?.style === 'character' ? 'character' : 'orbit', opacity: slider('opacity', 0, 100, 60), blur: slider('blur', 0, 32, 0), size: slider('size', 10, 100, 40) }
    }

    // Picker defaults come from the Cornerstone shell and the native DSH conversation surface.

    const DSH_PALETTE_DEFAULTS = Object.freeze({
      light: Object.freeze({
        sidebar: '#ecf1f9', conversation: '#ffffff', workspaceOpen: '#1b2a46', selectedSession: '#202020',
        accent: '#2449e6',
      }),
      dark: Object.freeze({
        sidebar: '#11192b', conversation: '#151517', workspaceOpen: '#1e2e52', selectedSession: '#e8e8e8',
        accent: '#6c92ff',
      }),
    })
    const DSH_ACCENT_GLOW_DEFAULT = 24
    const isHexColor = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
    const boundedNumber = (value, max, fallback = 0) =>
      Number.isFinite(value) ? Math.max(0, Math.min(max, Math.round(value))) : fallback

    function normalizeThemeColors(value) {
      const colors = { light: {}, dark: {} }
      for (const mode of Object.keys(colors)) {
        const palette = value?.[mode]
        for (const key of Object.keys(DSH_PALETTE_DEFAULTS[mode])) {
          const color = palette?.[key]
          if (isHexColor(color)) colors[mode][key] = color.toLowerCase()
        }
        if (!colors[mode].workspaceOpen && isHexColor(palette?.newSession)) {
          colors[mode].workspaceOpen = palette.newSession.toLowerCase()
        }
        if (Number.isFinite(palette?.accentGlow)) colors[mode].accentGlow = Math.max(0, Math.min(100, Math.round(palette.accentGlow)))
      }
      return colors
    }

    function normalizeComposerAppearance(value) {
      const slot = v => ({
        ...(isHexColor(v?.fill) && { fill: v.fill.toLowerCase() }),
        ...(isHexColor(v?.accent) && { accent: v.accent.toLowerCase() }),
        opacity: boundedNumber(v?.opacity, 100, 100),
        blur: boundedNumber(v?.blur, 32),
        glow: boundedNumber(v?.glow, 100),
      })
      return { light: slot(value?.light), dark: slot(value?.dark) }
    }

    const CENTER_STAGE_WIDTH = 1600
    const CENTER_STAGE_HEIGHT = 900

    function normalizeCenterLayout(value) {
      return { edgeRight: boundedNumber(value?.edgeRight, 200, 60), edgeBottom: boundedNumber(value?.edgeBottom, 200, 60) }
    }

    function normalizeDepth(value) {
      return boundedNumber(value, 100)
    }

    function normalizeSidebarRadius(value) {
      return boundedNumber(value, 16)
    }

    const PRESENTATION_DEFAULTS = Object.freeze(normalizePresentationValue())
    function normalizePresentationValue(value = {}) {
      const ids = list => Array.isArray(list) ? [...new Set(list.filter(x => typeof x === 'string' && /^[a-zA-Z0-9._-]{1,100}$/.test(x)))].slice(0, 200) : []
      // Any stored 0.1–0.5 theme id (endfield, wuling, *-v02, particle-v03) reads as 0.6.

      return {
        wallpaper: normalizeWallpaper(value.wallpaper), shadows: normalizeShadows(value.shadows),
        sidebarStencil: normalizeSidebarStencil(value.sidebarStencil), themeColors: normalizeThemeColors(value.themeColors),
        composerAppearance: normalizeComposerAppearance(value.composerAppearance), centerLayout: normalizeCenterLayout(value.centerLayout),
        sidebarRadius: normalizeSidebarRadius(value.sidebarRadius), depth: normalizeDepth(value.depth),
        theme: PRESENTATION_DESIGN, favorites: ids(value.favorites), recent: ids(value.recent).slice(0, 30),
      }
    }

    const LAUREL_STYLE_MAX_LENGTH = 16384
    const LAUREL_STYLE_FORMAT = 'laurel-style'
    const LAUREL_STYLE_PREFIX = 'LAUREL1.'
    const styleObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

    function portableLaurelStyle(value) {
      const { wallpaper, shadows, sidebarStencil, themeColors, composerAppearance, centerLayout, sidebarRadius, depth } = normalizePresentationValue(value)
      const { global, sidebar, conversation, enabled, mode } = wallpaper
      const wallpaperStyle = ({ fit, blur, opacity }) => ({ fit, blur, opacity })
      return {
        themeColors, composerAppearance, shadows, sidebarStencil, centerLayout, sidebarRadius, depth,
        wallpaper: { enabled, mode, global: wallpaperStyle(global), sidebar: wallpaperStyle(sidebar), conversation: wallpaperStyle(conversation) },
      }
    }

    function exportLaurelStyle(value, asCode = false) {
      const preset = { format: LAUREL_STYLE_FORMAT, version: 1, appearance: portableLaurelStyle(value) }
      if (!asCode) return JSON.stringify(preset, null, 2) + '\n'
      return LAUREL_STYLE_PREFIX + btoa(JSON.stringify(preset)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    }

    function importLaurelStyle(text, currentWallpaper) {
      if (text.length > LAUREL_STYLE_MAX_LENGTH) throw Error('样式配置太大')
      let raw = text.trim()
      if (raw.startsWith(LAUREL_STYLE_PREFIX)) {
        const code = raw.slice(LAUREL_STYLE_PREFIX.length)
        if (!/^[A-Za-z0-9_-]+$/.test(code)) throw Error('分享码格式有误')
        try { raw = atob(code.replace(/-/g, '+').replace(/_/g, '/')) }
        catch { throw Error('分享码格式有误') }
      } else if (/^LAUREL\d+\./.test(raw)) {
        throw Error('此 Laurel 样式版本暂不支持')
      }
      let preset
      try { preset = JSON.parse(raw) }
      catch { throw Error('无法读取样式，请粘贴完整分享码或选择 Laurel 配置文件') }
      if (preset?.format !== LAUREL_STYLE_FORMAT) throw Error('这不是 Laurel 样式配置')
      if (preset.version !== 1) throw Error('此 Laurel 样式版本暂不支持')
      const style = preset.appearance
      const groups = ['themeColors', 'composerAppearance', 'shadows', 'sidebarStencil', 'centerLayout', 'wallpaper']
      if (!styleObject(style) || groups.some(key => !styleObject(style[key])) ||
          !Number.isFinite(style.sidebarRadius) || !Number.isFinite(style.depth)) {
        throw Error('样式配置缺少必要设置，请重新导出')
      }
      const patch = portableLaurelStyle(style)
      const local = normalizeWallpaper(currentWallpaper)
      for (const slot of ['global', 'sidebar', 'conversation']) patch.wallpaper[slot].image = local[slot].image
      return patch
    }


    /* ---------- lib/client/settings.css ---------- */
    const LAUREL_SETTINGS_CSS = "/* Unified UI settings, wallpaper and edge shadows. */\n.lx-settings{color:var(--lx-text);background:var(--lx-surface);border:1px solid var(--lx-line);padding:0;width:min(540px,calc(100vw - 32px));max-width:none;max-height:calc(100dvh - 32px);border-radius:0;font:inherit;box-shadow:0 18px 70px #0005;overflow:hidden}\n\n.lx-settings::backdrop{background:#0006}\n\n.lx-header{padding:20px 24px;display:flex;gap:16px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--lx-line)}\n\n.lx-header h2{font-size:20px;font-weight:650;line-height:1.4;margin:0}\n\n.lx-settings button,.lx-settings select{font:inherit;color:var(--lx-text);background:transparent;border:1px solid var(--lx-line);border-radius:2px;padding:8px 12px;cursor:pointer;min-height:38px}\n\n.lx-settings button:hover{background:var(--lx-plate)}\n.lx-settings button:disabled{cursor:not-allowed;opacity:.45}\n.lx-settings button:focus-visible,.lx-settings input:focus-visible,.lx-settings select:focus-visible,.lx-settings textarea:focus-visible{outline:2px solid var(--lx-accent);outline-offset:2px}\n\n.lx-nav{display:flex;padding:0 20px;border-bottom:1px solid var(--lx-line);gap:4px}\n.lx-nav button{border:0;border-bottom:3px solid transparent;padding:13px 10px;flex:1;white-space:nowrap}\n.lx-nav [aria-current=page]{border-bottom-color:var(--lx-accent);font-weight:650}\n\n.lx-body{padding:22px 24px;max-height:calc(100dvh - 240px);overflow:auto;overscroll-behavior:contain}\n.lx-body h3{margin:0;font-size:18px}\n.lx-body p{font-size:12px;line-height:1.7;color:var(--lx-muted);margin:8px 0 15px}\n.lx-body fieldset{border:1px solid var(--lx-line);padding:14px 16px;margin:18px 0 0;min-width:0}\n.lx-body legend{padding:0 8px;font-size:12px;font-weight:650}\n\n.lx-body label{display:flex;align-items:center;gap:12px;justify-content:space-between;padding:10px 0;font-size:13px}\n.lx-body label>select{max-width:55%}\n.lx-body input[type=checkbox]{width:18px;height:18px;accent-color:var(--lx-accent)}\n.lx-body input[type=range]{min-width:0;max-width:50%;flex:1;accent-color:var(--lx-accent)}\n.lx-body input[type=color]{flex:1;min-width:0;max-width:42%;height:26px;border:1px solid var(--lx-line);padding:0 3px;background:transparent;cursor:pointer}\n.lx-body output{font-size:12px;min-width:42px;text-align:right;font-variant-numeric:tabular-nums}\n.lx-body input[type=color]+output{min-width:60px}\n.lx-body .lx-mode{margin:0 0 16px;padding-bottom:8px;border-bottom:1px solid var(--lx-line)}\n.lx-body .lx-mode label{padding:0}\n.lx-body .lx-mode p{margin:5px 0 0}\n.lx-body [data-lx-page] > button{margin-top:12px}\n\n.lx-choice-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}\n\n.lx-foot{padding:14px 24px;display:flex;gap:16px;justify-content:space-between;align-items:center;border-top:1px solid var(--lx-line)}\n.lx-foot .lx-actions{flex-shrink:0}\n.lx-settings [data-lx-save]{background:var(--lx-plate);font-weight:650}\n#lx-feedback{font-size:12px;line-height:1.5;overflow-wrap:anywhere}\n#lx-feedback[data-error=true]{color:#bd5b4d}\n.lx-actions{display:flex;flex-wrap:wrap;gap:10px}\n.lx-share-text{display:block;box-sizing:border-box;width:100%;margin:0 0 10px;padding:8px;color:var(--lx-text);background:var(--lx-bg);border:1px solid var(--lx-line);font:inherit;resize:vertical;overflow-wrap:anywhere}\n.lx-share-text[readonly]{margin:10px 0 0}\n#lx-modules{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n#lx-modules button{text-align:left}\n#lx-diagnostics{display:grid;grid-template-columns:100px 1fr;gap:12px;font-size:13px;overflow-wrap:anywhere}\n#lx-diagnostics dd{margin:0}\n\n@media(max-width:520px){.lx-settings{width:calc(100vw - 16px);max-height:calc(100dvh - 16px)}.lx-header,.lx-body,.lx-foot{padding:16px}.lx-nav{padding:0 6px;gap:0}.lx-nav button{font-size:12px;padding:12px 4px}.lx-choice-grid,#lx-modules{grid-template-columns:1fr}.lx-body{max-height:calc(100dvh - 220px)}}\n\n/* The restored controls scroll inside the sheet; actions stay within the window. */\n.lx-settings[open]{display:flex;flex-direction:column}\n\n.lx-header,.lx-nav,.lx-foot{flex-shrink:0}\n\n.lx-body{flex:1 1 auto;min-height:0;max-height:none}\n\n/* The isolated negative layer is above its parent's paint and below all content.\n   Global images share viewport coordinates; separate images crop to each region. */\n:root .lx-wallpaper-surface{isolation:isolate;position:relative;background-image:none!important}\n\n.lx-wallpaper-layer{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden;border-radius:inherit;contain:strict}\n\n.lx-wallpaper-layer img{position:absolute;max-width:none!important;object-fit:cover;pointer-events:none;user-select:none}\n\n.lx-wallpaper-layer[data-global]{\n  --lx-wallpaper-width:100vw;\n  --lx-wallpaper-height:100vh;\n}\n\n.lx-wallpaper-layer > :is(img,.lx-wallpaper-extra){\n  width:calc(var(--lx-wallpaper-width,100%) + 2 * var(--lx-wallpaper-overscan));\n  height:calc(var(--lx-wallpaper-height,100%) + 2 * var(--lx-wallpaper-overscan));\n  left:calc(0px - var(--lx-wallpaper-overscan));\n  top:calc(0px - var(--lx-wallpaper-overscan));\n}\n\n.lx-wallpaper-layer[data-global] > :is(img,.lx-wallpaper-extra){\n  left:calc(var(--lx-wallpaper-left,0px) - var(--lx-wallpaper-overscan));\n  top:calc(var(--lx-wallpaper-top,0px) - var(--lx-wallpaper-overscan));\n}\n\n:root[data-lx-wallpaper=on] .lx-wallpaper-surface :is(.lx-sidebar,.lsf-sidebar,.lsf-conversation,[data-conversation-content],[data-conversation-content]>*,[class*=\"_frame\"]){background:transparent!important}\n\n:root .lx-wallpaper-surface .lx-conversation-header{background:color-mix(in srgb,var(--lx-bg) 88%,transparent)!important}\n\n:root[data-lx-wallpaper=on] .lsf-paper-fibre{display:none}\n\n.lx-wallpaper-preview{height:88px;background-color:var(--lx-bg);background-position:center;background-size:cover;border:1px solid var(--lx-line);margin:6px 0}\n\n.lx-body .lx-file-button{display:inline-flex;justify-content:center;min-height:38px;box-sizing:border-box;border:1px solid var(--lx-line);padding:8px 12px;cursor:pointer;position:relative}\n\n.lx-file-button input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}\n\n.lx-file-button:focus-within{outline:2px solid var(--lx-accent);outline-offset:2px}\n\n.lx-body [hidden]{display:none!important}\n\n/* The same settings sheet can become a modeless live adjustment window. */\n.lx-window-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px}\n\n.lx-window-actions [hidden]{display:none!important}\n\n.lx-settings[data-floating=true]{position:fixed;margin:0;box-sizing:border-box;z-index:1000001;max-height:calc(100dvh - 16px);min-width:0;min-height:0}\n\n.lx-settings[data-floating=true] .lx-header{padding:12px 16px;gap:8px;cursor:move;touch-action:none;user-select:none;flex-wrap:wrap}\n\n.lx-settings[data-floating=true] .lx-header h2{font-size:18px;margin-top:2px}\n\n.lx-settings[data-floating=true] .lx-header:focus-visible{outline:2px solid var(--lx-accent);outline-offset:-3px}\n\n.lx-settings[data-floating=true] .lx-window-actions button{padding:6px 8px;font-size:12px;min-height:34px}\n\n.lx-settings[data-floating=true] .lx-nav{padding:0 6px;gap:0}\n\n.lx-settings[data-floating=true] .lx-nav button{padding:9px 4px;font-size:12px}\n\n.lx-settings[data-floating=true] .lx-body{padding:16px;max-height:none}\n\n.lx-settings[data-floating=true] .lx-body fieldset{padding:10px}\n\n.lx-settings[data-floating=true] .lx-body label{gap:8px}\n\n.lx-settings[data-floating=true] .lx-choice-grid{grid-template-columns:1fr}\n\n.lx-settings[data-floating=true] .lx-foot{padding:10px 16px}\n\n.lx-settings[data-manipulating=true]{user-select:none}\n\n.lx-resize-grip{display:none;position:absolute;z-index:3;touch-action:none}\n\n.lx-settings[data-floating=true] .lx-resize-grip{display:block}\n\n.lx-resize-grip[data-lx-resize=n],.lx-resize-grip[data-lx-resize=s]{left:12px;right:12px;height:7px;cursor:ns-resize}\n\n.lx-resize-grip[data-lx-resize=n]{top:0}\n.lx-resize-grip[data-lx-resize=s]{bottom:0}\n\n.lx-resize-grip[data-lx-resize=e],.lx-resize-grip[data-lx-resize=w]{top:12px;bottom:12px;width:7px;cursor:ew-resize}\n\n.lx-resize-grip[data-lx-resize=e]{right:0}\n.lx-resize-grip[data-lx-resize=w]{left:0}\n\n.lx-resize-grip:is([data-lx-resize=ne],[data-lx-resize=nw],[data-lx-resize=se],[data-lx-resize=sw]){width:13px;height:13px}\n\n.lx-resize-grip[data-lx-resize=ne]{top:0;right:0;cursor:nesw-resize}\n.lx-resize-grip[data-lx-resize=nw]{top:0;left:0;cursor:nwse-resize}\n\n.lx-resize-grip[data-lx-resize=se]{bottom:0;right:0;cursor:nwse-resize;border-right:2px solid var(--lx-muted);border-bottom:2px solid var(--lx-muted)}\n.lx-resize-grip[data-lx-resize=sw]{bottom:0;left:0;cursor:nesw-resize}\n\n.lx-wallpaper-layer img{z-index:1}\n.lx-wallpaper-extra{position:absolute;pointer-events:none;z-index:0}\n\n.lx-wallpaper-layer [hidden]{display:none!important}\n\n/* rc.5 sticky composer paint otherwise covers the wallpaper with a black band. */\n:root[data-lx-wallpaper=on] .lx-wallpaper-surface [class*=\"_composerSeat\"]{background:transparent!important}\n\n/* Windows native option popups need an explicit paired foreground and fill. */\n.lx-settings select option{color:var(--lx-text);background:var(--lx-surface)}\n\n/* Clip each shadow to its designated edge; oversized ink has no visible side caps. */\n.lx-edge-shadow{position:fixed;z-index:8;pointer-events:none;user-select:none;contain:strict;overflow:hidden}\n\n.lx-edge-shadow-ink{position:absolute;pointer-events:none}\n\n:root[data-laurel-shell=\"cornerstone\"] [data-composer-card]{\n  background-color:color-mix(in srgb,var(--cs-composer-fill,var(--cs-composer-default-fill,var(--dsw-specific-input-major))) var(--cs-composer-opacity,100%),transparent);\n  backdrop-filter:var(--cs-composer-filter,none);\n  box-shadow:inset 0 0 0 1px var(--cs-composer-accent,var(--lx-line)),var(--cs-composer-glow,0 0 transparent),var(--lx-shadow-composer,0 0 transparent);\n}\n\n"


    /* ---------- lib/client/wallpaper.mjs ---------- */
    /** Wallpaper lives below content; blur/opacity never touch text or controls. */
    function shadowControls(slot, label) {
      return `<div class="lx-shadow-row">
        ${slot === 'sidebar' ? '<label>阴影方向<select id="lx-shadow-sidebar-direction" aria-label="侧栏阴影方向"><option value="left">向左 · 侧栏一侧</option><option value="right">向右 · 会话一侧</option></select></label>' : ''}
        ${[['strength','阴影强度',60,'%'],['distance','阴影距离',32,' px']].map(([key, text, max, unit]) => `<label>${text}<input type="range" min="0" max="${max}" data-lx-shadow-range="${slot}" data-lx-shadow-key="${key}" aria-label="${label}${text}"><output data-unit="${unit}"></output></label>`).join('')}
      </div>`
    }

    function createLaurelWallpaper({ getPreferences }) {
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


    /* ---------- lib/client/appearance-controls.mjs ---------- */
    const appearanceColors = {
      sidebar: '侧栏底色', conversation: '会话区底色', workspaceOpen: '工作区 / 新会话底色',
      selectedSession: '选中会话底色', accent: '侧栏强调色',
    }

    function appearanceRange(id, label, group, key, max, unit = '%', min = 0) {
      return `<label for="${id}">${label}<input id="${id}" type="range" min="${min}" max="${max}"
        data-appearance-group="${group}" data-appearance-key="${key}"><output for="${id}" data-unit="${unit}"></output></label>`
    }

    function appearanceColor(id, label, group, key) {
      return `<label for="${id}">${label}<input id="${id}" type="color" data-appearance-group="${group}"
        data-appearance-key="${key}"><output for="${id}"></output></label>`
    }

    function appearanceSections(showCenter = true) {
      return `<section data-lx-page="appearance">
        <h3 tabindex="-1">主题与侧栏</h3>
        <fieldset><legend>主题配色</legend>
          ${Object.entries(appearanceColors).map(([key, label]) => appearanceColor(`palette-${key}`, label, 'themeColors', key)).join('')}
          ${appearanceRange('palette-accent-glow', '侧栏发光强度', 'themeColors', 'accentGlow', 100)}
          <button type="button" data-lx-reset-mode="themeColors">恢复本模式默认配色</button>
        </fieldset>
        <fieldset><legend>侧栏形状</legend>
          ${appearanceRange('sidebar-radius', '圆角幅度', 'sidebarRadius', '', 16, ' px')}
          <p>同时调整新会话、展开的工作区和选中会话。</p>
        </fieldset>
        <fieldset><legend>背景景深</legend>
          ${appearanceRange('ui-depth', '景深程度', 'depth', '', 100)}
          <p>同时淡化、模糊壁纸和侧栏印纹。</p>
        </fieldset>
        <fieldset><legend>侧栏印纹</legend>
          <label for="stencil-style">样式<select id="stencil-style" data-appearance-group="sidebarStencil" data-appearance-key="style">
            <option value="character">角色印纹</option><option value="orbit">星轨印纹</option></select></label>
          ${appearanceRange('stencil-opacity', '透明度', 'sidebarStencil', 'opacity', 100)}
          ${appearanceRange('stencil-blur', '模糊度', 'sidebarStencil', 'blur', 32, ' px')}
          ${appearanceRange('stencil-size', '大小', 'sidebarStencil', 'size', 100, '%', 10)}
        </fieldset>
        ${showCenter ? `<fieldset><legend>控制中心版式</legend>
          ${appearanceRange('center-edge-right', '右边界渐隐', 'centerLayout', 'edgeRight', 200, ' px')}
          ${appearanceRange('center-edge-bottom', '底部渐隐', 'centerLayout', 'edgeBottom', 200, ' px')}
        </fieldset>` : ''}
      </section><section data-lx-page="composer" hidden>
        <h3 tabindex="-1">消息输入框</h3>
        <fieldset><legend>底色与模糊</legend>
          ${appearanceColor('composer-fill', '内部颜色', 'composerAppearance', 'fill')}
          ${appearanceRange('composer-opacity', '背景不透明度', 'composerAppearance', 'opacity', 100)}
          ${appearanceRange('composer-blur', '背景模糊度', 'composerAppearance', 'blur', 32, ' px')}
          <p>调低背景不透明度即可看到模糊。文字和按钮保持清晰。</p>
        </fieldset>
        <fieldset><legend>描边与发光</legend>
          ${appearanceColor('composer-accent', '输入框强调色', 'composerAppearance', 'accent')}
          ${appearanceRange('composer-glow', '外发光强度', 'composerAppearance', 'glow', 100)}
          <button type="button" data-lx-reset-mode="composerAppearance">恢复本模式输入框配色与效果</button>
        </fieldset>
        <fieldset><legend>整框阴影</legend>
          ${shadowControls('composer', '消息输入框')}
        </fieldset>
      </section>`
    }

    function appearanceModeScoped(group) {
      return group === 'themeColors' || group === 'composerAppearance'
    }

    function renderAppearanceControls(sheet, preferences, mode, hostMode) {
      sheet.querySelector('#palette-mode').value = mode
      const hint = mode === hostMode
        ? '日间和夜间分别保存。' : '所选模式将在 DSH 切换到该模式时显示。'
      const hintNode = sheet.querySelector('#palette-hint')
      if (hintNode.textContent !== hint) hintNode.textContent = hint
      const colors = preferences.themeColors[mode]
      const suggested = {
        themeColors: { ...DSH_PALETTE_DEFAULTS[mode], accentGlow: DSH_ACCENT_GLOW_DEFAULT },
        composerAppearance: { fill: mode === 'dark' ? '#2c2c2e' : '#ffffff', accent: colors.accent || DSH_PALETTE_DEFAULTS[mode].accent },
      }
      for (const el of sheet.querySelectorAll('[data-appearance-group]')) {
        const { appearanceGroup: group, appearanceKey: key } = el.dataset
        const source = appearanceModeScoped(group) ? preferences[group][mode] : preferences[group]
        const value = key ? source[key] ?? suggested[group]?.[key] : source
        if (el.type === 'checkbox') el.checked = value
        else el.value = value
        updateUiSettingOutput(el)
      }
    }

    function updateUiSettingOutput(el) {
      const output = el.nextElementSibling
      if (output?.tagName !== 'OUTPUT') return
      const value = el.value.toUpperCase() + (output.dataset.unit || '')
      if (output.value !== value) output.value = value
      if (el.type === 'range' && el.getAttribute('aria-valuetext') !== value) el.setAttribute('aria-valuetext', value)
    }


    /* ---------- lib/client/settings-window.mjs ---------- */
    /** One settings surface: modal for focus, non-modal for adjusting the real host. */
    function createSettingsWindow(sheet, state, onClose, onFloating) {
      const head=sheet.querySelector('.lx-header'),toggle=sheet.querySelector('[data-lx-window-toggle]'),reset=sheet.querySelector('[data-lx-window-reset]')
      let internalCloses=0,gesture,disposed=false
      const grips=[]
      const limits=()=>({width:Math.max(1,innerWidth-16),height:Math.max(1,innerHeight-16)})
      const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
      function fit(rect){
        const max=limits(),width=clamp(rect.width,Math.min(340,max.width),max.width),height=clamp(rect.height,Math.min(280,max.height),max.height)
        return {left:clamp(rect.left,8,Math.max(8,innerWidth-width-8)),top:clamp(rect.top,8,Math.max(8,innerHeight-height-8)),width,height}
      }
      function place(rect){
        const r=fit(rect);state.rect=r
        for(const [k,v]of Object.entries(r))sheet.style[k]=v+'px'
      }
      function defaults(){const max=limits();return {width:Math.min(440,max.width),height:Math.min(740,max.height),left:innerWidth-Math.min(440,max.width)-20,top:Math.min(64,Math.max(8,(innerHeight-Math.min(740,max.height))/2))}}
      function paint(){
        sheet.dataset.floating=String(state.floating)
        sheet.setAttribute('aria-modal',String(!state.floating))
        toggle.textContent=state.floating?'居中显示':'悬浮调整';toggle.setAttribute('aria-pressed',String(state.floating))
        toggle.title=state.floating?'返回居中设置窗口':'移开设置窗口，直接预览 DSH；拖动标题栏、拉伸边缘调整窗口'
        reset.hidden=!state.floating;head.tabIndex=state.floating?0:-1
        head.setAttribute('aria-label',state.floating?'Laurel 设置标题栏，拖动或用方向键移动':'Laurel 设置')
        if(state.floating)place(state.rect||defaults());else for(const k of ['left','top','width','height'])sheet.style.removeProperty(k)
      }
      function finish(){gesture=undefined;delete sheet.dataset.manipulating}
      function setFloating(value){
        if(disposed||value===state.floating)return
        finish();const focus=sheet.contains(document.activeElement)?document.activeElement:null
        internalCloses++;sheet.close();state.floating=value;paint()
        if(value){sheet.show();onFloating()}else sheet.showModal()
        focus?.focus({preventScroll:true})
      }
      const closed=()=>{if(internalCloses){internalCloses--;return}dispose();onClose()}
      function down(e){
        if(!state.floating||e.button!==0)return
        const edge=e.target.closest('[data-lx-resize]')?.dataset.lxResize
        if(!edge&&(!head.contains(e.target)||e.target.closest('button,input,select,a')))return
        const r=sheet.getBoundingClientRect();gesture={id:e.pointerId,x:e.clientX,y:e.clientY,edge,rect:{left:r.left,top:r.top,width:r.width,height:r.height}}
        sheet.setPointerCapture(e.pointerId);sheet.dataset.manipulating='true';e.preventDefault()
      }
      function move(e){
        if(!gesture||gesture.id!==e.pointerId)return
        const {x,y,edge,rect:r}=gesture,dx=e.clientX-x,dy=e.clientY-y,next={...r},max=limits()
        if(!edge){next.left+=dx;next.top+=dy}
        else {
          if(edge.includes('e'))next.width=clamp(r.width+dx,Math.min(340,max.width),innerWidth-r.left-8)
          if(edge.includes('s'))next.height=clamp(r.height+dy,Math.min(280,max.height),innerHeight-r.top-8)
          if(edge.includes('w')){next.width=clamp(r.width-dx,Math.min(340,max.width),r.left+r.width-8);next.left=r.left+r.width-next.width}
          if(edge.includes('n')){next.height=clamp(r.height-dy,Math.min(280,max.height),r.top+r.height-8);next.top=r.top+r.height-next.height}
        }
        place(next)
      }
      function key(e){
        if(!state.floating)return
        if(e.key==='Escape'){
          e.preventDefault()
          if(typeof sheet.requestClose==='function')sheet.requestClose()
          else if(sheet.dispatchEvent(new Event('cancel',{cancelable:true})))sheet.close()
          return
        }
        const resize=e.target.dataset.lxResize==='se'
        if((e.target!==head&&!resize)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
        e.preventDefault();const r={...state.rect},n=e.shiftKey?24:8,horizontal=['ArrowLeft','ArrowRight'].includes(e.key),delta=['ArrowLeft','ArrowUp'].includes(e.key)?-n:n
        r[resize?(horizontal?'width':'height'):(horizontal?'left':'top')]+=delta;place(r)
      }
      function resize(){if(state.floating)place(state.rect||defaults())}
      const click=e=>{if(e.target.closest('[data-lx-window-toggle]'))setFloating(!state.floating);if(e.target.closest('[data-lx-window-reset]'))place(defaults())}
      for(const edge of ['n','e','s','w','ne','nw','se','sw']){
        const grip=document.createElement('span');grip.dataset.lxResize=edge;grip.className='lx-resize-grip'
        if(edge==='se'){grip.tabIndex=0;grip.setAttribute('role','button');grip.setAttribute('aria-label','调整悬浮窗大小，使用方向键')}else grip.setAttribute('aria-hidden','true')
        sheet.append(grip);grips.push(grip)
      }
      sheet.addEventListener('click',click);sheet.addEventListener('pointerdown',down);sheet.addEventListener('pointermove',move)
      sheet.addEventListener('pointerup',finish);sheet.addEventListener('pointercancel',finish);sheet.addEventListener('lostpointercapture',finish)
      sheet.addEventListener('keydown',key);sheet.addEventListener('close',closed);window.addEventListener('resize',resize)
      function dispose(){
        if(disposed)return;disposed=true;finish();window.removeEventListener('resize',resize)
        sheet.removeEventListener('click',click);sheet.removeEventListener('pointerdown',down);sheet.removeEventListener('pointermove',move)
        sheet.removeEventListener('pointerup',finish);sheet.removeEventListener('pointercancel',finish);sheet.removeEventListener('lostpointercapture',finish)
        sheet.removeEventListener('keydown',key);sheet.removeEventListener('close',closed);grips.forEach(g=>g.remove())
      }
      paint()
      return {show(){if(state.floating){sheet.show();onFloating()}else sheet.showModal()},dispose}
    }


    /* ---------- lib/client/center-v06/shell.mjs ---------- */
    // The Cornerstone palette paints existing host surfaces. Layout and input stay with DSH.

    const CENTER_V06_SHELL_CSS = `
    html[data-laurel-shell="cornerstone"] {
      --cs-sidebar: ${DSH_PALETTE_DEFAULTS.light.sidebar};
      --cs-ink: #14203c;
      --cs-muted: #465a7a;
      --cs-line: #b3c2dc;
      --cs-accent: ${DSH_PALETTE_DEFAULTS.light.accent};
      --cs-accent-glow-strength: ${DSH_ACCENT_GLOW_DEFAULT}%;
      --cs-accent-glow: color-mix(in srgb, var(--cs-accent) var(--cs-accent-glow-strength), transparent);
      /* Cast a soft halo around the row and a stronger one from its left marker. */
      --cs-accent-halo: 0 0 9px color-mix(in srgb, var(--cs-accent-glow) 45%, transparent),
        -3px 0 8px -1px var(--cs-accent-glow);
      --cs-selection: #dce6f6;
      --cs-selected-session: ${DSH_PALETTE_DEFAULTS.light.selectedSession};
      --cs-selected-session-ink: #ffffff;
      --cs-sidebar-radius: 0px;
      --cs-action: #16254b;
      --cs-action-ink: #f7faff;
      --cs-workspace-open: ${DSH_PALETTE_DEFAULTS.light.workspaceOpen};
      --cs-workspace-open-ink: var(--cs-action-ink);
      --cs-workspace-open-icon: #a3c1ff;
      --cs-tree-branch: #9bafce;
      --cs-tree-node: #455d8c;
      --cs-banner: #17243d;
      --cs-banner-edge: #c5d2f3;
      --cs-dialog: #f7faff;
      --lx-bg: var(--cs-sidebar);
      --lx-surface: var(--cs-dialog);
      --lx-plate: var(--cs-selection);
      --lx-text: var(--cs-ink);
      --lx-muted: var(--cs-muted);
      --lx-line: var(--cs-line);
      --lx-accent: var(--cs-accent);
    }
    html[data-laurel-shell="cornerstone"]:has(body[data-ds-dark-theme]) {
      --cs-sidebar: ${DSH_PALETTE_DEFAULTS.dark.sidebar};
      --cs-ink: #f3f7ff;
      --cs-muted: #a7b8d6;
      --cs-line: #34476c;
      --cs-accent: ${DSH_PALETTE_DEFAULTS.dark.accent};
      --cs-selection: #1e2e52;
      --cs-selected-session: ${DSH_PALETTE_DEFAULTS.dark.selectedSession};
      --cs-selected-session-ink: #151515;
      --cs-action: #202e50;
      --cs-action-ink: #f6faff;
      --cs-workspace-open: ${DSH_PALETTE_DEFAULTS.dark.workspaceOpen};
      --cs-tree-branch: color-mix(in srgb, var(--cs-line) 65%, var(--cs-muted));
      --cs-tree-node: #bfd1ec;
      --cs-banner: #101727;
      --cs-banner-edge: #516db4;
      --cs-dialog: #151f35;
    }
    html[data-laurel-shell="cornerstone"] :not([data-sidebar-drawer]) > .lx-sidebar-column {
      position: relative;
    }
    html[data-laurel-shell="cornerstone"] .lx-sidebar-column {
      background-color: var(--cs-sidebar) !important;
      border-right-color: transparent;
      --dsw-alias-label-primary: var(--cs-ink);
      --dsw-alias-label-secondary: var(--cs-muted);
      --dsw-alias-label-tertiary: var(--cs-muted);
      --dsw-specific-sidebar-fill: var(--cs-sidebar);
      --dsw-alias-interactive-bg-hover: var(--cs-selection);
      --dsw-alias-state-business-primary: var(--cs-accent);
    }
    html[data-laurel-shell="cornerstone"] .lx-sidebar-column > [data-slot="sidebar"] > :first-child {
      position: relative;
      z-index: 2;
      background: transparent !important;
      color: var(--cs-ink);
    }
    html[data-laurel-shell="cornerstone"] .lx-sidebar-stencil {
      position: absolute;
      inset: 0;
      z-index: 1;
      overflow: hidden;
      /* The stencil is sized by its inset and never participates in host layout. */
      contain: strict;
      container-type: size;
      pointer-events: none;
    }
    html[data-laurel-shell="cornerstone"] .lx-sidebar-stencil img {
      --stencil-width: calc(max(100cqw, 100cqh * var(--stencil-ratio)) * var(--stencil-scale));
      position: absolute;
      bottom: var(--stencil-inset, 0px);
      right: min(0px, calc((100cqw - var(--stencil-width)) / 2));
      width: var(--stencil-width);
      max-width: none;
      height: auto;
      aspect-ratio: var(--stencil-ratio);
      mask-image: linear-gradient(#000 calc(100% - var(--stencil-inset, 0px)), transparent);
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar"] [class*="_logoRow"] {
      background: transparent;
      box-shadow: none;
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar.session.action"] > button {
      background: var(--cs-workspace-open);
      color: var(--cs-workspace-open-ink);
      border: 1px solid var(--cs-accent);
      border-radius: var(--cs-sidebar-radius);
      box-shadow: var(--cs-accent-halo);

      &:hover {
        background: color-mix(in srgb, var(--cs-workspace-open) 90%, var(--cs-workspace-open-ink));
      }
      &:focus-visible {
        outline: 2px solid var(--cs-accent);
        outline-offset: 2px;
      }
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar.session.action"] > button:has([class*="_newSessionLabel"][class*="_wide"]) {
      font-weight: 600;

      [class*="_newSessionShortcut"] kbd {
        color: var(--cs-workspace-open-ink);
      }
    }
    html[data-laurel-shell="cornerstone"] [class*="_collapsed"] [data-slot="sidebar.session.action"] > button {
      background: transparent;
      color: var(--cs-ink);
      border: 0;
      box-shadow: none;

      &:hover {
        background: var(--cs-selection);
      }
      &:focus-visible {
        outline-offset: -2px;
      }
    }
    html[data-laurel-shell="cornerstone"][data-windows-titlebar] [class*="_collapsed"] [data-slot="sidebar.session.action"] > button {
      color: var(--cs-title-ink, var(--dsw-alias-label-primary));
      border-radius: var(--dsw-radius-sm);

      &:hover {
        background: var(--dsw-alias-interactive-bg-hover);
      }
    }
    html[data-laurel-shell="cornerstone"][data-windows-titlebar] [data-sidebar-toggle] {
      color: var(--cs-title-ink, var(--dsw-alias-label-secondary));
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar"] nav [class*="_panelEntryWide"] {
      border-bottom: 1px solid transparent;
    }
    html[data-laurel-shell="cornerstone"] [data-sidebar-workspace-header] {
      background: transparent;
      border-radius: 0;
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar"] [role="treeitem"][aria-selected="true"]:not([data-row-key^="session:"]) {
      background-color: var(--cs-selection) !important;
      box-shadow: inset 3px 0 var(--cs-accent), var(--cs-accent-halo);
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar.workspaces"] [data-row-key^="workspace:"][aria-expanded="true"] {
      background-color: var(--cs-workspace-open);
      color: var(--cs-workspace-open-ink);
      border-radius: var(--cs-sidebar-radius);
      box-shadow: inset 6px 0 var(--cs-accent), var(--cs-accent-halo);
      --dsw-alias-label-primary: var(--cs-workspace-open-ink);
      --dsw-alias-label-secondary: var(--cs-workspace-open-ink);
      --dsw-alias-label-tertiary: var(--cs-workspace-open-ink);
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar.workspaces"] [data-row-key^="workspace:"][aria-expanded="true"] > :is([class*="_folder"], [class*="_chevron"]) {
      color: var(--cs-workspace-open-icon);
    }
    /* Each row wrapper spans the native 2 px gap so the rail stays continuous. */
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar.workspaces"] [role="tree"] > :has([data-row-key^="workspace:"][aria-expanded="true"]) > :has(> [data-row-key^="session:"]) {
      position: relative;

      &::before, &::after {
        content: "";
        position: absolute;
        inset-inline-start: 13px;
        pointer-events: none;
        z-index: 1;
      }
      &::before {
        inset-block: -2px 0;
        border-inline-start: 1px solid var(--cs-tree-branch);
      }
      &:nth-last-child(1 of :has(> [data-row-key^="session:"]))::before {
        inset-block-end: calc(50% - 10px);
      }
      &::after {
        inset-block-start: 50%;
        inline-size: 9px;
        border-block-start: 1px solid var(--cs-tree-branch);
      }
      &:has(> [data-row-key^="session:"][aria-selected="true"])::after {
        inset-inline-start: 10px;
        inset-block-start: calc(50% - 3px);
        inline-size: 7px;
        block-size: 7px;
        box-sizing: border-box;
        border: 1px solid var(--cs-tree-node);
        background: var(--cs-sidebar);
        box-shadow: 0 0 7px 1px var(--cs-accent-glow);
        transform: rotate(45deg);
      }
      &:has(> [data-row-key^="session:"] svg[data-state="ongoing"])::after {
        inset-inline-start: 7px;
        inset-block-start: calc(50% - 7px);
        inline-size: 14px;
        block-size: 14px;
        box-sizing: border-box;
        border: 2px solid var(--cs-ink);
        border-inline-end-color: transparent;
        border-radius: 50%;
        background: radial-gradient(circle, var(--cs-ink) 1.25px, transparent 1.5px), var(--cs-sidebar);
        box-shadow: none;
        transform: none;
        animation: laurel-session-spin 1.1s linear infinite;

        @media (prefers-reduced-motion: reduce) {
          animation: none;
        }
      }
      > [data-row-key^="session:"] svg[data-state="ongoing"] {
        visibility: hidden;
      }
    }
    @keyframes laurel-session-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar"] [data-row-key^="session:"][aria-selected="true"] {
      background-color: transparent !important;
      position: relative;
      isolation: isolate;
      border-radius: var(--cs-sidebar-radius);
      color: var(--cs-selected-session-ink);
      --dsw-alias-label-primary: var(--cs-selected-session-ink);
      --dsw-alias-label-secondary: var(--cs-selected-session-ink);
      --dsw-alias-label-tertiary: var(--cs-selected-session-ink);

      /* Paint the plate independently of the tree gutter and native row controls. */
      &::before {
        content: "";
        position: absolute;
        inset: 0 0 0 25px;
        z-index: -1;
        background: var(--cs-selected-session);
        border-radius: inherit;
        pointer-events: none;
      }
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar"] [class*="_scrollFade"] {
      background: none;
    }
    html[data-laurel-shell="cornerstone"] [data-slot="sidebar"] [class*="_footArea"] {
      background: transparent;
      box-shadow: none;
    }
    html[data-laurel-shell="cornerstone"] [data-laurel-private-footer-control] [data-footer-action="laurel"] {
      background: var(--cs-action);
      color: var(--cs-action-ink);
      border-radius: 0;
      box-shadow: inset 3px 0 var(--cs-accent);
    }
    html[data-laurel-shell="cornerstone"] [data-laurel-private-footer-control] > [data-laurel-update-notice]:not([hidden]) {
      position: absolute;
      inset: 4px auto 4px calc(50% - 24px);
      width: 20px;
      padding: 0;
      display: grid;
      place-items: center;
      border: 1px solid var(--cs-line);
      color: var(--cs-ink);
      background: var(--cs-selection);
      font-size: 11px;
      font-weight: 700;
      line-height: 1;
    }
    html[data-laurel-shell="cornerstone"] [data-laurel-private-footer-control][data-collapsed="true"] > [data-laurel-update-notice] {
      display: none;
    }
    html[data-laurel-shell="cornerstone"] [data-laurel-store-banner] {
      background: var(--cs-banner) !important;
      border-bottom-color: var(--cs-banner-edge) !important;
      color: #f3f7ff !important;
      border-radius: 0;
    }
    html[data-laurel-shell="cornerstone"] [data-laurel-store-banner] > [role="status"] {
      color: inherit !important;
    }
    html[data-laurel-shell="cornerstone"] button[data-open-module-store] {
      color: var(--cs-banner) !important;
      background: #f7faff !important;
      border-color: var(--cs-banner-edge) !important;
      box-shadow: inset 3px 0 var(--cs-accent);
    }
    html[data-laurel-shell="cornerstone"]:has(body[data-ds-dark-theme]) button[data-open-module-store] {
      color: #f6faff !important;
      background: var(--cs-action) !important;
    }
    `

    function mountCenterV06Shell(root, on) {
      let style = document.getElementById('laurel-center-v06-shell')
      if (!on) {
        root.removeAttribute('data-laurel-shell')
        style?.remove()
        return
      }
      root.setAttribute('data-laurel-shell', 'cornerstone')
      if (!style) {
        style = document.createElement('style')
        style.id = 'laurel-center-v06-shell'
        style.textContent = CENTER_V06_SHELL_CSS
        document.head.append(style)
      }
    }

    // Choose the stronger text contrast against a user-selected solid color.

    function cornerstoneInk(color) {
      const channels = color.slice(1).match(/../g).map(hex => {
        const srgb = parseInt(hex, 16) / 255
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
      })
      const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
      return luminance + 0.05 >= Math.sqrt(0.05 * 1.05) ? '#000000' : '#ffffff'
    }

    function paintCenterV06Palette(colors, sidebarRadius, composer) {
      const style = document.getElementById('laurel-center-v06-shell')
      if (!style) return
      const root = 'html[data-laurel-shell="cornerstone"]'
      let css = CENTER_V06_SHELL_CSS
      if (sidebarRadius) css += `\n${root}{--cs-sidebar-radius:${sidebarRadius}px;}`
      for (const [mode, { sidebar, conversation, workspaceOpen, selectedSession, accent, accentGlow }] of Object.entries(colors)) {
        const selector = mode === 'dark' ? root + ':has(body[data-ds-dark-theme])' : root + ':not(:has(body[data-ds-dark-theme]))'
        const vars = {}
        const { fill, accent: composerAccent, opacity, blur, glow } = composer[mode]
        if (fill) vars['--cs-composer-fill'] = fill
        if (composerAccent || glow) vars['--cs-composer-accent'] = composerAccent || 'var(--cs-accent)'
        if (opacity !== 100) vars['--cs-composer-opacity'] = `${opacity}%`
        if (blur) vars['--cs-composer-filter'] = `blur(${blur}px)`
        if (glow) vars['--cs-composer-glow'] = `0 0 16px 2px color-mix(in srgb, var(--cs-composer-accent) ${glow}%, transparent)`
        if (sidebar) {
          const ink = cornerstoneInk(sidebar)
          const tint = weight => `color-mix(in srgb, ${sidebar} ${weight}%, ${ink})`
          Object.assign(vars, {
            '--cs-sidebar': sidebar,
            '--cs-title-ink': ink,
            '--cs-ink': ink,
            '--cs-muted': ink,
            '--cs-dialog': tint(96),
            '--cs-line': tint(68),
            '--cs-selection': tint(88),
            '--cs-tree-branch': tint(58),
            '--cs-tree-node': ink,
          })
          // The desktop preload reads the native caption palette from its hidden color probe.

          css += `\n${selector}[data-windows-titlebar] > body {
            --dsw-specific-sidebar-fill: ${sidebar};
          }
          ${selector}[data-windows-titlebar] > body > span[style*="--dsw-specific-sidebar-fill"][style*="--dsw-alias-label-primary"],
          ${selector} [data-windows-menu] {
            --dsw-alias-label-primary: ${ink};
          }
          ${selector} [data-windows-menu] {
            --dsw-alias-label-secondary: ${ink};
            --dsw-alias-interactive-bg-hover: ${tint(88)};
          }`
        }
        if (workspaceOpen) {
          const ink = cornerstoneInk(workspaceOpen)
          Object.assign(vars, {
            '--cs-workspace-open': workspaceOpen,
            '--cs-workspace-open-ink': ink,
            '--cs-workspace-open-icon': ink,
          })
        }
        if (selectedSession) {
          vars['--cs-selected-session'] = selectedSession
          vars['--cs-selected-session-ink'] = cornerstoneInk(selectedSession)
        }
        if (accent) Object.assign(vars, { '--cs-accent': accent, '--cs-tree-node': accent })
        if (accentGlow !== undefined) vars['--cs-accent-glow-strength'] = `${accentGlow}%`
        if (Object.keys(vars).length) {
          css += `\n${selector}{${Object.entries(vars).map(([key, value]) => `${key}:${value};`).join('')}}`
        }
        if (fill && opacity >= 65) {
          const ink = cornerstoneInk(fill)
          css += `\n${selector} [data-composer-card] {
            --dsw-alias-label-primary: ${ink};
            --dsw-alias-label-secondary: ${ink};
          }`
        }
        if (conversation) {
          const ink = cornerstoneInk(conversation)
          const surface = `color-mix(in srgb, ${conversation} 88%, ${ink === '#000000' ? '#ffffff' : '#000000'})`
          css += `\n${selector} .lx-conversation {
            --dsw-alias-bg-base: ${conversation};
            --dsw-alias-bg-layer-1: ${surface};
            --dsw-alias-bg-layer-2: ${surface};
            --dsw-alias-label-primary: ${ink};
            --dsw-alias-label-primary-bluish: ${ink};
            --dsw-alias-label-primary-dimmed: ${ink};
            --dsw-alias-label-secondary: ${ink};
            --dsw-alias-label-tertiary: ${ink};
            --dsw-alias-label-caption: ${ink};
            background-color: ${conversation};
            color: ${ink};
          }
          ${selector} .lx-conversation { --cs-composer-default-fill: ${surface}; }
          ${selector} .lx-conversation .lx-conversation-header {
            background-color: ${conversation};
          }
          ${selector} .lx-conversation.lx-wallpaper-surface .lx-conversation-header {
            background-color: color-mix(in srgb, ${conversation} 88%, transparent) !important;
          }`
        }
      }
      if (style.textContent !== css) style.textContent = css
    }


    /* ---------- lib/client/library-state.mjs ---------- */
    // Small pure collection helpers; no polling, model calls, or module instantiation.

    const normalizeLibraryPreferences = normalizePresentationValue
    function libraryNeedsAttention(row) {
      return !['ready', 'loading'].includes(row.state) || row.fiberPhase === 'failed' || (row.enabled === true && row.fiberPhase === 'pending')
    }
    function filterLibraryRows(rows, { query = '', category = 'all', status = 'all', section = 'library', sort = 'default', preferences = {}, nameOf = r => r.title?.zh ?? r.label ?? r.id, descOf = r => r.desc?.zh ?? '' } = {}) {
      const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
      const favorites = new Set(preferences.favorites ?? [])
      const recent = new Map((preferences.recent ?? []).map((id, i) => [id, i]))
      const filtered = rows.filter(row => {
        if (section === 'favorites' && !favorites.has(row.id)) return false
        if (section === 'recent' && !recent.has(row.id)) return false
        if ((section === 'attention' || status === 'attention') && !libraryNeedsAttention(row)) return false
        if (category !== 'all' && (row.category ?? 'other') !== category) return false
        if (status === 'enabled' && row.enabled !== true) return false
        if (status === 'disabled' && !(row.state === 'ready' && row.enabled === false)) return false
        const haystack = [row.id, nameOf(row), descOf(row), row.summary?.zh, row.summary?.en, ...(row.keywords ?? [])].join(' ').toLocaleLowerCase()
        return terms.every(term => haystack.includes(term))
      })
      return filtered.sort((a, b) => {
        if (section === 'recent' || sort === 'recent') return (recent.get(a.id) ?? 9999) - (recent.get(b.id) ?? 9999)
        if (sort === 'name') return nameOf(a).localeCompare(nameOf(b))
        if (sort === 'default') return Number(favorites.has(b.id)) - Number(favorites.has(a.id)) || (a.order ?? 999) - (b.order ?? 999)
        return 0
      })
    }

    /** Persist only presentation choices, through the host's authenticated admission. */
    function createPresentationClient({ fetcher = (...args) => fetch(...args), storage = () => globalThis.localStorage } = {}) {
      const key = 'laurel-center.presentation.v1'
      let initial = {}
      try { initial = JSON.parse(storage()?.getItem(key) ?? '{}') } catch {}
      let state = { ...normalizeLibraryPreferences(initial), loading: true, saving: false, saved: false, error: null }
      const listeners = new Set(), dirty = new Set()
      let stopped = false, generation = 0, queue = Promise.resolve()
      const set = patch => { state = { ...state, ...patch }; if (!stopped) for (const fn of listeners) fn(state) }
      const cache = () => { try { storage()?.setItem(key, JSON.stringify(normalizeLibraryPreferences(state))) } catch {} }
      const request = async (method, patch) => {
        const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 5000)
        try {
          const response = await fetcher('/api/laurel-center/presentation', { method, credentials: 'same-origin', headers: { 'x-laurel-ui': '1', ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) }, ...(method === 'POST' ? { body: JSON.stringify(patch) } : {}), signal: ac.signal })
          const body = await response.json()
          if (!response.ok || body.ok !== true) throw new Error(body.error ?? 'presentation-unavailable')
          return normalizeLibraryPreferences(body.value)
        } finally { clearTimeout(timer) }
      }
      return {
        getSnapshot: () => state,
        subscribe(fn) { stopped = false; listeners.add(fn); return () => listeners.delete(fn) },
        async load() {
          try {
            const loaded = await request('GET')
            const merged = { ...loaded }
            for (const k of dirty) merged[k] = state[k]
            set({ ...merged, loading: false, saved: dirty.size === 0 ? true : state.saved, error: dirty.size === 0 ? null : state.error }); cache()
          } catch (error) { set({ loading: false, saved: false, error: String(error.message) }) }
        },
        preview(patch) { for (const k of Object.keys(patch)) dirty.add(k); set({ ...normalizeLibraryPreferences({ ...state, ...patch }), saved: false }); cache() },
        update(patch, { optimistic = true } = {}) {
          const version = ++generation
          const keys = Object.keys(patch)
          if (optimistic) {
            for (const k of keys) dirty.add(k)
            set({ ...normalizeLibraryPreferences({ ...state, ...patch }), saving: true, saved: false, error: null }); cache()
          } else {
            set({ saving: true, saved: false, error: null })
          }
          queue = queue.then(async () => {
            try {
              const saved = await request('POST', patch)
              const status = version === generation ? { saving: false, saved: true, error: null } : {}
              if (!optimistic) {
                for (const k of keys) dirty.add(k)
                set({ ...Object.fromEntries(keys.map(k => [k, saved[k]])), ...status }); cache()
              } else if (version === generation) set(status)
              return { saved: true }
            } catch (error) { if (version === generation) set({ saving: false, saved: false, error: String(error.message) }); return { saved: false, error: String(error.message) } }
          })
          return queue
        },
        stop() { stopped = true; listeners.clear() },
      }
    }


    /* ---------- lib/client/settings.mjs ---------- */
    /** Laurel presentation settings and live DSH shell hooks. */
    const LAUREL_SETTINGS_REVISION = '0.6'

    function createLaurelExperience({ ctx, workbench, controllerFactory }) {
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
              ${appearanceSections(Boolean(controllerFactory))}${wallpaper.html()}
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


    /* ---------- lib/client/appearance-entry.mjs ---------- */
    const React = require('react')
    const BUNDLE_VERSION = CLIENT_BUNDLE_VERSION
    const inject = ['slots']

    function apply(ctx) {
      const pc = createPresentationClient()
      const experience = createLaurelExperience({ ctx, workbench: { pc } })
      ctx.effect(() => {
        const dispose = experience.start()
        void pc.load()
        return () => { dispose(); pc.stop() }
      })
      ctx.effect(() => ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config', key: 'laurel-appearance',
      }, ({ view }) => view === 'page' ? React.createElement('button', {
        type: 'button', onClick: () => experience.open(),
        style: { padding: '8px 14px', borderRadius: 8, background: 'var(--ds-rgba-hover, #80808020)', cursor: 'pointer' },
      }, '调整外观') : null)))
    }


    module.exports.apply = apply
    if (typeof inject !== 'undefined') module.exports.inject = inject
    return module.exports
  },
})
