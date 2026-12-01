// The iframe owns the approved 0.6 viewport, CSS, font bytes and video lifecycle.
// Native settings remain real slot registrations, rendered through a portal.
export function createCenterPanel(options) {
  const { React, ctx, t, controllerFactory, windowState, phaseKey, formatNotice, workbench, createPortal } = options
  const h = React.createElement
  const CENTER_TITLE = 'Laurel 控制中心 · 0.6'
  const SETTINGS_SECTION = 'settings.section'
  const settingsDialog = '[data-shortcut-modal="settings"]'

  function waitForHostElement(find) {
    const found = find()
    if (found) return Promise.resolve(found)
    return new Promise(resolve => {
      const finish = element => { observer.disconnect(); clearTimeout(timer); resolve(element) }
      const observer = new MutationObserver(() => {
        const element = find()
        if (element) finish(element)
      })
      const timer = setTimeout(() => finish(null), 1800)
      observer.observe(document.body, { childList:true, subtree:true })
    })
  }

  async function openNativeSettings(label) {
    if (!document.querySelector(settingsDialog)) {
      const launcher = document.querySelector('[data-slot="settings.launcher"] button[aria-haspopup="menu"]')
      if (launcher) {
        if (launcher.getAttribute('aria-expanded') !== 'true') launcher.click()
        const link = await waitForHostElement(() => document.querySelector('[role="menuitem"]:has([data-icon="dsw-icon-settings-outline-medium"])'))
        if (!link) return false
        link.click()
      } else {
        document.querySelector('button:has([data-slot="settings.trigger"])')?.click()
      }
    }
    const section = await waitForHostElement(() => [...document.querySelectorAll(settingsDialog + ' nav button')]
      .find(button => button.textContent.trim() === label))
    if (!section) return false
    section.click()
    return true
  }

  function ModuleSettingsFallback({ row }) {
    const [label, setLabel] = React.useState('')
    const [failed, setFailed] = React.useState(false)
    React.useEffect(() => {
      const update = () => {
        const entry = ctx.slots.entries?.(SETTINGS_SECTION)?.find(item => item.options.id === row.settingsId)
        const title = entry?.options.label
        setLabel((typeof title === 'function' ? title() : title) || '')
      }
      update()
      const off = ctx.slots.subscribe?.(SETTINGS_SECTION, update)
      const offLocale = ctx.locale?.subscribe?.(update)
      return () => { off?.(); offLocale?.() }
    }, [row.settingsId])
    if (!row.enabled) return h('p', { role:'status' }, '启用模块后可调整选项。')
    if (!label) return h('p', { role:'status' }, '此模块的设置暂未加载。')
    return h('div', null,
      h('button', { type:'button', className:'secondary-action', onClick:async () => setFailed(!await openNativeSettings(label)) }, '在 DSH 设置中打开'),
      failed && h('p', { role:'status' }, `请打开 DSH 设置并选择「${label}」。`))
  }

  function CenterPanel({ renderSlot, pc }) {
    const centerPc = pc || workbench?.pc
    const nativeObserver = React.useRef(null), frameOff = React.useRef(null)
    const activity = React.useRef({ sync() {} })
    const frame = React.useRef(null), bridge = React.useRef(null), nativeRoot = React.useRef(null), styleObserver = React.useRef(null), savedRevision = React.useRef(0)
    const [ctrl] = React.useState(controllerFactory), [state, setState] = React.useState(ctrl.getSnapshot()), [detail, setDetail] = React.useState(null), [target, setTarget] = React.useState(null), [loaded, setLoaded] = React.useState(false)
    const live = React.useRef({}); live.current = { state }
    const [initialDocument] = React.useState(() => CENTER_V06_DOCUMENT)
    const pack = () => { const s = ctrl.getSnapshot(); return { ...s, busy: s.busy || ['checking','downloading','applying'].includes(s.store?.job?.phase), message: s.problem ? '状态读取失败：' + s.problem.text : formatNotice(s.notice, t) } }
    React.useEffect(() => { const off = ctrl.subscribe(setState), stop = ctrl.start(); return () => { off(); stop?.(); ctrl.stop() } }, [ctrl])
    React.useEffect(() => { bridge.current?.sync(pack()); workbench?.experience?.setModules(state.rows) }, [state])
    React.useEffect(() => {
      const open = () => workbench?.experience?.open('appearance')
      const module = e => bridge.current?.openModule(e.detail.id)
      window.addEventListener('laurel:v05-module', module); window.addEventListener('laurel:open-theme-settings', open)
      const saved = e => { if (e.detail?.persisted === true) { savedRevision.current++; bridge.current?.saved(e.detail.id) } }
      window.addEventListener('laurel:configuration-saved', saved)
      return () => { window.removeEventListener('laurel:v05-module', module); frameOff.current?.(); window.removeEventListener('laurel:open-theme-settings', open); nativeObserver.current?.disconnect(); window.removeEventListener('laurel:configuration-saved', saved); styleObserver.current?.disconnect(); bridge.current?.dispose(); bridge.current = null }
    }, [])
    React.useEffect(() => {
      const info = ctx.get?.('layout')?.panelInfo
      let intersecting = false
      // keyed 主槽会保留面板实例、隐藏方式也不一定触发 IntersectionObserver，
      // 所以面板切换没有可靠事件；除了订阅之外还要几何自检 + 轮询兜底，
      // 否则切回对话后视频与动画会在不可见的 iframe 里继续满帧运行。
      const frameVisible = () => {
        const el = frame.current
        if (!el) return false
        const r = el.getBoundingClientRect()
        if (r.width < 4 || r.height < 4) return false
        const cs = getComputedStyle(el)
        return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0
      }
      const panelSelected = () => {
        try {
          const panel = info?.getSnapshot?.()
          if (!panel) return frameVisible()
          return panel.activePanelId === 'laurel-center'
        } catch { return frameVisible() }
      }
      const sync = () => {
        bridge.current?.setActive(panelSelected() && intersecting && frameVisible() && !document.hidden)
      }
      activity.current = { sync }
      const observer = new IntersectionObserver(entries => { intersecting = entries[0]?.isIntersecting === true; sync() }, { threshold: 0 })
      if (frame.current) observer.observe(frame.current)
      const off = info?.subscribe?.(sync)
      document.addEventListener('visibilitychange', sync)
      const poll = setInterval(sync, 500)
      sync()
      return () => {
        off?.()
        clearInterval(poll)
        observer.disconnect()
        document.removeEventListener('visibilitychange', sync)
        bridge.current?.setActive(false)
        activity.current = { sync() {} }
      }
    }, [])
    function locateField(id,root,field,api){
      let attempts=0
      const normalize=s=>String(s||'').replace(/[\s（()）:：]/g,'').toLowerCase()
      const locate=()=>{
        if(nativeRoot.current!==root)return
        window.dispatchEvent(new CustomEvent('laurel:locate-setting',{detail:{id,...field}}))
        for(const node of root.querySelectorAll('details'))node.open=true
        const selectors={}
        let target=root.querySelector('[data-setting-key="'+field.key+'"],[data-common-setting="'+field.key+'"],[data-lrs-switch="'+field.key+'"]')
        if(!target&&id==='reasoning-scroll'&&field.key==='maxHeight')target=root.querySelector('[data-lrs-num]')
        if(!target){const names=[field.label,field.en].filter(Boolean).map(normalize);target=[...root.querySelectorAll('input,select,textarea')].find(node=>{const label=normalize(node.getAttribute('aria-label')||[...(node.labels||[])].map(l=>l.textContent).join(' ')||node.closest('label')?.textContent);return names.some(name=>label&&name&&(label===name||label.startsWith(name)))})}
        if(target&&target.getClientRects().length){const control=target.matches('input,select,textarea,button')?target:target.querySelector('input,select,textarea,button');target.scrollIntoView({block:'center',behavior:'instant'});control?.focus({preventScroll:true});target.style.outline='2px solid var(--signal)';setTimeout(()=>{target.style.outline=''},2400);api.located(id,field,true);return}
        if(++attempts<35)setTimeout(locate,60);else api.located(id,field,false)
      }
      setTimeout(locate,30)
    }
    function connect(){
      const win=frame.current?.contentWindow,api=win?.laurelParticleControl;if(!api)return
      if (bridge.current !== api) bridge.current?.dispose()
      bridge.current=api;setLoaded(true);activity.current.sync()
      api.connect({
        theme:'center-v06',version:BUNDLE_VERSION,favorites:centerPc.getSnapshot().favorites,
        snapshot:pack,toggle:(id,on)=>ctrl.toggle(id,on),bulk:(on,ids)=>ctrl.bulk(on,ids),
        storeAction:(action,id,version)=>ctrl.storeAction(action,id,version),openStore:()=>window.dispatchEvent(new Event('laurel:open-module-store')),
        openSettings:(tab,field)=>workbench.experience.open(tab,field),
        favoritesChanged:favorites=>{if(JSON.stringify(favorites)!==JSON.stringify(centerPc.getSnapshot().favorites))void centerPc.update({favorites})},
        openDetail(id,el,field){
          setDetail(id);styleObserver.current?.disconnect();nativeObserver.current?.disconnect();el.replaceChildren();
          const shadow=el.shadowRoot||el.attachShadow?.({mode:'open'})
          // detail-fields is reused between modules. Its shadow root is stable.
          const mount=shadow||el,styles=win.document.createElement('div'),content=win.document.createElement('div')
          content.className='lc-panel ef accepted-control-center';content.id='laurel-center-accepted';content.dataset.themeRevision='v06';content.dataset.design='aic';content.style.cssText='height:auto;min-height:0;min-width:0;overflow:visible;background:transparent;color:inherit;padding:0;--ef-ink:var(--lx-text,#e8eaf2);--ef-ink-2:var(--lx-muted,#9aa3bf);--ef-paper:var(--lx-surface,#101528);--ef-panel:var(--lx-surface,#101528);--ef-rule:var(--lx-line,#2a3358);--ef-trace:var(--lx-line,#2a3358);--ef-chip:var(--lx-plate,#0a1240);--ef-signal:var(--lx-accent,#3860dd);--ink:var(--lx-text,#e8eaf2);--paper:var(--lx-surface,#101528);--muted:var(--lx-muted,#9aa3bf);--signal:var(--lx-accent,#3860dd);--line-dark:var(--lx-line,#2a3358);'
          const refreshStyles=()=>{styles.replaceChildren(...[...document.querySelectorAll('style,link[rel=stylesheet]')].map(n=>n.cloneNode(true)));const fix=win.document.createElement('style');fix.textContent=':host{display:block;font:inherit;color:inherit} .actual-settings{font-family:inherit!important} .actual-settings form{margin:0} .actual-settings .lc-root{max-width:none}';fix.textContent+=` .switch{appearance:none!important;background:var(--lx-line,#2a3358)!important;border:1px solid var(--lx-muted,#9aa3bf)!important}.switch:before{background:var(--lx-bg,#050a1e)!important}.switch:checked{background:var(--lx-accent,#3860dd)!important;border-color:var(--lx-accent,#3860dd)!important}.switch:checked:before{background:var(--lx-accentText,#f9fbff)!important}`;styles.append(fix)}
          const native=win.document.createElement('div');native.className='actual-settings';content.append(native);
          const previewStyle=win.document.createElement('style');previewStyle.textContent=win.document.head.querySelector('style').textContent;
          const align=win.document.createElement('style');align.textContent=':host{display:block;font:inherit;color:var(--ink)} .lc-panel{font:inherit!important;color:var(--ink)!important} .laurel-panel{padding:0!important} .laurel-panel>h3,.laurel-panel>.laurel-desc{display:none} .laurel-row{align-items:center} .actual-settings .lc-embedded-heading,.actual-settings .lc-embedded-description{display:none!important} .actual-settings button{font-family:inherit} .actual-settings button[role=tab][aria-selected=true],.actual-settings button[aria-pressed=true]{border-color:var(--signal)!important;box-shadow:inset 0 -2px 0 var(--signal);font-weight:700} .actual-settings input:not([type=checkbox]),.actual-settings select,.actual-settings textarea{font-family:inherit;color:var(--ink)!important;background:transparent!important;border-color:var(--line-dark)!important} .actual-settings .primary-action{color:var(--lx-accent-text,#f9fbff)!important;background:var(--lx-accent,#3860dd)!important} .actual-settings .secondary-action{color:var(--ink)!important;background:transparent!important;border:1px solid var(--line-dark)!important}';
          refreshStyles();mount.replaceChildren(styles,previewStyle,align,content);nativeRoot.current=native;setTarget(native)
          const decorate=()=>{for(const row of native.querySelectorAll('.laurel-row'))row.classList.add('setting-row');for(const input of native.querySelectorAll('input[type=checkbox]'))input.classList.add('switch');for(const b of native.querySelectorAll('button')){b.classList.add(/^(保存|应用|Save|Apply)/.test(b.textContent.trim())?'primary-action':'secondary-action');for(const key of ['padding','borderRadius','background','color','border','font','boxShadow'])b.style[key]=''}};
          decorate();nativeObserver.current=new MutationObserver(decorate);nativeObserver.current.observe(native,{childList:true,subtree:true});
          styleObserver.current=new MutationObserver(refreshStyles);styleObserver.current.observe(document.head,{childList:true,subtree:true,characterData:true})
          if(field)locateField(id,native,field,api);
          void centerPc.update({recent:[id,...centerPc.getSnapshot().recent.filter(x=>x!==id)].slice(0,30)})
        },
        openHarnessField(){workbench.experience.open('wallpaper')},
        closeDetail(){setTarget(null);setDetail(null);nativeObserver.current?.disconnect();styleObserver.current?.disconnect();nativeRoot.current=null}
      })
      frameOff.current?.();frameOff.current=workbench.experience.subscribeFrame(s=>{api.applyExperience?.(s)});workbench.experience.setModules(ctrl.getSnapshot().rows);const pending=workbench.experience.takePendingModule();if(pending)api.openModule(pending);
    }
    const row=state.rows.find(r=>r.id===detail)
    const settings=target&&detail&&createPortal(h('div', {className:'lc-modules',key:detail},!row?.settingsId?h('p',{role:'status'},'此模块没有可调设置，只有开关。'):renderSlot?renderSlot(MODULE_SLOT,{controlCenter:true},{only:row.settingsId,fallback:h(ModuleSettingsFallback,{row})}):h('p',{role:'alert'},'模块插槽不可用，请重新加载客户端。')),target)
    return h('div',{'data-laurel-center':'','data-theme-revision':'v06',style:{display:'flex',width:'100%',height:'100%',minHeight:0,minWidth:0,flex:'1 1 auto',overflow:'hidden'}},h('iframe',{ref:frame,title:CENTER_TITLE,srcDoc:initialDocument,onLoad:connect,style:{display:'block',width:'100%',height:'100%',minHeight:0,flex:'1 1 auto',border:0,visibility:loaded?'visible':'hidden',background:'#050a1e'},'data-laurel-center-frame':''}),settings)
  }
  return CenterPanel
}
