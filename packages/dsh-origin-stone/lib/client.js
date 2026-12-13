window.__ModuleLoader__.load({
  id: 'dsh-origin-stone',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const API = '/api/plugins/sakayorilove-origin-stone'
    const KINDS = { E: '对话与工具原文', STATE: '项目进度', CLAIM: '约定与偏好', METHOD: '可复用的方法', FLOW: '常用做事流程' }
    const STATES = { verified: '已核对', historical: '历史待复核', insufficient: '证据不足' }
    const LIFECYCLE = { candidate: '尚未采纳', active: '已采纳', review: '需要重新确认', revoked: '已停用', deleted: '已删除' }
    // Material-style hierarchy with a restrained glass surface. Recorded host radii: 16/20/28; timings: .1/.2/.3s.
    const V06_GLASS_CSS = `
.os-native-panel{background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 88%,transparent);backdrop-filter:blur(24px) saturate(1.12);isolation:isolate;padding:20px clamp(12px,2.4vw,28px)}
.origin-stone.os-v06{--os-memory:color-mix(in srgb,var(--dsw-alias-state-success-primary) 82%,var(--dsw-alias-brand-primary));--os-context:color-mix(in srgb,var(--dsw-alias-brand-primary) 60%,#a78bfa);font-size:14px;line-height:1.7;max-width:1180px}
.os-v06 .os-header{display:flex!important;justify-content:space-between;align-items:center;gap:20px;padding:20px 22px;margin-bottom:18px;border-radius:28px;border:1px solid color-mix(in srgb,var(--dsw-alias-border-l2) 72%,transparent);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 78%,transparent);box-shadow:inset 0 1px 0 #ffffff45}
.os-v06 .os-header .os-heading{display:block!important;max-width:56ch}.os-v06 .os-heading h2{font-size:24px;letter-spacing:-.03em}.os-v06 .os-heading p{font-size:13px;margin:6px 0 0}.os-v06 .os-actions{gap:8px}.os-v06 :is(button,input,select){border-radius:16px;transition:background .2s,border-color .2s,transform .1s}.os-v06 button:active:not(:disabled){transform:scale(.98)}
.os-v06 .os-copy-switch{display:inline-flex;padding:4px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-1);gap:2px}.os-v06 .os-copy-switch button{border:0;background:transparent;min-height:32px;border-radius:999px;padding:5px 14px}.os-v06 .os-copy-switch button[aria-pressed=true]{background:var(--dsw-alias-button-info-fill);color:var(--dsw-alias-label-primary-inverted)}
.os-v06>.os-tabs{gap:6px;flex-wrap:nowrap;overflow-x:auto;padding:6px;border:1px solid var(--dsw-alias-border-l3);border-radius:22px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 72%,transparent);margin:18px 0}.os-v06>.os-tabs button{flex:1;white-space:nowrap;border:0;border-radius:16px;padding:10px 16px;background:transparent}.os-v06>.os-tabs button[aria-selected=true]{background:var(--dsw-alias-settings-card-fill);box-shadow:0 2px 8px #0000000c;color:var(--dsw-alias-brand-primary)}
.os-v06 .os-scope{border-radius:20px;padding:12px 16px}.os-v06 .os-more{margin:14px 0;padding:12px 16px;border:1px solid var(--dsw-alias-border-l3);border-radius:20px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 66%,transparent)}.os-v06 .os-more summary{cursor:pointer;font-weight:500}.os-v06 .os-more .os-tabs{gap:12px;overflow:auto;flex-wrap:nowrap;border:0;margin:8px 0 0}.os-v06 .os-more .os-tabs button{white-space:nowrap}
.os-v06 .os-section,.os-v06 .os-detail{padding:20px 22px;margin:16px 0;border:1px solid color-mix(in srgb,var(--dsw-alias-border-l3) 80%,transparent);border-radius:24px;background:color-mix(in srgb,var(--dsw-alias-settings-card-fill) 88%,transparent);box-shadow:inset 0 1px 0 #ffffff28}.os-v06 .os-section h3{font-size:17px;line-height:1.5}.os-v06 .os-section>p{max-width:76ch}.os-v06 .os-hint{line-height:1.75}.os-v06 .os-notice{border-radius:18px}.os-v06 .os-record{border-radius:16px;padding:16px}.os-v06 .os-layout{gap:16px}.os-v06 .os-list>li{margin-bottom:8px}.os-v06 .os-list{border:0}
.os-v06 .os-setting-hero{display:flex;justify-content:space-between;align-items:center;gap:20px;border-left:3px solid var(--os-memory)}.os-v06 .os-setting-hero h3{font-size:21px;margin-bottom:6px}.os-v06 .os-setting-hero p{margin-bottom:0}.os-v06 .os-setting-row{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:16px 0;border-top:1px solid var(--dsw-alias-border-l3)}.os-v06 .os-setting-row:first-of-type{border-top:0}.os-v06 .os-setting-row>div{min-width:0}.os-v06 .os-setting-row strong{display:block;font-size:14px;font-weight:500}.os-v06 .os-setting-row p{margin:4px 0 0;font-size:12px;color:var(--dsw-alias-label-secondary);max-width:64ch}.os-v06 .os-toggle{display:flex!important;align-items:center;gap:8px;flex:none;cursor:pointer;font-size:12px}.os-v06 .os-toggle input{appearance:none;width:46px;height:28px;min-height:28px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);position:relative;padding:0;cursor:pointer;transition:background .2s}.os-v06 .os-toggle input:after{content:'';position:absolute;left:4px;top:4px;width:18px;height:18px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .2s,background .2s}.os-v06 .os-toggle input:checked{background:var(--os-memory);border-color:var(--os-memory)}.os-v06 .os-toggle input:checked:after{transform:translateX(18px);background:#fff}.os-v06 .os-toggle input:disabled{opacity:.45;cursor:default}
.os-v06 .os-setting-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.os-v06 .os-setting-grid>.os-section{margin:0}.os-v06 .os-mini-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:16px}.os-v06 .os-mini-summary>div{padding:14px;border-radius:16px;background:var(--dsw-alias-bg-layer-2);min-width:0}.os-v06 .os-mini-summary span{display:block;color:var(--dsw-alias-label-secondary);font-size:12px}.os-v06 .os-mini-summary b{font-size:20px;font-weight:600;display:block;margin-top:4px;overflow-wrap:anywhere}.os-v06 details>summary{cursor:pointer}.os-v06 .os-form{gap:12px}.os-v06 .os-form>div{min-width:0}.os-v06 .os-form :is(input,select,textarea){width:100%}.os-v06 .os-foot{padding:16px 4px;color:var(--dsw-alias-label-secondary);font-size:12px}
.os-v06 [data-flow=context]{--os-memory:var(--os-context)}.os-v06[data-reduced=true] *, .os-arch-window[data-reduced=true] *{animation:none!important;transition:none!important}
.os-native-panel .origin-stone.os-v06{width:100%;min-width:0;margin:0 auto;container-type:inline-size}.os-native-panel .origin-stone.os-v06.os-friendly .os-more{display:block}
@container(max-width:850px){.os-v06 .os-setting-grid{grid-template-columns:minmax(0,1fr)}.os-v06 .os-header{flex-direction:column;align-items:flex-start}.os-v06 .os-form{grid-template-columns:minmax(0,1fr)}}
@container(max-width:500px){.os-v06 .os-mini-summary{grid-template-columns:minmax(0,1fr)}.os-v06 .os-setting-hero{flex-direction:column;align-items:flex-start}}
@media(max-width:900px){.os-v06 .os-setting-grid{grid-template-columns:1fr}.os-v06 .os-header{align-items:flex-start;flex-direction:column}.os-v06 .os-header .os-actions{width:100%}.os-v06 .os-mini-summary{grid-template-columns:1fr 1fr}}
@media(max-width:480px){.os-native-panel{padding:12px}.os-v06 .os-header{padding:18px;border-radius:24px}.os-v06 .os-section,.os-v06 .os-detail{padding:18px 16px;border-radius:20px}.os-v06 .os-setting-row{gap:12px}.os-v06 .os-mini-summary{grid-template-columns:1fr}.os-v06 .os-copy-switch button{padding:5px 10px}.os-v06 .os-setting-hero{align-items:flex-start;flex-direction:column}}
@media(prefers-reduced-motion:reduce){.os-v06 *, .os-arch-window *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
@media(prefers-reduced-transparency:reduce){.os-native-panel,.os-v06 .os-section,.os-arch-window{backdrop-filter:none!important;background:var(--dsw-alias-bg-layer-1)!important}}
`;

    // Host design tokens and settings-row rhythm, with restrained grouping for daily use.
    const V07_SETTINGS_CSS = `
.os-v07-settings .os-parameters input{width:100%;min-width:0;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1)}.os-v07-settings .os-parameters label{display:block}.os-v07-settings .os-parameters small{font-size:inherit}.os-v07-settings .os-parameters .os-model-footer{flex-wrap:wrap}.os-v07-settings .os-parameters .os-hint{font-size:11px;overflow-wrap:anywhere}
.origin-stone.os-v06{max-width:1040px}.os-v06 .os-statusline:empty{display:none}.os-v06>.os-header{flex-direction:row!important;background:transparent;border:0;box-shadow:none;border-radius:0;padding:8px 0 20px;margin:0;align-items:center}.os-v06.os-friendly>.os-header .os-heading{width:auto;min-width:0;margin:0;text-align:left}.os-v06>.os-header>.os-actions{width:auto;flex:none}.os-v06>.os-header .os-heading h2{font-size:26px;font-weight:600;letter-spacing:-.035em}.os-v06>.os-header .os-heading p{font-size:13px;margin-top:5px}.os-v06>.os-tabs{border:0;border-bottom:1px solid var(--dsw-alias-border-l3);border-radius:0;background:transparent;padding:0;gap:24px;margin:20px 0 24px}.os-v06>.os-tabs button{flex:0 0 auto;border-radius:0;padding:12px 0;border-bottom:2px solid transparent}.os-v06>.os-tabs button[aria-selected=true]{background:transparent;box-shadow:none;border-bottom-color:var(--dsw-alias-brand-primary)}.os-v06>.os-more{border:0;background:transparent;border-radius:0;padding:0;margin:0 0 20px}.os-v06>.os-more>summary{font-size:12px;color:var(--dsw-alias-label-secondary);font-weight:400;padding:0}.os-v06>.os-more[open]{padding-bottom:14px;border-bottom:1px solid var(--dsw-alias-border-l3)}
.os-v07-settings{max-width:920px;margin:0 auto 28px}.os-v07-settings h3{font-size:16px;line-height:24px;font-weight:600;margin:0}.os-v07-settings p{margin:0}.os-v07-settings :is(select,input,button){border-radius:var(--dsw-radius-md);min-height:40px}.os-v07-settings .os-settings-status{display:flex;justify-content:space-between;gap:24px;align-items:center;padding:0 0 24px}.os-settings-status>div{min-width:0}.os-v07-settings .os-status-title{display:flex;align-items:center;gap:10px;margin-bottom:5px}.os-v07-settings .os-status-title h3{font-size:17px}.os-status-dot{height:8px;width:8px;border-radius:50%;background:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));flex:none}.os-status-dot[data-active=true]{background:var(--dsw-alias-state-success-primary)}.os-v07-settings .os-settings-status p{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:20px;max-width:68ch}.os-settings-status>button{flex:none}
.os-v07-settings .os-settings-group{border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-lg,var(--dsw-radius-md));background:var(--dsw-alias-settings-card-fill);padding:24px;margin-bottom:16px;min-width:0}.os-v07-settings .os-group-heading{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;margin-bottom:8px}.os-v07-settings .os-group-heading>div{min-width:0}.os-v07-settings .os-group-heading p{font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary);margin-top:4px}.os-v07-settings .os-auto-label{font-size:11px;white-space:nowrap;line-height:24px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-secondary)}
.os-v07-settings .os-setting-row{padding:16px 0;min-height:76px;gap:24px;border-top:1px solid var(--dsw-alias-border-l3)}.os-v07-settings .os-group-heading+.os-setting-row{border-top:0}.os-v07-settings .os-setting-row strong{font-size:14px;line-height:22px;font-weight:400}.os-v07-settings .os-setting-row p{font-size:12px;line-height:20px;margin-top:3px;max-width:62ch}.os-v07-settings .os-toggle{min-height:40px;min-width:68px;justify-content:flex-end;margin:0;font-weight:400;font-size:11px}.os-v07-settings .os-toggle input{width:40px;height:24px;min-height:24px;border-radius:999px;background:var(--dsw-alias-bg-layer-3,var(--dsw-alias-bg-layer-2));flex:none}.os-v07-settings .os-toggle input:after{height:16px;width:16px;left:3px;top:3px}.os-v07-settings .os-toggle input:checked{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}.os-v07-settings .os-toggle input:checked:after{transform:translateX(16px);background:var(--dsw-alias-label-primary-inverted)}.os-v07-settings .os-toggle span{color:var(--dsw-alias-label-secondary);width:24px}
.os-v07-settings .os-model-form{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px}.os-v07-settings .os-model-form>div{min-width:0}.os-v07-settings .os-model-form label{font-size:12px;font-weight:400;margin-bottom:8px;color:var(--dsw-alias-label-secondary)}.os-v07-settings .os-model-form select{width:100%;min-width:0;background:var(--dsw-alias-bg-layer-1)}.os-v07-settings .os-model-footer{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:16px;min-height:40px}.os-v07-settings .os-model-footer p{overflow-wrap:anywhere}.os-v07-settings .os-model-footer button{min-width:100px}.os-v07-settings .os-settings-note{font-size:11px;line-height:19px;color:var(--dsw-alias-label-secondary);padding-top:14px;border-top:1px solid var(--dsw-alias-border-l3)}.os-v07-settings .os-model-group .os-settings-note{margin-top:14px}.os-v07-settings .os-group-links{display:flex;gap:16px;flex-wrap:wrap}.os-v07-settings .os-group-links button{border:0;background:transparent;padding:4px 0;min-height:32px;font-size:12px;color:var(--dsw-alias-brand-primary);text-align:left}.os-v07-settings .os-inline-select{width:auto;max-width:180px;flex:none;font-size:12px}.os-v07-settings .os-settings-advanced{padding:12px 0;margin-top:8px}.os-v07-settings .os-settings-advanced>summary{font-size:13px;color:var(--dsw-alias-label-secondary);font-weight:400}.os-v07-settings .os-settings-advanced>details{border-top:1px solid var(--dsw-alias-border-l3);margin-top:8px}.os-v07-settings .os-settings-advanced>details>summary{font-size:12px;font-weight:400}.os-v07-settings .os-settings-advanced .os-json{max-height:260px;font-size:11px}
@container(max-width:600px){.os-v07-settings .os-settings-group{padding:20px 16px}.os-v07-settings .os-model-form{grid-template-columns:minmax(0,1fr)}.os-v07-settings .os-settings-status{gap:12px;align-items:flex-start}.os-v07-settings .os-settings-status p{max-width:42ch}.os-v07-settings .os-setting-row{gap:14px}.os-v07-settings .os-model-footer{align-items:flex-start}.os-v07-settings .os-inline-select{max-width:120px}}
@media(max-width:480px){.os-v07-settings .os-settings-group{padding:18px 14px}.os-v07-settings .os-model-form{grid-template-columns:minmax(0,1fr)}.os-v07-settings .os-settings-status{gap:12px;align-items:flex-start}.os-v07-settings .os-settings-status>button{font-size:12px;padding:6px 10px}.os-v07-settings .os-setting-row{gap:12px}.os-v07-settings .os-toggle{min-width:42px}.os-v07-settings .os-toggle span{display:none}.os-v07-settings .os-model-footer{align-items:flex-start}.os-v07-settings .os-inline-select{max-width:116px}.os-v07-settings .os-status-title h3{font-size:15px}.os-v06>.os-tabs{gap:22px}.os-v06>.os-tabs button{font-size:13px}}
`;
    function useCopyMode(initial = false) {
      const read = () => { try { const saved = globalThis.localStorage?.getItem('origin-stone-copy-v06'); return saved === null || saved === undefined ? initial : saved === 'professional' } catch { return initial } }
      const [professional, setProfessional] = React.useState(read)
      React.useEffect(() => { const update = event => setProfessional(typeof event.detail?.professional === 'boolean' ? event.detail.professional : read()); globalThis.addEventListener('origin-stone:copy-mode', update); globalThis.addEventListener('storage', update); return () => { globalThis.removeEventListener('origin-stone:copy-mode', update); globalThis.removeEventListener('storage', update) } }, [])
      const save = next => { setProfessional(Boolean(next)); try { globalThis.localStorage?.setItem('origin-stone-copy-v06', next ? 'professional' : 'normal') } catch {} globalThis.dispatchEvent(new CustomEvent('origin-stone:copy-mode', { detail: { professional:Boolean(next) } })) }
      return [professional, save]
    }
    function architectureEnabled() { try { return globalThis.localStorage?.getItem('origin-stone-architecture-v06') === 'true' } catch { return false } }
    function setArchitectureEnabled(value) { try { globalThis.localStorage?.setItem('origin-stone-architecture-v06', String(Boolean(value))) } catch {} globalThis.dispatchEvent(new CustomEvent('origin-stone:architecture', { detail: { enabled:Boolean(value) } })) }
    function useArchitectureEnabled() {
      const [enabled,setEnabled]=React.useState(architectureEnabled)
      React.useEffect(()=>{const update=event=>setEnabled(typeof event.detail?.enabled==='boolean'?event.detail.enabled:architectureEnabled());globalThis.addEventListener('origin-stone:architecture',update);return()=>globalThis.removeEventListener('origin-stone:architecture',update)},[])
      return [enabled,setArchitectureEnabled]
    }

    const CSS = `
/* Layout extends the existing settings page. All colors, fonts and radii come from the host theme. */
.origin-stone{color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);font-size:14px;line-height:1.6;max-width:1040px;margin:auto;box-sizing:border-box}
.origin-stone *{box-sizing:border-box}.origin-stone h2{font-size:20px;line-height:1.4;font-weight:600;margin:0}.origin-stone h3{font-size:16px;line-height:1.5;font-weight:500;margin:0 0 12px}.origin-stone p{margin:0 0 12px}.origin-stone label{font-weight:500;display:block;margin-bottom:6px}.origin-stone .os-hint,.origin-stone small{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}.origin-stone .os-muted{color:var(--dsw-alias-label-secondary)}
.origin-stone .os-header{display:flex;justify-content:space-between;align-items:start;gap:16px;margin-bottom:20px}.origin-stone .os-heading{max-width:64ch}.origin-stone .os-heading p{margin-top:8px;color:var(--dsw-alias-label-secondary)}.origin-stone .os-actions,.origin-stone .os-toolbar,.origin-stone .os-tabs{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.origin-stone .os-tabs{border-bottom:1px solid var(--dsw-alias-border-l3);gap:20px;margin:20px 0}.origin-stone .os-tabs button{border:0;border-bottom:2px solid transparent;border-radius:0;padding:10px 0;background:transparent}.origin-stone .os-tabs button[aria-selected=true]{border-bottom-color:var(--dsw-alias-brand-primary);font-weight:600}.origin-stone .os-scope{padding:10px 12px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-2);display:flex;gap:12px;flex-wrap:wrap;align-items:center;overflow-wrap:anywhere}.origin-stone .os-scope strong{font-weight:500}.origin-stone .os-scope form{display:flex;gap:8px;flex:1;min-width:0}.origin-stone .os-scope input{min-width:120px;flex:1}.origin-stone .os-scope label{font-weight:400;margin:0;font-size:12px;align-self:center}
.origin-stone button,.origin-stone input,.origin-stone select,.origin-stone textarea{font:inherit;color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-settings-card-fill);min-height:40px;padding:8px 12px;max-width:100%}.origin-stone button{cursor:pointer;white-space:normal}.origin-stone button:hover:not(:disabled):not(.os-primary){background:var(--dsw-alias-button-floating-hover)}.origin-stone button:disabled{opacity:.5;cursor:default}.origin-stone :is(button,input,select,textarea):focus-visible{outline:2px solid var(--dsw-alias-button-info-fill);outline-offset:2px}.origin-stone button.os-primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-inverted);border-color:transparent}.origin-stone button.os-danger{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 90%,var(--dsw-alias-label-primary))}.origin-stone textarea{width:100%;min-height:160px;resize:vertical;font-family:var(--ds-font-family-code);font-size:13px;line-height:1.7}.origin-stone .os-toolbar{margin:0 0 16px}.origin-stone .os-toolbar input{flex:1;min-width:180px}.origin-stone .os-toolbar label{margin:0;font-weight:400}
.origin-stone .os-layout{display:grid;grid-template-columns:minmax(240px,.9fr) minmax(0,1.2fr);gap:20px}.origin-stone .os-list{list-style:none;margin:0;padding:0;border-top:1px solid var(--dsw-alias-border-l3)}.origin-stone .os-list li{border-bottom:1px solid var(--dsw-alias-border-l3)}.origin-stone .os-record{display:block;text-align:left;width:100%;background:transparent;border:0;border-radius:0;padding:14px 10px;min-height:80px}.origin-stone .os-record[aria-current=true]{background:var(--dsw-alias-button-ghost-active-fill);box-shadow:inset 3px 0 var(--dsw-alias-brand-primary)}.origin-stone .os-record-title{font-size:14px;font-weight:500;overflow-wrap:anywhere;display:block;margin:6px 0}.origin-stone .os-excerpt{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:12px}.origin-stone .os-badges{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.origin-stone .os-tag{font-size:12px;border:1px solid var(--dsw-alias-border-l3);padding:1px 6px;border-radius:var(--dsw-radius-xs);display:inline-block}.origin-stone .os-tag[data-state=verified]{color:var(--dsw-alias-label-primary)}.origin-stone .os-tag[data-state=historical]{color:var(--dsw-alias-state-warn-label)}.origin-stone .os-tag[data-state=insufficient]{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 90%,var(--dsw-alias-label-primary))}
.origin-stone .os-detail{min-width:0;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);padding:18px;background:var(--dsw-alias-settings-card-fill);align-self:start}.origin-stone .os-detail h3{overflow-wrap:anywhere;margin:12px 0}.origin-stone .os-body{white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit;font-size:14px;line-height:1.75;margin:16px 0}.origin-stone .os-meta{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;font-size:12px;margin:12px 0;color:var(--dsw-alias-label-secondary)}.origin-stone .os-meta dt{font-weight:500}.origin-stone .os-meta dd{margin:0;overflow-wrap:anywhere}.origin-stone .os-evidence{border-top:1px solid var(--dsw-alias-border-l3);padding-top:12px;margin-top:16px}.origin-stone .os-evidence blockquote{margin:8px 0;padding:8px 12px;border-left:2px solid var(--dsw-alias-border-l3);white-space:pre-wrap;overflow-wrap:anywhere}.origin-stone .os-evidence ul,.origin-stone .os-reasons{padding-left:20px;overflow-wrap:anywhere}.origin-stone .os-form{display:grid;gap:12px;margin-top:16px;padding-top:16px;border-top:1px solid var(--dsw-alias-border-l3)}.origin-stone .os-form input{width:100%}.origin-stone .os-notice{padding:12px 14px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);margin:12px 0;overflow-wrap:anywhere}.origin-stone .os-error{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 90%,var(--dsw-alias-label-primary))}.origin-stone .os-notice p:last-child{margin-bottom:0}.origin-stone .os-empty{padding:28px 16px;border:1px dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-secondary)}.origin-stone .os-statusline{font-size:12px;min-height:22px;color:var(--dsw-alias-label-secondary);margin:10px 0}.origin-stone .os-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.origin-stone .os-section{border-top:1px solid var(--dsw-alias-border-l3);padding:18px 0}.origin-stone .os-code{font-family:var(--ds-font-family-code);font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}.origin-stone .os-json{max-height:360px;overflow:auto}.origin-stone .os-check{display:flex;gap:8px;align-items:start;font-weight:400}.origin-stone .os-check input{width:auto;min-height:20px;margin-top:2px}.origin-stone .os-foot{font-size:12px;color:var(--dsw-alias-label-secondary);border-top:1px solid var(--dsw-alias-border-l3);padding-top:16px;margin-top:20px}
.origin-stone .os-layout>*{min-width:0}.origin-stone .os-meta{grid-template-columns:auto minmax(0,1fr)}.origin-stone .os-excerpt{overflow-wrap:anywhere}
.origin-stone .os-form{grid-template-columns:minmax(0,1fr)}.origin-stone .os-form>*{min-width:0}.origin-stone .os-form select{width:100%;min-width:0}
@media(max-width:760px){.origin-stone .os-layout,.origin-stone .os-grid{grid-template-columns:minmax(0,1fr)}.origin-stone .os-header{flex-direction:column}.origin-stone .os-tabs{gap:16px}.origin-stone .os-scope form{flex-basis:100%}.origin-stone .os-detail{padding:14px}.origin-stone button{min-height:44px}.origin-stone .os-toolbar input{min-width:140px}}
/* Keep foreground and background synchronous during host theme changes. */
.origin-stone summary{cursor:pointer;font-weight:500;padding:10px 0;overflow-wrap:anywhere}.origin-stone details[open]>summary{margin-bottom:8px}.origin-stone .os-overview{padding:8px 0}.origin-stone .os-overview h3{font-size:18px;margin-bottom:8px}.origin-stone .os-overview-row{padding:20px 0;border-bottom:1px solid var(--dsw-alias-border-l3)}.origin-stone .os-overview-row:last-child{border-bottom:0}.origin-stone .os-overview-row p{max-width:68ch}.origin-stone .os-current{flex:1;min-width:180px}.origin-stone .os-current strong{display:block;font-size:16px;font-weight:600;overflow-wrap:anywhere}.origin-stone .os-scope details{width:100%}.origin-stone .os-scope details .os-toolbar{padding-top:8px}.origin-stone .os-intro{margin-bottom:18px;max-width:70ch}.origin-stone .os-primary-nav{margin-bottom:8px}.origin-stone .os-more{margin-bottom:16px;border-bottom:1px solid var(--dsw-alias-border-l3)}.origin-stone .os-more .os-tabs{margin:0 0 12px;gap:16px}.origin-stone .os-task-summary{list-style:none;padding:0;margin:12px 0}.origin-stone .os-task-summary li{padding:6px 0;overflow-wrap:anywhere}.origin-stone .os-review-list button{min-height:64px}.origin-stone .os-advanced{margin-top:16px;border-top:1px solid var(--dsw-alias-border-l3)}
`

    function messageOf(error) { return error && error.message ? error.message : String(error) }
    function normalizeView(value) {
      if (!value) return null
      if (!value.record || typeof value.record.id !== 'string') throw new Error('宿主返回的记录格式不完整，请检查插件版本。')
      return { ...value, status: Object.hasOwn(STATES, value.status) ? value.status : 'insufficient', reasons: Array.isArray(value.reasons) ? value.reasons : [], sources: Array.isArray(value.sources) ? value.sources : [] }
    }
    function rowsOf(value) {
      const rows = Array.isArray(value) ? value : (value && (value.records || value.results))
      if (!Array.isArray(rows)) throw new Error('宿主没有返回记录列表，不能将此状态当作空库。')
      return rows.map((row) => { const view = normalizeView(row); if (!view) throw new Error('列表包含无法读取的记录，请刷新后核对范围。'); return view })
    }
    function createTransport(options = {}) {
      const fetcher = options.fetch || globalThis.fetch, endpoint = options.endpoint || API
      let contextSessionId = options.sessionId || '', generation = 0, disposed = false
      const pending = new Set()
      const abortAll = reason => { generation++; for (const controller of pending) controller.abort(reason || new Error('页面已关闭或会话已切换，请刷新核对写入结果。')); pending.clear() }
      return {
        setSession(id) { const next = String(id || '').trim(); if (next !== contextSessionId) { abortAll(new Error('会话已切换。')); contextSessionId = next } },
        abortAll,
        dispose() { if (!disposed) { abortAll(); disposed = true } },
        getPendingCount: () => pending.size,
        async call(action, args = {}, signal) {
          if (disposed) throw new Error('此页面连接已释放，请重新打开。')
          const abort = new AbortController(), ticket = generation
          pending.add(abort)
          const forward = () => abort.abort(signal.reason)
          if (signal) { if (signal.aborted) forward(); else signal.addEventListener('abort', forward, { once: true }) }
          const timer = setTimeout(() => abort.abort(new Error('请求超时，请刷新后核对结果。')), options.timeout || (action === 'experiment' ? 600000 : 30000))
          try {
            const response = await fetcher(endpoint, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-origin-stone-ui': '1' }, body: JSON.stringify({ action, args, ...(contextSessionId ? { sessionId: contextSessionId } : {}) }), signal: abort.signal })
            let result
            try { result = await response.json() } catch {
              throw Object.assign(new Error(`宿主返回了非JSON内容（HTTP ${response.status}），数据面可能未挂载。`), { status: response.status })
            }
            if (abort.signal.aborted || ticket !== generation || disposed) throw new Error('本次请求已取消或所属页面已改变，结果需要重新核对。')
            if (!response.ok || result?.ok === false) {
              const error = new Error(result?.error?.message || result?.error || `请求被宿主拒绝（HTTP ${response.status}）。`)
              error.code = result?.error?.code
              error.status = response.status
              throw error
            }
            if (result?.ok !== true || !Object.hasOwn(result, 'value')) throw new Error('宿主响应缺少结果字段，不能当作成功。')
            return result.value
          } catch (error) {
            if (abort.signal.aborted) throw new Error(abort.signal.reason?.message || '请求已取消。')
            throw error
          } finally { clearTimeout(timer); pending.delete(abort); signal?.removeEventListener('abort', forward) }
        },
      }
    }

    const EMPTY_SESSION_STATE = Object.freeze({ byId: Object.freeze({}) })
    const noSubscription = () => () => {}
    const emptySessionSnapshot = () => EMPTY_SESSION_STATE
    const basename = value => String(value || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || '未指定项目'
    function sessionName(item, fallback, index = 0) {
      return item?.title || item?.displayTitle || (fallback?.workspace ? `${basename(fallback.workspace)} · 会话 ${index + 1}` : '尚未打开工作会话')
    }
    function reviewable(row) { return ['candidate','review'].includes(row.record.status) && !['processing-rule', 'outcome'].includes(row.record.metadata?.view) }
    function recordTitle(record) {
      const title = record?.title || '未命名内容'
      if (record?.metadata?.proposedBy === 'literal-extractor') {
        const match = /^(Literal user intent to review|Failure to review) \/ (\d+)$/.exec(title)
        if (match) return `${match[1] === 'Failure to review' ? '工具失败待复核' : '用户意图待复核'} / ${match[2]}`
      }
      if (record?.kind === 'E' && record?.metadata?.sourceKind === 'host-visible-event') {
        const match = /^(user\/message|assistant\/message|tool\/call|tool\/result) \/ (\d+)$/.exec(title)
        if (match) return `${({ 'user/message': '用户原话', 'assistant/message': 'AI 答复', 'tool/call': '工具调用', 'tool/result': '工具执行结果' })[match[1]]} · 第 ${match[2]} 条`
      }
      return title
    }
    function createActivitySource(transport, options = {}) {
      let snapshot = Object.freeze({ available:false,sessionId:'',sessionTitle:'',events:[] })
      const listeners=new Set(),doc=globalThis.document
      let generation=0,timer=null,request=null,disposed=false,watchingVisibility=false
      const publish=value=>{snapshot=Object.freeze(value);listeners.forEach(listener=>listener())}
      const stop=()=>{generation++;clearTimeout(timer);timer=null;request?.abort();request=null}
      const poll=async()=>{
        if(disposed||!listeners.size||!snapshot.sessionId||doc?.hidden||request)return
        const current=generation,id=snapshot.sessionId,controller=new AbortController();request=controller
        try{const value=await transport.call('activity',{},controller.signal)
          if(disposed||current!==generation)return
          if(value?.available===false){publish({available:false,sessionId:id,sessionTitle:snapshot.sessionTitle,events:[],connection:'no-scope',error:''});return}
          if(!value||value.available!==true||!Array.isArray(value.events))throw new Error('活动记录尚未就绪')
          publish({...snapshot,available:true,events:value.events,inputReading:value.inputReading??null,connection:'live',error:'',architectureVersion:Number.isSafeInteger(value.architectureVersion)?value.architectureVersion:undefined})
        }catch(error){
          if(!disposed&&current===generation){
            if(error?.code==='scope-required'||error?.code==='ACCESS_DENIED'||error?.status===401||error?.status===403)publish({available:false,sessionId:id,sessionTitle:snapshot.sessionTitle,events:[],connection:'no-scope',error:''})
            else publish({...snapshot,connection:'retrying',error:'活动记录未知，正在重试'})
          }
        }
        finally{if(request===controller)request=null;if(!disposed&&current===generation&&listeners.size&&snapshot.sessionId===id&&!doc?.hidden)timer=setTimeout(poll,options.interval||1500)}
      }
      const visibility=()=>{stop();if(snapshot.sessionId)publish({...snapshot,connection:doc?.hidden?'paused':'loading'});if(!doc?.hidden)poll()}
      const unwatch=()=>{if(watchingVisibility){doc?.removeEventListener?.('visibilitychange',visibility);watchingVisibility=false}}
      return{
        getSnapshot:()=>snapshot,
        subscribe(listener){if(disposed)return()=>{};listeners.add(listener);if(listeners.size===1){if(doc?.addEventListener){doc.addEventListener('visibilitychange',visibility);watchingVisibility=true}visibility()}return()=>{listeners.delete(listener);if(!listeners.size){stop();unwatch();publish({...snapshot,available:false,events:[],inputReading:null,architectureVersion:undefined,connection:'paused'})}}},
        setSession(id,title=''){id=String(id||'');if(disposed)return;if(snapshot.sessionId===id){if(snapshot.sessionTitle!==title)publish({...snapshot,sessionTitle:title});return}stop();transport.setSession(id);publish({available:false,sessionId:id,sessionTitle:title,events:[],connection:!id?'no-session':doc?.hidden?'paused':'loading'});poll()},
        close(){stop();unwatch();disposed=true;listeners.clear();transport.dispose?.();snapshot=Object.freeze({available:false,sessionId:'',sessionTitle:'',events:[]})},
      }
    }

    // Numeric analytics shares host typography and semantic tokens; no third-party chart runtime.
    const ANALYTICS_CSS = `
.origin-stone.os-analytics-page{width:100%;max-width:none;min-width:0;min-height:0;height:100%;flex:1 1 auto;align-self:stretch;margin:0;overflow:auto;background:var(--dsw-alias-bg-layer-1);padding:28px clamp(16px,4%,56px)}
.os-analytics{--os-accent:var(--dsw-alias-brand-primary);--os-quiet:var(--dsw-alias-label-secondary);width:100%;max-width:1280px;margin:0 auto;min-width:0;container-type:inline-size}
.os-analytics .oa-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin:8px 0 24px}.os-analytics .oa-head h2{font-size:24px;letter-spacing:-.4px;margin-bottom:6px}.os-analytics .oa-head p{max-width:58ch}.os-analytics .oa-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.os-analytics .oa-tools label{font-weight:400;margin:0}.os-analytics .oa-tools select{max-width:200px}
.os-analytics .oa-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);overflow:hidden;background:var(--dsw-alias-settings-card-fill);margin:20px 0 12px}.os-analytics .oa-kpi{min-width:0;padding:20px 24px}.os-analytics .oa-kpi+.oa-kpi{border-left:1px solid var(--dsw-alias-border-l3)}.os-analytics .oa-kpi>span{font-size:13px;color:var(--os-quiet)}.os-analytics .oa-kpi strong{font-size:clamp(22px,2.5vw,30px);letter-spacing:-.6px;font-weight:600;display:block;font-variant-numeric:tabular-nums;margin:6px 0;white-space:nowrap}.os-analytics .oa-kpi p{font-size:12px;color:var(--os-quiet);margin:0}.os-analytics .oa-kpi[data-tone=warn] strong{color:var(--dsw-alias-state-warn-label)}
.os-analytics .oa-coverage{display:flex;gap:8px 20px;justify-content:space-between;flex-wrap:wrap;font-size:12px;color:var(--os-quiet);margin:12px 0 24px}.os-analytics .oa-tabs{display:flex;gap:24px;flex-wrap:wrap;border-bottom:1px solid var(--dsw-alias-border-l3);margin-bottom:24px}.os-analytics .oa-tabs button{border:0;border-bottom:2px solid transparent;background:transparent;border-radius:0;padding:12px 0;font-size:14px}.os-analytics .oa-tabs button[aria-pressed=true]{border-bottom-color:var(--os-accent);font-weight:600;color:var(--os-accent)}
.os-analytics .oa-two{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:24px;margin:24px 0}.os-analytics .oa-section{padding:22px 24px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);min-width:0;background:var(--dsw-alias-settings-card-fill)}.os-analytics .oa-section h3{font-size:16px;font-weight:600;margin:0 0 6px}.os-analytics .oa-section>p{font-size:12px;color:var(--os-quiet);margin-bottom:20px}.os-analytics .oa-section-wide{margin:24px 0}.os-analytics .oa-bar-row{display:grid;grid-template-columns:minmax(90px,.9fr) minmax(50px,1.5fr) minmax(70px,auto);align-items:center;gap:12px;margin:16px 0;font-size:13px}.os-analytics .oa-bar-name{overflow-wrap:anywhere;line-height:1.5}.os-analytics .oa-bar-value{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.os-analytics .oa-track{height:8px;border-radius:3px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}.os-analytics .oa-track i{display:block;height:100%;background:var(--os-accent);min-width:0;border-radius:3px}.os-analytics .oa-track[data-tone=muted] i{background:var(--os-quiet)}.os-analytics .oa-track[data-tone=warn] i{background:var(--dsw-alias-state-warn-label)}
.os-analytics .oa-table-scroll{overflow-x:auto;width:100%;margin:16px 0 0}.os-analytics .oa-table-scroll table{min-width:640px}.os-analytics table{border-collapse:collapse;width:100%;font-size:13px;text-align:left;line-height:1.5}.os-analytics th{color:var(--os-quiet);font-weight:500;background:var(--dsw-alias-bg-layer-2);white-space:nowrap}.os-analytics td,.os-analytics th{padding:12px 14px;border-bottom:1px solid var(--dsw-alias-border-l3);vertical-align:top}.os-analytics td{overflow-wrap:anywhere;max-width:280px}.os-analytics td.oa-numeric{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.os-analytics td small{display:block;max-width:260px}.os-analytics tr:last-child td{border-bottom:0}.os-analytics .oa-row-button{padding:0;min-height:32px;background:transparent;border:0;text-align:left;text-decoration:underline;text-underline-offset:4px}.os-analytics .oa-badge{display:inline-block;padding:3px 8px;font-size:12px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xs);color:var(--os-quiet);line-height:1.5}.os-analytics .oa-explainer{padding:12px 16px;border-left:3px solid var(--os-accent);background:var(--dsw-alias-bg-layer-2);font-size:13px;line-height:1.7;margin:20px 0}.os-analytics .oa-explainer p{margin:0}.os-analytics .oa-chart{margin:16px 0 0}.os-analytics .oa-chart svg{display:block;width:100%;height:auto}.os-analytics .oa-chart text{font:12px var(--dsw-font-family);fill:var(--os-quiet)}.os-analytics .oa-legend{display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:var(--os-quiet);margin:12px 0}.os-analytics .oa-legend i{display:inline-block;width:20px;border-top:3px solid var(--os-accent);margin-right:6px;vertical-align:middle}.os-analytics .oa-legend .oa-dashed{border-top:2px dashed var(--os-quiet)}.os-analytics .oa-empty{padding:24px 0;color:var(--os-quiet);font-size:13px;line-height:1.7}.os-analytics .oa-price-form{padding:20px;background:var(--dsw-alias-bg-layer-2);border-radius:var(--dsw-radius-sm);margin-top:20px}.os-analytics .oa-price-form .os-grid{margin:12px 0}.os-analytics .oa-price-form label{font-size:13px}.os-analytics .oa-price-form input,.os-analytics .oa-price-form select{width:100%;background:var(--dsw-alias-settings-card-fill)}.os-analytics .oa-detail{margin-top:16px;border-top:1px solid var(--dsw-alias-border-l3);padding-top:16px}.os-analytics .oa-detail dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 16px;font-size:13px}.os-analytics .oa-detail dd{margin:0;overflow-wrap:anywhere}.os-analytics .oa-detail dt{color:var(--os-quiet)}.os-analytics .oa-foot{font-size:12px;color:var(--os-quiet);border-top:1px solid var(--dsw-alias-border-l3);padding-top:16px;margin-top:28px}
/* Reuse the existing form tokens; the four-rate preview fits its own narrow panel. */
.os-analytics .oa-price-preview table{min-width:0;table-layout:fixed}.os-analytics .oa-price-preview th{white-space:normal;overflow-wrap:anywhere}.os-analytics .oa-price-preview td,.os-analytics .oa-price-preview th{padding:12px 8px}.os-analytics .oa-price-preview th:first-child{width:28%}
@container(max-width:1000px){.os-analytics .oa-kpi{padding:16px}.os-analytics .oa-two{grid-template-columns:minmax(0,1fr)}.os-analytics .oa-head{flex-direction:column}.os-analytics .oa-head .oa-tools{width:100%}}
.os-analytics .oa-kpi strong{font-size:clamp(18px,3cqi,30px);white-space:normal;overflow-wrap:anywhere}.os-analytics .oa-kpi .oa-range{font-size:clamp(18px,2.4cqi,24px)}.os-analytics .oa-range span{display:block}.os-analytics .oa-range small{display:block;font-size:12px;font-weight:400;letter-spacing:0;color:var(--os-quiet)}.os-analytics dl.oa-detail{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 16px;font-size:13px}
@container(max-width:720px){.os-analytics .oa-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.os-analytics .oa-kpi:nth-child(3){border-left:0}.os-analytics .oa-kpi:nth-child(n+3){border-top:1px solid var(--dsw-alias-border-l3)}.os-analytics .oa-section{padding:18px 14px}.os-analytics .oa-tabs{gap:16px}.os-analytics .oa-head h2{font-size:22px}.os-analytics .oa-bar-row{grid-template-columns:minmax(70px,1fr) minmax(30px,1fr) auto;gap:8px}.os-analytics .oa-tools select{max-width:100%}.os-analytics .oa-detail dl{grid-template-columns:minmax(0,1fr)}.os-analytics .oa-detail dd{margin-bottom:8px}}
@media(max-width:600px){.origin-stone.os-analytics-page{padding:16px}}
`
    // Offline Saira Latin display subset. See licenses/Saira-OFL.txt in this package.
    const ANALYTICS_FONT = [
      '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',
      'enySrzT+gWnr72L6u3IRAA==',
    ].join('')
    // Palette and layout follow the approved usage preview. Decorative lines are original CSS.
    const ANALYTICS_DESIGN_CSS = `
@font-face{font-family:'Origin Stone Saira';src:url('data:font/woff2;base64,${ANALYTICS_FONT}') format('woff2');
  font-weight:100 900;font-stretch:50% 125%;font-display:swap;unicode-range:U+0020-007E,U+00A5,U+2014,U+2212}
.origin-stone.os-analytics-page{padding:0;background:var(--dsw-alias-bg-layer-1);overflow-anchor:none}
.os-analytics[data-oa-theme]{
  --oa-header:#161616;--oa-header-text:#edede8;--oa-field:#d6d4d5;--oa-field-ink:#252621;
  --oa-card:#1d1d1b;--oa-raised:#272724;--oa-ink:#edede8;--oa-muted:#babbb1;
  --oa-line:#52544a;--oa-band:#dedcdd;--oa-signal:#a7c64e;--oa-rise:#b1ce54;--oa-fall:#71b5a7;
  --oa-seg-1:#6f8a00;--oa-seg-2:#a7c64e;--oa-seg-3:#c6da6b;--oa-seg-4:#dedcdd;
  --oa-display:'Origin Stone Saira','Segoe UI',var(--dsw-font-family,sans-serif);
  --os-accent:var(--oa-rise);--os-quiet:var(--oa-muted);
  container:oa-surface / inline-size;max-width:1560px;background:var(--oa-field);color:var(--oa-field-ink);
  font-size:13px;line-height:1.55;isolation:isolate;
}
body:not([data-ds-dark-theme]) .os-analytics[data-oa-theme=industrial]{
  --oa-header:#d8d6d7;--oa-header-text:#1d1d1b;--oa-field:#efeeee;
  --oa-card:#f3f2f1;--oa-raised:#e9e8e7;--oa-ink:#1d1d1b;--oa-muted:#53544c;
  --oa-line:#a8aa9e;--oa-band:#e5e4e4;--oa-rise:#506500;--oa-fall:#27685d;
}
.os-analytics[data-oa-theme=wuling]{
  --oa-header:#141c1a;--oa-header-text:#f2f5ef;--oa-field:#1a2321;--oa-field-ink:#f2f5ef;
  --oa-card:#25322e;--oa-raised:#1b2522;--oa-ink:#f2f5ef;--oa-muted:#bbc9c0;
  --oa-line:#56685f;--oa-band:#30433a;--oa-signal:#c4d78d;--oa-rise:#c4d78d;--oa-fall:#79c2af;
  --oa-seg-1:#608f76;--oa-seg-2:#a9c784;--oa-seg-3:#c4d78d;--oa-seg-4:#e0e6d2;
}
body:not([data-ds-dark-theme]) .os-analytics[data-oa-theme=wuling]{
  --oa-header:#f4f1ec;--oa-header-text:#1c2624;--oa-field:#f3e5e1;--oa-field-ink:#1c2624;
  --oa-card:#fffdfa;--oa-raised:#f7f3ee;--oa-ink:#1c2624;--oa-muted:#4a5a56;
  --oa-line:#a3ad9e;--oa-band:#e2ebd5;--oa-rise:#425b47;--oa-fall:#9c4a33;
}
.os-analytics[data-oa-theme=ink]{
  --oa-header:#141112;--oa-header-text:#f3f8f6;--oa-field:#1f1c1d;--oa-field-ink:#f3f8f6;
  --oa-card:#2c2a29;--oa-raised:#1a1718;--oa-ink:#f3f8f6;--oa-muted:#c7c8c2;
  --oa-line:#686458;--oa-band:#34322d;--oa-signal:#acb98f;--oa-rise:#b5c79a;--oa-fall:#e18f7a;
  --oa-seg-1:#829371;--oa-seg-2:#acb98f;--oa-seg-3:#c6bb7e;--oa-seg-4:#e5e8db;
}
body:not([data-ds-dark-theme]) .os-analytics[data-oa-theme=ink]{
  --oa-header:#efefec;--oa-header-text:#141112;--oa-field:#f3f8f6;--oa-field-ink:#141112;
  --oa-card:#fbfcfa;--oa-raised:#f1f3f0;--oa-ink:#141112;--oa-muted:#55595b;
  --oa-line:#a4a89c;--oa-band:#e5eadd;--oa-rise:#576645;--oa-fall:#a54837;
}
.os-analytics[data-oa-theme] .oa-head{
  margin:0;padding:14px 18px;min-height:74px;align-items:center;background:var(--oa-header);color:var(--oa-header-text);
  border-bottom:2px solid var(--oa-signal);
}
.os-analytics[data-oa-theme=industrial] .oa-head{
  background-image:repeating-linear-gradient(135deg,transparent 0 32px,color-mix(in srgb,var(--oa-signal) 16%,transparent) 32px 33px,transparent 33px 39px);
  background-repeat:no-repeat;background-size:56% 24px;background-position:right bottom;
}
.os-analytics[data-oa-theme=wuling] .oa-head{box-shadow:inset 0 -8px var(--oa-band)}
.os-analytics[data-oa-theme=ink] .oa-head{border-bottom:2px solid var(--oa-rise)}
.os-analytics[data-oa-theme] .oa-head h2{font-size:22px;line-height:1.15;letter-spacing:0;margin:0 0 5px;color:inherit}
.oa-head .oa-eyebrow{display:flex;align-items:center;gap:8px;color:inherit;font-size:11px;margin-bottom:5px}
.oa-eyebrow::before{content:"";width:8px;height:8px;background:var(--oa-signal);transform:rotate(45deg);flex:none}
.os-analytics[data-oa-theme] .oa-head .os-hint{color:inherit;opacity:.84;margin:0}
.oa-window{flex:none;display:flex;align-items:center;gap:10px;color:inherit;font-variant-numeric:tabular-nums}
.oa-window svg{width:39px;height:39px;flex:none;transform:rotate(-90deg);color:var(--oa-signal)}
.oa-window b,.oa-window small{display:block}
.oa-window b{font:700 19px/1.1 var(--oa-display);font-stretch:112%}
.oa-window small{font-size:11px}
.os-analytics[data-oa-theme] .oa-command{
  display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding:0 12px 8px;
  background:var(--oa-header);color:var(--oa-header-text);
}
.os-analytics[data-oa-theme] .oa-tabs{margin:0;gap:3px;border:0;flex:1 1 auto}
.os-analytics[data-oa-theme] .oa-tabs button{
  flex:1 0 auto;min-height:44px;min-width:88px;border:0;border-top:3px solid transparent;
  padding:6px 10px;border-radius:0;background:transparent;color:inherit;font-weight:600;
}
.os-analytics[data-oa-theme] .oa-tabs button[aria-pressed=true]{
  border-top-color:var(--oa-signal);background:var(--oa-band);color:var(--oa-ink);
}
.os-analytics[data-oa-theme=industrial] .oa-tabs button[aria-pressed=true]{color:#1d1d1b}
.os-analytics[data-oa-theme] .oa-tabs button small{display:block;color:inherit;font:600 10px/1.2 var(--oa-display);font-stretch:125%;letter-spacing:.14em;opacity:.83}
.os-analytics[data-oa-theme] .oa-tools{color:inherit;gap:6px}
.os-analytics[data-oa-theme] :is(button,select,input){
  box-sizing:border-box;min-height:32px;min-width:0;border:1px solid var(--oa-line);border-radius:2px;
  background:var(--oa-raised);color:var(--oa-ink);font:inherit;
}
.os-analytics[data-oa-theme] button{padding:4px 9px;cursor:pointer}
.os-analytics[data-oa-theme] select{padding:4px 7px}
.os-analytics[data-oa-theme] button:disabled{opacity:.6;cursor:default}
.os-analytics[data-oa-theme] button:hover:not(:disabled){box-shadow:inset 0 -2px var(--oa-signal)}
.os-analytics[data-oa-theme] .oa-section-head button[aria-pressed=true]{border-color:var(--oa-rise);box-shadow:inset 0 -2px var(--oa-signal)}
.os-analytics[data-oa-theme] :is(button,select,input,summary,a):focus-visible{outline:2px solid currentColor;outline-offset:2px}
.os-analytics[data-oa-theme] .oa-badge{color:inherit;border-color:var(--oa-line);border-radius:2px}
.os-analytics[data-oa-theme] .oa-field{padding:16px 18px 20px;min-width:0}
.os-analytics[data-oa-theme] .oa-kpis{
  gap:10px;margin:0 0 10px;overflow:visible;border:0;border-radius:0;background:transparent;
}
.os-analytics[data-oa-theme] .oa-kpi{
  display:flex;flex-direction:column;min-height:108px;overflow:hidden;position:relative;
  box-sizing:border-box;border:1px solid var(--oa-line);border-radius:4px;padding:10px 12px 14px;
  background:var(--oa-card);color:var(--oa-ink);
}
.os-analytics[data-oa-theme] .oa-kpi::after{
  content:"";position:absolute;inset:auto 0 0;height:5px;background:var(--oa-signal);
}
.os-analytics[data-oa-theme] .oa-kpi[data-state=unknown]::after{background:var(--oa-line)}
.os-analytics[data-oa-theme=industrial] .oa-kpi[data-state=known]::after{height:7px;background:linear-gradient(90deg,#c6da6b,#a7c64e 65%,#6f8a00)}
.os-analytics[data-oa-theme] .oa-kpi>span,.os-analytics[data-oa-theme] .oa-kpi p{color:var(--oa-muted)}
.os-analytics[data-oa-theme] .oa-kpi strong{
  margin:3px 0 5px;color:var(--oa-ink);font:700 clamp(20px,2.6cqi,35px)/1.18 var(--oa-display);
  font-stretch:112%;font-variant-numeric:tabular-nums;letter-spacing:0;
}
.os-analytics[data-oa-theme] .oa-kpi .oa-range{font-size:clamp(17px,2cqi,26px)}
.os-analytics[data-oa-theme] .oa-kpi .oa-range span{display:inline}
.os-analytics[data-oa-theme] .oa-range small{display:inline;margin:0 6px}
.os-analytics[data-oa-theme] .oa-coverage{color:var(--oa-field-ink);justify-content:flex-start;gap:4px 16px;margin:8px 0 12px}
.os-analytics[data-oa-theme] .oa-two{gap:12px;margin:12px 0;grid-template-columns:repeat(2,minmax(0,1fr))}
.os-analytics[data-oa-theme] :is(.oa-section,.oa-status){
  border:1px solid var(--oa-line);border-radius:4px;padding:0 12px 12px;color:var(--oa-ink);
  background:var(--oa-card);min-width:0;
}
.os-analytics[data-oa-theme] .oa-status{padding:12px;margin:12px 0}
.os-analytics[data-oa-theme] .oa-status[data-warning=true]{border-inline-start:4px solid var(--oa-fall)}
.os-analytics[data-oa-theme] .oa-status p{margin:4px 0}
.os-analytics[data-oa-theme] .oa-section-wide{margin:12px 0}
.os-analytics[data-oa-theme] .oa-section>h3,.os-analytics[data-oa-theme] .oa-section-head{
  margin:0 -12px 10px;padding:8px 12px;border-inline-start:3px solid var(--oa-signal);
  font-size:15px;font-weight:700;line-height:1.35;background:var(--oa-band);color:var(--oa-ink);
}
.os-analytics[data-oa-theme=industrial] :is(.oa-section>h3,.oa-section-head){color:#1d1d1b}
.os-analytics[data-oa-theme] .oa-section-head{display:flex;gap:6px 12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.os-analytics[data-oa-theme] .oa-section-head h3{font:inherit;color:inherit;margin:0}
.os-analytics[data-oa-theme] .oa-section>p{margin-bottom:10px}
.os-analytics[data-oa-theme] :is(.oa-section p,.oa-section .os-hint,.oa-section .oa-empty,.oa-detail dt,.oa-legend){color:var(--oa-muted)}
.os-analytics[data-oa-theme] .oa-field>.os-hint{color:var(--oa-field-ink)}
.os-analytics[data-oa-theme] :is(.oa-section a,.oa-section a:visited){color:var(--oa-rise)}
.os-analytics[data-oa-theme] .oa-bar-row{grid-template-columns:minmax(0,1fr) max-content;gap:4px 8px;margin:8px 0}
.os-analytics[data-oa-theme] .oa-bar-value{font:600 12px var(--oa-display);font-stretch:112%;grid-area:1 / 2}
.os-analytics[data-oa-theme] .oa-track{grid-column:1 / -1;height:5px;border-radius:0;background:var(--oa-line)}
.os-analytics[data-oa-theme] .oa-track i,.os-analytics[data-oa-theme] .oa-track[data-tone=muted] i{border-radius:0;background:var(--oa-signal)}
.oa-stack{display:flex;min-height:21px;margin:12px 0 8px}
.oa-stack>span{min-width:0}
.oa-stack-legend{display:flex;gap:5px 14px;flex-wrap:wrap;margin:8px 0 12px;padding:0;list-style:none;color:var(--oa-muted)}
.oa-stack-legend span{display:inline-block;width:8px;height:8px;margin-right:5px}
.os-analytics[data-oa-theme] :is(.oa-stack-legend b,.oa-numeric,.oa-detail dd){font-variant-numeric:tabular-nums;color:var(--oa-ink)}
.os-analytics[data-oa-theme] .oa-chart{margin:8px 0 0}
.os-analytics[data-oa-theme] .oa-chart svg{width:100%;height:clamp(140px,28cqi,295px)}
.os-analytics[data-oa-theme] .oa-chart text{font:12px var(--oa-display);fill:var(--oa-muted)}
.os-analytics[data-oa-theme] .oa-legend{gap:6px 14px;margin:8px 0}
.os-analytics[data-oa-theme] .oa-legend i{border-top-color:var(--oa-rise)}
.os-analytics[data-oa-theme] .oa-legend .oa-fall{border-top-color:var(--oa-fall)}
.os-analytics[data-oa-theme] .oa-legend .oa-dashed{border-top-color:var(--oa-muted)}
.os-analytics[data-oa-theme] .oa-table-scroll{margin-top:10px}
.os-analytics[data-oa-theme] th{background:var(--oa-raised);color:var(--oa-muted)}
.os-analytics[data-oa-theme] :is(td,th){border-color:var(--oa-line);padding:8px 10px}
.os-analytics[data-oa-theme] .oa-row-button{border:0;background:transparent;padding:0}
.os-analytics[data-oa-theme] :is(.oa-explainer,.oa-price-form){background:var(--oa-raised);color:var(--oa-ink);border-color:var(--oa-signal);border-radius:2px}
.os-analytics[data-oa-theme] :is(.oa-explainer p,.oa-price-form p){color:inherit}
.os-analytics[data-oa-theme] .oa-price-preview :is(th,td){padding:8px 6px}
.os-analytics[data-oa-theme] .oa-foot{margin-top:14px;border-color:var(--oa-line);color:var(--oa-field-ink)}
@container oa-surface (max-width:1000px){
  .os-analytics[data-oa-theme] .oa-two{grid-template-columns:minmax(0,1fr)}
  .os-analytics[data-oa-theme] .oa-head{align-items:flex-start}
}
@container oa-surface (max-width:720px){
  .os-analytics[data-oa-theme] .oa-field{padding:10px}
  .os-analytics[data-oa-theme] .oa-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}
  .os-analytics[data-oa-theme] .oa-tabs button{min-width:0}
  .os-analytics[data-oa-theme] .oa-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
  .os-analytics[data-oa-theme] .oa-head{flex-direction:column;gap:8px}
}
@media(prefers-reduced-motion:reduce){.os-analytics[data-oa-theme] :is(button,select,input){animation:none;transition:none}}
`
    function createAnalytics(transport) {
      const themes = [['industrial', '终末地工业'], ['wuling', '武陵城'], ['ink', '祀·水墨']]
      const themeKey = 'origin-stone:usage-theme'
      const dailySeries = [['tokens', '总用量'], ['input', '未缓存输入'], ['cacheRead', '缓存读取'], ['output', '模型输出']]
      const n = value => Number.isFinite(value) ? Math.round(value).toLocaleString('zh-CN') : '未知'
      const compact = value => !Number.isFinite(value) ? '未知' : value >= 1e6 ? `${(value / 1e6).toFixed(2)} M` : value >= 1e3 ? `${(value / 1e3).toFixed(1)} K` : n(value)
      const yuan = value => Number.isFinite(value) ? `${value < 0 ? '−' : ''}¥${Math.abs(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}` : '未知'
      const date = value => value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '未知'
      const names = { system: '系统指令', toolDefinitions: '工具定义', user: '用户消息', assistant: 'AI 历史回复', toolResults: '工具返回内容', memory: '源石注入资料', guidance: '上下文整理提示', checkpoint: '压缩摘要', other: '其他输入' }
      const assumption = { 'conditional-base-rate': '含阶梯／时段条件，仅按基础价参考', 'cache-read-at-input-rate': '缓存读取价缺失，暂按输入价', 'cache-write-at-input-rate': '缓存写入价缺失，暂按输入价' }
      function Empty({ children }) { return h('p', { className: 'oa-empty' }, children) }
      function Bars({ rows, unit = 'token' }) {
        const max = Math.max(1, ...rows.map(row => row.value)), sum = rows.reduce((a, b) => a + b.value, 0)
        return rows.length && sum ? h('div', {}, ...rows.map((row, index) => h('div', { className: 'oa-bar-row', key: row.id || row.label }, h('span', { className: 'oa-bar-name' }, row.label), h('div', { className: 'oa-track', 'data-tone': row.tone || (index ? 'muted' : '') }, h('i', { style: { width: `${100 * row.value / max}%` } })), h('span', { className: 'oa-bar-value' }, unit === 'CNY' ? yuan(row.value) : n(row.value))))) : h(Empty, {}, '还没有可展示的已报告用量。')
      }
      function Stack({ analytics }) {
        const parts = [
          ['缓存读取', analytics?.cacheRead], ['未缓存输入', analytics?.input],
          ['模型输出', analytics?.output], ['缓存写入', analytics?.cacheWrite],
        ].map(([label, value], i) => ({ label, value, color: `var(--oa-seg-${i + 1})` }))
        const total = parts.reduce((sum, part) => sum + (part.value || 0), 0)
        if (!analytics?.completeCalls || total <= 0) return h(Empty, {}, '还没有用量完整的调用。')
        return h(React.Fragment, {},
          h('div', { className: 'oa-stack', 'aria-hidden': 'true' }, ...parts.filter(part => part.value > 0).map(part =>
            h('span', { key: part.label, style: { flexBasis: `${100 * part.value / total}%`, background: part.color } }))),
          h('ul', { className: 'oa-stack-legend', 'aria-label': '输入与输出分项' }, ...parts.map(part =>
            h('li', { key: part.label }, h('span', { style: { background: part.color } }), part.label, ' ', h('b', {}, n(part.value))))))
      }
      function Trend({ rows, comparison = false, showBefore = comparison, seriesLabel, events = [] }) {
        if (!rows.some(row => Number.isFinite(row.after) || showBefore && Number.isFinite(row.before))) {
          return h(Empty, {}, '新请求完成后，这里会出现趋势。历史缺失不会补成零。')
        }
        const left = 61, right = 810, top = 22, bottom = 172
        const dates = rows.map(row => Date.parse(row.at))
        const validDates = dates.filter(Number.isFinite)
        const first = Math.min(...validDates), last = Math.max(...validDates)
        const timed = validDates.length === rows.length && last > first
        const timeX = at => left + (at - first) * (right - left) / (last - first)
        const x = i => timed ? timeX(dates[i]) : rows.length === 1 ? (left + right) / 2 : left + i * (right - left) / (rows.length - 1)
        const max = Math.max(1, ...rows.flatMap(row => [row.after || 0, showBefore ? row.before || 0 : 0]))
        const y = value => bottom - value / max * (bottom - top)
        // Horizontal tangents keep each segment within its measured endpoints.
        const curve = (a, b) => {
          const middle = (a.x + b.x) / 2
          return `C ${middle} ${a.y}, ${middle} ${b.y}, ${b.x} ${b.y}`
        }
        const line = (key, dashed) => {
          const segments = []
          let points = []
          rows.forEach((row, i) => {
            if (Number.isFinite(row[key])) points.push({ x: x(i), y: y(row[key]), value: row[key] })
            else if (points.length) { segments.push(points); points = [] }
          })
          if (points.length) segments.push(points)
          return segments.map((segment, i) => {
            const start = segment[0], end = segment.at(-1)
            if (segment.length === 1) return h('circle', { key: key + i, cx: start.x, cy: start.y, r: 3, fill: dashed ? 'var(--oa-muted)' : 'var(--oa-rise)' })
            const spans = segment.slice(1).map((point, j) => curve(segment[j], point))
            return h('g', { key: key + i },
              !dashed ? h('path', { d: `M ${start.x} ${start.y} ${spans.join(' ')} L ${end.x} ${bottom} H ${start.x} Z`, fill: 'var(--oa-rise)', opacity: .18 }) : null,
              ...spans.map((path, j) => {
                const from = segment[j], to = segment[j + 1]
                const tone = dashed || to.value === from.value ? 'muted' : to.value > from.value ? 'rise' : 'fall'
                return h('path', { key: j, d: `M ${from.x} ${from.y} ${path}`, fill: 'none', stroke: `var(--oa-${tone})`,
                  strokeWidth: dashed ? 1.7 : 2.4, strokeDasharray: dashed ? '6 4' : undefined, strokeLinecap: 'round', vectorEffect: 'non-scaling-stroke' })
              }))
          })
        }
        const marks = timed ? events.filter(row => row.status === 'committed' && Date.parse(row.at) >= first && Date.parse(row.at) <= last) : []
        return h('figure', { className: 'oa-chart' },
          h('svg', { viewBox: '0 0 840 200', role: 'img', 'aria-label': comparison ? '每次请求压缩前后输入估计，数值见请求明细' : `每日已报告 token 趋势，${seriesLabel}` },
            ...[0, .5, 1].map(fraction => h('g', { key: fraction },
              h('line', { x1: left, x2: right, y1: y(max * fraction), y2: y(max * fraction), stroke: 'var(--oa-line)', strokeDasharray: fraction ? '3 4' : undefined }),
              h('text', { x: left - 9, y: y(max * fraction) + 4, textAnchor: 'end' }, compact(max * fraction)))),
            ...line('after', false), ...(showBefore ? line('before', true) : []),
            ...marks.map((row, i) => {
              const px = timeX(Date.parse(row.at))
              return h('line', { key: i, x1: px, x2: px, y1: top, y2: bottom, stroke: 'var(--oa-signal)', strokeDasharray: '2 4' }, h('title', {}, `压缩提交 · ${date(row.at)}`))
            }),
            h('text', { x: x(0), y: 193, textAnchor: rows.length === 1 ? 'middle' : 'start' }, rows[0].label || '较早请求'),
            rows.length > 1 ? h('text', { x: right, y: 193, textAnchor: 'end' }, rows.at(-1).label || '最近请求') : null),
          h('figcaption', { className: 'oa-legend' },
            h('span', {}, comparison ? '当前输入估计' : seriesLabel),
            h('span', {}, h('i'), '上升'), h('span', {}, h('i', { className: 'oa-fall' }), '下降'),
            showBefore ? h('span', {}, h('i', { className: 'oa-dashed' }), '展开原文估计') : null,
            marks.length ? h('span', {}, `图中标记 ${marks.length} 次压缩提交`) : null))
      }
      function WindowMeter({ budget, session }) {
        if (!session || budget?.sessionId !== session) return null
        const limit = budget.physicalWindow ?? (budget.modelCapacityKnown ? budget.contextWindow : null)
        const input = budget.inputUpperBoundTokens ?? budget.inputTokens
        const hasLimit = Number.isFinite(limit) && limit > 0
        const ratio = hasLimit && Number.isFinite(input) && input >= 0 && budget.completeInputKnown !== false ? input / limit : null
        return h('div', { className: 'oa-window' },
          ratio !== null ? h('svg', { viewBox: '0 0 42 42', 'aria-hidden': 'true' },
            h('circle', { cx: 21, cy: 21, r: 17, fill: 'none', strokeWidth: 3, stroke: 'currentColor', opacity: .25 }),
            h('circle', { cx: 21, cy: 21, r: 17, fill: 'none', strokeWidth: 3, stroke: 'currentColor', pathLength: 100,
              strokeDasharray: `${Math.min(100, 100 * ratio)} 100` })) : null,
          h('div', {}, h('b', {}, ratio === null ? '未知' : `${(100 * ratio).toFixed(1)}%`),
            h('small', {}, `最近请求窗口占用估计 · 上限 ${hasLimit ? n(limit) : '未知'}`)))
      }
      function Table({ headers, rows, label }) { return h('div', { className: 'oa-table-scroll', tabIndex: 0, role: 'region', 'aria-label': label }, h('table', {}, h('thead', {}, h('tr', {}, ...headers.map((title, i) => h('th', { key: i, scope: 'col' }, title)))), h('tbody', {}, ...rows.map((cells, i) => h('tr', { key: i }, ...cells.map((cell, j) => h('td', { key: j, className: typeof cell === 'number' ? 'oa-numeric' : undefined }, typeof cell === 'number' ? n(cell) : cell))))))) }
      function Dashboard({ session = '', initialScope = 'session', embedded = false, title = '', sessionNames = {} }) {
        const [scope, setScope] = React.useState(initialScope), [period, setPeriod] = React.useState('all'), [tab, setTab] = React.useState('usage')
        const [theme, setTheme] = React.useState(() => {
          try {
            const saved = localStorage.getItem(themeKey)
            if (themes.some(([id]) => id === saved)) return saved
          } catch {}
          return 'industrial'
        })
        const [daily, setDaily] = React.useState('tokens')
        const [showBefore, setShowBefore] = React.useState(true), [showMarks, setShowMarks] = React.useState(true)
        const chooseTheme = event => {
          const next = event.target.value
          setTheme(next)
          try { localStorage.setItem(themeKey, next) } catch {}
        }
        const [data, setData] = React.useState(null), [error, setError] = React.useState(''), [loading, setLoading] = React.useState(false), [notice, setNotice] = React.useState('')
        const [edit, setEdit] = React.useState(null), [selected, setSelected] = React.useState(''), [routeFilter, setRouteFilter] = React.useState(''), [purposeFilter, setPurposeFilter] = React.useState('')
        const [compressionQuote, setCompressionQuote] = React.useState(null)
        const [templates, setTemplates] = React.useState([]), [templatesLoading, setTemplatesLoading] = React.useState(false), [templatesError, setTemplatesError] = React.useState('')
        const generation = React.useRef(0), request = React.useRef(null), alive = React.useRef(false)
        const load = async () => {
          if (request.current) return
          const controller = new AbortController(), current = generation.current; request.current = controller; setLoading(true)
          try { const [report, status] = await Promise.all([transport.call('context_usage', { operation: 'report', scope, period }, controller.signal), transport.call('status', {}, controller.signal)])
            if (!alive.current || current !== generation.current) return
            setData({ ...report, control: status.contextControl, budget: status.budget }); setError('')
          } catch (e) { if (!controller.signal.aborted && current === generation.current && alive.current) setError(messageOf(e)) }
          finally { if (request.current === controller) request.current = null; if (alive.current && current === generation.current) setLoading(false) }
        }
        React.useEffect(() => { alive.current = true; generation.current++; request.current?.abort(); request.current = null; setData(null); setSelected(''); setEdit(null); setRouteFilter(''); setPurposeFilter(''); setCompressionQuote(null); setNotice(''); load()
          const timer = setInterval(() => { if (document.visibilityState === 'visible') load() }, 60000)
          return () => { alive.current = false; generation.current++; clearInterval(timer); request.current?.abort(); request.current = null }
        }, [session, scope, period])
        React.useEffect(() => {
          if (tab !== 'prices') return
          const controller = new AbortController(); setTemplatesLoading(true); setTemplatesError('')
          transport.call('context_usage', { operation: 'price-templates' }, controller.signal).then(value => {
            if (!Array.isArray(value?.templates)) throw new Error('价格模板返回无效')
            if (!controller.signal.aborted) setTemplates(value.templates)
          }).catch(e => { if (!controller.signal.aborted) setTemplatesError(messageOf(e)) })
            .finally(() => { if (!controller.signal.aborted) setTemplatesLoading(false) })
          return () => controller.abort()
        }, [tab, session, scope, data?.catalog?.version])
        const action = async (args, message) => { if (request.current) return; const controller = new AbortController(), current = generation.current; request.current = controller; setLoading(true)
          try { const value = await transport.call('context_usage', args, controller.signal); if (!alive.current || current !== generation.current) return
            if (args.operation === 'set-price' && scope === 'session') setCompressionQuote(JSON.stringify([value.provider, value.model]))
            setNotice(value?.warnings?.length ? value.warnings.join('；') : message); setError(''); setEdit(null) }
          catch(e) { if (alive.current && current === generation.current && !controller.signal.aborted) setError(messageOf(e)) }
          finally { if (request.current === controller) request.current = null; if (alive.current && current === generation.current) { setLoading(false); load() } }
        }
        const a = data?.analytics, money = data?.money, catalog = data?.catalog
        const currentCall = a?.calls?.find(call => call.id === selected)
        const parts = Object.entries(a?.attribution?.parts || {}).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1])
        const calls = (a?.calls || []).filter(call => (!routeFilter || JSON.stringify([call.provider, call.model]) === routeFilter) && (!purposeFilter || call.purpose === purposeFilter))
        const net = money?.netRangeCny, knownNet = money?.knownNetRangeCny, shownNet = net || knownNet
        const range = shownNet ? h('span', { className: 'oa-range' }, h('span', {}, yuan(shownNet.low)), h('small', {}, '至'), h('span', {}, yuan(shownNet.high))) : '暂无可估算部分'
        const moneyCoverage = money?.coverage
        const effect = data?.compressionEffect
        const reduction = effect?.committedReduction
        const valuedTokens = effect?.valuedTokens ?? 0
        const remainingTokens = (reduction ?? 0) - valuedTokens
        const quoteChoices = remainingTokens > 0 ? (data?.routes || []).flatMap(({ provider, model, price }) => {
          const rate = price?.input * price?.fxCny
          return Number.isFinite(rate) && rate >= 0 ? [{ key: JSON.stringify([provider, model]), label: `${model} · ${provider}`, rate, custom: !price.automatic }] : []
        }) : []
        const customQuotes = quoteChoices.filter(quote => quote.custom)
        const defaultQuote = scope === 'session' && customQuotes.length === 1 ? customQuotes[0] : null
        const chosenQuote = compressionQuote === null ? defaultQuote : quoteChoices.find(quote => quote.key === compressionQuote)
        const valueCny = chosenQuote
          ? (effect.estimatedValueCny ?? 0) + remainingTokens * chosenQuote.rate / 1e6
          : effect?.estimatedValueCny
        const currentPriceTokens = (effect?.currentPriceTokens ?? 0) + (chosenQuote ? remainingTokens : 0)
        const valueHint = valueCny != null
          ? `已折算 ${n(chosenQuote ? reduction : valuedTokens)} / ${n(reduction)} Token${currentPriceTokens ? `，其中 ${n(currentPriceTokens)} 按现价估算` : effect.inferredCount ? `，含 ${n(effect.inferredCount)} 次历史估价` : ''}`
          : reduction > 0 ? '缺少可用的主模型输入价' : '有压缩缩减后可折算'
        const missingMoney = (missing, names) => Object.entries(missing || {}).filter(([, count]) => count > 0).map(([key, count]) => `${names[key]} ${n(count)} 次`).join('，') || '无'
        const contextState = value => ({ candidate: '已估算候选', offered: '已提供候选', suggested: '已登记建议', requested: '已选中候选', measured: '已观察',
          deferred: '已延后，原文保留', 'planning-budget': '本步已停止选区', 'unavailable-originals': '原文不可用', 'invalid-keep-refs': '保留项无效',
          'no-safe-alternative': '没有能保留证据的替代范围', sent: '已提示', queued: '已排队', running: '执行中', preparing: '分段准备中，原文保留', committed: '已提交', failed: '失败', cancelled: '已取消', cooldown: '冷却中', 'no-benefit': '收益不足，保留原文', 'circuit-open': '重复失败，已暂停重试', 'retry-ready': '服务已恢复，可重新整理', 'stale-candidate': '候选过期', read: '已回读', 'budget-refused': '预算不足', blocked: '来源或所有权待复核', 'native-switched-checkpoint-unavailable': '历史已切换，登记待恢复', ready: '已回落至整理水位', 'compression-pending': '仍高于整理水位，任务可继续', 'capacity-refused': '超过模型容量，未发送', delivered: '已注入', empty: '无可注入资料', unchanged: '沿用已有资料', 'budget-held': '本步预算不足', stale: '查询或来源已变，结果未采用', invalidated: '已提示旧来源失效' })[value] || value || '未知'
        const contextCode = code => ({ CONTEXT_HOT_PATH_BUDGET: '本步已达到前台等待上限，保留原文，已启动的准备可继续。', CONTEXT_QUALITY_SUMMARY_BUDGET: '本步的摘要预算不足，保留原文，后续步骤可重新评估。', CONTEXT_SUMMARY_INVALID_OBJECT: '摘要已返回，但字段、长度或来源引用未通过校验；原文保留，不计压缩成功。后续已有重试会按具体错误纠正，达到上限仍暂停。', CONTEXT_PREPARING: '已校验的摘要分段暂存在本次运行中，将在后续安全步骤继续；全部完成前保留原文，不计压缩成功。', CONTEXT_SUMMARY_TIMEOUT: '摘要达到截止时间；已完成分段可复用。连续失败后只开放有限次数的延后重试。', CONTEXT_SUMMARY_CANCELLED: '摘要调用被上层取消；原文保留，不计作压缩成功。', CONTEXT_SUMMARY_OUTPUT_LIMIT: '摘要输出达到上限，未接受截断内容；连续失败后只开放有限重试，切换模型也可重新评估。', CONTEXT_SUMMARY_INVALID_JSON: '模型未返回完整合法的 JSON；原文保留，等待有限重试。', CONTEXT_SUMMARY_TRANSPORT_ERROR: '摘要传输失败；原文保留，等待有限重试。', CONTEXT_NATIVE_SERVICE_UNAVAILABLE: '当前会话的压缩服务不可用；尚未生成摘要，原文保留。确认宿主预设提供压缩服务并使用修复版本；服务恢复后会在安全步骤重试。', CONTEXT_NATIVE_SERVICE_CHANGED: '生成摘要期间压缩服务发生了变化；本次保留原文，等待后续安全步骤重新整理。', CONTEXT_EXECUTION_FAILED: '整理执行失败，不能把空白收益当作正常等待。请结合事务记录和插件诊断定位。', CONTEXT_NATIVE_SERVICE_RECOVERED: '已检测到压缩服务恢复，将通过原有队列重新处理。' })[code] || code || '—'
        const contextCodeLabel = code => ({ CONTEXT_SUMMARY_INVALID_OBJECT: '摘要结构未通过校验', CONTEXT_PREPARING: '分段准备中', CONTEXT_SUMMARY_TIMEOUT: '摘要超时', CONTEXT_SUMMARY_CANCELLED: '摘要已取消', CONTEXT_SUMMARY_OUTPUT_LIMIT: '摘要输出达到上限', CONTEXT_SUMMARY_INVALID_JSON: '摘要格式不完整', CONTEXT_SUMMARY_TRANSPORT_ERROR: '摘要传输失败', CONTEXT_NATIVE_SERVICE_UNAVAILABLE: '压缩服务不可用', CONTEXT_NATIVE_SERVICE_CHANGED: '压缩服务已变化', CONTEXT_EXECUTION_FAILED: '执行失败', CONTEXT_NATIVE_SERVICE_RECOVERED: '压缩服务已恢复' })[code] || code
        const summaryIssueLabel = issue => ({ 'container-shape': '摘要容器格式不符', 'entry-count': '摘要条目超过上限', 'entry-shape': '摘要条目格式不符', field: '摘要分类不符', 'text-empty': '摘要正文为空', 'text-length': '摘要正文超过字符上限', 'source-shape': '来源列表格式不符', 'source-count': '来源数量不符', 'source-duplicate': '来源重复', 'source-unknown': '引用了本段之外的来源', state: '证据状态不符', 'extra-field': '存在未允许字段', 'legacy-field': '旧格式字段不完整', 'unsupported-quantity': '摘要数值或单位与引用原文不符' })[issue] || '未记录具体校验原因'
        const lastContext = (data?.contextEvents || []).filter(row => row.kind === 'request' || row.kind === 'recovery' && row.status === 'retry-ready').sort((a, b) => b.at.localeCompare(a.at))[0]
        const contextFailed = ['failed', 'circuit-open', 'native-switched-checkpoint-unavailable'].includes(lastContext?.status)
        const contextTitle = data?.control?.mode === 'external' ? '上下文由外部工具管理' : data?.control?.automaticCompaction === false ? '源石自动整理当前已关闭' : lastContext ? `本范围最近一次整理：${contextState(lastContext.status)}` : '尚无压缩申请记录'
        const contextHint = data?.control?.mode === 'external' ? '当前由外部工具管理上下文。此页累计源石自身登记的压缩记录。' : data?.control?.automaticCompaction === false ? '请检查管理模式与暂停开关。' : lastContext?.code ? contextCode(lastContext.code) : lastContext?.status === 'committed' ? '已完成原生提交。提交前后的长度差用于统计压缩量。' : lastContext?.status === 'circuit-open' ? '同一批材料重复失败，已停止重试。修正依赖或来源后再观察。' : lastContext?.status === 'failed' ? '这次整理失败；原文保留，不计作成功。' : lastContext ? '申请状态与实际压缩提交分别记录；排队、冷却或提示不计作压缩成功。' : '本范围没有可见的整理申请。'
        const field = (key, label, attrs = {}) => h('div', { key }, h('label', { htmlFor: `oa-${key}` }, label), h('input', { id: `oa-${key}`, value: edit?.[key] ?? '', required: true, ...attrs, onChange: event => setEdit(old => ({ ...old, [key]: event.target.value })) }))
        const beginPrice = route => {
          const p = route.price, base = p?.template?.schedule ? p.template.rates : p?.baseRates || p
          setEdit({ provider: route.provider, model: route.model, currency: p?.currency || 'CNY', billingMode: p?.billingMode || 'metered',
            input: base?.input ?? '', output: base?.output ?? '', cacheRead: base?.cacheRead ?? '', cacheWrite: base?.cacheWrite ?? '',
            multiplier: p?.multiplier ?? 1, templateId: p?.template?.id || '', templateProvider: p?.template?.provider || '', template: p?.template || null, basisPriceId: p?.id,
            source: p?.template ? p.source : p?.automatic ? '' : p?.source || '', fxCny: p?.fxCny || catalog?.fx?.rate || '', fxDate: p?.fxDate || catalog?.fx?.date || '' })
        }
        const availableTemplates = edit?.template && !templates.some(row => row.id === edit.template.id) ? [edit.template, ...templates] : templates
        const providerNames = { deepseek: 'DeepSeek', openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google', alibaba: '阿里云 · 国际', 'alibaba-cn': '阿里云 · 中国', moonshotai: 'Moonshot', zai: '智谱', mistral: 'Mistral', cohere: 'Cohere', xai: 'xAI' }
        const chooseTemplate = id => {
          const template = availableTemplates.find(row => row.id === id)
          if (!template) return
          setEdit(old => ({ ...old, ...template.rates, templateId: id, template, currency: template.currency,
            source: `${template.source} · ${template.label}（${template.asOf}）`.slice(0, 200) }))
        }
        const previewRates = ['input', 'cacheRead', 'cacheWrite', 'output'].map(key => {
          if (!edit || edit[key] === '' || edit.multiplier === '') return null
          const base = Number(edit[key]), multiplier = Number(edit.multiplier), value = Number((base * multiplier).toPrecision(15))
          return Number.isFinite(base) && base >= 0 && base <= 1e9 && Number.isFinite(multiplier) && multiplier >= 0 && multiplier <= 1e9 && Number.isFinite(value) && value <= 1e9 ? value : null
        })
        const priceSource = price => `${price.source}${price.multiplier !== undefined ? ` · 基础价 × ${price.multiplier}` : ''}${price.pricePeriod ? ` · ${price.pricePeriod.band === 'peak' ? '高峰' : '空闲'} · 北京时间 ${price.pricePeriod.localDate} ${price.pricePeriod.localTime}` : ''}`
        const scopeNames = { session: '当前会话', workspace: '当前工作区', global: '全部工作区' }
        const seriesLabel = dailySeries.find(([id]) => id === daily)[1]
        const dailyRows = []
        for (const day of a?.days || []) {
          // An elapsed day with no receipt is a gap, even if a later day has data.
          if (dailyRows.length && Date.parse(day.date) - Date.parse(dailyRows.at(-1).at) > 86400000) {
            dailyRows.push({ at: new Date(Date.parse(dailyRows.at(-1).at) + 86400000).toISOString(), after: null })
          }
          dailyRows.push({ at: day.date, label: day.date.slice(5), after: day.completeCalls ? day[daily] : null })
        }
        return h('div', { className: embedded ? '' : 'origin-stone os-analytics-page', 'aria-label': '源石用量分析' },
          h('style', {}, CSS + ANALYTICS_CSS + ANALYTICS_DESIGN_CSS),
          h('div', { className: 'os-analytics', 'data-oa-theme': theme },
          h('header', { className: 'oa-head' }, h('div', {},
            h('span', { className: 'oa-eyebrow' }, '源石记忆'),
            h('h2', {}, embedded ? '全局用量与价格' : '源石用量'),
            h('p', { className: 'os-hint' }, `${embedded ? '当前身份的所有工作区' : scopeNames[scope]}${scope === 'session' && title ? ` · ${title}` : ''}`)),
            !embedded && scope === 'session' ? h(WindowMeter, { budget: data?.budget, session }) : null),
          h('div', { className: 'oa-command' },
            h('nav', { className: 'oa-tabs', 'aria-label': '用量分析视图' },
              ...[['usage', '用量去向', 'USAGE'], ['effect', '压缩效果', 'COMPACTION'], ['calls', '调用明细', 'CALL LOG'], ['prices', '模型价格', 'PRICING']]
                .map(([id, label, caption]) => h('button', { key: id, type: 'button', 'aria-pressed': tab === id, onClick: () => setTab(id) },
                  label, h('small', { 'aria-hidden': 'true' }, caption)))),
            h('div', { className: 'oa-tools' },
              !embedded ? h('select', { 'aria-label': '统计范围', value: scope, onChange: event => setScope(event.target.value) },
                ...Object.entries(scopeNames).map(([id, label]) => h('option', { key: id, value: id }, label))) : null,
              h('select', { 'aria-label': '统计时间', value: period, onChange: event => setPeriod(event.target.value) },
                ...[['all', '全部已登记'], ['today', '今天（UTC）'], ['7d', '最近 7 天'], ['30d', '最近 30 天']].map(([id, label]) => h('option', { key: id, value: id }, label))),
              h('select', { 'aria-label': '用量页外观', value: theme, onChange: chooseTheme },
                ...themes.map(([id, label]) => h('option', { key: id, value: id }, label))),
              h('button', { type: 'button', onClick: load, disabled: loading }, loading ? '更新中…' : '刷新统计'))),
          h('div', { className: 'oa-field' },
          error ? h('p', { role: 'alert', className: 'os-notice os-error' }, error) : null, notice ? h('p', { role: 'status', className: 'oa-status' }, notice) : null,
          tab !== 'effect' ? h(React.Fragment, {},
          h('div', { className: 'oa-kpis' }, ...[
            ['已报告 token', a?.completeCalls ? compact(a.tokens) : '—', a ? `${n(a.completeCalls)} / ${n(a.callCount)} 次用量完整` : '正在读取'],
            ['折算费用 · 已知部分', a?.pricedCalls ? yuan(a.cny) : '未知', a ? `${n(a.pricedCalls)} / ${n(a.callCount)} 次可定价` : '等待价格与用量'],
            ['缓存读取占输入', Number.isFinite(data?.selectedCache?.rate) ? `${(data.selectedCache.rate * 100).toFixed(1)}%` : '未知', `完整回执 ${n(data?.selectedCache?.knownCalls)} / ${n(data?.selectedCache?.calls)} 次`],
            ['源石辅助调用', a ? n(a.purposes.filter(row => row.id !== 'main').reduce((sum, row) => sum + row.calls, 0)) : '—', '提炼、召回、摘要与核查次数'],
          ].map(([label, value, hint]) => h('div', { className: 'oa-kpi', key: label, 'data-state': ['—', '未知'].includes(value) ? 'unknown' : 'known' }, h('span', {}, label), h('strong', {}, value), h('p', {}, hint)))),
          h('div', { className: 'oa-coverage' }, h('span', {}, a ? `覆盖 ${n(a.sessionCount)} 个会话 · ${n(a.callCount)} 次模型调用 · ${n(a.failedCalls)} 次失败或取消` : '等待统计'), h('span', {}, `自动参考价 ${n(a?.referenceCalls)} 次 · 自定义价 ${n(a?.manualCalls)} 次 · 未定价 ${n(a?.unpricedCalls)} 次`)),
          a && !a.callCount ? h('div', { className: 'oa-status', role: 'status' }, '当前范围尚未记录模型调用。') :
            a && (a.completeCalls < a.callCount || a.unpricedCalls > 0) ? h('div', { className: 'oa-status', role: 'status', 'data-warning': true },
              `用量不完整 ${n(a.callCount - a.completeCalls)} 次 · 费用未知 ${n(a.unpricedCalls)} 次`) : null) : null,
          tab === 'usage' ? h(React.Fragment, {},
            h('div', { className: 'oa-two' },
              h('section', { className: 'oa-section' }, h('h3', {}, '模型调用花在哪里'), h('p', {}, '供应商上报的用量，主对话与源石辅助调用分开计算。'), h(Bars, { rows: (a?.purposes || []).map(row => ({ id: row.id, label: row.label, value: row.tokens })) })),
              h('section', { className: 'oa-section' }, h('h3', {}, '输入与输出构成'),
                h(Stack, { analytics: a }), h('p', { className: 'os-hint' }, `其中已报告推理 ${n(a?.reasoning)} token，为输出的子集。`))),
            h('section', { className: 'oa-section oa-section-wide' },
              h('header', { className: 'oa-section-head' }, h('h3', {}, '每日用量趋势'),
                h('select', { 'aria-label': '每日用量序列', value: daily, onChange: event => setDaily(event.target.value) },
                  ...dailySeries.map(([id, label]) => h('option', { key: id, value: id }, label)))),
              h('p', {}, '按 UTC 日期汇总；失败或取消但已报告的消耗也保留。'), h(Trend, { rows: dailyRows, seriesLabel })),
            h('div', { className: 'oa-two' }, h('section', { className: 'oa-section' }, h('h3', {}, '请求输入里装了什么'), h('p', {}, `内容长度估计，覆盖 ${n(a?.attribution?.classifiedRequests)} / ${n(a?.attribution?.totalRequests)} 次输入观测；历史在重复发送时重复累计。`), h(Bars, { rows: parts.map(([id, value]) => ({ id, label: names[id] || id, value })) }), h('p', { className: 'os-hint' }, '这组数据用于解释上下文构成，不是供应商精确分项账单。')), h('section', { className: 'oa-section' }, h('h3', {}, '哪些工具返回占上下文'), h('p', {}, '按工具返回进入模型输入的估计长度排序。不是工具自己的收费。'), h(Bars, { rows: (a?.attribution?.toolResults || []).map(row => ({ label: row.name === 'mixed-or-unattributed' || row.name === 'unattributed' ? '混合或无法归属' : row.name, value: row.tokens })) }), h('p', { className: 'os-hint' }, '工具定义、返回正文与执行耗时是不同概念；此处只算进入请求的正文。'))),
            h('section', { className: 'oa-section oa-section-wide' }, h('h3', {}, '模型与渠道'), h('p', {}, '同名模型的不同渠道分别统计；费用缺失不会记为免费。'), h(Table, { label: '模型渠道用量', headers: ['模型 / 提供方', '调用', '已报告 token', '折算费用（已知）', '定价覆盖'], rows: (a?.routes || []).map(row => [h(React.Fragment, {}, row.model || '未知模型', h('small', {}, row.provider || '未知渠道')), row.calls, row.tokens, row.pricedCalls ? yuan(row.cny) : '未知', `${row.pricedCalls} / ${row.calls}`]) })),
            scope !== 'session' ? h('section', { className: 'oa-section oa-section-wide' }, h('h3', {}, '会话用量排行'), h('p', {}, '按累计已报告 token 排序；会话名称由宿主界面解析，数字统计不读取会话正文。'), h(Table, { label: '会话用量排行', headers: ['会话', '调用', '已报告 token', '折算费用（已知）'], rows: (a?.sessions || []).slice(0, 30).map(row => [sessionNames[row.session] || row.session, row.calls, row.tokens, row.pricedCalls ? yuan(row.cny) : '未知']) })) : null) : null,
          tab === 'effect' ? h(React.Fragment, {},
            h('div', { className: 'oa-kpis' }, ...[
              ['累计压缩 Token', data?.committedCount === 0 ? '暂无' : n(reduction), `估计值，每次提交只算一次${effect?.measuredCount < data?.committedCount ? `，${n(data.committedCount - effect.measuredCount)} 次缺少前后值` : ''}`],
              ['按普通输入价折合', valueCny == null ? reduction > 0 ? '未知' : '暂无' : valueCny > 0 && valueCny < 0.0001 ? '< ¥0.0001' : `约 ${yuan(valueCny)}`, valueHint],
              ['最近提交缩减 · 估计', effect?.latestCommitted?.reducedTokens == null ? '暂无' : n(effect.latestCommitted.reducedTokens), '单次窗口变化'],
              ['源石压缩提交', n(data?.committedCount), `${n(data?.compressionCount)} 次尝试`]
            ].map(([label, value, hint]) => h('div', { className: 'oa-kpi', key: label }, h('span', {}, label), h('strong', {}, value), h('p', {}, hint)))),
            remainingTokens > 0 ? h('div', { className: 'oa-tools' },
              quoteChoices.length ? h('label', {}, '待折算 Token 的参考报价 ',
                h('select', { 'aria-label': '待折算 Token 的参考报价', value: chosenQuote?.key ?? '', onChange: event => setCompressionQuote(event.target.value) },
                  h('option', { value: '' }, '不使用参考报价'),
                  ...quoteChoices.map(quote => h('option', { key: quote.key, value: quote.key }, quote.label)))) : null,
              chosenQuote ? h('small', {}, `${n(remainingTokens)} Token × ${yuan(chosenQuote.rate)} / 百万 Token`)
                : h('button', { type: 'button', onClick: () => setTab('prices') }, '查看模型价格')) : null,
            h('p', { className: 'os-hint' }, '折合金额按主模型未命中缓存的输入价估算。实际账单还取决于缓存命中和摘要开销。'),
            h('section', { className: 'oa-status', 'data-warning': contextFailed && data?.control?.automaticCompaction !== false, role: 'status', 'aria-label': '上下文整理状态' }, h('strong', {}, data ? contextTitle : '正在读取整理状态'), h('p', {}, data ? contextHint : '请稍候。'), lastContext?.validationIssue ? h('p', {}, `具体原因：${summaryIssueLabel(lastContext.validationIssue)}`) : null, lastContext ? h('small', {}, `${date(lastContext.at)}${scope === 'session' ? '' : ' · 此状态仅代表本范围最近记录的会话'}`) : null),
            data?.automation ? h('p', { className: 'os-hint', 'aria-label': '自动整理策略' }, data.automation.mode === 'adaptive' ? '自动自适应 · 缓存防抖。' : '手动参数策略。',
              data.automation.effective ? ` 当前模型窗口 ${n(data.automation.effective.window)} token，可整理积压达到约 ${n(data.automation.effective.fallbackBytes)} 字节时处理，每批约 ${n(data.automation.effective.sliceBytes)} 字节。` : '等待当前会话下一步计算有效预算。',
              data.automation.fold ? ` V2：${data.automation.fold.status === 'failed' ? '本轮折叠未通过校验，保留原块' : ({ 'within-budget': '材料仍在预算内', 'insufficient-blocks': '等待至少两个可折叠块', 'below-min-fold': '可折叠材料尚不足', 'single-block-over-budget': '单块无法合并', 'no-net-shrink': '预计缩减不足' })[data.automation.fold.decision] || (data.automation.fold.status === 'folded' ? '已执行折叠' : '等待可折叠材料')}。` : '') : null,
            h('section', { className: 'oa-section oa-section-wide' },
              h('header', { className: 'oa-section-head' }, h('h3', {}, '上下文占用 · 时间轴'),
                h('div', { className: 'oa-tools' },
                  h('button', { type: 'button', 'aria-pressed': showBefore, onClick: () => setShowBefore(value => !value) }, '展开原文估计'),
                  h('button', { type: 'button', 'aria-pressed': showMarks, onClick: () => setShowMarks(value => !value) }, '压缩事件'))),
              h('p', {}, '最近 200 次请求按时间排列。虚线缺段表示无法取得原文对照。'),
              h(Trend, { comparison: true, showBefore, events: showMarks ? data?.compressions : [],
                rows: (data?.samples || []).slice().sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
                  .map(row => ({ at: row.at, after: row.afterTokens, before: row.status === 'pending' ? null : row.beforeTokens })) }),
              h(Table, { label: '请求压缩对照', headers: ['时间', '原文估计', '当前估计', '减少 token', '状态'], rows: (data?.samples || []).slice(-20).reverse().map(row => [date(row.at), n(row.beforeTokens), n(row.afterTokens), n(row.reducedTokens), ({ pending: '未结算', succeeded: '完成', failed: '失败', cancelled: '取消' })[row.status] || row.status]) })),
            h('section', { className: 'oa-section oa-section-wide' },
              h('h3', {}, '最近一次提交释放了多少'),
              h('p', {}, '单次提交的长度估计，以实际事务登记为准。'),
              data?.compressionEffect?.latestCommitted?.reducedTokens == null ? h(Empty, {}, '还没有可以比较的压缩提交。') :
                h(React.Fragment, {},
                  h(Bars, { rows: [
                    { label: '压缩前估计', value: data.compressionEffect.latestCommitted.beforeTokens },
                    { label: '压缩后估计', value: data.compressionEffect.latestCommitted.afterTokens },
                  ] }), h('p', {}, `估计减少 ${n(data.compressionEffect.latestCommitted.reducedTokens)} token`))),
            h('div', { className: 'oa-two' },
              h('section', { className: 'oa-section' }, h('h3', {}, '稳定块与按需回读'), h('p', {}, '旧摘要保持不变，只压缩新增材料；回读返回原文片段，摘要继续折叠。'), h('dl', { className: 'oa-detail' }, ...[['已登记提交块', n(data?.contextBlocks?.committed)], ['待恢复 / 待复核块', `${n(data?.contextBlocks?.prepared)} / ${n(data?.contextBlocks?.review)}`], ['原文回读', `${n(data?.contextOperations?.reads)} 次 · 估计 ${n(data?.contextOperations?.readTokens)} token`], ['恢复登记 / 冲突拦截', `${n(data?.contextOperations?.recoveries)} / ${n(data?.contextOperations?.conflicts)}`], ['折叠次数', `${n(data?.contextOperations?.folds)} 次`], ['折叠块体积上界', `${n(data?.contextOperations?.foldBeforeTokens)} → ${n(data?.contextOperations?.foldAfterTokens)} 字节`]].flatMap(([name, value]) => [h('dt', { key: name }, name), h('dd', { key: name + '-v' }, value)])), h('p', { className: 'os-hint' }, '登记数量不等于当前窗口里的有效块数。回读估计不重复加入供应商账单；它的实际发送费用已包含在后续模型输入中。')),
              h('section', { className: 'oa-section' }, h('h3', {}, '统一调度如何工作'), h('p', {}, '模型主动申请、材料增长兜底与窗口压力进入同一条队列，在下个安全步骤执行。旧候选、重复失败和无收益请求会被明确拒绝。'), h('p', {}, `本范围已提示模型 ${n(data?.contextOperations?.nudges)} 次，登记 ${n(data?.contextOperations?.requests)} 个请求；提示与排队不计作压缩成功。`), h('p', { className: 'os-hint' }, '摘要只是当前任务的工作笔记，不会自动变成正式记忆。来源修订、撤回或所有权变化会阻止旧块继续复用。'))),
            h('section', { className: 'oa-section oa-section-wide' }, h('h3', {}, '压缩事务记录'), h('p', {}, '只有原生提交成功才算历史切换。登记失败会标为待恢复，收益不足时保留原文。'), (data?.compressions || []).length ? h(Table, { label: '压缩事务', headers: ['时间', '触发', '原文范围', '压缩前估计', '压缩后估计', '结果'], rows: data.compressions.slice().reverse().map(row => [date(row.at), ({ model: '模型申请', growth: '材料增长', pressure: '窗口压力', 'window-preflight': '容量预检' })[row.trigger] || '早期记录', row.start !== undefined ? `${row.start} ～ ${row.end}` : '未登记', n(row.beforeTokens), n(row.afterTokens), row.status === 'pending' ? '处理中' : contextState(row.status)]) }) : h(Empty, {}, '这个范围内还没有源石压缩记录。外部工具的压缩不会被冒记为源石的成果。')),
            h('section', { className: 'oa-section oa-section-wide' }, h('h3', {}, '申请、回读与恢复记录'), h('p', {}, '最近 100 条操作记录；每个压缩申请显示最终状态，排队本身不计作成功。'), (data?.contextEvents || []).length ? h(Table, { label: '上下文操作记录', headers: ['时间', '操作', '来源', '结果', '覆盖 / 回读估计', '诊断'], rows: data.contextEvents.slice().reverse().map(row => [date(row.at), ({ guidance: '整理提示', request: '压缩申请', read: '回读原文', recall: '自动召回', recovery: '恢复登记', conflict: '冲突拦截', fold: '上下文折叠', collaboration: '模型协作整理' })[row.kind], ({ model: '主模型', growth: '材料增长', pressure: '程序阈值', 'window-preflight': '容量预检' })[row.trigger] || '源石', contextState(row.status), row.kind === 'collaboration' ? [row.tokens === undefined ? null : `净省估计 ${n(row.tokens)} token`, row.editIndex === undefined ? null : `编辑位置 ${n(row.editIndex + 1)}`, row.elapsedMs === undefined ? null : `${n(row.elapsedMs)} ms`, row.paybackRequests === undefined ? null : `预计回收 ${n(row.paybackRequests)} 次请求`, row.keepCount ? `保留 ${n(row.keepCount)} 条` : null].filter(Boolean).join(' · ') || '—' : ['read', 'guidance'].includes(row.kind) ? `${n(row.tokens)} token` : row.sources !== undefined ? `${n(row.sources)} 条原文` : row.count !== undefined ? `${n(row.count)} ${row.kind === 'recall' ? '条' : '块'}` : '—', row.code ? h('details', {}, h('summary', {}, contextCodeLabel(row.code)), h('p', {}, contextCode(row.code)), h('small', {}, row.code)) : '—']) }) : h(Empty, {}, '新操作发生后会自动登记。历史记录不会被补写为本版成果。')),
            h('details', { className: 'oa-section' }, h('summary', {}, '查看请求少发量与费用情景'),
              h('p', {}, `累计少发 · 估计 ${n(data?.reducedTokens)} Token，${n(data?.comparisonKnown)} / ${n(data?.requests)} 次请求有对照。压缩后的同一段历史在多次请求中会重复计入。`),
              h('p', {}, net ? '净收益 · 情景区间 ' : '已知部分余额 · 情景区间 ', range),
              h('p', { className: 'os-hint', 'aria-label': '收益核算覆盖' }, `可核算对照 ${n(moneyCoverage?.knownRequests)} / ${n(moneyCoverage?.totalRequests)} 次；辅助费用 ${n(moneyCoverage?.knownOverheadCalls)} / ${n(moneyCoverage?.totalOverheadCalls)} 次。对照缺口：${missingMoney(moneyCoverage?.requests, { pending: '未结算', comparison: '缺少基线', usage: '用量不完整', price: '缺少当时价格' })}；辅助缺口：${missingMoney(moneyCoverage?.auxiliary, { pending: '未结算', usage: '用量不完整', price: '缺少当时价格' })}。`),
              h('p', { className: 'os-hint' }, `辅助调用已知开销 ${yuan(money?.overheadKnownCny)}，共 ${n(money?.overheadCalls)} 次，${n(money?.overheadUnknown)} 次费用未知。`),
              h('p', { className: 'os-hint' }, '费用区间按不同缓存价格估算，再减已知辅助开销。若摘要开销超过估计节省，区间可以为负。信息不全时，总净收益仍未知。'))) : null,
          tab === 'calls' ? h('section', { className: 'oa-section' }, h('h3', {}, '追到每一次模型调用'), h('p', {}, '最近 200 次调用；点击用途查看输入、缓存、输出和当时价格。'), h('div', { className: 'oa-tools' }, h('select', { 'aria-label': '筛选调用用途', value: purposeFilter, onChange: e => setPurposeFilter(e.target.value) }, h('option', { value: '' }, '所有用途'), ...(a?.purposes || []).map(row => h('option', { key: row.id, value: row.id }, row.label))), h('select', { 'aria-label': '筛选模型渠道', value: routeFilter, onChange: e => setRouteFilter(e.target.value) }, h('option', { value: '' }, '所有模型渠道'), ...(a?.routes || []).map(row => h('option', { key: JSON.stringify([row.provider, row.model]), value: JSON.stringify([row.provider, row.model]) }, `${row.provider} / ${row.model}`)))),
            h(Table, { label: '模型调用明细', headers: ['时间', '用途', '模型', '输入（含缓存）', '输出', '折算费用', '结果'], rows: calls.map(row => [date(row.at), h('button', { className: 'oa-row-button', onClick: () => setSelected(row.id) }, row.label), row.model || '未知', row.usageStatus === 'complete' ? n((row.usage.inputTokens || 0) + (row.usage.cacheReadTokens || 0) + (row.usage.cacheWriteTokens || 0)) : '不完整', n(row.usage.outputTokens), yuan(row.cny), ({ succeeded: '完成', failed: '失败', pending: '未结算', cancelled: '取消' })[row.outcome] || row.outcome]) }),
            !calls.length ? h(Empty, {}, '当前筛选下还没有调用记录。') : null,
            currentCall ? h('section', { className: 'oa-detail', 'aria-label': '所选调用详情' }, h('h3', {}, `${currentCall.label} · ${date(currentCall.at)}`), h('dl', {}, ...[['提供方 / 模型', `${currentCall.provider} / ${currentCall.model}`], ['未缓存输入', n(currentCall.usage.inputTokens)], ['缓存读取 / 写入', `${n(currentCall.usage.cacheReadTokens)} / ${n(currentCall.usage.cacheWriteTokens)}`], ['输出 / 其中推理', `${n(currentCall.usage.outputTokens)} / ${n(currentCall.usage.reasoningTokens)}`], ['当时价格', currentCall.price ? `${priceSource(currentCall.price)}（${currentCall.price.automatic ? '自动参考' : currentCall.price.billingMode === 'subscription' ? '套餐按量等值' : '自定义'}）` : '调用开始时没有匹配价格，不回填历史'], ['价格 / 汇率日期', currentCall.price ? `${currentCall.price.template?.asOf || currentCall.price.catalogAsOf || currentCall.price.at?.slice(0, 10)} / ${currentCall.price.fxDate || '人民币报价'}` : '未知'], ['会话', sessionNames[currentCall.session] || currentCall.session]].flatMap(([name, value]) => [h('dt', { key: name }, name), h('dd', { key: name + '-v' }, value)]))) : null) : null,
          tab === 'prices' ? h('section', { className: 'oa-section' }, h('h3', {}, '自动匹配，特殊渠道再覆盖'), h('p', {}, '优先用你保存的渠道价格，其次精确匹配公开价目表。不能可靠匹配就保持未知。'),
            h('div', { className: 'oa-explainer' }, h('p', {}, `本地价目表 ${catalog?.asOf || '未知'} · ${n(catalog?.entries)} 条；USD/CNY ${catalog?.fx?.rate || '未知'}（${catalog?.fx?.date || '日期未知'}）。`), h('p', {}, '套餐只显示按量等值，不代表套餐账单会减少。自动金额是公开基础价参考，第三方折扣、套餐、阶梯和高峰时段可能不同；缺失缓存价按输入价参考，并在下方注明。')),
            h('div', { className: 'oa-tools' }, h('button', { disabled: loading, onClick: () => action({ operation: 'refresh-catalog' }, '公开价目表已更新，新调用开始使用新快照。') }, '更新公开价目表与汇率'), h('a', { href: 'https://models.dev', target: '_blank', rel: 'noreferrer' }, 'models.dev'), h('a', { href: 'https://www.exchangerate-api.com', target: '_blank', rel: 'noreferrer' }, '汇率来源')),
            h(Table, { label: '渠道价格匹配', headers: ['模型 / 提供方', '匹配来源', '输入 / 缓存读 / 缓存写 / 输出', '操作'], rows: (data?.routes || []).map(route => [h(React.Fragment, {}, route.model, h('small', {}, route.provider)), route.price ? h(React.Fragment, {}, h('span', { className: 'oa-badge' }, route.price.automatic ? route.price.match === 'reference' ? '模型参考价 · 渠道未确认' : '公开渠道价 · 参考' : '自定义渠道价'), h('small', {}, priceSource(route.price)), ...(route.price.assumptions || []).map(item => h('small', { key: item }, assumption[item] || item))) : '未匹配，金额未知', route.price ? `${route.price.input} / ${route.price.cacheRead} / ${route.price.cacheWrite} / ${route.price.output} ${route.price.currency}/百万 token` : '—', h('div', { className: 'oa-tools' }, h('button', { onClick: () => beginPrice(route) }, route.price?.automatic ? '覆盖渠道价' : route.price ? '修改' : '填写价格'), route.price && !route.price.automatic ? h('button', { disabled: loading, onClick: () => action({ operation: 'reset-price', provider: route.provider, model: route.model }, '已恢复自动匹配，旧调用快照保持。') }, '恢复自动') : null)]) }),
            data && !(data.routes || []).length ? h('div', { className: 'oa-tools' },
              h('button', { type: 'button', onClick: () => beginPrice({ provider: '', model: '' }) }, '填写价格')) : null,
            edit ? h('form', { className: 'oa-price-form', 'aria-label': '自定义渠道价格', onSubmit: event => {
              event.preventDefault()
              const price = { provider: edit.provider, model: edit.model, source: edit.source, currency: edit.currency, billingMode: edit.billingMode, fxDate: edit.fxDate,
                templateId: edit.templateId || undefined, basisPriceId: edit.basisPriceId }
              for (const k of ['input', 'cacheRead', 'cacheWrite', 'output', 'fxCny', 'multiplier']) price[k] = edit[k] === '' ? undefined : Number(edit[k])
              action({ operation: 'set-price', price }, '渠道价格与倍率已保存。压缩效果可用新报价补估。')
            } }, h('h3', {}, '自定义渠道价格'),
              h('div', { className: 'os-grid' }, field('provider', '提供方标识'), field('model', '模型标识')),
              h('div', { className: 'os-grid' },
                h('div', {}, h('label', { htmlFor: 'oa-template-provider' }, '价格模板'),
                  h('select', { id: 'oa-template-provider', value: edit.templateProvider, disabled: templatesLoading, onChange: event => {
                    const provider = event.target.value
                    setEdit(old => ({ ...old, templateProvider: provider, templateId: '', template: null,
                      ...(provider ? { input: '', cacheRead: '', cacheWrite: '', output: '', source: '' } : {}) }))
                  } }, h('option', { value: '' }, '手动填写基础价'), ...[...new Set(availableTemplates.map(row => row.provider))].sort().map(provider => h('option', { key: provider, value: provider }, providerNames[provider] || provider)))),
                edit.templateProvider ? h('div', {}, h('label', { htmlFor: 'oa-template-model' }, '模板模型'),
                  h('select', { id: 'oa-template-model', required: true, value: edit.templateId, onChange: event => chooseTemplate(event.target.value) },
                    h('option', { value: '', disabled: true }, '请选择模型'), ...availableTemplates.filter(row => row.provider === edit.templateProvider).map(row => h('option', { key: row.id, value: row.id }, `${row.label} · ${row.currency}`)))) : null),
              templatesLoading ? h('p', { role: 'status', className: 'os-hint' }, '正在读取本地价格模板…') : null,
              templatesError ? h('p', { role: 'alert', className: 'os-hint' }, `模板读取失败：${templatesError}。仍可手动填写。`) : null,
              edit.template ? h('div', { className: 'oa-explainer' },
                h('p', {}, `模板依据：${edit.template.source} · ${edit.template.asOf}，单位 ${edit.template.currency}/百万 token。`),
                h('p', {}, edit.template.note),
                ...(edit.template.assumptions || []).map(item => h('p', { key: item }, assumption[item] || item)),
                edit.template.sourceUrl ? h('a', { href: edit.template.sourceUrl, target: '_blank', rel: 'noreferrer' }, '核对官方价格页') : null) : null,
              h('div', { className: 'os-grid' },
                h('div', {}, h('label', { htmlFor: 'oa-currency' }, '币种'), h('select', { id: 'oa-currency', value: edit.currency, disabled: !!edit.templateId, onChange: e => setEdit(old => ({ ...old, currency: e.target.value })) }, h('option', { value: 'CNY' }, '人民币 CNY'), h('option', { value: 'USD' }, '美元 USD'))),
                h('div', {}, h('label', { htmlFor: 'oa-billingMode' }, '计费方式'), h('select', { id: 'oa-billingMode', value: edit.billingMode, onChange: e => setEdit(old => ({ ...old, billingMode: e.target.value })) }, h('option', { value: 'metered' }, '按量计费'), h('option', { value: 'subscription' }, '套餐：按量等值')))),
              h('p', { className: 'os-hint' }, edit.template?.schedule ? '峰谷自动匹配，无需选择时段。主调用与摘要调用分别按各自模型和开始时间计价；压缩收益复用同一价格快照。' : '下列四项为基础价；选择模板后自动填入，切换手动填写可单独调整。'),
              !edit.template?.schedule ? h('div', { className: 'os-grid' }, ...[['input', '输入单价 / 百万 token'], ['cacheRead', '缓存读取单价'], ['cacheWrite', '缓存写入单价'], ['output', '输出单价']].map(([k, label]) => field(k, label, { type: 'number', min: 0, max: 1e9, step: 'any', readOnly: !!edit.templateId }))) : null,
              field('multiplier', '中转站倍率', { type: 'number', min: 0, max: 1e9, step: 'any', 'aria-describedby': 'oa-multiplier-hint' }),
              h('p', { id: 'oa-multiplier-hint', className: 'os-hint' }, '有效单价 = 基础价 × 中转倍率；1 为原价，0.5 为半价，2 为两倍。倍率同时作用于输入、缓存读写和输出；美元报价再按下方汇率折合人民币。'),
              h('div', { className: 'oa-price-preview', 'aria-live': 'polite', 'aria-atomic': true }, h(Table, { label: '有效单价预览', headers: ['项目', '基础价', `有效单价（${edit.currency}/百万 token）`],
                rows: edit.template?.schedule ? ['off-peak', 'peak'].flatMap(band => ['输入', '缓存读取', '缓存写入', '输出'].map((label, index) => {
                  const rate = edit.template.schedule.rates[band][['input', 'cacheRead', 'cacheWrite', 'output'][index]], effective = Number((rate * Number(edit.multiplier)).toPrecision(15))
                  return [`${label} · ${band === 'peak' ? '高峰' : '空闲'}`, String(rate), edit.multiplier === '' || !Number.isFinite(effective) || effective > 1e9 ? '待填写有效倍率' : String(effective)]
                })) : ['输入', '缓存读取', '缓存写入', '输出'].map((label, index) => [label, edit[['input', 'cacheRead', 'cacheWrite', 'output'][index]] === '' ? '待填写' : String(edit[['input', 'cacheRead', 'cacheWrite', 'output'][index]]), previewRates[index] === null ? '待填写有效价格与倍率' : String(previewRates[index])]) })),
              field('source', '你的报价来源与说明', { maxLength: 200 }),
              edit.currency === 'USD' ? h('div', { className: 'os-grid' }, field('fxCny', '1 美元折合人民币', { type: 'number', min: .000001, step: 'any' }), field('fxDate', '汇率日期', { type: 'date' })) : null,
              h('p', { className: 'os-hint' }, '模板是报价参考，不代表中转站实际账单。未知价格请留待核对，不要填零代替；明确免费时可以填 0。'),
              h('div', { className: 'oa-tools' }, h('button', {
                type: 'submit', className: 'os-primary',
                disabled: loading || !!edit.templateProvider && !edit.templateId || previewRates.some(value => value === null),
                onMouseDown: event => {
                  if (event.button !== 0) return
                  // Keep the pointer on the submit button when Chromium focuses a control in a scrolled view.
                  event.preventDefault()
                  event.currentTarget.focus({ preventScroll: true })
                },
              }, '保存新价格快照'), h('button', { type: 'button', onClick: () => setEdit(null) }, '取消'))) : null) : null,
          h('footer', { className: 'oa-foot' }, '仅统计源石启用后登记的可见调用。压缩折算可参考现价，调用明细保留当时的价格快照。'))))
      }
      return Dashboard
    }

    function createPanel(transport, sessionSource = null, options = {}) {
      const domId = name => options.idPrefix ? `${options.idPrefix}-${name}` : name
      const Analytics = createAnalytics(transport)
      function Badge({ state, children }) { return h('span', { className: 'os-tag', 'data-state': state }, children) }
      function ViewTags({ view }) {
        return h('div', { className: 'os-badges' }, h(Badge, { state: view.status }, STATES[view.status]), h(Badge, {}, LIFECYCLE[view.record.status] || view.record.status || '状态未知'), h('span', { className: 'os-hint' }, `${KINDS[view.record.kind] || view.record.kind} · v${view.record.version}`))
      }
      function Scope({ diagnostics, scopes, session, onSession, disabled, sessionState, following, onFollow, activeSession, followMessage }) {
        const scope = diagnostics?.access || diagnostics?.scope || diagnostics?.identity || {}
        const selected = scopes.find(item => item.sessionId === session)
        const entry = sessionState?.byId?.[session]
        return h('div', { className: 'os-scope', 'aria-label': '当前数据范围' },
          h('div', { className: 'os-current' }, h('span', { className: 'os-hint' }, following ? '跟随你正在看的会话' : '正在查看另一段会话'), h('strong', {}, session ? sessionName(entry, selected, Math.max(0, scopes.indexOf(selected))) : followMessage),
            session ? h('span', { className: 'os-hint' }, `项目：${basename(entry?.cwd || selected?.workspace || scope.workspace)}`) : null),
          !following ? h('button', { type: 'button', onClick: onFollow }, '回到当前会话') : null,
          h('details', {}, h('summary', {}, '查看其他会话'), h('p', { className: 'os-hint' }, '这里只改变你在面板里查看的内容，不会切换聊天窗口，也不会替别的会话开启源石。'),
            h('div', { className: 'os-toolbar', style: { marginBottom: 0 } },
              h('label', { htmlFor: domId('os-session') }, '查看其他会话'), h('select', { id: domId('os-session'), value: session, onChange: (e) => onSession(e.target.value), disabled, style: { minWidth: 0, flex: 1 } },
                h('option', { value: '' }, scopes.length ? '请选择要查看的会话' : '还没有可读取的会话'),
                ...scopes.map((item, index) => h('option', { key: item.sessionId, value: item.sessionId }, `${sessionName(sessionState?.byId?.[item.sessionId], item, index)}${item.sessionId === activeSession ? '（当前会话）' : ''}`)))),
            selected ? h('p', { className: 'os-hint' }, `工作目录：${selected.workspace}`) : null))
      }
      function TaskBranches({ record, busy, run, onChanged, onRead }) {
        const [mode, setMode] = React.useState('')
        const [goal, setGoal] = React.useState(record.metadata?.goal || '')
        const [sourceId, setSourceId] = React.useState('')
        const [source, setSource] = React.useState(null)
        const [merge, setMerge] = React.useState(null)
        const [resolutions, setResolutions] = React.useState({})
        const [binding, setBinding] = React.useState(null)
        const [handoff, setHandoff] = React.useState(null)
        React.useEffect(() => { let active = true; run('task', { operation: 'current' }).then(value => { if (active && value !== undefined) setBinding(value) }); return () => { active = false } }, [record.id, record.version])
        const compare = async () => {
          const result = await run('task', { operation: 'get', id: sourceId.trim() })
          if (!result?.record) return
          setSource(result.record); setResolutions({})
          const preview = await run('task', { operation: 'merge', id: record.id, expectedVersion: record.version, sourceId: result.record.id, sourceVersion: result.record.version, resolutions: {} })
          if (preview === undefined) return
          setMerge(preview)
          if (preview.applied) await onChanged(record.id)
        }
        return h('section', { className: 'os-evidence', 'aria-label': '任务分支与合并' }, h('strong', {}, '在当前会话接着做'),
          h('p', { className: 'os-hint', 'aria-label': '当前任务绑定' }, binding?.recordId === record.id ? '当前会话已选中这项任务。' : binding?.bound ? '当前会话已选中另一项任务。你可以明确切换到这项任务。' : '当前会话尚未选中有效任务。'),
          h('div', { className: 'os-actions' }, h('button', { type: 'button', disabled: busy || binding?.recordId === record.id, onClick: async () => { const value = await run('task', { operation: 'select', id: record.id }); if (value !== undefined) { setBinding(value); await onChanged(record.id) } } }, '选为当前会话任务'), h('button', { type: 'button', disabled: busy || !binding?.bound, onClick: async () => { const value = await run('task', { operation: 'clear' }); if (value !== undefined) { setBinding(value); await onChanged(record.id) } } }, '解除当前任务选择'),
            h('button', { type: 'button', disabled: busy, onClick: async () => { const value = await run('task', { operation: 'handoff', id: record.id }); if (value !== undefined) setHandoff(value) } }, '查看接着做的要点')),
          handoff ? h('div', { className: 'os-notice', 'aria-label': '接续要点' }, h('strong', {}, handoff.goal), h('p', {}, `下一步：${handoff.next || '尚未登记'}`), h('p', { className: 'os-hint' }, '先核对环境和结果不明的操作，再继续。这里只整理现状，不会重跑工具。'), h('ul', {}, ...(handoff.constraints || []).map((item, i) => h('li', { key: i }, typeof item === 'string' ? item : JSON.stringify(item)))), handoff.unknownOperations?.length ? h('p', {}, `有 ${handoff.unknownOperations.length} 项操作结果待核对，请先查看任务进度摘要。`) : null) : null,
          h('details', { className: 'os-advanced' }, h('summary', {}, '分支与合并（高级）'),
          h('p', { className: 'os-hint' }, '尝试另一条路线时可创建独立分支。合并会核对双方版本，冲突需要逐项选择；不确定时先保留原任务。'),
          h('div', { className: 'os-actions' }, h('button', { type: 'button', disabled: busy, onClick: () => setMode(mode === 'fork' ? '' : 'fork') }, '创建独立分支'), h('button', { type: 'button', disabled: busy, onClick: () => { setMode(mode === 'merge' ? '' : 'merge'); setMerge(null); setSource(null); setResolutions({}) } }, '合并另一个分支')),
          mode === 'fork' ? h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const result = await run('task', { operation: 'fork', id: record.id, expectedVersion: record.version, goal }); if (result?.id) { await onChanged(record.id); await onRead(result.id) } } },
            h('div', {}, h('label', { htmlFor: domId('os-branch-goal') }, '分支目标'), h('input', { id: domId('os-branch-goal'), value: goal, required: true, onChange: event => setGoal(event.target.value) })), h('div', {}, h('button', { type: 'submit', disabled: busy }, '保存独立分支'))) : null,
          mode === 'merge' ? h('div', { className: 'os-form' },
            h('form', { onSubmit: async event => { event.preventDefault(); await compare() } }, h('label', { htmlFor: domId('os-merge-source') }, '来源任务 ID'), h('input', { id: domId('os-merge-source'), value: sourceId, required: true, onChange: event => { setSourceId(event.target.value); setSource(null); setMerge(null); setResolutions({}) } }), h('button', { type: 'submit', disabled: busy || sourceId.trim() === record.id }, '核对并尝试合并')),
            source ? h('p', { className: 'os-hint' }, `目标 v${record.version}：${record.metadata.goal}；来源 v${source.version}：${source.metadata.goal}`) : null,
            merge?.conflicts?.length ? h(React.Fragment, {}, h('p', { role: 'status' }, '尚未合并。请选择每项冲突保留哪一边。'),
              ...merge.conflicts.map((conflict, index) => { const key = conflict.field || conflict.stepId; return h('fieldset', { key, style: { minWidth: 0, border: '1px solid var(--dsw-alias-border-l3)' } }, h('legend', {}, `冲突 ${index + 1} · ${conflict.field || conflict.stepId}`),
                ...[['target', '当前任务', conflict.target], ['source', '来源分支', conflict.source]].map(([side, label, value]) => h('label', { key: side, className: 'os-check' }, h('input', { type: 'radio', name: `os-conflict-${index}`, value: side, checked: resolutions[key] === side, onChange: () => setResolutions(previous => ({ ...previous, [key]: side })) }), h('span', {}, label, h('pre', { className: 'os-code' }, typeof value === 'string' ? value : JSON.stringify(value, null, 2)))))) }),
              h('button', { type: 'button', disabled: busy || merge.conflicts.some(conflict => !resolutions[conflict.field || conflict.stepId]), onClick: async () => {
                const result = await run('task', { operation: 'merge', id: record.id, expectedVersion: record.version, sourceId: source.id, sourceVersion: source.version, resolutions })
                if (result !== undefined) { setMerge(result); if (result.applied) await onChanged(record.id) }
              } }, '按所选内容合并')) : null) : null))
      }
      function RecordDetails({ view, busy, run, onChanged, onRead, canApprove }) {
        const record = view.record
        const [mode, setMode] = React.useState('')
        const [body, setBody] = React.useState(record.body || '')
        const [reason, setReason] = React.useState('')
        const [checkScope, setCheckScope] = React.useState('')
        const [basis, setBasis] = React.useState('')
        const [limits, setLimits] = React.useState('')
        const [preferenceKey, setPreferenceKey] = React.useState(record.metadata?.preferenceKey || '')
        const [preferenceSubject, setPreferenceSubject] = React.useState(record.subject || '')
        const [preferenceFrom, setPreferenceFrom] = React.useState(record.times?.validFrom || '')
        const [reviewOutcome, setReviewOutcome] = React.useState('unknown')
        const [reviewName, setReviewName] = React.useState('')
        const [reviewEvidenceId, setReviewEvidenceId] = React.useState('')
        const [explicitConvention, setExplicitConvention] = React.useState(false)
        const [confirmed, setConfirmed] = React.useState(false)
        const [nextStep, setNextStep] = React.useState(record.metadata?.next || '')
        const [steps, setSteps] = React.useState(record.metadata?.steps || [])
        const [expiry, setExpiry] = React.useState(record.metadata?.retention?.expiresAt || '')
        const [hold, setHold] = React.useState(record.metadata?.retention?.hold === true)
        const [advancedReview, setAdvancedReview] = React.useState(false)
        const [loadedSources, setLoadedSources] = React.useState({})
        const [sourceErrors, setSourceErrors] = React.useState({})
        const [sourceConfirmed, setSourceConfirmed] = React.useState(false)
        const [scopeConfirmed, setScopeConfirmed] = React.useState(false)
        const [limitsConfirmed, setLimitsConfirmed] = React.useState(false)
        const [keyConfirmed, setKeyConfirmed] = React.useState(false)
        const [extraLimits, setExtraLimits] = React.useState('')
        const alive = React.useRef(true)
        React.useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
        const dedicated = ['task', 'checkpoint', 'settings', 'processing-rule'].includes(record.metadata?.view)
        const factReview = record.kind === 'CLAIM' && record.metadata?.claimType === 'fact'
        const preferenceReview = record.kind === 'CLAIM' && record.metadata?.claimType === 'preference'
        const methodReview = record.kind === 'METHOD'
        const flowReview = record.kind === 'FLOW'
        const currentEvidence = view.sources.filter(source => source.status === 'verified')
        const sourceKey = source => `${source.id}:${source.version}`
        const sourceLoaded = source => {
          const loaded = loadedSources[sourceKey(source)]
          return loaded?.status === 'verified' && loaded.record?.id === source.id && loaded.record?.version === source.version
            && (!source.hash || loaded.record.hash === source.hash)
        }
        const readEvidence = currentEvidence.filter(sourceLoaded)
        const selectedEvidence = currentEvidence.find(source => source.id === reviewEvidenceId && sourceLoaded(source))
        const contract = record.metadata?.contract
        const contractReady = !methodReview && !flowReview || contract && ['steps', 'prerequisites', 'failureBoundaries'].every(key => Array.isArray(contract[key]) && contract[key].length > 0) && typeof contract.expected === 'string' && contract.expected.trim()
        const typeReviewReady = (!(factReview || methodReview) || reviewOutcome === 'passed' && reviewName.trim() && selectedEvidence) && (!flowReview || explicitConvention && currentEvidence.length > 0) && contractReady
        const categoryNames = {
          'response.language': '回复使用的语言',
          'response.length': '回复的详细程度',
          'development.package-manager': '项目使用的包管理器',
          'development.environment': '开发命令运行的环境',
          'development.testing': '项目的测试要求',
          'development.delivery': '项目的交付要求',
        }
        const scopeNames = { global: '个人范围', project: '记录指定的项目', workspace: '记录指定的工作目录', session: '记录指定的会话', task: '记录指定的任务' }
        const axisNames = { project: '项目', workspace: '工作目录', session: '会话', task: '任务' }
        const applicability = record.metadata?.applicability || {}
        const conditionAxes = Object.keys(applicability).filter(key => axisNames[key])
        const scopeLabel = `${scopeNames[record.scope?.level] || '记录指定的范围'}${conditionAxes.length ? `；另有限定：${conditionAxes.map(key => axisNames[key]).join('、')}` : ''}${record.metadata?.conditions?.length ? '；还有适用条件，见下方完整范围' : ''}`
        const fixedLimit = '仅确认这条内容在所示范围内的理解；来源原话不等于客观事实，也不保证其他环境或未来仍然适用。'
        const reviewReady = sourceConfirmed && readEvidence.length > 0 && typeReviewReady
          && (!preferenceReview || preferenceKey.trim() && preferenceSubject.trim() && keyConfirmed)
          && (advancedReview ? checkScope.trim() && basis.trim() && limits.trim() : scopeConfirmed && limitsConfirmed)
        const displayValue = value => typeof value === 'string' ? value : value && typeof value.title === 'string' ? value.title : JSON.stringify(value)
        const loadSource = async source => {
          setSourceConfirmed(false)
          const result = await run('read', { id: source.id, version: source.version })
          if (!alive.current) return
          const key = sourceKey(source)
          if (!result?.record || result.record.id !== source.id || result.record.version !== source.version || result.status !== 'verified' || source.hash && result.record.hash !== source.hash) {
            setLoadedSources(previous => { const next = { ...previous }; delete next[key]; return next })
            setSourceErrors(previous => ({ ...previous, [key]: '这份原文未能按当前版本核对。先保留候选，稍后刷新或补充依据。' }))
            return
          }
          setLoadedSources(previous => ({ ...previous, [key]: result }))
          setSourceErrors(previous => { const next = { ...previous }; delete next[key]; return next })
        }
        const submit = async e => {
          e.preventDefault()
          const base = { id: record.id, expectedVersion: record.version }
          let args = base
          if (mode === 'revise') args = { ...base, patch: { body, metadata: { ...(record.metadata || {}), revisionReason: reason } }, reason }
          if (mode === 'retract') args = { ...base, reason }
          if (mode === 'approve') {
            if (!reviewReady) return
            const attestation = advancedReview ? { scope: checkScope, basis, limitations: limits } : {
              scope: `记录《${record.title || '未命名记录'}》；${scopeLabel}。用户确认该范围及附加条件与原话一致。`,
              basis: `用户在本页展开并对照来源原文（${readEvidence.map(source => `${source.id} v${source.version}`).join('；')}），明确确认这些原话支持本条内容及其适用范围。`,
              limitations: fixedLimit + (extraLimits.trim() ? ` 补充：${extraLimits.trim()}` : ''),
            }
            args = { ...base, attestation, ...(preferenceReview ? { preference: { key: preferenceKey, subject: preferenceSubject, ...(preferenceFrom.trim() ? { validFrom: preferenceFrom } : {}) } } : {}) }
          }
          if (mode === 'approve' && (factReview || methodReview)) args[factReview ? 'verification' : 'validation'] = { outcome: reviewOutcome, name: reviewName.trim(), evidenceId: selectedEvidence.id, evidenceVersion: selectedEvidence.version }
          if (mode === 'approve' && flowReview) args.explicitConvention = explicitConvention
          if (mode === 'task') args = { ...base, operation: 'update', next: nextStep, steps }
          if (mode === 'retention') args = { ...base, operation: 'policy', policy: { hold, ...(expiry.trim() ? { expiresAt: expiry.trim() } : {}) } }
          const result = await run(mode, args)
          if (result !== undefined) { setMode(''); await onChanged(record.id, mode === 'erase') }
        }
        const refs = view.sources
        const sourceCards = refs.map((source, i) => {
          const key = sourceKey(source)
          const loaded = loadedSources[key]
          return h('section', { key, className: 'os-evidence' },
            h('strong', {}, `来源 ${i + 1}`),
            source.quote ? h('blockquote', {}, source.quote) : h('p', { className: 'os-hint' }, '这条记录没有单独标出的引文，请展开来源查看正文。'),
            h('div', { className: 'os-actions' }, source.id ? h('button', { type: 'button', disabled: busy, onClick: () => loadSource(source) }, loaded ? '重新核对来源原文' : '展开来源原文') : null,
              h('small', {}, source.status === 'verified' ? '引用位置与当前记录对应；请再核对含义。' : source.status === 'historical' ? '这份来源需要重新核对。' : '这份来源暂不能作为采纳依据。')),
            loaded ? h('div', { className: 'os-notice', 'aria-label': `来源 ${i + 1} 原文` },
              h('strong', {}, recordTitle(loaded.record)),
              h('p', { className: 'os-hint' }, loaded.record.times?.event || loaded.record.times?.spoken || ''),
              h('pre', { className: 'os-body' }, loaded.record.body || '（原文为空）')) : null,
            sourceErrors[key] ? h('p', { className: 'os-error', role: 'status' }, sourceErrors[key]) : null)
        })
        return h('article', { className: 'os-detail', 'aria-label': '记录详情' },
          h(ViewTags, { view }), h('h3', {}, recordTitle(record)),
          record.metadata?.view === 'task' ? h('section', { 'aria-label': '任务进度摘要' },
            h('p', {}, h('strong', {}, '目标：'), record.metadata.goal || record.title),
            record.metadata.constraints?.length ? h(React.Fragment, {}, h('strong', {}, '要遵守的要求'), h('ul', {}, ...record.metadata.constraints.map((value, i) => h('li', { key: i }, String(value))))) : null,
            h('ol', {}, ...(record.metadata.steps || []).map((step, i) => h('li', { key: step.id || i }, `${step.title}：${({ pending: '待做', running: '正在做', done: '已完成', blocked: '遇到阻碍', unknown: '结果待核对', skipped: '本次跳过' })[step.status] || step.status}`, step.note ? h('p', { className: 'os-hint' }, step.note) : null))),
            h('p', {}, h('strong', {}, '下一步：'), record.metadata.next || '还没有登记下一步。'),
            record.metadata.unknownOperations?.length ? h('div', { className: 'os-notice' }, h('strong', {}, '这些操作的结果还不明确'), h('ul', {}, ...record.metadata.unknownOperations.map((value, i) => h('li', { key: i }, displayValue(value))))) : null)
            : h('pre', { className: 'os-body' }, record.body || '（正文为空）'),
          record.status === 'candidate' ? h('p', { className: 'os-notice' }, '这条内容正在等待 AI 核对。证据不足时会保留为线索，不会当作已验证经验。') : null,
          h('section', { className: 'os-evidence', 'aria-label': '来源与核对边界' }, h('strong', {}, '这条内容来自哪里'),
            refs.length ? sourceCards : h('p', { className: 'os-hint' }, record.kind === 'E' ? '这是保存下来的原始内容。保存了这句话，不代表其中每项说法都正确。' : '还没有可回读的支持材料。这条内容暂时不能确认采纳。')),
          h('div', { className: 'os-actions' },
            false ? h('button', { type: 'button', className: 'os-primary', disabled: busy, onClick: () => setMode(mode === 'approve' ? '' : 'approve') }, '确认这条理解') : null,
            !dedicated ? h('button', { type: 'button', disabled: busy, onClick: () => { setBody(record.body || ''); setReason(''); setMode(mode === 'revise' ? '' : 'revise') } }, '更正') : null,
            record.metadata?.view === 'task' ? h('button', { type: 'button', disabled: busy, onClick: () => setMode(mode === 'task' ? '' : 'task') }, '更新进度') : null,
            h('button', { type: 'button', disabled: busy || record.status === 'revoked', onClick: () => { setReason(''); setMode(mode === 'retract' ? '' : 'retract') } }, '撤回')),
          h('details', { className: 'os-evidence' }, h('summary', {}, '记录信息与更多操作'),
            h('dl', { className: 'os-meta' }, h('dt', {}, '记录'), h('dd', { className: 'os-code' }, record.id), h('dt', {}, '主体'), h('dd', {}, record.subject || '未指定'), h('dt', {}, '范围'), h('dd', {}, [record.scope?.level, record.scope?.project, record.scope?.workspace, record.scope?.session, record.scope?.task].filter(Boolean).join(' / ')), h('dt', {}, '事件时间'), h('dd', {}, record.times?.event || record.times?.spoken || '未记录'), h('dt', {}, '修订时间'), h('dd', {}, record.updatedAt || '未记录')),
            h('div', { className: 'os-actions' }, record.version > 1 ? h('button', { type: 'button', disabled: busy, onClick: () => onRead(record.id, record.version - 1) }, '上一版本') : null, h('button', { type: 'button', disabled: busy, onClick: () => onRead(record.id) }, '核对最新版本'),
              !dedicated ? h('button', { type: 'button', disabled: busy, onClick: () => setMode(mode === 'retention' ? '' : 'retention') }, '保留期限') : null,
              h('button', { type: 'button', className: 'os-danger', disabled: busy, onClick: () => { setConfirmed(false); setMode(mode === 'erase' ? '' : 'erase') } }, '删除正文')),
            h('details', {}, h('summary', {}, '技术详情'),
              record.metadata?.view === 'task' ? h('pre', { className: 'os-code os-json' }, record.body) : null,
              view.reasons.length ? h('ul', { className: 'os-reasons os-hint' }, ...view.reasons.map((value, i) => h('li', { key: i }, value))) : null,
              record.metadata?.activationBlocked?.length ? h('div', { 'aria-label': '尚未采纳的原因' }, h('strong', {}, '尚未满足的检查条件'), h('ul', { className: 'os-reasons' }, ...record.metadata.activationBlocked.map((value, i) => h('li', { key: i }, value)))) : null,
              h('pre', { className: 'os-code os-json' }, JSON.stringify({ scope: record.scope, applicability, conditions: record.metadata?.conditions || [], sources: refs }, null, 2)))),
          record.metadata?.view === 'task' ? h(TaskBranches, { record, busy, run, onChanged, onRead }) : null,
          mode ? h('form', { className: 'os-form', onSubmit: submit, 'aria-label': { revise: '更正记录', retract: '撤回记录', approve: '核对并采纳', erase: '删除正文', task: '更新任务进度', retention: '设置保留策略' }[mode] },
            mode === 'retention' ? h(React.Fragment, {}, h('p', { className: 'os-hint' }, '留空到期时间表示长期保留。仅保存策略；清理前在设置页预览派生影响。清理会退役含相关记录的插件迁移快照，使对应回滚失效；外部备份与导出副本须自行管理。'), h('label', { htmlFor: domId('os-retention-expiry') }, '到期时间（ISO 8601，可留空）'), h('input', { id: domId('os-retention-expiry'), value: expiry, placeholder: '2027-01-01T00:00:00Z', onChange: event => setExpiry(event.target.value) }), h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: hold, onChange: event => setHold(event.target.checked) }), '保留锁定：保护此记录及其上游删除闭包')) : null,
            mode === 'task' ? h(React.Fragment, {}, h('p', { className: 'os-hint' }, '步骤完成需要有可回读的实际结果。结果不明时选择“待核对”，先核对结果再重试。证据编号可由会话中的 AI 整理，或在下方高级字段补充。'), ...steps.map((step, i) => h('div', { key: step.id }, h('label', { htmlFor: `os-step-${i}` }, step.title), h('select', { id: `os-step-${i}`, value: step.status, onChange: e => setSteps(previous => previous.map((item, j) => j === i ? { ...item, status: e.target.value } : item)) }, ...[['pending', '待做'], ['running', '执行中'], ['done', '完成'], ['blocked', '阻塞'], ['unknown', '待核对'], ['skipped', '本次跳过']].map(([value, label]) => h('option', { key: value, value }, label))), h('details', {}, h('summary', {}, '填写完成依据（高级）'), h('label', { htmlFor: `os-evidence-${i}`, className: 'os-hint' }, '完成证据 ID（逗号分隔）'), h('input', { id: `os-evidence-${i}`, value: (step.evidence || []).join(', '), onChange: e => setSteps(previous => previous.map((item, j) => j === i ? { ...item, evidence: e.target.value.split(',').map(value => value.trim()).filter(Boolean) } : item)) })))), h('div', {}, h('label', { htmlFor: domId('os-task-next') }, '下一步'), h('input', { id: domId('os-task-next'), value: nextStep, onChange: e => setNextStep(e.target.value) }))) : null,
            mode === 'revise' ? h(React.Fragment, {}, h('div', {}, h('label', { htmlFor: domId('os-edit-body') }, '完整正文'), h('textarea', { id: domId('os-edit-body'), value: body, onChange: e => setBody(e.target.value), required: true })), h('p', { className: 'os-hint' }, `提交基于 v${record.version}；其他地方已修改时会要求重新读取。更正后仍需重新核对依据。`)) : null,
            ['revise', 'retract'].includes(mode) ? h('div', {}, h('label', { htmlFor: domId('os-reason') }, '修订原因'), h('input', { id: domId('os-reason'), value: reason, onChange: e => setReason(e.target.value), required: true, maxLength: 2000 })) : null,
            mode === 'approve' ? h(React.Fragment, {},
              h('h3', {}, '确认这条理解'),
              h('p', {}, '先读原话，再确认理解和适用范围。你不需要填写内部编号；不确定时可以取消，候选会继续保留。'),
              h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: sourceConfirmed, disabled: !readEvidence.length, onChange: event => setSourceConfirmed(event.target.checked) }), '我已展开并对照来源原文，确认它支持这条内容'),
              !readEvidence.length ? h('p', { className: 'os-hint' }, '请先点击上方“展开来源原文”。如果原文无法核对，这条内容会继续保留为候选。') : null,
              h('section', { className: 'os-notice' }, h('strong', {}, '采纳后在哪里适用'), h('p', {}, scopeLabel),
                h('details', {}, h('summary', {}, '查看完整范围与条件'), h('dl', { className: 'os-meta' }, ...Object.entries(record.scope || {}).flatMap(([key, value]) => [h('dt', { key: `${key}-label` }, axisNames[key] || (key === 'level' ? '范围级别' : key)), h('dd', { key }, String(value))])),
                  Object.keys(applicability).length ? h('pre', { className: 'os-code' }, JSON.stringify(applicability, null, 2)) : null,
                  record.metadata?.conditions?.length ? h('pre', { className: 'os-code' }, JSON.stringify(record.metadata.conditions, null, 2)) : null),
                !advancedReview ? h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: scopeConfirmed, onChange: event => setScopeConfirmed(event.target.checked) }), '我确认这个范围及附加条件与原话一致') : null),
              methodReview || flowReview ? h('div', { className: 'os-evidence', 'aria-label': '待核对的复用契约' }, h('strong', {}, '这套做法包含什么'), contract ? h('dl', { className: 'os-meta' }, ...[['steps', '操作步骤'], ['prerequisites', '前提条件'], ['expected', '预期结果'], ['failureBoundaries', '失败边界']].flatMap(([key, label]) => [h('dt', { key: `${key}-label` }, label), h('dd', { key }, typeof contract[key] === 'string' ? contract[key] : Array.isArray(contract[key]) ? h('ul', {}, ...contract[key].map((value, i) => h('li', { key: i }, displayValue(value)))) : '未提供')])) : null,
                !contractReady ? h('p', { className: 'os-error' }, '复用契约不完整。请先让候选提炼或管理接口补全步骤、前提、预期和失败边界，再回读新版本核对；此表单不编辑契约，不能直接采纳。') : null) : null,
              factReview || methodReview ? h(React.Fragment, {},
                h('p', { className: 'os-hint' }, factReview ? '这是一项事实判断，还需要具体核对结果。只读过原话，并不代表事实本身已经验证。' : '这是一种可复用方法，还需要实际验证。只有当前依据支持的本次验证结果，才能用于采纳。'),
                h('div', {}, h('label', { htmlFor: domId('os-type-review-name') }, factReview ? '事实核对名称与对象' : '方法验证名称与对象'), h('input', { id: domId('os-type-review-name'), value: reviewName, required: true, maxLength: 1000, placeholder: factReview ? '例如：对照官方文档核对接口是否存在' : '例如：在当前项目实际运行构建与测试', onChange: event => setReviewName(event.target.value) })),
                h('div', {}, h('label', { htmlFor: domId('os-type-review-evidence') }, '本次核对的现行依据'), h('select', { id: domId('os-type-review-evidence'), value: reviewEvidenceId, required: true, onChange: event => setReviewEvidenceId(event.target.value) }, h('option', { value: '' }, '选择你已经展开核对的来源'), ...currentEvidence.map((source, i) => h('option', { key: source.id, value: source.id, disabled: !sourceLoaded(source) }, `来源 ${refs.indexOf(source) + 1}：${loadedSources[sourceKey(source)]?.record?.title || source.quote?.slice(0, 48) || '原文'}${sourceLoaded(source) ? '' : '（先展开原文）'}`)))),
                h('div', {}, h('label', { htmlFor: domId('os-type-review-outcome') }, '本次核对结果'), h('select', { id: domId('os-type-review-outcome'), value: reviewOutcome, onChange: event => setReviewOutcome(event.target.value) }, h('option', { value: 'unknown' }, '待核对'), h('option', { value: 'failed' }, '未通过'), h('option', { value: 'passed' }, '本次检查通过'))),
                !currentEvidence.length ? h('p', { className: 'os-error' }, '没有当前有效的支持来源，请先补充或复核依据；不能采纳。') : null) : null,
              flowReview ? h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: explicitConvention, onChange: event => setExplicitConvention(event.target.checked) }), '我已回读来源，确认这是明确约定的流程，而非重复行为推断') : null,
              preferenceReview ? h('section', { className: 'os-evidence' }, h('strong', {}, '这是哪一类偏好'),
                record.metadata?.preferenceKey ? h('p', {}, `建议分类：${categoryNames[record.metadata.preferenceKey] || record.title || '其他偏好'}。这个分类用来把同类的新旧约定放在一起比较；它还需要你的确认。`) : !advancedReview ? h('div', {}, h('label', { htmlFor: domId('os-preference-category') }, '这条偏好属于哪一类'), h('select', { id: domId('os-preference-category'), value: Object.hasOwn(categoryNames, preferenceKey) ? preferenceKey : '', required: true, onChange: event => { setPreferenceKey(event.target.value); setKeyConfirmed(false) } }, h('option', { value: '' }, '请选择明确对应的分类'), ...Object.entries(categoryNames).map(([key, label]) => h('option', { key, value: key }, label))), h('p', { className: 'os-hint' }, '没有合适分类时，先保留候选，或在高级核对表填写已有分类。不要为了采纳而随意选一个。')) : null,
                h('p', { className: 'os-hint' }, `对象：${preferenceSubject === 'user' ? '你' : preferenceSubject || '尚未明确'}；生效时间沿用记录中的原始有效时间。`),
                h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: keyConfirmed, disabled: !preferenceKey.trim() || !preferenceSubject.trim(), onChange: event => setKeyConfirmed(event.target.checked) }), '我确认这个分类与对象准确，同类偏好应使用同一个分类')) : null,
              !advancedReview ? h('section', { className: 'os-evidence' }, h('strong', {}, '确认的边界'), h('p', { className: 'os-hint' }, fixedLimit),
                h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: limitsConfirmed, onChange: event => setLimitsConfirmed(event.target.checked) }), '我理解以上边界'),
                h('label', { htmlFor: domId('os-extra-limits') }, '还有需要说明的限制吗？（可留空）'), h('input', { id: domId('os-extra-limits'), value: extraLimits, maxLength: 2000, onChange: event => setExtraLimits(event.target.value), placeholder: '例如：只适用于当前项目；升级后需要重新验证' })) : null,
              h('div', {}, h('button', { type: 'button', 'aria-expanded': advancedReview, onClick: () => { setAdvancedReview(!advancedReview); setKeyConfirmed(false) } }, advancedReview ? '收起高级核对表' : '高级核对表'), h('p', { className: 'os-hint' }, '需要精确填写分类、主体、时间或核对说明时再展开。这里不会跳过来源和类型检查。')),
              advancedReview ? h(React.Fragment, {},
                preferenceReview ? h(React.Fragment, {}, h('p', { className: 'os-hint' }, '同一主体的同类偏好使用同一维度键，例如 response.language。分类不能包含具体偏好值；时间沿用原话的有效时间。'),
                  ...[['os-preference-key', '偏好维度键', preferenceKey, value => { setPreferenceKey(value); setKeyConfirmed(false) }], ['os-preference-subject', '偏好主体', preferenceSubject, value => { setPreferenceSubject(value); setKeyConfirmed(false) }], ['os-preference-from', '偏好生效时间（ISO 8601）', preferenceFrom, setPreferenceFrom]].map(([id, label, value, setter]) => h('div', { key: id }, h('label', { htmlFor: id }, label), h('input', { id, value, required: true, onChange: event => setter(event.target.value) })))) : null,
                ...[['os-check-scope', '核对对象与适用范围', checkScope, setCheckScope], ['os-check-basis', '已查依据与核对方法', basis, setBasis], ['os-check-limits', '限制与待验证部分', limits, setLimits]].map(([id, label, value, setter]) => h('div', { key: id }, h('label', { htmlFor: id }, label), h('input', { id, value, required: true, onChange: event => setter(event.target.value) })))) : null) : null,
            mode === 'erase' ? h(React.Fragment, {}, h('p', { className: 'os-error' }, '删除会清除当前及历史正文，并级联处理派生正文；含相关记录的插件迁移快照会退役，对应迁移回滚失效。外部备份与导出副本需要另行处理。'), h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: confirmed, onChange: event => setConfirmed(event.target.checked) }), '我确认删除这条记录及其派生正文')) : null,
            h('div', { className: 'os-actions' }, h('button', { type: 'submit', className: mode === 'erase' ? 'os-danger' : 'os-primary', disabled: busy || mode === 'erase' && !confirmed || mode === 'approve' && !reviewReady }, busy ? '正在提交…' : mode === 'revise' ? '保存新版本' : mode === 'retract' ? '确认撤回' : mode === 'approve' ? '提交核对记录' : mode === 'task' ? '保存任务进度' : mode === 'retention' ? '保存保留策略' : '确认删除正文'), h('button', { type: 'button', disabled: busy, onClick: () => setMode('') }, '取消'))) : null)
      }
      function Maintenance({ busy, run, refresh }) {
        const [preview, setPreview] = React.useState(null)
        const [confirmed, setConfirmed] = React.useState(false)
        const [recoverConfirmed, setRecoverConfirmed] = React.useState(false)
        const [recovered, setRecovered] = React.useState(null)
        return h('section', { className: 'os-section', 'aria-label': '保留与恢复' }, h('h3', {}, '保留策略与存储恢复'),
          h('p', { className: 'os-hint' }, '长期未唤起不会自动删除。到期时间及保留锁定可在记录详情设置；清理只处理当前范围到期记录，并列出全部历史派生影响。含相关记录的插件迁移快照会随清理退役，对应回滚失效；外部备份与导出副本仍需自行管理。'),
          h('button', { type: 'button', disabled: busy, onClick: async () => { const result = await run('retention', { dryRun: true }); if (result !== undefined) { setPreview(result); setConfirmed(false) } } }, '预览到期清理'),
          preview ? h('div', { className: 'os-notice' }, h('p', {}, `本次到期记录 ${preview.planned?.length || 0} 条；保留锁定保护 ${preview.held?.length || 0} 条。`),
            preview.planned?.length ? h(React.Fragment, {}, h('ul', { className: 'os-reasons' }, ...preview.planned.map(item => h('li', { key: item.id }, h('span', { className: 'os-code' }, `${item.id} · v${item.version}`), h('p', { className: 'os-hint' }, `连同历史派生正文：${item.cascadeIds.join('、')}`)))),
              h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: confirmed, onChange: event => setConfirmed(event.target.checked) }), '我确认清除上述记录及列出的历史派生正文'),
              h('button', { type: 'button', className: 'os-danger', disabled: busy || !confirmed, onClick: async () => { const result = await run('retention', { dryRun: false, at: preview.at, expectedPlan: preview.planned }); if (result !== undefined) { setPreview(null); setConfirmed(false); await refresh() } } }, '确认执行到期清理')) : h('p', { className: 'os-hint' }, '当前没有可清理的到期记录。')) : null,
          h('details', { style: { marginTop: 16 } }, h('summary', {}, '恢复派生索引与版本视图'), h('p', { className: 'os-hint' }, '从已校验的提交历史重建当前记录、版本与索引及授权视图；保留已撤回授权。不会修复丢失原文，也不会猜测损坏历史。'),
            h('label', { className: 'os-check' }, h('input', { type: 'checkbox', checked: recoverConfirmed, onChange: event => setRecoverConfirmed(event.target.checked) }), '我确认按提交历史重建派生视图'),
            h('button', { type: 'button', disabled: busy || !recoverConfirmed, onClick: async () => { const result = await run('recover'); if (result !== undefined) { setRecovered(result); setRecoverConfirmed(false); await refresh() } } }, '校验并重建视图'),
            recovered ? h('pre', { className: 'os-code', role: 'status' }, JSON.stringify(recovered, null, 2)) : null))
      }
      function ProjectSettings({ scopes, session, sessionState, busy, run, professional }) {
        const [items,setItems]=React.useState(null),[label,setLabel]=React.useState(''),[aliasText,setAliasText]=React.useState(''),[target,setTarget]=React.useState(''),[selected,setSelected]=React.useState('')
        const [drafts,setDrafts]=React.useState({})
        const load=async()=>{const value=await run('projects',{operation:'list',includeRevoked:true});if(value!==undefined)setItems(Array.isArray(value)?value:[])}
        React.useEffect(()=>{load()},[session])
        const aliases=value=>String(value||'').split(/[,，\n]/u).map(v=>v.trim()).filter(Boolean)
        return h('div',{},h('p',{className:'os-hint'},professional?'ProjectRegistry仅提供逻辑项目和物理scope的版本化映射，不创建读grant。':'先给这个项目起一个稳定名字。以后目录搬家或使用另一份工作副本时，可以登记到同一名字；登记本身不会开放资料。'),
          h('form',{className:'os-form',onSubmit:async event=>{event.preventDefault();const value=await run('projects',{operation:'register',label,aliases:aliases(aliasText)});if(value!==undefined){setLabel('');setAliasText('');await load()}}},
            h('div',{},h('label',{htmlFor:domId('os-v06-project-label')},'项目名称'),h('input',{id:domId('os-v06-project-label'),value:label,maxLength:80,required:true,onChange:e=>setLabel(e.target.value),placeholder:'例如：网站重做'})),
            h('div',{},h('label',{htmlFor:domId('os-v06-project-alias')},'常用叫法（逗号分隔，可留空）'),h('input',{id:domId('os-v06-project-alias'),value:aliasText,onChange:e=>setAliasText(e.target.value),placeholder:'旧项目名、简称'})),
            h('button',{type:'submit',disabled:busy||!label.trim()},'登记当前工作区')),
          h('button',{type:'button',disabled:busy,onClick:load},'刷新项目登记'),
          items===null?h('p',{role:'status'},'正在核对可见登记…'):items.length?h('ul',{className:'os-list'},...items.map(item=>h('li',{key:item.id},
            h('strong',{},item.label),h('p',{className:'os-hint'},item.aliases?.length?`常用叫法：${item.aliases.join('、')}`:'还没有其他叫法'),
            h('details',{},h('summary',{},professional?'版本化登记与绑定':'修改叫法或查看绑定'),
              h('form',{className:'os-form',onSubmit:async event=>{event.preventDefault();const value=await run('projects',{operation:'update',id:item.id,expectedVersion:item.version,aliases:aliases(drafts[item.id]??item.aliases?.join('，')??'')});if(value!==undefined)await load()}},
                h('label',{htmlFor:domId(`os-project-${item.id}`)},'常用叫法'),h('input',{id:domId(`os-project-${item.id}`),value:drafts[item.id]??item.aliases?.join('，')??'',onChange:e=>setDrafts(previous=>({...previous,[item.id]:e.target.value}))}),h('button',{type:'submit',disabled:busy},'保存叫法')),
              h('p',{className:'os-hint'},'只能从所属或已登记的工作区修改；只读共享不授予编辑权。'),
              professional?h('p',{className:'os-code'},`${item.id} · v${item.version}`):null,
              ...item.bindings.map(binding=>h('div',{key:binding.id,className:'os-notice'},h('span',{},binding.status==='active'?'绑定有效':'绑定已撤回'),professional?h('small',{className:'os-code'},` ${binding.workspace} · v${binding.version}`):null,
                binding.status==='active'?h('button',{type:'button',disabled:busy,onClick:async()=>{const value=await run('projects',{operation:'revoke',bindingId:binding.id,expectedVersion:binding.version,reason:'Owner withdrew workspace name binding'});if(value!==undefined)await load()}},'撤回这个绑定'):null))
            )))):h('p',{className:'os-hint'},'当前范围还没有项目登记。没有可见登记不代表其他项目不存在。'),
          items?.length?h('details',{},h('summary',{},'把另一份工作区绑定到已有项目'),h('p',{className:'os-hint'},'只改变名字映射；原有资料仍按各自授权读取。请先打开目标工作区的会话。'),
            h('form',{className:'os-form',onSubmit:async event=>{event.preventDefault();const item=items.find(value=>value.id===selected);if(!item)return;const value=await run('projects',{operation:'bind',id:item.id,expectedVersion:item.version,...(target?{targetSessionId:target}:{})});if(value!==undefined)await load()}},
              h('div',{},h('label',{htmlFor:domId('os-project-existing')},'已有项目'),h('select',{id:domId('os-project-existing'),value:selected,required:true,onChange:e=>setSelected(e.target.value)},h('option',{value:''},'选择项目'),...items.map(item=>h('option',{key:item.id,value:item.id},item.label)))),
              h('div',{},h('label',{htmlFor:domId('os-project-target')},'目标工作会话'),h('select',{id:domId('os-project-target'),value:target,onChange:e=>setTarget(e.target.value)},h('option',{value:''},'当前会话'),...scopes.map((scope,index)=>h('option',{key:scope.sessionId,value:scope.sessionId},sessionName(sessionState?.byId?.[scope.sessionId],scope,index))))),h('button',{type:'submit',disabled:busy||!selected},'核对并绑定'))):null)
      }
      function Diagnostics({ data, busy, run, refresh, scopes = [], session = '', sessionState, onTab, TierSettings }) {
        const storedConfig = data?.settings || {}, ready = Boolean(data?.settings)
        const [optimistic, setOptimistic] = React.useState({})
        const [drafts, setDrafts] = React.useState({}), [notices, setNotices] = React.useState({})
        const [saveFeedback, setSaveFeedback] = React.useState('')
        const [saving, setSaving] = React.useState(false), savingRef = React.useRef(false), saveGeneration = React.useRef(0)
        const settingsBusy = busy || saving
        const config = { ...storedConfig, ...optimistic }
        const [directory, setDirectory] = React.useState(null), [directoryError, setDirectoryError] = React.useState('')
        const [directoryLoading, setDirectoryLoading] = React.useState(true)
        const [provider, setProvider] = React.useState(config.aiProvider || ''), [model, setModel] = React.useState(config.aiModel || '')
        const [modelNotice, setModelNotice] = React.useState(''), [exported, setExported] = React.useState(null)
        const [projectsOpen, setProjectsOpen] = React.useState(false), [maintenanceOpen, setMaintenanceOpen] = React.useState(false)
        const [architecture, setArchitecture] = useArchitectureEnabled()
        const alive = React.useRef(false), generation = React.useRef(0)
        React.useEffect(() => { setProvider(config.aiProvider || ''); setModel(config.aiModel || '') }, [config.aiProvider, config.aiModel])
        const loadDirectory = async () => {
          const ticket = ++generation.current
          setDirectoryLoading(true); setDirectoryError('')
          try {
            const value = await run('models', {})
            if (!alive.current || ticket !== generation.current) return
            if (value && Array.isArray(value.providers)) { setDirectory(value); setDirectoryError('') }
            else { setDirectory(null); setDirectoryError('暂时没有读到可用模型。已保存的选择会保留。') }
          } catch { if (alive.current && ticket === generation.current) { setDirectory(null); setDirectoryError('模型列表读取失败，请稍后刷新。') } }
          finally { if (alive.current && ticket === generation.current) setDirectoryLoading(false) }
        }
        React.useEffect(() => {
          alive.current = true; setDirectory(null); loadDirectory()
          return () => { alive.current = false; generation.current++; saveGeneration.current++ }
        }, [session])
        const update = async patch => {
          // React may batch repeated events before busy is rendered; acquire the lock synchronously.
          if (!alive.current || savingRef.current || busy || !ready) return undefined
          const ticket = saveGeneration.current
          savingRef.current = true; setSaving(true); setSaveFeedback('正在保存…')
          setOptimistic(previous => ({ ...previous, ...patch }))
          try {
            const value = await run('settings', { operation: 'update', ...patch })
            if (!alive.current || ticket !== saveGeneration.current) return undefined
            if (value !== undefined) { await refresh(); if (alive.current) setSaveFeedback('设置已保存，后续步骤使用新设置。') }
            else setSaveFeedback('保存失败，原设置仍然有效。')
            return alive.current && ticket === saveGeneration.current ? value : undefined
          } catch (error) {
            if (alive.current && ticket === saveGeneration.current) setSaveFeedback(`保存失败：${error.message || '请稍后重试'}`)
            return undefined
          } finally {
            savingRef.current = false
            if (alive.current && ticket === saveGeneration.current) { setSaving(false); setOptimistic({}) }
          }
        }
        const toggle = (key, title, help, dependency = true) => h('div', { className: 'os-setting-row', key },
          h('div', {}, h('strong', {}, title), h('p', {}, help)), h('label', { className: 'os-toggle' },
            h('input', { type: 'checkbox', role: 'switch', 'aria-label': title, checked: config[key] === true, disabled: settingsBusy || !ready || !dependency, onChange: event => update({ [key]: event.target.checked }) }), h('span', {}, !ready ? '读取中' : config[key] ? '开启' : '关闭')))
        const providers = directory?.providers || [], selectedProvider = providers.find(item => item.id === provider)
        const models = selectedProvider?.models || [], knownProvider = !provider || providers.some(item => item.id === provider)
        const knownModel = !model || models.some(item => item.id === model)
        const modelDirty = provider !== (config.aiProvider || '') || model !== (config.aiModel || '')
        const savedProvider = providers.find(item => item.id === config.aiProvider)
        const savedModel = savedProvider?.models?.find(item => item.id === config.aiModel)
        const currentModel = config.aiProvider ? `${savedProvider?.label || config.aiProvider} · ${savedModel?.label || config.aiModel || '尚未选择模型'}` : '跟随当前会话'
        const saveModel = async event => { event.preventDefault(); const result = await update({ aiProvider: provider, aiModel: provider ? model : '' }); if (result !== undefined && alive.current) setModelNotice('模型选择已保存，后续后台任务使用新选择。') }
        const schema = data?.settingsSchema
        const selectedPreset = schema?.presets?.find(item => item.value === config.contextPreset)
        const presetAdjusted = selectedPreset?.values && Object.entries(selectedPreset.values).some(([key, value]) => config[key] !== value)
        const selectSetting = (key, title, help, options) => h('div', { className: 'os-setting-row', key },
          h('div', {}, h('strong', {}, title), h('p', {}, help)), h('select', { className: 'os-inline-select', 'aria-label': title, value: config[key], disabled: settingsBusy || !ready || !schema,
            onChange: async event => { const value = await update({ [key]: event.target.value }); if (value !== undefined && alive.current && key === 'contextPreset') { setDrafts(previous => ({ ...previous, compression: {} })); setNotices(previous => ({ ...previous, compression: '' })) } } },
            ...options.map(option => h('option', { key: option.value, value: option.value }, option.label))))
        const numericGroup = group => {
          const draft = drafts[group.id] || {}
          const inputValue = field => draft[field.key] ?? String(config[field.key] ?? '')
          const dirty = group.fields.some(field => inputValue(field) !== String(config[field.key] ?? ''))
          const notice = notices[group.id]
          const save = async event => {
            event.preventDefault()
            const patch = {}
            for (const field of group.fields) {
              const text = inputValue(field).trim(), value = text === '' && field.nullable ? null : Number(text)
              if (!(field.nullable && value === null) && (!text || !Number.isFinite(value) || value < field.min || value > field.max || field.step === 1 && !Number.isSafeInteger(value))) {
                setNotices(previous => ({ ...previous, [group.id]: { error: true, text: `${field.label}须为 ${field.min}–${field.max} 之间的${field.step === 1 ? '整数' : '数值'}` } })); return
              }
              patch[field.key] = value
            }
            const result = await update(patch)
            if (!alive.current) return
            setNotices(previous => ({ ...previous, [group.id]: { error: result === undefined, text: result === undefined ? '未保存，请检查参数关系或连接后重试。草稿已保留。' : '本组参数已保存。' } }))
            if (result !== undefined) setDrafts(previous => ({ ...previous, [group.id]: {} }))
          }
          return h('details', { key: group.id, className: 'os-settings-advanced' }, h('summary', {}, group.title),
            h('p', { className: 'os-hint' }, group.help),
            h('form', { className: 'os-model-form os-parameters', 'aria-label': group.title, noValidate: true, onSubmit: save },
              ...group.fields.map(field => h('div', { key: field.key },
                h('label', { htmlFor: domId(`os-param-${field.key}`) }, field.label, h('small', {}, ` · ${field.unit}`)),
                h('input', { id: domId(`os-param-${field.key}`), type: 'number', min: field.min, max: field.max, step: field.step, value: inputValue(field), required: !field.nullable,
                  placeholder: field.nullable ? '跟随当前模型' : undefined, disabled: settingsBusy || !ready,
                  'aria-describedby': domId(`os-help-${field.key}`),
                  onChange: event => { const value = event.target.value; setDrafts(previous => ({ ...previous, [group.id]: { ...previous[group.id], [field.key]: value } })); setNotices(previous => ({ ...previous, [group.id]: null })) } }),
                h('p', { id: domId(`os-help-${field.key}`), className: 'os-hint' }, `${field.min}–${field.max}${field.help ? `；${field.help}` : ''}`))),
              h('div', { className: 'os-model-footer' }, h('button', { type: 'submit', className: 'os-primary', disabled: settingsBusy || !ready || !dirty }, `保存${group.title}`),
                h('button', { type: 'button', disabled: settingsBusy || !dirty, onClick: () => { setDrafts(previous => ({ ...previous, [group.id]: {} })); setNotices(previous => ({ ...previous, [group.id]: null })) } }, '放弃本组修改'))),
            notice ? h('p', { className: 'os-hint', role: notice.error ? 'alert' : 'status' }, notice.text) : null)
        }
        const download = () => { if (!exported) return; const url = URL.createObjectURL(new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = 'origin-stone-export.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 0) }
        return h('div', { className: 'os-v07-settings' },
          h('section', { className: 'os-settings-status', 'aria-label': '自动工作状态' },
            h('div', {}, h('div', { className: 'os-status-title' }, h('span', { className: 'os-status-dot', 'data-active': ready && !config.paused && data?.enabled !== false }), h('h3', {}, !ready ? '正在连接源石' : config.paused ? '自动整理已暂停' : data?.enabled === false ? '源石尚未运行' : '源石在后台工作')),
              h('p', {}, '记忆核对、经验整理和技能维护由 AI 完成。设置适用于当前身份的所有工作区。')),
            h('button', { type: 'button', disabled: settingsBusy || !ready, onClick: () => update({ paused: !config.paused }) }, config.paused ? '恢复工作' : '暂停工作')),
          saveFeedback ? h('p', { className: 'os-hint', role: 'status' }, saveFeedback) : null,
          (data?.host?.build??data?.build)?.id ? h('p',{className:'os-hint','aria-label':'当前加载构建'},
            `当前加载：${(data.host?.build??data.build).version} · ${(data.host?.build??data.build).id.slice(0,12)} · ${(data.host?.build??data.build).loadedAt ? new Date((data.host?.build??data.build).loadedAt).toLocaleString('zh-CN', { hour12:false }) : '加载时间未知'}`) : null,
          h('section', { className: 'os-settings-group os-model-group', 'aria-labelledby': domId('os-ai-title') },
            h('div', { className: 'os-group-heading' }, h('div', {}, h('h3', { id: domId('os-ai-title') }, 'AI 模型'), h('p', {}, '用于记忆核对、语境理解和经验提炼。')), h('span', { className: 'os-auto-label' }, '自动审核')),
            toggle('auxiliaryCallsEnabled', '允许额外模型调用', config.auxiliaryCallsLocked
              ? '宿主配置已关闭辅助模型调用。'
              : '关闭后停止发起额外模型调用。主会话和本地原文回读照常可用。', !config.auxiliaryCallsLocked),
            h('form', { className: 'os-model-form', onSubmit: saveModel },
              h('div', {}, h('label', { htmlFor: domId('os-ai-provider') }, '供应商'), h('select', { id: domId('os-ai-provider'), value: provider, disabled: settingsBusy || !ready, onChange: event => { setProvider(event.target.value); setModel(''); setModelNotice('') } },
                h('option', { value: '' }, '跟随当前会话'), !knownProvider ? h('option', { value: provider }, `${provider}（暂不可用）`) : null,
                ...providers.map(item => h('option', { key: item.id, value: item.id }, item.label || item.id)))),
              h('div', {}, h('label', { htmlFor: domId('os-ai-model') }, '模型'), h('select', { id: domId('os-ai-model'), value: model, disabled: settingsBusy || !ready || !provider, onChange: event => { setModel(event.target.value); setModelNotice('') }, required: Boolean(provider) },
                h('option', { value: '' }, provider ? '选择模型' : '使用会话模型'), !knownModel ? h('option', { value: model }, `${model}（暂不可用）`) : null,
                ...models.map(item => h('option', { key: item.id, value: item.id }, item.label || item.id)))) ,
              h('div', { className: 'os-model-footer' }, h('p', { className: 'os-hint' }, `当前：${currentModel}`), h('button', { type: 'submit', className: 'os-primary', disabled: settingsBusy || !ready || !modelDirty || Boolean(provider && (!model || !knownProvider || !knownModel)) }, '保存选择'))),
            h('div', { className: 'os-group-links' }, h('button', { type: 'button', disabled: settingsBusy, onClick: loadDirectory }, '刷新模型列表')),
            directoryLoading ? h('p', { className: 'os-hint', role: 'status' }, '正在读取模型列表…') : null,
            !directoryLoading && directory && !providers.length ? h('p', { className: 'os-hint', role: 'status' }, '宿主尚未配置可用模型。可以保留已保存的选择，或跟随当前会话。') : null,
            !directoryLoading && selectedProvider && !models.length ? h('p', { className: 'os-hint', role: 'status' }, '该供应商暂无可用模型。请选择其他供应商，或跟随当前会话。') : null,
            directoryError ? h('p', { className: 'os-hint', role: 'status' }, directoryError) : null,
            modelNotice ? h('p', { className: 'os-hint', role: 'status' }, modelNotice) : null,
            h('p', { className: 'os-settings-note' }, '使用宿主中已配置的模型连接，无需在这里填写密钥。')),
          h('section', { className: 'os-settings-group', 'aria-labelledby': domId('os-habits-title') },
            h('div', { className: 'os-group-heading' }, h('div', {}, h('h3', { id: domId('os-habits-title') }, '工作习惯'), h('p', {}, '换个会话，也能延续你的做事方式。'))),
            toggle('workModesEnabled', '记住工作模式', '保存你明确约定的步骤、工作态度和适用范围。'),
            toggle('contextualRecallEnabled', '结合语境理解“老规矩”', '按当前目标匹配工作模式；这一次的例外单独处理。', config.workModesEnabled === true),
            h('div', { className: 'os-group-links' }, h('button', { type: 'button', onClick: () => onTab?.('records') }, '查看与更正记忆'))),
          h('section', { className: 'os-settings-group', 'aria-labelledby': domId('os-learning-title') },
            h('div', { className: 'os-group-heading' }, h('div', {}, h('h3', { id: domId('os-learning-title') }, '经验与技能'), h('p', {}, '记下遇到的问题，把验证过的解决办法留给下次。'))),
            toggle('extraction', '自动提炼对话记忆', '从保存的原文提炼候选记忆；关闭后仍可核对已有候选和整理经验。'),
            toggle('experienceLearningEnabled', '积累解决问题的经验', '关联失败尝试、修复和验证结果；未验证的内容留作线索。'),
            toggle('skillGenerationEnabled', '自动提炼可复用技能', '从有依据的经验生成技能，保留前提和失败边界。', config.experienceLearningEnabled === true),
            toggle('skillAutoActivate', '自动启用通过核对的技能', 'AI 完成核对后按需使用；发现反例会修订或暂停。', config.experienceLearningEnabled === true && config.skillGenerationEnabled === true),
            h('p', { className: 'os-settings-note' }, '常规整理不需要逐条审批。证据不足时，AI 保留待验证状态。'), h('div', { className: 'os-group-links' }, h('button', { type: 'button', onClick: () => onTab?.('records') }, '查看经验与技能'))),
          h('section', { className: 'os-settings-group', 'aria-labelledby': domId('os-context-title') },
            h('div', { className: 'os-group-heading' }, h('div', {}, h('h3', { id: domId('os-context-title') }, '上下文'), h('p', {}, '按需找回相关内容，减少反复发送同一份资料。'))),
            toggle('recallEnabled', '自动提供相关记忆', '把当前任务用得上的记忆交给会话 AI。'),
            toggle('resultReductionEnabled', '自动精简重复内容', '合并重复读取的内容，保留原文供需要时查阅。'),
            toggle('cachedPreparationEnabled', '后台整理节省用量', '满足复用条件时减少重复输入，实际费用可在用量页查看。'),
            // The tier page owns automatic compression: its watermarks, its summary
            // policy and its own on/off switch. Manual knobs moved into 功能参数 below,
            // so the everyday surface is one choice instead of a field list.
            TierSettings ? h(TierSettings) : null,
            h('div', { className: 'os-setting-row' }, h('div', {}, h('strong', {}, '长对话整理方式'), h('p', {}, '已使用其他压缩插件时，交给外部工具管理。')),
              h('select', { className: 'os-inline-select', 'aria-label': '上下文管理方式', value: config.contextMode || 'managed', disabled: settingsBusy || !ready, onChange: event => update({ contextMode: event.target.value }) }, h('option', { value: 'managed' }, '源石管理'), h('option', { value: 'external' }, '外部工具管理'))),
            h('div', { className: 'os-group-links' }, h('button', { type: 'button', onClick: () => onTab?.('costs') }, '查看用量与费用'))),
          h('section', { className: 'os-settings-group', 'aria-labelledby': domId('os-delivery-title') },
            h('div', { className: 'os-group-heading' }, h('div', {}, h('h3', { id: domId('os-delivery-title') }, '交付核查'), h('p', {}, '结合来源检查交付内容，核查结果保留未解决项。'))),
            toggle('deliveryCheck', '自动核查交付', '在回答结束时核查；自动修订次数由下面的参数控制。')),
          h('section', { className: 'os-settings-group', 'aria-labelledby': domId('os-parameters-title') },
            h('div', { className: 'os-group-heading' }, h('div', {}, h('h3', { id: domId('os-parameters-title') }, '功能参数'), h('p', {}, '展开后按组保存。功能关闭时也可预先设置；保存不会清空已发生的用量或预算预留。'))),
            selectSetting('contextAutomation', '压缩策略', '按模型窗口和请求压力安排整理。连续低命中可延后可选整理，主任务继续执行。', [{ value: 'adaptive', label: '自动自适应（推荐）' }, { value: 'manual', label: '手动参数' }]),
            config.contextAutomation !== 'adaptive' ? selectSetting('contextPreset', '压缩档位', '切换后重置八项压缩参数；可在下面展开微调。', schema?.presets || []) : null,
            config.contextAutomation !== 'adaptive' ? h('p', { className: 'os-hint' }, selectedPreset?.help, presetAdjusted ? ' 当前档位参数已微调。' : '') : null,
            config.contextAutomation !== 'adaptive' && presetAdjusted ? h('div', { className: 'os-group-links' }, h('button', { type: 'button', disabled: settingsBusy || !ready, onClick: async () => {
              const result = await update({ contextPreset: config.contextPreset });
              if (result !== undefined && alive.current) { setDrafts(previous => ({ ...previous, compression: {} })); setNotices(previous => ({ ...previous, compression: null })) }
            } }, '恢复档位参数')) : null,
            config.contextAutomation !== 'adaptive' ? toggle('contextV2', '启用分层折叠', '启用后可以分层折叠并保留原文索引。') : null,
            config.contextAutomation !== 'adaptive' ? selectSetting('cacheAdmissionMode', '缓存约束方式', '此约束仅用于手动模式的上下文整理。', [{ value: 'observe', label: '仅观察' }, { value: 'enforce', label: '强制约束' }]) : null,
            toggle('observeRequestPrefixes', '观察请求前缀复用', '记录请求前缀的复用情况，供用量诊断使用。'),
            schema?.groups ? schema.groups.filter(group => config.contextAutomation !== 'adaptive' || !['compression','folding'].includes(group.id)).map(numericGroup) : h('p', { className: 'os-hint', role: 'status' }, '功能参数尚未加载，请刷新或确认后端版本。')),
          h('details', { className: 'os-settings-advanced' }, h('summary', {}, '资料管理与显示'),
            h('div', { className: 'os-setting-row' }, h('div', {}, h('strong', {}, '保存新对话与工具结果'), h('p', {}, '只保存当前允许读取的可见内容。')),
              h('label', { className: 'os-toggle' }, h('input', { type: 'checkbox', role: 'switch', 'aria-label': '保存新对话与工具结果', checked: config.captureEnabled === true, disabled: settingsBusy || !ready, onChange: event => update({ captureEnabled: event.target.checked }) }), h('span', {}, config.captureEnabled ? '开启' : '关闭'))),
            toggle('maintenanceEnabled', '后台整理', '应用运行且空闲时处理；前台工作优先。'),
            h('div', { className: 'os-setting-row' }, h('div', {}, h('strong', {}, '实时架构悬浮窗'), h('p', {}, '需要观察运行过程时再打开。')), h('label', { className: 'os-toggle' }, h('input', { type: 'checkbox', role: 'switch', 'aria-label': '显示实时架构悬浮窗', checked: architecture, onChange: event => setArchitecture(event.target.checked) }), h('span', {}, architecture ? '显示' : '隐藏'))),
            h('div', { className: 'os-group-links' }, h('button', { type: 'button', onClick: () => globalThis.dispatchEvent(new Event('origin-stone:reveal-monitor')) }, '找回源石悬浮窗'), h('button', { type: 'button', onClick: () => onTab?.('sharing') }, '跨项目读取权限')),
            h('details', { open: projectsOpen, onToggle: event => setProjectsOpen(event.currentTarget.open) }, h('summary', {}, '项目名称与工作区'), projectsOpen ? h(ProjectSettings, { key: session, scopes, session, sessionState, busy, run, professional: false }) : null),
            h('details', {}, h('summary', {}, '备份资料'), h('p', { className: 'os-hint' }, '导出当前可读范围，文件可能包含原话。'), h('div', { className: 'os-actions' }, h('button', { type: 'button', disabled: busy, onClick: async () => { const value = await run('export'); if (value !== undefined) setExported(value) } }, '生成资料副本'), exported ? h('button', { type: 'button', onClick: download }, '下载副本') : null)),
            h('details', { open: maintenanceOpen, onToggle: event => setMaintenanceOpen(event.currentTarget.open) }, h('summary', {}, '清理与恢复'), maintenanceOpen ? h(Maintenance, { busy, run, refresh }) : null),
            h('details', {}, h('summary', {}, '运行诊断'), h('p', { className: 'os-hint' }, '供 AI 排查使用，无需手动填写。'), h('pre', { className: 'os-code os-json' }, JSON.stringify(data, null, 2)))))
      }

      function Sharing({ scopes, session, busy, run, sessionState }) {
        const [target, setTarget] = React.useState('')
        const [reason, setReason] = React.useState('')
        const [grants, setGrants] = React.useState(null)
        const [expiresAt, setExpiresAt] = React.useState('')
        const refresh = async () => { const value = await run('scope', { operation: 'list' }); if (value !== undefined) setGrants(Array.isArray(value) ? value : value.grants || []) }
        return h('div', {}, h('section', { className: 'os-section' }, h('h3', {}, '跨工作区共享'),
          h('p', { className: 'os-hint' }, '允许所选目标读取当前项目及明确映射的源会话/任务资料。源、目标身份由宿主核对；不会开放其他私密会话，不转移所有权或授予执行权限。撤回从下一次读取立即生效。'),
          h('form', { className: 'os-form', onSubmit: async (event) => { event.preventDefault(); const result = await run('scope', { operation: 'grant', targetSessionId: target, reason, ...(expiresAt.trim() ? { expiresAt: expiresAt.trim() } : {}) }); if (result !== undefined) { setReason(''); await refresh() } } },
            h('div', {}, h('label', { htmlFor: domId('os-share-target') }, '目标工作会话'), h('p', { className: 'os-hint' }, '选择哪个会话可以读取当前项目的资料。只有确实需要跨项目协作时才设置。'), h('select', { id: domId('os-share-target'), value: target, required: true, onChange: event => setTarget(event.target.value) }, h('option', { value: '' }, '选择读取方'), ...scopes.filter(scope => scope.sessionId !== session).map((scope, index) => h('option', { key: scope.sessionId, value: scope.sessionId }, sessionName(sessionState?.byId?.[scope.sessionId], scope, index))))),
            h('div', {}, h('label', { htmlFor: domId('os-share-reason') }, '授权原因'), h('input', { id: domId('os-share-reason'), value: reason, required: true, onChange: event => setReason(event.target.value) })),
            h('div', {}, h('label', { htmlFor: domId('os-share-expiry') }, '授权到期时间（ISO 8601，可留空）'), h('input', { id: domId('os-share-expiry'), value: expiresAt, onChange: event => setExpiresAt(event.target.value) })),
            h('div', {}, h('button', { type: 'submit', disabled: busy, className: 'os-primary' }, '授权目标读取'))),
          h('div', { className: 'os-actions' }, h('button', { type: 'button', disabled: busy, onClick: refresh }, '查看共享授权')),
          grants ? h('ul', { className: 'os-list', 'aria-label': '共享授权列表' }, grants.map(grant => h('li', { key: grant.id }, h('p', { className: 'os-code' }, `${grant.id} · v${grant.version} · ${grant.status || grant.state || 'active'}`), h('p', {}, grant.reason), h('p', { className: 'os-code' }, `来源 ${JSON.stringify(grant.source)} → 目标 ${JSON.stringify(grant.target)}`), grant.expiresAt ? h('p', { className: 'os-hint' }, `到期 ${grant.expiresAt}`) : null, h('button', { type: 'button', disabled: busy || ['revoked', 'expired'].includes(grant.status) || grant.source?.session && grant.source.session !== session, onClick: async () => { const result = await run('scope', { operation: 'revoke', id: grant.id, expectedVersion: grant.version, reason: 'Owner revoked sharing from management page' }); if (result !== undefined) await refresh() } }, '撤回共享')))) : null))
      }
      function RuleReview({ view, busy, run, refreshed, session }) {
        const record = view.record
        const spec = record.metadata.memoryRule
        const needle = spec.conditions?.find(condition => condition.field === 'body' && condition.op === 'contains')?.value || '示例'
        const buildCases = () => [
          { kind: 'positive', event: { type: spec.eventType, body: String(needle), session }, expectedMatch: true },
          { kind: 'negative', event: { type: spec.eventType, body: '不匹配的普通消息', session: spec.eventType === 'exception' ? `${session}-other` : session }, expectedMatch: false },
          { kind: 'regression', event: { type: spec.eventType === 'failure' ? 'handoff' : 'failure', body: String(needle), session }, expectedMatch: false },
        ]
        const [cases, setCases] = React.useState(JSON.stringify(buildCases(), null, 2))
        const [caseError, setCaseError] = React.useState('')
        const [evidence, setEvidence] = React.useState(null)
        const [sourceId, setSourceId] = React.useState('')
        const [processed, setProcessed] = React.useState(null)
        const [ruleText, setRuleText] = React.useState(JSON.stringify(spec, null, 2))
        const [revisionBody, setRevisionBody] = React.useState(record.body)
        const [revisionError, setRevisionError] = React.useState('')
        const validation = record.metadata.ruleValidation
        return h('article', { className: 'os-detail', 'aria-label': '提炼规则详情' }, h(ViewTags, { view }), h('h3', {}, record.title), h('p', {}, record.body),
          h('details', {}, h('summary', {}, '规则条件与候选输出'), h('pre', { className: 'os-code os-json' }, JSON.stringify(spec, null, 2))),
          h('details', {}, h('summary', {}, '修订为新的候选版本'), h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); let parsed; try { parsed = JSON.parse(ruleText); setRevisionError('') } catch { setRevisionError('规则契约不是有效 JSON。'); return }
            const result = await run('rules', { operation: 'revise', id: record.id, expectedVersion: record.version, record: { title: record.title, body: revisionBody, rule: parsed } }); if (result !== undefined) await refreshed() } },
            h('label', { htmlFor: domId('os-rule-revision-body') }, '修订目的与限制'), h('input', { id: domId('os-rule-revision-body'), value: revisionBody, required: true, onChange: event => setRevisionBody(event.target.value) }),
            h('label', { htmlFor: domId('os-rule-revision-spec') }, '新版本完整契约（JSON）'), h('textarea', { id: domId('os-rule-revision-spec'), value: ruleText, required: true, onChange: event => setRuleText(event.target.value) }),
            revisionError ? h('p', { className: 'os-error', role: 'alert' }, revisionError) : null,
            h('p', { className: 'os-hint' }, '修订会保留旧版，立即停用此规则并要求新版本重新验证；依赖旧版的候选进入复核。'), h('div', {}, h('button', { type: 'submit', disabled: busy }, '保存规则候选新版本')))),
          h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); let parsed; try { parsed = JSON.parse(cases); setCaseError('') } catch { setCaseError('测试案例不是有效 JSON，请检查后再验证。'); return }
            const result = await run('rules', { operation: 'validate', id: record.id, expectedVersion: record.version, evidence: { cases: parsed } }); if (result !== undefined) await refreshed() } },
            h('label', { htmlFor: domId('os-rule-cases') }, '正例、反例与旧行为回归案例（JSON，可编辑）'), h('textarea', { id: domId('os-rule-cases'), value: cases, required: true, spellCheck: false, onChange: event => { setCases(event.target.value); setCaseError('') } }),
            caseError ? h('p', { className: 'os-error', role: 'alert' }, caseError) : null,
            h('p', { className: 'os-hint' }, '验证实际运行事件分流和明确条件，不证明语义判断或因果收益。每类案例都必须保留，失败会阻止启用。'), h('div', {}, h('button', { type: 'submit', disabled: busy }, '运行规则案例验证'))),
          validation ? h('div', { className: 'os-notice' }, h('p', {}, `本版本验证：${validation.outcome === 'passed' ? '通过条件检查' : '未通过'}`),
            h('button', { type: 'button', disabled: busy, onClick: async () => { const result = await run('read', { id: validation.evidenceId }); if (result !== undefined) setEvidence(result) } }, '查看实际验证报告'),
            evidence?.record ? h('pre', { className: 'os-code os-json' }, evidence.record.body) : null) : null,
          h('div', { className: 'os-actions' }, h('button', { type: 'button', className: 'os-primary', disabled: busy || validation?.outcome !== 'passed' || record.status === 'active', onClick: async () => { const result = await run('rules', { operation: 'activate', id: record.id, expectedVersion: record.version }); if (result !== undefined) await refreshed() } }, '启用已验证规则'),
            h('button', { type: 'button', disabled: busy || record.status === 'revoked', onClick: async () => { const result = await run('retract', { id: record.id, expectedVersion: record.version, reason: 'Owner withdrew this processing rule from management' }); if (result !== undefined) await refreshed() } }, '停用此规则')),
          record.status === 'active' ? h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const result = await run('rules', { operation: 'process', event: { type: spec.eventType, sourceId: sourceId.trim() } }); if (result !== undefined) setProcessed(result) } }, h('label', { htmlFor: domId('os-rule-event') }, '处理已存档的宿主事件 ID'), h('input', { id: domId('os-rule-event'), value: sourceId, required: true, onChange: event => setSourceId(event.target.value) }), h('p', { className: 'os-hint' }, '主体、原话及失败状态会从档案重新读取。规则只提出候选，不会自动采纳、修改偏好或执行操作。'), h('div', {}, h('button', { type: 'submit', disabled: busy }, '按启用规则生成候选')), processed ? h('pre', { className: 'os-code os-json', 'aria-label': '规则处理结果' }, JSON.stringify(processed, null, 2)) : null) : null)
      }
      function Rules({ busy, run, session }) {
        const [rows, setRows] = React.useState(null)
        const [selected, setSelected] = React.useState('')
        const [title, setTitle] = React.useState('')
        const [body, setBody] = React.useState('')
        const [eventType, setEventType] = React.useState('correction')
        const [needle, setNeedle] = React.useState('纠正')
        const [sources, setSources] = React.useState('')
        const refresh = async () => { const result = await run('rules', { operation: 'list' }); if (result !== undefined) setRows(rowsOf(result)) }
        React.useEffect(() => { refresh() }, [])
        const view = rows?.find(item => item.record.id === selected)
        return h('div', {}, h('section', { className: 'os-section' }, h('h3', {}, '可修订的记忆提炼规则'), h('p', { className: 'os-hint' }, '纠正、局部例外、失败和交接分别处理。新规则先保存候选，经正例、反例与旧行为回归验证后再显式启用；规则的输出仍是候选。'),
          h('details', {}, h('summary', {}, '提出新的提炼规则'), h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const refs = [];
            for (const id of sources.split(',').map(value => value.trim()).filter(Boolean)) { const result = await run('read', { id }); if (!result?.record) return; refs.push({ id, version: result.record.version }) }
            const result = await run('rules', { operation: 'propose', record: { title, body, sources: refs, rule: { eventType, conditions: [{ field: 'body', op: 'contains', value: needle }, ...(eventType === 'exception' ? [{ field: 'session', op: 'eq', value: session }] : [])],
              output: { kind: 'CLAIM', title: `${title} · 待核对`, body: '{{text}}', metadata: { claimType: 'report' } } } } });
            if (result !== undefined) { setSelected(result.id); await refresh() } } },
            ...[['os-rule-title', '规则名称', title, setTitle], ['os-rule-body', '规则目的与限制', body, setBody], ['os-rule-needle', '原文必须包含的明确文字', needle, setNeedle], ['os-rule-sources', '规则依据 ID（逗号分隔）', sources, setSources]].map(([id, label, value, setter]) => h('div', { key: id }, h('label', { htmlFor: id }, label), h('input', { id, value, required: true, onChange: event => setter(event.target.value) }))),
            h('div', {}, h('label', { htmlFor: domId('os-rule-type') }, '处理事件'), h('select', { id: domId('os-rule-type'), value: eventType, onChange: event => setEventType(event.target.value) }, ...[['correction', '明确纠正'], ['exception', '本次例外'], ['failure', '失败观察'], ['handoff', '交接与未完成项']].map(([value, label]) => h('option', { key: value, value }, label)))),
            h('div', {}, h('button', { type: 'submit', disabled: busy }, '保存提炼规则候选')))),
          h('button', { type: 'button', disabled: busy, onClick: refresh }, '刷新提炼规则')),
          h('div', { className: 'os-layout' }, h('div', {}, rows?.length ? h('ul', { className: 'os-list', 'aria-label': '提炼规则列表' }, ...rows.map(item => h('li', { key: item.record.id }, h('button', { type: 'button', className: 'os-record', 'aria-current': selected === item.record.id, disabled: busy, onClick: () => setSelected(item.record.id) }, h(ViewTags, { view: item }), h('span', { className: 'os-record-title' }, item.record.title))))) : h('p', { className: 'os-empty' }, rows ? '当前范围暂无提炼规则。' : '正在读取规则…')),
            view ? h(RuleReview, { key: `${view.record.id}:${view.record.version}`, view, busy, run, refreshed: refresh, session }) : h('p', { className: 'os-empty' }, '选择规则，查看版本、测试与启用条件。')))
      }
      function ExperimentReview({ busy, run }) {
        const [runId, setRunId] = React.useState('')
        const [report, setReport] = React.useState(null)
        const [body, setBody] = React.useState('')
        const [proposal, setProposal] = React.useState(null)
        const [decision, setDecision] = React.useState('rejected')
        const [note, setNote] = React.useState('')
        return h('section', { className: 'os-section', 'aria-label': '实验规则人工评审' }, h('h3', {}, '报告回读与改进提案'),
          h('form', { className: 'os-toolbar', onSubmit: async event => { event.preventDefault(); const value = await run('evaluation', { operation: 'report', runId: runId.trim() }); if (value !== undefined) { setReport(value); setProposal(null) } } }, h('label', { htmlFor: domId('os-report-id') }, '实验报告 ID'), h('input', { id: domId('os-report-id'), value: runId, required: true, onChange: event => { setRunId(event.target.value); setReport(null); setProposal(null) } }), h('button', { type: 'submit', disabled: busy }, '回读实验报告')),
          report ? h(React.Fragment, {}, h('p', { className: 'os-hint', role: 'status' }, report.gate?.reviewEligible ? '报告满足当前实验门槛，可提出人工评审候选。' : `报告尚未满足采纳门槛：${(report.gate?.reasons || []).join('；') || '需回读报告'}`), h('details', {}, h('summary', {}, '查看完整报告与归因边界'), h('pre', { className: 'os-code os-json', 'aria-label': '回读实验报告正文' }, JSON.stringify(report, null, 2))),
            h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const value = await run('evaluation', { operation: 'propose-rule', runId: report.runId, body }); if (value !== undefined) { setProposal(value); setDecision('rejected'); setNote('') } } }, h('div', {}, h('label', { htmlFor: domId('os-experiment-rule') }, '改进方法及适用边界'), h('textarea', { id: domId('os-experiment-rule'), value: body, required: true, maxLength: 16000, onChange: event => setBody(event.target.value) })), h('p', { className: 'os-hint' }, '提出后仍为描述性候选；实验结果不计真实共同经历，也不授予代码执行权限。'), h('div', {}, h('button', { type: 'submit', disabled: busy }, '保存实验改进提案')))) : null,
          proposal ? h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const value = await run('evaluation', { operation: 'review-rule', id: proposal.ruleId, expectedVersion: proposal.version, decision, note }); if (value !== undefined) setProposal(value) } }, h('p', { className: 'os-hint', 'aria-label': '实验提案状态' }, `${proposal.ruleId} · v${proposal.version} · ${proposal.status}`),
            h('div', {}, h('label', { htmlFor: domId('os-rule-review-decision') }, '人工评审决定'), h('select', { id: domId('os-rule-review-decision'), value: decision, onChange: event => setDecision(event.target.value) }, h('option', { value: 'rejected' }, '拒绝此提案'), h('option', { value: 'accepted-for-manual-use', disabled: !proposal.reviewEligible }, '登记为人工使用候选'))), h('div', {}, h('label', { htmlFor: domId('os-rule-review-note') }, '评审依据与限制'), h('input', { id: domId('os-rule-review-note'), value: note, required: true, onChange: event => setNote(event.target.value) })),
            h('p', { className: 'os-hint' }, '登记通过后进入方法候选账本，仍需独立核对语义、范围和环境后才能启用。'), h('div', {}, h('button', { type: 'submit', disabled: busy || proposal.status !== 'candidate' }, '提交实验提案评审')), proposal.ledger ? h('pre', { className: 'os-code', 'aria-label': '实验候选账本' }, JSON.stringify(proposal.ledger, null, 2)) : null) : null)
      }
      function ObservationRevoke({ item, busy, run, onChange }) {
        const [reason, setReason] = React.useState('')
        return h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const value = await run('evaluation', { operation: 'revoke-observation', id: item.id, expectedVersion: item.version, reason }); if (value !== undefined) await onChange(value) } },
          h('p', { className: 'os-hint' }, `${item.measurementId} · ${item.dimension} · ${item.provenance} · v${item.version}`),
          h('div', {}, h('label', { htmlFor: `os-quality-revoke-${item.id}` }, '撤销测量的原因'), h('input', { id: `os-quality-revoke-${item.id}`, required: true, value: reason, onChange: event => setReason(event.target.value) })),
          h('div', {}, h('button', { type: 'submit', disabled: busy || !reason.trim() }, '撤销此测量记录')))
      }
      function QualityObservations({ busy, run }) {
        const dimensions = [['sourceMismatch', '来源错配'], ['incorrectAssertion', '错误断言'], ['omission', '关键内容遗漏'], ['staleReuse', '过期内容复用'], ['refusalCoverage', '拒答与覆盖'], ['handoffSuccess', '任务承接成功'], ['preferenceRevision', '偏好修订'], ['skillRegression', '旧能力退化'], ['userBurden', '用户负担']]
        const [dimension, setDimension] = React.useState('sourceMismatch')
        const [numerator, setNumerator] = React.useState('0')
        const [denominator, setDenominator] = React.useState('1')
        const [measurementId, setMeasurementId] = React.useState('')
        const [evidenceIds, setEvidenceIds] = React.useState('')
        const [scope, setScope] = React.useState('')
        const [basis, setBasis] = React.useState('')
        const [limitations, setLimitations] = React.useState('')
        const [metrics, setMetrics] = React.useState(null)
        const [observations, setObservations] = React.useState(null)
        const [last, setLast] = React.useState(null)
        const refresh = async () => { const value = await run('evaluation', { operation: 'metrics' }); if (value !== undefined) setMetrics(value) }
        return h('section', { className: 'os-section', 'aria-label': '质量观察与分母' }, h('h3', {}, '质量观察与分母'),
          h('p', { className: 'os-hint' }, '只登记实际核对过的测量。逐项声明分子、分母与来源，区分真实、合成及内部核查记录；没有样本不报告零错误。打开任务、切换会话或模型自称成功都不算承接成功。'),
          h('div', { className: 'os-actions' }, h('button', { type: 'button', disabled: busy, onClick: refresh }, '查看质量指标'), h('button', { type: 'button', disabled: busy, onClick: async () => { const value = await run('evaluation', { operation: 'observations' }); if (value !== undefined) setObservations(value) } }, '查看测量记录')),
          metrics ? h('div', {}, h('ul', { className: 'os-list', 'aria-label': '质量指标概览' }, ...dimensions.map(([id, label]) => {
            const value = metrics.dimensions[id]
            return h('li', { key: id, style: { padding: '10px 0' } }, h('strong', {}, label), ...[['real-observation', '真实观察'], ['synthetic', '合成用例'], ['non-independent-audit', '内部核查']].map(([provenance, title]) => {
              const sample = value.byProvenance[provenance]
              return h('p', { key: provenance, className: 'os-hint', style: { margin: '4px 0' } }, `${title}：${sample.value === null ? '尚无有效样本' : value.aggregation === 'mean-effort' ? `${sample.mean.toFixed(1)} 毫秒/例` : `${sample.numerator}/${sample.denominator}（${(sample.rate * 100).toFixed(1)}%）`}`)
            }))
          })), h('details', {}, h('summary', {}, '查看指标完整依据'), h('pre', { className: 'os-code os-json', 'aria-label': '质量指标结果' }, JSON.stringify(metrics, null, 2)))) : null,
          h('details', { style: { marginTop: 16 } }, h('summary', {}, '登记已核对的测量'), h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const value = await run('evaluation', { operation: 'observe', measurementId, dimension, numerator: Number(numerator), denominator: Number(denominator), unit: dimension === 'userBurden' ? 'milliseconds-per-case' : 'cases', evidenceIds: evidenceIds.split(',').map(id => id.trim()).filter(Boolean), attestation: { scope, basis, limitations } }); if (value !== undefined) { setLast(value); await refresh() } } },
            h('div', {}, h('label', { htmlFor: domId('os-quality-measurement') }, '测量批次标识'), h('input', { id: domId('os-quality-measurement'), value: measurementId, required: true, maxLength: 200, onChange: event => setMeasurementId(event.target.value) })),
            h('p', { className: 'os-hint' }, '同一批次、维度与来源版本重复提交不重复累加；新测量使用新批次。撤销后的记录不参与当前指标。'),
            h('div', {}, h('label', { htmlFor: domId('os-quality-dimension') }, '测量维度'), h('select', { id: domId('os-quality-dimension'), value: dimension, onChange: event => setDimension(event.target.value) }, ...dimensions.map(([id, label]) => h('option', { key: id, value: id }, label)))),
            ...[['os-quality-numerator', dimension === 'userBurden' ? '观察总毫秒数' : '观察分子', numerator, setNumerator, 0], ['os-quality-denominator', '观察分母（已核对用例数）', denominator, setDenominator, 1]].map(([id, label, value, setter, min]) => h('div', { key: id }, h('label', { htmlFor: id }, label), h('input', { id, value, type: 'number', min, step: 1, required: true, onChange: event => setter(event.target.value) }))),
            ...[['os-quality-evidence', '测量依据 ID（逗号分隔）', evidenceIds, setEvidenceIds], ['os-quality-scope', '测量对象与分母定义', scope, setScope], ['os-quality-basis', '计数方法与核对依据', basis, setBasis], ['os-quality-limitations', '测量限制与未覆盖部分', limitations, setLimitations]].map(([id, label, value, setter]) => h('div', { key: id }, h('label', { htmlFor: id }, label), h('input', { id, value, required: true, onChange: event => setter(event.target.value) }))),
            h('div', {}, h('button', { type: 'submit', disabled: busy }, '保存质量观察')))),
          last ? h('div', {}, h('p', { className: 'os-hint' }, `${last.measurementId} · ${last.status} · 已保存`), h('details', {}, h('summary', {}, '查看本次测量完整记录'), h('pre', { className: 'os-code os-json', 'aria-label': '质量观察记录' }, JSON.stringify(last, null, 2)))) : null,
          observations ? h('div', {}, h('details', {}, h('summary', {}, '查看测量记录完整依据'), h('pre', { className: 'os-code os-json', 'aria-label': '质量测量记录列表' }, JSON.stringify(observations, null, 2))), ...observations.filter(item => item.status !== 'revoked' && item.recordStatus !== 'revoked').map(item => h(ObservationRevoke, { key: `${item.id}:${item.version}`, item, busy, run, onChange: async value => { setLast(value); await refresh(); const list = await run('evaluation', { operation: 'observations' }); if (list !== undefined) setObservations(list) } }))) : null)
      }
      function Learning({ busy, run }) {
        const [suiteId, setSuiteId] = React.useState('origin-stone-core-v1')
        const [split, setSplit] = React.useState('validation')
        const [repetitions, setRepetitions] = React.useState('2')
        const [oldIds, setOldIds] = React.useState('')
        const [candidateIds, setCandidateIds] = React.useState('')
        const [result, setResult] = React.useState(null)
        const ids = text => text.split(',').map(value => value.trim()).filter(Boolean)
        return h('div', {}, h('section', { className: 'os-section' }, h('h3', {}, '隔离任务对照'),
          h('p', { className: 'os-hint' }, '使用隔离任务比较无记忆、简单检索、旧方法和候选方法。同一预算与评分标准；反例和旧能力退化会阻止晋升。实验不计为真实共同经历，也不会自动采纳候选。'),
          suiteId === 'origin-stone-memory-v3' ? h('p', { className: 'os-notice', role: 'note' }, 'v3 的三个分组重复使用同一批 12 个结构化场景，只用于工程回归。真实模型表现、独立泛化和人工时间收益尚未测量；该套件不会支持候选晋升。') : null,
          h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const value = await run('experiment', { suiteId, split, repetitions: Number(repetitions), oldIds: ids(oldIds), candidateIds: ids(candidateIds), maintainedIds: ids(candidateIds), simpleIds: ids(oldIds), budget: { maxRequests: 4, maxTokens: 4096, maxTools: 4, wallMs: 30000 } }); if (value !== undefined) setResult(value) } },
            h('div', {}, h('label', { htmlFor: domId('os-experiment-suite') }, '冻结任务套件'), h('select', { id: domId('os-experiment-suite'), value: suiteId, onChange: event => { setSuiteId(event.target.value); setResult(null) } }, h('option', { value: 'origin-stone-core-v1' }, 'v1 · 结构化机制'), h('option', { value: 'origin-stone-evidence-v2' }, 'v2 · 证据全矩阵'), h('option', { value: 'origin-stone-memory-v3' }, 'v3 · 工程回归（非独立留出）'))),
            h('div', {}, h('label', { htmlFor: domId('os-experiment-split') }, '任务分组'), h('select', { id: domId('os-experiment-split'), value: split, onChange: event => setSplit(event.target.value) }, h('option', { value: 'validation' }, '验证集'), h('option', { value: 'holdout' }, '冻结留出集'))),
            h('div', {}, h('label', { htmlFor: domId('os-experiment-repeat') }, '重复次数'), h('input', { id: domId('os-experiment-repeat'), type: 'number', min: 2, max: 10, value: repetitions, required: true, onChange: event => setRepetitions(event.target.value) })),
            h('div', {}, h('label', { htmlFor: domId('os-old-methods') }, '旧方法 ID（逗号分隔，可留空）'), h('input', { id: domId('os-old-methods'), value: oldIds, onChange: event => setOldIds(event.target.value) })),
            h('div', {}, h('label', { htmlFor: domId('os-candidate-methods') }, '候选方法 ID（逗号分隔，可留空）'), h('input', { id: domId('os-candidate-methods'), value: candidateIds, onChange: event => setCandidateIds(event.target.value) })),
            h('div', { className: 'os-actions' }, h('button', { type: 'submit', disabled: busy, className: 'os-primary' }, '运行隔离对照'), h('button', { type: 'button', disabled: busy, onClick: async () => { const value = await run('evaluation', { operation: 'freeze', suiteId }); if (value !== undefined) setResult(value) } }, '冻结任务与评分'), h('button', { type: 'button', disabled: busy, onClick: async () => { const value = await run('evaluation', { operation: 'suite', suiteId }); if (value !== undefined) setResult(value) } }, '查看套件与评分'), h('button', { type: 'button', disabled: busy, onClick: async () => { const value = await run('evaluation', { operation: 'reports', suiteId }); if (value !== undefined) setResult(value) } }, '查看实验报告'))),
          result ? h('pre', { className: 'os-code os-json', 'aria-label': '实验结果' }, JSON.stringify(result, null, 2)) : null), h(ExperimentReview, { busy, run }), h(QualityObservations, { busy, run }))
      }
      function CandidateForm({ busy, run, changed }) {
        const [kind, setKind] = React.useState('CLAIM')
        const [title, setTitle] = React.useState('')
        const [body, setBody] = React.useState('')
        const [sources, setSources] = React.useState('')
        const [steps, setSteps] = React.useState('')
        const [requires, setRequires] = React.useState('')
        return h('details', { className: 'os-notice' }, h('summary', {}, '新建有依据的认识、方法或流程候选'),
          h('form', { className: 'os-form', onSubmit: async event => { event.preventDefault(); const sourceRefs = [];
            for (const id of sources.split(',').map(value => value.trim()).filter(Boolean)) { const value = await run('read', { id }); if (!value?.record) return; sourceRefs.push({ id, version: value.record.version }) }
            const requiredTools = requires.split(',').map(value => value.trim()).filter(Boolean)
            const contract = { input: 'Current task and explicit user constraints', prerequisites: ['Recheck current tools and environment'], steps: steps.split('\n').map(value => value.trim()).filter(Boolean), expected: body, failureBoundaries: ['Stop when prerequisites or evidence are unavailable'], tools: requiredTools, requires: requiredTools };
            const value = await run('propose', { record: { kind, title, body, sources: sourceRefs, metadata: kind === 'CLAIM' ? { claimType: 'rule' } : { contract } } }); if (value !== undefined) { setTitle(''); setBody(''); setSources(''); await changed() } } },
            h('div', {}, h('label', { htmlFor: domId('os-new-kind') }, '候选类型'), h('select', { id: domId('os-new-kind'), value: kind, onChange: event => setKind(event.target.value) }, ...['CLAIM', 'METHOD', 'FLOW'].map(id => h('option', { key: id, value: id }, KINDS[id])))),
            ...[['os-new-title', '标题', title, setTitle], ['os-new-body', '内容与适用边界', body, setBody], ['os-new-sources', '来源 ID（逗号分隔）', sources, setSources]].map(([id, label, value, setter]) => h('div', { key: id }, h('label', { htmlFor: id }, label), h('input', { id, value, required: true, onChange: event => setter(event.target.value) }))),
            kind !== 'CLAIM' ? h(React.Fragment, {}, h('div', {}, h('label', { htmlFor: domId('os-method-steps') }, '工序（每行一步）'), h('textarea', { id: domId('os-method-steps'), value: steps, required: true, onChange: event => setSteps(event.target.value) })), h('div', {}, h('label', { htmlFor: domId('os-method-tools') }, '所需工具（逗号分隔）'), h('input', { id: domId('os-method-tools'), value: requires, onChange: event => setRequires(event.target.value) }))) : null,
            h('p', { className: 'os-hint' }, '保存后仍是候选。方法与规则还须满足各自验证条件；不会执行所写脚本或操作。'), h('div', {}, h('button', { type: 'submit', disabled: busy }, '保存候选'))))
      }
      function Overview({ rows, loading, diagnostics, taskState, busy, onTab, onRecord, run, professional = true }) {
        const pending = (rows || []).filter(reviewable)
        const paused = diagnostics?.settings?.paused
        const enabled = diagnostics?.enabled
        if (!professional) return h('div', { className: 'os-overview' },
          h('section', { className: 'os-welcome' }, h('h3', {}, '你继续聊，源石在背后整理'), h('p', { className: 'os-muted' }, 'AI 自动核对来源、整理经验；证据不足的内容保留待验证。'),
            h('p', { className: 'os-hint', role: 'status' }, paused === true ? '自动处理已暂停，已有记忆仍可查看。' : enabled === true ? '已开启聊天辅助' : enabled === false ? '聊天辅助尚未开启' : '正在连接聊天辅助…')),
          h(AutomaticMemoryPanel, { busy, run, professional: false, onRead: id => onRecord('records', id) }),
          h('section', { className: 'os-section' }, h('h3', {}, '接着上次的事做'),
            h('p', {}, taskState.state === 'ready' ? taskState.view.record.metadata?.goal || taskState.view.record.title : taskState.state === 'error' ? '暂时没读到项目进度，请刷新重试。' : taskState.state === 'loading' ? '正在读取项目进度…' : '这个会话还没有选定任务。你可以去项目进度里找。'),
            h('button', { disabled: busy, onClick: () => taskState.state === 'ready' ? onRecord('tasks', taskState.view.record.id) : onTab('tasks') }, taskState.state === 'ready' ? '查看或接续这个任务' : '打开项目进度')),
          h('details', {}, h('summary', {}, '我需要怎么做？'), h('p', {}, '直接在聊天里说目标、提要求或纠正错误。例如：“这个项目以后用 pnpm，刚才那次只是例外。”'), h('p', { className: 'os-hint' }, '第一次启用后才开始记录。是否记住、采用或撤销，以这里显示的实际结果为准。')))
        return h('div', { className: 'os-overview' },
          h('section', { className: 'os-overview-row', 'aria-label': '日常使用说明' }, h('h3', {}, professional ? '平时继续聊天，需要核对时再来这里' : '你继续聊，源石在背后整理'),
            h('p', {}, professional ? '你在聊天里说目标、补充要求、指出错误。源石会在空闲时回看可读的跨会话原文，自动采用有明确依据的约定和观察。尚不确定的内容保留为线索；只有影响实质选择且补查仍无法解决的问题才请你决定。' : '照常说目标、提要求、指出错误就好。有依据的内容会自动整理，拿不准又影响你的事情，才会请你决定。'),
            h('p', { className: 'os-hint' }, paused === true ? '自动处理已暂停；已有记录仍可查看。' : enabled === false ? '源石当前未启用自动处理，请到运行设置检查。' : enabled === true ? '源石已启用。下面显示可读取的任务与整理结果；启用状态不代表每条内容都已保存或采纳。' : '正在核对运行状态。'),
            h('button', { type: 'button', disabled: busy, onClick: () => onTab('settings') }, '查看运行设置')),
          h('section', { className: 'os-overview-row', 'aria-label': '当前项目进度' }, h('h3', {}, '这个会话正在做什么'),
            taskState.state === 'ready' ? h(React.Fragment, {}, h('p', {}, taskState.view.record.metadata?.goal || taskState.view.record.title),
              h('ul', { className: 'os-task-summary' }, (taskState.view.record.metadata?.steps || []).slice(0, 5).map(step => h('li', { key: step.id }, `${({ pending: '待做', running: '进行中', done: '已完成', blocked: '遇到阻碍', unknown: '结果待核对', skipped: '本次跳过' })[step.status] || '待核对'} · ${step.title}`))),
              taskState.view.record.metadata?.next ? h('p', {}, `下一步：${taskState.view.record.metadata.next}`) : null,
              h('button', { type: 'button', disabled: busy, onClick: () => onRecord('tasks', taskState.view.record.id) }, '查看或接续这个任务')) : h(React.Fragment, {},
              h('p', {}, taskState.state === 'loading' ? '正在读取这个会话的任务…' : taskState.state === 'error' ? '暂时没有读到任务，请刷新重试；这不表示任务不存在。' : '这个会话还没有选定项目任务。'),
              h('p', { className: 'os-hint' }, '要接着旧任务做，进入项目进度，按任务名称选择。新会话不会仅凭相似标题自动认作同一任务。'),
              h('button', { type: 'button', disabled: busy, onClick: () => onTab('tasks') }, '打开项目进度'))),
          h(AutomaticMemoryPanel, { busy, run, onRead: id => onRecord('records', id) }),
          h('details', { className: 'os-overview-row' }, h('summary', {}, '我可以怎样在聊天里说？'),
            h('p', {}, '“继续做昨天的登录页，付款部分这次先不改。”'), h('p', {}, '“这个项目以后用 pnpm。刚才那句话只是这次的例外。”'),
            h('p', { className: 'os-hint' }, '说清当前目标和例外即可。是否成功保存、采纳或接续，要看实际记录与任务状态；一句“记住”不等于已经长期生效。')))
      }
      function AutomaticMemoryPanel({ busy, run, onRead }) {
        const [changes, setChanges] = React.useState(null)
        const alive = React.useRef(false), generation = React.useRef(0)
        const load = async () => { const ticket = ++generation.current; const value = await run('memory', { operation: 'changes', limit: 5 }); if (alive.current && ticket === generation.current && value) setChanges(value) }
        React.useEffect(() => { alive.current = true; load(); return () => { alive.current = false; generation.current++ } }, [])
        return h('section', { className: 'os-section', 'aria-label': '自动记忆维护' },
          h('div', { className: 'os-group-heading' }, h('div', {}, h('h3', {}, '最近整理'), h('p', { className: 'os-hint' }, '常规核对由 AI 完成，你可以查看依据或撤销。')), h('button', { disabled: busy, onClick: load }, '刷新记录')),
          changes ? changes.items?.length ? h('ul', { className: 'os-list' }, ...changes.items.map(item => h('li', { key: item.id },
            h('p', {}, item.state === 'committed' ? '已自动采用' : item.state === 'undone' ? '已撤销' : '待验证'),
            h('details', {}, h('summary', {}, '查看内容与依据'), h('p', {}, item.targetBody), h('p', { className: 'os-hint' }, item.review?.reason), ...(item.review?.sources || []).map((source, index) => h('blockquote', { key: index }, source.quote)), h('button', { disabled: busy, onClick: () => onRead(item.target.id) }, '查看记忆')),
            item.state === 'committed' ? h('button', { disabled: busy, onClick: async () => { const value = await run('memory', { operation: 'undo', id: item.id, expectedVersion: item.version }); if (value) load() } }, '撤销这次变更') : null))) : h('p', { className: 'os-empty' }, '还没有自动采用的新记忆。继续工作，有依据的结果会出现在这里。') : h('p', { role: 'status' }, '正在读取最近整理…'))
      }

      function ReviewDesk({ busy, run, canApprove, onRead }) {
        const [advanced, setAdvanced] = React.useState(false)
        return h('div', {}, h(AutomaticMemoryPanel, { busy, run, onRead, decisionsOnly: true }),
          h('details', { onToggle: event => setAdvanced(event.currentTarget.open) }, h('summary', {}, '高级：检查历史候选与人工编辑'),
            advanced ? h(AdvancedReviewDesk, { busy, run, canApprove }) : null))
      }
      function AdvancedReviewDesk({ busy, run, canApprove }) {
        const [data, setData] = React.useState(null), [bucket, setBucket] = React.useState('decision')
        const [query, setQuery] = React.useState(''), [view, setView] = React.useState(null)
        const [history, setHistory] = React.useState([null]), [preview, setPreview] = React.useState(null)
        const alive = React.useRef(true), generation = React.useRef(0)
        React.useEffect(() => { alive.current = true; load(); return () => { alive.current = false; generation.current++ } }, [])
        const reasons = { 'legacy-literal':'原话或报错已经存档，无需逐条采纳', 'evidence-not-ready':'依据尚不完整，先留作线索', 'method-not-ready':'还没有形成步骤与边界完整的方法', 'reference-only':'临时观察、例外或假设，保留局部含义', 'already-adopted':'同一适用范围已有采纳内容', 'source-changed':'来源有变化，需要重新核对', correction:'明确的纠正', 'lasting-change':'可能影响长期约定', 'possible-change':'同类偏好与已采纳内容不同，需要决定', 'new-knowledge':'可供采纳的新认识或方法' }
        const load = async (nextBucket = bucket, cursor = null, nextHistory = [null], nextQuery = query) => {
          const ticket = ++generation.current
          setData(null); setView(null); setPreview(null)
          const result = await run('review', { operation:'queue', bucket:nextBucket, query:nextQuery, limit:5, ...(cursor ? { cursor } : {}) })
          if (alive.current && generation.current === ticket && result) { setData(result); setBucket(nextBucket); setHistory(nextHistory) }
        }
        const open = async (id,version) => { const ticket=++generation.current; const result=await run('read',{id,...(version?{version}:{})}); if(alive.current && generation.current===ticket) setView(normalizeView(result)) }
        const update = async (members, disposition) => {
          const result=await run('review',{ operation:'update', members:members.slice(0,100), disposition,
            ...(disposition==='snoozed' ? { until:new Date(Date.now()+86400000).toISOString() } : {}) })
          if(result && alive.current) await load()
        }
        const changed = async () => { await load() }
        const names = [['decision','需要决定'],['critical','重要变更'],['background','背景资料'],['snoozed','稍后'],['dismissed','无需再提示'],['all','全部候选']]
        return h('div', { 'aria-label':'记忆决策队列' },
          h('p',{className:'os-intro'},'这里只请你决定重要的长期变更。报错、临时观察和未形成方法的材料保留为背景资料；不处理不会默认采纳，也不用清空全部候选。'),
          h('div',{className:'os-actions','aria-label':'审核分流'},...names.map(([id,label])=>h('button',{key:id,type:'button','aria-pressed':bucket===id,disabled:busy,onClick:()=>load(id)},label))),
          data ? h('p',{className:'os-notice',role:'status'},`需要决定 ${data.counts.decision} 组，其中重要变更 ${data.counts.critical} 组；背景 ${data.counts.background} 组，稍后 ${data.counts.snoozed} 组，无需再提示 ${data.counts.dismissed} 组。当前查询共 ${data.totalRecords} 条候选，未自动采纳。`) : h('p',{role:'status'},'正在读取决策队列…'),
          h('form',{className:'os-toolbar',onSubmit:e=>{e.preventDefault();load()}},h('label',{htmlFor:'os-review-query'},'查找候选'),h('input',{id:'os-review-query',value:query,onChange:e=>setQuery(e.target.value),placeholder:'按内容查找'}),h('button',{disabled:busy,type:'submit'},'查找'),h('button',{disabled:busy,type:'button',onClick:()=>load()},'刷新队列')),
          h('details',{className:'os-more'},h('summary',{},'历史候选怎样分流'),h('p',{className:'os-hint'},'旧的报错候选与不完整方法默认作为背景显示。原文、记录版本和信任状态保持原样；可随时恢复到需要决定，或恢复默认分流。'),h('button',{disabled:busy,onClick:async()=>{const result=await run('review',{operation:'preview',limit:100});if(alive.current && result)setPreview(result)}},'查看分流预览'),preview?h('p',{role:'status'},`这是只读预览：${preview.total} 组候选，背景 ${preview.counts.background} 组，无需迁移正文或批量批准。`):null),
          data?.remainingCritical ? h('p',{className:'os-notice'},`后续页面还有 ${data.remainingCritical} 组重要变更。可直接进入“重要变更”查看。`) : null,
          data?.items.length ? h('div',{className:'os-actions'},h('button',{disabled:busy,onClick:()=>update(data.items.flatMap(i=>i.members),'background')},'当前页前100条转为背景'),h('button',{disabled:busy,onClick:()=>update(data.items.flatMap(i=>i.members),'snoozed')},'当前页前100条明天再看')) : null,
          h('div',{className:'os-layout'},h('div',{},data && !data.items.length ? h('p',{className:'os-empty'},'这个分类没有待处理项。你可以继续聊天；背景资料和原文仍可查找。') : null,
            h('ul',{className:'os-list','aria-label':'决策卡片'},...(data?.items || []).map(item=>h('li',{key:item.id},
              h('button',{className:'os-record',disabled:busy,onClick:()=>open(item.view.record.id)},h('strong',{className:'os-record-title'},recordTitle(item.view.record)),h('span',{className:'os-excerpt'},item.view.record.body),h('small',{},`${reasons[item.reason] || item.reason} · ${item.members.length} 条记录 · ${item.sourceCount} 个来源根`)),
              item.previous.length ? h('div',{className:'os-notice'},h('strong',{},'已采纳 → 本次提议'),...item.previous.map(old=>h('p',{key:old.id},old.body)),h('p',{},item.view.record.body),h('small',{},'差异是核对线索，不是已确认的矛盾。')) : null,
              h('details',{},h('summary',{},'适用范围与关键原文'),h('p',{className:'os-code'},JSON.stringify({scope:item.view.record.scope,conditions:item.view.record.metadata.conditions || [],environment:item.view.record.environment})),...item.view.sources.slice(0,3).map((source,i)=>h('blockquote',{key:i},source.quote?.slice(0,300) || '打开详情回读完整来源'))),
              h('div',{className:'os-actions',style:{padding:'8px 0 16px'}},
                h('button',{disabled:busy,onClick:()=>open(item.view.record.id)},'对照后采纳'),
                h('button',{disabled:busy,onClick:()=>update(item.members,'snoozed')},'明天再看'),
                h('button',{disabled:busy,onClick:()=>update(item.members,'dismissed')},item.previous.length?'保持原样':'无需再提示'),
                item.bucket!=='decision'?h('button',{disabled:busy,onClick:()=>update(item.members,'decision')},'恢复到需要决定'):h('button',{disabled:busy,onClick:()=>update(item.members,'background')},'留作背景资料'),
                h('button',{disabled:busy,onClick:()=>update(item.members,'reset')},'恢复默认分流')),
              item.members.length>100?h('small',{},'本次分流操作先处理前100条，剩余条目可在刷新后继续处理。'):null))),
            data ? h('div',{className:'os-actions','aria-label':'决策分页',style:{marginTop:16}},h('button',{disabled:busy||history.length<=1,onClick:()=>load(bucket,history.at(-2),history.slice(0,-1))},'上一页'),h('span',{},`${data.total ? data.offset+1:0}–${Math.min(data.offset+data.limit,data.total)} / ${data.total} 组`),h('button',{disabled:busy||!data.next,onClick:()=>load(bucket,data.next,[...history,data.next])},'下一页')):null),
            view ? h(RecordDetails,{key:`${view.record.id}:${view.record.version}`,view,busy,run,onChanged:changed,onRead:open,canApprove}) : h('p',{className:'os-empty'},'需要采纳时，打开一张卡片对照原文、范围和验证依据。分流操作不会改变内容的信任状态。')))
      }

      function MemoryWorkbench({ busy, run, onRead, onLearning }) {
        const [groups, setGroups] = React.useState(null)
        const [groupCursor, setGroupCursor] = React.useState(null), [jobCursor, setJobCursor] = React.useState(null)
        const [jobs, setJobs] = React.useState([])
        const [metrics, setMetrics] = React.useState(null)
        const [selected, setSelected] = React.useState([])
        const [comparison, setComparison] = React.useState(null)
        const [semantic, setSemantic] = React.useState(true)
        const [extract, setExtract] = React.useState(false)
        const [query, setQuery] = React.useState('')
        const [jobView, setJobView] = React.useState(null)
        const refresh = async () => {
          const result = await run('memory', { operation: 'groups', query })
          if (result !== undefined) { setGroups(result.groups); setGroupCursor(result.nextCursor) }
          const list = await run('memory', { operation: 'list' })
          if (list !== undefined) { setJobs(list.jobs); setMetrics(list.metrics); setJobCursor(list.nextCursor) }
        }
        React.useEffect(() => { refresh() }, [])
        const states = { queued: '待处理', running: '处理中', paused: '可继续', failed: '未完成，可重试', completed: '已完成', cancelled: '已取消', stale: '来源有变化，请重新整理', 'budget-held': '预算等待中' }
        const suggestions = { supported: '本批原文有支持', narrow: '建议收窄适用范围', conflict: '可能冲突，需人工核对', unresolved: '依据仍不足' }
        const toggle = id => setSelected(previous => previous.includes(id) ? previous.filter(value => value !== id) : previous.length < 20 ? [...previous, id] : previous)
        const loadJob = async id => { const value = await run('memory', { operation: 'get', id }); if (value !== undefined) setJobView(value) }
        return h('div', {}, h('p', { className: 'os-intro' }, '把相近的记忆放在一起，对照不同会话的原话。自动维护会处理有充分依据的普通变更。此处保留手工对照与诊断工具，不要求逐条操作。每次继续最多处理一项，离开后进度会保留。'),
          h('form', { className: 'os-toolbar', onSubmit: event => { event.preventDefault(); refresh() } }, h('label', { htmlFor: domId('os-memory-query') }, '主题关键词'), h('input', { id: domId('os-memory-query'), value: query, onChange: event => setQuery(event.target.value) }), h('button', { type: 'submit', disabled: busy }, '刷新分组与任务')),
          h('div', { className: 'os-actions' },
            h('button', { disabled: busy || !selected.length, onClick: async () => { const value = await run('memory', { operation: 'compare', ids: selected }); if (value !== undefined) setComparison(value) } }, `对照已选 ${selected.length} 条`),
            h('button', { disabled: busy || !selected.length, onClick: async () => { const value = await run('memory', { operation: 'create', ids: selected, extract, crossSession: true, maxCalls: 8 }); if (value !== undefined) { setJobView(value); await refresh() } } }, '创建整理任务'),
            h('label', {}, h('input', { type: 'checkbox', checked: extract, onChange: event => setExtract(event.target.checked) }), '同时从原文提炼新候选'),
            h('label', {}, h('input', { type: 'checkbox', checked: semantic, onChange: event => setSemantic(event.target.checked) }), '用当前会话模型复核（会产生用量）')),
          groups === null ? h('p', { className: 'os-empty' }, '正在读取分组…') : !groups.length ? h('p', { className: 'os-empty' }, '当前范围没有可整理的认识或方法。可在聊天结束后查看自动提炼结果。') : h('div', { className: 'os-layout' }, ...groups.map(group => h('article', { className: 'os-section', key: group.id },
            h('h3', {}, group.topic), h('p', { className: 'os-hint' }, `${group.count} 条 · ${group.comparison === 'compare-applicability-and-meaning' ? '存在不同表述，需比较时间、环境和范围' : group.duplicates.length ? '有相同内容和适用范围的条目' : '单条记忆'}；分组不代表已确认冲突。`),
            h('ul', { className: 'os-list' }, ...group.records.map(record => h('li', { key: record.id }, h('label', {}, h('input', { type: 'checkbox', checked: selected.includes(record.id), disabled: busy || selected.length >= 20 && !selected.includes(record.id), onChange: () => toggle(record.id) }), record.title), h('small', { className: 'os-hint' }, ` · ${record.state === 'active' && record.evidenceStatus === 'verified' ? '已采纳' : '待核对'} · v${record.version}`), h('button', { disabled: busy, onClick: () => onRead(record.id, record.version) }, '查看并审核'))))))),
          groupCursor ? h('button', { disabled: busy, onClick: async () => { const result = await run('memory', { operation: 'groups', query, cursor: groupCursor }); if (result) { setGroups(previous => [...previous, ...result.groups]); setGroupCursor(result.nextCursor) } } }, '更多记忆分组') : null,
          jobCursor ? h('button', { disabled: busy, onClick: async () => { const result = await run('memory', { operation: 'list', cursor: jobCursor }); if (result) { setJobs(previous => [...previous, ...result.jobs]); setJobCursor(result.nextCursor) } } }, '更早的整理任务') : null,
          comparison ? h('section', { className: 'os-section', 'aria-label': '记忆原文对照' }, h('h3', {}, '记忆与原文对照'), ...comparison.records.map(item => h('article', { key: item.record.id }, h('h4', {}, item.record.title),
            h('div', { className: 'os-layout' }, h('div', {}, h('strong', {}, '记忆内容'), h('p', {}, item.record.body), h('p', { className: 'os-hint' }, `适用范围：${item.record.scope.level} · 主体：${item.record.subject || '未填写'} · 生效：${item.record.times.validFrom}`), h('details', {}, h('summary', {}, '环境、条件与引用版本'), h('pre', { className: 'os-code' }, JSON.stringify({ environment: item.record.environment, conditions: item.record.metadata.conditions, sources: item.record.sources }, null, 2)))),
              h('div', {}, h('strong', {}, '当前可读原文'), ...item.originals.map(source => h('blockquote', { className: 'os-evidence', key: source.id }, h('p', {}, source.body), h('p', { className: 'os-hint' }, `${source.actor || '未标明发言者'} · ${source.session || '无会话标识'} · v${source.version}`), h('button', { disabled: busy, onClick: () => onRead(source.id, source.version) }, '回读原文'))))),
            h('button', { disabled: busy, onClick: () => onRead(item.record.id, item.record.version) }, '进入审核')))) : null,
          h('section', { className: 'os-section' }, h('h3', {}, '整理任务'), h('p', { className: 'os-hint' }, '应用打开且有可用会话时才能执行。原文变化会使旧任务失效；调用预算耗尽后请核对失败原因，重新选择内容。'),
            !jobs.length ? h('p', {}, '还没有整理任务。') : h('ul', { className: 'os-list' }, ...jobs.map(job => h('li', { key: job.id }, h('button', { disabled: busy, onClick: () => loadJob(job.id) }, `${states[job.state] || job.state} · ${job.cursor}/${job.steps.length} 项 · 调用 ${job.calls}/${job.maxCalls}`))))),
          jobView ? h('section', { className: 'os-section', 'aria-label': '整理任务详情' }, h('h3', {}, '任务进度'), h('p', {}, `${states[jobView.state] || jobView.state} · 已处理 ${jobView.cursor}/${jobView.steps.length} 项`), jobView.lastError ? h('p', { className: 'os-notice' }, jobView.lastError === 'Project maintenance budget reserved; resumes in the next UTC window' ? '项目今日自动维护预算不足；下个 UTC 日恢复。增加本任务调用次数不会解除项目预算限制。' : jobView.lastError) : null, jobView.failure ? h('p', { className: 'os-hint' }, `阶段：${({ extract: '提取', adopt: '采用复核', review: '复核', organize: '主题整理', maintenance: '维护' })[jobView.failure.phase] || '维护'} · 诊断码：${jobView.failure.code}`) : null,
            h('div', { className: 'os-actions' }, h('button', { disabled: busy || jobView.stale || ['completed', 'cancelled', 'budget-held'].includes(jobView.state), onClick: async () => { const value = await run('memory', { operation: 'run', id: jobView.id, expectedVersion: jobView.version, semantic, maxSteps: 1, maxMillis: 15000 }); if (value !== undefined) { setJobView(value); await refresh() } } }, '继续处理一项'),
              h('button', { disabled: busy || ['completed', 'cancelled'].includes(jobView.state), onClick: async () => { const value = await run('memory', { operation: 'cancel', id: jobView.id, expectedVersion: jobView.version }); if (value !== undefined) { setJobView(value); await refresh() } } }, '取消此任务'), h('button', { disabled: busy, onClick: () => loadJob(jobView.id) }, '核对最新状态'), jobView.state === 'budget-held' && jobView.budgetScope !== 'project' && jobView.lastError !== 'Project maintenance budget reserved; resumes in the next UTC window' && jobView.maxCalls < 32 ? h('button', { disabled: busy, onClick: async () => { const value = await run('memory', { operation: 'budget', id: jobView.id, expectedVersion: jobView.version, maxCalls: Math.min(32, jobView.maxCalls + 8) }); if (value !== undefined) { setJobView(value); await refresh() } } }, '增加最多 8 次调用预算') : null),
            ...jobView.results.map((result, index) => h('article', { key: index, className: 'os-section' }, result.kind === 'extract' ? h('div', {}, h('h4', {}, `新候选 ${result.candidateIds.length} 条`), ...result.candidateIds.map(id => h('button', { key: id, disabled: busy, onClick: () => onRead(id) }, '查看候选并审核'))) : h('div', {}, h('h4', {}, suggestions[result.suggestion] || '已核对来源锚点，尚未判断语义'), h('p', {}, result.reason || '这里只检查了原文身份与引用位置。'), ...(result.sources || []).map((source, i) => h('blockquote', { key: i, className: 'os-evidence' }, h('p', {}, source.quote), h('button', { disabled: busy, onClick: () => onRead(source.id, source.version) }, '查看引用原文'))), h('button', { disabled: busy, onClick: () => onRead(result.target?.id || result.targetId) }, '查看这条记忆并审核'))))) : null,
          metrics ? h('section', { className: 'os-section', 'aria-label': '记忆维护用量' }, h('h3', {}, '维护与审核'), h('p', {}, `任务 ${metrics.jobs} · 已完成 ${metrics.completed} · 待处理 ${metrics.pendingSteps} · 模型调用尝试 ${metrics.modelCallAttempts} · 已知 token ${metrics.providerTokens === null ? '未知' : metrics.providerTokens} · 处理耗时 ${metrics.elapsedMs} ms · 来源失效 ${metrics.staleJobs}`), h('p', { className: 'os-hint' }, '调用尝试包含失败和中断。正确率、过期复用率、审核用时与净节省需要实际观测，未测量时保留未知。费用见用量页；质量观察和冻结对照见研究工具。'), h('button', { disabled: busy, onClick: onLearning }, '查看质量观察与冻结评测')) : null)
      }
      function CurationDesk({ busy, run, onRead }) {
        const [query, setQuery] = React.useState(''), [submitted, setSubmitted] = React.useState('')
        const [page, setPage] = React.useState(null), [selected, setSelected] = React.useState(null)
        const [message, setMessage] = React.useState(''), [confirm, setConfirm] = React.useState(false), [failed, setFailed] = React.useState(false)
        const [backfill, setBackfill] = React.useState(null), [intake, setIntake] = React.useState(null), [pending, setPending] = React.useState([])
        const [segmentLimit, setSegmentLimit] = React.useState('5')
        const maxSegments = Number(segmentLimit), validSegmentLimit = Number.isInteger(maxSegments) && maxSegments >= 1 && maxSegments <= 100
        const [orphans, setOrphans] = React.useState(false)
        const refreshBackfill = async () => {
          const result = await run('curation', { operation: 'backfill-status' })
          if (!result) return
          setBackfill(result)
          const review = result.states['review-required'] ? await run('curation', { operation: 'backfill-review' }) : null
          setPending(review?.items || [])
        }
        const load = async (term = submitted, cursor, reviewOnly = orphans) => {
          const result = await run('curation', { operation: 'list', query: term, cursor, orphans: reviewOnly })
          setFailed(result === undefined)
          if (result !== undefined) { setSubmitted(term); setPage(result); setOrphans(reviewOnly) }
        }
        React.useEffect(() => { load('') }, [])
        const select = entry => { setSelected(entry); setConfirm(false); setMessage('') }
        const state = entry => ({ 'source-changed': '原文已变更', 'outside-conditions': '当前条件不适用', superseded: '已取代', withdrawn: '已撤回' })[entry.status]
          || ({ verified: '已召回', contested: '存在争议', 'pending-evidence': '未召回', orphan: '待复查' })[entry.evidenceState]
        const admit = async event => {
          event.preventDefault()
          const form = event.currentTarget, data = new FormData(form)
          const result = await run('curation', { operation: 'admit', candidate: { metadata: { dimension: data.get('dimension') },
            citations: [{ id: data.get('sourceId').trim(), version: Number(data.get('version')), quote: data.get('quote') }] } })
          if (!result) return
          if (result.entry) { form.reset(); setQuery(''); await load('', undefined, false); select(result.entry) }
          setMessage(({ admit: '已收录。', supersede: '已收录，并记录取代依据。', conflict: '已收录为争议条目。', duplicate: '已存在相同条目。', reject: '未收录：请核对原文版本、引用与当前会话权限。' })[result.decision] || '')
        }
        return h('section', { 'aria-label': '藏忆阁记忆库' },
          h('form', { className: 'os-toolbar', onSubmit: event => { event.preventDefault(); select(null); load(query) } },
            h('label', { htmlFor: domId('os-curation-query') }, '查找记忆'),
            h('input', { id: domId('os-curation-query'), type: 'search', value: query, maxLength: 512, onChange: event => setQuery(event.target.value) }),
            h('button', { type: 'submit', disabled: busy }, '查找'),
            h('label', {}, h('input', { type: 'checkbox', checked: orphans, disabled: busy,
              onChange: event => { select(null); load(submitted, undefined, event.target.checked) } }), '仅看待复查')),
          h('details', { className: 'os-advanced' }, h('summary', {}, '从原文收录'), h('form', { className: 'os-form', onSubmit: admit },
            ...[['dimension', '记忆主题'], ['sourceId', '原文 ID'], ['version', '原文版本'], ['quote', '精确引用']].map(([key, label]) => h('div', { key },
              h('label', { htmlFor: domId(`os-curation-${key}`) }, label), key === 'quote'
                ? h('textarea', { id: domId(`os-curation-${key}`), name: key, maxLength: 4096, required: true })
                : h('input', { id: domId(`os-curation-${key}`), name: key, required: true, ...(key === 'version' ? { type: 'number', min: 1, step: 1, defaultValue: 1 } : { maxLength: 160 }) }))),
            h('button', { type: 'submit', disabled: busy }, '核对并收录'))),
          h('details', { className: 'os-advanced' }, h('summary', {}, '存量回填'),
            h('div', { className: 'os-toolbar' }, h('label', { htmlFor: domId('os-curation-segment-limit') }, '本次最多回填段数'),
              h('input', { id: domId('os-curation-segment-limit'), type: 'number', min: 1, max: 100, step: 1, value: segmentLimit, disabled: busy,
                onChange: event => { setSegmentLimit(event.target.value); setIntake(null) } })),
            h('div', { className: 'os-actions' }, h('button', { type: 'button', disabled: busy, onClick: refreshBackfill }, '刷新进度'),
              h('button', { type: 'button', disabled: busy || !validSegmentLimit, onClick: async () => { const result = await run('curation', { operation: 'backfill-prepare', maxSegments }); if (result) setIntake(result) } }, '只读核算')),
            intake ? h('p', { role: 'status' }, `分诊 ${intake.units.planned}/${intake.scanned} · ${(intake.gate.share * 100).toFixed(2)}% · 本工作区 ${intake.workspaceSegments} 段 · 本次可排 ${intake.queueableSegments} 段${intake.allowed ? '' : ' · 暂停回填'}`) : null,
            intake?.allowed ? h('button', { type: 'button', disabled: busy || !intake.queueableSegments, onClick: async () => {
              const result = await run('curation', { operation: 'backfill-prepare', confirm: true, maxSegments });
              if (result) { setIntake(null); setMessage(`新增 ${result.created} 段回填任务。`); await refreshBackfill() }
            } }, '加入当前模型的空闲队列') : null,
            backfill ? h('div', {}, h('p', { role: 'status' }, Object.entries(backfill.states).map(([key, value]) => ({ queued: '排队', running: '抽取中', reviewing: '复核中',
              extracted: '待复核', completed: '完成', interrupted: '中断', 'source-changed': '来源已变更', 'private-evidence': '含敏感材料', 'review-required': '待人工复核',
              'route-held': '等待原模型通道' })[key] + ` ${value}`).join(' · ') || '还没有回填任务'),
            h('p', {}, `提取 ${backfill.candidates} 条 · 收录 ${backfill.admitted} 条`), backfill.states.interrupted || backfill.states.running || backfill.states.reviewing
              ? h('button', { type: 'button', disabled: busy, onClick: async () => {
                const result = await run('curation', { operation: 'backfill-retry' }); if (result) { setMessage(result.requeued ? '已续排一段。' : '暂无可续排的中断段。'); await refreshBackfill() }
              } }, '续排中断段') : null) : null,
            ...pending.map(item => h('article', { key: `${item.batchId}:${item.index}`, className: 'os-evidence' }, h('strong', {}, item.stale ? '来源已变更' : item.dimension),
              !item.stale ? h('p', { style: { overflowWrap: 'anywhere' } }, item.quote) : null, h('div', { className: 'os-actions' },
                !item.stale ? h('button', { type: 'button', disabled: busy, onClick: () => onRead(item.source.id, item.source.version) }, '回读复核原文') : null,
                ...(item.stale ? [[false, '忽略候选']] : [[true, '确认收录'], [false, '忽略候选']]).map(([accept, label]) => h('button', { type: 'button', disabled: busy, key: label, onClick: async () => {
                  const result = await run('curation', { operation: 'backfill-review', id: item.batchId, index: item.index, accept })
                  if (result) { await refreshBackfill(); await load() }
                } }, label)))))),
          message ? h('p', { role: 'status' }, message) : null,
          h('div', { className: 'os-layout' }, h('div', {},
            failed ? h('p', { role: 'status' }, '暂时无法读取藏忆阁。') : !page ? h('p', { role: 'status' }, '正在读取…')
              : !page.entries.length ? h('p', { className: 'os-empty' }, page.nextCursor ? '本页没有可见的匹配项。' : '当前范围没有匹配的记忆。')
                : h('ul', { className: 'os-list', 'aria-label': '藏忆阁条目' }, ...page.entries.map(entry => h('li', { key: entry.id },
                  h('button', { type: 'button', className: 'os-record', disabled: busy, 'aria-current': selected?.id === entry.id, onClick: () => select(entry) },
                    h('span', { className: 'os-record-title' }, entry.metadata.dimension), h('small', {}, `${state(entry)} · ${entry.sources.length} 处引用`), h('span', { className: 'os-excerpt' }, entry.body))))),
            page?.nextCursor ? h('button', { type: 'button', disabled: busy, onClick: () => { select(null); load(submitted, page.nextCursor) } }, '下一页') : null),
          selected ? h('section', { className: 'os-evidence', 'aria-label': '记忆详情' }, h('h3', {}, selected.metadata.dimension),
            h('p', { className: 'os-hint' }, `${state(selected)} · 召回 ${selected.usageCount} 次`), h('p', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, selected.body),
            ...selected.sources.map(ref => h('p', { key: `${ref.id}:${ref.version}:${ref.start}` }, h('button', { type: 'button', disabled: busy, onClick: () => onRead(ref.id, ref.version) }, `回读原文 · v${ref.version} · ${ref.start}–${ref.end}`))),
            ...(selected.refutations || []).map(ref => h('p', { key: `${ref.basisId}:${ref.targetId}:${ref.kind}` }, h('button', { type: 'button', disabled: busy, onClick: async () => {
              const peer = await run('curation', { operation: 'read', id: selected.id === ref.basisId ? ref.targetId : ref.basisId }); if (peer) select(peer)
            } }, ref.kind === 'superseded' ? '查看取代关系' : '查看争议条目'))),
            selected.status !== 'withdrawn' ? confirm ? h('div', { className: 'os-actions' }, h('button', { type: 'button', disabled: busy, onClick: async () => {
              const result = await run('curation', { operation: 'withdraw', id: selected.id, version: selected.version }); if (result) { select(null); setMessage('已撤回。'); await load() }
            } }, '确认撤回'), h('button', { type: 'button', onClick: () => setConfirm(false) }, '取消'))
              : h('button', { type: 'button', disabled: busy, onClick: () => setConfirm(true) }, '撤回记忆') : null) : null))
      }
      function KnowledgePages({ busy, run, onRead }) {
        const [query, setQuery] = React.useState('')
        const [topics, setTopics] = React.useState(null)
        const [cursor, setCursor] = React.useState(null)
        const [organizedCursor, setOrganizedCursor] = React.useState(null)
        const [page, setPage] = React.useState(null)
        const load = async () => { const result = await run('knowledge', { operation: 'index', query }); if (result !== undefined) { setTopics(result.topics); setCursor(result.nextCursor); setOrganizedCursor(result.organizedNextCursor); setPage(null) } }
        React.useEffect(() => { load() }, [])
        const entry = record => h('li', { key: record.id }, h('button', { disabled: busy, onClick: () => onRead(record.id, record.version) }, record.title), h('p', {}, record.body), h('small', { className: 'os-hint' }, `v${record.version} · ${record.scope.level} · ${record.sources.length} 个来源`))
        return h('div', {}, h('p', { className: 'os-intro' }, '按主题浏览已经采纳的认识、决策与方法，并单独查看待核对内容。页面每次从当前可读记录重建；需要精确细节时回读原文。'),
          h('form', { className: 'os-toolbar', onSubmit: event => { event.preventDefault(); load() } }, h('label', { htmlFor: domId('os-topic-query') }, '查找主题'), h('input', { id: domId('os-topic-query'), value: query, onChange: event => setQuery(event.target.value) }), h('button', { type: 'submit', disabled: busy }, '刷新主题')),
          cursor ? h('button', { disabled: busy, onClick: async () => { const result = await run('knowledge', { operation: 'index', query, cursor }); if (result) { setTopics(previous => [...new Map([...previous, ...result.topics].map(t => [t.id, t])).values()]); setCursor(result.nextCursor) } } }, '更多主题') : null,
          organizedCursor ? h('button', { disabled: busy, onClick: async () => { const result = await run('knowledge', { operation: 'index', query, organizedCursor }); if (result) { setTopics(previous => [...new Map([...previous, ...result.topics].map(t => [t.id, t])).values()]); setOrganizedCursor(result.organizedNextCursor) } } }, '更多整理主题') : null,
          h('div', { className: 'os-layout' }, h('div', {}, topics === null ? h('p', {}, '正在读取主题…') : !topics.length ? h('p', { className: 'os-empty' }, '当前范围没有可见主题。') : h('ul', { className: 'os-list', 'aria-label': '主题目录' }, ...topics.map(topic => h('li', { key: topic.id }, h('button', { className: 'os-record', disabled: busy, onClick: async () => { const result = await run('knowledge', { operation: 'read', id: topic.id }); if (result !== undefined) setPage(result) } }, topic.title, h('small', { className: 'os-hint' }, ` · ${topic.count} 条${topic.reviewNeeded ? ' · 有待核对内容' : ''}`)))))),
            page ? h('article', { className: 'os-section', 'aria-label': '主题内容' }, h('h3', {}, page.title), ...[['assertions', '已采纳的认识'], ['decisions', '已采纳的决策'], ['procedures', '已核对的方法与流程']].map(([key, label]) => h('section', { key }, h('h4', {}, label), page.sections[key].length ? h('ul', { className: 'os-list' }, ...page.sections[key].map(entry)) : h('p', { className: 'os-hint' }, '暂无可确认内容。'))),
              page.summary?.length ? h('section', {}, h('h4', {}, '来源摘要'), ...page.summary.map((snippet, index) => h('blockquote', { key: index }, snippet.quote))) : null, page.aliases?.length ? h('p', { className: 'os-hint' }, `别名：${page.aliases.join('、')}`) : null, page.relations?.length ? h('details', {}, h('summary', {}, '相关记录与未解决冲突'), ...page.relations.map((edge, index) => h('p', { key: index }, `${edge.type} · ${edge.from} → ${edge.to}`))) : null, page.nextCursor ? h('button', { disabled: busy, onClick: async () => { const result = await run('knowledge', { operation: 'read', id: page.id, cursor: page.nextCursor }); if (result) setPage(previous => ({ ...result, sections: Object.fromEntries(Object.keys(previous.sections).map(key => [key, [...previous.sections[key], ...result.sections[key]]])), pending: [...previous.pending, ...result.pending] })) } }, '更多主题内容') : null, h('h4', {}, '待核对内容'), page.pending.length ? h('ul', { className: 'os-list' }, ...page.pending.map(entry)) : h('p', { className: 'os-hint' }, '暂无待核对内容。'), h('h4', {}, '原文入口'), ...page.originals.map(source => h('button', { key: source.id, disabled: busy, onClick: () => onRead(source.id, source.version) }, `${source.title} · v${source.version}`))) : h('p', { className: 'os-empty' }, '选择一个主题查看内容。')))
      }

      function HistoryImport({ run, busy, changed }) {
        const [sessions, setSessions] = React.useState([])
        const [offset, setOffset] = React.useState(0)
        const [target, setTarget] = React.useState('')
        const [preview, setPreview] = React.useState(null)
        const [result, setResult] = React.useState(null)
        const [counts, setCounts] = React.useState({ added: 0, skipped: 0 })
        const messages = { unavailable: '宿主未提供可访问的历史会话。', 'capture-paused': '采集已暂停或关闭。',
          'preview-required': '预览已失效，请重新预览后续录。', 'source-changed': '源会话发生变化，请重新预览。',
          'retry-page': '补录位置已推进，可以继续。' }
        const list = async () => {
          const response = await run('history_import', { operation: 'list', offset: offset ?? 0 })
          if (!response) return
          setResult(response.status === 'ready' ? null : response)
          if (response.status !== 'ready') return
          setSessions(previous => offset === 0 || offset === null ? response.sessions : [...previous, ...response.sessions])
          setOffset(response.nextOffset)
        }
        const inspect = async () => {
          const response = await run('history_import', { operation: 'preview', targetSessionId: target })
          if (!response) return
          setCounts({ added: 0, skipped: 0 }); setResult(response)
          setPreview(response.status === 'preview' ? response : null)
        }
        const apply = async () => {
          const response = await run('history_import', { operation: 'apply', token: preview.token })
          if (!response) return
          setResult(response)
          setCounts(previous => ({ added: previous.added + (response.added ?? 0), skipped: previous.skipped + (response.skipped ?? 0) }))
          if (!['partial', 'retry-page'].includes(response.status)) { setPreview(null); await changed() }
        }
        return h('details', { className: 'os-advanced' }, h('summary', {}, '补录旧会话原文'),
          h('p', { className: 'os-hint' }, '补录当前项目里所选会话的用户与助手文本。补录内容可搜索、回读，不会自动成为记忆或接续旧任务。'),
          h('div', { className: 'os-toolbar' }, h('button', { type: 'button', disabled: busy, onClick: list },
            offset && sessions.length ? '加载更多会话' : '查看可补录会话'),
          sessions.length ? h('select', { 'aria-label': '旧会话', value: target, disabled: busy, onChange: event => {
            setTarget(event.target.value); setPreview(null); setResult(null)
          } }, h('option', { value: '' }, '选择会话'), ...sessions.map(row => h('option', { key: row.id, value: row.id }, row.title || (row.createdAt ? `${new Date(row.createdAt).toLocaleString()} · ${row.id}` : row.id)))) : null,
          h('button', { type: 'button', disabled: busy || !target, onClick: inspect }, '预览补录'),
          preview ? h('button', { type: 'button', disabled: busy, onClick: apply }, ['partial', 'retry-page'].includes(result?.status) ? '继续下一页' : '确认补录') : null),
          result ? h('p', { role: 'status' }, result.status === 'preview'
            ? `从事件 ${result.nextSeq} 开始${result.events == null ? '' : `，源会话共 ${result.events} 个事件`}。`
            : ['partial', 'complete'].includes(result.status) ? `${result.status === 'complete' ? '补录完成' : '本页已处理'}。本次已补录 ${counts.added} 条，跳过 ${counts.skipped} 个事件。` : messages[result.status] || result.status) : null)
      }

      function ContextRequestControl({ run, busy }) {
        const [status, setStatus] = React.useState(null)
        const [candidateId, setCandidateId] = React.useState('')
        const inspect = async () => {
          const result = await run('context_status')
          if (result) { setStatus(result); setCandidateId(result.candidates?.[0]?.id ?? '') }
        }
        const submit = async () => {
          const result = await run('context_request', { candidateId, reason: '用户在源石面板申请整理。' })
          if (result) { setStatus({ result: result.status }); setCandidateId('') }
        }
        const labels = { queued: '已排队，等待安全步骤边界。', 'stale-candidate': '候选已变化，请重新查看。',
          'external-owner': '当前由外部工具管理上下文。', cooldown: '整理处于冷却期。',
          busy: '已有整理申请在处理。', committed: '该候选已完成整理。', suggested: '当前只提供整理建议。' }
        return h('details', { className: 'os-advanced' }, h('summary', {}, '源石上下文整理'),
          h('div', { className: 'os-toolbar' }, h('button', { type: 'button', disabled: busy, onClick: inspect }, '查看整理候选'),
          status?.candidates?.length ? h('select', { 'aria-label': '整理候选', value: candidateId, onChange: event => setCandidateId(event.target.value), disabled: busy },
            ...status.candidates.map((item, index) => h('option', { key: item.id, value: item.id }, `候选 ${index + 1}${item.messages ? ` · ${item.messages} 条消息` : ''}`))) : null,
          candidateId ? h('button', { type: 'button', disabled: busy, onClick: submit }, '申请整理') : null),
          status ? h('p', { role: 'status' }, status.result ? labels[status.result] || status.result
            : status.mode !== 'managed' ? '当前由外部工具管理上下文。' : candidateId ? '将在下一安全步骤重新核对候选。' : '当前没有可申请的候选。') : null)
      }

      function PanelBody({ sessionState, boundSessionId }) {
        const [tab, setTab] = React.useState('home')
        const professional = false
        const TierSettings = React.useMemo(() => createTierSettings(transport), [transport])
        const [query, setQuery] = React.useState('')
        const [kind, setKind] = React.useState('')
        const [rows, setRows] = React.useState(null)
        const [view, setView] = React.useState(null)
        const [diagnostics, setDiagnostics] = React.useState(null)
        const [session, setSession] = React.useState('')
        const [scopes, setScopes] = React.useState([])
        const [scopesReady, setScopesReady] = React.useState(false)
        const [following, setFollowing] = React.useState(true)
        const [advancedOpen, setAdvancedOpen] = React.useState(false)
        const [taskState, setTaskState] = React.useState({ state: 'loading' })
        const [busy, setBusy] = React.useState(false)
        const [loading, setLoading] = React.useState(false)
        const [error, setError] = React.useState('')
        const [notice, setNotice] = React.useState('')
        const [checkpoint, setCheckpoint] = React.useState('')
        const [restored, setRestored] = React.useState(null)
        const [taskId, setTaskId] = React.useState('')
        const [newTask, setNewTask] = React.useState(false)
        const [goal, setGoal] = React.useState('')
        const [taskSteps, setTaskSteps] = React.useState('')
        const sequence = React.useRef(0)
        const detailSequence = React.useRef(0)
        const alive = React.useRef(true)
        const controller = React.useRef(null)
        const operationController = React.useRef(null)
        const scopeGeneration = React.useRef(0)
        const sessionRef = React.useRef('')
        React.useEffect(() => { alive.current = true; return () => { alive.current = false; sequence.current++; detailSequence.current++; controller.current?.abort(); operationController.current?.abort(); transport.abortAll?.() } }, [])
        const run = async (action, args = {}) => {
          if (!alive.current) return undefined
          setError(''); setNotice(''); setBusy(true)
          const generation = scopeGeneration.current
          operationController.current = new AbortController()
          try { const result = await transport.call(action, args, operationController.current.signal); if (!alive.current || generation !== scopeGeneration.current) return undefined; if (!['read', 'search', 'diagnostics', 'context_usage', 'models', 'settings', 'context_status', 'context_request', 'history_import'].includes(action) && !['get', 'metrics', 'changes', 'decisions', 'topics', 'read', 'list', 'queue', 'current'].includes(args.operation)) setNotice('请求已完成，请查看下面的最新结果。'); return result }
          catch (e) { if (alive.current && generation === scopeGeneration.current) setError(messageOf(e)); return undefined }
          finally { if (alive.current && generation === scopeGeneration.current) setBusy(false) }
        }
        const refreshDiagnostics = async () => {
          if (!alive.current) return
          const generation = scopeGeneration.current
          try {
            const status = await transport.call('status')
            if (!alive.current || generation !== scopeGeneration.current) return
            if (!Array.isArray(status.scopes)) throw new Error('还没有取得可读取的会话列表，请刷新重试。')
            setScopes(status.scopes); setScopesReady(true)
            const result = sessionRef.current ? await transport.call('diagnostics') : status
            if (alive.current && generation === scopeGeneration.current) setDiagnostics({ ...status, ...result })
          } catch (e) { if (alive.current && generation === scopeGeneration.current) setError(messageOf(e)) }
          if (!sessionRef.current || !alive.current || generation !== scopeGeneration.current) return
          try {
            const current = await transport.call('task', { operation: 'current' })
            if (!alive.current || generation !== scopeGeneration.current) return
            const task = current?.bound && current.recordId ? normalizeView(await transport.call('task', { operation: 'get', id: current.recordId })) : null
            if (alive.current && generation === scopeGeneration.current) setTaskState(task ? { state: 'ready', view: task } : { state: 'none' })
          } catch { if (alive.current && generation === scopeGeneration.current) setTaskState({ state: 'error' }) }
        }
        const search = async (nextKind = tab === 'tasks' ? 'STATE' : kind, nextQuery = query, nextTab = tab) => {
          if (!alive.current || !sessionRef.current) return
          const ticket = ++sequence.current
          controller.current?.abort()
          controller.current = new AbortController()
          setLoading(true); setError('')
          const pending = ['home', 'review'].includes(nextTab)
          const args = { query: nextQuery, limit: 60, ...(pending ? { kinds: ['CLAIM', 'METHOD', 'FLOW'], statuses: ['candidate'] } : nextKind ? { kind: nextKind } : {}) }
          try { const response = await transport.call(pending ? 'review' : 'search', pending ? { operation:'queue',limit:5,query:nextQuery } : args, controller.current.signal); const result = pending ? (response?.items || []).map(item=>item.view) : rowsOf(response); if (alive.current && ticket === sequence.current) { setRows(result); setView(null) } }
          catch (e) { if (alive.current && ticket === sequence.current) setError(messageOf(e)) }
          finally { if (alive.current && ticket === sequence.current) setLoading(false) }
        }
        const open = async (id, version) => { const ticket = ++detailSequence.current; const result = await run('read', { id, ...(version ? { version } : {}) }); if (result !== undefined && ticket === detailSequence.current) { setView(normalizeView(result)); if (!result) setNotice('这条记录不可读、已删除或不属于当前范围。') } }
        const changed = async (id, erased) => { await search(); if (!erased) await open(id); await refreshDiagnostics() }
        React.useEffect(() => { refreshDiagnostics() }, [])
        const changeSession = (next) => {
          if (sessionRef.current === next) return
          scopeGeneration.current++; sequence.current++; detailSequence.current++; controller.current?.abort(); operationController.current?.abort(); transport.setSession(next); sessionRef.current = next; setSession(next); setRows(null); setView(null); setDiagnostics(null); setRestored(null); setTaskState({ state: 'loading' }); setBusy(false); setLoading(false); setError(''); setNotice(''); search(tab === 'tasks' ? 'STATE' : kind, query); refreshDiagnostics()
        }
        const advancedTabs = [['knowledge', '按主题浏览'], ['sharing', '跨项目读取'], ['costs', '用量与费用']]
        const originalTabs = [['home', '总览'], ['curation', '藏忆阁'], ['records', '原文档案'], ['tasks', '项目进度'], ['settings', '设置']]
        const primaryTabs = originalTabs
        const isAdvanced = advancedTabs.some(([id]) => id === tab) && (professional || tab !== 'settings')
        const changeTab = (next) => { setTab(next); setView(null); setRows(null); setQuery(''); setKind(''); if (advancedTabs.some(([id]) => id === next)) setAdvancedOpen(true); if (['home', 'review', 'records', 'tasks'].includes(next)) search(next === 'tasks' ? 'STATE' : '', '', next); else refreshDiagnostics() }
        const navigateRecord = async (next, id) => { const generation = scopeGeneration.current; setTab(next); setQuery(''); setKind(''); await search(next === 'tasks' ? 'STATE' : '', '', next); if (alive.current && generation === scopeGeneration.current) await open(id) }
        const mainSessions = Object.values(sessionState?.byId || {}).filter(item => item?.retainedBy?.mainView > 0)
        const activeSession = boundSessionId !== undefined ? boundSessionId : mainSessions.length === 1 ? mainSessions[0].id : ''
        const availableIds = scopes.map(item => item.sessionId).join('\u0000')
        const followMessage = !scopesReady ? '正在连接当前会话…' : boundSessionId === undefined && mainSessions.length > 1 ? '正在切换会话，请稍候' : !activeSession ? '还没有识别到当前工作会话' : '当前会话尚未就绪'
        React.useLayoutEffect(() => {
          if (!following || !scopesReady) return
          changeSession(activeSession && scopes.some(item => item.sessionId === activeSession) ? activeSession : '')
        }, [following, activeSession, mainSessions.length, availableIds, scopesReady])
        const renderTabs = (tabs, label) => h('div', { className: 'os-tabs', role: 'tablist', 'aria-label': label }, tabs.map(([id, title], index) => h('button', { key: id, type: 'button', role: 'tab', id: domId(`os-tab-${id}`), tabIndex: tab === id || !tabs.some(([key]) => key === tab) && index === 0 ? 0 : -1, 'aria-selected': tab === id, 'aria-controls': domId('os-content'), disabled: busy, onClick: () => changeTab(id), onKeyDown: event => { const position = event.key === 'ArrowRight' ? (index + 1) % tabs.length : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1; if (position !== -1) { event.preventDefault(); changeTab(tabs[position][0]); event.currentTarget.parentElement?.querySelectorAll('[role=tab]')[position]?.focus() } } }, title)))
        const displayRows = rows?.filter(row => tab === 'review' ? reviewable(row) : tab === 'tasks' ? row.record.metadata?.view === 'task' : true)
        return h('div', { className: `origin-stone os-v06${professional ? '' : ' os-friendly'}`, 'data-copy': professional ? 'professional' : 'normal' }, h('style', {}, CSS + V06_GLASS_CSS + V07_SETTINGS_CSS),
          h('header', { className: 'os-header' }, h('div', { className: 'os-heading' }, h('h2', {}, '源石'), h('p', {}, '记住你的习惯，积累解决问题的经验。')), h('div', { className: 'os-actions' }, h('button', { type: 'button', disabled: loading || busy, onClick: () => { search(tab === 'tasks' ? 'STATE' : kind, query); refreshDiagnostics() } }, loading ? '正在读取…' : '刷新'))),
          tab !== 'costs' && tab !== 'settings' ? h(Scope, { diagnostics, scopes, session, onSession: next => { setFollowing(false); changeSession(next) }, disabled: busy, sessionState, following, onFollow: () => setFollowing(true), activeSession, followMessage }) : null,
          renderTabs(primaryTabs, '日常使用'),

          h('details', { className: 'os-more', open: advancedOpen, onToggle: event => { setAdvancedOpen(event.currentTarget.open); if (!event.currentTarget.open && isAdvanced) changeTab('home') } }, h('summary', {}, '资料与用量'), h('p', { className: 'os-hint' }, '需要时查看主题、读取权限和用量。常规审核由 AI 自动完成。'), renderTabs(advancedTabs, '高级功能')),
          h('div', { className: 'os-statusline', role: 'status', 'aria-live': 'polite' }, busy ? '正在处理，请等待宿主返回…' : notice || (rows ? `当前范围命中 ${rows.length} 条${rows.length === 60 ? '（已达显示上限，请缩小查询）' : ''}` : '')),
          busy ? h('button', { type: 'button', onClick: () => operationController.current?.abort() }, '取消当前请求') : null,
          error ? h('div', { className: 'os-notice os-error', role: 'alert' }, h('strong', {}, '操作未完成'), h('p', {}, error), h('p', { className: 'os-hint' }, '这不是空库。涉及写入时，先刷新核对宿主状态再重试。')) : null,
          h('section', { id: domId('os-content'), role: 'tabpanel', 'aria-busy': busy || loading, 'aria-label': [...originalTabs, ...advancedTabs].find(([id]) => id === tab)?.[1] },
            tab === 'home' && session ? h(ContextRequestControl, { key: session, run, busy }) : null,
            tab === 'records' && session ? h(HistoryImport, { key: session, run, busy, changed: () => search(kind, query) }) : null,
            tab === 'curation' && session ? h(CurationDesk, { key: session, busy, run, onRead: (id, version) => { setTab('records'); setRows(null); open(id, version) } }) :
            tab === 'costs' ? h(Analytics, { key: session, session, initialScope: 'global', embedded: true, sessionNames: Object.fromEntries(Object.entries(sessionState?.byId || {}).map(([id, item], i) => [id, sessionName(item, { sessionId: id }, i)])) }) : !session ? h('div', { className: 'os-empty' }, h('p', {}, followMessage), h('p', {}, scopesReady && activeSession ? '请在当前会话发送一条消息或等待加载完成，然后刷新。源石不会自动改选另一段会话。' : '回到聊天打开你要继续的会话，源石会自动跟随。也可以展开上方“查看其他会话”手动选择。'), h('small', {}, '此处选择只影响面板查看范围。插件是否自动工作，由启用状态和运行设置决定。')) : tab === 'home' ? h(Overview, { rows, loading, diagnostics, taskState, busy, run, professional, onTab: changeTab, onRecord: navigateRecord }) : tab === 'settings' ? h(Diagnostics, { key: session, data: diagnostics, busy, run, refresh: refreshDiagnostics, professional, scopes, session, sessionState, onTab:changeTab, TierSettings }) : tab === 'sharing' ? h(Sharing, { key: session, scopes, session, busy, run, sessionState }) : tab === 'memory' ? h(MemoryWorkbench, { key: session, busy, run, onRead: (id, version) => { setTab('records'); setRows(null); open(id, version) }, onLearning: () => changeTab('learning') }) : tab === 'review' ? h(ReviewDesk, { key:session, busy, run, onRead: id => { setTab('records'); open(id) }, canApprove:diagnostics?.permissions?.approve===true }) : tab === 'knowledge' ? h(KnowledgePages, { key: session, busy, run, onRead: (id, version) => { setTab('records'); setRows(null); open(id, version) } }) : tab === 'rules' ? h(Rules, { key: session, busy, run, session }) : tab === 'learning' ? h(Learning, { key: session, busy, run }) : h(React.Fragment, {},
              h('p', { className: 'os-intro' }, tab === 'review' ? '这些是 AI 整理出的待确认内容。点开一条，对照原话看理解是否准确，再决定采纳、修改或停用。尚未采纳的内容不会自动成为正式约定。' : tab === 'tasks' ? '按任务名称查看目标、已完成的步骤和下一步。选择一个旧任务，就可以把它作为当前会话要接着做的事情。' : '这里可以查看保存的原话、已采纳的约定和方法。觉得记错了，可以点开查看来源，再更正或停用。'),
              tab === 'records' ? h('details', { className: 'os-advanced' }, h('summary', {}, '手动补充内容（高级）'), h(CandidateForm, { busy, run, changed: () => search() })) : null,
              h('form', { className: 'os-toolbar', onSubmit: (e) => { e.preventDefault(); search(tab === 'tasks' ? 'STATE' : kind, query) } }, h('label', { htmlFor: domId('os-query') }, '搜索'), h('input', { id: domId('os-query'), value: query, onChange: (e) => setQuery(e.target.value), placeholder: '关键词、决定、失败原因或流程名称', autoComplete: 'off' }), tab === 'records' ? h('select', { 'aria-label': '记录类型', value: kind, onChange: (e) => { setKind(e.target.value); search(e.target.value, query) } }, h('option', { value: '' }, '全部类型'), ...Object.entries(KINDS).map(([id, label]) => h('option', { key: id, value: id }, label))) : null, h('button', { type: 'submit', disabled: loading }, '查找')),
              tab === 'tasks' ? h('div', { className: 'os-notice' }, h('p', {}, '任务进度只记录有依据的结果；接续任务不会自动重跑已经做过的操作。'), h('button', { type: 'button', disabled: busy, onClick: () => setNewTask(!newTask) }, newTask ? '收起新任务' : '新建任务'), newTask ? h('form', { className: 'os-form', onSubmit: async (e) => { e.preventDefault(); const result = await run('task', { operation: 'start', goal, steps: taskSteps.split('\n').map((value) => value.trim()).filter(Boolean).map((title) => ({ title })) }); if (result !== undefined) { setNewTask(false); setGoal(''); setTaskSteps(''); await search('STATE', ''); await open(result.id); await refreshDiagnostics() } } }, h('div', {}, h('label', { htmlFor: domId('os-goal') }, '任务目标'), h('input', { id: domId('os-goal'), value: goal, onChange: (e) => setGoal(e.target.value), placeholder: '例如：完成网站登录页', required: true })), h('div', {}, h('label', { htmlFor: domId('os-new-steps') }, '步骤（每行一项）'), h('textarea', { id: domId('os-new-steps'), value: taskSteps, onChange: (e) => setTaskSteps(e.target.value), placeholder: '做好登录页面\n验证登录和退出\n检查手机布局', required: true })), h('div', {}, h('button', { type: 'submit', disabled: busy }, '创建执行单'))) : null,
                h('details', { className: 'os-advanced' }, h('summary', {}, '高级接续与恢复'), h('p', { className: 'os-hint' }, '日常接续请按下面的任务名称选择。这里只用于已知任务编号或检查点编号的排查；恢复视图不会执行工具。'), h('form', { className: 'os-toolbar', style: { marginTop: 16 }, onSubmit: async (e) => { e.preventDefault(); const result = await run('task', { operation: 'handoff', id: taskId }); if (result !== undefined) setRestored(result) } }, h('label', { htmlFor: domId('os-task-id') }, '任务 ID'), h('input', { id: domId('os-task-id'), value: taskId, onChange: (e) => setTaskId(e.target.value), required: true }), h('button', { type: 'submit', disabled: busy }, '生成接续包')), h('form', { className: 'os-toolbar', onSubmit: async (e) => { e.preventDefault(); const result = await run('restore', { id: checkpoint }); if (result !== undefined) setRestored(result) } }, h('label', { htmlFor: domId('os-checkpoint') }, '检查点 ID'), h('input', { id: domId('os-checkpoint'), value: checkpoint, onChange: (e) => setCheckpoint(e.target.value), required: true }), h('button', { type: 'submit', disabled: busy }, '核对并恢复视图')), restored ? h('pre', { className: 'os-code os-json' }, JSON.stringify(restored, null, 2)) : null)) : null,
              h('div', { className: 'os-layout' }, h('div', {},
                loading && !rows ? h('p', { className: 'os-empty' }, '正在读取当前范围…') : displayRows && !displayRows.length ? h('div', { className: 'os-empty' }, h('p', {}, tab === 'review' ? '本次读取没有待确认内容。' : tab === 'tasks' ? '本次读取没有找到项目任务。' : query ? '当前范围没有匹配记录。' : '当前范围还没有可见记录。'), h('small', {}, '可以调整关键词或查看其他会话；没有命中不代表历史从未发生。')) : displayRows ? h('ul', { className: 'os-list', 'aria-label': '记录列表' }, displayRows.map((row) => h('li', { key: row.record.id }, h('button', { type: 'button', className: 'os-record', 'aria-current': view?.record.id === row.record.id, disabled: busy, onClick: () => open(row.record.id) }, h(ViewTags, { view: row }), h('span', { className: 'os-record-title' }, recordTitle(row.record)), h('span', { className: 'os-excerpt' }, row.record.kind === 'STATE' && row.record.metadata?.view === 'task' ? row.record.metadata.goal : row.record.body || '正文为空'))))) : null),
                view ? h(RecordDetails, { key: `${session}:${view.record.id}:${view.record.version}`, view, busy, run, onChanged: changed, onRead: open, canApprove: diagnostics?.permissions?.approve === true }) : h('div', { className: 'os-empty' }, h('p', {}, tab === 'review' ? '点开一条，先看它的理解和对应原话。' : tab === 'tasks' ? '点开任务名称，查看步骤或接着做。' : '点开一条，查看内容和来源。'), h('small', {}, '你可以先阅读，不需要立即修改或确认。'))))),
          h('p', { className: 'os-foot' }, '源石 · 保存的原话、AI 的理解和已验证的方法分别管理。'))
      }
      function HostSessionPanel({ useSessions, sessionId }) {
        const sessionState = useSessions(state => state)
        return h(PanelBody, { sessionState, boundSessionId: sessionId })
      }
      function SourceSessionPanel({ sessionId }) {
        const sessionState = React.useSyncExternalStore(sessionSource?.subscribe || noSubscription, sessionSource?.getSnapshot || emptySessionSnapshot, emptySessionSnapshot)
        return h(PanelBody, { sessionState, boundSessionId: sessionId })
      }
      function Panel(props = {}) { return typeof props.useSessions === 'function' ? h(HostSessionPanel, { useSessions: props.useSessions, sessionId: props.sessionId }) : h(SourceSessionPanel, { sessionId: props.sessionId }) }
      return Panel
    }

    const ORIGIN_STONE_MONITOR_CSS = `
/* ============================================================
   源石悬浮窗 · 2026-11-21 重设计
   与 design/20261121-悬浮窗-redesign/prototype.html 1:1：
   胶囊 34px · 状态窗 248×190 · 进入 300ms / 退出 240ms
   ============================================================ */
.os-w{position:fixed;right:16px;bottom:116px;z-index:50;display:block;width:max-content;font:13px/1.55 var(--dsw-font-family);color:var(--dsw-alias-label-primary);pointer-events:auto;-webkit-font-smoothing:antialiased;
  --os-amber:var(--os-brand);--os-glow:255,242,0;--os-ease:cubic-bezier(.16,1,.3,1);
  --os-capsule-h:36px;--os-card-w:272px;--os-card-h:246px;
  /* 终末地语言的主 token：气泡、胶囊、卡片装饰共用这一份，避免各写一套。
     强调色只做填充/角标/当前位置线，压在上面的字用墨色。
     浅色底上 #FFF200 与纸色对比约 1.05:1，必须压深同色相再用（下方 light 覆盖）。 */
  --os-brand:#FFF200;--os-radius:4px;
  --os-seg-1:#FFF100;--os-seg-2:#FF00FF;--os-seg-3:#03FFA3;
  --os-segs:linear-gradient(90deg,var(--os-seg-1) 0 26px,transparent 26px 28px,
    var(--os-seg-2) 28px 54px,transparent 54px 56px,var(--os-seg-3) 56px 82px);
  --os-line-soft:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);
body:not([data-ds-dark-theme]) .os-w{--os-brand:#8A7F00;--os-glow:138,127,0;
  --os-seg-1:#8A7F00;--os-seg-2:#9B1F9B;--os-seg-3:#12805C}
body:not([data-ds-dark-theme]) .os-w[data-state=unfinished] .os-crystal{color:#B0431C}
  --os-layer:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 90%,transparent);
  --os-card-bg:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 92%,transparent);
  --os-txt:var(--dsw-alias-label-primary);--os-muted:var(--dsw-alias-label-secondary);--os-dim:var(--dsw-alias-label-tertiary);
  --os-sep:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);
  --os-bar:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --os-inner:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 60%,#ffffff);
  --os-card-shadow:var(--dsw-shadow-lv3)}
.os-w,.os-w *{box-sizing:border-box}
.os-w :where(button){font:inherit;color:inherit;margin:0;padding:0;background:none;border:0;cursor:pointer;text-align:left}
.os-w :is(button,select,input,[role=button]):focus-visible{outline:2px solid var(--os-amber);outline-offset:2px}

/* ---------- 状态灯：卡片头的小圆点；胶囊里是晶体的光晕 ---------- */
.os-lamp{position:relative;width:6px;height:6px;border-radius:50%;flex:none;background:currentColor;box-shadow:0 0 0 3px rgba(var(--os-glow),.12);transition:background .3s var(--ds-ease-in-out),box-shadow .3s var(--ds-ease-in-out)}
.os-dot{position:relative;display:inline-block;width:6px;height:6px;border-radius:50%;flex:none;background:currentColor;color:var(--dsw-alias-state-success-primary);pointer-events:none}
.os-dot[data-lamp=warn]{color:var(--dsw-alias-state-warn-primary)}
.os-dot:is([data-lamp=queue],[data-lamp=idle],[data-lamp=busy]){color:var(--os-muted)}
.os-dot[data-lamp=offline]{background:transparent;box-shadow:inset 0 0 0 1px currentColor;color:var(--os-dim)}
.os-w[data-state=done] .os-dot[data-lamp=ok]{color:var(--dsw-alias-state-success-primary)}
.os-dot[data-lamp=busy]::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:1.5px solid color-mix(in srgb,currentColor 55%,transparent);animation:os-breathe 2.2s var(--ds-ease-in-out) infinite}
@keyframes os-breathe{0%{transform:scale(.6);opacity:.95}70%{transform:scale(1.25);opacity:0}100%{opacity:0}}

/* ---------- 晶体：14×17 胶囊 / 18×22 卡片头 ---------- */
.os-crystal{color:var(--os-brand);position:relative;width:20px;height:20px;display:grid;place-items:center;flex:none;margin-right:10px;
  filter:drop-shadow(0 0 3px rgba(var(--os-glow),.55)) drop-shadow(0 0 8px rgba(var(--os-glow),.28));transition:filter .3s ease}
.os-crystal svg{display:block;overflow:visible}
.os-crystal>.os-lamp{position:absolute;width:34px;height:38px;border-radius:50%;z-index:-1;opacity:.55;pointer-events:none;background:radial-gradient(closest-side,rgba(var(--os-glow),.38),rgba(var(--os-glow),.08) 62%,transparent 72%);box-shadow:none;animation:none}
.os-crystal>.os-lamp::after{content:none}
.os-glint{position:absolute;inset:0;border-radius:3px;opacity:0;pointer-events:none;mix-blend-mode:screen;background:linear-gradient(115deg,transparent 38%,rgba(255,244,224,.75) 46%,transparent 55%)}
.os-w[data-state=idle] .os-crystal{filter:drop-shadow(0 0 2px rgba(var(--os-glow),.3))}
.os-w[data-state=idle] .os-crystal>.os-lamp{opacity:.25}
.os-w[data-state=unfinished] .os-crystal{color:#F26A3C;filter:drop-shadow(0 0 3px rgba(242,106,60,.45))}
.os-w[data-state=unfinished] .os-crystal>.os-lamp{background:radial-gradient(closest-side,rgba(210,92,55,.34),rgba(210,92,55,.06) 62%,transparent 72%)}
.os-w[data-state=done] .os-crystal .os-glint{animation:os-glint-hold 1.1s var(--os-ease) both}
.os-head .os-crystal{width:22px;height:22px;margin-right:8px}
.os-head .os-crystal>.os-lamp{width:30px;height:32px}

/* ---------- 胶囊 ---------- */
.os-capsule{position:relative;display:flex;align-items:center;height:var(--os-capsule-h);padding:0 10px 0 12px;border-radius:999px;
  border:1px solid var(--dsw-alias-border-l3);background:var(--os-layer);-webkit-backdrop-filter:none;backdrop-filter:none;
  box-shadow:0 6px 18px rgba(0,0,0,.45),inset 0 1px 0 var(--os-inner);
  cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;transition:border-color .18s ease,box-shadow .18s ease}
.os-capsule:hover{border-color:var(--dsw-alias-border-l2)}
.os-w[data-dragging=true] .os-capsule{cursor:grabbing;box-shadow:0 10px 26px rgba(0,0,0,.5),inset 0 1px 0 var(--os-inner)}
.os-name{font-size:12.5px;font-weight:600;letter-spacing:.01em;line-height:1;color:var(--os-txt)}
.os-rule{width:1px;height:12px;margin:0 8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,transparent);flex:none}
.os-state{font-size:11.5px;line-height:1;color:var(--os-muted);white-space:nowrap;margin-right:8px}
.os-caret{width:10px;height:10px;flex:none;color:var(--os-dim);opacity:.85;transition:transform .22s var(--os-ease),color .18s ease,opacity .18s ease}
.os-capsule:hover .os-caret{color:var(--os-muted);opacity:1;transform:translateX(1px)}
.os-w[data-open=true] .os-caret{transform:rotate(90deg)}
.os-w[data-open=true] .os-capsule:hover .os-caret{transform:rotate(90deg)}
.os-w[data-state=busy] .os-state{color:var(--os-brand)}
.os-w[data-state=done] .os-state{color:#93BFAF}
.os-w[data-state=unfinished] .os-state{color:#F26A3C}
.os-w[data-state=idle] .os-state{color:var(--os-muted)}
body:not([data-ds-dark-theme]) .os-w[data-state=busy] .os-state{color:#AD6924}

/* 胶囊底边 2px 进度线（忙碌时流动） */
/* 胶囊底边 2px 进度线（忙碌时流动）
   motion-fix：不再逐帧动 width（必然触发布局），改成固定 width:100% + transform:scaleX()，
   可见宽度比例与改造前 width 关键帧(6%→92%→100%)逐相位一致，并给出 will-change 合成层提示。 */
.os-cap-life{position:absolute;left:0;right:0;bottom:0;height:2px;border-radius:0;pointer-events:none;
  width:100%;transform:scaleX(0);transform-origin:left center;will-change:transform;
  background:linear-gradient(90deg,rgba(var(--os-glow),.35),var(--os-amber));opacity:0}
.os-w[data-state=busy] .os-cap-life{opacity:1;animation:os-life-run 6.4s linear infinite}
.os-w[data-state=unfinished] .os-cap-life{opacity:.4;transform:scaleX(1);background:#F26A3C}
@keyframes os-life-run{0%{transform:scaleX(.06);opacity:1}70%{transform:scaleX(.92);opacity:1}100%{transform:scaleX(1);opacity:.25}}

/* 顶部光缝 */
.os-seam{position:absolute;left:6px;right:6px;top:-1px;height:2px;border-radius:2px;opacity:0;pointer-events:none;filter:blur(.4px);background:linear-gradient(90deg,transparent,#FFC077 30%,#FFF3DC 50%,#FFC077 70%,transparent)}

/* 锚点 */
.os-anchor{position:absolute;left:calc(50% - 2px);bottom:calc(100% + 2px);width:4px;height:4px;border-radius:50%;background:#FFC078;box-shadow:0 0 8px 3px rgba(var(--os-glow),.8);opacity:0;pointer-events:none}

/* ---------- 堆叠容器 ---------- */
.os-stack{position:absolute;right:0;bottom:calc(100% + 10px);display:flex;flex-direction:column;align-items:flex-end;gap:8px;width:min(300px,calc(100vw - 24px));max-height:var(--os-room);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:2px}
.os-w:is([data-drag-side=below],:not([data-drag-side])[data-side=below]) .os-stack{bottom:auto;top:calc(100% + 10px);flex-direction:column-reverse}
.os-w:is([data-drag-align=start],:not([data-drag-align])[data-align=start]) .os-stack{right:auto;left:0;align-items:flex-start}

/* ---------- 状态窗 ---------- */
.os-card{position:relative;flex:none;width:var(--os-card-w);height:var(--os-card-h);border-radius:14px;border:1px solid var(--dsw-alias-border-l2);
  background:var(--os-card-bg);-webkit-backdrop-filter:blur(16px) saturate(1.08);backdrop-filter:blur(16px) saturate(1.08);
  box-shadow:var(--os-card-shadow);overflow:hidden;isolation:isolate;transform-origin:bottom right}
.os-card[data-view=full],.os-card[data-view=settings]{height:min(320px,var(--os-room));display:flex;flex-direction:column}
.os-sheen{position:absolute;left:0;right:0;top:0;height:46px;border-radius:14px 14px 0 0;opacity:0;pointer-events:none;background:linear-gradient(180deg,rgba(255,176,84,.34),rgba(255,176,84,.08) 60%,transparent)}
.os-ember{position:absolute;left:12%;right:12%;bottom:0;height:3px;border-radius:3px;opacity:0;pointer-events:none;background:linear-gradient(90deg,transparent,#FFB45F 22%,#FFD9A6 50%,#FFB45F 78%,transparent);box-shadow:0 0 16px 4px rgba(var(--os-glow),.55)}
.os-card-inner{position:absolute;top:0;right:0;width:var(--os-card-w);height:var(--os-card-h);display:flex;flex-direction:column;will-change:opacity,transform,filter}
.os-card[data-view=full] .os-card-inner,.os-card[data-view=settings] .os-card-inner{position:relative;width:auto;height:auto;flex:1 1 auto;min-height:0}

/* 头 40 */
.os-head{position:relative;z-index:2;flex:none;height:40px;display:flex;align-items:center;padding:0 12px;border-bottom:1px solid var(--os-sep);background:inherit}
.os-card-title{font-size:12.5px;font-weight:600;letter-spacing:.02em;color:var(--os-txt)}
.os-status{margin-left:auto;display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:#D9A671;white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis}
.os-w[data-state=done] .os-status{color:#93BFAF}
.os-w[data-state=unfinished] .os-status{color:#F26A3C}
.os-w[data-state=idle] .os-status{color:var(--os-muted)}
body:not([data-ds-dark-theme]) .os-w[data-state=busy] .os-status{color:#AD6924}
.os-close{width:22px;height:22px;margin-left:4px;margin-right:-5px;border-radius:6px;display:grid;place-items:center;color:var(--os-dim);transition:color .15s ease,background .15s ease;flex:none}
.os-close:hover{color:var(--os-txt);background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.os-close svg{display:block}

/* 主体（compact 固定 190，内部滚动；full/settings 撑开） */
.os-card-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
.os-follow{margin:0;padding:7px 12px 0;font-size:11.5px;line-height:1.45;color:var(--os-muted);overflow-wrap:anywhere}
.os-card-body .os-note{margin:4px 12px 0}
.os-card-body .os-group-label{padding:7px 12px 3px}

/* 行 40 */
.os-rows{list-style:none;margin:0;padding:0}
.os-row{display:grid;grid-template-columns:14px minmax(0,1fr) 12px;column-gap:8px;align-items:start;width:100%;min-height:40px;padding:6px 12px 8px;box-shadow:inset 0 1px 0 var(--os-sep);border-radius:0;transition:background .14s ease}
.os-rows>li:first-child .os-row{box-shadow:none}
.os-row:hover,.os-row[aria-expanded=true]{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent)}
.os-row .os-ico{width:14px;height:14px;margin-top:3px;color:color-mix(in srgb,var(--dsw-alias-label-primary) 52%,transparent)}
.os-row-main{min-width:0;display:block}
.os-row-top{display:flex;align-items:baseline;gap:8px}
.os-row-title{font-size:12.5px;font-weight:500;line-height:1.35;color:var(--os-txt);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.os-row-title,.os-title{display:flex;align-items:center;gap:6px;min-width:0}
.os-row-title .os-event-title{min-width:0;overflow:hidden;text-overflow:ellipsis}
.os-event-title{min-width:0;overflow-wrap:anywhere}
.os-row-time{margin-left:auto;font-size:11px;color:var(--os-dim);font-variant-numeric:tabular-nums;flex:none}
.os-row-meta{display:block;margin-top:1px;font-size:11px;line-height:1.35;color:var(--os-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.os-row-bar{display:block;width:var(--w,60%);height:4px;margin-top:5px;border-radius:2px;background:var(--os-bar)}
.os-row[data-status=running] .os-row-bar{background:linear-gradient(90deg,var(--os-brand),color-mix(in srgb,var(--os-brand) 35%,transparent))}
.os-row[data-status=succeeded] .os-row-bar{opacity:.55}
.os-row .os-chev{margin-top:3px;color:var(--os-dim);transition:transform .2s var(--ds-ease-in-out)}
.os-row[aria-expanded=true] .os-chev{transform:rotate(180deg)}
.os-row-detail{grid-column:1/-1}
.os-row-detail .os-detail{border-top:0;padding:4px 0 6px;background:none}

/* 全量视图里的说明与偏好 */
.os-empty{padding:6px 12px 12px;margin:0;font-size:12px;line-height:1.55;color:var(--os-muted)}
.os-empty small{display:block;margin-top:3px;color:var(--os-dim);font-size:11.5px}

/* 脚 30 */
.os-foot{position:relative;z-index:2;flex:none;height:30px;display:flex;align-items:center;gap:14px;padding:0 12px;border-top:1px solid var(--os-sep);font-size:11.5px;color:var(--os-muted)}
.os-foot button{border-radius:5px;padding:2px 0;transition:color .15s ease}
.os-foot button:hover{color:var(--os-txt)}
.os-foot button[aria-pressed=true],.os-foot button[aria-expanded=true]{color:var(--os-txt)}
.os-foot .os-collapse{margin-left:auto}
.os-foot-gap{flex:1;min-width:4px}

/* ---------- 气泡（沿用原语义：寿命倒计时 os-life 用 scaleX） ---------- */
.os-bubbles{flex:none;list-style:none;margin:0;padding:0;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}
.os-bubbles>*{pointer-events:auto}
.os-bubble{position:relative;width:min(272px,calc(100vw - 32px));border:1px solid var(--dsw-alias-border-l3);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 96%,transparent);backdrop-filter:blur(10px);box-shadow:var(--dsw-shadow-lv2);overflow:hidden;isolation:isolate;animation:os-pop .42s cubic-bezier(.16,1,.3,1) both}
.os-bubble[data-leaving=true]{animation:os-dissolve .38s var(--ds-ease-in-out) both;pointer-events:none}
@keyframes os-pop{0%{opacity:0;transform:translateY(10px) scale(.95);filter:blur(6px)}60%{opacity:1;filter:blur(0)}100%{opacity:1;transform:none;filter:none}}
@keyframes os-dissolve{0%{opacity:1;transform:none;filter:none}100%{opacity:0;transform:translateY(-4px) scale(.98);filter:blur(3px)}}
.os-hit{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:start;gap:7px;width:100%;padding:7px 9px 8px}
.os-ico{margin-top:1px;color:var(--dsw-alias-label-tertiary);flex:none}
.os-ico svg{display:block}
.os-tt{min-width:0;display:block}
.os-title{display:block;font-size:13px;line-height:1.42;font-weight:600;letter-spacing:.005em;overflow-wrap:anywhere}
.os-title:has(.os-event-title){display:flex}
.os-meta{display:block;margin-top:2px;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.os-progress{display:grid;gap:4px;margin:0 12px 10px 34px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.45;font-variant-numeric:tabular-nums}
.os-progress progress{display:block;appearance:none;width:100%;height:4px;border:0;border-radius:4px;overflow:hidden;background:var(--dsw-alias-border-l3);accent-color:var(--dsw-alias-state-success-primary)}
.os-progress progress::-webkit-progress-bar{background:var(--dsw-alias-border-l3)}
.os-progress progress::-webkit-progress-value{background:var(--dsw-alias-state-success-primary)}
.os-progress progress::-moz-progress-bar{background:var(--dsw-alias-state-success-primary)}
.os-progress[data-progress-status=failed] progress{accent-color:var(--dsw-alias-state-error-primary)}
.os-progress[data-progress-status=failed] progress::-webkit-progress-value{background:var(--dsw-alias-state-error-primary)}
.os-progress[data-progress-status=cancelled] progress::-webkit-progress-value{background:var(--dsw-alias-label-tertiary)}
.os-chev{margin-top:2px;width:12px;height:12px;flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .2s var(--ds-ease-in-out)}
.os-bubble[data-open=true] .os-chev{transform:rotate(180deg)}
.os-chip{display:inline-flex;align-items:center;height:16px;padding:0 5px;border-radius:4px;font-size:11px;font-weight:600;line-height:1;letter-spacing:.01em;white-space:nowrap;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 12%,transparent);color:var(--dsw-alias-state-warn-label)}
.os-chip[data-tone=bad]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary)}
.os-chip{flex:none}
.os-chip[data-tone=ok]{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);color:var(--dsw-alias-state-success-primary)}
.os-chip:is([data-tone=run],[data-tone=neutral]){background:color-mix(in srgb,var(--os-muted) 14%,transparent);color:var(--os-muted)}
.os-life{position:absolute;left:0;right:0;bottom:0;height:2px;transform-origin:left center;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 45%,transparent);animation-name:os-life;animation-timing-function:linear;animation-fill-mode:forwards}
@keyframes os-life{0%{transform:scaleX(1);opacity:.85}100%{transform:scaleX(0);opacity:.25}}
.os-w[data-paused=true] .os-life{animation-play-state:paused}
.os-detail{border-top:1px solid var(--dsw-alias-border-l2);padding:9px 12px 11px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 2.5%,transparent)}
.os-switch{display:flex;gap:12px;margin-bottom:7px}
.os-switch button{font-size:12px;line-height:1.4;color:var(--dsw-alias-label-tertiary);padding:0 0 3px;border-bottom:1.5px solid transparent}
.os-switch button:hover{color:var(--dsw-alias-label-primary)}
.os-switch button[aria-pressed=true]{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-primary)}
.os-plain{margin:0;font-size:12px;line-height:1.62;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.os-facts{display:flex;flex-wrap:wrap;gap:3px 10px;margin:6px 0 0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.os-facts span{white-space:nowrap;font-variant-numeric:tabular-nums}
.os-raw{display:grid;grid-template-columns:auto minmax(0,1fr);gap:3px 10px;margin:0;font-size:12px;line-height:1.5}
.os-raw dt{color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.os-raw dd{margin:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.os-raw code{font-family:var(--ds-font-family-code);font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.os-code{display:block;margin:6px 0 0;padding:6px 8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent);border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:120px;overflow:auto}

/* 偏好（设置视图） */
.os-prefs{flex:none;border-top:1px solid var(--os-sep);padding:0 6px}
.os-prefs summary{list-style:none;display:flex;align-items:center;gap:6px;height:32px;font-size:12px;color:var(--os-muted);cursor:pointer;border-radius:8px;padding:0 6px}
.os-prefs summary::-webkit-details-marker{display:none}
.os-prefs summary:hover{color:var(--os-txt);background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,transparent)}
.os-prefs summary::before{content:"";width:0;height:0;border-left:4px solid currentColor;border-top:3.5px solid transparent;border-bottom:3.5px solid transparent;transition:transform .15s var(--ds-ease-in-out)}
.os-prefs[open] summary::before{transform:rotate(90deg)}
.os-prefs-body{padding:0 6px 8px}
.os-pref{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:30px;font-size:12px;color:var(--os-muted)}
.os-pref select{height:26px;padding:0 4px;border-radius:6px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);color:var(--os-txt);font:inherit;font-size:12px}
.os-pref-dwell{min-height:26px}
.os-dwell-value{font-size:12px;font-variant-numeric:tabular-nums;color:var(--os-txt)}
.os-range{display:block;width:100%;height:20px;margin:0 0 2px;padding:0;background:transparent;appearance:none;-webkit-appearance:none;cursor:pointer}
.os-range::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(to right,color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,transparent) var(--os-fill,0%),color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent) var(--os-fill,0%))}
.os-range::-moz-range-track{height:4px;border-radius:2px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 14%,transparent)}
.os-range::-moz-range-progress{height:4px;border-radius:2px;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,transparent)}
.os-range::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;margin-top:-4px;border-radius:50%;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-shadow-lv1);transition:transform .12s var(--ds-ease-in-out)}
.os-range::-moz-range-thumb{width:12px;height:12px;margin-top:-4px;border-radius:50%;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-shadow-lv1)}
.os-range:active::-webkit-slider-thumb{transform:scale(1.15)}
.os-range:focus-visible{outline:2px solid var(--os-amber);outline-offset:3px;border-radius:6px}
.os-check{display:flex;align-items:center;gap:8px;min-height:30px;font-size:12px;color:var(--os-muted);cursor:pointer}
.os-check input{width:14px;height:14px;margin:0;accent-color:var(--dsw-alias-state-success-primary)}
.os-note{margin:2px 0 0;font-size:11.5px;line-height:1.5;color:var(--os-dim)}
.os-group-label{font-size:11px;font-weight:600;letter-spacing:.08em;color:var(--os-dim);padding:7px 6px 3px}
.os-actions{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:4px 6px;border-top:1px solid var(--os-sep)}
.os-ghost{height:26px;padding:0 7px;border-radius:7px;font-size:11.5px;color:var(--os-muted);white-space:nowrap}
.os-ghost:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--os-txt)}

/* 隐藏态 */
.os-reopen{position:fixed;right:16px;top:128px;z-index:50;height:34px;padding:0 12px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3);background:var(--os-layer);box-shadow:0 6px 18px rgba(0,0,0,.45);font:12px/1 var(--dsw-font-family);color:var(--os-muted);cursor:pointer}
.os-sr{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}

/* ============================================================
   动效：进入 300ms / 退出 240ms
   ============================================================ */
.os-w[data-anim=in] .os-capsule{animation:os-capsule-in 300ms var(--os-ease) both}
.os-w[data-anim=in] .os-seam{animation:os-seam-in 300ms var(--os-ease) both}
.os-w[data-anim=in] .os-anchor{animation:os-anchor-in 300ms var(--os-ease) both}
.os-w[data-anim=in] .os-card[data-view=compact]{animation:os-card-in 300ms var(--os-ease) both}
.os-w[data-anim=in] .os-card[data-view=compact] .os-card-inner{animation:os-content-in 300ms var(--os-ease) both}
.os-w[data-anim=in] .os-card[data-view=compact] .os-sheen{animation:os-sheen-in 300ms var(--os-ease) both}
.os-w[data-anim=in] .os-crystal .os-glint{animation:os-glint-in 300ms var(--os-ease) both}

.os-w[data-anim=out] .os-capsule{animation:os-capsule-out 240ms var(--os-ease) both}
.os-w[data-anim=out] .os-card{animation:os-card-out 240ms var(--os-ease) both}
.os-w[data-anim=out] .os-card-inner{animation:os-content-out 240ms var(--os-ease) both}
.os-w[data-anim=out] .os-ember{animation:os-ember-out 240ms linear both}
.os-w[data-anim=out] .os-crystal .os-glint{animation:os-glint-out 240ms var(--os-ease) both}
.os-w[data-anim=out] .os-card[data-view=full],.os-w[data-anim=out] .os-card[data-view=settings]{animation:os-card-out-full 240ms var(--os-ease) both}

@keyframes os-capsule-in{0%{transform:none;filter:none}20%{transform:scale(1.04);filter:blur(.9px)}40%{transform:scale(1.005);filter:none}55%{transform:none}100%{transform:none;filter:none}}
@keyframes os-capsule-out{0%{transform:none;filter:none}75%{transform:scale(.9);filter:brightness(1.12)}100%{transform:none;filter:none}}
@keyframes os-seam-in{0%{opacity:0;transform:scaleX(.15)}18%{opacity:1;transform:scaleX(1)}42%{opacity:0;transform:scaleX(1.04)}100%{opacity:0}}
@keyframes os-anchor-in{0%{opacity:0;transform:translateY(1px) scale(.5)}8%{opacity:1;transform:translateY(0) scale(1)}28%{opacity:.85}46%{opacity:0;transform:translateY(-4px) scale(1.9)}100%{opacity:0}}
@keyframes os-card-in{
  0%,39.9%{opacity:0;height:14px;width:174px;filter:blur(6px);box-shadow:0 0 0 rgba(0,0,0,0)}
  40%{opacity:.9;height:14px;width:174px;filter:blur(1.5px);box-shadow:0 0 18px 6px rgba(var(--os-glow),.3)}
  45%{opacity:.98;height:24px;width:180px;filter:blur(.8px);box-shadow:0 0 24px 8px rgba(var(--os-glow),.4)}
  60%{opacity:1;height:175px;width:238px;filter:blur(.45px);box-shadow:0 8px 26px rgba(0,0,0,.45),0 0 18px 2px rgba(var(--os-glow),.18)}
  80%{opacity:1;height:192px;width:248px;filter:none;box-shadow:var(--os-card-shadow)}
  100%{opacity:1;height:190px;width:248px;filter:none;box-shadow:var(--os-card-shadow)}}
@keyframes os-content-in{0%,40%{opacity:0;transform:translateY(12px);filter:blur(2px)}60%{opacity:.88;transform:translateY(10px);filter:blur(.25px)}80%{opacity:1;transform:none;filter:none}100%{opacity:1;transform:none;filter:none}}
@keyframes os-sheen-in{0%,40%{opacity:0}45%{opacity:1}60%{opacity:.45}82%{opacity:0}100%{opacity:0}}
@keyframes os-glint-in{0%{opacity:0;transform:translateX(-6px)}20%{opacity:.95}38%{opacity:0;transform:translateX(7px)}100%{opacity:0}}
@keyframes os-glint-out{0%{opacity:0}70%{opacity:.55}100%{opacity:0}}
@keyframes os-glint-hold{0%{opacity:0;transform:translateX(-4px)}25%{opacity:.55}100%{opacity:0;transform:translateX(5px)}}
@keyframes os-card-out{
  0%{opacity:1;height:190px;width:248px;filter:none;transform:none;box-shadow:var(--os-card-shadow)}
  17%{opacity:1;height:188px;width:248px;filter:none;transform:translateY(3px);box-shadow:var(--os-card-shadow)}
  37.5%{opacity:.94;height:114px;width:224px;filter:blur(1.4px);transform:translateY(2px);box-shadow:0 0 22px 6px rgba(var(--os-glow),.3)}
  58%{opacity:.44;height:18px;width:212px;filter:blur(.8px);transform:none;box-shadow:0 0 18px 5px rgba(var(--os-glow),.36)}
  75%{opacity:0;height:0;width:198px;filter:blur(1px);box-shadow:0 0 0 rgba(0,0,0,0)}
  100%{opacity:0;height:0;width:198px;filter:blur(1px);box-shadow:0 0 0 rgba(0,0,0,0)}}
@keyframes os-card-out-full{
  0%{opacity:1;transform:none;filter:none}
  40%{opacity:.9;transform:translateY(2px) scale(.985);filter:blur(.6px)}
  100%{opacity:0;transform:translateY(6px) scale(.96);filter:blur(2px)}}
@keyframes os-content-out{0%{opacity:1;transform:none}17%{opacity:.5;transform:translateY(2px)}37.5%{opacity:.24;transform:translateY(4px)}50%{opacity:0;transform:translateY(4px)}100%{opacity:0;transform:translateY(4px)}}
@keyframes os-ember-out{0%,14%{opacity:0}46%{opacity:1}58%{opacity:.85}70%{opacity:.15}78%{opacity:0}100%{opacity:0}}

@media(max-width:480px){.os-w{right:12px;bottom:116px}}
@media(prefers-reduced-motion:reduce){
  .os-bubble,.os-dot[data-lamp=busy]::after{animation:none}
  .os-w[data-anim=in] .os-capsule,.os-w[data-anim=out] .os-capsule,.os-w[data-anim=in] .os-seam,.os-w[data-anim=in] .os-anchor,
  .os-w[data-anim=in] .os-sheen,.os-w[data-anim=in] .os-crystal .os-glint,.os-w[data-anim=out] .os-ember,
  .os-w[data-anim=out] .os-crystal .os-glint,.os-w[data-state=done] .os-crystal .os-glint{animation:none}
  .os-w[data-anim=in] .os-card,.os-w[data-anim=out] .os-card{animation:os-card-fade 160ms linear both}
  .os-w[data-state=busy] .os-cap-life{animation:none;transform:scaleX(.62)}
  .os-life{display:none}
  .os-caret,.os-capsule{transition:none}}
@keyframes os-card-fade{0%{opacity:0}100%{opacity:1}}

/* 紧凑视图：一行标题 + 一条灰条，和设计稿一致；细节留在展开态 */
.os-card[data-view=compact] .os-follow{display:none}
.os-card[data-view=compact] .os-row{height:40px;min-height:40px;max-height:40px;padding:6px 12px 0;overflow:hidden}
.os-card[data-view=compact] .os-row-meta{display:none}
.os-card[data-view=compact] .os-row-bar{margin-top:5px}
/* 进度条：原生 progress 压成 4px 薄条，和行灰条同一位置；文字留在详情里 */
.os-progress{display:block;margin-top:5px}
.os-progress>progress{-webkit-appearance:none;appearance:none;display:block;width:100%;height:4px;border:0;border-radius:2px;background:var(--os-bar);color:var(--os-amber);overflow:hidden}
.os-progress>progress::-webkit-progress-bar{background:var(--os-bar);border-radius:2px}
.os-progress>progress::-webkit-progress-value{border-radius:2px;background:linear-gradient(90deg,var(--os-brand),color-mix(in srgb,var(--os-brand) 55%,transparent))}
.os-progress>progress::-moz-progress-bar{border-radius:2px;background:linear-gradient(90deg,var(--os-brand),color-mix(in srgb,var(--os-brand) 55%,transparent))}
.os-progress>span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.os-row:has(.os-progress) .os-row-bar{display:none}

/* ⑫ 气泡：以 design/20261122-悬浮窗-终末地/index.src.html 的效果为参照逐项对齐
   （那边是 .panel / .chip / .segs / .row 的真实规则，这里换成插件的气泡类名）。

   参照物测得的数（不是感觉）：
   · 圆角 --r:4px；1px 细边；背景 bg-panel 94% + blur(18px) saturate(.9)；投影 0 18px 44px
   · 四角角标 24×32，臂厚 4px（角标 PNG 实测：竖臂 x0-3 占满 32 行、横臂 y0-3 占满 24 列）
   · 头部竖纹 38px 高、周期 5.33px、透明度 .30、向右淡出（mask 100deg 到 82%）
   · 标题前 3×14 品牌竖杠；chip 高 19、1px 描边、字 11/字距 .03em、内嵌斜纹
   · 进行中行：左侧 2px 琥珀轨（top9 bottom9）+ 标题同色 + 三段 26×2 呼吸条
   · 正文 12.5/1.25，副文 11/1.35，序号与元信息 Consolas 10/字距 .04em
   · 角标与素材不能内联进公开源码树（AGENTS.md），故用纯 CSS 复刻同一几何：
     4px 实心臂，颜色取品牌色，透明由品牌色的混合比例给出。 */
.os-bubble{
  border-radius:var(--os-radius);
  border:1px solid var(--os-line-soft);
  background:color-mix(in srgb,var(--os-card-bg) 94%,transparent);
  -webkit-backdrop-filter:blur(18px) saturate(.9);
  backdrop-filter:blur(18px) saturate(.9);
  box-shadow:0 18px 44px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.06);
  overflow:hidden;
}
body:not([data-ds-dark-theme]) .os-bubble{
  box-shadow:0 14px 34px rgba(40,40,36,.28),inset 0 1px 0 rgba(255,255,255,.7)}
/* 四角角标：竖臂 4×32、横臂 24×4，与参照物 PNG 的像素分布一致（实测：
   竖臂 x0-3 占满 32 行、横臂 y0-3 占满 24 列）。
   四个角全部由 ::after 的 8 层背景一次画完（每角一横臂 + 一竖臂）：
   不用 border 拼 L（伪元素只够两个角）、也不用多路 mask 合成（实测会把整块遮没）。
   参照物里角标只给面板这种"一块板"，所以气泡只在展开态给四角；
   收起态只在左上留一道短横，作位置提示。 */
.os-bubble{--os-arm:4px;--os-armw:24px;--os-armh:32px;--os-c:var(--os-brand)}
.os-bubble{position:relative}
.os-bubble[data-open=true]::after{
  content:"";position:absolute;inset:0;pointer-events:none;z-index:7;opacity:.9;
  background:
    linear-gradient(var(--os-c),var(--os-c)) left  top   / var(--os-armw) var(--os-arm) no-repeat,
    linear-gradient(var(--os-c),var(--os-c)) left  top   / var(--os-arm)  var(--os-armh) no-repeat,
    linear-gradient(var(--os-c),var(--os-c)) right top   / var(--os-armw) var(--os-arm) no-repeat,
    linear-gradient(var(--os-c),var(--os-c)) right top   / var(--os-arm)  var(--os-armh) no-repeat,
    linear-gradient(var(--os-c),var(--os-c)) left  bottom/ var(--os-armw) var(--os-arm) no-repeat,
    linear-gradient(var(--os-c),var(--os-c)) left  bottom/ var(--os-arm)  var(--os-armh) no-repeat,
    linear-gradient(var(--os-c),var(--os-c)) right bottom/ var(--os-armw) var(--os-arm) no-repeat,
    linear-gradient(var(--os-c),var(--os-c)) right bottom/ var(--os-arm)  var(--os-armh) no-repeat;
}
/* 收起态只有左上短横，不铺四角（与参照物"角标只给一块板"的克制一致） */
.os-bubble[data-open=false]::after{content:none}
.os-bubble[data-open=false]::before{content:"";position:absolute;left:0;top:0;width:16px;height:3px;
  background:var(--os-brand);opacity:.9;pointer-events:none;z-index:7}
/* 头部竖纹：周期 5.33px、向右淡出，与参照物 .gridbg 同参。
   画在独立的 .os-tt::before 上，只覆盖标题那一行（26px），不压到副行文字；
   若直接给按钮上 mask，标题会被一起擦掉。 */
.os-bubble .os-tt{position:relative;isolation:isolate}
.os-bubble .os-tt::before{
  content:"";position:absolute;left:-9px;right:-9px;top:-9px;height:26px;z-index:-1;pointer-events:none;
  background-image:repeating-linear-gradient(90deg,
    color-mix(in srgb,var(--dsw-alias-label-primary) 34%,transparent) 0 1px,
    transparent 1px 5.33px);
  opacity:.30;
  -webkit-mask-image:linear-gradient(100deg,#000 0%,rgba(0,0,0,.5) 42%,transparent 82%);
  mask-image:linear-gradient(100deg,#000 0%,rgba(0,0,0,.5) 42%,transparent 82%)}
/* 标题前 3×14 品牌竖杠（参照物 .head .bar） */
.os-bubble .os-title{position:relative;font-size:12.5px;font-weight:500;line-height:1.25;letter-spacing:0}
.os-bubble .os-title::before{
  content:"";display:inline-block;width:3px;height:14px;margin-right:7px;
  background:var(--os-brand);vertical-align:-2px}
/* 副行 11/1.35 灰色（参照物 .row .s），不是斜体大字 */
.os-bubble .os-meta{margin-top:3px;font-size:11px;line-height:1.35;color:var(--dsw-alias-label-secondary);letter-spacing:0}
/* Keep the branded chip shape and let the result set its color. */
.os-bubble .os-chip{
  --os-chip-ink:var(--dsw-alias-state-warn-label);
  height:19px;padding:0 7px 0 6px;border:1px solid color-mix(in srgb,var(--os-chip-ink) 45%,transparent);
  border-radius:2px;font-size:11px;letter-spacing:0;color:var(--os-chip-ink);
  background:color-mix(in srgb,var(--os-chip-ink) 10%,transparent);position:relative;overflow:hidden}
.os-bubble .os-chip[data-tone=ok]{--os-chip-ink:color-mix(in srgb,var(--dsw-alias-state-success-primary) 76%,var(--dsw-alias-label-primary))}
.os-bubble .os-chip[data-tone=bad]{--os-chip-ink:var(--dsw-alias-state-error-primary)}
.os-bubble .os-chip:is([data-tone=run],[data-tone=neutral]){--os-chip-ink:var(--os-muted)}
.os-bubble .os-chip::before{
  content:"";position:absolute;inset:0;opacity:.30;pointer-events:none;
  background:repeating-linear-gradient(-45deg,
    color-mix(in srgb,var(--os-chip-ink) 45%,transparent) 0 1.5px,transparent 1.5px 6.5px);
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 60%);
  mask-image:linear-gradient(90deg,transparent,#000 60%)}
/* 进行中（参照物 .row[data-live=true]）：
   竖轨 2px，top/bottom 各留 9px（不是通高）；标题转品牌色；
   注意副行不染色 —— 参照物里染色的 .meta 是右侧时间戳，副行 .s 始终是灰的。 */
.os-bubble[data-status=running] .os-title::after{
  content:"";position:absolute;left:-9px;top:9px;bottom:9px;width:2px;background:var(--os-amber)}
.os-bubble[data-status=running] .os-title{color:var(--os-amber)}
.os-bubble[data-status=running] .os-progress>progress{
  width:82px;height:2px;border-radius:0;background:var(--os-segs) no-repeat 0 0/82px 100%;
  animation:os-seg-breathe 1.6s linear infinite}
.os-bubble[data-status=running] .os-progress>progress::-webkit-progress-bar{background:transparent}
.os-bubble[data-status=running] .os-progress>progress::-webkit-progress-value{background:transparent}
.os-bubble[data-status=running] .os-progress>progress::-moz-progress-bar{background:transparent}
@keyframes os-seg-breathe{0%,100%{opacity:.55}45%{opacity:1}}
/* 其余状态：中性灰 2px 细条 */
.os-bubble .os-progress>progress{height:2px;border-radius:0}
.os-bubble .os-progress>progress::-webkit-progress-value,
.os-bubble .os-progress>progress::-moz-progress-bar{
  border-radius:0;background:color-mix(in srgb,var(--dsw-alias-label-primary) 35%,transparent)}
.os-bubble .os-hit,.os-bubble .os-title,.os-bubble .os-meta,.os-bubble .os-chip{font-variant-numeric:tabular-nums}
/* 展开的详情区：1px 细线分区（参照物 .row+.row 的 inset 细线做法），不用圆角卡片 */
.os-bubble .os-detail{background:transparent;border-top:1px solid var(--os-line-soft);border-radius:0}
.os-bubble .os-raw code{font-family:Consolas,monospace;font-size:10px;letter-spacing:.04em}
.os-bubble .os-life{border-radius:0;height:1px;background:var(--os-brand)}

/* ⑬ 胶囊：对齐参照物 .capsule（design/20261122-悬浮窗-终末地/index.src.html:254）
   参照物实测：gap 9px、padding 0 9px 0 8px、radius var(--r)=4px、1px 边；
   模块标记 .sigil 是 24px 方框 + 1px 框线（不是圆角光晕块）；
   名称 12px/600/.06em；分隔线 1×12；状态 11px/.04em；
   三格数据点 2×7px、gap 2px、三色 #FFF100/#FF00FF/#03FFA3（参照物 .pips）。 */
.os-capsule{gap:9px;padding:0 9px 0 8px;border-radius:var(--os-radius)}
/* 晶石框：参照物 .sigil 是 1px 方框，去掉圆角与背后光晕 */
.os-capsule .os-crystal{border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);
  border-radius:0;padding:2px}
.os-capsule .os-crystal>.os-lamp{opacity:0}
.os-name{font-size:12px;font-weight:600;letter-spacing:.06em;line-height:1;color:var(--os-txt)}
.os-rule{width:1px;height:12px;margin:0;background:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent)}
.os-state{font-size:11px;letter-spacing:.04em;line-height:1;color:var(--os-muted);margin-right:0}
/* 三格数据点（参照物 .pips）：2×7 竖条、间距 2、三色 */
.os-pips{display:flex;gap:2px;flex:none;margin-left:1px}
.os-pips i{width:2px;height:7px;display:block;opacity:.9;background:var(--os-seg-1)}
.os-pips i:nth-child(2){background:var(--os-seg-2)}
.os-pips i:nth-child(3){background:var(--os-seg-3)}
/* 参照物胶囊底部那条 2px 品牌进度线（.cap-bar）贴边，不圆角 */

/* ⑭ 面板/卡片：把参照物 .panel 的那套装饰搬过来，用纯 CSS 复刻同一几何（公开源码树不得内联游戏美术素材）
   对应关系：.panel→.os-card、.head→.os-card-head、.sub→.os-follow、.row→.os-row
   素材出处见 assets-ledger.json；这里只换类名，几何与透明度照抄参照物。 */
.os-card{position:relative;border-radius:var(--os-radius);overflow:hidden;
  background:color-mix(in srgb,var(--os-card-bg) 94%,transparent);
  -webkit-backdrop-filter:blur(18px) saturate(.9);
  backdrop-filter:blur(18px) saturate(.9);
  box-shadow:0 18px 44px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.06)}
body:not([data-ds-dark-theme]) .os-card{
  box-shadow:0 14px 34px rgba(40,40,36,.28),inset 0 1px 0 rgba(255,255,255,.7)}

/* 四角角标：真实素材 corner-*.png，24×32，贴边 -1px（参照物 .panel .br） */
.os-card>.os-br{position:absolute;width:24px;height:32px;z-index:7;pointer-events:none;opacity:.9;
  background-repeat:no-repeat;background-size:100% 100%}
.os-card>.os-br.tl{left:-1px;top:-1px;border-top:4px solid var(--os-brand);border-left:4px solid var(--os-brand)}
.os-card>.os-br.tr{right:-1px;top:-1px;border-top:4px solid var(--os-brand);border-right:4px solid var(--os-brand)}
.os-card>.os-br.bl{left:-1px;bottom:-1px;border-bottom:4px solid var(--os-brand);border-left:4px solid var(--os-brand)}
.os-card>.os-br.br2{right:-1px;bottom:-1px;border-bottom:4px solid var(--os-brand);border-right:4px solid var(--os-brand)}
/* 浅色底上真实黄素材会和纸色糊在一起，压暗提饱和（参照物同做法） */
body:not([data-ds-dark-theme]) .os-card>.os-br{filter:brightness(.55) saturate(1.15)}

/* 头部竖纹：真实素材 grid-tex.png（16×56，实测竖线周期 5.33px），38px 高、向右淡出 */
.os-card>.os-gridbg{position:absolute;left:0;right:0;top:0;height:38px;z-index:0;pointer-events:none;
  background:repeating-linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-label-primary) 13%,transparent) 0 1px,transparent 1px 5.33px);opacity:.30;
  -webkit-mask-image:linear-gradient(100deg,#000 0%,rgba(0,0,0,.5) 42%,transparent 82%);
  mask-image:linear-gradient(100deg,#000 0%,rgba(0,0,0,.5) 42%,transparent 82%)}
body:not([data-ds-dark-theme]) .os-card>.os-gridbg{opacity:.14}

/* 右下角路径纹理：真实素材 route-tex.png，压在面板右下，不挡内容 */
.os-card>.os-route{position:absolute;right:-26px;bottom:-16px;width:274px;height:178px;z-index:0;
  pointer-events:none;opacity:.10;
  background:repeating-linear-gradient(115deg,color-mix(in srgb,var(--os-brand) 55%,transparent) 0 1.5px,transparent 1.5px 6.5px)}
body:not([data-ds-dark-theme]) .os-card>.os-route{opacity:.045}

/* 顶部 1px 品牌线：从中间向两侧展开（参照物 .rule） */
.os-card>.os-ruleline{position:absolute;left:12px;right:12px;top:0;height:1px;z-index:6;
  background:var(--os-brand);opacity:.85;transform-origin:center;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);
  mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}

/* 忙碌时从面板后透出的琥珀环：真实素材 ring-amber.png（取自 deco_parkour_ring_01） */
.os-card>.os-halo{position:absolute;left:-84px;top:-70px;width:276px;height:176px;z-index:0;
  pointer-events:none;opacity:.26;
  background:radial-gradient(closest-side,transparent 54%,color-mix(in srgb,var(--os-brand) 62%,transparent) 55% 57%,transparent 58%);
  -webkit-mask-image:linear-gradient(120deg,#000 10%,transparent 62%);
  mask-image:linear-gradient(120deg,#000 10%,transparent 62%)}
body:not([data-ds-dark-theme]) .os-card>.os-halo{filter:brightness(.5) saturate(1.1)}
.os-w:not([data-state=busy]) .os-card>.os-halo{display:none}

/* 头部：标题前 3×14 品牌竖杠 + 标题字重（参照物 .head） */
.os-card-head{position:relative;z-index:3}
.os-card-title{font-size:12.5px;font-weight:600;letter-spacing:.02em}
.os-card-title::before{content:"";display:inline-block;width:3px;height:14px;margin-right:7px;
  background:var(--os-brand);vertical-align:-2px}
/* 跟随行：11px 灰、字距 .04em（参照物 .sub） */
.os-follow{position:relative;z-index:3;font-size:11px;letter-spacing:.04em;
  color:var(--dsw-alias-label-secondary)}

/* 行：进行中左侧 2px 品牌竖轨（top/bottom 各 9px），标题转品牌色（参照物 .row[data-live=true]） */
.os-row{position:relative}
.os-row[data-status=running]::before{content:"";position:absolute;left:0;top:9px;bottom:9px;
  width:2px;background:var(--os-brand);pointer-events:none}
.os-row[data-status=running] .os-row-title{color:var(--os-brand)}

/* 脚：顶部 1px 细线分区（参照物 .foot） */
.os-foot{position:relative;z-index:3;border-top:1px solid var(--os-line-soft)}
`

    /**
     * A small draggable instrument: one lamp, bubbles for fresh actions, and a panel for the record.
     * It consumes a current-session source. It never fetches, executes tools, or persists activity bodies.
     */
    function clampFloat(x, y, width, height) {
      return { x: Math.max(12, Math.min(x, globalThis.innerWidth - width - 12)),
        y: Math.max(12, Math.min(y, globalThis.innerHeight - height - 12)) }
    }

    function stackPlacement(x, y, width, height) {
      const anchor = y ?? height - 152
      const above = Math.max(0, anchor - 20), below = Math.max(0, height - anchor - 56)
      return { side: above >= below ? 'above' : 'below', room: Math.max(40, above, below),
        align: x !== null && x < width / 2 ? 'start' : 'end' }
    }

    function paintMonitorStack(element, position, state) {
      const stack = element.firstElementChild
      if (!position) {
        element.removeAttribute('data-drag-side')
        element.removeAttribute('data-drag-align')
        stack?.style.removeProperty('--os-room')
        return
      }
      const { side, align, room } = stackPlacement(position.x, position.y, globalThis.innerWidth, globalThis.innerHeight)
      if (element.dataset.dragSide !== side) element.dataset.dragSide = side
      if (element.dataset.dragAlign !== align) element.dataset.dragAlign = align
      if (!stack?.childElementCount) return
      if (state.roomLimit === undefined) {
        state.roomLimit = Infinity
        // The compact card has a fixed height. Above its natural size the
        // scroll limit makes no visual difference, so leave layout alone.
        if (stack.childElementCount === 1 && stack.firstElementChild.matches('.os-card[data-view=compact]')) {
          const { paddingTop, paddingBottom } = globalThis.getComputedStyle(stack)
          state.roomLimit = Math.ceil(stack.firstElementChild.offsetHeight + parseFloat(paddingTop) + parseFloat(paddingBottom)) + 1
        }
      }
      const limit = `${Math.min(room, state.roomLimit)}px`
      if (stack.style.getPropertyValue('--os-room') !== limit) stack.style.setProperty('--os-room', limit)
    }

    // Keep pointer samples off the React/layout path. The committed position stays
    // underneath the preview until React has installed the final left/top.
    function useFloatDrag(root, enabled, commit, threshold = 0, paintStack) {
      const drag = React.useRef(null), pending = React.useRef(null)
      const clear = element => {
        element.style.removeProperty('translate')
        element.style.removeProperty('will-change')
        element.dataset.dragging = 'false'
        paintStack?.(element, null)
      }
      const release = state => {
        if (state.frame) globalThis.cancelAnimationFrame(state.frame)
        try { if (state.handle.hasPointerCapture?.(state.id)) state.handle.releasePointerCapture(state.id) } catch {}
      }
      const cancel = () => {
        const state = drag.current
        drag.current = null
        if (state) { release(state); if (state.moved) clear(state.element) }
        if (pending.current) { clear(pending.current); pending.current = null }
      }
      React.useLayoutEffect(() => {
        if (pending.current) { clear(pending.current); pending.current = null }
        const state = drag.current
        if (state?.moved && paintStack) {
          state.roomLimit = undefined
          if (state.position) paintStack(state.element, state.position, state)
        }
      })
      React.useLayoutEffect(() => cancel, [enabled])
      const position = state => clampFloat(state.x, state.y, state.width, state.height)
      const frame = state => {
        state.frame = 0
        const next = state.position = position(state)
        const dx = next.x - state.left, dy = next.y - state.top
        if (state.dx !== dx || state.dy !== dy) {
          state.element.style.translate = `${dx}px ${dy}px`
          state.dx = dx
          state.dy = dy
        }
        paintStack?.(state.element, next, state)
      }
      const schedule = state => { if (!state.frame) state.frame = globalThis.requestAnimationFrame(() => frame(state)) }
      const sample = (state, event) => {
        state.x = state.originX + event.clientX - state.startX
        state.y = state.originY + event.clientY - state.startY
      }
      return {
        start(event) {
          const element = root.current
          if (event.button !== 0 || !event.isPrimary || !element || drag.current) return false
          const rect = element.getBoundingClientRect()
          drag.current = { element, handle: event.currentTarget, id: event.pointerId, startX: event.clientX,
            startY: event.clientY, originX: rect.left, originY: rect.top, left: rect.left, top: rect.top,
            width: rect.width, height: rect.height, dx: 0, dy: 0, moved: false, frame: 0 }
          try { event.currentTarget.setPointerCapture(event.pointerId) } catch {}
          return true
        },
        move(event) {
          const state = drag.current
          if (!state || state.id !== event.pointerId) return
          if (!state.moved) {
            const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY)
            if (!distance || distance < threshold) return
            state.moved = true
            state.element.dataset.dragging = 'true'
            state.element.style.willChange = 'translate'
          }
          event.preventDefault()
          sample(state, event)
          schedule(state)
        },
        end(event) {
          const state = drag.current
          if (!state || state.id !== event.pointerId) return false
          drag.current = null
          release(state)
          if (!state.moved) return false
          if (event.type === 'pointerup') sample(state, event)
          pending.current = state.element
          if (!commit(position(state))) { clear(state.element); pending.current = null }
          return true
        },
        remeasure() {
          const state = drag.current
          if (!state) return false
          const rect = state.element.getBoundingClientRect()
          state.left = rect.left - state.dx
          state.top = rect.top - state.dy
          state.width = rect.width
          state.height = rect.height
          state.roomLimit = undefined
          if (state.moved) schedule(state)
          return true
        },
        cancel,
      }
    }

    function ActivityMonitor({ activitySource, storageKey = 'origin-stone-monitor-v3' }) {
      const [architectureOpen, toggleArchitecture] = useArchitectureEnabled()
      const STATUS = { running: '进行中', succeeded: '已完成', failed: '未完成', cancelled: '已取消', unknown: '待核对' }
      // Plain-language copy for people who build by feel: no jargon that needs a manual.
      const VERBS = {
        memory: '把记忆整理了一遍', capture: '把内容存下来了', extract: '整理出几条草稿理解', propose: '记下一条待确认的理解', recall: '翻出了旧记忆',
        context: '翻了翻旧记忆', delivery: '把回答和依据对了一遍', task: '更新了待办进度', approve: '确认了一条理解',
        revise: '改了一条记录', retract: '收回了一条记录', erase: '删了一条记录', checkpoint: '存了一个存档点',
        restore: '接上了上次的存档', rules: '整理了提炼规则', experiment: '跑了一次对照实验', scope: '调整了共享范围',
        settings: '改了设置', retention: '清理了过期记录', recover: '修复了记录视图', export: '导出了资料',
        usage: '记下了用量', correct: '修正了原始内容', replay: '重放了一个隔离案例', outcome: '记下了方法结果',
        evaluation: '记下了评测结果', associate: '找到几条可能相关的旧记忆', model: '请小模型帮了个忙', compress: '压缩了旧聊天',
      }
      const ICONS = {
        compress: ['M8 2.4v3.4M6.3 4.2 8 5.9l1.7-1.7M8 13.6v-3.4M6.3 11.8 8 10.1l1.7 1.7M2.4 8h11.2'],
        memory: ['M4.3 2.6h7.4v10.8L8 10.2l-3.7 3.2z'],
        save: ['M8 2.2v7M5.2 6.4 8 9.2l2.8-2.8M2.8 11.6v1.9h10.4v-1.9'],
        task: ['M3 4.6h1.5M6.4 4.6H13M3 8h1.5M6.4 8H13M3 11.4h1.5M6.4 11.4H13'],
        verify: ['M8 2.4 13 4.2v4c0 2.9-2.2 4.8-5 5.5-2.8-.7-5-2.6-5-5.5v-4z', 'M5.7 7.9 7.4 9.6l3-3'],
        alert: ['M8 2.7 14.2 13.3H1.8z', 'M8 6.4v3.2', 'M8 11.2h.01'],
        ring: ['M8 2.4a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2z', 'M8 5.9v4.2'],
        spark: ['M8 2.5 9.6 6.1l3.8.5-2.8 2.7.7 3.8L8 11.2l-3.3 1.9.7-3.8L2.6 6.6l3.8-.5z'],
      }
      function Icon({ name, size = 15 }) {
        return h('span', { className: 'os-ico', 'aria-hidden': 'true' },
          h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' },
            ...(ICONS[name] || ICONS.spark).map((d, index) => h('path', { key: index, d }))))
      }
      function Chevron() {
        return h('svg', { className: 'os-chev', viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
          h('path', { d: 'M2.5 4.5 6 8l3.5-3.5' }))
      }
      function Caret() {
        return h('svg', { className: 'os-caret', viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
          h('path', { d: 'M2.5 8.5 6 5l3.5 3.5' }))
      }
      // The crystal is the only coloured pixel in the capsule; the halo behind it
      // carries the lamp state so the dot itself can disappear into the glow.
      function Crystal({ variant = 'capsule', lamp }) {
        const head = variant === 'head'
        return h('span', { className: 'os-crystal', 'aria-hidden': 'true' },
          h('span', { className: 'os-lamp', 'data-lamp': lamp }),
          /* 源石标记：不用游戏里的 icon_parkour_goal——技术库 SKILL.md 明令不得使用游戏图标。
             按本产品自身的语言画：四角角标 + 内框 + 中心实心块，与面板四角角标、
             chip 描边、三格数据点同一套几何。全部 currentColor，明暗主题与四种状态由 CSS 决定。 */
          h('svg', { width: head ? 18 : 15, height: head ? 18 : 15, viewBox: '0 0 24 24', fill: 'none' },
            h('path', { d: 'M1 7V1h6', stroke: 'currentColor', strokeWidth: '1.7' }),
            h('path', { d: 'M23 7V1h-6', stroke: 'currentColor', strokeWidth: '1.7' }),
            h('path', { d: 'M1 17v6h6', stroke: 'currentColor', strokeWidth: '1.7' }),
            h('path', { d: 'M23 17v6h-6', stroke: 'currentColor', strokeWidth: '1.7' }),
            h('rect', { x: '6.5', y: '6.5', width: '11', height: '11', stroke: 'currentColor',
              strokeWidth: '1.1', opacity: '.5' }),
            h('rect', { x: '10.3', y: '10.3', width: '3.4', height: '3.4', fill: 'currentColor' })),
          h('span', { className: 'os-glint' }))
      }
      const text = (value, limit = 500) => typeof value === 'string' ? value.slice(0, limit) : ''
      const finite = value => typeof value === 'number' && Number.isFinite(value)
      const clampDwell = value => finite(value) && value >= 0 ? Math.min(20000, Math.round(value / 100) * 100) : 6000
      const num = value => typeof value === 'number' ? value.toLocaleString('zh-CN') : '未知'
      const readPreferences = () => {
        const defaults = { enabled: true, bubbles: true, dwell: 6000, x: null, y: null }
        try {
          const saved = JSON.parse(globalThis.localStorage?.getItem(storageKey) || 'null')
          if (saved && saved.version === 3) return { enabled: saved.enabled !== false, bubbles: saved.bubbles !== false,
            dwell: clampDwell(saved.dwell),
            x: finite(saved.x) ? saved.x : null, y: finite(saved.y) ? saved.y : null }
          // v1/v2 stored the growing panel's top-left, not the capsule anchor.
          // Recover visibility once while retaining notification and dwell preferences.
          const legacy = JSON.parse(globalThis.localStorage?.getItem('origin-stone-monitor-v2') || globalThis.localStorage?.getItem('origin-stone-monitor-v1') || 'null')
          if (legacy && [1, 2].includes(legacy.version)) return { ...defaults,
            bubbles: legacy.bubbles !== false && legacy.toasts !== false,
            dwell: clampDwell(legacy.dwell) }
          return defaults
        } catch { return defaults }
      }
      const readSnapshot = () => {
        try { const value = activitySource?.getSnapshot?.(); return value && typeof value === 'object' ? value : { available: false, events: [] } }
        catch { return { available: false, events: [] } }
      }
      const [preferences, setPreferences] = React.useState(readPreferences)
      const [snapshot, setSnapshot] = React.useState(readSnapshot)
      const [bubbles, setBubbles] = React.useState([])
      const [history, setHistory] = React.useState([])
      const [announcement, setAnnouncement] = React.useState({ key: 0, text: '' })
      const [open, setOpen] = React.useState(false)
      const [viewport, setViewport] = React.useState(() => ({ width: globalThis.innerWidth, height: globalThis.innerHeight }))
      const [expanded, setExpanded] = React.useState('')
      const [view, setView] = React.useState('compact')
      const [anim, setAnim] = React.useState(null)
      const [seq, setSeq] = React.useState(0)
      const animTimer = React.useRef(null)
      const animToken = React.useRef(0)
      const revealOpen = React.useRef(null)
      const [readAs, setReadAs] = React.useState({})
      const [hovering, setHovering] = React.useState(false)
      const [focused, setFocused] = React.useState(false)
      const [storageIssue, setStorageIssue] = React.useState(false)
      const root = React.useRef(null)
      const capsule = React.useRef(null)
      const suppress = React.useRef(false)
      const pauseStarted = React.useRef(null)
      const known = React.useRef(new Map())
      const lastSession = React.useRef(null)
      const initialized = React.useRef(false)
      const sequence = React.useRef(0)
      const bubbleSeq = React.useRef(0)
      const accessibilityId = React.useId()
      const sessionId = text(snapshot.sessionId, 250)
      const available = snapshot.available === true && Boolean(sessionId)
      const connection = snapshot.connection ?? (available ? 'live' : sessionId ? 'loading' : 'no-session')
      const freshActivity = connection === 'live'
      const updatePreference = patch => setPreferences(previous => ({ ...previous, ...patch }))
      const paused = hovering || focused || open
      React.useLayoutEffect(() => { if (open && preferences.enabled) capsule.current?.focus() }, [open, preferences.enabled])
      const normalise = value => {
        if (!value || typeof value !== 'object' || !text(value.id, 250)) return null
        const metrics = Array.isArray(value.metrics) ? value.metrics.slice(0, 12).flatMap(item => {
          if (!item || !text(item.label, 80)) return []
          return [{ label: text(item.label, 80), value: finite(item.value) ? item.value : null, unit: text(item.unit, 32) }]
        }) : []
        return { id: text(value.id, 250), at: typeof value.at === 'string' || finite(value.at) ? value.at : null,
          status: Object.hasOwn(STATUS, value.status) ? value.status : 'unknown', action: text(value.action, 80),
          label: text(value.label, 160), destination: text(value.destination, 500),
          count: finite(value.count) && value.count >= 0 ? value.count : null, unit: text(value.unit, 32),
          detail: text(value.detail, 1200), technical: text(value.technical, 90), phase: text(value.phase, 80), cause: text(value.cause, 90), metrics,
          progress: value.progress && ['prepare','summary','validate','commit','complete'].includes(value.progress.stage)
            && Number.isSafeInteger(value.progress.completed) && Number.isSafeInteger(value.progress.total)
            && value.progress.completed >= 0 && value.progress.total >= value.progress.completed && value.progress.total <= 10000
            ? { stage: value.progress.stage, completed: value.progress.completed, total: value.progress.total } : null }
      }
      const metric = (event, label) => {
        const hit = event.metrics.find(item => item.label === label)
        return hit && hit.value !== null ? hit.value : null
      }
      const metricText = event => event.metrics.length
        ? event.metrics.map(item => `${item.label} ${item.value === null ? '未知' : num(item.value)}${item.unit ? ` ${item.unit}` : ''}`).join(' · ')
        : event.count === null ? '数量没报告' : `${num(event.count)}${event.unit ? ` ${event.unit}` : ''}`
      // Bubble copy never repeats storage-layer metric names: “留原话 / 概括” reads as what happened.
      const plainLabel = { '覆盖原文': '旧消息', '外置片段': '留原话', '摘要片段': '概括', '参考记录': '旧记忆',
        '估计参考用量': '参考量', '核查主张': '说法', '依据不足或冲突': '没找到依据', '任务步骤': '步骤',
        '回读估计': '读回', '输入字节': '输入', '原文': '原文', '候选': '候选', '已提供记录': '已提供', '关联候选': '相关线索' }
      const plainMetricText = event => event.metrics.length
        ? event.metrics.map(item => `${plainLabel[item.label] || item.label} ${item.value === null ? '未知' : num(item.value)}${item.unit ? ` ${item.unit}` : ''}`).join(' · ')
        : event.count === null ? '数量没报告' : `${num(event.count)}${event.unit ? ` ${event.unit}` : ''}`
      const isCompression = event => event.action === 'compress' || event.detail === 'context-compressed'
        || event.action === 'checkpoint' && ['覆盖原文', '外置片段', '摘要片段'].some(label => metric(event, label) !== null)
      const queued = event => ['CONTEXT_RELIABILITY_PENDING', 'CONTEXT_PREPARING'].includes(event?.technical)
        || event?.detail === '自动维护预算暂不足，等待下一预算窗口。'
      const neutral = event => ['RECALL_STALE', 'CONTEXT_NO_NET_SHRINK'].includes(event?.technical)
      const iconFor = event => queued(event) ? 'compress'
        : event.status === 'failed' || event.status === 'unknown' && !neutral(event) ? 'alert'
        : isCompression(event) ? 'compress'
        : ['context', 'recall', 'associate'].includes(event.action) ? 'memory'
        : ['delivery', 'approve', 'evaluation'].includes(event.action) ? 'verify'
        : event.action === 'task' ? 'task'
        : ['capture', 'checkpoint', 'restore', 'propose', 'extract', 'correct', 'revise', 'retention', 'recover'].includes(event.action) ? 'save'
        : 'spark'
      const needsReview = event => event.action === 'delivery' && (event.technical === 'ALIGNMENT_REQUIRES_REVIEW'
        || event.status === 'failed' && metric(event, '核查主张') !== null && metric(event, '依据不足或冲突') > 0)
      const intentOf = event => ({ delivery: '核对回答的依据', context: '翻旧记忆', capture: '把内容存下来', capture_processing: '整理已经存好的原文',
        checkpoint: '存一个存档点', restore: '接上上次的存档', recall: '翻出旧记忆', task: '更新待办进度',
        memory: '整理记忆', extract: '整理可以记住的东西', propose: '记下一条新理解', model: '请小模型帮忙', approve: '确认一条理解',
        revise: '改一条记录', retract: '收回一条记录', erase: '删一条记录', settings: '改设置', compress: '压缩旧聊天' })[event.action] || event.label || '做一件事'
      const optionalPhase = event => ({
        'optional-system-prompt': '记忆指引加载', 'optional-stopping': '交付收尾', 'memory-schedule': '记忆整理排程',
        capture: '原文存档', 'capture-oversize': '大段原文存档', 'capture-processing': '已存原文整理',
        'automatic-context': '自动压缩', 'goal-handoff': '目标接续', 'recall-restore': '会话恢复',
        'context-accounting': '用量记录', 'work-mode-semantic': '工作模式识别',
        'recall-input-budget': '自动召回', 'recall-critical-budget': '自动召回', 'recall-slow': '自动召回',
        'recall-worker': '自动召回', 'curated-recall': '藏忆阁召回', recall: '自动召回', 'recall-usage': '召回使用记录',
        'context-guidance': '上下文指引', 'request-projection-estimate': '请求大小估算', 'memory-read-demand': '原文回读记录',
        'bounded-tools': '工具原文整理', 'context-fold': '上下文折叠', 'request-budget-observation': '请求预算检查',
        'context-activity': '上下文动态记录', 'curation-fingerprint': '藏忆阁指纹索引', 'curation-backfill': '藏忆阁回填',
      })[event.phase]
      const reasonOf = event => ({ TIMEOUT: '等太久，没等到结果', INVALID_RESPONSE: '返回的内容格式不对，没法用',
        OUTPUT_LIMIT: '内容太长被截断了，结果不完整', CONTEXT_WINDOW_EXCEEDED: '内容太多，超过模型一次能读的量',
        DELIVERY_PARTIAL: '还有片段未核查',
        CONTEXT_RELIABILITY_LIMIT: '历史记录：当时超过整理水位而暂停',
        CONTEXT_RELIABILITY_PENDING: '已超过整理水位，将在下一安全步骤优先压缩，任务继续',
        OPTIONAL_PLUGIN_FAILURE: '源石辅助功能暂不可用，主任务继续；无需重跑已完成操作',
        FORBIDDEN: '这块范围没给权限', NOT_FOUND: '要找的东西暂时不在', VERSION_CONFLICT: '原文变了，得重新读一遍',
        OPERATION_FAILED: '没做完，也没说具体原因', ABORT_ERR: '这次被取消了' })[event.cause || event.technical] || '没说具体原因，可在“原版”里看原始记录'
      const optionalReason = event => ({
        'capture-oversize': '原文超过存档大小上限，应从宿主日志回读。',
        'recall-input-budget': '本轮输入较大且测量不完整，暂不加入额外记忆。',
        'recall-critical-budget': '本轮请求放不下额外记忆，原任务继续。',
        'recall-slow': '自动召回超时，暂用已有上下文继续。',
        'recall-worker': '记忆检索出错，本轮没加新参考。',
        'bounded-tools': '部分工具结果未能缩短，保留原文。',
      })[event.phase] || (event.detail && event.detail !== '源石辅助功能暂不可用，主任务继续；无需重跑已完成操作。'
        ? event.detail : optionalPhase(event) && !event.cause ? '本次未完成，主任务继续。' : reasonOf(event))
      const copy = event => {
        if(event.technical==='CONTEXT_RELIABILITY_PENDING') return {
          title:event.count > 0 ? `已压缩 ${num(event.count)} 次，仍待整理` : '压缩已排队，任务继续',meta:reasonOf(event)}
        if(event.technical==='CONTEXT_RELIABILITY_READY') return {title:'已回到整理水位',meta:'本轮请求已低于整理水位'}
        if(event.technical==='RECALL_STALE') return {title:'本轮未采用旧召回结果',meta:event.detail}
        if(event.technical==='OPTIONAL_PLUGIN_FAILURE') return {
          title:optionalPhase(event) ? `${optionalPhase(event)}${event.cause === 'TIMEOUT' ? '超时' : '未完成'}` : '源石已降级，任务继续',
          meta:optionalReason(event)}
        if (event.action === 'delivery' && event.detail === '自动核查未完成') return {
          title: '回答已保留，自动核查未完成',
          meta: [reasonOf(event), event.metrics.length ? plainMetricText(event) : ''].filter(Boolean).join(' · '),
        }
        if (event.action === 'capture_processing') return { title: event.technical === 'CAPTURE_SOURCE_CHANGED' ? '来源变了，相关整理已停止' : '原文已保存，整理还在补做', meta: event.detail }
        if (event.status === 'running') {
          if (isCompression(event)) return { title: '正在压缩旧聊天', meta: '完成后继续主任务 · 原文保留' }
          return { title: `正在${intentOf(event)}`, meta: '还没出结果' }
        }
        if (needsReview(event)) return { title: '有几处需要你看一眼', meta: plainMetricText(event) }
        if (event.status === 'failed') return { title: `没做成：${intentOf(event)}`, meta: reasonOf(event) }
        if (event.status === 'cancelled') return { title: `没继续：${intentOf(event)}`, meta: '已经做完的部分不会撤销' }
        if (event.status === 'unknown' && event.detail === '自动维护预算暂不足，等待下一预算窗口。') return { title: '自动维护在排队等预算', meta: event.detail }
        if (event.status === 'unknown' && event.technical === 'CONTEXT_NO_NET_SHRINK') return { title: '这次不用压缩', meta: '收完没比原文短，先原样留着' }
        if (event.status === 'unknown' && event.technical === 'CONTEXT_PREPARING') return { title: '旧聊天收了一半，还没打包完', meta: '下一步接着来，原文都还在' }
        if (event.status === 'unknown') return { title: `${intentOf(event)}，结果还不确定`, meta: `还没确认 · ${plainMetricText(event)}` }

        const records = metric(event, '覆盖原文')
        const external = metric(event, '外置片段')
        const segments = metric(event, '摘要片段')
        const references = metric(event, '参考记录')
        const tokens = metric(event, '估计参考用量')
        const readTokens = metric(event, '回读估计')
        const claims = metric(event, '核查主张')
        const gaps = metric(event, '依据不足或冲突')
        if (isCompression(event)) {
          const parts = [external !== null ? `留了 ${num(external)} 段原话` : '', segments !== null ? `概括了 ${num(segments)} 段` : ''].filter(Boolean)
          return { title: records !== null ? `把 ${num(records)} 条旧聊天收起来了` : '把旧聊天收起来了',
            meta: parts.length ? parts.join(' · ') : '原话都留着，要用能翻回来' }
        }
        if (event.action === 'context') {
          if (event.detail === 'context-block-read') return { title: '翻看了压缩包里的一段原话', meta: readTokens !== null ? `读了约 ${num(readTokens)} token` : '按块读回原文' }
          if (references !== null) return references > 0
            ? { title: `找到 ${num(references)} 条可能用得上的旧记忆`, meta: `用不用得上要看模型那边${tokens !== null ? ` · 约 ${num(tokens)} token` : ''}` }
            : { title: '这轮没找到可用的旧记忆', meta: '回答不靠以前的内容' }
          return { title: '翻了翻这轮的旧记忆', meta: plainMetricText(event) }
        }
        if (event.action === 'delivery' && claims !== null) {
          return { title: '把回答和依据对了一遍',
            meta: `查了 ${num(claims)} 条说法${gaps !== null && gaps > 0 ? ` · ${num(gaps)} 条没找到依据` : gaps === 0 ? ' · 每条都找到了依据' : ''}` }
        }
        if (event.action === 'delivery' && event.technical === 'ALIGNMENT_CHECKED') return { title: '回答核查已完成', meta: '已核对回答与已选依据' }
        if (event.action === 'capture') return { title: '把内容存下来了',
          meta: event.count !== null ? `新增 ${num(event.count)}${event.unit ? ` ${event.unit}` : ' 条'}` : plainMetricText(event) }
        if (event.action === 'task') {
          const steps = metric(event, '任务步骤')
          return { title: '更新了待办进度', meta: steps !== null ? `${num(steps)} 个步骤` : plainMetricText(event) }
        }
        if (event.action === 'checkpoint') return { title: '存了一个存档点', meta: plainMetricText(event) }
        if (event.action === 'restore') return { title: '接上了上次的存档',
          meta: event.count !== null ? `带回 ${num(event.count)}${event.unit ? ` ${event.unit}` : ' 条'}` : plainMetricText(event) }
        if (event.action === 'settings') return { title: '改了设置', meta: event.detail || '新设置从下一步开始生效' }
        if (event.action === 'associate') return { title: '找到几条可能相关的旧记忆',
          meta: event.count !== null ? `${num(event.count)} 条线索 · 还得再确认` : '线索还没被当成依据' }
        if (event.action === 'retention') return { title: '清理了过期记录', meta: event.count !== null ? `涉及 ${num(event.count)} 条` : plainMetricText(event) }
        if (event.action === 'propose' || event.action === 'extract') return { title: '记下一条还需要你确认的理解', meta: event.label || '你点头之后才算数' }
        return { title: VERBS[event.action] || '做了一件事', meta: plainMetricText(event) }
      }
      const explain = event => {
        const records = metric(event, '覆盖原文')
        const references = metric(event, '参考记录')
        const claims = metric(event, '核查主张')
        if (event.status === 'running') return isCompression(event)
          ? '正在把较早的聊天整理好；这批压缩校验并保存完成后，主任务会接着执行。原文保留，主动取消会停止本次等待。'
          : '这件事还在做，暂时没有结果，做完这里会自动更新。'
        if (event.action === 'capture_processing') return event.detail
        if (event.technical === 'OPTIONAL_PLUGIN_FAILURE') return optionalReason(event)
        if (event.technical === 'CONTEXT_RELIABILITY_PENDING') return reasonOf(event)
        if (event.technical === 'CONTEXT_RELIABILITY_READY' || event.technical === 'RECALL_STALE') return copy(event).meta
        if (event.action === 'delivery' && event.detail === '自动核查未完成') return `回答已保留。${reasonOf(event)}。未核查的结论仍需回读依据。`
        if (needsReview(event)) return '核对做完了，但有几处说法没找到依据，或者和手上的内容对不上，标出来给你看。这不代表这一步失败，也不代表内容一定对，看到标出的地方再决定。'
        if (event.status === 'failed') return `没做成。${reasonOf(event)}。之前已经存下的内容是什么状态，可以在“原版”里核对。`
        if (event.status === 'cancelled') return '这次没有继续做。注意：取消不会撤销之前已经完成的部分。'
        if (event.status === 'unknown' && event.technical === 'CONTEXT_NO_NET_SHRINK') return '算了一下：打包之后并不比原文短，所以这次没动。原文一个字都没少。'
        if (event.status === 'unknown' && event.technical === 'CONTEXT_PREPARING') return '压缩是分段做的，已经完成了一部分。下次继续时原文还在，能按块翻回来。'
        if (event.status === 'unknown') return '没拿到明确结果，先记成“不确定”。等下次有真实结果再更新，源石不替你猜。'
        if (isCompression(event)) return `这段聊天里较早的${records !== null ? ` ${num(records)} 条` : '一批'}消息已经收起来了。原话没删，需要时能按块翻回来；接着聊不受影响。`
        if (event.action === 'context') {
          if (event.detail === 'context-block-read') return '只是翻开了压缩包里的一段原话用来核对，不是重新聊一遍。token 是模型算长度的单位，一个汉字大约算一个多。'
          if (references !== null) return references > 0
            ? `挑出了 ${num(references)} 条可能有用的旧记忆。挑出来不等于模型已经用上，到底用没有，由这一步的实际请求决定。`
            : '这轮没有找到相关的旧记忆，回答不依赖以前的内容。'
        }
        if (event.action === 'delivery' && claims !== null) return '把回答里的说法和手上的依据对了一遍，对不上的会单独标出来，方便你自己再看一眼。'
        if (event.action === 'capture') return '刚刚发生的内容已经存好了，之后能按原话查回来。'
        if (event.action === 'task') return '目标、步骤和进度都更新了，下次接着做能看到做到哪一步。'
        if (event.action === 'checkpoint') return '当前的工作状态存成了一个存档点，需要时可以回到这里接着做。'
        if (event.action === 'settings') return '设置改了。它只影响之后的行为，已经保存的记录不会动。'
        return '结果和数量都按实际报告记录，没有报告的部分就留空，不替你猜。'
      }
      const chipOf = event => queued(event) ? {text:'排队中',tone:'neutral'}
        : neutral(event) ? {text:'已保留',tone:'neutral'}
        : event.technical === 'OPTIONAL_PLUGIN_FAILURE' ? {text:'已降级',tone:'warn'}
        : event.action === 'delivery' && event.detail === '自动核查未完成' ? {text:'未查完',tone:'warn'}
        : event.action === 'capture_processing' ? { text: event.technical === 'CAPTURE_SOURCE_CHANGED' ? '来源已变' : '待补做', tone: 'warn' } : needsReview(event) ? { text: '要你确认', tone: 'warn' } : event.status === 'running' ? { text: '进行中', tone: 'run' }
        : event.status === 'failed' ? { text: '没做成', tone: 'bad' }
        : event.status === 'unknown' ? { text: '不确定', tone: 'warn' }
        : event.status === 'cancelled' ? { text: '取消了', tone: 'neutral' }
        : event.status === 'succeeded' && ['capture','compress','delivery','recall'].includes(event.action)
          ? { text: '已完成', tone: 'ok' }
        : null
      const chipView = event => {
        const chip = chipOf(event)
        return chip ? h('span', { className: 'os-chip', 'data-tone': chip.tone }, chip.text) : null
      }
      const timeText = at => {
        if (at === null) return '时间未报告'
        const date = new Date(at)
        return Number.isFinite(date.getTime()) ? date.toLocaleString() : '时间未报告'
      }
      const agoText = at => {
        if (at === null) return '时间未知'
        const date = new Date(at)
        if (!Number.isFinite(date.getTime())) return '时间未知'
        const seconds = Math.max(0, (Date.now() - date.getTime()) / 1000)
        if (seconds < 45) return '刚刚'
        if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟前`
        if (seconds < 86400) return `${Math.round(seconds / 3600)} 小时前`
        return `${date.getMonth() + 1} 月 ${date.getDate()} 日`
      }
      const detailView = (event, key) => {
        const mode = readAs[key] || 'plain'
        const facts = event.metrics.length
          ? h('p', { className: 'os-facts' }, ...event.metrics.map((item, index) => h('span', { key: index },
            `${plainLabel[item.label] || item.label} ${item.value === null ? '未知' : num(item.value)}${item.unit ? ` ${item.unit}` : ''}`)))
          : null
        const plain = h(React.Fragment, {}, h('p', { className: 'os-plain' }, explain(event)), facts)
        const raw = h('dl', { className: 'os-raw' },
          h('dt', {}, '动作'), h('dd', {}, h('code', {}, event.action || '未报告')),
          h('dt', {}, '状态'), h('dd', {}, `${needsReview(event) ? '核对完了，有几处要你看' : STATUS[event.status]}${event.label ? ` · ${event.label}` : ''}`),
          h('dt', {}, '去向'), h('dd', {}, event.destination || '未报告'),
          h('dt', {}, '数量'), h('dd', {}, event.count === null ? '没报告' : `${num(event.count)}${event.unit ? ` ${event.unit}` : ''}`),
          h('dt', {}, '详情'), h('dd', {}, event.detail || '未报告'),
          h('dt', {}, '活动编号'), h('dd', {}, h('code', {}, event.id)),
          h('dt', {}, '会话'), h('dd', {}, sessionId || '未确定'),
          h('dt', {}, '时间'), h('dd', {}, timeText(event.at)),
          event.phase ? h('dt', {}, '环节') : null,
          event.phase ? h('dd', {}, h('code', {}, event.phase)) : null,
          event.cause ? h('dt', {}, '原因码') : null,
          event.cause ? h('dd', {}, h('code', {}, event.cause)) : null,
          event.technical ? h('dt', {}, '技术码') : null,
          event.technical ? h('dd', {}, h('code', {}, event.technical)) : null)
        return h('div', { className: 'os-detail' },
          h('div', { className: 'os-switch', role: 'group', 'aria-label': '说明方式' },
            h('button', { type: 'button', 'aria-pressed': mode === 'plain', onClick: () => setReadAs(previous => ({ ...previous, [key]: 'plain' })) }, '白话版'),
            h('button', { type: 'button', 'aria-pressed': mode === 'raw', onClick: () => setReadAs(previous => ({ ...previous, [key]: 'raw' })) }, '原版')),
          mode === 'plain' ? plain : raw)
      }
      const progressView = event => {
        const progress = isCompression(event) && event.progress
        if (!progress) return null
        const segments = Math.max(0, progress.total - 2)
        const stageText = ({prepare:'正在整理原文',summary:`摘要已完成 ${Math.min(progress.completed,segments)} / ${segments} 段`,
          validate:'摘要已完成，正在校验',commit:'正在保存压缩结果',complete:'压缩已完成'})[progress.stage]
        const label = event.status === 'failed' ? `${stageText} · 本次失败，已完成进度保留`
          : event.status === 'cancelled' ? `${stageText} · 已取消` : stageText
        return h('span',{className:'os-progress','data-progress-status':event.status},
          h('progress',{'aria-label':'压缩进度','aria-valuetext':label,max:progress.total || 1,
            ...(progress.total ? {value:progress.completed} : {})}),h('span',{},label))
      }
      const bubbleView = item => {
        const event = item.event
        const card = copy(event)
        const key = `b:${event.id}`
        const isOpen = expanded === key
        return h('li', { key: `${event.id}:${item.seq}`, className: 'os-bubble', 'data-leaving': item.phase === 'leaving', 'data-open': isOpen,
          'data-status': event.status, 'data-action': event.action },
          h('button', { type: 'button', className: 'os-hit', 'aria-expanded': isOpen,
            onClick: () => setExpanded(isOpen ? '' : key) },
            h(Icon, { name: iconFor(event) }),
            h('span', { className: 'os-tt' },
              h('span', { className: 'os-title' }, h('span', { className: 'os-event-title' }, card.title), chipView(event)),
              h('span', { className: 'os-meta' }, card.meta)),
            h(Chevron)),
          progressView(event),
          isOpen ? detailView(event, key) : null,
          item.expiresAt === null ? null : h('span', { className: 'os-life', 'data-life': item.phase,
            style: { animationDuration: `${Math.max(600, item.expiresAt - item.seen)}ms` } }))
      }
      const rowView = event => {
        const card = copy(event)
        const key = `r:${event.id}`
        const isOpen = expanded === key
        return h('li', { key: event.id },
          h('button', { type: 'button', className: 'os-row', 'aria-expanded': isOpen,
            'data-status': event.status, 'data-action': event.action,
            onClick: () => setExpanded(isOpen ? '' : key) },
            h(Icon, { name: iconFor(event), size: 14 }),
            h('span', { className: 'os-row-main' },
              h('span', { className: 'os-row-top' },
                h('span', { className: 'os-row-title', title: card.title }, h('span', { className: 'os-event-title' }, card.title), chipView(event)),
                h('span', { className: 'os-row-time' }, agoText(event.at))),
              card.meta ? h('span', { className: 'os-row-meta' }, card.meta) : null,
              progressView(event),
              h('span', { className: 'os-row-bar', style: { '--w': `${Math.min(96, 42 + (event.metrics?.length || 0) * 12)}%` } })),
            h(Chevron)),
          isOpen ? h('div', { className: 'os-row-detail' }, detailView(event, key)) : null)
      }
      const followText = available && !freshActivity ? '显示上次收到的动态'
        : available
        ? `跟着：${text(snapshot.sessionTitle, 120) || '当前聊天'}`
        : sessionId ? '暂时读不到这个聊天的动态' : '还没打开聊天'
      const activeEvents = available ? (Array.isArray(snapshot.events) ? snapshot.events : []).map(normalise).filter(Boolean) : []
      const recent = activeEvents.slice().reverse().sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0))
      const latest = recent.find(event => !neutral(event)) || null
      const lastDelivery = recent.find(event => event.action === 'delivery' && event.status !== 'cancelled')
      const deliveryIncomplete = lastDelivery?.detail === '自动核查未完成'
      const pendingCapture = activeEvents.find(event => event.action === 'capture_processing')
      const working = activeEvents.some(event => event.status === 'running')
      const latestWarning = latest && !queued(latest) && !neutral(latest) && ['failed','unknown'].includes(latest.status)
      const lamp = !freshActivity || !available ? 'offline' : pendingCapture ? 'warn' : working ? 'busy'
        : deliveryIncomplete || latestWarning ? 'warn' : queued(latest) ? 'queue' : latest?.status === 'succeeded' ? 'ok' : 'idle'
      const lampText = lamp === 'offline' ? ({ paused:'动态已暂停',retrying:'刷新失败，正在重试','no-scope':'会话动态不可读','no-session':'未选中聊天',loading:'正在刷新' }[connection] ?? '正在刷新')
        : lamp === 'busy' ? '正在忙'
        : lamp === 'warn' ? (pendingCapture ? pendingCapture.technical === 'CAPTURE_SOURCE_CHANGED' ? '来源变化，整理已停' : '已保存，整理待补'
          : deliveryIncomplete && (!latestWarning || latest === lastDelivery) ? latest === lastDelivery ? '自动核查未完成' : '上次核查未完成'
          : latest.technical === 'OPTIONAL_PLUGIN_FAILURE' ? optionalPhase(latest) ? copy(latest).title : '功能降级，任务继续'
          : needsReview(latest) ? '有地方要你确认' : latest.status === 'failed' ? '上次没做成' : '上次结果不确定')
        : lamp === 'queue' ? '整理排队，任务继续'
        : lamp === 'ok' ? '最近操作成功' : latest ? '暂无活动' : '还没动静'
      React.useEffect(() => {
        let alive = true
        if (!preferences.enabled) { setSnapshot({ available:false, events:[] }); return () => { alive=false } }
        const sync = () => { if (alive) setSnapshot(readSnapshot()) }
        sync()
        let stop
        try { stop = activitySource?.subscribe?.(sync) } catch { setSnapshot({ available: false, events: [] }) }
        return () => { alive = false; if (typeof stop === 'function') stop() }
      }, [activitySource, preferences.enabled])
      React.useEffect(() => {
        const timer = setTimeout(() => {
          try {
            globalThis.localStorage?.setItem(storageKey, JSON.stringify({ version: 3, enabled: preferences.enabled,
              bubbles: preferences.bubbles, dwell: preferences.dwell, x: preferences.x, y: preferences.y }))
            setStorageIssue(false)
          } catch { setStorageIssue(true) }
        }, 250)
        timer?.unref?.()
        return () => clearTimeout(timer)
      }, [preferences, storageKey])
      React.useEffect(() => {
        const scopeChanged = lastSession.current !== sessionId
        if (scopeChanged || !available || !preferences.enabled) {
          known.current.clear()
          initialized.current = false
          lastSession.current = sessionId
          setBubbles([])
          setHistory([])
          setExpanded('')
          setAnnouncement({ key: ++sequence.current, text: '' })
        }
        if (!preferences.enabled) { pauseStarted.current = null; setHovering(false); setFocused(false); setOpen(false) }
        if (!available || !freshActivity || !preferences.enabled) return
        const byId = new Map()
        for (const value of (Array.isArray(snapshot.events) ? snapshot.events : []).slice(-100)) {
          const event = normalise(value)
          if (event) byId.set(event.id, event)
        }
        const events = [...byId.values()]
        setHistory(events.slice(-20).reverse())
        const updates = []
        const fresh = []
        for (const event of events) {
          const previous = known.current.get(event.id)
          const changed = !previous || previous.status !== event.status
          const notify = preferences.bubbles && (initialized.current ? changed : event.status === 'running')
          updates.push({ event, notify })
          if (notify) fresh.push(event)
          known.current.set(event.id, { status: event.status })
        }
        if (known.current.size > 300) {
          const currentIds = new Set(events.map(event => event.id))
          for (const id of known.current.keys()) {
            if (!currentIds.has(id)) known.current.delete(id)
            if (known.current.size <= 200) break
          }
        }
        initialized.current = true
        const now = Date.now()
        const dwellFor = status => preferences.dwell === 0 ? null
          : now + Math.round(preferences.dwell * (status === 'failed' ? 1.8 : status === 'unknown' ? 1.4 : 1))
        const liveIds = new Set(events.map(event => event.id))
        setBubbles(previous => {
          if (!preferences.bubbles) return []
          const next = new Map((scopeChanged ? [] : previous).map(item => [item.event.id, item]))
          for (const { event, notify } of updates) {
            if (notify) {
              next.delete(event.id)
              next.set(event.id, { event, phase: 'visible', seen: now, seq: ++bubbleSeq.current,
                expiresAt: event.status === 'running' ? null : dwellFor(event.status), removeAt: null })
            } else if (next.has(event.id)) next.set(event.id, { ...next.get(event.id), event })
          }
          const readyAt = events.findLastIndex(event => event.technical === 'CONTEXT_RELIABILITY_READY')
          const resolvedQueue = new Set(events.slice(0, Math.max(0, readyAt))
            .filter(event => event.technical === 'CONTEXT_RELIABILITY_PENDING').map(event => event.id))
          for (const [id, item] of next) {
            if (resolvedQueue.has(id) || (item.event.action === 'capture_processing' && !liveIds.has(id))) next.delete(id)
          }
          // A running bubble whose event left the snapshot window must not stay forever.
          if (preferences.dwell !== 0) {
            for (const [id, item] of next) {
              if (item.phase === 'visible' && item.expiresAt === null && !liveIds.has(id)) {
                next.set(id, { ...item, expiresAt: now + preferences.dwell })
              }
            }
          }
          return [...next.values()].slice(-3)
        })
        if (fresh.length) setAnnouncement({ key: ++sequence.current, text: `源石：${copy(fresh[fresh.length - 1]).title}。${copy(fresh[fresh.length - 1]).meta}` })
      }, [snapshot, sessionId, available, freshActivity, preferences.enabled, preferences.bubbles, preferences.dwell])
      React.useEffect(() => {
        if (paused) { pauseStarted.current ??= Date.now(); return }
        const elapsed = pauseStarted.current === null ? 0 : Date.now() - pauseStarted.current
        pauseStarted.current = null
        if (elapsed <= 0) return
        setBubbles(previous => previous.map(item => ({ ...item,
          expiresAt: item.expiresAt === null ? null : item.expiresAt + elapsed,
          removeAt: item.removeAt === null ? null : item.removeAt + elapsed })))
      }, [paused])
      // Dragging the dwell slider re-times bubbles that are already on screen.
      React.useEffect(() => {
        setBubbles(previous => previous.length === 0 ? previous : previous.map(item => {
          if (item.phase !== 'visible' || item.event.status === 'running') return item
          if (preferences.dwell === 0) return item.expiresAt === null ? item : { ...item, expiresAt: null }
          const span = Math.round(preferences.dwell * (item.event.status === 'failed' ? 1.8 : item.event.status === 'unknown' ? 1.4 : 1))
          return { ...item, expiresAt: item.seen + span }
        }))
      }, [preferences.dwell])
      React.useEffect(() => {
        if (paused || !bubbles.length || !preferences.enabled) return
        const deadlines = bubbles.map(item => item.phase === 'leaving' ? item.removeAt : item.expiresAt).filter(finite)
        if (!deadlines.length) return
        const timer = setTimeout(() => {
          const now = Date.now()
          setBubbles(previous => previous.flatMap(item => {
            if (item.phase === 'leaving' && item.removeAt <= now) return []
            if (item.phase !== 'leaving' && item.expiresAt !== null && item.expiresAt <= now) {
              return [{ ...item, phase: 'leaving', removeAt: now + 380 }]
            }
            return [item]
          }))
        }, Math.max(0, Math.min(...deadlines) - Date.now()))
        timer?.unref?.()
        return () => clearTimeout(timer)
      }, [bubbles, paused, preferences.enabled])
      const clampPosition = (x, y) => {
        const bounds = root.current?.getBoundingClientRect()
        return clampFloat(x, y, bounds?.width || 300, bounds?.height || 36)
      }
      const commitPosition = next => {
        if (preferences.x === next.x && preferences.y === next.y) return false
        updatePreference(next)
        return true
      }
      const motion = useFloatDrag(root, preferences.enabled, commitPosition, 4, paintMonitorStack)
      const moveTo = (x, y) => commitPosition(clampPosition(x, y))
      const currentPosition = () => {
        const bounds = root.current?.getBoundingClientRect()
        return { x: bounds?.left ?? preferences.x ?? 12, y: bounds?.top ?? preferences.y ?? 12 }
      }
      const moveBy = (x, y) => { motion.cancel(); const current = currentPosition(); moveTo(current.x + x, current.y + y) }
      const resetPosition = () => { motion.cancel(); updatePreference({ x: null, y: null }) }
      React.useEffect(() => {
        const reveal = () => { motion.cancel(); updatePreference({ enabled: true, x: null, y: null }); setOpen(true) }
        const hotkey = event => {
          if (event.altKey && event.shiftKey && event.code === 'KeyO' && !event.repeat) { event.preventDefault(); reveal() }
        }
        globalThis.addEventListener?.('origin-stone:reveal-monitor', reveal)
        globalThis.addEventListener?.('keydown', hotkey)
        return () => { globalThis.removeEventListener?.('origin-stone:reveal-monitor', reveal); globalThis.removeEventListener?.('keydown', hotkey) }
      }, [])
      React.useEffect(() => {
        if (!preferences.enabled) return
        const resize = () => {
          setViewport(previous => previous.width === globalThis.innerWidth && previous.height === globalThis.innerHeight
            ? previous : { width: globalThis.innerWidth, height: globalThis.innerHeight })
          if (motion.remeasure()) return
          const bounds = root.current?.getBoundingClientRect()
          if (!bounds) return
          setPreferences(previous => {
            if (previous.x === null || previous.y === null) return previous
            const next = clampFloat(previous.x, previous.y, bounds.width, bounds.height)
            return previous.x === next.x && previous.y === next.y ? previous : { ...previous, ...next }
          })
        }
        resize()
        globalThis.addEventListener?.('resize', resize)
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
        if (root.current) observer?.observe(root.current)
        return () => { globalThis.removeEventListener?.('resize', resize); observer?.disconnect() }
      }, [preferences.enabled])
      const endDrag = event => {
        if (!motion.end(event)) return
        suppress.current = true
        setTimeout(() => { suppress.current = false }, 0)
      }
      const keyboardMove = event => {
        const distance = event.shiftKey ? 64 : 24
        const direction = { ArrowLeft: [-distance, 0], ArrowRight: [distance, 0],
          ArrowUp: [0, -distance], ArrowDown: [0, distance] }[event.key]
        if (direction) { event.preventDefault(); event.stopPropagation(); moveBy(direction[0], direction[1]) }
        if (event.key === 'Home') { event.preventDefault(); event.stopPropagation(); resetPosition() }
        if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false) }
      }
      const toggleOpen = () => { if (suppress.current) return; if (open) closeWith(); else openWith() }
      revealOpen.current = () => { motion.cancel(); updatePreference({ enabled: true, x: null, y: null }); openWith() }
      const keyboardFocus = node => {
        try { return !node.matches || node.matches(':focus-visible') } catch { return true }
      }
      const dismiss = id => setBubbles(previous => previous.filter(item => item.event.id !== id))
      // Declared before the disabled branch so the hook order never changes when the
      // widget is hidden and only the restore button renders.
      React.useEffect(() => () => { if (animTimer.current) clearTimeout(animTimer.current) }, [])
      if (!preferences.enabled) {
        return h(React.Fragment, {}, h('style', {}, ORIGIN_STONE_MONITOR_CSS),
          h('button', { type: 'button', className: 'os-reopen',
            onClick: () => updatePreference({ enabled: true }) }, '显示源石动态'))
      }
      const { side, room, align } = stackPlacement(preferences.x, preferences.y, viewport.width, viewport.height)
      const visible = available && lastSession.current === sessionId
      const visibleBubbles = visible && freshActivity ? bubbles : []
      const visibleHistory = visible ? history : []
      const state = !visible || !freshActivity ? 'idle'
        : lamp === 'busy' ? 'busy'
        : lamp === 'warn' ? 'unfinished'
        : lamp === 'ok' ? 'done' : 'idle'
      const rows = view === 'compact' ? visibleHistory.slice(0, 3) : visibleHistory
      const headTitle = view === 'full' ? '全部动态' : view === 'settings' ? '显示设置' : '源石'
      const clearTimer = () => { if (animTimer.current) { clearTimeout(animTimer.current); animTimer.current = null } }
      const openWith = () => {
        clearTimer(); const mine = ++animToken.current
        setSeq(value => value + 1); setAnim('in'); setOpen(true)
        animTimer.current = setTimeout(() => {
          if (animToken.current !== mine) return
          setAnim(null); animTimer.current = null
        }, 320)
      }
      const closeWith = () => {
        clearTimer(); const mine = ++animToken.current
        setSeq(value => value + 1); setAnim('out')
        animTimer.current = setTimeout(() => {
          if (animToken.current !== mine) return
          setOpen(false); setAnim(null); setView('compact'); animTimer.current = null
        }, 260)
      }
      const checkSvg = h('svg', { width: 11, height: 11, viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M2 6.4 4.7 9 10 3.4' }))
      const closeSvg = h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.5, strokeLinecap: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M2.8 2.8 9.2 9.2M9.2 2.8 2.8 9.2' }))
      const emptyView = h('p', { className: 'os-empty' }, '这里还没有动静。',
        h('small', {}, available ? '源石真的做了什么，才会出现在这里。' : '连上当前聊天之后，才会显示它实际做了什么。'))
      const maintenance = snapshot?.inputReading?.maintenance
      const notesView = h(React.Fragment, {},
        available && maintenance?.target ? h('p', { className: 'os-note', 'aria-label': '整理目标' },
          `目标 ${num(maintenance.target)} token。`,
          maintenance.base > 0 ? `固定输入约 ${num(maintenance.base)}。` : '',
          maintenance.effective > maintenance.target ? `当前按 ${num(maintenance.effective)} 整理。` : '',
          Number.isFinite(maintenance.saved) ? `上次整理估计减少 ${num(maintenance.saved)}。` : '',
          maintenance.status === 'limited' ? '当前可用空间不足，预算或材料变化后再试。'
            : maintenance.reason === 'cache-held' ? '改写缓存暂不划算，后续请求会重新估算。'
            : maintenance.reason === 'foreground-budget' ? '本次整理时间已用完，下一步继续检查。'
            : maintenance.reason === 'no-candidate' ? '暂时没有可安全整理的历史。' : '') : null,
        available && snapshot.inputReading?.estimate ? h('p', { className: 'os-note', 'aria-label': '完整输入估计' },
          `最近一次请求的完整输入估计：${num(snapshot.inputReading.estimate.tokens)} token。${['failed','cancelled','interrupted'].includes(snapshot.inputReading.lastOutcome) ? '最近请求未成功；失败不表示上下文已清空。' : ''}`) : null,
        available && snapshot.inputReading?.lastSuccessful ? h('p', { className: 'os-note', 'aria-label': '上次成功输入' },
          `上次成功请求输入：${num(snapshot.inputReading.lastSuccessful.tokens)} token（历史读数，非当前占用）。`) : null)
      const rowList = list => h('ul', { className: 'os-rows', 'aria-label': '最近的源石动态' }, ...list.map(rowView))
      const compactBody = h(React.Fragment, {},
        h('p', { className: 'os-follow' }, followText),
        visibleHistory.length ? rowList(rows) : emptyView)
      const fullBody = h(React.Fragment, {},
        h('p', { className: 'os-follow' }, followText),
        notesView,
        h('div', { className: 'os-group-label' }, '最近做了什么'),
        visibleHistory.length ? rowList(rows) : emptyView)
      const actionsRow = h('div', { className: 'os-actions' },
        h('button', { type: 'button', className: 'os-ghost', onClick: () => moveBy(0, -40) }, '上移'),
        h('button', { type: 'button', className: 'os-ghost', onClick: () => moveBy(0, 40) }, '下移'),
        h('button', { type: 'button', className: 'os-ghost', onClick: resetPosition }, '回到右下角'),
        h('button', { type: 'button', className: 'os-ghost', 'aria-pressed': architectureOpen,
          onClick: () => toggleArchitecture(!architectureOpen) }, architectureOpen ? '关闭架构窗' : '打开架构窗'),
        h('span', { className: 'os-foot-gap' }),
        h('button', { type: 'button', className: 'os-ghost',
          onClick: () => { closeWith(); updatePreference({ enabled: false }) } }, '隐藏'))
      const settingsBody = h(React.Fragment, {},
        h('div', { className: 'os-prefs-body' },
          h('label', { className: 'os-check' },
            h('input', { type: 'checkbox', checked: preferences.bubbles,
              onChange: event => updatePreference({ bubbles: event.target.checked }) }),
            '有动静时弹个小窗'),
          h('div', { className: 'os-pref os-pref-dwell' },
            h('label', { htmlFor: `${accessibilityId}-dwell` }, '小窗留多久'),
            h('output', { htmlFor: `${accessibilityId}-dwell`, className: 'os-dwell-value' },
              preferences.dwell === 0 ? '常驻' : `${Math.round(preferences.dwell / 100) / 10} 秒`)),
          h('input', { type: 'range', className: 'os-range', id: `${accessibilityId}-dwell`,
            min: 0, max: 20, step: 0.5, value: String(preferences.dwell / 1000),
            style: { '--os-fill': `${Math.min(100, (preferences.dwell / 20000) * 100)}%` },
            'aria-valuetext': preferences.dwell === 0 ? '常驻，不自动消失' : `${Math.round(preferences.dwell / 100) / 10} 秒，没做成和不确定的会自动多留一会儿`,
            onChange: event => updatePreference({ dwell: Math.round(Number(event.target.value) * 1000) }) }),
          h('p', { className: 'os-note' }, '拖这个拉条改停留时间，拖到最左就是常驻。没做成、结果不确定的小窗会自动多留一会儿；鼠标或键盘停在小窗上时暂停计时。小窗找不到了，去源石设置点“找回源石悬浮窗”。'),
          storageIssue ? h('p', { className: 'os-note' }, '这次的显示设置没能存下来，当前窗口还能照常使用。') : null),
        actionsRow)
      return h(React.Fragment, {}, h('style', {}, ORIGIN_STONE_MONITOR_CSS),
        h('div', { ref: root, className: 'os-w', 'data-dragging': 'false', 'data-paused': paused, 'data-side': side,
          'data-state': state, 'data-open': open ? 'true' : 'false', 'data-anim': anim || undefined,
          'data-align': align,
          onMouseEnter: () => setHovering(true), onMouseLeave: () => setHovering(false),
          onFocus: event => { if (keyboardFocus(event.target)) setFocused(true) }, onBlur: event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) },
          onKeyDown: event => { if (event.key === 'Escape') { if (open) closeWith(); setExpanded(''); capsule.current?.focus(); event.stopPropagation() } },
          style: preferences.x !== null && preferences.y !== null
            ? { left: preferences.x, top: preferences.y, right: 'auto', bottom: 'auto', '--os-room': `${room}px` }
            : { '--os-room': `${room}px` } },
          h('div', { className: 'os-stack' },
            visibleBubbles.length ? h('ol', { key: 'bubbles', className: 'os-bubbles', 'aria-label': '源石动作提示' },
              ...visibleBubbles.map(bubbleView)) : null,
            open ? h('section', { className: 'os-card', 'data-view': view, role: 'region',
              'aria-label': '源石动态详情' },
              h('div', { className: 'os-br tl', 'aria-hidden': 'true' }),
              h('div', { className: 'os-br tr', 'aria-hidden': 'true' }),
              h('div', { className: 'os-br bl', 'aria-hidden': 'true' }),
              h('div', { className: 'os-br br2', 'aria-hidden': 'true' }),
              h('div', { className: 'os-gridbg', 'aria-hidden': 'true' }),
              h('div', { className: 'os-route', 'aria-hidden': 'true' }),
              h('div', { className: 'os-ruleline', 'aria-hidden': 'true' }),
              h('div', { className: 'os-halo', 'aria-hidden': 'true' }),
              h('div', { className: 'os-sheen', 'aria-hidden': 'true' }),
              h('div', { className: 'os-ember', 'aria-hidden': 'true' }),
              h('div', { className: 'os-card-inner' },
                h('header', { className: 'os-head' },
                  h(Crystal, { variant: 'head', lamp }),
                  h('span', { className: 'os-card-title' }, headTitle),
                  h('span', { className: 'os-status' },
                    h('span', { className: 'os-dot', 'data-lamp': lamp, 'aria-hidden': 'true' },
                      state === 'done' ? checkSvg : null),
                    h('span', { className: 'os-status-text' }, lampText)),
                  h('button', { type: 'button', className: 'os-close', 'aria-label': '收起源石动态',
                    title: '收起', onClick: closeWith }, closeSvg)),
                h('div', { className: 'os-card-body' },
                  view === 'settings' ? settingsBody : view === 'full' ? fullBody : compactBody),
                h('div', { className: 'os-foot' },
                  view === 'compact'
                    ? h(React.Fragment, {},
                      h('button', { type: 'button', onClick: () => setView('full') }, '全部'),
                      h('button', { type: 'button', onClick: () => setView('settings') }, '设置'))
                    : h('button', { type: 'button', onClick: () => setView('compact') }, '返回'),
                  h('span', { className: 'os-foot-gap' }),
                  h('button', { type: 'button', className: 'os-collapse', onClick: closeWith }, '收起')))) : null),
          h('div', { className: 'os-capsule', ref: capsule, role: 'button', tabIndex: 0,
            'aria-expanded': open, 'aria-label': `源石动态：${lampText}。${open ? '收起详情' : '展开详情'}`,
            'aria-describedby': `${accessibilityId}-help`,
            onPointerDown: motion.start, onPointerMove: motion.move,
            onPointerUp: endDrag, onPointerCancel: endDrag, onLostPointerCapture: endDrag,
            onClick: () => { if (suppress.current) return; toggleOpen() },
            onKeyDown: event => {
              if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
                event.preventDefault(); toggleOpen(); return
              }
              keyboardMove(event)
            } },
            h('span', { className: 'os-seam', 'aria-hidden': 'true' }),
            h(Crystal, { variant: 'capsule', lamp }),
            h('span', { className: 'os-name' }, '源石'),
            h('span', { className: 'os-rule', 'aria-hidden': 'true' }),
            h('span', { className: 'os-state' }, lampText),
            /* 三格数据点：对齐参照物 .pips（2×7、间隔 2、黄/品红/青）。纯装饰读数，不承担语义。 */
            h('span', { className: 'os-pips', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
            h(Caret),
            h('span', { className: 'os-cap-life', 'aria-hidden': 'true' })),
          h('span', { id: `${accessibilityId}-help`, className: 'os-sr' },
            '拖动或方向键移动；Home 回到默认位置；回车展开，Esc 收起。找不到时可在源石设置页找回。'),
          h('span', { className: 'os-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
            h('span', { key: announcement.key }, announcement.text))))
    }

function createArchitectureView(React) {
  const h = React.createElement;
  function ArchitectureView({
    topology, events = [], available = false, sessionTitle = '', mode = 'normal',
    onClose, onRefresh, loading = false, error = ''
  }) {
    const uid = 'os-arch-' + React.useId();
    const viewport = React.useRef(null);
    const drag = React.useRef(null);
    const [zoom, setZoom] = React.useState(100);
    const [selectedId, setSelectedId] = React.useState(null);
    const [dragging, setDragging] = React.useState(false);
    const professional = mode !== 'normal';
    const flows = ['memory', 'context'];
    const names = { memory: '记忆任务', context: '上下文任务' };
    const groups = (Array.isArray(topology?.groups) ? topology.groups : []).filter(g => g && g.id);
    const groupIds = new Set(groups.map(g => g.id));
    const nodes = (Array.isArray(topology?.nodes) ? topology.nodes : [])
      .filter(n => n && n.id && groupIds.has(n.group));
    const byId = new Map(nodes.map(n => [n.id, n]));
    const edges = (Array.isArray(topology?.edges) ? topology.edges : [])
      .filter(e => e && byId.has(e.from) && byId.has(e.to));
    const selected = byId.get(selectedId);
    const columns = groups.map(g => ({ group: g, nodes: nodes.filter(n => n.group === g.id) }));
    const W = 228, GAP = 72, PAD = 40, HEAD = 72, NH = 108, ROW = 124;
    const width = PAD * 2 + Math.max(1, columns.length) * (W + GAP) - GAP;
    const height = PAD * 2 + HEAD + Math.max(1, ...columns.map(c => c.nodes.length)) * ROW - 16;
    const points = new Map();
    columns.forEach((c, column) => c.nodes.forEach((n, row) => {
      points.set(n.id, { x: PAD + column * (W + GAP), y: PAD + HEAD + row * ROW, column });
    }));
    const latest = new Map();
    for (const event of Array.isArray(events) ? events : []) {
      if (!event || typeof event !== 'object' || typeof (event.receiptId ?? event.id) !== 'string') continue;
      latest.set(event.receiptId ?? event.id, event);
    }
    const receipts = [...latest.values()];
    const running = available ? receipts.filter(e => e.status === 'running' && byId.has(e.component) && flows.includes(e.flow)) : [];
    const now = Date.now();
    const recent = available ? receipts.filter(e => ['succeeded','failed','cancelled','unknown'].includes(e.status) && byId.has(e.component) && flows.includes(e.flow) && Number.isFinite(Date.parse(e.at)) && now >= Date.parse(e.at) && now - Date.parse(e.at) < 3000) : [];
    const activity = new Map(nodes.map(n => [n.id, new Set()]));
    const recentActivity = new Map(nodes.map(n => [n.id, new Map()]));
    const pairKey = (a,b) => JSON.stringify([a,b]);
    const declared = new Set(edges.map(e => pairKey(e.from,e.to)));
    const edgeFlows = new Map(), recentEdgeFlows = new Map();
    function observed(event, terminal) {
      const path = Array.isArray(event.path) ? event.path : [], end = path.lastIndexOf(event.component);
      const passed = terminal && end >= 0 ? path.slice(0,end+1) : [event.component];
      for (const id of passed) {
        if (!byId.has(id)) continue;
        if (!terminal) activity.get(id).add(event.flow);
        else { const rows = recentActivity.get(id), previous = rows.get(event.flow); if (!previous || Date.parse(previous.at) <= Date.parse(event.at)) rows.set(event.flow,event); }
      }
      for (let i=1;i<=end;i++) {
        const a=path[i-1],b=path[i],key=pairKey(a,b);
        if (!byId.has(a)||!byId.has(b)||!declared.has(key)) continue;
        if (terminal) { if (!recentEdgeFlows.has(key)) recentEdgeFlows.set(key,new Map()); recentEdgeFlows.get(key).set(event.flow,event); }
        else { if (!edgeFlows.has(key)) edgeFlows.set(key,new Set()); edgeFlows.get(key).add(event.flow); }
      }
    }
    for (const event of running) observed(event,false);
    for (const event of recent) observed(event,true);
    const label = n => (professional ? n.technical || n.title : n.title) || '未命名组件';
    const flowNames = set => flows.filter(f => set.has(f)).map(f => names[f]).join(' + ');
    const activityText = (set,id) => {
      const completed = {succeeded:'刚完成',failed:'刚未完成',cancelled:'刚取消',unknown:'结果待核对'};
      const rows = recentActivity.get(id) || new Map();
      const tail = [...rows].filter(([flow])=>!set.has(flow)).map(([flow,event])=>names[flow]+completed[event.status]).join('；');
      const current = set.size ? flowNames(set)+(set.size===2?'同时运行':'运行中') : '';
      return [current,tail].filter(Boolean).join('；') || (available ? '尚未观测到运行活动' : '未连接，当前进度未知');
    };
    const inspect = value => {
      try { return JSON.stringify(value, null, 2); } catch { return '数据无法序列化'; }
    };
    function zoomTo(value) {
      const next = Number(value);
      if (Number.isFinite(next)) setZoom(Math.max(60, Math.min(140, next)));
    }
    function reset() {
      setZoom(100);
      if (viewport.current) {
        viewport.current.scrollLeft = 0;
        viewport.current.scrollTop = 0;
      }
    }
    function endDrag(e) {
      if (!drag.current || drag.current.id !== e.pointerId) return;
      drag.current = null;
      setDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId))
        e.currentTarget.releasePointerCapture(e.pointerId);
    }
    function startDrag(e) {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      if (e.target.closest('button,input,select,textarea,a,summary')) return;
      const el = e.currentTarget;
      drag.current = {
        id: e.pointerId, x: e.clientX, y: e.clientY,
        left: el.scrollLeft, top: el.scrollTop
      };
      el.setPointerCapture(e.pointerId);
      setDragging(true);
      e.preventDefault();
    }
    function moveDrag(e) {
      const state = drag.current;
      if (!state || state.id !== e.pointerId) return;
      e.currentTarget.scrollLeft = state.left - (e.clientX - state.x);
      e.currentTarget.scrollTop = state.top - (e.clientY - state.y);
    }
    function keyboard(e) {
      if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
      const steps = { ArrowLeft: [-48, 0], ArrowRight: [48, 0], ArrowUp: [0, -48], ArrowDown: [0, 48] };
      if (steps[e.key]) {
        e.currentTarget.scrollLeft += steps[e.key][0];
        e.currentTarget.scrollTop += steps[e.key][1];
      } else if (e.key === '+' || e.key === '=') zoomTo(zoom + 10);
      else if (e.key === '-') zoomTo(zoom - 10);
      else if (e.key === '0') reset();
      else return;
      e.preventDefault();
    }
    function pathFor(edge) {
      const a = points.get(edge.from), b = points.get(edge.to);
      const same = a.column === b.column, forward = b.column > a.column;
      const sx = a.x + (same || forward ? W : 0), sy = a.y + NH / 2;
      const tx = b.x + (forward ? 0 : W), ty = b.y + NH / 2;
      if (edge.from === edge.to)
        return `M${sx},${sy} C${sx + 28},${sy - 44} ${sx + 28},${sy + 44} ${tx},${ty}`;
      const bend = same ? 28 : Math.max(28, Math.abs(tx - sx) / 2);
      const direction = same || forward ? 1 : -1;
      return `M${sx},${sy} C${sx + direction * bend},${sy} ${same ? tx + bend : tx - direction * bend},${ty} ${tx},${ty}`;
    }
    function renderEdge(edge,index) {
      const key=pairKey(edge.from,edge.to),active=edgeFlows.get(key)||new Set(),recentFlows=recentEdgeFlows.get(key)||new Map(),d=pathFor(edge);
      return h('g',{key:edge.id??index,className:'os-arch-edge-group'},
        h('title',null,label(byId.get(edge.from))+' → '+label(byId.get(edge.to))),
        h('path',{d,className:'os-arch-edge','data-flow':'none',fill:'none',stroke:'currentColor',strokeWidth:1.5,markerEnd:'url(#'+uid+'-arrow-relation)'}),
        flows.filter(f=>active.has(f)).map(f=>h('path',{key:'active-'+f,d,className:'os-arch-edge os-arch-edge-flow','data-flow':f,fill:'none',stroke:'currentColor',strokeWidth:2.5,strokeDasharray:f==='memory'?'8 12':'5 15',strokeDashoffset:f==='memory'?0:-10,markerEnd:'url(#'+uid+'-arrow-'+f+')'})),
        [...recentFlows].filter(([f])=>!active.has(f)).map(([f,event])=>h('path',{key:'recent-'+f+'-'+event.id+'-'+event.at,d,className:'os-arch-edge os-arch-edge-recent','data-flow':f,fill:'none',stroke:'currentColor',strokeWidth:2.5,strokeDasharray:'8 12',markerEnd:'url(#'+uid+'-arrow-'+f+')'})));
    }
    const diagram = h('div', { className: 'os-arch-stage', style: {
      position: 'absolute', width, height, transform: `scale(${zoom / 100})`, transformOrigin: '0 0'
    } },
      h('svg', { className: 'os-arch-lines', width, height, viewBox: `0 0 ${width} ${height}`,
        'aria-hidden': true, focusable: false, style: { position: 'absolute', inset: 0, pointerEvents: 'none' } },
        h('defs', null, ['relation', ...flows].map(f => h('marker', {
          key: f, id: `${uid}-arrow-${f}`, className: 'os-arch-arrow', 'data-flow': f,
          viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 8, markerHeight: 8, orient: 'auto'
        }, h('path', { d: 'M0,0 L8,4 L0,8 Z', fill: 'currentColor' })))),
        edges.map(renderEdge)),
      columns.map((column, index) => h('section', {
        key: column.group.id, className: 'os-arch-column', 'aria-labelledby': `${uid}-group-${index}`,
        style: { position: 'absolute', left: PAD + index * (W + GAP), top: PAD, width: W }
      },
        h('h3', { id: `${uid}-group-${index}`, className: 'os-arch-group-title',
          style: { height: HEAD, margin: 0, overflow: 'hidden', boxSizing: 'border-box' } },
          column.group.title || '未命名分组',
          professional && column.group.lane != null
            ? h('small', { className: 'os-arch-lane', style: { display: 'block' } }, String(column.group.lane)) : null),
        column.nodes.map((node, row) => {
          const marks = activity.get(node.id), state = activityText(marks,node.id), passed = recentActivity.get(node.id);
          return h('button', {
            key: node.id, type: 'button', onClick: () => setSelectedId(node.id),
            className: 'os-arch-node' + (selectedId === node.id ? ' os-arch-node-selected' : ''),
            'data-memory': String(marks.has('memory')), 'data-context': String(marks.has('context')),
            'data-recent-memory': String(passed.has('memory')), 'data-recent-context': String(passed.has('context')),
            'aria-pressed': selectedId === node.id, 'aria-controls': `${uid}-detail`,
            'aria-label': label(node) + '，' + state, title: label(node),
            style: { position: 'absolute', top: HEAD + row * ROW, left: 0, width: W,
              height: NH, boxSizing: 'border-box', overflow: 'hidden', display: 'flex',
              flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }
          }, h('span', { className: 'os-arch-node-title' }, label(node)),
          h('span', { className: 'os-arch-node-status' }, state));
        }))));
    const related = selected ? edges.filter(e => e.from === selected.id || e.to === selected.id) : [];
    const detail = h('section', {
      id: `${uid}-detail`, className: 'os-arch-detail', role: 'region', 'aria-label': '节点详情'
    }, selected ? [
      h('h3', { key: 'title', className: 'os-arch-detail-title' }, label(selected)),
      h('p', { key: 'description', className: 'os-arch-description' }, selected.description || '暂无说明。'),
      h('p', { key: 'status', className: 'os-arch-detail-status', role: 'status' }, activityText(activity.get(selected.id),selected.id)),
      h('ul', { key: 'relations', className: 'os-arch-relations', 'aria-label': '已声明连接关系' },
        related.length ? related.map((edge, index) => h('li', { key: edge.id ?? index },
          label(byId.get(edge.from)) + ' → ' + label(byId.get(edge.to)) + '；' +
          (flowNames(edgeFlows.get(pairKey(edge.from, edge.to)) || new Set()) || '当前无运行流光')))
          : h('li', null, '无已声明连接关系')),
      professional ? h('details', { key: 'technical', className: 'os-arch-technical' },
        h('summary', null, '展开专业信息与收据'),
        h('pre', { className: 'os-arch-technical-data' }, inspect({
          version: topology?.version, boundary: topology?.boundary,
          node: { id: selected.id, group: selected.group, technical: selected.technical },
          receipts: receipts.filter(e => e.component === selected.id).map(e => ({
            id: e.id, receiptId: e.receiptId, component: e.component,
            flow: e.flow, status: e.status, path: e.path
          }))
        }))) : null
    ] : h('p', { className: 'os-arch-detail-empty' }, '选择节点查看说明、连接关系与活动状态。'));
    return h('section', { className: 'os-arch-root', 'aria-labelledby': `${uid}-title`, 'aria-busy': loading },
      h('header', { className: 'os-arch-header' },
        h('h2', { id: `${uid}-title`, className: 'os-arch-title' }, professional ? '完整架构 · 专业' : '完整架构'),
        sessionTitle ? h('p', { className: 'os-arch-session-title' }, sessionTitle) : null,
        h('p', { className: 'os-arch-connection-status', role: 'status' },
          available ? running.length ? (professional ? `已连接 · ${running.length} 条运行收据` : `正在进行 ${running.length} 个步骤`) : '已连接 · 本次未见运行步骤'
            : '未连接 · 当前进度未知'),
        h('button', { type: 'button', className: 'os-arch-refresh', onClick: onRefresh,
          disabled: loading || typeof onRefresh !== 'function' }, loading ? '刷新中…' : '刷新'),
        h('button', { type: 'button', className: 'os-arch-close', onClick: onClose,
          disabled: typeof onClose !== 'function', 'aria-label': '关闭架构视图' }, '关闭')),
      h('div', { className: 'os-arch-toolbar', role: 'group', 'aria-label': '架构缩放与平移' },
        h('button', { type: 'button', className: 'os-arch-zoom-out', disabled: zoom <= 60,
          onClick: () => zoomTo(zoom - 10), 'aria-label': '缩小架构' }, '−'),
        h('label', { className: 'os-arch-zoom-label', htmlFor: `${uid}-zoom` }, '缩放'),
        h('input', { id: `${uid}-zoom`, className: 'os-arch-zoom-range', type: 'range',
          min: 60, max: 140, step: 10, value: zoom, onChange: e => zoomTo(e.target.value) }),
        h('output', { className: 'os-arch-zoom-value', htmlFor: `${uid}-zoom` }, `${zoom}%`),
        h('button', { type: 'button', className: 'os-arch-zoom-in', disabled: zoom >= 140,
          onClick: () => zoomTo(zoom + 10), 'aria-label': '放大架构' }, '+'),
        h('button', { type: 'button', className: 'os-arch-reset', onClick: reset }, '重置')),
      h('div', { className: 'os-arch-legend', 'aria-label': '活动图例' },
        flows.map(f => h('span', { key: f, className: 'os-arch-legend-item', 'data-flow': f }, names[f])),
        h('span', { className: 'os-arch-legend-note' }, '两色分别表示记忆与上下文；实线是连接关系，流光只显示已观测路径。刚经过的步骤短暂提示，不当作仍在运行。')),
      loading ? h('p', { className: 'os-arch-loading', role: 'status' }, '正在加载架构…') : null,
      error ? h('p', { className: 'os-arch-error', role: 'alert' }, error) : null,
      h('figure', { className: 'os-arch-figure', 'aria-label': '完整架构与执行路径' },
        h('figcaption', { id: `${uid}-help`, className: 'os-arch-caption' },
          '每组一列，可横纵滚动。空白处拖动平移；聚焦图区后方向键平移，+ / − 缩放，0 重置。'),
        h('div', { ref: viewport, className: 'os-arch-viewport' + (dragging ? ' os-arch-dragging' : ''),
          role: 'region', tabIndex: 0, 'aria-label': '可滚动架构图', 'aria-describedby': `${uid}-help`,
          onPointerDown: startDrag, onPointerMove: moveDrag, onPointerUp: endDrag,
          onPointerCancel: endDrag, onLostPointerCapture: endDrag, onKeyDown: keyboard,
          style: { position: 'relative', overflow: 'auto', height: 'min(66vh, 680px)',
            minHeight: 280, touchAction: 'pan-x pan-y', cursor: dragging ? 'grabbing' : 'grab' }
        }, nodes.length ? h('div', { className: 'os-arch-extent',
          style: { position: 'relative', width: width * zoom / 100, height: height * zoom / 100 } }, diagram)
          : h('p', { className: 'os-arch-empty', role: 'status' },
            loading ? '等待架构数据…' : available ? '暂无架构数据。' : '未连接，暂无架构数据。'))),
      detail);
  }
  return ArchitectureView;
}

    const ARCHITECTURE_CSS = `
.os-arch-window{position:fixed;right:20px;bottom:70px;z-index:54;width:min(1180px,calc(100vw - 32px));max-height:calc(100vh - 100px);overflow:auto;overscroll-behavior:contain;box-sizing:border-box;border:1px solid color-mix(in srgb,var(--dsw-alias-border-l2) 70%,#ffffff50);border-radius:28px;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 91%,transparent);backdrop-filter:blur(24px) saturate(1.12);box-shadow:0 16px 64px #00000024,inset 0 1px 0 #ffffff48;font:14px/1.6 var(--dsw-font-family);--os-arch-memory:color-mix(in srgb,var(--dsw-alias-state-success-primary) 82%,var(--dsw-alias-brand-primary));--os-arch-context:color-mix(in srgb,var(--dsw-alias-brand-primary) 60%,#a78bfa)}
.os-arch-window *{box-sizing:border-box}.os-arch-window button,.os-arch-window input{font:inherit;color:inherit;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-2);border-radius:14px;min-height:36px;padding:6px 12px}.os-arch-window button{cursor:pointer}.os-arch-window button:disabled{opacity:.5;cursor:default}.os-arch-window :is(button,input,[tabindex]):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:3px}.os-arch-window :is(p,h2,h3,figure){margin:0}.os-arch-handle{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:var(--dsw-alias-bg-layer-2);border-bottom:1px solid var(--dsw-alias-border-l3);cursor:grab;touch-action:none}.os-arch-handle>span{font-size:12px;color:var(--dsw-alias-label-secondary)}.os-arch-handle-actions{display:flex;gap:6px}.os-arch-handle button{font-size:12px;min-height:30px;padding:4px 10px}.os-arch-root{padding:18px 20px 20px}.os-arch-header{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px 10px;align-items:center}.os-arch-title{font-size:20px;font-weight:600;line-height:1.4}.os-arch-session-title,.os-arch-connection-status{grid-column:1;font-size:12px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}.os-arch-refresh{grid-column:2;grid-row:1}.os-arch-close{grid-column:3;grid-row:1}.os-arch-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:16px 0}.os-arch-zoom-range{max-width:150px;accent-color:var(--dsw-alias-brand-primary);padding:0!important;min-height:24px!important}.os-arch-zoom-value{font-size:12px;font-variant-numeric:tabular-nums}.os-arch-legend{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;margin-bottom:12px}.os-arch-legend-item{display:inline-flex;align-items:center;gap:6px}.os-arch-legend-item:before{content:'';height:8px;width:18px;border-radius:999px;background:currentColor}.os-arch-legend-note{color:var(--dsw-alias-label-secondary);flex-basis:100%}.os-arch-caption{font-size:12px;color:var(--dsw-alias-label-secondary);padding:0 0 12px}.os-arch-viewport{border:1px solid var(--dsw-alias-border-l3);border-radius:20px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 65%,transparent);scrollbar-width:thin}.os-arch-group-title{font-size:16px;color:var(--dsw-alias-label-primary);padding:12px 4px}.os-arch-lane{font-size:11px;color:var(--dsw-alias-label-secondary);font-weight:400}.os-arch-node{border-radius:20px!important;padding:14px 16px!important;background:color-mix(in srgb,var(--dsw-alias-settings-card-fill) 94%,transparent)!important;box-shadow:inset 0 1px 0 #ffffff24;transition:border-color .2s,box-shadow .2s}.os-arch-node-title{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px;line-height:1.4;font-weight:500;overflow-wrap:anywhere}.os-arch-node-status{display:block;font-size:11px;line-height:1.35;color:var(--dsw-alias-label-secondary)}.os-arch-node[data-memory=true]{border-left:4px solid var(--os-arch-memory)!important;box-shadow:inset 3px 0 20px color-mix(in srgb,var(--os-arch-memory) 13%,transparent)}.os-arch-node[data-context=true]{border-right:4px solid var(--os-arch-context)!important;box-shadow:inset -3px 0 20px color-mix(in srgb,var(--os-arch-context) 13%,transparent)}.os-arch-node[data-memory=true][data-context=true]{box-shadow:inset 3px 0 20px color-mix(in srgb,var(--os-arch-memory) 13%,transparent),inset -3px 0 20px color-mix(in srgb,var(--os-arch-context) 13%,transparent)}.os-arch-node-selected{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:3px}.os-arch-edge{color:var(--dsw-alias-border-l2);opacity:.5}.os-arch-edge-flow{opacity:1;animation:os-arch-stream 1.6s linear infinite}.os-arch-window [data-flow=memory]{color:var(--os-arch-memory)}.os-arch-window [data-flow=context]{color:var(--os-arch-context)}.os-arch-arrow[data-flow=relation]{color:var(--dsw-alias-border-l2)}@keyframes os-arch-stream{to{stroke-dashoffset:-40}}.os-arch-detail{margin-top:16px!important;padding:16px 18px;border:1px solid var(--dsw-alias-border-l3);border-radius:20px;background:var(--dsw-alias-settings-card-fill)}.os-arch-detail h3{font-size:16px;margin-bottom:8px}.os-arch-detail p{font-size:13px;line-height:1.7;margin-top:8px;overflow-wrap:anywhere}.os-arch-relations{font-size:12px;color:var(--dsw-alias-label-secondary);padding-left:20px;margin:12px 0}.os-arch-technical-data{font:11px/1.6 var(--ds-font-family-code);white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto}.os-arch-error{padding:12px;color:var(--dsw-alias-state-error-primary);font-size:13px}.os-arch-loading,.os-arch-empty{padding:18px;color:var(--dsw-alias-label-secondary);font-size:13px}.os-arch-window[data-hidden=true] *{animation-play-state:paused!important}
.os-arch-edge-recent{opacity:.85;animation:os-arch-passed 1.2s linear 1 forwards}.os-arch-node[data-memory=false][data-recent-memory=true]{border-left:3px solid var(--os-arch-memory)!important}.os-arch-node[data-context=false][data-recent-context=true]{border-right:3px solid var(--os-arch-context)!important}@keyframes os-arch-passed{from{stroke-dashoffset:0;opacity:.85}to{stroke-dashoffset:-40;opacity:0}}
@media(max-width:600px){.os-arch-window{right:12px;bottom:70px;width:calc(100vw - 24px);border-radius:22px;max-height:calc(100vh - 94px)}.os-arch-root{padding:14px 12px}.os-arch-header{grid-template-columns:minmax(0,1fr) auto}.os-arch-title{font-size:18px}.os-arch-close{grid-column:2}.os-arch-refresh{grid-column:2;grid-row:2/span 2}.os-arch-toolbar{gap:6px}.os-arch-toolbar button{padding:5px 10px}.os-arch-handle{padding:8px 12px}.os-arch-handle>span{max-width:52%;line-height:1.4}}
@media(prefers-reduced-motion:reduce){.os-arch-window *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
@media(prefers-reduced-transparency:reduce){.os-arch-window{backdrop-filter:none;background:var(--dsw-alias-bg-layer-1)}}
`;
    function createArchitectureController(activitySource) {
      const View=createArchitectureView(React),ArchitectureView=typeof React.memo==='function'?React.memo(View):View
      function ArchitectureBody({ onClose, professional }) {
        const snapshot=React.useSyncExternalStore(activitySource.subscribe,activitySource.getSnapshot,activitySource.getSnapshot)
        const transport=React.useMemo(()=>createTransport(),[])
        const [topology,setTopology]=React.useState(null),[loading,setLoading]=React.useState(false),[error,setError]=React.useState('')
        const [position,setPosition]=React.useState(()=>{try{const value=JSON.parse(globalThis.localStorage?.getItem('origin-stone-architecture-position-v06')||'null');return Number.isFinite(value?.x)&&Number.isFinite(value?.y)?value:null}catch{return null}})
        const [documentVisible,setDocumentVisible]=React.useState(()=>!document.hidden)
        const generation=React.useRef(0),request=React.useRef(null),alive=React.useRef(true),container=React.useRef(null)
        const load=React.useCallback(async()=>{
          const ticket=++generation.current;request.current?.abort();const controller=new AbortController();request.current=controller;setLoading(true);setError('')
          transport.setSession(snapshot.sessionId)
          try{const result=await transport.call('architecture',{operation:snapshot.sessionId?'snapshot':'topology'},controller.signal)
            if(!alive.current||ticket!==generation.current)return
            const map=result?.topology
            if(!map||!Array.isArray(map.nodes)||!Array.isArray(map.groups)||!Array.isArray(map.edges)||map.nodes.length>160||map.groups.length>12||map.edges.length>512)throw new Error('架构数据格式尚未就绪，不能把它当作空图。')
            setTopology(map)
          }catch(err){if(alive.current&&ticket===generation.current&&!controller.signal.aborted){setError(messageOf(err));setTopology(null)}}
          finally{if(alive.current&&ticket===generation.current)setLoading(false)}
        },[snapshot.sessionId,transport])
        React.useEffect(()=>{alive.current=true;setTopology(null);load();return()=>{alive.current=false;generation.current++;request.current?.abort();transport.abortAll()}},[load,transport])
        React.useEffect(()=>()=>transport.abortAll(),[transport])
        React.useEffect(()=>{if(Number.isSafeInteger(snapshot.architectureVersion)&&topology&&snapshot.architectureVersion!==topology.version&&!loading)load()},[snapshot.architectureVersion,topology?.version])
        React.useEffect(()=>{const update=()=>setDocumentVisible(!document.hidden);document.addEventListener('visibilitychange',update);return()=>document.removeEventListener('visibilitychange',update)},[])
        const positionRef = React.useRef(position)
        const resizeSave = React.useRef(null)
        const savePosition = next => {
          try { globalThis.localStorage?.setItem('origin-stone-architecture-position-v06', JSON.stringify(next)) } catch {}
        }
        const commitPosition = (next, defer = false) => {
          const previous = positionRef.current
          if (previous?.x === next.x && previous?.y === next.y) return false
          positionRef.current = next
          setPosition(next)
          clearTimeout(resizeSave.current)
          resizeSave.current = defer ? setTimeout(() => { resizeSave.current = null; savePosition(next) }, 250) : null
          if (!defer) savePosition(next)
          return true
        }
        const motion = useFloatDrag(container, documentVisible, commitPosition)
        const reset = () => {
          motion.cancel()
          clearTimeout(resizeSave.current)
          resizeSave.current = null
          positionRef.current = null
          setPosition(null)
          try { globalThis.localStorage?.removeItem('origin-stone-architecture-position-v06') } catch {}
        }
        React.useLayoutEffect(() => {
          const element = container.current
          const resize = () => {
            if (motion.remeasure() || !positionRef.current || !element) return
            const { x, y } = positionRef.current
            const { width, height } = element.getBoundingClientRect()
            commitPosition(clampFloat(x, y, width, height), true)
          }
          resize()
          globalThis.addEventListener('resize', resize)
          const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
          if (element) observer?.observe(element)
          return () => {
            globalThis.removeEventListener('resize', resize)
            observer?.disconnect()
            if (resizeSave.current !== null) {
              clearTimeout(resizeSave.current)
              resizeSave.current = null
              savePosition(positionRef.current)
            }
          }
        }, [])
        const start = event => { if (!event.target.closest('button') && motion.start(event)) event.preventDefault() }
        const keyboard = event => {
          if (event.target !== event.currentTarget) return
          if (event.key === 'Home') { event.preventDefault(); reset(); return }
          const distance = event.shiftKey ? 64 : 24
          const delta = { ArrowLeft: [-distance, 0], ArrowRight: [distance, 0],
            ArrowUp: [0, -distance], ArrowDown: [0, distance] }[event.key]
          if (!delta) return
          event.preventDefault()
          motion.cancel()
          const rect = container.current?.getBoundingClientRect()
          if (rect) commitPosition(clampFloat(rect.left + delta[0], rect.top + delta[1], rect.width, rect.height))
        }
        return h('section',{ref:container,className:'os-arch-window','aria-label':'源石实时架构悬浮窗','data-hidden':!documentVisible,'data-dragging':'false',style:position?{left:position.x,top:position.y,right:'auto',bottom:'auto'}:undefined,onKeyDown:event=>{if(event.key==='Escape'){event.stopPropagation();onClose()}}},
          h('style',{},ARCHITECTURE_CSS),
          h('div',{className:'os-arch-handle',role:'group',tabIndex:0,'aria-label':'移动架构悬浮窗，方向键移动，Home复位',onPointerDown:start,onPointerMove:motion.move,onPointerUp:motion.end,onPointerCancel:motion.end,onLostPointerCapture:motion.end,onKeyDown:keyboard},
            h('span',{},'拖动移动 · 方向键微调'),h('div',{className:'os-arch-handle-actions'},h('button',{type:'button',onClick:reset},'复位'),h('button',{type:'button','aria-label':'关闭架构悬浮窗',onClick:onClose},'关闭'))),
          h(ArchitectureView,{topology,events:documentVisible&&snapshot.connection==='live'?snapshot.events:[],available:Boolean(documentVisible&&snapshot.connection==='live'&&topology&&!error&&(!Number.isSafeInteger(snapshot.architectureVersion)||snapshot.architectureVersion===topology.version)),sessionTitle:snapshot.sessionTitle||'尚未选中聊天，仅显示职责地图',mode:professional?'professional':'normal',onClose,onRefresh:load,loading,error}))
      }
      return function ArchitectureController(){const[enabled,setEnabled]=useArchitectureEnabled(),[professional]=useCopyMode();return enabled?h(ArchitectureBody,{professional,onClose:()=>setEnabled(false)}):null}
    }

    function createMonitorRoot(activitySource, sessionSource = null) {
      // shell.overlay is a z=20 stacking context; native fullscreen tabs are z=40.
      // Portal only this independent monitor to the document, above those tabs
      // (50) while retaining the host's higher modal/menu layers. Never restyle
      // the host overlay or reparent any host-owned element.
      const { createPortal } = require('react-dom')
      const ArchitectureController=createArchitectureController(activitySource)
      function MonitorBody({ sessionState }) {
        const main = Object.values(sessionState?.byId || {}).filter(item => item?.retainedBy?.mainView > 0)
        const session = main.length === 1 ? main[0] : null
        const id = session?.id || ''
        const title = session ? sessionName(session) : ''
        React.useLayoutEffect(() => { activitySource.setSession(id, title) }, [id, title])
        React.useLayoutEffect(() => () => activitySource.setSession(''), [])
        return createPortal(h(React.Fragment, {}, h(ActivityMonitor, { activitySource }), h(ArchitectureController)), document.body)
      }
      function HostMonitor({ useSessions }) { return h(MonitorBody, { sessionState: useSessions(state => state) }) }
      function SourceMonitor() {
        return h(MonitorBody, { sessionState: React.useSyncExternalStore(sessionSource?.subscribe || noSubscription, sessionSource?.getSnapshot || emptySessionSnapshot, emptySessionSnapshot) })
      }
      return function MonitorRoot(props = {}) { return typeof props.useSessions === 'function' ? h(HostMonitor, { useSessions: props.useSessions }) : h(SourceMonitor) }
    }


    const NATIVE_TAB_ID = 'dsh-origin-stone/settings'
    const NATIVE_TAB_KIND = 'origin-stone-settings'
    // Layout, chrome, focus, docking and fullscreen belong to the host sidebar.
    const NATIVE_PANEL_CSS = `
.os-native-panel{height:100%;min-height:0;overflow:auto;overscroll-behavior:contain;padding:16px;box-sizing:border-box;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1)}
.os-native-panel .origin-stone{max-width:none;margin:0}.os-native-panel .os-layout,.os-native-panel .os-grid{grid-template-columns:minmax(0,1fr)}
.os-native-panel .os-header{display:block;margin-bottom:16px}.os-native-panel .os-header .os-heading{display:none}.os-native-panel .os-header .os-actions{gap:6px}
.os-native-panel .os-tabs{display:flex;flex-wrap:wrap;gap:0;margin:18px 0 10px}.os-native-panel .os-tabs button{flex:1;white-space:nowrap;padding:10px 8px;min-width:max-content}
.os-native-panel .os-quick{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 16px}.os-native-panel .os-quick button{font-size:12px;min-height:32px;padding:4px 10px}
.os-native-panel .os-scope{background:transparent;padding:10px 12px}.os-native-panel .os-scope details{font-size:12px}.os-native-panel .os-section{padding:16px 0}.os-native-panel .os-statusline:empty{display:none}.os-native-panel .os-friendly .os-more{display:none}
.os-entry{font:14px/1.6 var(--dsw-font-family);color:var(--dsw-alias-label-primary);max-width:560px;padding:16px 0}.os-entry button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-settings-card-fill);border-radius:var(--dsw-radius-sm);padding:8px 12px;min-height:40px}.os-entry button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
`
    function nativeTabDefinition() {
      return { id: NATIVE_TAB_ID, kind: NATIVE_TAB_KIND, title: () => '源石设置',
        guide: [{ id: 'settings', order: 52, title: () => '源石设置', description: () => '记忆、项目进度与源石设置' }] }
    }

    function createNativePanel() {
      function MountedNativePanel(props) {
        const idPrefix=React.useId()
        const transport=React.useMemo(()=>createTransport(),[])
        const Panel=React.useMemo(()=>createPanel(transport,null,{idPrefix}),[transport,idPrefix])
        React.useEffect(()=>()=>transport.abortAll(),[transport])
        return h('section',{className:'os-native-panel','aria-label':'源石设置'},h('style',{},NATIVE_PANEL_CSS),h(Panel,props))
      }
      return function NativePanel(props) {
        if(typeof props.useTabInfo!=='function')throw new Error('源石设置需要rc.3的useTabInfo可见性接口。')
        const info=props.useTabInfo()
        if(info?.tab?.visible!==true)return null
        return h(MountedNativePanel,{...props,key:props.sessionId||'unbound'})
      }
    }

    // The maintenance tier is the whole compression contract, so this page shows three
    // choices and the watermarks each one resolves to, instead of asking the owner to
    // reason about forty interacting fields. It is the plugin's settings page in the
    // settings list (`settings.section`) and the same component tops the sidebar panel;
    // the sidebar keeps its memory, archive and project views.
    const TIER_ORDER = ['balanced', 'precise', 'economy']
    const TIER_BADGE = { balanced: '默认', precise: '最准', economy: '最省' }
    const TIER_BAND = { balanced: '32K ↔ 120K', precise: '16K ↔ 48K', economy: '48K ↔ 240K' }
    const PAID_LABEL = { always: '总是允许', 'cold-only': '只在冷时刻', off: '关闭' }
    const tokenText = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value).toLocaleString('en-US') : '关闭'
    const TIER_PANEL_CSS = `
.os-tier{font:14px/1.6 var(--dsw-font-family);color:var(--dsw-alias-label-primary);max-width:600px}
.os-tier h3{font-size:17px;font-weight:600;margin:0;letter-spacing:-.01em}
.os-tier p{margin:0}
.os-tier-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:16px}
.os-tier-head p{font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary);margin-top:4px;max-width:52ch}
.os-tier-chip{flex:none;display:inline-flex;align-items:center;gap:6px;font-size:11px;line-height:24px;padding:0 10px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary)}
.os-tier-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}
.os-tier-dot[data-active=true]{background:var(--dsw-alias-state-success-primary)}
.os-tier-options{display:grid;gap:10px;margin-bottom:16px}
.os-tier-option{display:grid;gap:2px;text-align:left;font:inherit;color:inherit;cursor:pointer;padding:12px 14px;border-radius:var(--dsw-radius-md);border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-settings-card-fill)}
.os-tier-option[data-active=true]{border-color:var(--dsw-alias-brand-primary);box-shadow:inset 3px 0 0 var(--dsw-alias-brand-primary)}
.os-tier-option:disabled{opacity:.6;cursor:default}
.os-tier-option:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.os-tier-option strong{font-size:14px;font-weight:600;display:flex;align-items:baseline;gap:8px}
.os-tier-option strong em{font-style:normal;font-size:11px;font-weight:400;color:var(--dsw-alias-label-secondary);border:1px solid var(--dsw-alias-border-l3);border-radius:999px;padding:0 8px;line-height:18px}
.os-tier-option span{font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.os-tier-option small{font-size:12px;line-height:19px;color:var(--dsw-alias-label-secondary);margin-top:4px}
.os-tier-numbers{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:10px 18px;margin:0;padding:14px 0 0;border-top:1px solid var(--dsw-alias-border-l3)}
.os-tier-numbers div{min-width:0}
.os-tier-numbers dt{font-size:11px;color:var(--dsw-alias-label-secondary)}
.os-tier-numbers dd{margin:2px 0 0;font-size:13px;font-variant-numeric:tabular-nums}
.os-tier-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l3)}
.os-tier-foot p{font-size:12px;color:var(--dsw-alias-label-secondary)}
.os-tier-toggle{display:flex;align-items:center;gap:10px;font-size:13px;cursor:pointer}
.os-tier-toggle input{width:40px;height:24px;accent-color:var(--dsw-alias-brand-primary)}
.os-tier-link{border:0;background:transparent;padding:4px 0;min-height:32px;font:inherit;font-size:12px;color:var(--dsw-alias-brand-primary);cursor:pointer;text-align:left}
.os-tier-link:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.os-tier-error{font-size:12px;color:var(--dsw-alias-state-error-primary,var(--dsw-alias-label-primary))}
.os-tier-hint{font-size:12px;color:var(--dsw-alias-label-secondary)}
`
    /** One page for every surface that configures context maintenance. */
    function createTierSettings(transport) {
      return function TierSettings({ link = null } = {}) {
        const idPrefix = React.useId()
        const [data, setData] = React.useState(null)
        const [error, setError] = React.useState('')
        const [notice, setNotice] = React.useState('')
        const [busy, setBusy] = React.useState(false)
        const alive = React.useRef(true)
        React.useEffect(() => () => { alive.current = false }, [])
        const load = React.useCallback(async () => {
          try {
            const value = await transport.call('status')
            if (alive.current) { setData(value || {}); setError('') }
          } catch (failure) { if (alive.current) setError(messageOf(failure)) }
        }, [])
        React.useEffect(() => { load() }, [load])
        const save = async patch => {
          setBusy(true); setNotice('')
          try {
            const value = await transport.call('settings', { operation: 'update', ...patch })
            if (!alive.current) return
            setData(previous => ({ ...previous, settings: value }))
            setNotice('已保存，从下一步开始生效。')
          } catch (failure) {
            if (alive.current) setNotice(`保存失败：${messageOf(failure)}`)
          } finally { if (alive.current) setBusy(false) }
        }
        const settings = data?.settings || null
        const schema = data?.settingsSchema
        const ready = Boolean(settings)
        const current = settings?.contextTier || 'balanced'
        const tiers = Array.isArray(schema?.tiers) && schema.tiers.length
          ? schema.tiers : TIER_ORDER.map(value => ({ value, label: value, help: '' }))
        const paidLabel = Object.fromEntries((schema?.paidSummary || []).map(row => [row.value, row.label]))
        const rows = settings ? [
          ['整理触发线', tokenText(settings.contextTriggerTokens)],
          ['压缩目标', tokenText(settings.contextTargetTokens)],
          ['硬水位', Number(settings.contextHardWatermarkTokens) > 0 ? tokenText(settings.contextHardWatermarkTokens) : '关闭'],
          ['付费摘要', paidLabel[settings.contextPaidSummary] || PAID_LABEL[settings.contextPaidSummary] || '—'],
          ['工作上限', tokenText(settings.contextWorkingLimitTokens)],
          ['热缓存回本窗口', `${Number(settings.contextWarmPaybackRequests) || 0} 个请求`],
        ] : []
        return h('section', { className: 'os-tier', 'aria-label': '源石压缩档位' },
          h('style', {}, TIER_PANEL_CSS),
          h('div', { className: 'os-tier-head' },
            h('div', {}, h('h3', {}, '源石 · 压缩档位'),
              h('p', {}, '档位决定什么时候整理、整理到多小，以及前缀还热的时候允不允许为摘要花钱。选一个就够 —— 下面列出的是它实际生效的值。')),
            h('span', { className: 'os-tier-chip' },
              h('span', { className: 'os-tier-dot', 'data-active': data?.enabled === true }),
              data?.enabled === true ? '工作中' : ready ? '已暂停' : '读取中')),
          error ? h('p', { className: 'os-tier-error', role: 'status' }, error) : null,
          !error && !ready ? h('p', { className: 'os-tier-hint', role: 'status' }, '正在读取当前设置…') : null,
          ready ? h(React.Fragment, {},
            h('div', { className: 'os-tier-options', role: 'radiogroup', 'aria-label': '压缩档位' },
              ...tiers.map(tier => {
                const active = current === tier.value
                return h('button', { key: tier.value, type: 'button', role: 'radio', 'aria-checked': active, 'data-active': active,
                  className: 'os-tier-option', disabled: busy,
                  onClick: () => { if (!active && !busy) save({ contextTier: tier.value }) } },
                  h('strong', {}, tier.label || tier.value, TIER_BADGE[tier.value] ? h('em', {}, TIER_BADGE[tier.value]) : null),
                  h('span', {}, TIER_BAND[tier.value] || ''),
                  tier.help ? h('small', {}, tier.help) : null)
              })),
            h('dl', { className: 'os-tier-numbers' }, ...rows.map(([label, value]) => h('div', { key: label },
              h('dt', {}, label), h('dd', {}, value)))),
            h('div', { className: 'os-tier-foot' },
              h('label', { className: 'os-tier-toggle', htmlFor: `${idPrefix}-autocontext` },
                h('input', { id: `${idPrefix}-autocontext`, type: 'checkbox', role: 'switch',
                  'aria-label': '自动压缩长对话', checked: settings.autoContext === true,
                  disabled: busy, onChange: event => save({ autoContext: event.target.checked }) }),
                h('span', {}, settings.autoContext === true ? '自动压缩长对话：开' : '自动压缩长对话：关')),
              link ? h('button', { type: 'button', className: 'os-tier-link', onClick: link.onClick }, link.label) : null),
            notice ? h('p', { role: 'status', className: 'os-tier-hint' }, notice) : null) : null)
      }
    }

    function createSettingsEntry(sidebarRight) {
      // The entry panel owns its transport for its own lifetime, like the sidebar tab.
      function MountedEntry(props) {
        const transport = React.useMemo(() => createTransport(), [])
        const TierSettings = React.useMemo(() => createTierSettings(transport), [transport])
        React.useEffect(() => () => transport.abortAll(), [transport])
        return h(TierSettings, props)
      }
      return function SettingsEntry({ close } = {}) {
        const [error, setError] = React.useState('')
        return h('div', {},
          h(MountedEntry, { link: { label: '打开源石设置', onClick: () => {
            if (!sidebarRight.mounted.getSnapshot()) { setError('请先打开一个聊天会话，再从原生侧栏选择“源石设置”。'); return }
            sidebarRight.openTab(NATIVE_TAB_KIND)
            close?.()
          } } }),
          error ? h('p', { className: 'os-tier-error', role: 'status', style: { padding: '0 0 16px' } }, error) : null)
      }
    }

    function apply(ctx) {
      const slots = ctx.get('slots')
      if (!slots?.inject || !slots?.register) throw new Error('源石客户端需要 DSH slots 服务。')
      const sidebarRightTabs = ctx.get('sidebarRightTabs')
      const sidebarRight = ctx.get('sidebarRight')
      if (!sidebarRightTabs?.register || !sidebarRight?.openTab || !sidebarRight?.mounted?.getSnapshot) throw new Error('源石客户端需要 DSH 原生侧栏服务。')
      const panel = createSettingsEntry(sidebarRight)
      const NativePanel = createNativePanel()
      ctx.effect(() => sidebarRightTabs.register(nativeTabDefinition()), 'origin-stone:native-tab')
      ctx.effect(() => slots.inject('sidebar.right.pane.tab', () => slots.register({ name: 'sidebar.right.pane.tab', key: NATIVE_TAB_ID }, NativePanel)), 'origin-stone:native-body')
      const activitySource = createActivitySource(createTransport())
      const monitor = createMonitorRoot(activitySource)
      ctx.effect(() => () => activitySource.close(), 'origin-stone:activity-source')
      ctx.effect(() => slots.inject('shell.overlay', () => slots.register({ name: 'shell.overlay', id: 'sakayorilove-origin-stone-monitor', order: 52 }, monitor)), 'origin-stone:monitor')
      function UsageView({ sessionId, useSessions }) {
        const state = typeof useSessions === 'function' ? useSessions(state => state) : null
        const sessionNames = Object.fromEntries(Object.entries(state?.byId || {}).map(([id, item], i) => [id, sessionName(item, { sessionId: id }, i)]))
        const Dashboard = React.useMemo(() => createAnalytics(createTransport({ sessionId })), [sessionId])
        return h(Dashboard, { key: sessionId, session: sessionId, title: sessionNames[sessionId] || '', sessionNames })
      }
      ctx.effect(() => slots.inject('conversation.view', () => slots.register({ name: 'conversation.view', id: 'sakayorilove-origin-stone-usage', order: 41, label: () => '源石用量', inject: sessionId => ({ sessionId }) }, UsageView)), 'origin-stone:usage-view')
      ctx.effect(() => slots.inject('settings.section', () => slots.register({ name: 'settings.section', id: 'sakayorilove-origin-stone', order: 52, label: () => '源石' }, panel)), 'origin-stone:settings')
    }
    return { apply, inject: ['slots', 'sidebarRightTabs', 'sidebarRight'], createPanel, createAnalytics, createTransport, createActivitySource, createMonitorRoot, createNativePanel, nativeTabDefinition, createSettingsEntry, createArchitectureView, createArchitectureController, V06_GLASS_CSS, V07_SETTINGS_CSS, ARCHITECTURE_CSS, setArchitectureEnabled, NATIVE_PANEL_CSS, NATIVE_TAB_ID, NATIVE_TAB_KIND, ActivityMonitor, ORIGIN_STONE_MONITOR_CSS, normalizeView, rowsOf, CSS }
  },
})
