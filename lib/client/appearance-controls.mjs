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

function appearanceSections() {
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
    <fieldset><legend>控制中心版式</legend>
      ${appearanceRange('center-edge-right', '右边界渐隐', 'centerLayout', 'edgeRight', 200, ' px')}
      ${appearanceRange('center-edge-bottom', '底部渐隐', 'centerLayout', 'edgeBottom', 200, ' px')}
    </fieldset>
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
