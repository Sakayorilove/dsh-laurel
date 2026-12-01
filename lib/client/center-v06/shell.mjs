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
