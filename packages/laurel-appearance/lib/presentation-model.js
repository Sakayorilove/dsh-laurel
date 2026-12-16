/** Shared host/client presentation schema. 0.6 基石 is the only design; older ids migrate to it. */
export const PRESENTATION_THEMES = Object.freeze(['center-v06'])
export const PRESENTATION_DESIGN = 'center-v06'

/** Images are content addressed local assets, never arbitrary URLs or paths. */
export function normalizeWallpaper(value = {}) {
  const source = value && typeof value === 'object' ? value : {}
  const slot = v => ({ fit:['cover','fill','contain','tile'].includes(v?.fit)?v.fit:'cover', image: typeof v?.image === 'string' && /^[a-f0-9]{64}\.webp$/.test(v.image) ? v.image : '', blur: Number.isFinite(v?.blur) ? Math.max(0,Math.min(40,v.blur)) : 0, opacity: Number.isFinite(v?.opacity) ? Math.max(0,Math.min(100,v.opacity)) : 24 })
  return { enabled:source.enabled === true, mode:source.mode === 'separate' ? 'separate' : 'global', global:slot(source.global), sidebar:slot(source.sidebar), conversation:slot(source.conversation) }
}
export function normalizeShadows(value = {}) {
  const slot = v => ({ strength:Number.isFinite(v?.strength) ? Math.max(0,Math.min(60,v.strength)) : 0, distance:Number.isFinite(v?.distance) ? Math.max(0,Math.min(32,v.distance)) : 8 })
  return { sidebar:{...slot(value?.sidebar),direction:value?.sidebar?.direction==='right'?'right':'left'}, header:slot(value?.header), composer:slot(value?.composer) }
}
export function normalizeSidebarStencil(value) {
  const slider = (key, min, max, fallback) =>
    Number.isFinite(value?.[key]) ? Math.max(min, Math.min(max, Math.round(value[key]))) : fallback
  return { style: value?.style === 'character' ? 'character' : 'orbit', opacity: slider('opacity', 0, 100, 60), blur: slider('blur', 0, 32, 0), size: slider('size', 10, 100, 40) }
}

// Picker defaults come from the Cornerstone shell and the native DSH conversation surface.
export const DSH_PALETTE_DEFAULTS = Object.freeze({
  light: Object.freeze({
    sidebar: '#ecf1f9', conversation: '#ffffff', workspaceOpen: '#1b2a46', selectedSession: '#202020',
    accent: '#2449e6',
  }),
  dark: Object.freeze({
    sidebar: '#11192b', conversation: '#151517', workspaceOpen: '#1e2e52', selectedSession: '#e8e8e8',
    accent: '#6c92ff',
  }),
})
export const DSH_ACCENT_GLOW_DEFAULT = 24
const isHexColor = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
const boundedNumber = (value, max, fallback = 0) =>
  Number.isFinite(value) ? Math.max(0, Math.min(max, Math.round(value))) : fallback

export function normalizeThemeColors(value) {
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

export function normalizeComposerAppearance(value) {
  const slot = v => ({
    ...(isHexColor(v?.fill) && { fill: v.fill.toLowerCase() }),
    ...(isHexColor(v?.accent) && { accent: v.accent.toLowerCase() }),
    opacity: boundedNumber(v?.opacity, 100, 100),
    blur: boundedNumber(v?.blur, 32),
    glow: boundedNumber(v?.glow, 100),
  })
  return { light: slot(value?.light), dark: slot(value?.dark) }
}

export const CENTER_STAGE_WIDTH = 1600
export const CENTER_STAGE_HEIGHT = 900

export function normalizeCenterLayout(value) {
  return { edgeRight: boundedNumber(value?.edgeRight, 200, 60), edgeBottom: boundedNumber(value?.edgeBottom, 200, 60) }
}

export function normalizeDepth(value) {
  return boundedNumber(value, 100)
}

export function normalizeSidebarRadius(value) {
  return boundedNumber(value, 16)
}

export const PRESENTATION_DEFAULTS = Object.freeze(normalizePresentationValue())
export function normalizePresentationValue(value = {}) {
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

export const LAUREL_STYLE_MAX_LENGTH = 16384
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

export function exportLaurelStyle(value, asCode = false) {
  const preset = { format: LAUREL_STYLE_FORMAT, version: 1, appearance: portableLaurelStyle(value) }
  if (!asCode) return JSON.stringify(preset, null, 2) + '\n'
  return LAUREL_STYLE_PREFIX + btoa(JSON.stringify(preset)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function importLaurelStyle(text, currentWallpaper) {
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
