/** Laurel runtime shared by the center panel: presentation state and panel activity.
 *  It owns no theme markup and no audio — 0.6 基石 is the only shell, wallpaper/shadow live in wallpaper.mjs. */
export function createWorkbenchRuntime({ ctx }) {
  const pc = createPresentationClient(), subscribers = new Set()
  let prefs = pc.getSnapshot(), layout, offPrefs, offPanel, dead = false
  function notify() { for (const fn of subscribers) fn(prefs) }
  function attachLayout() {
    if (dead) return
    let next
    try { next = ctx.get?.('layout') } catch {}
    if (!next?.panelInfo?.getSnapshot || !next?.panelInfo?.subscribe) return
    if (layout === next && offPanel) return
    offPanel?.(); layout = next; offPanel = layout.panelInfo.subscribe(() => {})
  }
  const api = {
    pc,
    getSnapshot: () => prefs,
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn) },
    attachLayout,
    start() {
      if (typeof document === 'undefined' || !document.body?.append) return () => { dead = true; pc.stop() }
      offPrefs = pc.subscribe(next => { prefs = next; notify() })
      attachLayout()
      void pc.load()
      return () => { dead = true; offPrefs?.(); offPanel?.(); pc.stop(); subscribers.clear() }
    },
  }
  return api
}
