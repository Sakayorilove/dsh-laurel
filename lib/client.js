/**
 * laurel-center · 客户端半边（多注册块，由 scripts/build-all-client.mjs 生成，不要直接改这个文件）
 *
 * 一个 classic script 里按顺序注册 1 个模块，每块独立函数作用域：
 *   - laurel-center  ← 内联 18 个源文件，入口 lib/client/index.mjs
 *
 * 标准控制中心只注册自身；商店模块独立下载，通过内容别名注册和独立子 Fiber 激活。
 * 已注册 factory 可以由原生客户端模块服务导入，不需要额外的 Loader 行。
 *
 * 改源码请改每个模块自己的文件，然后跑 pnpm run build:client。
 */

/* ================================================================== *
 * laurel-center
 * 内联源码（顺序即执行顺序）：
 *   - lib/client-kit.js
 *   - lib/change-result.js
 *   - lib/registry.js
 *   - lib/presentation-model.js
 *   - lib/client/control-center.css
 *   - lib/client/settings.css
 *   - lib/client/wallpaper.mjs
 *   - lib/client/appearance-controls.mjs
 *   - lib/client/settings-window.mjs
 *   - lib/client/center-v06/shell.mjs
 *   - lib/client/runtime.mjs
 *   - lib/client/settings.mjs
 *   - lib/client/center-v06-document.mjs
 *   - lib/client/center-panel.mjs
 *   - lib/client/library-state.mjs
 *   - lib/client/control-center.mjs
 *   - lib/client/module-runtime.mjs
 *   - lib/client/index.mjs
 * require 只用于 platform seed 表；块内符号不跨块共享。
 * ================================================================== */
/**
 * laurel-center · 客户端半边（由 scripts/build-client.mjs 生成，不要直接改这个文件）
 *
 * 改源码请改：
 *   - lib/client-kit.js
 *   - lib/change-result.js
 *   - lib/registry.js
 *   - lib/presentation-model.js
 *   - lib/client/control-center.css
 *   - lib/client/settings.css
 *   - lib/client/wallpaper.mjs
 *   - lib/client/appearance-controls.mjs
 *   - lib/client/settings-window.mjs
 *   - lib/client/center-v06/shell.mjs
 *   - lib/client/runtime.mjs
 *   - lib/client/settings.mjs
 *   - lib/client/center-v06-document.mjs
 *   - lib/client/center-panel.mjs
 *   - lib/client/library-state.mjs
 *   - lib/client/control-center.mjs
 *   - lib/client/module-runtime.mjs
 *   - lib/client/index.mjs
 * 然后跑 `npm run build`。
 */

window.__ModuleLoader__.load({
  id: "laurel-center",
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports

    const CLIENT_BUNDLE_VERSION = "1.10.2"

    /* ===== 以下为内联源码。kit 与插件代码共享同一个作用域， ===== */
    /* ===== 所以 kit 导出的符号在插件代码里可以直接用。      ===== */

    /* ---------- lib/client-kit.js ---------- */
    /**

     * Laurel 系列 · 浏览器半边 kit（源码，不是产物）

     *

     * ── 为什么这个文件是 ESM，而不是直接就是 bundle ──────────────────────────

     * 客户端半边**不能** `require` 任意包。官方模块系统的解析顺序写死了：

     *

     *   platform seed 表（React / Cordis / 静态 UI 库）

     *   → 已物化的模块 → boot graph 的行 → 已注册的 factory

     *   其余一律抛 `require("x") missed the module table`。

     *

     * （出处：`@deepseek-ai/dsh-client-modules` 的 README「Sharing modules」与

     *  `lib/client.js` 的 resolution 实现。）

     *

     * 所以客户端代码**没法靠 npm 依赖共享**，只能在打包时把 kit **内联**进各自的

     * bundle。这就是本文件存在的理由：它是源码，由 `scripts/build-client.mjs`

     * 拼进 `lib/client.js`，运行时零依赖、跨包零依赖。

     *

     * ── kit 里为什么一个顶层 import 都没有 ──────────────────────────────────

     * 拼接出来的产物必须是一个自包含的 CJS factory 闭包，不能出现 ESM 语法

     * （`import`/`export` 会被当成 ESM 解析而崩）。所以：

     *   - 本文件用 ESM 写只是为了给编辑器/Node 看；

     *   - 它 export 的每个函数都**只讲闭包内可见的东西**（不 import 任何模块）；

     *   - 构建脚本会把 `export ` 关键字剥掉再拼进 factory。

     * 这个约定靠 `tests/verify-plugin.mjs` 的「kit 无顶层 import」断言守住。

     */

    /**

     * kit 的版本。产物里会带一行注释，出问题时一眼能看出用的是哪版 kit。

     * 改 kit 就动这里，方便事后对版本。

     */
    const CLIENT_KIT_VERSION = 1

    /* ------------------------------------------------------------------ *

     * 1. 与宿主数据面通讯

     * ------------------------------------------------------------------ */

    /**

     * 调宿主端点。**统一处理 `{ ok, data }` / `{ ok, error }` 形状**，

     * 失败时抛出真正的 Error（带上后端给的 error 文本），而不是让调用方

     * 自己去判断 `res.ok` —— 那是每个插件都会写错一次的地方。

     *

     * @param {string} api 端点前缀，例如 '/laurel'

     * @param {string} path 子路径，例如 '/config'

     * @param {{ method?: string, body?: unknown, timeoutMs?: number }} [options]

     */
    async function requestJSON(api, path, options = {}) {
      const method = options.method ?? 'GET'
      const init = { method, headers: {} }
      if (options.body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(options.body)
      }
      // 超时是必须的：宿主端点不通时不要把这个 Promise 永远挂着。

      const controller = typeof AbortController === 'function' ? new AbortController() : null
      if (controller) init.signal = controller.signal
      const timer = controller
        ? setTimeout(() => controller.abort(), options.timeoutMs ?? 8000)
        : null
      try {
        const response = await fetch(`${api}${path}`, init)
        const payload = await response.json().catch(() => null)
        if (!payload || payload.ok !== true) {
          throw new Error(payload?.error ? String(payload.error) : `HTTP ${response.status}`)
        }
        return payload.data
      } finally {
        if (timer !== null) clearTimeout(timer)
      }
    }

    /**

     * 读一次生效配置。读不到**不抛**，返回 null，让调用方退回内置默认值继续工作。

     * 通知这类插件"配置读不到就整个哑掉"是最糟的失败模式。

     */
    async function loadConfig(api, log) {
      try {
        const data = await requestJSON(api, '/config')
        return data?.config ?? null
      } catch (error) {
        log?.('config-load-failed', error?.message ?? String(error))
        return null
      }
    }

    /**

     * 落一条事件到宿主。**永不抛** —— 记日志失败不许影响插件主流程。

     * @returns {Promise<boolean>} 是否成功送达

     */
    async function reportEvent(api, event, log) {
      try {
        await requestJSON(api, '/event', { method: 'POST', body: event })
        return true
      } catch (error) {
        log?.('event-report-failed', error?.message ?? String(error))
        return false
      }
    }

    /* ------------------------------------------------------------------ *

     * 2. 运行环境探测（设置页的「运行状态」那一块全靠它）

     * ------------------------------------------------------------------ */

    /**

     * 探测当前环境能力。设置页要显示"页面来源 / 通知权限 / 订阅挂上没"，

     * 排错时这几项是最先要看的 —— 所以做成一个现成的快照函数。

     */
    function probeEnvironment(NotificationCtor) {
      const origin = (() => {
        try { return typeof location !== 'undefined' ? String(location.origin) : null } catch { return null }
      })()
      const supported = typeof NotificationCtor === 'function'
      let permission = null
      try { permission = supported ? String(NotificationCtor.permission) : null } catch { /* 拿不到就算了 */ }
      let visibility = null
      let focused = null
      try {
        if (typeof document !== 'undefined') {
          visibility = String(document.visibilityState ?? '')
          focused = typeof document.hasFocus === 'function' ? document.hasFocus() : null
        }
      } catch { /* 拿不到就算了 */ }
      return { origin, supported, permission, visibility, focused }
    }

    /**

     * 申请通知权限。**必须由一次真实用户手势触发**，浏览器才认

     * （权限默认是 'default'，程序主动申请会被拒）。

     * 桌面壳一律放行，不用管。

     */
    async function ensurePermission(NotificationCtor) {
      try {
        if (typeof NotificationCtor !== 'function') return 'unsupported'
        if (NotificationCtor.permission === 'granted') return 'granted'
        if (typeof NotificationCtor.requestPermission !== 'function') return NotificationCtor.permission
        return String(await NotificationCtor.requestPermission())
      } catch {
        return 'error'
      }
    }

    /* ------------------------------------------------------------------ *

     * 3. 小工具：节流（通知类插件一定会用到）

     * ------------------------------------------------------------------ */

    /**

     * 造一个"每个 key 各自计时"的节流闸门。

     *

     * 除了每条 key 的最小间隔，还叠了一条**全局底线**：防止一串不同会话

     * 的事件在同一瞬间连着响成一片。两者都要满足才放行。

     *

     * @param {() => number} now 取当前时间（毫秒）。注入进来是为了测试能控制时间。

     * @param {number} throttleSeconds 每个 key 的最小间隔（秒）

     * @param {number} globalFloorMs 全局底线（毫秒）

     */
    function createThrottle(now, throttleSeconds, globalFloorMs = 2000) {
      const lastPerKey = new Map()
      let lastAny = -Infinity
      return {
        /**

         * @param {string} key 节流键（会话 id）

         * @returns {{ allowed: true } | { allowed: false, reason: string, retryInMs: number }}

         */
        check(key) {
          const t = now()
          const since = t - lastAny
          if (since < globalFloorMs) {
            return { allowed: false, reason: 'global', retryInMs: globalFloorMs - since }
          }
          const prev = lastPerKey.get(key)
          const gap = (throttleSeconds > 0 ? throttleSeconds : 0) * 1000
          if (prev !== undefined && t - prev < gap) {
            return { allowed: false, reason: 'per-key', retryInMs: gap - (t - prev) }
          }
          return { allowed: true }
        },
        /** 放行之后调用，记账。 */
        mark(key) {
          const t = now()
          lastPerKey.set(key, t)
          lastAny = t
        },
        reset() {
          lastPerKey.clear()
          lastAny = -Infinity
        },
      }
    }

    /* ------------------------------------------------------------------ *

     * 4. 文案（双语的最小骨架）

     * ------------------------------------------------------------------ */

    /**

     * 挑一份文案。`language: 'auto'` 时看浏览器语言，**中文才算 zh**，

     * 其它一律落到 en —— 比"猜一门最像的"更好predictable。

     *

     * @param {{ zh: object, en: object }} table

     * @param {string} language 'auto' | 'zh' | 'en'

     */
    function pickText(table, language) {
      if (language === 'zh') return table.zh
      if (language === 'en') return table.en
      let langs = []
      try {
        langs = [navigator.language, ...(navigator.languages ?? [])]
      } catch { /* 非浏览器环境 */ }
      const isZh = langs.some((tag) => typeof tag === 'string' && tag.toLowerCase().startsWith('zh'))
      return isZh ? table.zh : table.en
    }

    /**

     * 正文截断。先按字符数砍，再补省略号 —— 且**省略号算在长度里**，

     * 免得"限 140 字"最后出来 141 个字。

     */
    function truncateBody(text, maxChars) {
      const s = typeof text === 'string' ? text : ''
      const max = Number.isFinite(maxChars) && maxChars > 0 ? Math.floor(maxChars) : 140
      if (s.length <= max) return s
      if (max <= 1) return s.slice(0, max)
      return `${s.slice(0, max - 1)}…`
    }

    /* ------------------------------------------------------------------ *

     * 4.5 跨 realm 安全的容器读取（这是个真踩过的坑，别删）

     * ------------------------------------------------------------------ */

    /**

     * 把「一个 Map 或者一个普通对象」统一读成 Map。

     *

     * ── 为什么不能用 `x instanceof Map` ─────────────────────────────────────

     * 客户端 bundle 与宿主跑在**不同的 realm**（iframe / vm / 不同 window），

     * 跨 realm 拿到的 Map `instanceof Map` 是 **false**：

     *

     *     Object.prototype.toString.call(m) === '[object Map]'   // 真的

     *     m.size === 3                                          // 真的

     *     m instanceof Map                                      // false ← 陷阱

     *

     * 于是 `snapshot instanceof Map ? snapshot : new Map(Object.entries(snapshot))`

     * 会走进 else 分支，把**一个有内容的 Map 换成空 Map** —— 不报错，

     * 只是永远什么都不发生。这类"安静地不工作"最难查。

     *

     * 好在这个坑有安全的探测方式：Map 的 `forEach` 回调签名是 `(value, key, map)`，

     * 而普通对象的 `forEach` 来自 Array.prototype，签名是 `(value, index, array)`。

     * 两者靠 `arguments.length` 区分不可靠，但**鸭子类型 + toString 标签**很可靠。

     */
    function toMap(value) {
      if (value === null || value === undefined) return new Map()
      // 同 realm、以及大部分跨 realm 的 Map 都走这条快路：

      // Map 的实例方法（get/size/forEach）在跨 realm 时仍然可用，只是 instanceof 失效。

      if (typeof value.get === 'function' && typeof value.forEach === 'function' && typeof value.size === 'number') {
        return value
      }
      // 只剩一种可能：普通对象（形如 { sessionId: status }）。

      if (typeof value === 'object') return new Map(Object.entries(value))
      return new Map()
    }

    /* ------------------------------------------------------------------ *

     * 5. 设置页

     * ------------------------------------------------------------------ */

    /**

     * 注册一块设置区。

     *

     * 设置页是**插槽**，不是独立路由 —— 这是 DSH 客户端的约定。

     * 用 `ctx.effect` 包起来，这样插件被停用时这块 UI 会跟着干净地撤掉。

     *

     * ── 两路注册（2026-10-13 起）────────────────────────────────────────────

     * 默认是「先聚合、再兜底」：

     *   • 装载机在  → 注册进 `laurel-center.module`。设置内容出现在「Laurel总控」

     *                 里对应的那张模块卡片下，不再单独占一条设置页导航；

     *   • 装载机不在 → 照旧注册进 `settings.section`，自己单独一条，行为跟以前一样。

     *

     * 为什么必须两路都在：插槽系统里「声明即独占渲染权」—— 只有声明某个 key 的

     * 条目才能渲染它。聚合插槽是**装载机**声明的，所以只要用户没装装载机、

     * 只单独装了某个模块，聚合那条路永远等不到声明；只留它，设置页就整块消失。

     *

     * 为什么不用「等几百毫秒看看父级在不在」那种定时器：装载机和模块谁先加载是

     * 宿主决定的，猜时间必然有一头是错的。这里两个 `inject` 同时挂着 —— 谁先成立

     * 谁生效，聚合一旦成立就把独立那份**撤掉**（否则会同时出现在两处）。

     * 于是加载顺序怎么排都收敛到同一个结果。

     *

     * 依赖的客户端服务必须同时在 `package.json` 的 `dsh.client.inject` 里声明

     * （至少要有 `@deepseek-ai/dsh-client-ui-settings`），否则 boot graph 里

     * 没有顺序边，插槽可能还没注册就被调用。

     *

     * @param {object} ctx cordis 客户端上下文

     * @param {object} options

     * @param {string} options.id 设置页条目 id（模块自己定的那个，如 'prompt-forge'）

     * @param {number} [options.order] 同一插槽内的排序

     * @param {() => string} options.label 标题；函数形式，这样能跟着当前语言走

     * @param {any} options.component 设置页组件

     * @param {any} options.slots `ctx.slots`

     * @param {string} [options.slot] 显式指定注册到哪个插槽。给了就**只走这一路**，

     *        不做聚合/兜底的自动选择 —— 装载机自己用它注册到 `settings.section`。

     * @param {object} [options.children] 注册时一并声明的子插槽表。

     *        只有插槽的**声明者**用得上（装载机用它把 `laurel-center.module` 声明出来）。

     */
    function registerSettingsSection(ctx, options) {
      const { id, order = 50, label, component, slots, slot, children } = options
      if (!slots?.inject || !slots?.register) {
        throw new Error(`laurel-kit: 拿不到 slots 服务，无法注册设置页（${id}）`)
      }

      /** 聚合插槽名。由装载机声明；模块注册进来后，总控台负责渲染。 */
      const GROUP = 'laurel-center.module'
      const extra = children === undefined ? {} : { children }
      const put = (name) => slots.register({ name, id, order, label, ...extra }, component)

      // 显式指定了插槽：单路注册，不猜。

      if (slot !== undefined) {
        return ctx.effect(() => slots.inject(slot, () => put(slot)), `${id}.settings-section`)
      }

      // 默认：优先聚合进「Laurel总控」，父级不在就退回独立设置页。

      return ctx.effect(() => {
        let grouped = null
        let standalone = null
        // 装载机声明了聚合插槽 → 收进去，并把独立那份撤掉（否则会同时出现在两处）。

        const offGroup = slots.inject(GROUP, () => {
          if (grouped) return () => {}
          if (standalone) { standalone(); standalone = null }
          grouped = put(GROUP)
          return () => { grouped?.(); grouped = null }
        })
        // 兜底：没有装载机时，照旧自己占一条设置页导航。

        const offStandalone = slots.inject('settings.section', () => {
          if (grouped) return () => {}   // 已经聚合了，别再占一条

          if (standalone) return () => {}
          standalone = put('settings.section')
          return () => { standalone?.(); standalone = null }
        })
        // `?.()`：`slots.inject` 的契约是返回一个 disposer，但测试替身和更早的宿主

        // 未必给。卸载时抛一句「offGroup is not a function」会把整个卸载流程带塌，

        // 而这里本来就没有必须成功的副作用。

        return () => { offGroup?.(); offStandalone?.() }
      }, `${id}.settings-section`)
    }


    /* ---------- lib/change-result.js ---------- */
    /**

     * Laurel-Center · 原生 ChangeResult 的唯一解释器（宿主与客户端共用）

     *

     * ── 为什么单独一个文件（第二轮 F2）────────────────────────────────────────

     * 第一轮里「宿主半边」和「客户端半边」**各自**把原生 `application` 字符串翻成

     * 自己的 outcome。两套翻译必然漂移，实测已经漂了三处：

     *   · 四项都 restart-required、逐项记 partial，bulk 却只看 failure → 整体变 success

     *   · 写盘成功但 reload 失败（application:failed / changed:true）→ 被当成 saved:false

     *   · native 返回 undefined（协议缺字段）→ application:unknown，却给 ok/saved:true

     * 所以解释只写一遍：本文件是**纯函数、零依赖**，被

     *   · `lib/host.js`（宿主半边）直接 import

     *   · `lib/client/index.mjs`（客户端半边）经 `scripts/build-client.mjs` 内联

     * 同时引用。两个通道因此拿到同一份结果矩阵。

     *

     * ── 保存与应用是两件事 ────────────────────────────────────────────────────

     * 宿主 `pluginManager.setPluginEnabled` 的合同是「先写 profile 的

     * cordis.patch.yml（用户层），再 reload/HMR」。所以：

     *   saved   —— 用户层配置**确实**写成了我们要的目标值（要能核对，不能靠猜）

     *   applied —— 宿主在**本进程内**已经把它应用上（HMR 可用且 reload 成功）

     * `changed:true` 只说明宿主改过文件，**不等于**目标值就是我们要的；

     * 真正的确认是回读当前 patch 的目标值（见 `confirmTarget`）。

     *

     * ── 未知不是成功 ──────────────────────────────────────────────────────────

     * application 不认识（协议缺字段 / 未来新增值）时，`outcome` 是 `unknown`，

     * `saved` 是 `null`（未知）而不是 `true`。宁可让用户看到「未确认」，

     * 也不许把「没读懂」伪装成「保存好了」。

     *

     * 产物形状：`__ModuleLoader__.load({ id, factory })` 的 CJS 闭包。

     * 所以本文件**不能**出现顶层 `import`，`export` 会被构建脚本剥掉。

     */

    /** 宿主可能给出的 application 值（本机 asar 实测）。 */
    const APPLICATIONS = ['applied', 'restart-required', 'overridden', 'failed', 'cancelled']

    /** 逐项 outcome。`unknown` 不是 `success`，也不许折成 `success`。 */
    const OUTCOMES = ['success', 'partial', 'failure', 'unknown']

    /**

     * 归一化原生 application：不认识的一律 `unknown`（不是 applied）。

     * @param {unknown} value

     * @returns {'applied'|'restart-required'|'overridden'|'failed'|'cancelled'|'unknown'}

     */
    function normalizeApplication(value) {
      return typeof value === 'string' && APPLICATIONS.indexOf(value) >= 0 ? value : 'unknown'
    }

    /** 逐项结果里「为什么不是干脆的成功」的稳定原因码。 */
    const REASONS = {
      applied: 'applied',
      restartRequired: 'restart-required',
      overridden: 'overridden',
      reloadFailed: 'reload-failed',
      writeFailed: 'write-failed',
      cancelled: 'cancelled',
      applicationUnknown: 'application-unknown',
      unconfirmed: 'unconfirmed',
      nativeError: 'native-error',
      // 原生调用**没在限期内回执**（宿主被安装/重载占住）。见 interpretRpcTimeout。

      hostBusy: 'host-busy',
      // 因为前一项就没回执，这一项**根本没执行**。不许当成失败，也不许当成成功。

      notAttempted: 'not-attempted',
    }

    /**

     * 解释一次原生调用结果。

     *

     * @param {any} raw 原生返回值（可能是 undefined / 缺字段 / 抛异常后的占位）

     * @param {{

     *   requested?: boolean,

     *   confirmTarget?: boolean | null,

     *   transportError?: string | null,

     * }} [options]

     *   `confirmTarget` —— 操作后**回读当前 patch 的目标值**是否等于 requested：

     *     true  = 回读确认目标值就是我们要的

     *     false = 回读确认目标值不是我们要的

     *     null  = 回读不了（文件读不到 / 没有用户层可读）→ 不当作确认

     *   `transportError` —— 连原生调用都没送达（服务不可用、抛异常）

     * @returns {{

     *   application: string, outcome: 'success'|'partial'|'failure'|'unknown',

     *   saved: boolean | null, applied: boolean, changed: boolean,

     *   reason: string, code: string, restartHelps: boolean, diagnostic: string | null,

     * }}

     */
    function interpretChangeResult(raw, options = {}) {
      const application = normalizeApplication(raw?.application)
      const changed = raw?.changed === true
      const requested = options.requested
      const confirmTarget = options.confirmTarget === true ? true : options.confirmTarget === false ? false : null
      const diagnostic = stringOrNull(raw?.error?.diagnostic ?? raw?.error?.message ?? options.transportError)
      const nativeCode = typeof raw?.error?.code === 'string' ? raw.error.code : null

      const base = { application, changed, restartHelps: false, diagnostic }

      // 1) 连原生通道都没走到（服务不可用 / 抛异常）：什么都没保存。

      if (options.transportError !== undefined && options.transportError !== null) {
        return { ...base, outcome: 'failure', saved: false, applied: false, reason: REASONS.nativeError, code: nativeCode ?? 'transport-error' }
      }

      // 2) 明确失败 / 取消：默认没保存；只有「回读确认目标值已到位」才认保存成功。

      if (application === 'failed' || application === 'cancelled') {
        if (application === 'failed' && confirmTarget === true) {
          // 实测场景：patch 已写成 disabled:false，随后 reload 抛错 → application:failed。

          // 保存是真的，应用失败也是真的，两个事实都要留下。

          return { ...base, outcome: 'partial', saved: true, applied: false, reason: REASONS.reloadFailed, code: nativeCode ?? 'reload-failed' }
        }
        return {
          ...base,
          outcome: 'failure',
          saved: false,
          applied: false,
          reason: application === 'cancelled' ? REASONS.cancelled : REASONS.writeFailed,
          code: nativeCode ?? application,
        }
      }

      // 3) applied：保存 + 本进程应用，都成立。

      if (application === 'applied') {
        return { ...base, outcome: 'success', saved: true, applied: true, reason: REASONS.applied, code: 'ok' }
      }

      // 4) restart-required：配置写下去了，本进程没应用（要重启才生效）。

      if (application === 'restart-required') {
        return { ...base, outcome: 'partial', saved: true, applied: false, reason: REASONS.restartRequired, code: 'ok', restartHelps: true }
      }

      // 5) overridden：有更高层覆盖压着。重启**不保证**解决，不能给「重启后生效」。

      if (application === 'overridden') {
        return { ...base, outcome: 'partial', saved: true, applied: false, reason: REASONS.overridden, code: 'overridden', restartHelps: false }
      }

      // 6) 协议缺字段 / 不认识的值。不许当成功。

      if (confirmTarget === true) {
        // 目标值确实到位了，但应用结果没读懂 → 保存成立、应用未确认。

        return { ...base, outcome: 'partial', saved: true, applied: false, reason: REASONS.applicationUnknown, code: 'application-unknown' }
      }
      return {
        ...base,
        outcome: 'unknown',
        saved: confirmTarget === false ? false : null,
        applied: false,
        reason: confirmTarget === false ? REASONS.writeFailed : REASONS.unconfirmed,
        code: 'application-unknown',
      }
    }

    /** 回读断线 / 操作后读不回来时的统一结论：操作回执收到了，当前状态没确认。 */
    function interpretReadbackFailure(raw, options = {}) {
      const application = normalizeApplication(raw?.application)
      const changed = raw?.changed === true
      const diagnostic = stringOrNull(raw?.error?.diagnostic ?? raw?.error?.message ?? options.transportError)
      const known = application === 'failed' || application === 'cancelled'
      return {
        application,
        outcome: known ? 'failure' : 'unknown',
        saved: known ? false : null,
        applied: false,
        changed,
        reason: known ? REASONS.writeFailed : REASONS.unconfirmed,
        code: known ? (typeof raw?.error?.code === 'string' ? raw.error.code : application) : 'unconfirmed',
        restartHelps: false,
        diagnostic,
      }
    }

    /**

     * 原生调用**没在限期内回执**时的结论。

     *

     * ── 为什么需要它（2026-10-12 实测的真事故）─────────────────────────────────

     * 宿主 `pluginManager.setPluginEnabled` 第一件事是拿 profile 的写锁

     * （`withFileLock(<profile>/package.json, { waitMs: 120000 })`），而**任何**插件安装

     * （`installBundle`）整个 pnpm 运行都握着同一把锁。安装不结束，开关一个回执都拿不到。

     * 更糟的是 pnpm 11.x 有已知缺陷：打完 `Done in Xs` 之后进程**不退出**

     * （上游 pnpm/pnpm#12297、#13617），宿主只能靠 10 分钟空闲看门狗兜底强杀 ——

     * 这段窗口里同样是死等。用户看到的症状就是「点开关就卡死」。

     *

     * 停止等待**不等于**操作失败：调用只是没等到回执，宿主可能仍在执行。

     * 所以 saved 是 null（未知）、outcome 是 unknown、reason 单列 host-busy，

     * 让界面说「结果未确认」，绝不编一个成功或失败出来。

     *

     * @param {{ waitedMs?: number, diagnostic?: string }} [options]

     */
    function interpretRpcTimeout(options = {}) {
      const waited = Number.isFinite(options.waitedMs) ? Math.round(options.waitedMs / 1000) : null
      return {
        application: 'unknown',
        outcome: 'unknown',
        saved: null,
        applied: false,
        changed: false,
        reason: REASONS.hostBusy,
        code: 'host-busy',
        restartHelps: false,
        diagnostic: stringOrNull(options.diagnostic)
          ?? (waited === null ? 'native call did not answer before the deadline' : `native call did not answer within ${waited}s`),
      }
    }

    /**

     * 因为**前一项就没拿到回执**而根本没执行的那几项。

     * 既不是失败（没试过），也不是成功（没发生），所以 outcome 是 unknown。

     */
    function interpretNotAttempted() {
      return {
        application: 'unknown',
        outcome: 'unknown',
        saved: null,
        applied: false,
        changed: false,
        reason: REASONS.notAttempted,
        code: 'not-attempted',
        restartHelps: false,
        diagnostic: null,
      }
    }

    /** 逐项汇总：任何 partial/unknown 都不许被折成 success（F2 的第 1 条）。 */
    function summarizeChange(items) {
      const list = Array.isArray(items) ? items : []
      const counts = { success: 0, partial: 0, failure: 0, unknown: 0 }
      for (const item of list) {
        const outcome = itemOutcome(item)
        counts[outcome] += 1
      }
      let outcome = 'success'
      if (list.length === 0) outcome = 'success'
      else if (counts.failure === list.length) outcome = 'failure'
      else if (counts.failure > 0) outcome = 'partial'
      else if (counts.unknown > 0) outcome = 'partial'
      else if (counts.partial > 0) outcome = 'partial'
      return { outcome, total: list.length, succeeded: counts.success, partial: counts.partial, failed: counts.failure, unknown: counts.unknown }
    }

    /** 逐项 outcome。已经解释过的直接用；裸 item 按 ok/hostApplied 兼容旧形状。 */
    function itemOutcome(item) {
      if (item && OUTCOMES.indexOf(item.outcome) >= 0) return item.outcome
      if (!item?.ok) return 'failure'
      return item.hostApplied ? 'success' : 'partial'
    }

    /** 逐项结果 → 展示用的稳定原因码（客户端文案按它选）。 */
    function reasonOf(item) {
      if (typeof item?.reason === 'string' && item.reason.length > 0) return item.reason
      return itemOutcome(item)
    }

    /** 原因码 → locale key。键名用驼峰，原因码用连字符，所以必须显式映射，不能拼字符串。 */
    const REASON_TEXT_KEY = {
      'restart-required': 'reason.restartRequired',
      'overridden': 'reason.overridden',
      'reload-failed': 'reason.reloadFailed',
      'application-unknown': 'reason.applicationUnknown',
      'unconfirmed': 'reason.unconfirmed',
      'write-failed': 'reason.writeFailed',
      'cancelled': 'reason.cancelled',
      'unaddressable': 'reason.unaddressable',
      'host-busy': 'reason.hostBusy',
      'not-attempted': 'reason.notAttempted',
    }

    /** 一条逐项结果 → 用户可读的一句话。取不到翻译就退回机器码（不编造）。 */
    function reasonTextOf(item, t) {
      const reason = reasonOf(item)
      const key = REASON_TEXT_KEY[reason]
      if (key !== undefined) {
        const text = t(key)
        if (text !== key) return text
      }
      return item?.code ?? reason
    }

    /**

     * 把一次操作的 notice 渲染成**可见文案**。

     *

     * 这是纯函数，放在共用文件里是为了让「界面显示什么」可被离线检查：

     * 客户端半边调它，检查脚本也调**同一份**，不用在探针里重写一遍渲染逻辑

     * （重写就会掩盖键名对不上这类错误 —— 第一轮就踩过 reason 连字符 vs 驼峰）。

     *

     * @param {object} notice

     * @param {(key: string, params?: object) => string} t locale 绑定

     */
    function formatNotice(notice, t) {
      if (!notice) return null
      // 还在等：界面没有进度条，等久了必须有一行字，否则看起来就是死了。

      if (notice.pending === true) return t('notice.busyWaiting')
      // **连回执都没拿到**（宿主被安装/重载占住）：最优先，且绝不能说成「已生效」。

      // 注意顺序必须在 readbackOk 之前 —— 超时时我们连读回执都没做，

      // 走 readbackOk 分支会误报成「回执已收到」。

      if (notice.hostBusy === true) {
        const items = notice.items ?? []
        // 「未执行」的项单独说 —— 它们既没成功也没失败，混进主语里会让人以为试过了。

        const attempted = items.filter((i) => i.reason !== REASONS.notAttempted)
        const skipped = items.filter((i) => i.reason === REASONS.notAttempted)
        const names = attempted.map((i) => t('plugin.' + i.id)).join('、') || t('section.title')
        const base = t('notice.hostBusy', { names, seconds: notice.waitedSeconds ?? 0 })
        if (skipped.length === 0) return base
        return `${base} ${t('notice.notAttempted', { names: skipped.map((i) => t('plugin.' + i.id)).join('、') })}`
      }
      // 回读失败：回执收到了，但当前状态没确认 —— 绝不追加「已生效」。

      if (notice.readbackOk === false) {
        const failed = (notice.items ?? []).filter((i) => i.outcome === 'failure')
        const head = t('notice.unconfirmed')
        if (failed.length === 0) return head
        return `${head} ${t('notice.failure', { detail: failed.map((f) => failureDetailOf(f, t)).join('；') })}`
      }
      if (notice.outcome === 'success') return t('notice.success')
      if (notice.outcome === 'failure') {
        const detail = (notice.items ?? []).map((i) => failureDetailOf(i, t)).join('；')
        return t('notice.failure', { detail })
      }
      // partial / unknown：逐项说清「为什么不是干脆的成功」

      const notable = (notice.items ?? []).filter((i) => i.outcome !== 'success')
      if (notable.length === 0) return t('notice.partial')
      return `${t('notice.partialHeader')}${notable.map((i) => `${t('plugin.' + i.id)}：${reasonTextOf(i, t)}`).join('；')}`
    }

    function stringOrNull(value) {
      if (value === null || value === undefined) return null
      const text = String(value)
      return text.length > 0 ? text : null
    }

    /** 压成一行 + 限长（诊断里常有换行、路径和长栈）。 */
    function oneLine(value, max = 200) {
      if (value === null || value === undefined) return null
      const text = String(value).replace(/\s+/g, ' ').trim()
      if (text.length === 0) return null
      return text.length > max ? text.slice(0, max - 1) + '…' : text
    }

    /**

     * 稳定 code → locale key。**只给 Laurel 自己产的 code 用。**

     *

     * 宿主产的码（`operation-error` / `unknown-plugin` / `incompatible-version` …）

     * 一律**不进这张表** —— 它们的文案是宿主自己管的，我们不该替它翻译；

     * 而且它们真正的信息在 `diagnostic` 里（见 failureDetailOf）。

     */
    const CODE_TEXT_KEY = {
      'package-missing': 'code.packageMissing',
    }

    /**

     * 一项失败 → 给用户看的短句。**必须带上 diagnostic。**

     *

     * ── 为什么（2026-10-15 实测的真事故）───────────────────────────────────────

     * 宿主 `pluginManager` 把**任何非它自己预期的异常**都兜底成 `code: 'operation-error'`

     * （asar 里 `managementError()`：`if (!(error instanceof ManagementFailure)) return

     * { code: 'operation-error', diagnostic: messageOf(error) }`），真实原因**只**放在

     * `error.diagnostic` 里。

     *

     * 只显示 code 的话，用户看到的是「操作未成功：自动继续:operation-error」——

     * 一个字的原因都没有，只能来问人。实测那次的原因其实写得很清楚：

     * 那个包还没装进 profile，loader 解析不到它，reload 就抛了。

     *

     * 所以：Laurel 自己的码给一句人话（CODE_TEXT_KEY），宿主的码把它给的

     * diagnostic 附在括号里。diagnostic 可能带路径和栈，压成一行并截断，

     * 免得把那一行提示撑破（界面上它只是一行文字，没有折叠）。

     */
    function failureDetailOf(item, t) {
      const head = `${t('plugin.' + item.id)}:${item.code}`
      const parts = []
      const key = CODE_TEXT_KEY[item?.code]
      if (key !== undefined) {
        const text = t(key)
        if (text !== key) parts.push(text)
      }
      const diagnostic = oneLine(item?.diagnostic)
      if (diagnostic !== null) parts.push(diagnostic)
      return parts.length === 0 ? head : `${head}（${parts.join('；')}）`
    }


    /* ---------- lib/registry.js ---------- */
    /**

     * Built-in catalog seed and release inputs, not the complete runtime catalog.

     * id is the stable store/switch identity; dir is the source/archive directory; entry is the package name.

     * clientId identifies the original factory; managed clients use a content-based alias.

     * settingsId must match the module settings slot. Keep built-in titles/descriptions aligned with locale.

     * New official catalog entries can appear without rebuilding Center.

     */

    /** @typedef {{ zh: string, en: string }} SubPluginText */
    /**

     * `settingsId` 是模块设置页在聚合插槽里的条目 id；`null` 表示这个模块**没有设置页**

     * （例如只挂宿主钩子、或设置完全由模块行 config 决定）。没有设置页的模块仍可开关，

     * 控制中心只在详情里说明"没有可调设置"，不会去渲染一个空插槽。

     *

     * @typedef {{ id: string, dir: string, entry: string, clientId: string, title: SubPluginText, desc: SubPluginText, defaultOn: boolean, settingsId: string | null, client?: boolean }} SubPlugin

     */

    /** @type {SubPlugin[]} */
    const SUB_PLUGINS = [
      {
        id: 'laurel',
        saveMode: 'instant',
        summary: { zh: '提醒提问、审批与完成事件。', en: 'Alerts for questions, approvals and completion.' },
        scope: { zh: '只负责把需要你处理的事件送到前台卡片或系统通知。', en: 'Delivers events through in-app cards or system notifications.' },
        category: 'experience', order: 50, keywords: ['通知', '提醒', 'notification'],
        dir: 'laurel',
        entry: 'laurel',
        clientId: 'laurel',
        settingsId: 'laurel',
        title: { zh: 'Laurel 通知', en: 'Laurel Notifications' },
        desc: { zh: '提醒提问、审批和完成事件。', en: 'Get reminders for questions, approvals, and completed work.' },
        defaultOn: false,
      },
      {
        id: 'prompt-forge',
        saveMode: 'instant',
        summary: { zh: '把草稿按模板改写或重组。', en: 'Rewrite or reorganize a draft with templates.' },
        scope: { zh: '只管草稿本身：给出逐条可接受/拒绝的修改、撤销记录与原稿保留；不替你发送，不改历史消息，也不决定用哪家模型。', en: 'Only works on the draft: reviewable edit-by-edit changes, undo journal and kept originals. It does not send anything, rewrite history, or choose a model.' },
        category: 'experience', order: 30, keywords: ['提示词', '改写', '模板', 'prompt', 'forge'],
        dir: 'dsh-prompt-forge',
        entry: 'dsh-prompt-forge',
        clientId: 'dsh-prompt-forge',
        settingsId: 'dsh-prompt-forge',
        title: { zh: '草稿锻造台', en: 'Prompt forge' },
        desc: { zh: '输入框旁的草稿锻造台：按模板改写或重组，逐条接受或拒绝，保留原稿与撤销记录。', en: 'A forge beside the composer: rewrite or reorganize a draft with templates, accept or reject each edit, keep the original and an undo journal.' },
        defaultOn: false,
      },
      {
        id: 'evidence-gate',
        saveMode: 'instant',
        summary: { zh: '要求执行型请求在收尾时交证据。', en: 'Make execution turns state their evidence.' },
        scope: { zh: '只在执行型请求的最后一条用户消息末尾追加固定验收契约（改了什么 / 怎么验的 / 没验到什么）；创意型请求逐字节不动，历史不改写。不判定成败，也不阻塞对话。', en: 'Appends a fixed acceptance contract (what changed, how it was checked, what was not) to the end of execution-type requests. Creativity-type requests stay byte-identical; history is never rewritten. It does not judge success and never blocks a turn.' },
        category: 'execution', order: 20, keywords: ['验收', '证据', '契约', 'evidence', 'acceptance'],
        dir: 'dsh-evidence-gate',
        entry: 'dsh-evidence-gate',
        clientId: 'dsh-evidence-gate',
        settingsId: null,
        title: { zh: '验收契约', en: 'Acceptance contract' },
        desc: { zh: '执行型请求末尾追加三行验收契约：改了什么、怎么验的、没验到什么。创意型请求不动。', en: 'Appends a three-line acceptance contract to execution-type requests: what changed, how it was checked, what was not. Creative requests are untouched.' },
        defaultOn: false,
      },
      {
        id: 'origin-stone',
        saveMode: 'apply',
        summary: { zh: '有依据的经历、任务接续与可修订经验。', en: 'Sourced experience, task continuity and revisable knowledge.' },
        scope: { zh: '同一个数据仓里同时承担记忆与当前会话的上下文：保存带来源的经历、按需回读原文、管理可修订的认识与方法。它不替换宿主的模型通道，也不改宿主自己的会话投影。', en: 'One data store covers both memory and the current conversation context: sourced experience, on-demand original readback, and revisable understanding. It neither replaces the host model channel nor rewrites the host session projection.' },
        category: 'continuity', order: 10, keywords: ['记忆', '上下文', '经历', '压缩', 'memory', 'context'],
        dir: 'dsh-origin-stone',
        entry: 'dsh-origin-stone',
        clientId: 'dsh-origin-stone',
        settingsId: 'sakayorilove-origin-stone',
        title: { zh: '源石', en: 'Origin Stone' },
        desc: { zh: '保存有来源的经历、接续当前任务、管理可修订的认识与方法。', en: 'Keeps sourced experience, resumes the current task, and manages revisable understanding.' },
        defaultOn: false,
      },
      {
        id: 'agent-browser',
        saveMode: 'instant',
        summary: { zh: '在右侧栏里给 Agent 一个可操作的浏览器。', en: 'Give the agent an operable browser in the sidebar.' },
        scope: { zh: '只管侧栏里那一个浏览器：打开页面、快照、点击、输入、滚动、截图与标注；不接管你的主窗口，不读别的标签页，也不替你发请求。', en: 'Only that one sidebar browser: open pages, snapshot, click, type, scroll, screenshot and annotate. It does not take over the main window, read other tabs, or send anything on your behalf.' },
        category: 'experience', order: 40, keywords: ['浏览器', '网页', '侧栏', 'browser', 'webview'],
        dir: 'dsh-agent-browser',
        entry: 'dsh-agent-browser',
        clientId: 'dsh-agent-browser',
        settingsId: null,
        title: { zh: '侧栏浏览器', en: 'Sidebar browser' },
        desc: { zh: '右侧栏里的可操作浏览器：Agent 用页面工具打开、快照、点击、输入、滚动、截图与标注。', en: 'An operable browser in the right sidebar: page tools for open, snapshot, click, type, scroll, screenshot and annotate.' },
        defaultOn: false,
      },
      {
        id: 'auto-continue',
        saveMode: 'instant',
        summary: { zh: '中断后自动继续，无人值守也能跑下去。', en: 'Resume interrupted turns automatically so long runs keep going.' },
        scope: { zh: '负责「这一轮没跑完就接着跑」与「有推荐项时替你选」。不裁历史、不管压缩、不约束子代理等待。', en: 'Resumes unfinished turns and answers recommended options. Does not compact history or cap subagent waits.' },
        category: 'execution', order: 10, keywords: ['自动继续', '续跑', '重试', 'auto-continue', 'resume'],
        dir: 'laurel-continue',
        entry: 'laurel-continue',
        clientId: 'laurel-continue',
        settingsId: 'auto-continue',
        title: { zh: '自动继续', en: 'Auto continue' },
        desc: { zh: '会话因超时或网络报错中断后自动续跑，可限定生效时段；提问带推荐项时自动选。与护栏、压缩共存不打架。', en: 'Resume a turn interrupted by a timeout or network error, optionally within chosen hours; auto-select a recommended option when asked. Yields to the guard and compaction modules.' },
        defaultOn: false,
      },
      {
        id: 'liveness-guard',
        saveMode: 'instant',
        summary: { zh: '按硬信号判断长等待是否卡死。', en: 'Judge long waits by hard liveness signals.' },
        scope: { zh: '只处理"等待久了到底是在干活还是卡死"：等待类工具按 CPU/输出/进度判定后可收束，长命令只告警。不压缩历史、不裁剪上下文、不改会话内容。', en: 'Only answers "is this long wait still doing work or stuck": waiting tools are clamped after sampling CPU, output and progress; long commands are only warned. It neither compacts history nor edits the conversation.' },
        category: 'execution', order: 40, keywords: ['看门狗', '卡死', '超时', 'watchdog', 'liveness'],
        dir: 'dsh-liveness-guard',
        entry: 'dsh-liveness-guard',
        clientId: 'dsh-liveness-guard',
        settingsId: null,
        title: { zh: '长等待看门狗', en: 'Liveness guard' },
        desc: { zh: '长等待不再盲等：按 CPU、输出、进度三条硬信号判断卡死，等待类工具到点收束，长命令只告警不误杀。', en: 'Long waits stop being blind: CPU, output and progress decide whether the work is alive, waiting tools are clamped at the deadline, and long commands are only warned.' },
        defaultOn: false,
      },
      {
        id: 'reasoning-scroll',
        saveMode: 'instant',
        summary: { zh: '把思考过程收成限高滚动窗。', en: 'Turn reasoning output into a capped scroll window.' },
        scope: { zh: '只管「思考」这一块的显示方式：限高、淡出、贴底、何时展开收起；不裁剪内容，也不改模型说的话。', en: 'Only changes how the reasoning block is displayed: height cap, fade, auto-follow, expand/collapse. It never trims content.' },
        category: 'experience', order: 70, keywords: ['思考', '推理', '滚动', 'reasoning', 'scroll'],
        dir: 'laurel-reasoning-scroll',
        entry: 'laurel-reasoning-scroll',
        clientId: 'laurel-reasoning-scroll',
        settingsId: 'reasoning-scroll',
        title: { zh: '思考滚动窗', en: 'Reasoning scroll' },
        desc: { zh: '把「思考」的展开体做成限高滚动窗：渐变淡出、流式贴底、结束收起，可把工具过程也并进来。', en: 'Turns the reasoning block into a height-capped scroll window: faded text, auto-follow while streaming, collapses when done. Tool-call output can share the same cap.' },
        defaultOn: false,
      },
    ];

    // Exceptions used by the package-roster check.

    const RETIRED_DIRS = new Set(['dsh-forge', 'dsh-strata']);
    const UNRELATED_DIRS = new Set(['dsh-tool-batch']);

    // Shared libraries do not appear in the module directory.

    const SHARED_LIB_DIRS = new Set();

    /** 按 id 取一条。 */
    function subPlugin(id) {
      return SUB_PLUGINS.find((p) => p.id === id) ?? null;
    }

    /** 全部 id。 */
    const SUB_IDS = SUB_PLUGINS.map((p) => p.id);

    /** 首次加载时的默认开关表。 */
    function defaultEnabled() {
      return Object.fromEntries(SUB_PLUGINS.map((p) => [p.id, p.defaultOn]));
    }

    /** 把任意输入规整成完整、布尔化的开关表。 */
    function normalizeEnabled(input) {
      const out = defaultEnabled();
      if (input && typeof input === 'object') {
        for (const p of SUB_PLUGINS) {
          if (typeof input[p.id] === 'boolean') out[p.id] = input[p.id];
        }
      }
      return out;
    }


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
      return { style: value?.style === 'orbit' ? 'orbit' : 'character', opacity: slider('opacity', 0, 100, 60), blur: slider('blur', 0, 32, 0), size: slider('size', 10, 100, 40) }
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


    /* ---------- lib/client/control-center.css ---------- */
    const CONTROL_CENTER_CSS = "/* Legacy module adapters only. Dashboard styling comes exclusively from the accepted HTML. */\n.lc-module :is(button,select,input,textarea){font-family:inherit!important;font-size:.95em!important;color:var(--lc-text)!important;accent-color:var(--lc-accent)}\n.lc-module button:not([role=switch]){border:1px solid var(--lc-border);border-radius:7px;background:var(--lc-bg);padding:.5em .85em;line-height:1.5}\n.lc-module button:not([role=switch]):hover{border-color:var(--lc-accent);background:var(--lc-selected)}\n.lc-module button[aria-pressed=true]:not([role=switch]){color:var(--lc-accent)!important;background:var(--lc-selected)!important;border-color:var(--lc-accent)!important}\n.lc-module nav{display:flex!important;align-items:center;gap:1.3em!important;flex-wrap:wrap;border-bottom:1px solid var(--lc-border)!important;margin:.7em 0 1.4em!important;padding-bottom:0!important}\n.lc-module nav>button{border:0!important;border-radius:0!important;border-bottom:2px solid transparent!important;padding:.7em 0!important;background:transparent!important;white-space:normal;text-decoration:none!important;color:var(--lc-muted)!important;font-weight:500!important}\n.lc-module nav>button[aria-pressed=true]{border-bottom-color:var(--lc-accent)!important;color:var(--lc-accent)!important;font-weight:650!important;background:transparent!important}\n.lc-module :is(input:not([type=checkbox]):not([type=radio]),select,textarea){padding:.55em .7em!important;border:1px solid var(--lc-border)!important;border-radius:7px!important;background:var(--lc-bg)!important;color:var(--lc-text)!important}\n.lc-module :is(input[type=checkbox],input[type=radio]){accent-color:var(--lc-accent);flex:none}\n.lc-module input[type=checkbox].lc-toggle-input{appearance:none;width:2.7em;height:1.55em;border:0!important;border-radius:99px!important;background:color-mix(in srgb,var(--lc-muted) 45%,var(--lc-bg))!important;padding:.2em!important;position:relative;cursor:pointer}\n.lc-module input[type=checkbox].lc-toggle-input:before{content:\"\";position:absolute;top:.2em;left:.2em;width:1.15em;height:1.15em;border-radius:50%;background:white;transition:transform .16s}\n.lc-module input[type=checkbox].lc-toggle-input:checked{background:var(--lc-accent)!important}\n.lc-module input[type=checkbox].lc-toggle-input:checked:before{transform:translateX(1.15em)}\n.lc-module input[type=checkbox].lc-toggle-input:disabled{opacity:.5;cursor:not-allowed}\n.lc-module .lc-setting-row{display:grid!important;grid-template-columns:minmax(0,1fr) auto;gap:.4em 1.4em!important;padding:1em 0;border-bottom:1px solid var(--lc-border);margin:0!important}\n.lc-module .lc-setting-row>label{display:contents!important}\n.lc-module .lc-setting-row>label>input{grid-column:2;grid-row:1;align-self:center}\n.lc-module .lc-setting-row>label>span{grid-column:1;grid-row:1;font-weight:500}\n.lc-module .lc-setting-row>.lc-setting-hint{grid-column:1;margin:0!important;padding:0!important;color:var(--lc-muted);font-size:.85em;line-height:1.6}\n.lc-module details{border-block-start:1px solid var(--lc-border);padding-top:.8em;margin-top:1.4em}\n.lc-module summary{cursor:pointer;font-weight:500;padding:.4em 0;font-size:.92em;list-style-position:inside}\n.lc-module [data-lc-presets]{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr))!important;gap:0!important;overflow:hidden;border:1px solid var(--lc-border);border-radius:8px}\n.lc-module [data-lc-presets]>button{border:0!important;border-radius:0!important;border-right:1px solid var(--lc-border)!important;padding:1em 1.2em!important;min-height:4.9em;display:flex!important;align-items:center;gap:.85em!important}\n.lc-module [data-lc-presets]>button:last-child{border-right:0!important}\n.lc-module [data-lc-presets]>button [data-lc-radio]{width:1.25em;height:1.25em;flex:none;border:1.5px solid var(--lc-muted);border-radius:50%}\n.lc-module [data-lc-presets]>button[aria-pressed=true] [data-lc-radio]{border:.35em solid var(--lc-accent)}\n.lc-module .lc-preset-copy strong{display:block;font-size:1em;font-weight:600}\n.lc-module .lc-preset-copy small{display:block;font-size:.85em;font-weight:400;color:var(--lc-muted);margin-top:.2em}\n.lc-module .lc-guard-info{padding:.7em .9em;background:var(--lc-selected);border-radius:6px;color:var(--lc-muted);font-size:.85em}\n.lc-module .lc-setting-unit{color:var(--lc-muted);font-size:.85em}\n.lc-module [data-lc-notification-block]{border:0!important;border-radius:0!important;background:transparent!important;padding:1.1em 0!important;margin:0!important;border-bottom:1px solid var(--lc-border)!important}\n.lc-module [data-lc-notification-block]>div:first-child{font-size:1.1em!important;font-weight:600}\n.lc-module .lc-notify-effect{background:var(--lc-selected)!important;border:0!important;padding:.8em 1em!important;margin:1em 0 .55em!important;border-radius:6px!important}\n.lc-module .lc-notify-effect>div:first-child{display:none}\n.lc-module .lc-notify-effect>div{font-size:.92em!important;color:var(--lc-text)!important}\n.lc-module .lc-notify-matrix input[role=switch]{width:2.4em;height:1.4em;appearance:none;border:0;border-radius:99px;background:color-mix(in srgb,var(--lc-muted) 45%,var(--lc-bg));position:relative;cursor:pointer}\n.lc-module .lc-notify-matrix input[role=switch]:before{content:\"\";position:absolute;top:.2em;left:.2em;width:1em;height:1em;background:#fff;border-radius:50%;transition:transform .16s}\n.lc-module .lc-notify-matrix input[role=switch]:checked{background:var(--lc-accent)}\n.lc-module .lc-notify-matrix input[role=switch]:checked:before{transform:translateX(1em)}\n.lc-module .lc-notify-matrix input[role=switch]:disabled{opacity:.5}\n.lc-module .lc-notify-matrix{border:0!important;grid-template-columns:minmax(0,1fr) minmax(64px,8em) minmax(64px,8em)!important;row-gap:0}\n.lc-module .lc-notify-matrix>div[style*='grid-column: 1']{padding:.85em 0!important}\n.lc-module .lc-notify-matrix>div:nth-child(-n+3){background:var(--lc-sidebar);padding-block:.65em!important}\n.lc-module .lc-notify-matrix button.lc-matrix-switch{position:relative;width:2.7em!important;height:1.55em!important;border:0!important;border-radius:99px!important;padding:0!important;font-size:0!important;background:color-mix(in srgb,var(--lc-muted) 45%,var(--lc-bg))!important}\n.lc-module .lc-notify-matrix button.lc-matrix-switch:after{content:\"\";position:absolute;left:.2em;top:.2em;width:1.15em;height:1.15em;border-radius:50%;background:#fff;transition:transform .16s}\n.lc-module .lc-notify-matrix button.lc-matrix-switch[aria-pressed=true]{background:var(--lc-accent)!important}\n.lc-module .lc-notify-matrix button.lc-matrix-switch[aria-pressed=true]:after{transform:translateX(1.15em)}\n.lc-module [data-cp-settings]{padding:0!important;max-width:none!important}\n.lc-module [data-cp-settings] .cp-heading,.lc-module [data-cp-settings]>.cp-description{display:none}\n.lc-module [data-cp-settings] .cp-theme-option{min-height:4.8em}\n.lc-module [data-cp-settings] .cp-theme-option[data-selected]{color:var(--lc-accent)}\n.lc-module [data-cp-settings] .cp-theme-option input{accent-color:var(--lc-accent)}\n.lc-module [data-cp-settings] .cp-themes{border:0;margin:1.5em 0 0;padding:0;min-width:0}\n.lc-module [data-cp-settings] .cp-themes legend{font-size:1.1em;font-weight:600;margin-bottom:.7em}\n.lc-module [data-cp-settings] .cp-theme-option{display:flex;align-items:center;gap:.9em;padding:.9em .15em;border-top:1px solid var(--lc-border);cursor:pointer}\n.lc-module [data-cp-settings] .cp-theme-copy{flex:1;min-width:0}\n.lc-module [data-cp-settings] .cp-theme-name{display:block;font-size:1em;font-weight:600}\n.lc-module [data-cp-settings] .cp-theme-detail{display:block;font-size:.85em;color:var(--lc-muted);margin-top:.2em}\n.lc-module [data-cp-settings] .cp-theme-colors{display:flex;overflow:hidden;border-radius:4px;flex:none}\n.lc-module [data-cp-settings] .cp-theme-colors span{width:1em;height:1.5em}\n.lc-module [data-cp-settings] .cp-toggle{display:flex;align-items:center;justify-content:space-between;gap:1em;margin:1.3em 0;padding:.9em 0;border-block:1px solid var(--lc-border)}\n.lc-module [data-cp-settings] .cp-update{border-top:1px solid var(--lc-border);margin-top:1.5em;padding-top:1em}\n.lc-module [data-cp-settings] .cp-versions{display:grid;grid-template-columns:1fr auto;gap:.5em;font-size:.85em}\n.lc-module [data-cp-settings] .cp-versions dd{margin:0}\n.lc-module [data-cp-settings] .cp-actions{display:flex;gap:.7em;margin:.8em 0;flex-wrap:wrap}\n.lc-module [data-cp-settings] .cp-update-form{display:grid;gap:.7em}\n.lc-module [data-cp-settings] .cp-update-error{white-space:pre-wrap;overflow-wrap:anywhere}\n.lc-module .cp-toggle input[role=switch]{appearance:none;width:2.7em!important;height:1.55em!important;border:0!important;border-radius:99px!important;position:relative;padding:0!important;cursor:pointer;background:color-mix(in srgb,var(--lc-muted) 45%,var(--lc-bg))!important;flex:none}\n.lc-module .cp-toggle input[role=switch]:before{content:\"\";position:absolute;left:.2em;top:.2em;width:1.15em;height:1.15em;border-radius:50%;background:#fff;transition:transform .16s}\n.lc-module .cp-toggle input[role=switch]:checked{background:var(--lc-accent)!important}\n.lc-module .cp-toggle input[role=switch]:checked:before{transform:translateX(1.15em)}\n\n\n.lc-panel.accepted-control-center{display:block;height:100%;min-width:0;min-height:0;container:laurel-center / inline-size;overflow:auto;color:var(--ef-ink);--lc-text:var(--ef-ink);--lc-muted:var(--ef-ink-2);--lc-bg:var(--ef-paper);--lc-surface:var(--ef-panel);--lc-border:var(--ef-rule);--lc-accent:var(--ef-ink);--lc-selected:var(--ef-chip);font-family:var(--ef-font-ui);-webkit-app-region:no-drag}\n.accepted-control-center .actual-settings .lc-module{min-width:0;background:transparent;border:0;padding:0}\n.accepted-control-center [hidden]{display:none!important}.accepted-control-center .actual-settings input{max-width:100%}\n.accepted-feedback{flex-basis:100%;font-size:11px;line-height:1.6;margin:8px 0 0;color:var(--ef-ink-2)}.accepted-control-center .catalogue-header:has(.accepted-feedback){flex-wrap:wrap}\n.accepted-theme-settings{padding:0 0 18px;border-bottom:1px solid var(--ef-rule);margin-bottom:16px}.accepted-theme-settings h3{font-size:15px}.accepted-theme-settings p{font-size:11px;color:var(--ef-ink-2)}\n.runtime-details{font-size:11px;margin:0 0 16px;padding:9px 0;border-bottom:1px solid var(--ef-rule)}.runtime-details summary{cursor:pointer}\n.lc-panel.accepted-control-center .module-state:disabled{cursor:not-allowed;opacity:.6}.accepted-control-center .actual-settings select{max-width:100%}\n[data-laurel-native-manager] {\n  --lc-native-muted: var(--dsw-alias-label-secondary, currentColor);\n  --lc-native-line: var(--dsw-alias-border-l, color-mix(in srgb, currentColor 20%, transparent));\n  --lc-native-hover: var(--dsw-alias-interactive-bg-hover, color-mix(in srgb, currentColor 10%, transparent));\n  --lc-native-focus: var(--dsw-alias-border-selected, Highlight);\n  padding: 16px clamp(12px, 3vw, 24px) 24px;\n  color: var(--dsw-alias-label-primary, inherit);\n  font-size: 13px;\n  line-height: 1.5;\n  overflow-wrap: anywhere;\n}\n\n.lc-native-module-header,\n.lc-native-module-tools {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px 16px;\n}\n\n.lc-native-module-header { margin-block: 12px 20px; }\n.lc-native-module-header h2 { font-size: 20px; line-height: 1.3; margin: 0; }\n\n.lc-native-actions {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px;\n}\n\n[data-laurel-native-manager] button {\n  font: inherit;\n  color: inherit;\n  background: transparent;\n  border: 1px solid var(--lc-native-line);\n  border-radius: var(--dsw-radius-sm, 6px);\n  padding: 4px 9px;\n  min-block-size: 30px;\n  cursor: pointer;\n}\n\n[data-laurel-native-manager] button:hover:not(:disabled),\n[data-laurel-native-manager] button[aria-pressed=\"true\"],\n[data-laurel-native-manager] button[data-primary] {\n  background-color: var(--lc-native-hover);\n}\n\n[data-laurel-native-manager] button[aria-pressed=\"true\"],\n[data-laurel-native-manager] button[data-primary] {\n  border-color: var(--lc-native-focus);\n  font-weight: 600;\n}\n\n[data-laurel-native-manager] button:focus-visible {\n  outline: 2px solid var(--lc-native-focus);\n  outline-offset: 2px;\n}\n\n[data-laurel-native-manager] button:disabled { opacity: .5; cursor: default; }\n[data-laurel-native-manager] p { margin-block: 8px; }\n[data-laurel-native-manager] [role=\"alert\"] { color: var(--dsw-alias-state-error-primary, currentColor); }\n\n.lc-native-module-list { list-style: none; margin: 12px 0; padding: 0; }\n.lc-native-module-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 8px 16px;\n  border-block-start: 1px solid var(--lc-native-line);\n  padding-block: 12px;\n}\n\n.lc-native-module-copy { flex: 1 1 215px; min-inline-size: 0; }\n.lc-native-module-name { display: flex; align-items: baseline; flex-wrap: wrap; gap: 2px 8px; }\n.lc-native-module-name strong { font-size: 14px; font-weight: 600; }\n.lc-native-module-name span,\n.lc-native-module-copy p,\n.lc-native-module-muted,\n.lc-native-module-footer { color: var(--lc-native-muted); }\n[data-laurel-native-manager] .lc-native-module-copy p { margin-block: 3px 0; }\n.lc-native-module-footer { border-block-start: 1px solid var(--lc-native-line); padding-block-start: 12px; }\n@media(prefers-reduced-motion:reduce){.accepted-control-center *{animation:none!important;transition:none!important}}\n\n#laurel-center-accepted.lc-panel.ef.accepted-control-center[data-ef-density=compact]{font-size:14.0625px}\n\n/* Match a standalone HTML body's initial typography despite host inheritance. */\n#laurel-center-accepted{font-style:normal;font-weight:400;font-stretch:normal;letter-spacing:normal;text-transform:none;text-indent:0;text-align:start}\n"


    /* ---------- lib/client/settings.css ---------- */
    const LAUREL_SETTINGS_CSS = "/* Unified UI settings, wallpaper and edge shadows. */\n.lx-settings{color:var(--lx-text);background:var(--lx-surface);border:1px solid var(--lx-line);padding:0;width:min(540px,calc(100vw - 32px));max-width:none;max-height:calc(100dvh - 32px);border-radius:0;font:inherit;box-shadow:0 18px 70px #0005;overflow:hidden}\n\n.lx-settings::backdrop{background:#0006}\n\n.lx-header{padding:20px 24px;display:flex;gap:16px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--lx-line)}\n\n.lx-header h2{font-size:20px;font-weight:650;line-height:1.4;margin:0}\n\n.lx-settings button,.lx-settings select{font:inherit;color:var(--lx-text);background:transparent;border:1px solid var(--lx-line);border-radius:2px;padding:8px 12px;cursor:pointer;min-height:38px}\n\n.lx-settings button:hover{background:var(--lx-plate)}\n.lx-settings button:disabled{cursor:not-allowed;opacity:.45}\n.lx-settings button:focus-visible,.lx-settings input:focus-visible,.lx-settings select:focus-visible,.lx-settings textarea:focus-visible{outline:2px solid var(--lx-accent);outline-offset:2px}\n\n.lx-nav{display:flex;padding:0 20px;border-bottom:1px solid var(--lx-line);gap:4px}\n.lx-nav button{border:0;border-bottom:3px solid transparent;padding:13px 10px;flex:1;white-space:nowrap}\n.lx-nav [aria-current=page]{border-bottom-color:var(--lx-accent);font-weight:650}\n\n.lx-body{padding:22px 24px;max-height:calc(100dvh - 240px);overflow:auto;overscroll-behavior:contain}\n.lx-body h3{margin:0;font-size:18px}\n.lx-body p{font-size:12px;line-height:1.7;color:var(--lx-muted);margin:8px 0 15px}\n.lx-body fieldset{border:1px solid var(--lx-line);padding:14px 16px;margin:18px 0 0;min-width:0}\n.lx-body legend{padding:0 8px;font-size:12px;font-weight:650}\n\n.lx-body label{display:flex;align-items:center;gap:12px;justify-content:space-between;padding:10px 0;font-size:13px}\n.lx-body label>select{max-width:55%}\n.lx-body input[type=checkbox]{width:18px;height:18px;accent-color:var(--lx-accent)}\n.lx-body input[type=range]{min-width:0;max-width:50%;flex:1;accent-color:var(--lx-accent)}\n.lx-body input[type=color]{flex:1;min-width:0;max-width:42%;height:26px;border:1px solid var(--lx-line);padding:0 3px;background:transparent;cursor:pointer}\n.lx-body output{font-size:12px;min-width:42px;text-align:right;font-variant-numeric:tabular-nums}\n.lx-body input[type=color]+output{min-width:60px}\n.lx-body .lx-mode{margin:0 0 16px;padding-bottom:8px;border-bottom:1px solid var(--lx-line)}\n.lx-body .lx-mode label{padding:0}\n.lx-body .lx-mode p{margin:5px 0 0}\n.lx-body [data-lx-page] > button{margin-top:12px}\n\n.lx-choice-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}\n\n.lx-foot{padding:14px 24px;display:flex;gap:16px;justify-content:space-between;align-items:center;border-top:1px solid var(--lx-line)}\n.lx-foot .lx-actions{flex-shrink:0}\n.lx-settings [data-lx-save]{background:var(--lx-plate);font-weight:650}\n#lx-feedback{font-size:12px;line-height:1.5;overflow-wrap:anywhere}\n#lx-feedback[data-error=true]{color:#bd5b4d}\n.lx-actions{display:flex;flex-wrap:wrap;gap:10px}\n.lx-share-text{display:block;box-sizing:border-box;width:100%;margin:0 0 10px;padding:8px;color:var(--lx-text);background:var(--lx-bg);border:1px solid var(--lx-line);font:inherit;resize:vertical;overflow-wrap:anywhere}\n.lx-share-text[readonly]{margin:10px 0 0}\n#lx-modules{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n#lx-modules button{text-align:left}\n#lx-diagnostics{display:grid;grid-template-columns:100px 1fr;gap:12px;font-size:13px;overflow-wrap:anywhere}\n#lx-diagnostics dd{margin:0}\n\n@media(max-width:520px){.lx-settings{width:calc(100vw - 16px);max-height:calc(100dvh - 16px)}.lx-header,.lx-body,.lx-foot{padding:16px}.lx-nav{padding:0 6px;gap:0}.lx-nav button{font-size:12px;padding:12px 4px}.lx-choice-grid,#lx-modules{grid-template-columns:1fr}.lx-body{max-height:calc(100dvh - 220px)}}\n\n/* The restored controls scroll inside the sheet; actions stay within the window. */\n.lx-settings[open]{display:flex;flex-direction:column}\n\n.lx-header,.lx-nav,.lx-foot{flex-shrink:0}\n\n.lx-body{flex:1 1 auto;min-height:0;max-height:none}\n\n/* The isolated negative layer is above its parent's paint and below all content.\n   Global images share viewport coordinates; separate images crop to each region. */\n:root .lx-wallpaper-surface{isolation:isolate;position:relative;background-image:none!important}\n\n.lx-wallpaper-layer{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden;border-radius:inherit}\n\n.lx-wallpaper-layer img{position:absolute;max-width:none!important;object-fit:cover;pointer-events:none;user-select:none}\n\n.lx-wallpaper-layer[data-global]{\n  --lx-wallpaper-width:100vw;\n  --lx-wallpaper-height:100vh;\n}\n\n.lx-wallpaper-layer > :is(img,.lx-wallpaper-extra){\n  width:calc(var(--lx-wallpaper-width,100%) + 2 * var(--lx-wallpaper-overscan));\n  height:calc(var(--lx-wallpaper-height,100%) + 2 * var(--lx-wallpaper-overscan));\n  left:calc(0px - var(--lx-wallpaper-overscan));\n  top:calc(0px - var(--lx-wallpaper-overscan));\n}\n\n.lx-wallpaper-layer[data-global] > :is(img,.lx-wallpaper-extra){\n  left:calc(var(--lx-wallpaper-left,0px) - var(--lx-wallpaper-overscan));\n  top:calc(var(--lx-wallpaper-top,0px) - var(--lx-wallpaper-overscan));\n}\n\n:root[data-lx-wallpaper=on] .lx-wallpaper-surface :is(.lx-sidebar,.lsf-sidebar,.lsf-conversation,[data-conversation-content],[data-conversation-content]>*,[class*=\"_frame\"]){background:transparent!important}\n\n:root .lx-wallpaper-surface .lx-conversation-header{background:color-mix(in srgb,var(--lx-bg) 88%,transparent)!important}\n\n:root[data-lx-wallpaper=on] .lsf-paper-fibre{display:none}\n\n.lx-wallpaper-preview{height:88px;background-color:var(--lx-bg);background-position:center;background-size:cover;border:1px solid var(--lx-line);margin:6px 0}\n\n.lx-body .lx-file-button{display:inline-flex;justify-content:center;min-height:38px;box-sizing:border-box;border:1px solid var(--lx-line);padding:8px 12px;cursor:pointer;position:relative}\n\n.lx-file-button input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}\n\n.lx-file-button:focus-within{outline:2px solid var(--lx-accent);outline-offset:2px}\n\n.lx-body [hidden]{display:none!important}\n\n/* The same settings sheet can become a modeless live adjustment window. */\n.lx-window-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:6px}\n\n.lx-window-actions [hidden]{display:none!important}\n\n.lx-settings[data-floating=true]{position:fixed;margin:0;box-sizing:border-box;z-index:1000001;max-height:calc(100dvh - 16px);min-width:0;min-height:0}\n\n.lx-settings[data-floating=true] .lx-header{padding:12px 16px;gap:8px;cursor:move;touch-action:none;user-select:none;flex-wrap:wrap}\n\n.lx-settings[data-floating=true] .lx-header h2{font-size:18px;margin-top:2px}\n\n.lx-settings[data-floating=true] .lx-header:focus-visible{outline:2px solid var(--lx-accent);outline-offset:-3px}\n\n.lx-settings[data-floating=true] .lx-window-actions button{padding:6px 8px;font-size:12px;min-height:34px}\n\n.lx-settings[data-floating=true] .lx-nav{padding:0 6px;gap:0}\n\n.lx-settings[data-floating=true] .lx-nav button{padding:9px 4px;font-size:12px}\n\n.lx-settings[data-floating=true] .lx-body{padding:16px;max-height:none}\n\n.lx-settings[data-floating=true] .lx-body fieldset{padding:10px}\n\n.lx-settings[data-floating=true] .lx-body label{gap:8px}\n\n.lx-settings[data-floating=true] .lx-choice-grid{grid-template-columns:1fr}\n\n.lx-settings[data-floating=true] .lx-foot{padding:10px 16px}\n\n.lx-settings[data-manipulating=true]{user-select:none}\n\n.lx-resize-grip{display:none;position:absolute;z-index:3;touch-action:none}\n\n.lx-settings[data-floating=true] .lx-resize-grip{display:block}\n\n.lx-resize-grip[data-lx-resize=n],.lx-resize-grip[data-lx-resize=s]{left:12px;right:12px;height:7px;cursor:ns-resize}\n\n.lx-resize-grip[data-lx-resize=n]{top:0}\n.lx-resize-grip[data-lx-resize=s]{bottom:0}\n\n.lx-resize-grip[data-lx-resize=e],.lx-resize-grip[data-lx-resize=w]{top:12px;bottom:12px;width:7px;cursor:ew-resize}\n\n.lx-resize-grip[data-lx-resize=e]{right:0}\n.lx-resize-grip[data-lx-resize=w]{left:0}\n\n.lx-resize-grip:is([data-lx-resize=ne],[data-lx-resize=nw],[data-lx-resize=se],[data-lx-resize=sw]){width:13px;height:13px}\n\n.lx-resize-grip[data-lx-resize=ne]{top:0;right:0;cursor:nesw-resize}\n.lx-resize-grip[data-lx-resize=nw]{top:0;left:0;cursor:nwse-resize}\n\n.lx-resize-grip[data-lx-resize=se]{bottom:0;right:0;cursor:nwse-resize;border-right:2px solid var(--lx-muted);border-bottom:2px solid var(--lx-muted)}\n.lx-resize-grip[data-lx-resize=sw]{bottom:0;left:0;cursor:nesw-resize}\n\n.lx-wallpaper-layer img{z-index:1}\n.lx-wallpaper-extra{position:absolute;pointer-events:none;z-index:0}\n\n.lx-wallpaper-layer [hidden]{display:none!important}\n\n/* rc.5 sticky composer paint otherwise covers the wallpaper with a black band. */\n:root[data-lx-wallpaper=on] .lx-wallpaper-surface [class*=\"_composerSeat\"]{background:transparent!important}\n\n/* Windows native option popups need an explicit paired foreground and fill. */\n.lx-settings select option{color:var(--lx-text);background:var(--lx-surface)}\n\n/* Clip each shadow to its designated edge; oversized ink has no visible side caps. */\n.lx-edge-shadow{position:fixed;z-index:8;pointer-events:none;user-select:none;contain:strict;overflow:hidden}\n\n.lx-edge-shadow-ink{position:absolute;pointer-events:none}\n\n:root[data-laurel-shell=\"cornerstone\"] [data-composer-card]{\n  background-color:color-mix(in srgb,var(--cs-composer-fill,var(--cs-composer-default-fill,var(--dsw-specific-input-major))) var(--cs-composer-opacity,100%),transparent);\n  backdrop-filter:var(--cs-composer-filter,none);\n  box-shadow:inset 0 0 0 1px var(--cs-composer-accent,var(--lx-line)),var(--cs-composer-glow,0 0 transparent),var(--lx-shadow-composer,0 0 transparent);\n}\n\n"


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


    /* ---------- lib/client/runtime.mjs ---------- */
    /** Laurel runtime shared by the center panel: presentation state and panel activity.

     *  It owns no theme markup and no audio — 0.6 基石 is the only shell, wallpaper/shadow live in wallpaper.mjs. */
    function createWorkbenchRuntime({ ctx }) {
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
              ${appearanceSections()}${wallpaper.html()}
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


    /* ---------- lib/client/center-v06-document.mjs ---------- */
    // Generated. 控制中心 0.6「基石」整页文档；素材走 /laurel-center/art/center-v06/。

    const CENTER_V06_DOCUMENT = "<!doctype html>\r\n<html lang=\"zh-CN\" data-color=\"dark\" data-theme=\"industrial\" data-revision=\"0.6\">\r\n<head>\r\n<meta charset=\"utf-8\">\r\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\r\n<meta name=\"color-scheme\" content=\"dark\">\r\n<title>LAUREL · 控制中心</title>\r\n<style>\r\n\r\n@font-face{font-family:'Saira';src:url(/laurel-center/art/center-v06/sub30-Saira.woff2) format('woff2');\r\n  font-weight:100 900;font-stretch:50% 125%;font-display:block}\r\n@font-face{font-family:'Display';src:url(/laurel-center/art/center-v06/sub30-Display.woff2) format('woff2');\r\n  font-weight:900;font-display:block}\r\n@font-face{font-family:'Text';src:url(/laurel-center/art/center-v06/sub30-Text.woff2) format('woff2');\r\n  font-weight:500;font-display:block}\r\n\r\n:root{\r\n  --abyss:#050A1E; --void:#0A1240; --deep:#0E1B83;\r\n  --cobalt:#3860DD; --gem:#6E9BFF; --ice:#BAC8E9; --spec:#F9FBFF;\r\n  --on:rgba(249,251,255,.96); --on2:rgba(186,200,233,.66); --on3:rgba(186,200,233,.36);\r\n  --hair:rgba(186,200,233,.16); --hair2:rgba(186,200,233,.30)}\r\n*{margin:0;padding:0;box-sizing:border-box}\r\nhtml,body{width:1600px;height:900px;overflow:hidden;background:var(--abyss)}\r\nbody{-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}\r\n.stage{position:relative;width:1600px;height:900px;overflow:hidden;background:var(--abyss)}\r\n.en{font-family:'Saira';font-stretch:125%;text-transform:uppercase;letter-spacing:.16em}\r\n.num{font-family:'Saira';font-stretch:112%;font-feature-settings:'tnum' 1}\r\n\r\n.space{position:absolute;inset:0;\r\n  background-image:url(/laurel-center/art/center-v06/art-1600.jpg);\r\n  background-size:cover;background-repeat:no-repeat}\r\n.glow{position:absolute;left:180px;top:-180px;width:1040px;height:1000px;pointer-events:none;\r\n  background:radial-gradient(circle at 50% 50%,rgba(56,96,221,.24),rgba(14,27,131,.09) 44%,transparent 66%);\r\n  mix-blend-mode:screen}\r\n.grid{position:absolute;left:0;top:0;width:1180px;height:900px;pointer-events:none;\r\n  background-image:linear-gradient(90deg,rgba(186,200,233,.05) 1px,transparent 1px),\r\n                   linear-gradient(180deg,rgba(186,200,233,.05) 1px,transparent 1px);\r\n  background-size:46px 46px;\r\n  -webkit-mask-image:linear-gradient(180deg,transparent 0,#000 32%,#000 70%,transparent 100%)}\r\n.vtext{position:absolute;left:10px;top:330px;transform:rotate(-90deg);transform-origin:left top;\r\n  font-size:8px;color:rgba(186,200,233,.30);white-space:nowrap}\r\n\r\n/* ---- 顶栏 ---- */\r\n.top{position:absolute;left:36px;top:0;\r\n  width:1112px;height:84px;display:flex;align-items:center}\r\n.top .mk{width:16px;height:16px;background:var(--spec);\r\n  -webkit-mask:url(/laurel-center/art/center-v06/icons/leaf.svg) center/contain no-repeat;margin-right:10px}\r\n.top .wm{font-size:15px;font-weight:700;color:var(--on);letter-spacing:.32em}\r\n.top .sl{width:1px;height:20px;background:var(--hair2);margin:0 13px}\r\n.top .sub{font-size:9px;color:var(--on2)}\r\n.top .tt{font-family:'Display';font-weight:900;font-size:12.5px;color:var(--on);margin-left:9px}\r\n.top .r{margin-left:auto;display:flex;align-items:center;gap:13px}\r\n.top .st{display:flex;align-items:baseline;gap:5px}\r\n.top .st b{font-size:13px;font-weight:400;color:var(--on)}\r\n.top .st s{text-decoration:none;font-family:'Text';font-size:9px;color:var(--on3)}\r\n.top .vs{width:1px;height:18px;background:var(--hair2)}\r\n.top .ver{font-size:8.5px;color:var(--on2)}\r\n.toprule{position:absolute;left:0;top:84px;width:452px;height:1px;\r\n  background:linear-gradient(90deg,rgba(186,200,233,.42),rgba(186,200,233,.10) 46%,rgba(56,96,221,.30))}\r\n\r\n/* ---- 左：模块目录 ---- */\r\n.reg{position:absolute;left:36px;top:108px;width:416px;height:704px;\r\n  background:rgba(6,10,26,.92);display:flex;flex-direction:column;padding:0 20px 16px;\r\n  -webkit-mask-image:linear-gradient(90deg,#000 90%,rgba(0,0,0,.3) 100%)}\r\n.reg .hd{padding-top:16px;display:flex;justify-content:space-between;align-items:flex-end}\r\n.reg .hd .e{font-size:8.5px;color:var(--on2)}\r\n.reg .hd h2{font-family:'Display';font-weight:900;font-size:20px;color:var(--on);margin-top:5px;\r\n  text-shadow:0 0 24px rgba(56,96,221,.55)}\r\n.reg .hd .c{display:flex;align-items:baseline;gap:5px}\r\n.reg .hd .c b{font-size:30px;color:var(--on);font-weight:400;line-height:1;\r\n  text-shadow:0 0 22px rgba(56,96,221,.6)}\r\n.reg .hd .c s{text-decoration:none;font-size:7px;letter-spacing:.2em;color:var(--on3)}\r\n.reg .hr{height:1px;margin-top:12px;\r\n  background:linear-gradient(90deg,rgba(186,200,233,.55),rgba(186,200,233,.08))}\r\n.srch{margin-top:12px;height:32px;display:flex;align-items:center;padding:0 10px 0 12px;\r\n  border:1px solid rgba(249,251,255,.34);position:relative}\r\n.srch i{width:11px;height:11px;background:var(--on3);\r\n  -webkit-mask:url(/laurel-center/art/center-v06/icons/search.svg) center/contain no-repeat;margin-right:7px}\r\n.srch span{font-family:'Text';font-size:10px;color:var(--on2)}\r\n.srch kbd{margin-left:auto;font-family:'Saira';font-size:8px;color:var(--on3);\r\n  border:1px solid var(--hair);padding:1px 5px}\r\n.chips{display:flex;gap:5px;margin-top:9px}\r\n.chip{height:22px;padding:0 9px;display:flex;align-items:center;gap:4px;\r\n  font-family:'Text';font-size:9px;color:var(--on2);border:1px solid var(--hair);cursor:pointer}\r\n.chip b{font-family:'Saira';font-size:9px;font-weight:400;color:var(--on3)}\r\n.chip.on{background:#FDFDFE;border-color:#FDFDFE;color:#0A0D18;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 7px) 100%,0 100%)}\r\n.chip.on b{color:rgba(10,18,64,.75)}\r\n\r\n.list{margin-top:9px;display:flex;flex-direction:column}\r\n.row{position:relative;height:59px;display:flex;align-items:center;padding:0 10px 0 12px;gap:9px;\r\n  cursor:pointer}\r\n.row + .row{border-top:1px solid rgba(186,200,233,.08)}\r\n.row .no{font-size:8.5px;color:var(--on3);width:18px}\r\n.row .nm{font-family:'Text';font-weight:500;font-size:13.5px;color:var(--on2);letter-spacing:.02em}\r\n.row .en2{font-size:7.5px;color:var(--on3);margin-top:2px}\r\n.row .rt{margin-left:auto;text-align:right}\r\n.row .vs{font-size:10px;color:var(--on3)}\r\n.row .st{display:flex;align-items:center;gap:4px;justify-content:flex-end;margin-top:2px;\r\n  font-family:'Text';font-size:7.5px;color:var(--on3)}\r\n.row .d{width:3px;height:3px;background:rgba(186,200,233,.34)}\r\n.row .d.h{background:transparent;border:1px solid rgba(186,200,233,.34);box-sizing:border-box}\r\n.row:hover{background:rgba(186,200,233,.055)}\r\n.row.sel{margin:0 -12px 0 -6px;padding:0 22px 0 18px;background:#FDFDFE;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 15px) 100%,0 100%);box-shadow:none}\r\n.row.sel::before{content:'';position:absolute;left:0;top:0;width:4px;height:100%;background:#0A0D18}\r\n.row.sel .nm{font-family:'Display';font-weight:900;font-size:14.5px;color:#0A0D18}\r\n.row.sel .no,.row.sel .en2{color:#6A7080}\r\n.row.sel .vs{color:#0A0D18}\r\n.row.sel .st{color:#0A0D18}\r\n.row.sel .d{background:#0A0D18}\r\n.row.sel::after{content:none}\r\nbody.open .row.sel::after{transform:scaleX(1)}\r\n\r\n.q{margin-top:auto;padding-top:10px;border-top:1px solid var(--hair)}\r\n.q .qh{display:flex;justify-content:space-between;font-size:7.5px;color:var(--on3);letter-spacing:.12em}\r\n.q .ql{margin-top:5px;font-family:'Text';font-size:9.5px;color:var(--on2)}\r\n.q .ql b{font-family:'Display';font-weight:900;color:var(--on)}\r\n.hints{display:flex;gap:10px;padding-top:8px;font-size:7.5px;color:var(--on3)}\r\n.hints u{text-decoration:none;color:rgba(186,200,233,.6);font-family:'Saira';letter-spacing:.1em}\r\n\r\n/* ---- 底舱：点击模块后展开的差色铭板 ---- */\r\n.deck{position:absolute;left:468px;top:594px;width:724px;height:306px;background:#FDFDFE;\r\n  clip-path:polygon(0 0,100% 0,100% calc(100% - 26px),calc(100% - 26px) 100%,0 100%);\r\n  padding:24px 26px 0;\r\n  box-shadow:0 -26px 70px rgba(3,6,18,.62),0 -1px 0 rgba(249,251,255,.28);\r\n  transform:translateY(26px);opacity:0;pointer-events:none;\r\n  transition:transform .58s cubic-bezier(.16,1,.3,1),opacity .3s ease}\r\nbody.open .deck{transform:translateY(0);opacity:1;pointer-events:auto}\r\n.deck::before{content:'';position:absolute;left:0;top:0;right:0;height:3px;background:#0A0D18}\r\n.deck::after{content:'';position:absolute;inset:0;pointer-events:none;\r\n  box-shadow:inset 0 -1px 0 rgba(13,16,23,.10)}\r\n.grain{position:absolute;inset:0;pointer-events:none;opacity:.32;\r\n  background:url(/laurel-center/art/center-v06/speckle.png) 0 0/220px 220px repeat;\r\n  -webkit-mask-image:linear-gradient(190deg,#000 4%,rgba(0,0,0,.22) 44%,transparent 70%)}\r\n.idx{position:absolute;left:454px;top:474px;padding:9px 15px 8px;background:#FDFDFE;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 10px) 100%,0 100%);z-index:12;\r\n  opacity:0;transform:translateY(12px);transition:opacity .35s .18s,transform .5s .18s cubic-bezier(.16,1,.3,1)}\r\nbody.open .idx{opacity:1;transform:none}\r\n.idx::after{content:none}\r\nbody.open .idx{opacity:1;transform:none}\r\n.deck .cols{display:flex;gap:26px;position:relative}\r\n.deck .l{width:352px;flex:none}\r\n.deck .hd{display:flex;justify-content:space-between;align-items:baseline}\r\n.deck .hd .e{font-size:8px;color:#565C6A;letter-spacing:.2em}\r\n.deck .hd .i{font-size:8px;font-family:'Saira';letter-spacing:.14em;color:#565C6A}\r\n.deck .hr{height:1px;margin-top:9px;\r\n  background:linear-gradient(90deg,rgba(13,16,23,.38),rgba(13,16,23,.05))}\r\n.deck .e2{font-size:8.5px;color:#565C6A;letter-spacing:.3em;margin-top:16px}\r\n.deck h1{font-family:'Display';font-weight:900;font-size:40px;line-height:1.02;margin-top:6px;\r\n  color:#0A0D18;letter-spacing:-.015em}\r\n.deck .tags{display:flex;gap:5px;margin-top:10px}\r\n.deck .tg{height:18px;padding:0 7px;display:flex;align-items:center;gap:4px;\r\n  font-family:'Display';font-weight:900;font-size:8px;border:1px solid rgba(13,16,23,.55);color:#0A0D18}\r\n.deck .tg.a{background:#0A0D18;border-color:#0A0D18;color:#FDFDFE;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 6px) 100%,0 100%)}\r\n.deck .tg.a .d{width:4px;height:4px;background:#BAC8E9}\r\n.deck .tg.b{font-family:'Text';font-weight:500;color:#565C6A}\r\n.deck .desc{margin-top:11px;font-family:'Text';font-size:10.5px;line-height:1.75;color:rgba(13,16,23,.66)}\r\n\r\n.deck .r{flex:1}\r\n.deck .spec{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid rgba(13,16,23,.22);\r\n  border-left:1px solid rgba(13,16,23,.12)}\r\n.deck .spec div{padding:8px 9px;border-right:1px solid rgba(13,16,23,.16);\r\n  border-bottom:1px solid rgba(13,16,23,.16);background:none}\r\n.deck .spec div.inv{background:#0A0D18;border-color:#0A0D18}\r\n.deck .spec div.inv s{color:rgba(253,253,254,.62)}\r\n.deck .spec div.inv b{color:#FDFDFE}\r\n.deck .spec div.inv b.up{color:#FDFDFE}\r\n.deck .spec div.inv b.up i{background:#FDFDFE}\r\n.deck .spec s{display:block;text-decoration:none;font-family:'Text';font-size:7px;color:#565C6A;letter-spacing:.04em}\r\n.deck .spec b{display:block;margin-top:2px;font-family:'Saira';font-weight:400;font-size:13.5px;color:#0A0D18;\r\n  font-stretch:112%;letter-spacing:.01em}\r\n.deck .spec b.cnv{font-family:'Display';font-weight:900;font-size:12px}\r\n.deck .spec b.up{display:flex;align-items:center;gap:4px;font-size:12px;color:#122282}\r\n.deck .spec b.up i{width:3px;height:3px;background:#122282;flex:none}\r\n.act{position:relative;overflow:hidden;margin-top:14px;height:48px;display:flex;align-items:center;\r\n  padding:0 14px;background:#0A0D18;cursor:pointer;transition:background .16s}\r\n.act:hover{background:#FDFDFE;outline:1px solid #0A0D18}\r\n.act b{font-family:'Display';font-weight:900;font-size:12px;color:#FDFDFE}\r\n.act:hover b{color:#0A0D18}\r\n.act s{text-decoration:none;font-family:'Saira';font-size:8px;letter-spacing:.16em;\r\n  color:rgba(253,253,254,.55);margin-left:7px}\r\n.act:hover i{background:#0A0D18}\r\n.act:hover s{color:rgba(10,13,24,.55)}\r\n.act i{margin-left:auto;width:14px;height:14px;background:#FDFDFE;\r\n  -webkit-mask:url(/laurel-center/art/center-v06/icons/arrow-up-right.svg) center/contain no-repeat}\r\n.deck .foot{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:7.5px;color:#8A8F9C}\r\n.deck .foot u{text-decoration:none;font-family:'Saira';letter-spacing:.1em;color:#565C6A}\r\n\r\n/* 入场逐个亮起 */\r\n.deck .l,.deck .r{opacity:0;transform:translateY(10px);transition:opacity .4s,transform .5s cubic-bezier(.16,1,.3,1)}\r\nbody.open .deck .l{opacity:1;transform:none;transition-delay:.18s}\r\nbody.open .deck .r{opacity:1;transform:none;transition-delay:.26s}\r\n.deck .spec div{padding:8px 9px;border-right:1px solid rgba(13,16,23,.16);\r\n  border-bottom:1px solid rgba(13,16,23,.16);background:none}\r\n.deck .spec div.inv{background:#0A0D18;border-color:#0A0D18}\r\n.deck .spec div.inv s{color:rgba(253,253,254,.62)}\r\n.deck .spec div.inv b{color:#FDFDFE}\r\n.deck .spec div.inv b.up{color:#FDFDFE}\r\n.deck .spec div.inv b.up i{background:#FDFDFE}\r\nbody.open .deck .spec div{opacity:1}\r\nbody.open .deck .spec div:nth-child(1){transition-delay:.30s}\r\nbody.open .deck .spec div:nth-child(2){transition-delay:.36s}\r\nbody.open .deck .spec div:nth-child(3){transition-delay:.42s}\r\nbody.open .deck .spec div:nth-child(4){transition-delay:.48s}\r\n.act{position:relative;overflow:hidden;margin-top:14px;height:48px;display:flex;align-items:center;\r\n  padding:0 14px;background:#0A0D18;cursor:pointer;transition:background .16s}\r\n.act:hover{background:#FDFDFE;outline:1px solid #0A0D18}\r\n.act::after{content:none}\r\nbody.open .act::after{animation:sweep 1.5s .55s ease-out 2}\r\n@keyframes sweep{0%{transform:translateX(-100%);opacity:.9}60%{opacity:.5}100%{transform:translateX(100%);opacity:0}}\r\n\r\n/* 跨黑白交界的同一条线：黑底上为白，白底上为黑 */\r\n.seamline{position:absolute;left:376px;top:517px;width:886px;height:2px;background:#FDFDFE;\r\n  mix-blend-mode:difference;pointer-events:none;z-index:14;opacity:.9}\r\n\r\n/* 收起提示 */\r\n.closehint{position:absolute;right:26px;bottom:12px;font-size:7.5px;color:#9AA0AC;letter-spacing:.14em}\r\n.tap{position:absolute;left:520px;top:846px;display:flex;align-items:center;gap:8px;\r\n  font-size:8px;color:rgba(186,200,233,.5);letter-spacing:.18em;transition:opacity .3s}\r\nbody.open .tap{opacity:0}\r\n.tap i{width:12px;height:12px;background:rgba(186,200,233,.5);\r\n  -webkit-mask:url(/laurel-center/art/center-v06/icons/chevron-right.svg) center/contain no-repeat;transform:rotate(90deg)}\r\n\r\n/* ============ v12：底舱＝模块功能页 ============ */\r\n.deck{left:468px;top:520px;width:724px;height:380px;padding:20px 26px 0}\r\n.deck .grain{opacity:.07;background:url(/laurel-center/art/center-v06/tex-band.jpg) 0 0/cover no-repeat;\r\n  mix-blend-mode:multiply;-webkit-mask-image:none;mask-image:none}\r\n\r\n.dhead{display:flex;justify-content:space-between;align-items:baseline}\r\n.dhead .e{font-size:8px;color:#565C6A;letter-spacing:.22em}\r\n.dhead .i{font-size:8px;color:#565C6A;letter-spacing:.14em}\r\n\r\n.dbody{display:flex;gap:20px;margin-top:14px}\r\n.dleft{width:330px;flex:none}\r\n.dleft .en2{font-size:9px;color:#565C6A;letter-spacing:.28em}\r\n.dleft h1{font-family:'Display';font-weight:900;font-size:38px;line-height:1.04;color:#0A0D18;\r\n  margin-top:5px;letter-spacing:-.015em}\r\n.dleft .tags{display:flex;gap:5px;margin-top:9px}\r\n.dleft .tg{height:18px;padding:0 7px;display:flex;align-items:center;gap:4px;\r\n  font-family:'Display';font-weight:900;font-size:8px;border:1px solid rgba(10,13,24,.55);color:#0A0D18}\r\n.dleft .tg.a{background:#0A0D18;border-color:#0A0D18;color:#FDFDFE;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 6px) 100%,0 100%)}\r\n.dleft .tg.a .d{width:4px;height:4px;background:#FDFDFE}\r\n.dleft .tg.b{font-family:'Text';font-weight:500;border-color:rgba(10,13,24,.22);color:#565C6A}\r\n.dleft .desc{margin-top:11px;font-family:'Text';font-size:11px;line-height:1.7;color:rgba(10,13,24,.72)}\r\n\r\n.dright{flex:1}\r\n.dright .spec{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid rgba(10,13,24,.22);\r\n  border-left:1px solid rgba(10,13,24,.12)}\r\n.dright .spec div{padding:7px 9px;border-right:1px solid rgba(10,13,24,.12);\r\n  border-bottom:1px solid rgba(10,13,24,.12);background:none}\r\n.dright .spec s{display:block;text-decoration:none;font-family:'Text';font-size:7px;color:#565C6A;letter-spacing:.04em}\r\n.dright .spec b{display:block;margin-top:2px;font-family:'Saira';font-weight:400;font-size:15px;\r\n  color:#0A0D18;font-stretch:112%;letter-spacing:.01em}\r\n.dright .spec b.cnv{font-family:'Display';font-weight:900;font-size:12px}\r\n.dright .spec div.inv{background:#0A0D18;border-color:#0A0D18}\r\n.dright .spec div.inv s{color:rgba(253,253,254,.62)}\r\n.dright .spec div.inv b{color:#FDFDFE}\r\n\r\n.caps{margin-top:16px;border-top:1px solid rgba(10,13,24,.22)}\r\n.cap{display:flex;align-items:center;height:24px;border-bottom:1px solid rgba(10,13,24,.10);\r\n  font-family:'Text';font-size:10.5px;color:rgba(10,13,24,.80)}\r\n.cap s{text-decoration:none;font-family:'Saira';font-size:8px;color:#8A8F9C;width:20px}\r\n.cap b{margin-left:auto;font-family:'Saira';font-size:9.5px;font-weight:400;color:#0A0D18;letter-spacing:.08em}\r\n.cap b.on{background:#0A0D18;color:#FDFDFE;padding:1px 7px}\r\n.cap b.off{color:#8A8F9C}\r\n\r\n.deck .act{margin-top:14px;height:46px}\r\n.deck .act b{font-size:12px}\r\n\r\n/* ============ v12：左侧差色 ============ */\r\n.reg{background:rgba(6,10,26,.90)}\r\n.reg::after{content:'';position:absolute;left:0;top:0;width:100%;height:100%;\r\n  background:url(/laurel-center/art/center-v06/tex-dots.png) 0 0/200px 200px repeat;opacity:.5;pointer-events:none;\r\n  -webkit-mask-image:linear-gradient(180deg,#000,rgba(0,0,0,.25) 62%,transparent)}\r\n.reg > *{position:relative;z-index:1}\r\n.reg .hd .c{background:#FDFDFE;color:#0A0D18;padding:2px 9px 3px;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 8px) 100%,0 100%)}\r\n.reg .hd .c b{color:#0A0D18}\r\n.reg .hd .c s{color:#565C6A}\r\n\r\n.srch{background:#FDFDFE;border-color:#FDFDFE;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 9px) 100%,0 100%)}\r\n.srch span{color:#565C6A}\r\n.srch kbd{color:#0A0D18;border-color:rgba(10,13,24,.25)}\r\n.srch i{background:#0A0D18}\r\n\r\n.chip{border-color:rgba(249,251,255,.22)}\r\n.chip.on{background:#FDFDFE;border-color:#FDFDFE;color:#0A0D18;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 7px) 100%,0 100%)}\r\n.chip.on b{color:#565C6A}\r\n\r\n/* ============ v14：无底板 · 工具条头 · 27px 账本行 ============ */\r\n.reg{left:0;top:96px;width:508px;height:auto;padding:0 40px;background:none;\r\n  -webkit-mask-image:none;mask-image:none;display:grid;align-content:start;\r\n  grid-template-columns:250px 148px;column-gap:14px;row-gap:0}\r\n.reg::after{display:none}\r\n.reg > *{z-index:auto}\r\n\r\n.reg .hd{grid-column:1;grid-row:1;background:#FDFDFE;padding:10px 15px 9px;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 13px) 100%,0 100%)}\r\n.reg .hd .e{color:#565C6A}\r\n.reg .hd h2{color:#0A0D18;margin-top:2px;font-size:23px}\r\n.reg .hd .c{padding:0;background:none;clip-path:none}\r\n.reg .hd .c b{color:#0A0D18;font-size:32px}\r\n.reg .hd .c s{color:#565C6A;font-size:6.5px}\r\n.reg .hr{display:none}\r\n\r\n.srch{grid-column:2;grid-row:1;align-self:end;margin:0 0 8px;height:28px;border:0;\r\n  background:#FDFDFE;clip-path:polygon(0 0,100% 0,calc(100% - 9px) 100%,0 100%)}\r\n.srch span{font-size:10px;color:#565C6A}\r\n.srch kbd{font-size:7.5px;color:#0A0D18;border-color:rgba(10,13,24,.28)}\r\n\r\n.chips{grid-column:1/3;grid-row:2;margin:7px 0 0}\r\n.chip{height:22px;font-size:9.5px}\r\n\r\n.list{grid-column:1/3;grid-row:3;margin:11px 0 0}\r\n.row{height:38px;padding:0 6px 0 12px;gap:11px;border-top:1px solid rgba(249,251,255,.14)}\r\n.row:last-child{border-bottom:1px solid rgba(249,251,255,.14)}\r\n.row .no{width:26px;font-size:8.5px;color:rgba(249,251,255,.40)}\r\n.row .nm{font-size:13.5px}\r\n.row .en2{display:none}\r\n.row .rt{display:flex;align-items:baseline;gap:8px}\r\n.row .vs{font-size:9.5px}\r\n.row .st{font-size:7.5px;margin-top:0}\r\n\r\n.row.sel{margin:0 -40px;width:496px;padding:0 22px 0 52px;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 15px) 100%,0 100%)}\r\n.row.sel::before{left:0;width:4px;height:100%;background:#0A0D18}\r\n.row.sel .no{width:24px;color:rgba(10,13,24,.55)}\r\n.row.sel .nm{font-size:14px}\r\n.row.sel .vs{color:#0A0D18}\r\n.row.sel .st{color:rgba(10,13,24,.62)}\r\n\r\n.q,.hints{display:none}\r\n\r\n.vspine-off{position:absolute;left:478px;top:96px;width:1px;height:372px;\r\n  background:linear-gradient(180deg,rgba(249,251,255,.26),rgba(249,251,255,.04))}\r\n\r\n/* ============ v16：左下白板（差色）+  activid 记录 ============ */\r\n.low{position:absolute;left:0;top:520px;width:452px;height:380px;background:#FDFDFE;\r\n  padding:20px 26px 0;display:flex;flex-direction:column}\r\n.low .lhd{display:flex;justify-content:space-between;align-items:baseline;\r\n  padding-bottom:6px;border-bottom:1px solid rgba(10,13,24,.30)}\r\n.low .lhd .e{font-size:8.5px;color:#565C6A;letter-spacing:.2em}\r\n.low .lhd .i{font-size:8.5px;color:#8A8F9C;letter-spacing:.14em}\r\n.lrow{display:flex;align-items:center;height:30px;gap:10px;\r\n  border-bottom:1px solid rgba(10,13,24,.10)}\r\n.lrow s{text-decoration:none;font-size:8.5px;color:#8A8F9C;width:34px}\r\n.lrow b{font-family:'Text';font-weight:500;font-size:10.5px;color:#0A0D18}\r\n.lrow em{font-style:normal;font-family:'Text';font-size:9px;color:#565C6A;\r\n  margin-left:auto;text-align:right}\r\n\r\n.trio{display:flex;margin-top:auto;margin-bottom:22px;padding-top:12px;\r\n  border-top:1px solid rgba(10,13,24,.30)}\r\n.tc{flex:1;position:relative;padding-left:12px}\r\n.tc:first-child{padding-left:0}\r\n.tc + .tc{border-left:1px solid rgba(10,13,24,.14);padding-left:14px}\r\n.tc s{text-decoration:none;display:block;font-family:'Text';font-size:8px;color:#565C6A;letter-spacing:.06em}\r\n.tc b{display:block;margin-top:2px;font-size:28px;font-weight:400;color:#0A0D18;line-height:1}\r\n\r\n/* ============ v17：模块目录竖向铺满左栏 ============ */\r\n.reg{top:96px;width:512px;padding:0 40px;height:auto}\r\n.list{margin:14px 0 0;display:flex;flex-direction:column}\r\n.row{height:96px;padding:0 8px 0 14px;gap:16px;border-top:1px solid rgba(249,251,255,.13)}\r\n.row:last-child{border-bottom:1px solid rgba(249,251,255,.13)}\r\n.row .no{width:30px;font-size:10px;color:rgba(249,251,255,.40);align-self:flex-start;margin-top:22px}\r\n.row .nm{font-size:17px;color:rgba(249,251,255,.78)}\r\n.row .en2{display:block;font-size:8px;color:rgba(249,251,255,.32);margin-top:5px;letter-spacing:.18em}\r\n.row .rt{display:flex;flex-direction:column;align-items:flex-end;gap:6px}\r\n.row .vs{font-size:12px;color:rgba(249,251,255,.55)}\r\n.row .st{font-size:8px;color:rgba(249,251,255,.38)}\r\n\r\n.row.sel{height:96px;margin:0 -40px;width:512px;padding:0 26px 0 54px;\r\n  clip-path:polygon(0 0,100% 0,calc(100% - 18px) 100%,0 100%)}\r\n.row.sel .no{width:30px;margin-top:22px;color:rgba(10,13,24,.5)}\r\n.row.sel .nm{font-size:18px;color:#0A0D18}\r\n.row.sel .en2{display:block;color:rgba(10,13,24,.45)}\r\n.row.sel .vs{font-size:12px;color:#0A0D18}\r\n.row.sel .st{font-size:8px;color:rgba(10,13,24,.55)}\r\n\r\n.vspine-off{left:492px;top:96px;height:776px}\r\n.seamline{left:504px}\r\n\r\n/* ============ v18：列表跨明暗交界 —— 上半白字，下半反色 ============ */\r\n.reg{width:492px;padding:0 40px;top:96px}\r\n.list{margin:14px 0 0}\r\n.row{height:96px;border-top:1px solid rgba(249,251,255,.13)}\r\n.row:last-child{border-bottom:none}\r\n.row.sel{height:96px;margin:0 -40px;width:452px;padding:0 24px 0 54px}\r\n\r\n.lowplate{position:absolute;left:0;top:396px;width:452px;height:384px;background:#FDFDFE;\r\n  clip-path:polygon(0 0,100% 26px,100% 100%,0 100%);z-index:0}\r\n.list{position:relative;z-index:2}\r\n\r\n/* 落在白板上的四行：黑字 */\r\n.row.over{border-top-color:rgba(10,13,24,.16)}\r\n.row.over .no{color:rgba(10,13,24,.42)}\r\n.row.over .nm{color:#0A0D18}\r\n.row.over .en2{color:rgba(10,13,24,.45)}\r\n.row.over .vs{color:#0A0D18}\r\n.row.over .st{color:rgba(10,13,24,.55)}\r\n.row.over:hover{background:rgba(10,13,24,.05)}\r\n\r\n/* 选中：在自己的底色上反相 */\r\n.row.sel{background:#FDFDFE}\r\n.row.sel .nm{color:#0A0D18}\r\n.row.sel::before{background:#0A0D18}\r\n.row.sel.over{background:#0A0D18}\r\n.row.sel.over .nm{color:#FDFDFE}\r\n.row.sel.over .en2{color:rgba(253,253,254,.55)}\r\n.row.sel.over .no{color:rgba(253,253,254,.5)}\r\n.row.sel.over .vs{color:#FDFDFE}\r\n.row.sel.over .st{color:rgba(253,253,254,.6)}\r\n.row.sel.over::before{background:#FDFDFE}\r\n\r\n.vspine-off{left:462px;top:96px;height:776px}\r\n.seamline{left:470px;top:466px;width:700px}\r\n\r\n/* ============ v19：斜切分界 + 序号轴 ============ */\r\n/* 白板上边界斜切：左 492 → 右 468（约 3°） */\r\n.lowplate{clip-path:polygon(0 0,100% -24px,100% 100%,0 100%)}\r\n\r\n/* 选中行在同一角度上被切一刀：黑块顶边与白板边缘重合 */\r\n.row.sel.over{clip-path:polygon(0 0,100% -24px,calc(100% - 18px) 100%,0 100%)}\r\n.row.sel{clip-path:polygon(0 0,100% 0,calc(100% - 18px) 100%,0 100%)}\r\n\r\n/* 序号列变成一根轴：竖线 + 每行一个刻度 */\r\n.row{padding-left:0}\r\n.row .no{align-self:stretch;width:44px;margin-top:0;padding-top:24px;\r\n  position:relative;font-size:10px;text-align:right;padding-right:16px}\r\n.row .no::after{content:'';position:absolute;right:0;top:0;width:1px;height:100%;\r\n  background:rgba(249,251,255,.17)}\r\n.row .no::before{content:'';position:absolute;right:-5px;top:23px;width:5px;height:1px;\r\n  background:rgba(249,251,255,.34)}\r\n.row.sel .no{padding-right:16px;width:44px;margin-top:0;padding-top:24px}\r\n.row.sel .no::after,.row.sel .no::before{background:rgba(10,13,24,.42)}\r\n.row.sel.over .no::after{background:rgba(253,253,254,.35)}\r\n.row.sel.over .no::before{background:rgba(253,253,254,.6)}\r\n\r\n.row.over .no::after{background:rgba(10,13,24,.16)}\r\n.row.over .no::before{background:rgba(10,13,24,.34)}\r\n\r\n/* 轴的首尾各加一道长刻度 */\r\n.row:first-child .no::before{width:9px;right:-9px}\r\n.row:last-child{position:relative}\r\n.row:last-child .no::after{height:100%}\r\n\r\n/* ============ v20：左栏整列落在白板上 ============ */\r\n.lowplate{top:104px;height:676px;width:452px;clip-path:none;background:#FDFDFE}\r\n\r\n/* 七行统一：黑字、黑轴、黑刻度 */\r\n.row,.row.over{border-top-color:rgba(10,13,24,.16)}\r\n.row .no,.row.over .no{color:rgba(10,13,24,.42)}\r\n.row .no::after,.row.over .no::after{background:rgba(10,13,24,.18)}\r\n.row .no::before,.row.over .no::before{background:rgba(10,13,24,.38)}\r\n.row .nm,.row.over .nm{color:#0A0D18}\r\n.row .en2,.row.over .en2{color:rgba(10,13,24,.42)}\r\n.row .vs,.row.over .vs{color:rgba(10,13,24,.62)}\r\n.row .st,.row.over .st{color:rgba(10,13,24,.45)}\r\n.row:hover,.row.over:hover{background:rgba(10,13,24,.045)}\r\n\r\n/* 选中：整块反相，右端一刀，左端白脊 */\r\n.row.sel,.row.sel.over{background:#0A0D18;clip-path:polygon(0 0,100% 0,calc(100% - 18px) 100%,0 100%)}\r\n.row.sel::before,.row.sel.over::before{background:#FDFDFE}\r\n.row.sel .nm,.row.sel.over .nm{color:#FDFDFE}\r\n.row.sel .en2,.row.sel.over .en2{color:rgba(253,253,254,.55)}\r\n.row.sel .no,.row.sel.over .no{color:rgba(253,253,254,.5)}\r\n.row.sel .no::after,.row.sel.over .no::after{background:rgba(253,253,254,.30)}\r\n.row.sel .no::before,.row.sel.over .no::before{background:rgba(253,253,254,.66)}\r\n.row.sel .vs,.row.sel.over .vs{color:#FDFDFE}\r\n.row.sel .st,.row.sel.over .st{color:rgba(253,253,254,.62)}\r\n\r\n/* 白板与底舱之间：留 16px 缝，不放任何东西 */\r\n\r\n/* ============ v21：碑铭 —— 内框、星轨、印记 ============ */\r\n/* 白板：加一圈内嵌墨线（碑刻边距），并在左下压两圈星轨 */\r\n.lowplate{overflow:hidden}\r\n.lowplate::after{content:'';position:absolute;left:9px;top:9px;right:9px;bottom:9px;\r\n  border:1px solid rgba(10,13,24,.20);pointer-events:none}\r\n.orb{position:absolute;left:-212px;bottom:-190px;width:420px;height:420px;border-radius:50%;\r\n  border:1px solid rgba(10,13,24,.16);pointer-events:none}\r\n.orb.b{left:-166px;bottom:-146px;width:330px;height:330px;border-color:rgba(10,13,24,.10)}\r\n.orb.c{left:-120px;bottom:-104px;width:245px;height:245px;border-color:rgba(10,13,24,.06)}\r\n\r\n/* 选中行：一枚印记（白色菱形）落在名字前 */\r\n.row.sel{background-image:url(/laurel-center/art/center-v06/emblem.png);background-position:200% 50%;background-size:0 0}\r\n.row.sel::before{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;opacity:.28;\r\n  background:url(/laurel-center/art/center-v06/tex-band.jpg) -40px -20px/320px 300px no-repeat;\r\n  transform:skewX(-13deg) scale(1.6);transform-origin:left center;\r\n  mix-blend-mode:multiply}\r\n.row.sel .nm::before{content:'';display:inline-block;width:6px;height:6px;background:#FDFDFE;\r\n  transform:rotate(45deg);margin-right:11px;vertical-align:3px}\r\n.row.sel .nm{letter-spacing:.02em}\r\n\r\n/* 模块页：内嵌墨线 + 右上星轨弧 */\r\n.deck{overflow:hidden}\r\n.deck::after{box-shadow:inset 0 1px 0 rgba(249,251,255,.42),inset 0 0 0 1px rgba(10,13,24,.0),\r\n  inset 0 0 0 9px rgba(255,255,255,0),inset 9px 9px 0 -8px rgba(10,13,24,.18),\r\n  inset -9px -9px 0 -8px rgba(10,13,24,.10)}\r\n.deck .arc{position:absolute;right:-150px;top:-150px;width:340px;height:340px;border-radius:50%;\r\n  border:1px solid rgba(10,13,24,.14);pointer-events:none}\r\n.deck .arc.b{right:-96px;top:-96px;width:230px;height:230px;border-color:rgba(10,13,24,.09)}\r\n\r\n/* ============ v22：半透铭板 —— 让人物透出来 ============ */\r\n.lowplate{background:rgba(250,250,248,.62);\r\n  }\r\n.deck{background:rgba(250,250,248,.64);\r\n  }\r\n.lowplate::after{border-color:rgba(10,13,24,.16)}\r\n.orb{border-color:rgba(10,13,24,.12)}\r\n.orb.b{border-color:rgba(10,13,24,.08)}\r\n.orb.c{border-color:rgba(10,13,24,.05)}\r\n.deck .arc{border-color:rgba(10,13,24,.10)}\r\n.deck .arc.b{border-color:rgba(10,13,24,.06)}\r\n/* 字色略加深，保证在透底上可读 */\r\n.row .nm{color:#0A0D18}\r\n.row .vs{color:rgba(10,13,24,.72)}\r\n.row .st{color:rgba(10,13,24,.52)}\r\n.row .en2{color:rgba(10,13,24,.48)}\r\n.row .no{color:rgba(10,13,24,.5)}\r\n.deck .dleft .desc{color:rgba(10,13,24,.82)}\r\n/* 选中行保持实心，作为唯一的“硬块” */\r\n.row.sel,.row.sel.over{background:#0A0D18}\r\n/* 顶栏铭牌与搜索也透一点 */\r\n.reg .hd{background:rgba(250,250,248,.72)}\r\n.srch{background:rgba(250,250,248,.72)}\r\n\r\n/* ============ v23：深色铭板+ 唯一白色差色 ============ */\r\n/* 面板：极深半透 + 发丝边，人物透出 */\r\n.lowplate{background:rgba(8,10,18,.62);border-right:1px solid rgba(249,251,255,.10)}\r\n.lowplate::after{border-color:rgba(249,251,255,.10)}\r\n.orb{border-color:rgba(249,251,255,.07)}\r\n.orb.b,.orb.c{border-color:rgba(249,251,255,.045)}\r\n\r\n/* 行：白字 + 白色轴 */\r\n.row,.row.over{border-top-color:rgba(249,251,255,.12)}\r\n.row .no,.row.over .no{color:rgba(249,251,255,.42)}\r\n.row .no::after,.row.over .no::after{background:rgba(249,251,255,.16)}\r\n.row .no::before,.row.over .no::before{background:rgba(249,251,255,.34)}\r\n.row .nm,.row.over .nm{color:rgba(249,251,255,.92)}\r\n.row .en2,.row.over .en2{color:rgba(249,251,255,.40)}\r\n.row .vs,.row.over .vs{color:rgba(249,251,255,.55)}\r\n.row .st,.row.over .st{color:rgba(249,251,255,.34)}\r\n.row:hover,.row.over:hover{background:rgba(249,251,255,.055)}\r\n\r\n/* 唯一的白：选中行整块反相 */\r\n.row.sel,.row.sel.over{background:#FDFDFE}\r\n.row.sel::before,.row.sel.over::before{background:#0A0D18}\r\n.row.sel .nm,.row.sel.over .nm{color:#0A0D18}\r\n.row.sel .en2,.row.sel.over .en2{color:rgba(10,13,24,.45)}\r\n.row.sel .no,.row.sel.over .no{color:rgba(10,13,24,.5)}\r\n.row.sel .no::after,.row.sel.over .no::after{background:rgba(10,13,24,.2)}\r\n.row.sel .no::before,.row.sel.over .no::before{background:rgba(10,13,24,.5)}\r\n.row.sel .vs,.row.sel.over .vs{color:#0A0D18}\r\n.row.sel .st,.row.sel.over .st{color:rgba(10,13,24,.55)}\r\n.row.sel .nm::before{background:#0A0D18}\r\n\r\n/* 顶部铭牌与搜索：深色 */\r\n.reg .hd{background:rgba(8,10,18,.72);border-right:1px solid rgba(249,251,255,.10)}\r\n.reg .hd .e{color:rgba(249,251,255,.55)}\r\n.reg .hd h2{color:rgba(249,251,255,.95)}\r\n.reg .hd .c b{color:rgba(249,251,255,.95)}\r\n.reg .hd .c s{color:rgba(249,251,255,.35)}\r\n.srch{background:rgba(8,10,18,.72);border:1px solid rgba(249,251,255,.14)}\r\n.srch span{color:rgba(249,251,255,.5)}\r\n.srch kbd{color:rgba(249,251,255,.5);border-color:rgba(249,251,255,.18)}\r\n\r\n/* 模块页：同族深色 */\r\n.deck{background:rgba(8,10,18,.66)}\r\n.deck .dhead .e,.deck .dhead .i{color:rgba(249,251,255,.45)}\r\n.deck .dleft .en2{color:rgba(249,251,255,.62)}\r\n.deck .dleft h1{color:#F7FAFE}\r\n.deck .dleft .desc{color:rgba(249,251,255,.66)}\r\n.deck .dleft .tg{border-color:rgba(249,251,255,.34);color:rgba(249,251,255,.85)}\r\n.deck .dleft .tg.a{background:#FDFDFE;border-color:#FDFDFE;color:#0A0D18}\r\n.deck .dleft .tg.a .d{background:#0A0D18}\r\n.deck .dleft .tg.b{border-color:rgba(249,251,255,.18);color:rgba(249,251,255,.55)}\r\n.deck .dright .spec{border-top-color:rgba(249,251,255,.18);border-left-color:rgba(249,251,255,.10)}\r\n.deck .dright .spec div{border-right-color:rgba(249,251,255,.10);border-bottom-color:rgba(249,251,255,.10);\r\n  background:none}\r\n.deck .dright .spec s{color:rgba(249,251,255,.42)}\r\n.deck .dright .spec b{color:rgba(249,251,255,.94)}\r\n.deck .dright .spec b.cnv{color:rgba(249,251,255,.94)}\r\n.deck .dright .spec div.inv{background:#FDFDFE;border-color:#FDFDFE}\r\n.deck .dright .spec div.inv s{color:rgba(10,13,24,.55)}\r\n.deck .dright .spec div.inv b{color:#0A0D18}\r\n.deck .cap{border-bottom-color:rgba(249,251,255,.10);color:rgba(249,251,255,.62)}\r\n.deck .cap s{color:rgba(249,251,255,.30)}\r\n.deck .cap b{color:rgba(249,251,255,.9)}\r\n.deck .cap b.on{background:#FDFDFE;color:#0A0D18}\r\n.deck .cap b.off{color:rgba(249,251,255,.35)}\r\n.deck .act{background:#FDFDFE}\r\n.deck .act b{color:#0A0D18}\r\n.deck .act s{color:rgba(10,13,24,.5)}\r\n.deck .act i{background:#0A0D18}\r\n.deck .closehint{color:rgba(249,251,255,.35)}\r\n.deck .arc{border-color:rgba(249,251,255,.09)}\r\n.deck .arc.b{border-color:rgba(249,251,255,.055)}\r\n\r\n/* ============ v24：官方强调色只落两处 ============ */\r\n:root{--ef:#D6DE1C}\r\n/* 1) 当前行左侧的脊 */\r\n.row.sel::before,.row.sel.over::before{background:var(--ef)}\r\n/* 2) 主操作条 */\r\n.deck .act{background:var(--ef)}\r\n.deck .act b{color:#0A0D18}\r\n.deck .act i{background:#0A0D18}\r\n/* 微标加一个色点，标记“当前区块” */\r\n.deck .dhead .e::before{content:'';display:inline-block;width:5px;height:5px;\r\n  background:var(--ef);margin-right:7px;vertical-align:1px}\r\n.reg .hd .e::before{content:'';display:inline-block;width:5px;height:5px;\r\n  background:var(--ef);margin-right:7px;vertical-align:1px}\r\n\r\n/* ============ v25：基石封印环 + 丝线 + 星芒 ============ */\r\n.seal{position:absolute;border-radius:50%;pointer-events:none;\r\n  background:\r\n    repeating-conic-gradient(from 0deg,rgba(46,107,255,.55) 0 .7deg,transparent .7deg 7.5deg),\r\n    radial-gradient(circle,transparent 0 44%,rgba(46,107,255,.30) 44% 44.5%,transparent 44.5% 62%,rgba(46,107,255,.18) 62% 62.4%,transparent 62.4%);\r\n  -webkit-mask-image:radial-gradient(circle,#000 0 58%,rgba(0,0,0,.35) 72%,transparent 86%)}\r\n.lowplate .seal{left:-150px;bottom:-170px;width:470px;height:470px;opacity:.55}\r\n.deck .seal{right:-130px;top:-140px;width:390px;height:390px;opacity:.42}\r\n\r\n/* 蓝色丝线 */\r\n.fil{position:absolute;height:1px;background:linear-gradient(90deg,transparent,rgba(46,107,255,.65) 30%,rgba(120,180,255,.9) 60%,transparent);\r\n  pointer-events:none;transform-origin:left center}\r\n.fil.a{left:210px;top:392px;width:760px;transform:rotate(-7deg)}\r\n.fil.b{left:592px;top:214px;width:620px;transform:rotate(24deg);opacity:.75}\r\n\r\n/* 选中行前：眼里那点星芒 */\r\n.row.sel{background-image:url(/laurel-center/art/center-v06/emblem.png);background-position:200% 50%;background-size:0 0}\r\n.row.sel::before{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;opacity:.28;\r\n  background:url(/laurel-center/art/center-v06/tex-band.jpg) -40px -20px/320px 300px no-repeat;\r\n  transform:skewX(-13deg) scale(1.6);transform-origin:left center;\r\n  mix-blend-mode:multiply}\r\n.row.sel .nm::before{content:'';width:11px;height:11px;background:#D6DE1C;\r\n  clip-path:polygon(50% 0,61% 39%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 39%);\r\n  transform:none;margin-right:10px;vertical-align:-1px}\r\n\r\n/* 模块页序号前也来一枚 */\r\n.deck .dhead .i::before{content:'';display:inline-block;width:8px;height:8px;background:#D6DE1C;\r\n  clip-path:polygon(50% 0,61% 39%,100% 50%,61% 61%,50% 100%,39% 61%,0 50%,39% 39%);\r\n  margin-right:8px;vertical-align:0}\r\n\r\n/* ============ v26：行收紧 · 方角选中 · 封印盘改白底黑纹 ============ */\r\n.row{height:62px;padding:0 26px 0 14px;gap:8px}\r\n.row .no{width:24px;font-size:8.5px;text-align:left;padding:0}\r\n.row .no::after{display:none}\r\n.row .no::before{display:none}\r\n.row .nm{font-size:14px}\r\n.row .en2{font-size:7px;margin-top:2px}\r\n.row .rt{gap:9px}\r\n.row .vs{font-size:9.5px}\r\n.row .st{font-size:7px}\r\n\r\n/* 选中：直角白块 + 墨点纹理，不再斜切 */\r\n.row.sel,.row.sel.over{clip-path:none;margin:0 -40px;width:452px;padding:0 26px 0 54px;\r\n  background:#FDFDFE;position:relative}\r\n.row.sel::after{content:none}\r\n.row.sel .rt{position:relative;z-index:3}\r\n.row.sel .nm{position:relative;z-index:3}\r\n.row.sel .no{position:relative;z-index:3}\r\n.row.sel::before{width:3px;background:#D6DE1C}\r\n.row.sel .no{width:24px;padding:0;text-align:left}\r\n\r\n/* 封印盘：白底 + 黑辐条 + 黑环（照图一的徽记画法） */\r\n.seal{background:\r\n    repeating-conic-gradient(from 0deg,rgba(249,251,255,.55) 0 .55deg,transparent .55deg 6.5deg),\r\n    radial-gradient(circle,transparent 0 42%,rgba(249,251,255,.30) 42% 42.5%,transparent 42.5% 62%,rgba(249,251,255,.16) 62% 62.4%,transparent 62.4%);\r\n  -webkit-mask-image:radial-gradient(circle,transparent 0 26%,#000 34%,rgba(0,0,0,.45) 62%,transparent 82%);\r\n  border-radius:50%;pointer-events:none}\r\n.lowplate .seal{left:-110px;bottom:-130px;width:390px;height:390px;opacity:.30}\r\n.deck .seal{right:-130px;top:-150px;width:320px;height:320px;opacity:.24}\r\n\r\n/* 丝线改白，不再用蓝 */\r\n.fil{background:linear-gradient(90deg,transparent,rgba(249,251,255,.35) 30%,rgba(249,251,255,.10) 70%,transparent)}\r\n\r\n/* 主操作条：白底黑字，黄绿只留选中脊 */\r\n.deck .act{background:#FDFDFE}\r\n.deck .act b{color:#0A0D18}\r\n.deck .act i{background:#0A0D18}\r\n.deck .act s{color:rgba(10,13,24,.45)}\r\n/* 微标色点改白 */\r\n.reg .hd .e::before,.deck .dhead .e::before{background:#FDFDFE}\r\n.deck .dhead .i::before{background:#FDFDFE}\r\n\r\n/* ============ v27：选中与候选同尺寸 · 候选带无限纹 ============ */\r\n.row.sel,.row.sel.over{margin:0;width:auto;padding:0 26px 0 14px;\r\n  clip-path:none;background:#FDFDFE;position:relative}\r\n.row.sel .no{padding:0;text-align:left}\r\n/* 候选行：名字前一枚无限纹（徽记里那圈黑带 + 四芒） */\r\n.row:not(.sel) .nm::before{content:'';display:inline-block;width:15px;height:12px;margin-right:9px;\r\n  vertical-align:-1px;background:rgba(249,251,255,.26);\r\n  -webkit-mask:url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 26 20'><g fill='none' stroke='%23000' stroke-width='1.5'><ellipse cx='8.6' cy='10' rx='6.4' ry='5'/><ellipse cx='17.4' cy='10' rx='6.4' ry='5'/></g><path d='M13 4.2 14.1 8.9 18.8 10 14.1 11.1 13 15.8 11.9 11.1 7.2 10 11.9 8.9Z' fill='%23000'/></svg>\") center/contain no-repeat}\r\n\r\n\r\n/* ============ v28：选中块对齐文字列 · 无限纹两态 ============ */\r\n.row.sel,.row.sel.over{margin:0 0 0 14px;width:auto;padding:0 26px 0 12px;height:62px}\r\n.row.sel::before{left:0;width:3px}\r\n.row.sel .nm{font-size:15px}\r\n.row.sel .vs{font-size:10px}\r\n.row.sel .en2{font-size:7.2px}\r\n\r\n/* 右侧状态字拿掉，状态交给纹样 */\r\n.row .st,.row.sel .st{display:none}\r\n.row .rt{display:flex;align-items:baseline;gap:0}\r\n.row .vs{font-size:9.5px}\r\n\r\n/* 无限纹三态：未装=空心 · 已装=实白 · 可更新=黄绿 */\r\n\r\n\r\n\r\n/* ============ v29：无限纹以右侧徽记的做法进选中框 ============ */\r\n/* 选中行左侧：徽记本体（黑墨，34px），替代原来的小星 */\r\n.row.sel{background-image:url(/laurel-center/art/center-v06/emblem.png);background-position:200% 50%;background-size:0 0}\r\n.row.sel::before{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;opacity:.28;\r\n  background:url(/laurel-center/art/center-v06/tex-band.jpg) -40px -20px/320px 300px no-repeat;\r\n  transform:skewX(-13deg) scale(1.6);transform-origin:left center;\r\n  mix-blend-mode:multiply}\r\n.row.sel .nm::before{content:'';width:42px;height:34px;margin-right:12px;vertical-align:-9px;\r\n  background:url(/laurel-center/art/center-v06/emblem.png) no-repeat center/contain;transform:none;\r\n  clip-path:none}\r\n/* 选中行右端：同形状放大做墨印水纹（6% 黑），被块边裁掉一部分 */\r\n/* 水纹去掉了，避免块外飘一条弧 */\r\n/* 版本号让位 */\r\n.row.sel .rt{position:relative;z-index:2;padding-right:38px}\r\n.row.sel .vs,.row.sel .st{position:relative;z-index:2}\r\n\r\n/* ============ v30：左栏收紧 + 选中框右侧徽记水纹 ============ */\r\n.row{padding:0 26px 0 4px}\r\n.row .no{width:18px;font-size:8px}\r\n.row:not(.sel) .nm::before{margin-right:8px}\r\n.row.sel,.row.sel.over{margin:0 0 0 4px;padding:0 26px 0 8px;overflow:hidden}\r\n.row.sel::before{left:0;width:3px}\r\n/* 徽记水纹：菱形框 + ∞ + 四芒，压在选中框右半，边缘被裁 */\r\n.row.sel::after{content:'';position:absolute;inset:0;pointer-events:none;\r\n  background:url(/laurel-center/art/center-v06/emblem.png) no-repeat right 4px center/104px 106px;\r\n  opacity:.17;mix-blend-mode:multiply}\r\n.row.sel .rt{padding-right:26px}\r\n\r\n/* ============ v34：独立水印槽（脱离 flex 布局） ============ */\r\n.slot{display:none}\r\n.row.sel .slot{display:block;position:absolute;right:-40px;top:-26px;width:430px;height:170px;\r\n  pointer-events:none;z-index:1;overflow:hidden}\r\n.stain{position:absolute;left:0;right:0;top:0;bottom:0;\r\n  background:url(/laurel-center/art/center-v06/tex-splat.png) -40px 0/230px 230px repeat;\r\n  transform:skewX(-20deg);transform-origin:right center;\r\n  opacity:.70;mix-blend-mode:multiply;\r\n  -webkit-mask-image:linear-gradient(270deg,#000 0 46%,rgba(0,0,0,.35) 72%,transparent 96%);\r\n  mask-image:linear-gradient(270deg,#000 0 46%,rgba(0,0,0,.35) 72%,transparent 96%)}\r\n.stamp{position:absolute;right:-26px;top:-64px;width:196px;height:196px;\r\n  background:url(/laurel-center/art/center-v06/emblem.png) center/contain no-repeat;\r\n  transform:skewX(-20deg) rotate(-3deg);transform-origin:right center;\r\n  opacity:.32;mix-blend-mode:multiply}\r\n.row.sel .nm,.row.sel .rt,.row.sel .no{position:relative;z-index:3}-index:3}\r\n\r\n.vspine,.vspine-off,.seamline{display:none!important}\r\n.toprule{width:452px!important}\r\n\r\n/* ============ v41：边栏边界可切换（渐隐 / 实体） ============ */\r\n.lowplate{border-right:0!important;\r\n  -webkit-mask-image:linear-gradient(90deg,#000 0 86%,rgba(0,0,0,.55) 94%,transparent 100%);\r\n  mask-image:linear-gradient(90deg,#000 0 86%,rgba(0,0,0,.55) 94%,transparent 100%)}\r\n.reg .hd,.srch{clip-path:none}\r\nbody.solid-edge .lowplate{border-right:1px solid rgba(249,251,255,.30)!important;\r\n  -webkit-mask-image:none;mask-image:none}\r\n\r\n/* 设置项：边栏边界 */\r\n.edgeset{position:absolute;right:22px;top:832px;display:flex;align-items:center;gap:8px;z-index:9}\r\n.edgeset .lb{font-family:'Text';font-size:8px;color:rgba(249,251,255,.45);letter-spacing:.1em}\r\n.seg{display:flex;border:1px solid rgba(249,251,255,.18)}\r\n.seg b{font-family:'Text';font-weight:500;font-size:8px;padding:3px 8px;color:rgba(249,251,255,.5);\r\n  cursor:pointer;letter-spacing:.06em}\r\n.seg b.on{background:#F9FBFF;color:#0A0D18}\r\n\r\n/* ============ v42：底舱收紧 —— 高度按内容，操作条内联 ============ */\r\n.deck{top:656px;height:244px;padding:16px 24px 0}\r\n.deck .dbody{gap:18px;margin-top:10px}\r\n.deck .dleft{width:296px}\r\n.deck .dleft h1{font-size:31px;margin-top:4px}\r\n.deck .dleft .en2{font-size:8px}\r\n.deck .dleft .tags{margin-top:7px}\r\n.deck .dleft .tg{height:17px;font-size:7.5px}\r\n.deck .dleft .desc{margin-top:8px;font-size:9.5px;line-height:1.62}\r\n.deck .dright .spec{grid-template-columns:1fr 1fr}\r\n.deck .dright .spec div{padding:6px 8px}\r\n.deck .dright .spec b{font-size:13.5px}\r\n.deck .caps{margin-top:10px;width:302px}\r\n.deck .cap{height:19px;font-size:9px}\r\n.deck .cap b{font-size:8.5px}\r\n.deck .act{position:absolute;right:24px;bottom:16px;width:214px;height:40px;margin:0;padding:0 13px}\r\n.deck .act b{font-size:11.5px}\r\n.deck .act s{font-size:7.5px}\r\n.deck .closehint{bottom:8px;right:auto;left:24px;font-size:7px}\r\n\r\n/* ============ v43：两列 —— 左：标题/描述/能力，右：规格/操作（独占一列） ============ */\r\n.deck{height:250px}\r\n.deck .dbody{display:grid;grid-template-columns:308px 1fr;gap:20px;margin-top:10px;height:calc(100% - 60px)}\r\n.deck .dleft{width:auto;display:flex;flex-direction:column}\r\n.deck .dright{display:flex;flex-direction:column;min-width:0}\r\n.deck .dright .spec{margin-top:0}\r\n.deck .caps{margin-top:auto;width:auto}\r\n.deck .act{position:static;margin-top:12px;width:100%;height:38px}\r\n\r\n/* ============ v44：模块设置页 ============ */\r\n.setview{display:none;position:absolute;right:36px;top:110px;width:404px;height:auto;min-height:0;\r\n  background:rgba(8,10,18,.72);\r\n  border:1px solid rgba(249,251,255,.14);\r\n  clip-path:polygon(0 0,100% 0,100% calc(100% - 26px),calc(100% - 26px) 100%,0 100%);\r\n  padding:22px 24px 0;flex-direction:column;z-index:20}\r\nbody.setmode .setview{display:flex}\r\nbody.setmode .deck{opacity:0;pointer-events:none}\r\n\r\n\r\n.svhead{display:flex;justify-content:space-between;align-items:baseline}\r\n.svhead .e{font-size:8px;color:rgba(249,251,255,.45);letter-spacing:.22em}\r\n.svhead .i{font-size:8px;color:rgba(249,251,255,.45);letter-spacing:.14em}\r\n.svtitle{margin-top:6px;font-family:'Display';font-weight:900;font-size:24px;color:#F7FAFE}\r\n.svtitle::before{content:'';display:inline-block;width:5px;height:5px;background:#D6DE1C;\r\n  margin-right:9px;vertical-align:4px}\r\n.svlist{margin-top:10px;border-top:1px solid rgba(249,251,255,.14)}\r\n.svrow{display:grid;grid-template-columns:1fr auto;align-items:center;height:58px;\r\n  border-bottom:1px solid rgba(249,251,255,.10);column-gap:12px}\r\n.svrow .lb{display:block;font-family:'Text';font-size:11px;color:rgba(249,251,255,.86)}\r\n.svrow .ds{display:block;font-family:'Text';font-size:8px;color:rgba(249,251,255,.34);margin-top:3px}\r\n.svrow .ct{grid-column:2;grid-row:1 / span 2;display:flex;align-items:center;gap:8px}\r\n.svrow .lb{grid-column:1;grid-row:1}\r\n.svrow .ds{grid-column:1;grid-row:2;margin-top:0}\r\n/* 开关 */\r\n.sw{width:30px;height:14px;border:1px solid rgba(249,251,255,.30);position:relative}\r\n.sw i{position:absolute;top:2px;left:2px;width:8px;height:8px;background:rgba(249,251,255,.45);\r\n  transition:transform .18s,background .18s}\r\n.sw.on{border-color:#F9FBFF;background:rgba(249,251,255,.10)}\r\n.sw.on i{transform:translateX(16px);background:#F9FBFF}\r\n/* 数值 / 选择 */\r\n.numbox{display:flex;align-items:center;gap:0;border:1px solid rgba(249,251,255,.22)}\r\n.numbox b{font-family:'Saira';font-size:10px;color:#F7FAFE;padding:2px 8px;font-weight:400}\r\n.numbox u{text-decoration:none;font-family:'Saira';font-size:10px;color:rgba(249,251,255,.5);\r\n  padding:2px 6px;border-left:1px solid rgba(249,251,255,.16);cursor:pointer}\r\n.sel{display:flex;align-items:center;gap:6px;font-family:'Text';font-size:10px;color:#F7FAFE;\r\n  border:1px solid rgba(249,251,255,.22);padding:2px 8px}\r\n.sel::after{content:'';width:6px;height:6px;border-right:1px solid rgba(249,251,255,.6);\r\n  border-bottom:1px solid rgba(249,251,255,.6);transform:rotate(45deg) translateY(-2px)}\r\n.svfoot{display:flex;align-items:center;padding:12px 0 14px;margin-top:8px;\r\n  border-top:1px solid rgba(249,251,255,.14)}\r\n.svhint{font-size:8px;color:rgba(249,251,255,.35);font-family:'Saira';letter-spacing:.12em}\r\n.svbtns{margin-left:auto;display:flex;gap:8px}\r\n.svbtns b{font-family:'Display';font-weight:900;font-size:9px;padding:5px 14px;cursor:pointer}\r\n.svbtns .ghost{border:1px solid rgba(249,251,255,.35);color:rgba(249,251,255,.8)}\r\n.svbtns .solid{background:#F9FBFF;color:#0A0D18}\r\n\r\n/* ============ v48：详情面板也搬到右侧，竖向 ============ */\r\n.deck{left:auto;right:36px;top:110px;width:404px;height:auto;padding:22px 24px 0;\r\n  clip-path:polygon(0 0,100% 0,100% calc(100% - 26px),calc(100% - 26px) 100%,0 100%);\r\n  display:flex;flex-direction:column}\r\n.deck .dhead{padding:0}\r\n.deck .dbody{display:block;margin-top:12px;height:auto}\r\n.deck .dleft{width:auto}\r\n.deck .dleft h1{font-size:27px;margin-top:3px}\r\n.deck .dleft .desc{width:auto;font-size:10px;margin-top:8px}\r\n.deck .dleft .caps{margin-top:12px;width:auto}\r\n.deck .dright{margin-top:12px}\r\n.deck .dright .spec{grid-template-columns:1fr 1fr}\r\n.deck .dright .spec div{padding:7px 9px}\r\n.deck .dright .spec b{font-size:13px}\r\n.deck .act{position:static;margin-top:12px;width:100%;height:38px}\r\n.deck .closehint{position:static;margin:8px 0 14px;left:auto;right:auto}\r\n.idx{display:none}\r\n\r\n/* 左栏状态联动：关掉任一开关 → 该行徽记转空心 */\r\n.row.offmark .nm::before{opacity:.34}\r\n.row.offmark:not(.sel) .nm{color:rgba(249,251,255,.60)}\r\n.row.offmark .st{opacity:.5}\r\n\r\n/* ============ v50：悬停浮出详情卡 → 点击才从右侧弹出设置 ============ */\r\n.deck{left:470px;right:auto;top:120px;width:348px;padding:18px 20px 0;\r\n  opacity:0;transform:translateX(-12px);pointer-events:none;\r\n  transition:opacity .22s ease,transform .3s cubic-bezier(.16,1,.3,1);\r\n  clip-path:polygon(0 0,100% 0,100% calc(100% - 20px),calc(100% - 20px) 100%,0 100%)}\r\n.deck.show{opacity:1;transform:none;pointer-events:auto}\r\nbody.setmode .deck{opacity:0!important;pointer-events:none!important}\r\n.deck .dleft h1{font-size:23px}\r\n.deck .dleft .desc{font-size:9.5px;line-height:1.6}\r\n.deck .dleft .caps{margin-top:10px}\r\n.deck .cap{height:20px;font-size:8.5px}\r\n.deck .dright{margin-top:10px}\r\n.deck .dright .spec div{padding:6px 8px}\r\n.deck .dright .spec b{font-size:11.5px}\r\n.deck .act{margin-top:10px;height:34px}\r\n.deck .act b{font-size:10.5px}\r\n.deck .closehint{display:none}\r\n/* 设置从右侧滑入 */\r\n.setview{opacity:0;transform:translateX(26px);pointer-events:none;\r\n  transition:opacity .26s ease,transform .34s cubic-bezier(.16,1,.3,1)}\r\nbody.setmode .setview{opacity:1;transform:none;pointer-events:auto}\r\n\r\n/* ============ v52：点击即选中并弹出右栏 ============ */\r\n.deck .act[hidden]{display:none}\r\n/* 安装状态回到模块目录 */\r\n.row .st,.row.sel .st{display:flex!important}\r\n.row .st{font-size:7px;letter-spacing:.04em}\r\n.row.sel .st{color:#0A0D18}\r\n/* 蓝色 = 可交互 */\r\n.row:not(.sel):hover{background:rgba(70,130,255,.10);box-shadow:inset 2px 0 0 rgba(70,130,255,.55)}\r\n.row:not(.sel):hover .nm{color:#F7FAFE}\r\n.row:not(.sel):hover .st{color:rgba(186,200,233,.75)}\r\n/* 面板内嵌亮线 */\r\n.deck,.setview{box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}\r\n/* 保存反馈 */\r\n@keyframes savedflash{0%{box-shadow:inset 0 0 0 1px rgba(255,255,255,.85)}\r\n  100%{box-shadow:inset 0 0 0 1px rgba(255,255,255,0)}}\r\n.row.saved{animation:savedflash .9s ease-out}\r\n.toast{position:absolute;left:36px;bottom:26px;padding:9px 16px;background:rgba(8,10,18,.88);\r\n  border-left:2px solid #D6DE1C;font-family:'Text';font-size:9.5px;color:rgba(249,251,255,.9);\r\n  opacity:0;transform:translateY(8px);transition:opacity .2s,transform .3s;pointer-events:none;z-index:30}\r\n.toast.on{opacity:1;transform:none}\r\n/* 动效分层：窥视 180ms / 承诺 340ms */\r\n.deck{transition:opacity .18s ease-out,transform .22s ease-out}\r\n.setview{transition:opacity .3s ease,transform .34s cubic-bezier(.16,1,.3,1)}\r\n\r\n/* ============ v53：字号六档 / 徽记统一 / 搜索与键盘 ============ */\r\n.srch input{flex:1;background:none;border:0;outline:none;color:rgba(249,251,255,.9);\r\n  font-family:'Text';font-size:9.5px;letter-spacing:.02em}\r\n.srch input::placeholder{color:rgba(249,251,255,.42)}\r\n.srch kbd{margin-left:8px}\r\n.empty{padding:18px 8px;font-family:'Text';font-size:9.5px;color:rgba(249,251,255,.4)}\r\n\r\n/* 六档：8 / 9.5 / 11 / 13 / 20 / 26 */\r\n.row .no{font-size:8px}\r\n.row .en2{font-size:8px}\r\n.row .st{font-size:8px}\r\n.row .vs{font-size:9.5px}\r\n.row .nm{font-size:13px}\r\n.row.sel .nm{font-size:13px}\r\n.reg .hd h2{font-size:20px}\r\n.deck .dleft h1{font-size:26px}\r\n.deck .dleft .desc{font-size:9.5px}\r\n.deck .cap{font-size:9.5px}\r\n.deck .dright .spec b{font-size:13px}\r\n.deck .dright .spec s{font-size:8px}\r\n.svrow .lb{font-size:11px}\r\n.svrow .ds{font-size:8px}\r\n.svtitle{font-size:26px}\r\n.hints{font-size:8px}\r\n\r\n/* 徽记统一：候选＝同一枚徽记的白色单线版，选中＝黑色实心版 */\r\n.row:not(.sel) .nm::before{content:'';display:inline-block;width:26px;height:24px;margin-right:9px;\r\n  vertical-align:-6px;background:url(/laurel-center/art/center-v06/emblem.png) center/contain no-repeat;\r\n  filter:invert(1) brightness(1.1);opacity:.5;-webkit-mask:none;mask:none}\r\n.row:not(.sel):hover .nm::before{opacity:.9}\r\n.row.sel .nm::before{width:34px;height:31px;filter:none;opacity:1}\r\n\r\n/* ============ v54：七枚独立图标 · 状态左置 · 模糊度可调 ============ */\r\n.row .nm::before,{background-image:none}\r\n.row:not(.sel) .nm::before{width:22px;height:22px;margin-right:10px;vertical-align:-4px;\r\n  background:center/contain no-repeat;filter:none;opacity:.62;transition:opacity .16s}\r\n.row:not(.sel):hover .nm::before{opacity:1}\r\n.row.sel .nm::before{width:30px;height:28px;margin-right:11px;vertical-align:-6px;\r\n  background-size:contain;background-position:center;background-repeat:no-repeat;filter:invert(1) brightness(.12);opacity:1}\r\n\r\n/* 状态左置、与版本同行 */\r\n.row .rt{display:flex;align-items:center;gap:8px}\r\n.row .st{order:-1;font-size:9px;letter-spacing:.02em}\r\n.row .st .d{width:3px;height:3px}\r\n.row .vs{font-size:9.5px}\r\n.row.sel .st{color:rgba(10,13,24,.7)}\r\n.row.sel .vs{color:#0A0D18}\r\n\r\n/* 搜索框：⌘K 不再溢出 */\r\n.srch{padding:0 6px 0 10px}\r\n.srch input{min-width:0;padding-left:0}\r\n.srch kbd{flex:none;margin-left:6px;font-size:7.5px;padding:1px 4px}\r\n\r\n.lowplate{background:rgba(8,10,18,.66);border-right:0;\r\n  -webkit-mask-image:linear-gradient(90deg,#000 0 86%,rgba(0,0,0,.55) 94%,transparent 100%);\r\n  mask-image:linear-gradient(90deg,#000 0 86%,rgba(0,0,0,.55) 94%,transparent 100%)}\r\n\r\n\r\n/* 彻底清掉旧的 background/mask 规则，只保留每行的 SVG */\r\n.row:not(.sel) .nm::before{background-color:transparent!important;\r\n  -webkit-mask:none!important;mask:none!important;filter:none!important}\r\n.row:not(.sel):hover .nm::before{background-color:transparent!important;opacity:1}\r\n.row.sel .nm::before{width:24px;height:22px;vertical-align:-5px;margin-right:10px}\r\n\r\n/* ============ v55：动态背景（视差 + 星尘 + 扫光） ============ */\r\n.bgwrap{position:absolute;inset:-26px;overflow:hidden}\r\n.bgwrap .space{position:absolute;inset:0;width:auto;height:auto;\r\n  transform:translate3d(0,0,0) scale(1);transition:transform .5s ease-out;will-change:transform}\r\nbody.parallax .bgwrap .space{transform:translate3d(var(--px,0px),var(--py,0px),0) scale(1.04)}\r\n\r\n/* 星尘：三层不同速度与大小的点 */\r\n.stars{position:absolute;inset:0;pointer-events:none;opacity:.55;\r\n  background-image:\r\n    radial-gradient(1px 1px at 12% 18%,rgba(255,255,255,.9) 50%,transparent 51%),\r\n    radial-gradient(1px 1px at 68% 42%,rgba(206,224,255,.8) 50%,transparent 51%),\r\n    radial-gradient(1px 1px at 38% 76%,rgba(255,255,255,.7) 50%,transparent 51%),\r\n    radial-gradient(1px 1px at 84% 66%,rgba(186,200,233,.75) 50%,transparent 51%),\r\n    radial-gradient(1.4px 1.4px at 52% 12%,rgba(255,255,255,.85) 50%,transparent 51%),\r\n    radial-gradient(1px 1px at 24% 54%,rgba(255,255,255,.6) 50%,transparent 51%);\r\n  background-size:520px 520px,760px 760px,640px 640px,880px 880px,1000px 1000px,700px 700px;\r\n  -webkit-mask-image:linear-gradient(180deg,#000,rgba(0,0,0,.35) 62%,transparent);\r\n  mask-image:linear-gradient(180deg,#000,rgba(0,0,0,.35) 62%,transparent);\r\n  animation:starfall 90s linear infinite}\r\n@keyframes starfall{from{background-position:0 0,0 0,0 0,0 0,0 0,0 0}\r\n  to{background-position:0 520px,0 760px,0 640px,0 880px,0 1000px,0 700px}}\r\n.stars::after{content:'';position:absolute;inset:0;background:rgba(255,255,255,.5);\r\n  -webkit-mask-image:radial-gradient(1px 1px at 30% 30%,#000 50%,transparent 51%);\r\n  mask-image:radial-gradient(1px 1px at 30% 30%,#000 50%,transparent 51%);\r\n  animation:twinkle 6s ease-in-out infinite}\r\n@keyframes twinkle{0%,100%{opacity:.15}50%{opacity:.6}}\r\n\r\n/* 右侧碑带扫光：每 9s 一次，横向掠过 */\r\n.sheen{position:absolute;left:1180px;top:0;width:420px;height:900px;pointer-events:none;\r\n  background:linear-gradient(104deg,transparent 38%,rgba(255,255,255,.16) 50%,transparent 62%);\r\n  animation:sheen 9s ease-in-out infinite;opacity:0}\r\n@keyframes sheen{0%,72%{opacity:0;transform:translateX(-40px)}\r\n  80%{opacity:.55}100%{opacity:0;transform:translateX(40px)}}\r\n\r\n@media (prefers-reduced-motion: reduce){\r\n  .stars,.sheen{animation:none}\r\n  body.parallax .bgwrap .space{transform:none}\r\n}\r\n\r\n/* ============ v56：改用原壁纸的实现方式 —— 视频铺底 ============ */\r\n.bgvid{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;\r\n  object-position:50% 50%;background:#04060c;visibility:hidden}\r\nbody.videoPlaying .bgvid{visibility:visible}\r\n\r\n/* ============ v62：图标保留各自形状 · 悬停发光 · 选中反相为黑 ============ */\r\n.row:not(.sel) .nm::before{width:22px;height:22px;margin-right:10px;vertical-align:-4px;\r\n  background-color:transparent!important;background-size:contain;background-position:center;\r\n  background-repeat:no-repeat;filter:none;opacity:.72;\r\n  transition:opacity .16s, filter .18s}\r\n.row:not(.sel):hover .nm::before{opacity:1;\r\n  filter:drop-shadow(0 0 6px rgba(140,180,255,.95)) brightness(1.5)}\r\n/* 选中：同一枚图标，反相成黑（差色） */\r\n.row.sel .nm::before{width:22px;height:22px;margin-right:10px;vertical-align:-4px;\r\n  background-size:contain;background-position:center;background-repeat:no-repeat;\r\n  filter:invert(1) brightness(.12);opacity:1}\r\n.row.sel:hover .nm::before{filter:invert(1) brightness(.12)}\r\n\r\n/* 兜底：任何 hover/状态规则都不得清掉图标 */\r\n.row .nm::before{background-size:contain!important;background-position:center!important;\r\n  background-repeat:no-repeat!important}\r\n.row:not(.sel):hover .nm::before{opacity:1;\r\n  filter:drop-shadow(0 0 6px rgba(140,180,255,.95)) brightness(1.5)!important}\r\n\r\n/* ============ v65：右/底双向渐隐 + UI 设置面板 ============ */\r\n:root{--edge-r:60px;--edge-b:60px}\r\n.lowplate{\r\n  -webkit-mask-image:\r\n    linear-gradient(90deg,#000 0 calc(100% - var(--edge-r)),transparent 100%),\r\n    linear-gradient(180deg,#000 0 calc(100% - var(--edge-b)),transparent 100%);\r\n  -webkit-mask-composite:source-in;\r\n  mask-image:\r\n    linear-gradient(90deg,#000 0 calc(100% - var(--edge-r)),transparent 100%),\r\n    linear-gradient(180deg,#000 0 calc(100% - var(--edge-b)),transparent 100%);\r\n  mask-composite:intersect}\r\nbody.solid-edge .lowplate{-webkit-mask-image:none;mask-image:none;\r\n  border-right:1px solid rgba(249,251,255,.30)!important}\r\n\r\n.uisetbtn{display:flex;align-items:center;gap:6px;height:20px;padding:0 9px;\r\n  border:1px solid rgba(249,251,255,.28);font-family:'Text';font-size:8.5px;\r\n  color:rgba(249,251,255,.78);background:#141a2b;cursor:pointer;letter-spacing:.04em}\r\n.uisetbtn i{width:7px;height:7px;border:1px solid currentColor;border-radius:50%}\r\n.uisetbtn:hover{border-color:rgba(140,180,255,.8);color:#fff;\r\n  box-shadow:0 0 12px rgba(140,180,255,.35)}\r\n\r\n.deck,.setview{background-color:#141a2b}\r\n\r\n/* ============ v66：修复双向遮罩（只留标准语法）+ 选中行不越界 ============ */\r\n.lowplate{\r\n  -webkit-mask-image:\r\n    linear-gradient(90deg,#000 0 calc(100% - var(--edge-r)),rgba(0,0,0,0) 100%),\r\n    linear-gradient(180deg,#000 0 calc(100% - var(--edge-b)),rgba(0,0,0,0) 100%);\r\n  -webkit-mask-composite:source-in;\r\n  mask-image:\r\n    linear-gradient(90deg,#000 0 calc(100% - var(--edge-r)),rgba(0,0,0,0) 100%),\r\n    linear-gradient(180deg,#000 0 calc(100% - var(--edge-b)),rgba(0,0,0,0) 100%);\r\n  mask-composite:intersect}\r\n/* 选中行不再伸进渐隐区，避免闪出一条硬白边 */\r\n.row.sel,.row.sel.over{width:452px!important;margin-left:0!important;\r\n  -webkit-mask-image:none!important;mask-image:none!important}\r\n/* 底部内衬，最后一行不被吃掉 */\r\n.reg{padding-bottom:calc(var(--edge-b) * .5 + 8px)}\r\n\r\n/* ============ v69：卡片锚定三角 + 保存石化 ============ */\r\n.deck::before{content:'';position:absolute;left:-9px;top:var(--anchorY,38px);\r\n  width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;\r\n  border-right:9px solid #141a2b;z-index:2}\r\n.deck::after{content:'';position:absolute;left:-10px;top:calc(var(--anchorY,38px) - 1px);\r\n  width:0;height:0;border-top:8px solid transparent;border-bottom:8px solid transparent;\r\n  border-right:10px solid rgba(249,251,255,.20);z-index:1}\r\n\r\n@keyframes seala{\r\n  0%{filter:none;transform:scale(1)}\r\n  22%{filter:grayscale(1) brightness(.35);transform:scale(.82)}\r\n  55%{filter:grayscale(1) brightness(1.6);transform:scale(1.06)}\r\n  100%{filter:none;transform:scale(1)}}\r\n.row.saved .nm::before{animation:seala .95s cubic-bezier(.16,1,.3,1)}\r\n.row.saved .nm{animation:nmflash .95s ease-out}\r\n@keyframes nmflash{0%{color:#fff}45%{color:#D6DE1C}100%{color:inherit}}\r\n\r\n/* ============ v70：焦点框 / 空态 / 错误态 ============ */\r\n.row{outline:none}\r\n.row:focus-visible{box-shadow:inset 0 0 0 1px rgba(140,180,255,.95),inset 3px 0 0 #8CB4FF}\r\n.row.sel:focus-visible{box-shadow:inset 0 0 0 1px #0A0D18,inset 4px 0 0 #D6DE1C}\r\n\r\n/* 空态 */\r\n.empty{display:none;padding:22px 6px 6px;font-family:'Text';font-size:9.5px;\r\n  color:rgba(249,251,255,.55);line-height:1.7}\r\n.empty b{display:block;font-family:'Display';font-weight:900;font-size:12px;color:rgba(249,251,255,.9);\r\n  margin-bottom:6px}\r\n.empty u{text-decoration:none;color:#8CB4FF;cursor:pointer;border-bottom:1px solid rgba(140,180,255,.5)}\r\n\r\n/* 错误态（卡片内） */\r\n.errbox{display:none;padding:14px 2px 4px}\r\n.errbox .t{font-family:'Display';font-weight:900;font-size:12px;color:#FF8A8A}\r\n.errbox .m{margin-top:6px;font-family:'Text';font-size:9px;line-height:1.7;color:rgba(249,251,255,.6)}\r\n.errbox .r{margin-top:10px;display:inline-block;padding:4px 10px;border:1px solid rgba(255,138,138,.6);\r\n  font-family:'Text';font-size:8.5px;color:#FF8A8A;cursor:pointer}\r\n.deck.err .dbody,.deck.err .dhead{display:none}\r\n.deck.err .errbox{display:block}\r\n\r\n/* v81：双轴遮罩（右 90deg + 底 180deg，单元素、单遮罩） */\r\n.lowplate{\r\n  -webkit-mask-image:\r\n    linear-gradient(90deg,#000 0 calc(100% - var(--edge-r)),rgba(0,0,0,0) 100%),\r\n    linear-gradient(180deg,#000 0 calc(100% - var(--edge-b)),rgba(0,0,0,0) 100%)!important;\r\n  -webkit-mask-composite:source-in!important;\r\n  mask-image:\r\n    linear-gradient(90deg,#000 0 calc(100% - var(--edge-r)),rgba(0,0,0,0) 100%),\r\n    linear-gradient(180deg,#000 0 calc(100% - var(--edge-b)),rgba(0,0,0,0) 100%)!important;\r\n  mask-composite:intersect!important}\r\n\r\n/* v81：实体边界开关仍然要能压过上面的双轴遮罩 */\r\nbody.solid-edge .lowplate{-webkit-mask-image:none!important;mask-image:none!important}\r\n\r\nhtml,body{width:100%;height:100%;margin:0;overflow:hidden;background:#05070D}\r\n.stage{position:absolute;left:50%;top:50%;transform-origin:center center;transform:translate(-50%,-50%) scale(1)}\r\n\r\nhtml,body{width:100%!important;height:100%!important;overflow:hidden}\r\n.row.sel,.row.sel.over{width:412px!important;margin-left:0!important}\r\n/* Keep the interactive panels inside the stage. */\r\nbody,.stage{overflow:clip}\r\nbody{position:relative}\r\n.stage{\r\n  --registry-top:96px;\r\n  --panel-height:calc(900px - var(--registry-top) - 12px);\r\n}\r\n.reg{top:var(--registry-top);padding-bottom:8px}\r\n.list{max-height:calc(var(--panel-height) - 98px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#536080 transparent}\r\n.row,.row.sel{flex:none;width:100%!important;text-align:left;border-right:0;border-left:0;border-bottom:0;font:inherit}\r\n.row:not(.sel),.chip:not(.on){background:transparent;color:var(--on2)}\r\n.row[hidden],.empty[hidden]{display:none}\r\n.row .no{flex:none}\r\n.row .nm::before{content:none!important}\r\n.row-label{display:flex;align-items:center;min-width:0;gap:10px}\r\n.row-label .module-icon{flex:none;width:22px;height:22px;color:#bac8e9}\r\n.row.offmark:not(.sel) .module-icon{opacity:.58}\r\n.row:not(.sel):hover .module-icon{color:#e3edff;opacity:1}\r\n.row.sel .module-icon{color:#0a0d18}\r\n.row.saved .module-icon{animation:seala .95s cubic-bezier(.16,1,.3,1)}\r\n.top .mk{display:grid;place-items:center;background:none;-webkit-mask:none;mask:none;color:#f9fbff}\r\n.mk svg,.srch svg,.deck .act svg{width:16px;height:16px;flex:none}\r\n.srch svg{width:12px;height:12px;margin-right:6px;color:#bac8e9}\r\n.deck,.setview{top:var(--registry-top);max-height:var(--panel-height)}\r\n.deck{top:var(--deck-top,var(--registry-top));width:348px;overflow:auto;overscroll-behavior:contain;padding-bottom:14px}\r\n.deck-art{position:absolute;inset:0;overflow:clip;pointer-events:none}\r\n.deck::before,.deck::after{content:none}\r\n.deck .dhead .i{margin-left:auto;margin-right:10px}\r\n.deck .dright .spec{grid-template-columns:repeat(2,minmax(0,1fr));overflow-wrap:anywhere}\r\n.deck .act{flex:none;border:0;justify-content:space-between;color:#0a0d18}\r\n.deck .act:disabled,.svbtns button:disabled{opacity:.5;cursor:default}\r\n.setview{left:1160px;right:auto}\r\n.svlist{min-height:0;overflow:auto;overscroll-behavior:contain}\r\n.svfoot{flex:none}\r\n.empty{display:block;grid-column:1/3;grid-row:4}\r\n#d-close,#clearf,.svbtns button{background:transparent;color:inherit;border:1px solid rgba(249,251,255,.35);cursor:pointer;font:inherit}\r\n#d-close{line-height:1;padding:1px 4px}\r\n#clearf{margin-left:8px}\r\n.svbtns button{padding:5px 14px;font-size:10px}\r\n.top .tt,.top .st,.uisetbtn{white-space:nowrap}\r\n@media (prefers-reduced-motion:reduce){.deck,.setview{transition:none}}\r\n\r\n</style>\r\n</head>\r\n<body>\r\n<div class=\"stage\" id=\"stage\">\r\n  <div class=\"glow\"></div>\r\n  <div class=\"fil a\"></div>\r\n  <div class=\"fil b\"></div>\r\n  <div class=\"bgwrap\"><div class=\"space\"></div><video id=\"bgv\" class=\"bgvid\" autoplay muted loop playsinline preload=\"auto\" src=\"/laurel-center/art/center-v06/scene-2k60.webm\"></video></div>\r\n  <div class=\"stars\"></div>\r\n  <div class=\"sheen\"></div>\r\n  <div class=\"grid\"></div>\r\n  <div class=\"vtext en\">Laurel · Center · 1600 × 900</div>\r\n\r\n  <header class=\"top\">\r\n    <div class=\"mk\" aria-hidden=\"true\">\r\n      <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.6\"><path d=\"M5 20c2-5 6-9 11-12M7 16C3 9 11 4 20 4c0 8-5 15-13 12Z\"/></svg>\r\n    </div>\r\n    <div class=\"wm en\">Laurel</div>\r\n    <div class=\"sl\"></div>\r\n    <div class=\"sub en\">// Control Center</div>\r\n    <div class=\"tt\">控制中心</div>\r\n    <div class=\"r\">\r\n      <div class=\"st\"><b class=\"num\">02</b><s>已装</s></div>\r\n      <div class=\"st\"><b class=\"num\">01</b><s>可更</s></div>\r\n      <div class=\"vs\"></div>\r\n      <div class=\"ver en\"></div>\r\n      <div class=\"vs\"></div>\r\n      <button type=\"button\" class=\"uisetbtn\" id=\"uisetbtn\" aria-haspopup=\"dialog\"><i></i>UI 设置</button>\r\n    </div>\r\n  </header>\r\n  <div class=\"toprule\"></div>\r\n\r\n  <aside class=\"reg\">\r\n    <div class=\"hd\">\r\n      <div><div class=\"e en\">// Registry</div><h2>模块目录</h2></div>\r\n      <div class=\"c\"><b class=\"num\">07</b><s>Modules</s></div>\r\n    </div>\r\n    <div class=\"hr\"></div>\r\n\r\n    <div class=\"srch\">\r\n      <svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><circle cx=\"10.5\" cy=\"10.5\" r=\"5.5\"/><path d=\"m15 15 5 5\"/></svg>\r\n      <input id=\"q\" aria-label=\"搜索模块\" placeholder=\"搜索模块\" autocomplete=\"off\"><kbd id=\"search-key\">Ctrl+K</kbd>\r\n    </div>\r\n\r\n    <div class=\"chips\">\r\n      <button type=\"button\" class=\"chip on\" aria-pressed=\"true\" data-f=\"all\">全部<b>00</b></button>\r\n      <button type=\"button\" class=\"chip\" aria-pressed=\"false\" data-f=\"installed\">已装<b>00</b></button>\r\n      <button type=\"button\" class=\"chip\" aria-pressed=\"false\" data-f=\"update\">可更<b>00</b></button>\r\n      <button type=\"button\" class=\"chip\" aria-pressed=\"false\" data-f=\"missing\">未装<b>00</b></button>\r\n    </div>\r\n\r\n    <div class=\"lowplate\"><i class=\"seal\"></i><i class=\"orb\"></i><i class=\"orb b\"></i><i class=\"orb c\"></i></div>\r\n    <div class=\"list\" id=\"list\">\r\n    </div>\r\n\r\n    <div class=\"empty\" id=\"emptyhint\" hidden><span role=\"status\">无匹配模块</span><button type=\"button\" id=\"clearf\">清除筛选</button></div>\r\n    <div class=\"hints\"><u>↑↓</u>选择 <u>⏎</u>展开 <u>ESC</u>收起</div>\r\n    <div class=\"edgeset\">\r\n      <span class=\"lb\">边栏</span>\r\n      <span class=\"seg\"><b class=\"on\" data-edge=\"fade\">渐隐</b><b data-edge=\"solid\">实体</b></span>\r\n    </div>\r\n  </aside>\r\n\r\n  <div class=\"idx num\">04</div>\r\n\r\n\r\n  <section class=\"deck\" id=\"deck\" aria-labelledby=\"d-name\" inert>\r\n    <div class=\"deck-art\" aria-hidden=\"true\">\r\n      <div class=\"grain\"></div>\r\n      <i class=\"seal\"></i>\r\n      <i class=\"arc\"></i><i class=\"arc b\"></i>\r\n    </div>\r\n    <div class=\"dhead\"><span class=\"e en\">// Module</span><span class=\"i num\" id=\"d-idx\"></span><button type=\"button\" id=\"d-close\" aria-label=\"关闭模块详情\">×</button></div>\r\n    <div class=\"dbody\">\r\n      <div class=\"dleft\">\r\n        <div class=\"en2 en\" id=\"d-en\"></div>\r\n        <h1 id=\"d-name\"></h1>\r\n        <div class=\"tags\" id=\"d-tags\"></div>\r\n        <div class=\"desc\" id=\"d-desc\"></div>\r\n        <div class=\"caps\" id=\"d-caps\"></div>\r\n      </div>\r\n      <div class=\"dright\">\r\n        <div class=\"spec\" id=\"d-spec\"></div>\r\n        <button type=\"button\" class=\"act\" id=\"d-act\" hidden>\r\n          <b id=\"d-actl\"></b>\r\n          <svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><path d=\"M6 18 18 6M9 6h9v9\"/></svg>\r\n        </button>\r\n      </div>\r\n    </div>\r\n\r\n  </section>\r\n  <div class=\"setview\" id=\"d-set\">\r\n      <div class=\"svhead\"><span class=\"e\">// Settings</span><span class=\"i num\" id=\"s-idx\"></span></div>\r\n      <div class=\"svtitle\" id=\"s-name\"></div>\r\n      <div class=\"svlist\" id=\"s-list\"></div>\r\n      <div class=\"svfoot\">\r\n        <span class=\"svhint\">ESC 返回</span>\r\n        <span class=\"svbtns\"><button type=\"button\" class=\"ghost\" id=\"s-back\">返回</button><button type=\"button\" class=\"ghost\" role=\"switch\" id=\"s-toggle\" aria-checked=\"false\"></button></span>\r\n      </div>\r\n\r\n  </div>\r\n\r\n<div class=\"toast\" id=\"toast\" role=\"status\"></div>\r\n<script>\r\n(()=>{var De=Object.freeze([\"center-v06\"]),Ae=\"center-v06\";function Te(n={}){let r=n&&typeof n==\"object\"?n:{},a=o=>({fit:[\"cover\",\"fill\",\"contain\",\"tile\"].includes(o?.fit)?o.fit:\"cover\",image:typeof o?.image==\"string\"&&/^[a-f0-9]{64}\\.webp$/.test(o.image)?o.image:\"\",blur:Number.isFinite(o?.blur)?Math.max(0,Math.min(40,o.blur)):0,opacity:Number.isFinite(o?.opacity)?Math.max(0,Math.min(100,o.opacity)):24});return{enabled:r.enabled===!0,mode:r.mode===\"separate\"?\"separate\":\"global\",global:a(r.global),sidebar:a(r.sidebar),conversation:a(r.conversation)}}function Ce(n={}){let r=a=>({strength:Number.isFinite(a?.strength)?Math.max(0,Math.min(60,a.strength)):0,distance:Number.isFinite(a?.distance)?Math.max(0,Math.min(32,a.distance)):8});return{sidebar:{...r(n?.sidebar),direction:n?.sidebar?.direction===\"right\"?\"right\":\"left\"},header:r(n?.header),composer:r(n?.composer)}}function ke(n){let r=(a,o,m,d)=>Number.isFinite(n?.[a])?Math.max(o,Math.min(m,Math.round(n[a]))):d;return{style:n?.style===\"orbit\"?\"orbit\":\"character\",opacity:r(\"opacity\",0,100,60),blur:r(\"blur\",0,32,0),size:r(\"size\",10,100,40)}}var ze=Object.freeze({light:Object.freeze({sidebar:\"#ecf1f9\",conversation:\"#ffffff\",workspaceOpen:\"#1b2a46\",selectedSession:\"#202020\",accent:\"#2449e6\"}),dark:Object.freeze({sidebar:\"#11192b\",conversation:\"#151517\",workspaceOpen:\"#1e2e52\",selectedSession:\"#e8e8e8\",accent:\"#6c92ff\"})});var V=n=>typeof n==\"string\"&&/^#[0-9a-f]{6}$/i.test(n),C=(n,r,a=0)=>Number.isFinite(n)?Math.max(0,Math.min(r,Math.round(n))):a;function Oe(n){let r={light:{},dark:{}};for(let a of Object.keys(r)){let o=n?.[a];for(let m of Object.keys(ze[a])){let d=o?.[m];V(d)&&(r[a][m]=d.toLowerCase())}!r[a].workspaceOpen&&V(o?.newSession)&&(r[a].workspaceOpen=o.newSession.toLowerCase()),Number.isFinite(o?.accentGlow)&&(r[a].accentGlow=Math.max(0,Math.min(100,Math.round(o.accentGlow))))}return r}function Re(n){let r=a=>({...V(a?.fill)&&{fill:a.fill.toLowerCase()},...V(a?.accent)&&{accent:a.accent.toLowerCase()},opacity:C(a?.opacity,100,100),blur:C(a?.blur,32),glow:C(a?.glow,100)});return{light:r(n?.light),dark:r(n?.dark)}}var ve=1600,he=900;function $(n){return{edgeRight:C(n?.edgeRight,200,60),edgeBottom:C(n?.edgeBottom,200,60)}}function Ne(n){return C(n,100)}function _e(n){return C(n,16)}var Fe=Object.freeze(Pe());function Pe(n={}){let r=a=>Array.isArray(a)?[...new Set(a.filter(o=>typeof o==\"string\"&&/^[a-zA-Z0-9._-]{1,100}$/.test(o)))].slice(0,200):[];return{wallpaper:Te(n.wallpaper),shadows:Ce(n.shadows),sidebarStencil:ke(n.sidebarStencil),themeColors:Oe(n.themeColors),composerAppearance:Re(n.composerAppearance),centerLayout:$(n.centerLayout),sidebarRadius:_e(n.sidebarRadius),depth:Ne(n.depth),theme:Ae,favorites:r(n.favorites),recent:r(n.recent).slice(0,30)}}(function(){\"use strict\";var n=function(e,t){return(t||document).querySelector(e)},r=function(e,t){return Array.prototype.slice.call((t||document).querySelectorAll(e))},a=document.body,o=n(\"#stage\"),m=n(\"#list\"),d=n(\"#deck\"),be=n(\".reg\"),W=n(\"#d-act\"),u=null,v=[],x=new Map,y=new Map,k=null,h=null,b=null,ne=\"\",J=0,K=1,R=!1,j=\"all\",N=\"\",z=!0,O=0,ie=0,M={};function Y(){var e=Math.min(1,window.innerWidth/ve,window.innerHeight/he);e<=0||(o.style.transform=\"translate(-50%,-50%) scale(\"+e+\")\",K=e,window.__scale=e,_())}function A(e){for(var t=1;t<arguments.length;t++){var i=arguments[t];if(i!=null&&i!==\"\")return i}return\"\"}function ye(e,t){var i=e.title&&typeof e.title==\"object\"?e.title:{},s=e.desc&&typeof e.desc==\"object\"?e.desc:e.summary&&typeof e.summary==\"object\"?e.summary:{},c=A(e,i.zh,e.nameZh,typeof e.title==\"string\"?e.title:\"\",e.label,e.id),l=A(e,i.en,e.nameEn,e.en&&e.en.title,typeof e.en==\"string\"?e.en:\"\",\"\"),p=e.installed!==!1&&e.state!==\"missing\",f=A(e,e.version,e.installedVersion,\"\"),w=A(e,e.latestVersion,e.latest&&e.latest.version,e.update&&e.update.version,e.availableVersion,\"\");return{id:e.id,idx:t+1,zh:String(c||e.id||\"\"),en:String(l||\"\"),ver:String(f||(p?\"\\u2014\":\"\")),latest:String(w),upd:p&&e.updateAvailable===!0?String(w):\"\",installAvailable:!p&&e.installAvailable===!0&&!!w,installed:p,enabled:e.enabled===!0,missing:!p,incompatible:e.incompatible===!0,settingsId:e.settingsId||\"\",fiberPhase:e.fiberPhase||\"\",reason:e.reason||\"\",desc:A(e,s.zh,typeof e.desc==\"string\"?e.desc:\"\",s.en,e.summary&&e.summary.zh,\"\"),raw:e}}function ae(e){return e.missing?{text:\"\\u672A\\u88C5\",solid:!1,cls:\"b\"}:e.upd?{text:\"\\u53EF\\u66F4\\u65B0\",solid:!0,cls:\"a\"}:e.enabled&&e.fiberPhase===\"failed\"?{text:\"\\u8FD0\\u884C\\u5931\\u8D25\",solid:!0,cls:\"a\"}:e.enabled?{text:\"\\u5DF2\\u542F\\u7528\",solid:!0,cls:\"a\"}:e.installed?{text:\"\\u5DF2\\u88C5\",solid:!0,cls:\"b\"}:{text:\"\\u672A\\u542F\\u7528\",solid:!1,cls:\"b\"}}function S(e){return(e<10?\"0\":\"\")+e}function E(e){return String(e??\"\").replace(/[&<>\"]/g,function(t){return{\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\"}[t]})}var re={\"origin-stone\":'<circle cx=\"12\" cy=\"12\" r=\"8\"/><circle cx=\"12\" cy=\"12\" r=\"3.2\"/><path d=\"M12 4v3m0 10v3M4 12h3m10 0h3\"/>',\"auto-continue\":'<path d=\"m4 7 5 5-5 5m8-10 5 5-5 5\"/>',\"liveness-guard\":'<path d=\"M9 3H4v18h5m6-18h5v18h-5M7 12h10\"/>',\"evidence-gate\":'<path d=\"m12 3 8 3v6c0 5-3.6 7.7-8 9-4.4-1.3-8-4-8-9V6zM12 9v6\"/>',\"prompt-forge\":'<path d=\"M6 17h12m-10 0a4 4 0 0 1 8 0m-4-12v2M5 20h14\"/>',\"agent-browser\":'<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3 9h18m-6 0v10\"/>',laurel:'<path d=\"m12 3 9 9-9 9-9-9zm0 5 4 4-4 4-4-4z\"/>',\"reasoning-scroll\":'<path d=\"M5 5h14M5 10h14M5 15h9m2 2 3 3 3-3\"/>'};function Ee(e){var t=Object.hasOwn(re,e.id)?re[e.id]:'<path d=\"m12 3 9 5v8l-9 5-9-5V8zm-9 5 9 5 9-5m-9 5v8\"/>';return'<svg class=\"module-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linecap=\"square\">'+t+\"</svg>\"}function Le(e){var t=ae(e),i=t.solid?'<span class=\"d\"></span>':'<span class=\"d h\"></span>',s=e.installed&&!e.enabled?\" offmark\":\"\";return'<button type=\"button\" class=\"row'+s+'\" data-id=\"'+E(e.id)+'\"><span class=\"no num\">'+S(e.idx)+'</span><span class=\"row-label\">'+Ee(e)+'<span><span class=\"nm\">'+E(e.zh)+'</span><span class=\"en2 en\">'+E(e.en)+'</span></span></span><i class=\"slot\"><i class=\"stain\"></i><i class=\"stamp\"></i></i><span class=\"rt\"><span class=\"vs num\">'+E(e.ver)+'</span><span class=\"st\">'+i+t.text+\"</span></span></button>\"}function se(){for(var[e,t]of y)x.has(e)||(t.remove(),y.delete(e));var i=document.createElement(\"template\"),s=m.firstElementChild;v.forEach(function(c){var l=y.get(c.id),p=Le(c);if(!l||l.rowMarkup!==p){i.innerHTML=p;var f=i.content.firstElementChild;l?(l.replaceChildren(...f.childNodes),l.classList.toggle(\"offmark\",f.classList.contains(\"offmark\"))):(l=f,y.set(c.id,l)),l.rowMarkup=p}l!==s&&m.insertBefore(l,s),s=l.nextElementSibling}),U(),xe(),D(k)}function xe(){var e=v.filter(function(f){return f.installed&&!f.missing}).length,t=v.filter(function(f){return f.upd}).length,i=v.filter(function(f){return f.missing}).length,s=v.length,c=r(\".top .r .st b\");c[0]&&(c[0].textContent=S(e)),c[1]&&(c[1].textContent=S(t));var l=n(\".reg .hd .c b\");l&&(l.textContent=S(s));var p={all:s,installed:e,update:t,missing:i};r(\".chips .chip\").forEach(function(f){var w=f.querySelector(\"b\");w&&(w.textContent=S(p[f.dataset.f]||0))})}function _(){!h||J||(J=requestAnimationFrame(function(){J=0;var e=y.get(h);if(!(!e||e.hidden)){var t=o.getBoundingClientRect(),i=m.getBoundingClientRect(),s=Math.max(i.top,Math.min(e.getBoundingClientRect().top,i.bottom)),c=be.getBoundingClientRect().top,l=Math.min(t.bottom,window.innerHeight)-12*K-d.getBoundingClientRect().height,p=Math.max(c,Math.min(s,l));d.style.setProperty(\"--deck-top\",(p-t.top)/K+\"px\")}}))}new ResizeObserver(_).observe(d),m.addEventListener(\"scroll\",_,{passive:!0});function oe(e){var t=ae(e),i=A(e.raw,e.raw.dependency&&e.raw.dependency.id,e.raw.depends,e.raw.dep,\"\\u2014\"),s=A(e.raw,e.raw.host,e.raw.hostVersion,M.store?.hostVersion,M.host,\"\\u2014\"),c=JSON.stringify([e.id,e.idx,v.length,e.en,e.zh,t,e.desc,e.reason,e.ver,e.upd,e.installAvailable,e.enabled,e.installed,e.incompatible,e.fiberPhase,e.settingsId,M.busy,i,s]);if(ne!==c){ne=c,n(\"#d-idx\").textContent=S(e.idx)+\" / \"+S(v.length),n(\"#d-en\").textContent=e.en||\"MODULE\",n(\"#d-name\").textContent=e.zh,n(\"#d-tags\").innerHTML='<div class=\"tg '+t.cls+'\"><span class=\"d\"></span>'+t.text+'</div><div class=\"tg b\">'+(e.installed?e.enabled?\"\\u5DF2\\u542F\\u7528\":\"\\u672A\\u542F\\u7528\":\"\\u672A\\u5B89\\u88C5\")+\"</div>\";var l=e.desc||\"\\u8BE5\\u6A21\\u5757\\u6CA1\\u6709\\u63D0\\u4F9B\\u8BF4\\u660E\\u3002\";e.incompatible&&e.reason&&(l=e.reason),n(\"#d-desc\").textContent=l;var p=e.upd?' class=\"inv\"':\"\";n(\"#d-spec\").innerHTML=\"<div><s>\\u5F53\\u524D\\u7248\\u672C / VERSION</s><b>\"+E(e.ver||\"\\u2014\")+\"</b></div><div\"+p+\"><s>\\u53EF\\u7528\\u66F4\\u65B0 / UPDATE</s><b>\"+(e.upd?\"\\u25CF \"+E(e.upd):\"\\u2014\")+'</b></div><div><s>\\u4F9D\\u8D56 / DEPENDS</s><b class=\"cnv\">'+E(i)+\"</b></div><div><s>\\u5BBF\\u4E3B / HOST</s><b>\"+E(s)+\"</b></div>\";var f=[[\"01\",\"\\u542F\\u7528\\u72B6\\u6001\",e.enabled?\"ON\":\"OFF\"],[\"02\",\"\\u8F7D\\u5165\\u72B6\\u6001\",String(e.fiberPhase||(e.installed?\"idle\":\"\\u2014\"))],[\"03\",\"\\u8BBE\\u7F6E\\u9879\",e.settingsId?\"\\u53EF\\u914D\\u7F6E\":\"\\u65E0\"]];n(\"#d-caps\").innerHTML=f.map(function(I){var Me=I[2]===\"ON\"?\"on\":I[2]===\"OFF\"?\"off\":\"\";return'<div class=\"cap\"><s>'+I[0]+\"</s><span>\"+E(I[1])+'</span><b class=\"'+Me+'\">'+E(I[2])+\"</b></div>\"}).join(\"\");var w=e.missing?e.installAvailable?\"\\u5B89\\u88C5\\u6A21\\u5757\":\"\\u6253\\u5F00\\u6A21\\u5757\\u5546\\u5E97\":e.upd?\"\\u66F4\\u65B0\\u81F3 \"+e.upd:\"\";n(\"#d-actl\").textContent=w,W.hidden=!w,W.disabled=!!M.busy&&(e.installAvailable||!!e.upd)}}function q(e,t){if(!(b||!t&&R)){var i=x.get(e);!i||!X(i)||(clearTimeout(O),R=!!t,h=e,oe(i),_(),d.inert=!1,d.classList.add(\"show\"),t&&n(\"#d-close\").focus({preventScroll:!0}))}}function P(){clearTimeout(O),h=null,R=!1,d.inert=!0,d.classList.remove(\"show\")}function ce(){clearTimeout(O),!R&&!d.contains(document.activeElement)&&(O=setTimeout(P,170))}m.addEventListener(\"pointerover\",function(e){var t=e.target.closest(\".row\");t&&e.pointerType===\"mouse\"&&!t.contains(e.relatedTarget)&&q(t.dataset.id)}),m.addEventListener(\"pointerleave\",ce),d.addEventListener(\"pointerenter\",function(){clearTimeout(O)}),d.addEventListener(\"pointerleave\",ce),d.addEventListener(\"focusin\",function(){clearTimeout(O)}),d.addEventListener(\"focusout\",function(e){!d.contains(e.relatedTarget)&&!R&&P()});function le(){var e=y.get(h);P(),e?.focus({preventScroll:!0})}n(\"#d-close\").addEventListener(\"click\",le);function D(e){k=e;for(var[t,i]of y)i.classList.toggle(\"sel\",t===e),i.tabIndex=t===e?0:-1}var F=n(\"#s-toggle\");function de(e){F.setAttribute(\"aria-checked\",String(e.enabled)),F.disabled=!!M.busy||e.incompatible&&!e.enabled,F.textContent=e.enabled?\"\\u505C\\u7528\\u6A21\\u5757\":\"\\u542F\\u7528\\u6A21\\u5757\"}F.addEventListener(\"click\",function(){var e=x.get(b);e&&!F.disabled&&u?.toggle?.(e.id,!e.enabled)});function Z(e){var t=x.get(e);if(t){if(t.missing){q(e,!0);return}if(b!==e){P(),b=e,D(e),de(t),n(\"#s-idx\").textContent=S(t.idx)+\" / \"+S(v.length),n(\"#s-name\").textContent=t.zh+\" \\xB7 \\u8BBE\\u7F6E\";var i=n(\"#s-list\");i.innerHTML=\"\";var s=document.createElement(\"div\");s.className=\"native-mount\",i.appendChild(s),a.classList.add(\"setmode\"),u?.openDetail?.(e,s),n(\"#s-back\").focus({preventScroll:!0})}}}function B(){var e=y.get(b);b=null,a.classList.remove(\"setmode\"),u?.closeDetail?.(),e?.focus({preventScroll:!0})}function Se(e){var t=x.get(e);if(t){if(t.missing){t.installAvailable?ue(\"install\",t):u?.openStore?.();return}t.upd&&ue(\"update\",t)}}function ue(e,t){if(!M.busy){if(u&&typeof u.storeAction==\"function\"){u.storeAction(e,t.id,e===\"install\"?t.latest:t.upd),G(e===\"install\"?\"\\u6B63\\u5728\\u5B89\\u88C5 \\xB7 \"+t.zh:\"\\u6B63\\u5728\\u66F4\\u65B0 \\xB7 \"+t.zh);return}G(\"\\u6A21\\u5757\\u5546\\u5E97\\u4E0D\\u53EF\\u7528\")}}function G(e){var t=n(\"#toast\");t.textContent=e,t.classList.add(\"on\"),clearTimeout(ie),ie=setTimeout(function(){t.classList.remove(\"on\")},1900)}function X(e){if(j===\"installed\"&&!(e.installed&&!e.missing)||j===\"update\"&&!e.upd||j===\"missing\"&&!e.missing)return!1;if(!N)return!0;var t=N.toLowerCase();return(e.zh+\" \"+e.en+\" \"+e.id).toLowerCase().indexOf(t)>=0}function U(){var e=v.filter(X);for(var[t,i]of y)i.hidden=!X(x.get(t));e.some(function(s){return s.id===k})||D(e[0]?.id||null),h&&!e.some(function(s){return s.id===h})&&P(),n(\"#emptyhint\").hidden=e.length>0,_()}var H=$(),fe=!1;function Q(){document.documentElement.style.setProperty(\"--edge-r\",H.edgeRight+\"px\"),document.documentElement.style.setProperty(\"--edge-b\",H.edgeBottom+\"px\"),a.classList.toggle(\"solid-edge\",fe)}n(\"#uisetbtn\").addEventListener(\"click\",function(){u?.openSettings?.(\"appearance\")}),n(\"#s-back\")&&n(\"#s-back\").addEventListener(\"click\",B),r(\".chips .chip\").forEach(function(e){e.addEventListener(\"click\",function(){j=e.dataset.f,r(\".chips .chip\").forEach(function(t){t.classList.toggle(\"on\",t===e),t.setAttribute(\"aria-pressed\",String(t===e))}),U()})});var L=n(\"#q\");n(\"#search-key\").textContent=/Mac/i.test(navigator.platform)?\"\\u2318K\":\"Ctrl+K\",L&&L.addEventListener(\"input\",function(){N=L.value.trim(),U()}),n(\"#clearf\").addEventListener(\"click\",function(){L.value=\"\",N=\"\",n('.chip[data-f=\"all\"]').click(),L.focus()}),r(\".edgeset .seg b\").forEach(function(e){e.addEventListener(\"click\",function(){fe=e.dataset.edge===\"solid\",r(\".edgeset .seg b\").forEach(function(t){t.classList.toggle(\"on\",t===e)}),Q()})}),m.addEventListener(\"click\",function(e){var t=e.target.closest(\".row\");!t||b===t.dataset.id||(b&&B(),D(t.dataset.id),e.pointerType===\"touch\"?q(t.dataset.id,!0):Z(t.dataset.id))}),W.addEventListener(\"click\",function(){h&&Se(h)}),document.addEventListener(\"keydown\",function(e){if(e.key===\"Escape\"){if(b){B();return}if(e.target===L){L.value=\"\",N=\"\",U(),L.blur();return}h&&le();return}if(!(b||e.target.closest?.(\"input,textarea,select,[contenteditable]\"))){if(e.key===\"/\"||(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()===\"k\"){e.preventDefault(),L&&L.focus();return}if(e.key===\"ArrowDown\"||e.key===\"ArrowUp\"){if(!m.contains(e.target)&&e.target!==a)return;var t=Array.from(m.children).filter(function(c){return!c.hidden});if(!t.length)return;e.preventDefault();var i=-1;t.forEach(function(c,l){c.dataset.id===k&&(i=l)});var s=t[Math.max(0,Math.min(t.length-1,i+(e.key===\"ArrowDown\"?1:-1)))];D(s.dataset.id),s.focus({preventScroll:!0}),s.scrollIntoView({block:\"nearest\"}),q(s.dataset.id);return}e.key===\"Enter\"&&e.target===a&&k&&(e.preventDefault(),Z(k))}});var g=n(\"#bgv\"),ee=n(\".bgwrap\"),pe=0;function T(){if(!(!g||!z)){var e=g.play();e&&e.catch&&e.catch(function(){})}}if(g&&(g.setAttribute(\"preload\",\"auto\"),g.addEventListener(\"error\",function(){a.classList.remove(\"videoPlaying\"),pe<3&&(pe++,setTimeout(function(){try{g.load()}catch{}T()},6e3))}),g.addEventListener(\"stalled\",function(){setTimeout(T,800)}),g.addEventListener(\"ended\",T),g.addEventListener(\"canplay\",T),g.addEventListener(\"playing\",function(){a.classList.add(\"videoPlaying\")}),!g.paused&&g.readyState>=2&&a.classList.add(\"videoPlaying\"),document.addEventListener(\"visibilitychange\",function(){document.hidden||T()}),T()),ee&&!window.matchMedia(\"(prefers-reduced-motion: reduce)\").matches){a.classList.add(\"parallax\");var te=0;window.addEventListener(\"mousemove\",function(e){!z||te||a.classList.contains(\"videoPlaying\")||e.target.closest?.(\".reg,.deck,.setview,.top\")||(te=requestAnimationFrame(function(){te=0;var t=e.clientX/Math.max(1,window.innerWidth)-.5,i=e.clientY/Math.max(1,window.innerHeight)-.5;ee.style.setProperty(\"--px\",(t*-18).toFixed(1)+\"px\"),ee.style.setProperty(\"--py\",(i*-12).toFixed(1)+\"px\")}))})}var me=[\"origin-stone\",\"auto-continue\",\"liveness-guard\",\"evidence-gate\",\"prompt-forge\",\"agent-browser\",\"laurel\",\"reasoning-scroll\"];function we(e){return e.slice().sort(function(t,i){var s=me.indexOf(t.id),c=me.indexOf(i.id);return s<0&&(s=90),c<0&&(c=90),s-c})}function ge(e){if(!(!e||typeof e!=\"object\")){if(M=e,v=we((Array.isArray(e.rows)?e.rows:[]).filter(i=>!i.retired).map(ye)),v.forEach(function(i,s){i.idx=s+1}),x=new Map(v.map(function(i){return[i.id,i]})),se(),h&&oe(x.get(h)),b){var t=x.get(b);t&&t.installed?de(t):B()}e.message&&G(String(e.message))}}window.__laurelCenterV06Debug=function(){return{rows:v.map(function(e){return{id:e.id,zh:e.zh,en:e.en,ver:e.ver,upd:e.upd,installed:e.installed,enabled:e.enabled,missing:e.missing,raw:e.raw}}),state:M}},window.laurelParticleControl={connect:function(e){u=e||{};var t=n(\".ver\");if(t&&u.version&&(t.textContent=\"v\"+u.version),typeof u.snapshot==\"function\")try{ge(u.snapshot())}catch{}},sync:ge,applyExperience:function(e){var t=$(e.preferences.centerLayout);H.edgeRight===t.edgeRight&&H.edgeBottom===t.edgeBottom||(H=t,Q())},setActive:function(e){var t=e!==!1;z!==t&&(z=t,g&&(z?T():g.pause()),a.classList.toggle(\"paused\",!z))},openModule:function(e){e&&Z(e)},openScene:function(){u&&typeof u.openSettings==\"function\"&&u.openSettings(\"appearance\")},resumeMotion:function(){this.setActive(!0)},saved:function(e){var t=y.get(e);t&&(t.classList.add(\"saved\"),setTimeout(function(){t.classList.remove(\"saved\")},950)),G(\"\\u8BBE\\u7F6E\\u5DF2\\u4FDD\\u5B58\")},dispose:function(){u=null}},window.addEventListener(\"resize\",Y),new ResizeObserver(Y).observe(document.documentElement),Y(),Q(),se()})();})();\n\r\n</script>\r\n</body>\r\n</html>\r\n"


    /* ---------- lib/client/center-panel.mjs ---------- */
    // The iframe owns the approved 0.6 viewport, CSS, font bytes and video lifecycle.

    // Native settings remain real slot registrations, rendered through a portal.

    function createCenterPanel(options) {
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


    /* ---------- lib/client/control-center.mjs ---------- */
    // UI only. Module lifecycle and configuration remain owned by the native host.

    //

    // ── 2026-10-21：从「shell.overlay 浮动窗」改成「main 整页」 ────────────────

    // 旧的浮动窗自己画标题栏、自己算几何、自己实现拖动/八向缩放/最大化，还得靠

    // container query 在窄屏硬切成手机版 —— 实测反馈是不能随窗口拉伸而缩放，

    // 操作方式也不像原生界面。真正的问题不是缩放写没写，而是**拿模态弹窗当地址**：

    // 弹窗尺寸由插件自己维护，与宿主窗口无关，永远慢半拍。

    //

    // 现在这块面板注册成宿主 `main` 的一个 key（与插件市场同一套公开契约），

    // 由宿主布局网格决定尺寸：窗口怎么变，页面就怎么变，不需要任何 JS 几何。

    // 侧栏入口由宿主自己画（`sidebar.panellist`），标题栏、关闭、返回都是宿主的。

    // 所以本文件只剩一件事：把「模块列表 / 模块详情」画成一页文档流。

    function createControlCenterUI({ React, ctx, t, controllerFactory, windowState, phaseKey, formatNotice, openPanel, workbench, createPortal }) {
      const h = React.createElement
      const text = (zh, en) => /^en\b/i.test(typeof navigator === 'undefined' ? '' : navigator.language) ? en : zh
      const icons = {
        star: ['m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z'],
        clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M12 7v5l4 2'],
        list: ['M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1'],
        leaf: ['M20 3C7 3 3 8 5 15c6 4 13 0 15-12Z', 'M3 21 16 8'],
        overview: ['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
        laurel: ['M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9', 'M10 21h4'],
        'origin-stone': ['M12 3 21 8v8L12 21 3 16V8Z', 'M12 3v18M3 8l9 5 9-5'],
        'liveness-guard': ['M2 12h5l2-6 3 12 2-6h8'],
        'auto-continue': ['M20.5 12a8.5 8.5 0 1 1-2.6-6.1', 'M20 3v5h-5'],
        'reasoning-scroll': ['M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z', 'M8 9h8M8 12h8M8 15h5'],
        search: ['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14', 'm15 15 6 6'],
        about: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M12 11v6M12 7v.01'],
        back: ['M20 12H4m6-6-6 6 6 6'],
        refresh: ['M20 7a9 9 0 1 0 1 8', 'M20 2v6h-6'], chevron: ['m9 5 7 7-7 7'],
      }
      const Icon = ({ name, size = 21 }) => h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.65, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, (icons[name] || icons.overview).map((d, i) => h('path', { d, key: i })))

      /**

       * 一行模块的图标：优先用模块自己声明的那个（宿主按 package.json 的 icon 读成 data: URL

       * 后随 listPlugins 的行一起送来），读不到、格式不认识、解码失败时才退回下面这张内置表。

       *

       * 退回是**逐个模块**的，不是整表：给一个模块补了图标，不该让别的模块跟着换样子；

       * 内置表也因此不必删 —— 它是离线兜底，不是重复真相。

       */
      const metaIcon = (row) => {
        const src = row && row.meta && typeof row.meta.icon === 'string' ? row.meta.icon : ''
        return /^data:image\/(?:svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src) ? src : ''
      }
      const ModuleIcon = ({ row, size = 27 }) => {
        const src = metaIcon(row)
        return src === ''
          ? h(Icon, { name: row && row.id, size })
          : h('img', { className: 'lc-row-icon', src, width: size, height: size, alt: '', 'aria-hidden': true, draggable: false, onError: (e) => { e.currentTarget.style.display = 'none' } })
      }

      // Small, original vector diagrams express each module's job. Pure decoration:

      // no canvas, pointer tracking, animation timer or additional asset request.

      const diagrams = {
        'origin-stone': ['M60 8 92 26v36L60 80 28 62V26Z', 'M60 8v72M28 26l32 18 32-18', 'M60 20 82 33v22L60 68 38 55V33Z'],
        'auto-continue': ['M36 20a32 32 0 1 1-8 40M36 20H18V4', 'm55 30 20 14-20 14Z', 'M18 76h18'],
        'liveness-guard': ['M8 30h20l8-16 12 44 10-28h54', 'M10 44h100M10 70h100'],
        laurel: ['M44 58h32M50 67h20M32 51c8-5 8-11 8-20a20 20 0 0 1 40 0c0 9 0 15 8 20Z', 'M25 22a40 40 0 0 0 0 26M95 22a40 40 0 0 1 0 26M14 16a54 54 0 0 0 0 38M106 16a54 54 0 0 1 0 38'],
        'reasoning-scroll': ['M34 14h52v18H34zM34 40h52v18H34zM34 66h34v18H34z', 'M24 23h4M24 49h4M24 75h4M96 32v44m-5-5 5 5 5-5'],
      }
      function ModuleArt({ id }) {
        return h('svg', { className: 'lc-module-art', viewBox: '0 0 120 88', fill: 'none', stroke: 'currentColor', strokeWidth: 1.25, 'aria-hidden': true },
          h('path', { className: 'lc-art-grid', d: 'M0 22h120M0 44h120M0 66h120M30 0v88M60 0v88M90 0v88' }),
          (diagrams[id] || ['M60 12 94 44 60 76 26 44Z', 'M44 44h32M60 28v32']).map((d, i) => h('path', { d, key: i })))
      }

      // 侧栏那一行只画图标：按钮、选中态、label 全由宿主 sidebar 自己拥有。

      const NavIcon = (owner = {}) => h(Icon, { name: 'leaf', size: owner.size ?? 16 })

      /**

       * 打开整页面板。宿主没提供 `layout` 服务时返回 false —— 入口据此禁用，

       * 而不是假装跳转成功（旧版把「弹窗打开」当成目的地，就是这种假装）。

       */
      const open = () => (typeof openPanel === 'function' ? openPanel() === true : false)

      function SettingsLauncher({ close: closeSettings } = {}) {
        const [failed, setFailed] = React.useState(false)
        const dismiss = trigger => {
          if (typeof closeSettings === 'function') closeSettings()
          else trigger.closest('[data-shortcut-modal="settings"]')?.querySelector('[data-slot="settings.close"]')?.closest('button')?.click()
        }
        return h('div', { className: 'lc-native-actions' },
          h('button', { type: 'button', onClick: e => { dismiss(e.currentTarget); workbench.experience.open('appearance') } }, text('外观设置', 'Appearance')),
          h('button', {
            type: 'button', onClick: e => { if (open()) dismiss(e.currentTarget); else setFailed(true) },
          }, text('打开控制中心', 'Open the control center')),
          failed && h('p', { role: 'alert' }, text('控制中心暂不可用，请重新加载客户端后重试。', 'The control center is unavailable. Reload the client and retry.')))
      }

      function Toggle({ row, state, ctrl, label }) {
        return h('button', {
          type: 'button', role: 'switch', 'aria-checked': row.enabled === true, 'aria-label': label ?? t('plugin.' + row.id),
          disabled: state.busy || !state.ready || row.state !== 'ready',
          onClick: () => ctrl.toggle(row.id, !row.enabled), className: 'lc-switch',
        }, h('span'))
      }

      /**

       * 本窗口加载状态 → 文案键。五态各有各的说法，别合并：

       *   loaded / not-loaded            —— 真的读到了清单，结论确定

       *   failed                         —— 清单里有，但载入失败（宿主 side failures）

       *   unavailable                    —— 宿主没给任何清单，**无法判定**

       *   error                          —— 有清单入口但读失败

       * 其余值（非 ready 行传进来的 'unknown' 等）兜底到 win.unknown。

       *

       * 这五句话现在只出现在「运行诊断」折叠区里：首屏只留一个圆点和一句人话。

       */
      const WIN_KEY = {
        loaded: 'win.loaded',
        'not-loaded': 'win.notLoaded',
        failed: 'win.failed',
        unavailable: 'win.unavailable',
        error: 'win.error',
      }
      function Diagnostics({ row }) {
        const win = row.state === 'ready' ? windowState(ctx, row) : 'unknown'
        return h('div', { className: 'lc-status' },
          h('span', { 'data-tone': row.fiberPhase === 'active' ? 'success' : 'neutral' }, text('宿主：', 'Host: '), row.state === 'ready' ? t(phaseKey(row)) : t('issue')),
          h('span', null, t(WIN_KEY[win] ?? 'win.unknown')))
      }

      /** 一行只有一个人话状态：运行中 / 未运行 / 需处理。细节进诊断折叠区。 */
      const rowTone = (row) => row.state !== 'ready' ? 'warn' : (row.fiberPhase === 'active' ? 'success' : 'neutral')
      const rowState = (row) => row.state !== 'ready' ? t('issue') : (row.fiberPhase === 'active' ? t('phase.active') : t(phaseKey(row)))

      return { Panel: createCenterPanel({ React, ctx, t, controllerFactory, windowState, phaseKey, formatNotice, workbench, createPortal }), NavIcon, SettingsLauncher, dispose: () => { /* 没有全局监听需要清；保留导出位以兼容旧调用方。 */ } }
    }


    /* ---------- lib/client/module-runtime.mjs ---------- */
    // A single lifetime per Center: module clients also run while its panel is closed.

    const managedRuntimes = new WeakMap()
    // Registration survives a Center-only HMR replacement in the native loader.

    const loadedManagedScripts = typeof window === 'undefined' ? new Map() : (window[Symbol.for('laurel.managed-scripts.v1')] ||= new Map())
    const STORE_BUSY_PHASES = ['checking', 'downloading', 'applying']
    const storeBusy = value => Boolean(value?.checking || STORE_BUSY_PHASES.includes(value?.job?.phase))

    function createManagedModulesRuntime(ctx) {
      if (managedRuntimes.has(ctx)) return managedRuntimes.get(ctx)
      let snapshot = null, dead = false, pending = null, timer = null, revision = 0, applying = Promise.resolve()
      const listeners = new Set(), clients = new Map(), errors = new Map(), abort = new AbortController()
      const emit = () => { for (const fn of listeners) fn(snapshot) }
      async function request(payload) {
        const response = await fetch('/api/laurel-center/store', { method:payload?'POST':'GET', credentials:'same-origin', headers:{'x-laurel-ui':'1',...(payload?{'content-type':'application/json'}:{})}, ...(payload?{body:JSON.stringify(payload)}:{}), signal:AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]) })
        const body = await response.json()
        if (!response.ok) throw Error(body.error || '模块管理请求失败 HTTP '+response.status)
        if (body.schema!==1 || !Array.isArray(body.modules)) throw Error('模块目录响应无效')
        return { ...body, modules: body.modules.filter(row => !row.retired) }
      }
      async function script(client) {
        if (!loadedManagedScripts.has(client.id)) {
          const loading = new Promise((resolve,reject)=>{
            const node=document.createElement('script');let timeout
            const end=error=>{clearTimeout(timeout);abort.signal.removeEventListener('abort',cancel);node.remove();error?reject(error):resolve()}
            const cancel=()=>end(Error('模块加载已取消'))
            node.src=client.url;node.async=true;node.onload=()=>end();node.onerror=()=>end(Error('模块客户端下载失败'))
            timeout=setTimeout(()=>end(Error('模块客户端加载超时')),15000);abort.signal.addEventListener('abort',cancel,{once:true});document.head.append(node)
          }).catch(error=>{loadedManagedScripts.delete(client.id);throw error})
          loadedManagedScripts.set(client.id,loading)
        }
        await loadedManagedScripts.get(client.id)
      }
      async function reconcile(value, rev) {
        const wanted = new Map(value.modules.filter(row=>row.installed&&row.enabled&&row.mounted&&row.client).map(row=>[row.id,row.client]))
        for (const [id,current] of clients) if (!wanted.has(id)||wanted.get(id).id!==current.id) { await current.fiber.dispose?.();clients.delete(id);errors.delete(id) }
        for (const [id,client] of wanted) {
          if (dead||rev!==revision) return
          if (clients.has(id)) continue
          let fiber
          try {
            const modules=ctx.get?.('modules');if(!modules?.import)throw Error('宿主客户端模块服务尚未就绪')
            await script(client)
            if (dead||rev!==revision)return
            const exported=await modules['import'](client.id)
            if(typeof exported?.apply!=='function')throw Error('模块客户端没有 apply 入口')
            fiber=ctx.plugin(exported)
            if(typeof fiber.await==='function'){let timeout;try{await Promise.race([fiber.await(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('模块客户端等待依赖超时')),10000)})])}finally{clearTimeout(timeout)}if(fiber.state!==2)throw Error('模块客户端等待依赖')}
            if(dead||rev!==revision){await fiber.dispose?.();return}
            clients.set(id,{id:client.id,fiber});errors.delete(id)
          } catch(error){if(fiber)await fiber.dispose?.();errors.set(id,error.message)}
        }
        if (!dead && rev === revision) {
          snapshot = { ...snapshot }
          emit()
        }
      }
      async function refresh() {
        if(dead)return null
        if(pending)return pending
        pending=request().then(value=>{
          if(dead)return null
          snapshot=value;const rev=++revision
          applying=applying.catch(()=>{}).then(()=>reconcile(value,rev)).catch(error=>{errors.set('_runtime',error.message);emit()})
          emit();return value
        }).finally(()=>{pending=null})
        return pending
      }
      function schedulePoll() {
        clearTimeout(timer)
        if (!dead) timer = setTimeout(poll, storeBusy(snapshot) ? 1000 : 15000)
      }
      async function poll(){try{await refresh()}catch(error){if(!dead){snapshot={...(snapshot||{schema:1,modules:[]}),error:error.message};emit()}}finally{schedulePoll()}}
      const runtime={getSnapshot:()=>snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},refresh,
        clientState:id=>errors.has(id)?'failed':clients.has(id)?'loaded':'not-loaded',clientError:id=>errors.get(id),
        async action(action,id,version){const value=await request({action,...(id?{id}:{}),...(version?{version}:{})});if(!dead){snapshot=value;emit()}try{await refresh()}finally{schedulePoll()}return value},
        stop(){if(dead)return;dead=true;revision++;abort.abort();clearTimeout(timer);listeners.clear();return applying.finally(async()=>{for(const {fiber} of clients.values())await fiber.dispose?.();clients.clear()})}}
      managedRuntimes.set(ctx,runtime)
      ctx.effect(()=>{void poll();return()=>{managedRuntimes.delete(ctx);return runtime.stop()}},'laurel-center.module-runtime')
      return runtime
    }

    function storePhaseMessage(job) {
      return {
        checking: '正在核对模块目录…',
        downloading: '正在下载并校验…',
        applying: '正在应用更改…',
        completed: '操作已完成。',
        failed: '操作未完成：' + (job.error || ''),
        'restart-required': '控制中心 v' + job.targetVersion + ' 已安装，请完全退出并重新打开 DSH。',
      }[job.phase]
    }

    function useModuleStore(React, runtime) {
      const value = React.useSyncExternalStore(runtime.subscribe, runtime.getSnapshot)
      const [error, setError] = React.useState('')
      const [pending, setPending] = React.useState(false)
      const action = async (name, id, version) => {
        setPending(true)
        setError('')
        try { await runtime.action(name, id, version) }
        catch (error) { setError(error.message) }
        finally { setPending(false) }
      }
      return { value, error, pending, action, busy: pending || storeBusy(value) }
    }

    function createNativeModuleManager(React, runtime, { controllerFactory, t, Launcher }) {
      const h = React.createElement
      const filters = [['all', '全部'], ['installed', '已安装'], ['missing', '未安装']]

      return function NativeModuleManager(props) {
        const { value, error, pending, action, busy } = useModuleStore(React, runtime)
        const [controller] = React.useState(controllerFactory)
        const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
        const [filter, setFilter] = React.useState('all')
        const [removeId, setRemoveId] = React.useState(null)
        const [lastAction, setLastAction] = React.useState(null)
        React.useEffect(() => {
          const unsubscribe = controller.start()
          return () => { unsubscribe(); controller.stop() }
        }, [controller])

        const locked = busy || state.busy
        const job = value?.job || {}
        const modules = value?.modules || []
        const rows = modules.filter(row => filter === 'all' || row.installed === (filter === 'installed'))
        const start = (name, id, version) => {
          setRemoveId(null)
          setLastAction(name)
          void action(name, id, version)
        }
        const button = (label, onClick, { disabled, primary, name } = {}) => h('button', {
          type: 'button', onClick, disabled: locked || disabled, 'aria-label': name,
          'data-primary': primary || undefined,
        }, label)

        const moduleRow = row => {
          const title = row.title?.zh || row.id
          const activation = row.incompatible ? '当前 DSH 不兼容'
            : !row.installed ? (row.installAvailable ? '可下载' : '暂不可下载')
            : !row.enabled ? '已停用'
            : row.mounted ? '已启用'
            : row.reason ? '启用失败' : '等待加载'
          const toggleLabel = row.enabled ? '停用' : '启用'
          const canToggle = state.ready && state.rows.some(item => item.id === row.id && item.state === 'ready')
          const clientError = runtime.clientError(row.id)
          return h('li', { key: row.id, 'data-store-module': row.id, className: 'lc-native-module-row' },
            h('div', { className: 'lc-native-module-copy' },
              h('div', { className: 'lc-native-module-name' },
                h('strong', null, title),
                h('span', null, [row.version && `v${row.version}`, activation, row.updateAvailable && `可更新至 v${row.latestVersion}`,
                  !row.installed && row.latestVersion && `v${row.latestVersion}`].filter(Boolean).join(' · '))),
              h('p', null, row.summary?.zh || row.desc?.zh),
              row.enabled && row.reason && h('p', { role: 'alert' }, row.reason),
              clientError && h('p', { role: 'alert' }, '本窗口加载失败：' + clientError)),
            removeId === row.id
              ? h('div', { className: 'lc-native-actions', role: 'group', 'aria-label': `确认卸载 ${title}` },
                h('span', null, '卸载后保留配置与数据。'),
                button('确认卸载', () => start('remove', row.id), { name: `确认卸载 ${title}` }),
                button('取消', () => setRemoveId(null)))
              : h('div', { className: 'lc-native-actions' },
                !row.installed && button('下载并安装', () => start('install', row.id, row.latestVersion), { name: `下载并安装 ${title}`, disabled: !row.installAvailable, primary: row.installAvailable }),
                row.installed && button(toggleLabel, () => {
                  setLastAction('toggle')
                  void controller.toggle(row.id, !row.enabled)
                }, { name: `${toggleLabel} ${title}`, disabled: !canToggle || (row.incompatible && !row.enabled) }),
                row.installed && row.updateAvailable && button('更新', () => start('update', row.id, row.latestVersion), { name: `更新 ${title}`, primary: true }),
                row.installed && button('卸载', () => setRemoveId(row.id), { name: `卸载 ${title}` }),
                row.rollbackAvailable && button('回退', () => start('rollback', row.id), { name: `回退 ${title}` })))
        }

        const updateLabel = value?.checking || (pending && lastAction === 'check') ? '正在检查…' : '检查更新'
        const storeStatus = !value ? '正在读取模块列表…'
          : value.checking ? '正在检查更新…'
          : value.error ? '模块目录暂不可用。'
          : value.updates ? `发现 ${value.updates} 项更新。`
          : value.checkedAt ? '暂无可用更新。' : '尚未检查更新。'
        const showToggleResult = lastAction === 'toggle' && !busy
        const showJobResult = STORE_BUSY_PHASES.includes(job.phase) || ['failed', 'restart-required'].includes(job.phase)
          || (job.phase === 'completed' && lastAction === job.action)
        const result = showToggleResult ? formatNotice(state.notice, t) : showJobResult ? storePhaseMessage(job) : ''
        const resultFailed = showToggleResult ? state.notice?.outcome === 'failure' : job.phase === 'failed'
        const canUpdateModules = modules.some(row => row.installed && row.updateAvailable)
        const center = value?.center

        return h('section', { 'data-laurel-store': '', 'data-laurel-native-manager': '', 'aria-label': 'Laurel 模块管理' },
          h('header', { className: 'lc-native-module-header' },
            h('h2', null, '模块管理'), h(Launcher, props)),
          h('div', { className: 'lc-native-module-tools' },
            h('div', { className: 'lc-native-actions', role: 'group', 'aria-label': '筛选模块' },
              filters.map(([id, label]) => h('button', {
                key: id, type: 'button', 'aria-pressed': id === filter,
                onClick: () => { setFilter(id); setRemoveId(null) },
              }, label))),
            h('div', { className: 'lc-native-actions' },
              canUpdateModules && button('更新已安装模块', () => start('update-all')),
              button(updateLabel, () => start('check')))),
          h('p', { className: 'lc-native-module-muted', role: 'status' }, storeStatus,
            value?.checkedAt && ` 上次检查 ${new Date(value.checkedAt).toLocaleString()}`),
          (error || value?.error) && h('p', { role: 'alert' }, error || value.error),
          state.problem && h('p', { role: 'alert' }, '模块状态读取失败：' + state.problem.text),
          result && h('p', { role: resultFailed ? 'alert' : 'status' }, result),
          h('ul', { className: 'lc-native-module-list', 'aria-label': filters.find(([id]) => id === filter)[1] + '模块' },
            rows.map(moduleRow)),
          value && !rows.length && h('p', { className: 'lc-native-module-muted' },
            filter === 'installed' ? '还没有安装模块。' : filter === 'missing' ? '所有模块均已安装。' : '暂无模块。'),
          center && h('footer', { className: 'lc-native-module-tools lc-native-module-footer' },
            h('span', null, `控制中心 v${center.version}`, value.hostVersion && ` · DSH ${value.hostVersion}`),
            center.updateAvailable && button(`更新控制中心至 v${center.latestVersion}`,
              () => start('center-update', 'laurel-center', center.latestVersion), { disabled: center.restartRequired })))
      }
    }

    // All themes get a visible store and update prompt through the same native panel.

    function createModuleStoreView(React, runtime) {
      const h=React.createElement
      return function ModuleStoreView(){
        const {value,error,busy,action}=useModuleStore(React,runtime)
        const job=value?.job||{}
        const button=(label,a,id,version,disabled=false)=>h('button',{type:'button',disabled:busy||disabled,onClick:()=>action(a,id,version),style:{padding:'6px 10px',border:'1px solid currentColor',background:'transparent',color:'inherit',font:'inherit',cursor:'pointer'}},label)
        const stateText=storePhaseMessage(job)
        return h('section',{'data-laurel-store':'',style:{padding:16,border:'1px solid var(--lx-line, currentColor)',background:'var(--lx-surface, transparent)',color:'var(--lx-text, inherit)',fontSize:13,lineHeight:1.6}},
          h('div',{style:{display:'flex',gap:12,alignItems:'center',justifyContent:'space-between',flexWrap:'wrap'}},h('strong',null,'模块商店与更新'),button('检查更新','check')),
          h('p',{role:'status','aria-live':'polite'},value?.updates?'检测到 '+value.updates+' 项更新，可分别更新控制中心与模块。':value?.checkedAt?'已检查官方目录；当前没有可用更新。':'正在获取官方目录；首次安装只包含控制中心。'),
          h('p',null,'DSH '+(value?.hostVersion||'版本未确认')+' · '+(value?.checkedAt?'检查于 '+new Date(value.checkedAt).toLocaleString():'尚未成功检查')),
          (error||value?.error)&&h('p',{role:'alert'},error||value.error),stateText&&h('p',{role:job.phase==='failed'?'alert':'status'},stateText),
          value?.center?.restartRequired&&job.phase!=='restart-required'&&h('p',{role:'status'},'磁盘控制中心 v'+value.center.diskVersion+' 等待完全退出并重新打开 DSH。'),
          value?.center&&h('div',{style:{borderTop:'1px solid currentColor',padding:'10px 0'}},h('strong',null,'控制中心 v'+value.center.version),value.center.updateAvailable&&h('span',null,' → v'+value.center.latestVersion+' '),value.center.updateAvailable&&button('更新控制中心','center-update','laurel-center',value.center.latestVersion,value.center.restartRequired)),
          button('更新已安装模块','update-all',null,null,!value?.modules.some(r=>r.installed&&r.updateAvailable)),
          h('div',{style:{display:'grid',gap:8,marginTop:12}},(value?.modules||[]).map(row=>h('article',{key:row.id,'data-store-module':row.id,style:{borderTop:'1px solid currentColor',padding:'10px 0'}},
            h('strong',null,row.title?.zh||row.id),h('span',null,' · '+(row.installed?'已安装 v'+row.version:'未安装')+(row.incompatible?' · 当前 DSH 不兼容':'')),
            h('p',null,row.summary?.zh||row.desc?.zh),row.notes&&h('p',null,row.notes),
            h('div',{style:{display:'flex',gap:8,flexWrap:'wrap'}},!row.installed&&button('下载并安装','install',row.id,row.latestVersion,!row.installAvailable),row.installed&&row.updateAvailable&&button('更新至 v'+row.latestVersion,'update',row.id,row.latestVersion),row.installed&&button('卸载（保留数据）','remove',row.id),row.rollbackAvailable&&button('回退上个版本','rollback',row.id)),
            runtime.clientError(row.id)&&h('p',{role:'alert'},'本窗口加载失败：'+runtime.clientError(row.id)))))
        )
      }
    }


    /* ---------- lib/client/index.mjs ---------- */
    // Classic CJS factory source. Only React is supplied by the host module table.

    //

    // Laurel-Center · 客户端半边（Laurel 总控）

    //

    // 一行「Laurel 控制中心」整页面板：列出套件里全部子插件，每个一个开关 + 它的可调选项。

    // 各模块的设置页**不再各自占一条设置页导航** —— 它们注册进本页声明的聚合插槽

    // `laurel-center.module`（见 lib/client-kit.js 的 registerSettingsSection），

    // 由这里渲染进对应模块的详情页。

    //

    // 聚合插槽是本页注册 `main`（整页面板）时**顺带声明**的。插槽系统里「声明即独占

    // 渲染权」：只有声明某个 key 的条目能渲染它 —— 所以这个声明只能在这里做，而且

    // 少一次声明，各模块的设置内容就整块看不见（模块那边有兜底，见 kit 注释）。

    //

    // ── 2026-10-21 形态变更：浮窗 → 整页 ────────────────────────────────────

    // 旧版把面板注册在 `shell.overlay`，靠自绘标题栏 + 拖拽/八向缩放 + 最大化来当窗口。

    // 那是拿模态弹窗当地址：尺寸由插件自己维护，与宿主窗口无关，于是「拉伸不缩放」

    // 且要多跳几层才摸到东西。现在改用宿主公开契约：

    //   · `main`（keyed）注册 key `laurel-center` → 宿主网格决定尺寸，页面天然随窗口走

    //   · 底部 Laurel 入口通过 `layout.selectPanel('laurel-center')` 打开页面

    // 2026-11-01：底部隐私入口已经常驻，移除 sidebar.panellist 的重复导航行。

    // 原生设置内的分区保留，用于从设置前往控制中心。

    // `layout` 是软依赖（`ctx.get`），不进下面的 inject 硬名单，免得缺它的宿主整片起不来。

    //

    // ── 2026-10-11 重写要点 ────────────────────────────────────────────────

    //   R2（2026-10-26 再改）开关与状态**不再**走宿主原生插件管理 RPC。

    //      1.4.x 之后九个模块不再是九个 loader 行，而是 laurel-center 一个 entry 下的

    //      ctx.plugin 子插件 —— 没有 loader entry，就没有 `disabled` 可写，

    //      `pluginManager.setPluginEnabled(entryId)` 对它们只剩 no-op。

    //      现在走 Laurel 自己的端点（与 presentation 同一套鉴权：`x-laurel-ui: 1`）：

    //        GET  /api/laurel-center/modules → { enabled:{id:bool}, status:[{id,mounted,reason}] }

    //        POST /api/laurel-center/modules { id, enabled } → { ok, id, enabled, applied, reason? }

    //      `ctx.remote.$on('plugin-manager/changed')` 仍然保留：它只是**刷新触发器**，

    //      安装/卸载别的插件时顺手重读一次状态，不写任何东西。

    //      旧版 `POST /laurel-center/toggle` 无凭据也能改真实开关，已随宿主半边一起删除。

    //   R3 分三层显示：**设置意图 / 宿主运行状态 / 本窗口加载状态**。宿主状态来自

    //      fiberPhase；本窗口加载状态由 `windowStateSafe()` 判成**四态**：

    //      loaded / not-loaded / unavailable（宿主没暴露 modules 诊断服务 → 无法判定）/

    //      error（有服务但读失败）。拿不到诊断接口时不再说「未确认」——

    //      那会让用户以为界面没接上，而真实原因是宿主没给这个读法。

    //   R9 每个组件实例自带 controller（不再共用一个模块级 bump）；请求带 generation 与

    //      AbortController，旧响应不覆盖新操作；不做无界轮询，靠宿主事件刷新；

    //      刷新失败会撤销过期可操作态；不成功就不追加「已生效」；文案走宿主 locale。

    //   R10 不再向宿主 set 一个并不存在的服务；宿主半边改用真正的 provide。

    //   R11（2026-10-12）开关调用一律带等待上限。当时宿主 `setPluginEnabled` 要拿 profile

    //      的写锁，而任何插件安装都握着同一把锁（pnpm 11.x 还有「装完不退出」的已知缺陷，

    //      宿主靠 10 分钟空闲看门狗兜底）→ 那段时间里开关一个回执都拿不到，界面只会一直

    //      busy，表现为「打开就卡死」。**换成本插件的 HTTP 端点后这条纪律照样成立**（见

    //      RPC_SLOW_MS 上方那段：端点也要写盘 + 热挂模块，装载期一样会被占住），

    //      到点就停止等待并**如实**报「结果未确认」。

    //

    // ── 为什么是 React 而不是别的 ──────────────────────────────────────────

    // DSH 客户端模块的 platform seed 表里只有 React（以及静态 UI 库）。见

    // docs/PLUGIN-CONTRACT.md §3.2。


    const NS = 'laurel-center'

    /**

     * 本窗口客户端 bundle 的版本。由 `scripts/build-client.mjs` 在打包时从 package.json

     * 注入（构建期常量），不靠人手抄一份 —— 手抄的那份必然会漂（曾有一个前端版本号

     * 就是这样卡在旧值上）。

     */
    const BUNDLE_VERSION = typeof CLIENT_BUNDLE_VERSION === 'string' ? CLIENT_BUNDLE_VERSION : 'unknown'

    // ── 这份 inject 是「服务名」，不是「包名」，而且必须真的存在 ──────────────

    // 对应 package.json 里 dsh.client.inject 的**另一半**：

    //   • package.json  dsh.client.inject → 包名，只影响 boot graph 的加载先后

    //   • 本文件        exports.inject    → 服务名，是这一行 fiber 的**等待依赖**

    // 名单里只要有一个 ctx 里 provide 不出来的名字，这一行就永远停在 pending，

    // 整个 web boot 直接失败：`web boot: 1 entry did not activate`。

    //

    // 这三个都是官方客户端插件实际在用的服务名：

    //   slots / locale           —— dsh-client-locale、dsh-client-ui-slots

    //   remote                   —— dsh-api-remotes

    // 2026-10-26 去掉了 `remote.pluginManager` / `remote.pluginInventory`：

    // 它们只服务旧通道（按 loader entryId 开关 + fiberPhase 状态）。九个模块现在是

    // laurel-center 的子插件（见 lib/modules.js），既没有 entryId 也没有 fiber 相位可读，

    // 这两个服务在本页已经无人调用 —— 少两个硬依赖，就少两个「宿主没 provide 就整条

    // fiber 起不来、整台前端白屏」的失败面。

    // 曾经误写过 `uiSettings`（那是**包名** dsh-client-ui-settings 的误抄），

    // 客户端上下文里没有这个服务名，于是整台前端起不来。别再犯。

    const inject = ['slots', 'locale', 'remote']

    /**

     * 客户端那份模块清单 —— **不在这里手抄**。

     *

     * `SUB_PLUGINS` 来自 `lib/registry.js`（宿主注册表，唯一真相），由

     * `scripts/build-client.mjs` 在打包时把那个文件内联进本 bundle。

     * 这里曾经是第二份手写副本：加一个模块要改注册表、patch、locale，还有这里；

     * 漏了这处就是「界面少一行、开关点了没反应」，而且**不报任何错**。

     * id 与宿主 cordis.patch.yml 里的 patch id 是同一个值，同源才保证一致。

     */
    // settingsId 是「这个模块的设置页在聚合插槽里的条目 id」，同样来自注册表（唯一真相），

    // 客户端**不**另抄一份映射表。它跟 id / clientId 都不是一个值（laurel 的设置页 id 是

    // 'laurel-sample'），手抄必然漂；漂了的症状是「卡片能展开、里面却空的」，不报错。

    const PLUGINS = SUB_PLUGINS.map(spec => ({ ...spec }))

    /** 本页声明的聚合插槽：各模块的设置页注册到这里，由本页渲染（当前 8 个）。 */
    const MODULE_SLOT = 'laurel-center.module'

    /** 宿主 fiber 相位 → 显示键。 */
    const PHASE_KEY = {
      pending: 'phase.pending',
      loading: 'phase.loading',
      active: 'phase.active',
      failed: 'phase.failed',
      unloading: 'phase.unloading',
    }

    /**

     * 模块开关端点 —— **Laurel 自己的**，不是宿主原生插件通道。

     *

     * 九个模块不再是九个 loader 行（见 lib/modules.js），没有 entry 可写、没有 fiber 相位

     * 可读，所以开关改成这个端点。契约（宿主 lib/module-switch.js，两边同一份，不许自创字段）：

     *   GET                      → 200 { enabled: { <id>: boolean }, status: [{ id, mounted, reason }] }

     *   POST { id, enabled }     → 200 { ok, id, enabled, applied, reason? }

     *   非法 id / body 400 · 鉴权失败 403 · 端点已卸载 503

     *

     * 鉴权与 presentation 端点同一套：带 `x-laurel-ui: 1`。那是**同源自定义头**，

     * 跨站请求带不上来，等于一道 CSRF 栅栏；不带它宿主直接 403。

     */
    const MODULES_ENDPOINT = '/api/laurel-center/modules'
    const MODULES_HEADER = { 'x-laurel-ui': '1' }

    /**

     * 一次模块端点调用。GET 不传 payload，POST 传 { id, enabled }。

     * 非 2xx 抛带 `status` / `code` 的 Error，交给上层按「传输失败」如实上报 ——

     * 绝不把 4xx/5xx 当成「开关成功」。

     */
    async function modulesRequest(method, payload, signal) {
      if (typeof fetch !== 'function') throw new Error('fetch is not available')
      const headers = payload === undefined ? { ...MODULES_HEADER } : { ...MODULES_HEADER, 'content-type': 'application/json' }
      const response = await fetch(MODULES_ENDPOINT, {
        method,
        credentials: 'same-origin',
        headers,
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
        ...(signal === undefined || signal === null ? {} : { signal }),
      })
      if (!response.ok) {
        const error = new Error(`modules ${method} failed: HTTP ${response.status}`)
        error.status = response.status
        error.code = response.status === 403 ? 'not-authorized' : response.status === 503 ? 'disposed' : 'http-' + response.status
        throw error
      }
      const body = await response.json().catch((error) => {
        throw new Error(`modules ${method} failed: ${String(error?.message ?? error)}`)
      })
      if (!body || typeof body !== 'object') throw new Error(`modules ${method} failed: empty body`)
      return body
    }

    // ── 开关的等待上限（2026-10-12 实测的真事故；2026-10-26 改走端点后保留）───────

    // 旧通道 `setPluginEnabled` 要拿 profile 写锁，会被安装事务占住。新通道虽然是本插件

    // 自己的 HTTP 端点（lib/module-switch.js），但同样压在宿主的单线程上：

    //   · POST 先同步写 modules.json，再 await reconcile()（import 模块包 + `ctx.plugin`），

    //     模块多、包大时本来就不是毫秒级；

    //   · 而**任何**插件安装（installBundle）整个 pnpm 运行都占着 profile 的写锁与事件循环。

    //     更糟的是 pnpm 11.x 有已知缺陷：打完 `Done in Xs` 之后进程**不退出**

    //     （上游 pnpm/pnpm#12297、#13617），宿主只能靠 10 分钟空闲看门狗兜底强杀 ——

    //     这段窗口里 HTTP 请求一样拿不到回执。

    //

    // 实测症状：点开关 → 界面一直 busy、一个字都不变 → 表现为「打开就卡死」。

    //

    // 所以每次开关/读状态调用都带上限，并分两档：

    //   RPC_SLOW_MS    到了先报「可能正忙…仍在等待回执」（证明界面没死）

    //   RPC_TIMEOUT_MS 到了就**停止等待**，如实报「结果未确认」

    // 两档措辞必须一眼能分开：等待档是**推测**（「可能正忙」），

    // 终态档才是**确认**（「宿主正忙」+ 等了多久 + 未确认）。别把两者写成同一句。

    // 停止等待 ≠ 操作失败：宿主可能仍在执行，忙完会发 plugin-manager/changed

    // （那条事件我们**仍然订阅**，此时只当刷新触发器用，不写任何东西），面板自己会刷新。

    // 绝不把「没等到」写成「成功了」或「失败了」。

    const RPC_SLOW_MS = 6000
    const RPC_TIMEOUT_MS = 30000
    // 读状态走的是本插件的 GET 端点：读 modules.json + 内存里的挂载表，无锁、毫秒级。

    // 超过这个时间基本就说明宿主被安装/重载占住了，继续等没有意义。

    const REFRESH_TIMEOUT_MS = 10000

    /**

     * 端点回执 → 共用解释器认得的结果封套。

     *

     * 只做**字段搬运**，不给结论：结论继续由 lib/change-result.js 统一给出，

     * 宿主半边与客户端半边仍然翻同一份矩阵（第二轮 F2 的教训）。

     * 字段缺失 / 类型不符一律折成 'unknown'，宁可让用户看到「未确认」。

     *

     * @param {any} answer POST /api/laurel-center/modules 的响应体（或 null）

     */
    function endpointEnvelope(answer) {
      if (answer === null || answer === undefined || typeof answer !== 'object') return undefined
      const ok = answer.ok
      const applied = answer.applied
      // `applied` 是唯一能自证的字段：模块真的挂上/摘掉了才为 true。

      // `ok` 不独立当作「保存成功」的证据 —— 宿主那侧它的含义是「整体成功」，

      // 写盘失败和挂载失败都会落到 false，从载荷上分不开。所以：

      //   applied === true          → applied（真挂上了）

      //   applied === false, ok 否   → failed（没成，reason 带原文）

      //   applied === false, ok 真   → unknown（存疑：不冒充保存成功，也不冒充失败）

      // 三种之外一律 unknown。**绝不**给 restart-required：重启对这个模块没有意义

      // （模块是 laurel-center 的子插件，重启读的仍是同一份 modules.json）。

      const application = applied === true ? 'applied' : (ok === false ? 'failed' : 'unknown')
      return {
        application,
        changed: applied === true,
        // 端点把「为什么没挂上」放在 reason（例如 import 模块包失败）。

        // 解释器读的是 raw.error.diagnostic，这里原样搬过去，界面那行括号才有内容。

        ...(typeof answer.reason === 'string' && answer.reason !== '' ? { error: { diagnostic: answer.reason } } : {}),
      }
    }

    /** 极简对象判定（bundle 里不引外部依赖）。 */
    function isPlainObject(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value)
    }

    /**

     * 给一个 promise 加等待上限。超时抛 `code === 'rpc-timeout'` 的 Error。

     * 超时后原 promise 仍会 settle，所以额外挂一个空 catch，免得留下未处理拒绝。

     */
    function withDeadline(promise, ms, what) {
      if (!(ms > 0)) return promise
      let timer = null
      const timeout = new Promise((_resolve, reject) => {
        timer = setTimeout(() => {
          const error = new Error(`${what} 超过 ${Math.round(ms / 1000)} 秒没有回执`)
          error.code = 'rpc-timeout'
          error.waitedMs = ms
          reject(error)
        }, ms)
      })
      promise.catch(() => { /* 已经不等它了，但拒绝事件仍会发生 */ })
      return Promise.race([promise, timeout]).finally(() => { if (timer !== null) clearTimeout(timer) })
    }

    function createController(ctx) {
      const managed = createManagedModulesRuntime(ctx)
      const currentSpecs = () => managed.getSnapshot()?.modules || PLUGINS
      let state = {
        ready: false,
        busy: false,
        problem: null,       // { text, at }

        notice: null,        // { outcome, text, at }

        rows: [],
        confirmedAt: null,
        windowId: null,
      }
      const listeners = new Set()
      let generation = 0
      let inflight = null
      let disposed = false

      const emit = () => { for (const l of [...listeners]) l(state) }
      const set = (patch) => { state = { ...state, ...patch }; emit() }

      /**

       * 把模块端点的快照映射成 UI 行。**行形状与旧版逐字一致**（面板一行都不用改）：

       * state / enabled / fiberPhase / meta 都保留，只换数据来源。

       *

       * 状态取值（与 control-center.mjs、library-state.mjs 已消费的集合对齐，**不自创新态**）：

       *   'ready'    —— 端点认这个 id（enabled 表里有它），可开可关

       *   'missing'  —— 端点不认识这个 id：注册表与端点已经漂了，开关必然无效

       *

       * ⚠ 这里刻意**没有**再由「正在运行」推出来的 'read-only' / 'name-mismatch' / 'ambiguous'

       * 三个态：它们都建立在「按 loader entry 精确匹配」之上，而那套匹配随九个 loader 行

       * 一起消失了。运行态现在只落在 `mounted`（布尔）上，**不**下沉成 disable 理由 ——

       * 否则用户会看到一个永远点不动的开关，而实际上端点完全能热挂它。

       *

       * fiberPhase 仍按面板既有词表喂，模块子插件能落到的只有三种：

       *   挂着且已激活 → 'active'；已装载但还在等宿主服务 → 'pending'；

       *   该开却没挂上且端点给了原因 → 'failed'；其余（含已关闭）→ 'idle'。

       */
      const mapRows = (moduleRows) => currentSpecs().map((spec) => {
        if (spec.installed === false) return { ...spec, state: 'missing', enabled:false, fiberPhase:'idle' }
        const known = (moduleRows ?? []).filter((r) => r && r.id === spec.id)
        if (known.length === 0) return { ...spec, state: 'missing' }
        const row = known[0]
        const enabled = row.enabled === true
        const mountedNow = row.mounted === true
        const reason = row.reason === undefined || row.reason === null ? null : String(row.reason)
        const fiberPhase = row.phase === 'pending' ? 'pending' : mountedNow ? 'active' : (enabled && reason !== null ? 'failed' : 'idle')
        return {
          ...spec,
          state: 'ready',
          enabled,
          fiberPhase,
          // 端点没有 entryId，也没有模块自带的展示 meta（那条 meta 来自宿主原生插件页，

          // 随 loader 行一起没了）。两个字段都保留形状、值为空，面板照旧回退到注册表的

          // title/desc 与内置图标表 —— 这本来就是它读不到 meta 时的既定行为。

          entryId: undefined,
          meta: undefined,
          mounted: mountedNow,
          mountReason: reason,
        }
      })

      /**

       * 端点载荷 → 逐项行快照。

       *

       * GET 契约是 `{ enabled: { id: bool }, status: [{ id, mounted, reason }] }`，

       * 而 UI 与 `callNative` 要的是**一张按注册表 id 对齐的行表**。

       * 这里把两张表按 id 左右连接成一张，后面 mapRows 就只认这一种形状。

       * 契约外的字段一个都不用（不自创）。

       */
      const snapshotRows = (payload) => {
        const enabledMap = payload?.enabled && typeof payload.enabled === 'object' && !Array.isArray(payload.enabled)
          ? payload.enabled
          : null
        const statusRows = Array.isArray(payload?.status) ? payload.status : []
        if (enabledMap === null && statusRows.length === 0) return []
        const merged = new Map()
        for (const spec of currentSpecs()) merged.set(spec.id, { id: spec.id })
        if (enabledMap !== null) {
          for (const [id, value] of Object.entries(enabledMap)) {
            merged.set(id, { ...(merged.get(id) ?? { id }), enabled: value === true })
          }
        }
        for (const row of statusRows) {
          if (!row || typeof row.id !== 'string') continue
          const next = { ...(merged.get(row.id) ?? { id: row.id }) }
          if (row.mounted !== undefined) next.mounted = row.mounted === true
          if (row.reason !== undefined) next.reason = row.reason
          merged.set(row.id, next)
        }
        return [...merged.values()]
      }

      /**

       * 本窗口是否真的挂上了这个子插件的客户端半边。

       *

       * 直接转发给模块级的 `windowStateSafe`：这两个函数原来是两份逐字同构的副本，

       * 改一处漏一处就会让「面板里的行」和「设置页里的行」说不同的话。现在只有一份实现。

       */
      const windowState = (spec) => windowStateSafe(ctx, spec)

      const refresh = async () => {
        if (disposed) return null
        const g = ++generation
        try { inflight?.abort?.() } catch { /* 旧请求取消失败不影响新请求 */ }
        const controller = typeof AbortController === 'function' ? new AbortController() : null
        inflight = controller
        try {
          // 先取模块端点：GET 一次同时给出「开关表」和「挂载状态」，原来是两条通道。

          const payload = await withDeadline(
            modulesRequest('GET', undefined, controller?.signal),
            REFRESH_TIMEOUT_MS,
            'modules',
          )
          await managed.refresh()
          if (g !== generation || disposed) return null   // 旧响应不许覆盖新操作

          if (!isPlainObject(payload) || !(isPlainObject(payload.enabled) || Array.isArray(payload.status))) {
            throw new Error('modules GET failed: unexpected payload')
          }
          const rows = snapshotRows(payload)
          set({
            ready: true,
            problem: null,
            rows: mapRows(rows),
            store: managed.getSnapshot(),
            confirmedAt: new Date().toISOString(),
            windowId: state.windowId ?? Math.random().toString(36).slice(2, 10),
          })
          return rows
        } catch (error) {
          if (g !== generation || disposed) return null
          // 刷新失败 → 撤销过期可操作态：ready 置回 false，开关不可点（R9）

          // kind 交给界面选文案（控制器不碰 locale）；超时要和「读失败」分开说。

          set({
            ready: false,
            problem: {
              kind: error?.code === 'rpc-timeout' ? 'host-busy' : 'read-failed',
              text: String(error?.message ?? error),
              at: new Date().toISOString(),
            },
          })
          return null
        } finally {
          if (inflight === controller) inflight = null
        }
      }

      const run = async (fn) => {
        if (state.busy || disposed) return null
        set({ busy: true, notice: null })
        // 界面没有进度条也没有转圈：等久了必须给一行字，否则看起来就是死了（实测反馈）。

        const slow = setTimeout(() => {
          if (!disposed) set({ notice: { pending: true, at: new Date().toISOString() } })
        }, RPC_SLOW_MS)
        try {
          return await fn()
        } catch (error) {
          set({ problem: { kind: 'operation-failed', text: String(error?.message ?? error), at: new Date().toISOString() } })
          return null
        } finally {
          clearTimeout(slow)
          if (!disposed) set({ busy: false })
        }
      }

      /**

       * 操作之后的回读。**失败不等于操作没发生** —— 回执已经收到了。

       * 返回 true 表示当前状态确认过；false 表示只能报「未确认」。

       */
      const refreshAfterOperation = async () => {
        const rows = await refresh()
        return rows !== null
      }

      /** 把共用解释器（lib/change-result.js，已内联）的结果裁成 UI 逐项形状。 */
      const pick = (interpreted) => ({
        outcome: interpreted.outcome,
        reason: interpreted.reason,
        saved: interpreted.saved,
        applied: interpreted.applied,
        application: interpreted.application,
        changed: interpreted.changed,
        restartHelps: interpreted.restartHelps,
        code: interpreted.code,
        diagnostic: interpreted.diagnostic,
      })

      /**

       * 走模块端点开/关一项；返回逐项结果（不回读）。

       *

       * 端点只回 `{ ok, id, enabled, applied, reason? }`，没有宿主原生那套

       * `application/changed/error`。这里**只在传输层做一次搬运**，把契约字段原样映射成

       * 共用解释器能读的形状，结论仍旧由 lib/change-result.js 统一给出 —— 不在客户端

       * 另翻一套（那正是第二轮 F2 修掉的坑）：

       *     applied:true                    → application:'applied'  → success

       *     applied:false + ok:false        → application:'failed'   → failure，reason 带端点原文

       *     applied:false + ok 不是 false   → application:'unknown'  → unknown（存疑，不当成功）

       *     applied 缺失 / 不是布尔          → application:'unknown'  → unknown（不当成功）

       * 刻意**没有** restart-required 这一档：模块是 laurel-center 的子插件，重启读的仍是

       * 同一份 modules.json，重启救不了 import 失败的模块 —— 给「重启后生效」就是撒谎。

       */
      const callNative = async (spec, on) => {
        const row = state.rows.find((r) => r.id === spec.id)
        if (!row || row.state !== 'ready') {
          return { id: spec.id, outcome: 'failure', reason: 'unaddressable', saved: false, applied: false, application: 'unknown', changed: false, restartHelps: false, code: row?.state ?? 'missing', diagnostic: null }
        }
        // 现在上下文压缩由源石承接，预设照旧注入宿主原生的 compaction 服务，不再需要拦停某个模块。

        let answer = null
        let transportError = null
        try {
          answer = await withDeadline(
            modulesRequest('POST', { id: spec.id, enabled: on === true }),
            RPC_TIMEOUT_MS,
            'modules',
          )
        } catch (error) {
          // 没等到回执 ≠ 操作失败：宿主可能仍在执行（安装/重载把它占住了）。

          // 如实报「未确认」，并带上 host-busy 让界面说清楚是在等宿主。

          if (error?.code === 'rpc-timeout') {
            return { id: spec.id, ...pick(interpretRpcTimeout({ waitedMs: error.waitedMs })) }
          }
          transportError = String(error?.message ?? error)
        }
        // 端点回执 → 解释器输入（只搬字段，不下结论）。

        // 目标值确认走端点自己回的 enabled：它写完盘才回话，所以 enabled === requested

        // 就等于「目标值确实到位了」（confirmTarget 那一层要的正是这个事实）。

        return { id: spec.id, ...pick(interpretChangeResult(endpointEnvelope(answer), { requested: on === true, transportError })) }
      }

      /**

       * 落一条 notice。**任何一项 partial/unknown 都不许折成 success**（F2 第 1 条）；

       * `hostBusy` 时 outcome 固定 unknown —— 连回执都没拿到，不能编结果。

       */
      const publish = (items, { hostBusy = false, readbackOk = false } = {}) => {
        const summary = summarizeChange(items)
        set({
          notice: {
            hostBusy,
            outcome: hostBusy || !readbackOk ? 'unknown' : summary.outcome,
            items,
            summary,
            readbackOk: hostBusy ? false : readbackOk,
            waitedSeconds: Math.round(RPC_TIMEOUT_MS / 1000),
            at: new Date().toISOString(),
          },
        })
      }

      return {
        getSnapshot: () => state,
        clearNotice: () => set({ notice: null }),
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
        start() {
          disposed = false
          void refresh()
          const disposers = []
          disposers.push(managed.subscribe(value => { if (!disposed && value) set({store:value,rows:mapRows(value.modules)}) }))
          try {
            disposers.push(ctx.remote.$on('plugin-manager/changed', () => { void refresh() }))
            disposers.push(ctx.remote.$on('connection/reset', () => { void refresh() }))
          } catch { /* 事件不可用就只靠手动刷新 */ }
          return () => { for (const d of disposers) { try { d?.() } catch { /* ignore */ } } }
        },
        stop() {
          disposed = true
          generation += 1
          try { inflight?.abort?.() } catch { /* ignore */ }
          inflight = null
          listeners.clear()
        },
        refresh: () => run(refresh),
        storeAction: (action,id,version) => run(async () => { await managed.action(action,id,version);await refresh() }),
        toggle: (id, on) => run(async () => {
          const spec = currentSpecs().find((p) => p.id === id)
          const item = await callNative(spec ?? { id }, on)
          // 宿主被占住时不做回读：读回来也是旧值，还白白把等待时间翻倍。

          if (item.code === 'host-busy') return publish([item], { hostBusy: true })
          publish([item], { readbackOk: await refreshAfterOperation() })
        }),
        bulk: (on, ids) => run(async () => {
          const requested = ids === undefined ? currentSpecs().filter(p => p.installed !== false).map(p => p.id) : Array.isArray(ids) ? ids : []
          const targets = currentSpecs().filter(p => requested.includes(p.id)).filter(p => { const row = state.rows.find(r => r.id === p.id); return row?.state === 'ready' && row.enabled !== (on === true) })
          const items = []
          // 逐项串行调用原生能力：一个失败不影响其余，逐项原因照实回传

          for (const spec of targets) {
            const item = await callNative(spec, on)
            items.push(item)
            // 第一项就没拿到回执 → 宿主被占住了，后面每一项都会一样地等到超时。

            // 不把总等待翻 4 倍；剩下的如实标成「未执行」（既不是失败也不是成功）。

            if (item.code === 'host-busy') {
              for (const rest of targets.slice(items.length)) items.push({ id: rest.id, ...pick(interpretNotAttempted()) })
              break
            }
          }
          if (items.some((i) => i.code === 'host-busy')) return publish(items, { hostBusy: true })
          publish(items, { readbackOk: await refreshAfterOperation() })
        }),
      }
    }

    /**

     * 模块文案：**从注册表派生，不在这里另抄一份**。

     *

     * 面板与宿主原生页（服务端 readPluginMeta）描述的是同一个模块，如果各写一份就会漂：

     * 这两处手抄过一轮，同一模块的面板名称与注册表曾不一致：

     * 用户看到两个名字，而没有任何东西报错。

     *

     * 现在的链条是单向的：包里的 `locale/{zh,en}.json`（宿主读的那份）

     *   → `lib/registry.js` 的 title/desc（逐字相同，由 scripts/module.mjs check 比对）

     *   → 这里用 `plugin.<id>` / `plugin.<id>.desc` 两个键拼出来。

     * 改模块文案因此不必碰这个文件；想让某一处「只改面板」也做不到，这正是要的效果。

     */
    const pluginText = (lang) => SUB_PLUGINS.reduce((dict, p) => {
      dict['plugin.' + p.id] = p.title[lang]
      dict['plugin.' + p.id + '.desc'] = p.desc[lang]
      return dict
    }, {})

    function apply(ctx) {
      const React = require('react')
      const createPortal = (...args) => require('react-dom').createPortal(...args)
      const h = React.createElement
      const managed = createManagedModulesRuntime(ctx)

      ctx.effect(() => ctx.locale.register(NS, {
        zh: {
          ...pluginText('zh'),
          'section.title': 'Laurel 控制中心',
          'page.lede': '整台套件的开关与选项都在这一页。点任意模块进去调整，左上角返回。',
          'intro': '装载机把套件里的插件连同源码装在一个项目里。每个模块的开关和它自己的选项都收在这一页；开关走宿主原生插件管理，改的是 profile 的用户层配置，重启后保持。',
          'options': '选项',
          'optionsHide': '收起选项',
          'optionsEmpty': '这个模块当前没有可调选项（可能还没开启）。',
          'summary': '设置开启 {on}/{total} · 运行确认 {running}/{total} · 需处理 {issues}',
          'enableAll': '一键全部打开',
          'disableAll': '一键全部关闭',
          'refresh': '刷新状态',
          'loading': '正在读取状态…',
          'off': '已关闭',
          'phase.pending': '等待依赖',
          'phase.loading': '启动中',
          'phase.active': '运行中',
          'phase.failed': '启动失败',
          'phase.unloading': '停止中',
          'phase.idle': '未运行',
          'win.loaded': '本窗口已加载',
          'win.notLoaded': '本窗口未加载',
          // 五态的其余三态，措辞必须区分开 —— 「宿主没给读法」不等于「模块没接上」，

          // 更不等于「未确认」；「载入失败」也跟「没发给本页」是两回事。

          'win.failed': '本窗口：载入失败',
          'win.unavailable': '本窗口：宿主未提供模块清单，无法判定',
          'win.error': '本窗口：读取加载状态失败',
          // 兜底：非 ready 的行（loading / missing…）仍会落到这里，正常路径已走不到。

          // 保留是因为界面按「五态之外的任何值」兜底时需要一个键，删掉会让 t() 拿到裸键名。

          'win.unknown': '本窗口：未确认',
          'bundleVersion': '本窗口客户端 v{v}',
          'problemPrefix': '状态读取失败',
          'confirmed': '状态确认于 {time}',
          'notice.success': '已生效。',
          'notice.partial': '配置已保存，宿主尚未应用（重启后生效）。',
          'notice.partialHeader': '部分完成：',
          'notice.failure': '操作未成功：{detail}',
          'notice.unconfirmed': '操作回执已收到，当前状态未确认（读取失败）。',
          // 宿主把**任何非预期异常**都兜底成 operation-error，真实原因只放在 diagnostic 里

          // （上面那行已经把它带出来了）。这一条是「怎么办」—— 实测里它 100% 是同一个原因。

          'notice.operationErrorHint': '宿主在执行这一步时报错了（原因见上面括号）。如果这个模块是刚加进套件的，多半是它还没装进 profile —— 先完全退出 DSH（右下角托盘也退掉），在套件目录跑一次安装事务，再重启。',
          'code.packageMissing': '这个包还没装进 profile —— 先完全退出 DSH，在套件目录跑一次安装事务，再重启',
          'notice.busyWaiting': '宿主可能正忙（正在安装或重载插件），仍在等待回执…',
          'notice.hostBusy': '宿主正忙（可能正在安装或重载插件）：等了 {seconds} 秒仍没有回执，{names}的结果未确认。宿主忙完会自动刷新。',
          'notice.notAttempted': '（{names} 未执行）',
          'problem.hostBusy': '状态读取超时（宿主正忙）',
          'reason.hostBusy': '宿主正忙，结果未确认',
          'reason.notAttempted': '未执行（前一项就没拿到回执）',
          'notice.bulkPartial': '完成，但 {n} 项未成功：{ids}',
          'reason.restartRequired': '配置已保存，宿主尚未应用（重启后生效）',
          'reason.overridden': '配置已保存，但有更高优先级的覆盖压着它；重启不保证生效',
          'reason.reloadFailed': '配置已保存，但宿主重新加载失败，本次没有生效',
          'reason.applicationUnknown': '配置已保存，但宿主的应用结果无法确认',
          'reason.unconfirmed': '结果无法确认',
          'reason.writeFailed': '没有保存成功',
          'reason.cancelled': '被取消',
          'reason.unaddressable': '在插件树里定位不到',
          'missingHint': '{names} 当前在插件树里定位不到（patch 行缺失或重复），开关不会生效。',
          'issue': '需处理',
        },
        en: {
          ...pluginText('en'),
          'section.title': 'Laurel control center',
          'page.lede': 'Every switch and option for the suite lives on this page. Open a module to adjust it; go back with the button top left.',
          'intro': 'The launcher carries the suite\'s plugins (sources included) in one project. Each module\'s switch and its own options live on this page; switches go through the host plugin manager and write the profile user layer, so they survive restarts.',
          'options': 'Options',
          'optionsHide': 'Hide options',
          'optionsEmpty': 'This module has no options right now (it may be off).',
          'summary': '{on}/{total} enabled · {running}/{total} running · {issues} need attention',
          'enableAll': 'Enable all',
          'disableAll': 'Disable all',
          'refresh': 'Refresh',
          'loading': 'Loading…',
          'off': 'off',
          'phase.pending': 'waiting for deps',
          'phase.loading': 'starting',
          'phase.active': 'running',
          'phase.failed': 'failed',
          'phase.unloading': 'stopping',
          'phase.idle': 'not running',
          'win.loaded': 'loaded in this window',
          'win.notLoaded': 'not loaded in this window',
          'win.failed': 'this window: failed to load',
          'win.unavailable': 'this window: host exposes no module roster (undeterminable)',
          'win.error': 'this window: failed to read load state',
          // Fallback only; the five-state path above never reaches it.

          'win.unknown': 'this window: unconfirmed',
          'bundleVersion': 'client bundle v{v}',
          'problemPrefix': 'Cannot read status',
          'confirmed': 'Confirmed at {time}',
          'notice.success': 'Applied.',
          'notice.partial': 'Saved; the host has not applied it yet (takes effect after restart).',
          'notice.partialHeader': 'Partly done:',
          'notice.failure': 'Did not succeed: {detail}',
          'notice.unconfirmed': 'The operation was acknowledged, but the current state is unconfirmed (readback failed).',
          'notice.operationErrorHint': 'The host errored while running this step (reason in the parentheses above). If this module was just added to the suite, it is most likely not installed in the profile yet — quit DSH completely (including the tray icon), run the suite install transaction in the suite directory, then restart.',
          'code.packageMissing': 'this package is not installed in the profile — quit DSH completely, run the suite install transaction, then restart',
          'notice.busyWaiting': 'The host may be busy (installing or reloading a plugin); still waiting…',
          'notice.hostBusy': 'The host is busy (installing or reloading a plugin): no answer after {seconds}s, so the result for {names} is unconfirmed. The panel refreshes once it is done.',
          'notice.notAttempted': '({names} not attempted)',
          'problem.hostBusy': 'Timed out reading status (the host is busy)',
          'reason.hostBusy': 'the host is busy, so the result is unconfirmed',
          'reason.notAttempted': 'not attempted (the previous item got no answer)',
          'notice.bulkPartial': 'Done, but {n} item(s) failed: {ids}',
          'reason.restartRequired': 'saved; the host has not applied it yet (takes effect after restart)',
          'reason.overridden': 'saved, but a higher-priority override is in force; a restart does not guarantee it',
          'reason.reloadFailed': 'saved, but the host reload failed, so it is not in effect',
          'reason.applicationUnknown': 'saved, but the host\'s application result cannot be confirmed',
          'reason.unconfirmed': 'the result cannot be confirmed',
          'reason.writeFailed': 'not saved',
          'reason.cancelled': 'cancelled',
          'reason.unaddressable': 'not locatable in the plugin tree',
          'missingHint': '{names} cannot be located in the plugin tree (missing or duplicated patch rows); toggling will not work.',
          'issue': 'needs attention',
        },
      }), NS + ': dictionaries')

      const t = ctx.locale.bind(NS)

      // The footer and settings launcher open this registered main panel by key.

      const PANEL_ID = 'laurel-center'
      const openPanel = () => {
        try {
          // Soft services may arrive after this plugin starts, or be replaced.

          const layout = ctx.get?.('layout')
          if (typeof layout?.selectPanel !== 'function') return false
          layout.selectPanel(PANEL_ID)
          return true
        } catch { return false }
      }

      const workbench = createWorkbenchRuntime({ ctx })
      ctx.effect(() => workbench.start(), 'laurel-center.workbench')
      const experience = createLaurelExperience({ ctx, workbench, controllerFactory: () => createController(ctx) })
      workbench.experience = experience
      ctx.effect(() => experience.start(), 'laurel-center.settings')
      const views = createControlCenterUI({
        workbench, createPortal,
        React, ctx, t,
        controllerFactory: () => createController(ctx),
        windowState: windowStateSafe,
        phaseKey: row => PHASE_KEY[row.fiberPhase] ?? 'phase.idle',
        formatNotice,
        openPanel,
      })
      const StoreView = createModuleStoreView(React,managed)
      const NativeModuleManager = createNativeModuleManager(React, managed, {
        controllerFactory: () => createController(ctx), t, Launcher: views.SettingsLauncher,
      })
      let pendingStoreOpen = false, showStore = null
      const openStore = () => {
        pendingStoreOpen = true
        if (!openPanel()) { pendingStoreOpen = false; return false }
        showStore?.()
        return true
      }
      function StorePanel(props) {
        const [value,setValue] = React.useState(managed.getSnapshot()), dialog = React.useRef(null)
        React.useEffect(()=>managed.subscribe(setValue),[])
        const open=()=>{
          if (!dialog.current?.isConnected) return
          if (!dialog.current.open) dialog.current.showModal()
          pendingStoreOpen = false
        }
        React.useEffect(()=>{
          showStore = open
          if (pendingStoreOpen) open()
          return()=>{ if (showStore === open) showStore = null }
        },[])
        return h('div',{style:{display:'flex',flexDirection:'column',flex:1,minHeight:0,minWidth:0,height:'100%'}},
          h('div',{'data-laurel-store-banner':'',style:{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,padding:'8px 16px',fontSize:12,color:'var(--lx-text, inherit)',background:'var(--lx-side, transparent)',borderBottom:'1px solid var(--lx-line, currentColor)'}},h('span',{role:'status'},value?.center?.restartRequired||value?.job?.phase==='restart-required'?'控制中心已更新 · 请重启 DSH':value?.updates?'发现 '+value.updates+' 项更新':value?.error?'检查更新暂不可用':value?.checkedAt?'官方模块目录已检查':'正在检查模块更新…'),h('button',{'data-open-module-store':'',type:'button',onClick:open,style:{background:'transparent',color:'inherit',border:'1px solid currentColor',padding:'5px 12px',font:'inherit'}},'模块商店与更新'+(value?.updates?' · '+value.updates:''))),
          h(views.Panel,props),h('dialog',{ref:dialog,'aria-label':'Laurel 模块商店与更新',style:{width:'min(780px,94vw)',maxHeight:'88vh',padding:0,border:'1px solid var(--lx-line, currentColor)',color:'var(--lx-text, inherit)',background:'var(--lx-bg, Canvas)'}},h('form',{method:'dialog',style:{display:'flex',justifyContent:'flex-end',padding:8}},h('button',{type:'submit',style:{color:'inherit',background:'transparent',font:'inherit',border:'1px solid currentColor',padding:'4px 12px'}},'关闭')),h(StoreView)))
      }
      ctx.effect(()=>{
        window.addEventListener('laurel:open-module-store',openStore)
        return () => {
          window.removeEventListener('laurel:open-module-store', openStore)
          pendingStoreOpen = false
          showStore = null
        }
      },'laurel-center.module-store')
      ctx.effect(() => {
        if (typeof document === 'undefined') return
        const style = document.createElement('style')
        style.dataset.laurelControlCenterStyle = ''
        style.textContent = CONTROL_CENTER_CSS
        document.head.appendChild(style)
        return () => { views.dispose(); style.remove() }
      }, 'laurel-center.styles')
      // ── 整页面板 ──────────────────────────────────────────────────────────

      // 2026-10-21：从 shell.overlay 浮动窗改成 main 面板 —— 与插件市场用的是同一套

      // 公开契约（`main` 的 keyed 注册，由底部 Laurel 入口打开）。

      // 页面尺寸由宿主布局网格决定，所以窗口怎么拉伸页面就怎么变，插件不再自己维护几何。

      //

      // `layout` 服务取的是**软依赖**：宿主没提供时入口禁用，而不是让整条 fiber 挂住。

      // 注意它不能进文件顶部的 `inject` 硬依赖名单 —— 那会让缺 layout 的宿主整片 web boot 失败。

      // 只有本插件声明的聚合插槽能渲染它（SlotCore「声明即独占渲染权」）。

      ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: PANEL_ID,
        children: { [MODULE_SLOT]: { kind: 'list', scope: 'root' } },
      }, StorePanel)), 'laurel-center.panel')
      // The private footer owns the sidebar shortcut. Keep the main registration

      // for layout.selectPanel(), without a second row in sidebar.panellist.

      // 卸载时如果正停在本页，回到会话页，别把用户留在一个已经没主的 key 上。

      ctx.effect(() => () => {
        try {
          const layout = ctx.get?.('layout')
          if (layout?.panelInfo?.getSnapshot?.().activePanelId === PANEL_ID) layout.selectPanel(null)
        } catch { /* 宿主已经松开了这个服务，无事可做。 */ }
      }, 'laurel-center.panel-exit')
      registerSettingsSection(ctx, {
        id: 'laurel-center', order: 15, label: () => 'Laurel',
        component: NativeModuleManager, slots: ctx.slots, slot: 'settings.section',
      })
    }

    /**

     * 把各种「模块清单」形状归一成一个 id 数组；认不出来就返回 null。

     * 只做形状判断，不调用任何会写状态的方法。

     */
    function rosterIds(value) {
      if (!value || typeof value !== 'object') return null
      const rows = Array.isArray(value) ? value : (Array.isArray(value.modules) ? value.modules : (Array.isArray(value.entries) ? value.entries : null))
      if (!rows) return null
      const ids = []
      for (const row of rows) {
        if (typeof row === 'string') ids.push(row)
        else if (row && typeof row === 'object' && typeof row.id === 'string') ids.push(row.id)
      }
      return ids
    }

    /**

     * 本窗口加载状态 —— **五态**，每个状态对应一句实话：

     *

     *   'loaded'       本窗口的模块清单里有这个 clientId，且没有载入失败记录

     *   'failed'       清单里有它，但载入失败（ClientEntries 的 failures 里有这个 id）

     *   'not-loaded'   读得到清单，但里面没有它（宿主没把它发给本页）

     *   'unavailable'  **读不到任何清单** —— 宿主既没暴露 `modules` 服务，页面也没有

     *                  `__DSH_BOOT__`。这是「无法判定」，功能可能是好的，只是没给读法。

     *   'error'        有清单入口，但读的过程抛了 / 结构认不出来

     *

     * ── 真实 API（2026-10-20 在真宿主 + 真 Chromium 里实测，别再猜）────────────────

     * 旧实现读 `ctx.get('modules').graph()`。**`graph()` 根本不存在**，所以每一行都

     * 落进 'error'，界面显示「本窗口：读取加载状态失败」。实测到的真实形状：

     *

     *   ctx.get('modules')  →  ClientModuleSystem

     *      .manifest.modules   →  [{ id, rev, inject, external }]   ← 宿主发给本页的清单

     *      .entries            →  ClientEntries

     *         .state.getSnapshot()  →  { syncing, failures: [{ id, ... }] }

     *   window.__DSH_BOOT__  →  { rev, release, entries, batches }

     *      .entries            →  [{ id, url, rev, inject }]        ← 本页启动清单（77 条）

     *   __ModuleLoader__ → { mode:'live', pendingQueue:[] }

     *

     * 清单在 `modules` 服务上优先读；服务缺失时退回页面自己的 `__DSH_BOOT__`。

     * 两者都没有才是 'unavailable'，绝不把「没给读法」说成「读失败」。

     */
    function windowStateSafe(ctx, spec) {
      const managed = managedRuntimes.get(ctx)
      if (managed?.getSnapshot()) return managed.clientState(spec?.id)
      const clientId = spec && spec.clientId
      if (typeof clientId !== 'string' || clientId === '') return 'unavailable'

      let mods = null
      let modsThrew = false
      try {
        mods = ctx.get?.('modules') ?? null
      } catch { modsThrew = true }

      // 优先：宿主暴露的 modules 服务

      if (mods) {
        let ids = null
        try { ids = rosterIds(mods.manifest) } catch { return 'error' }
        if (ids) {
          try {
            let failed = false
            const failures = mods.entries?.state?.getSnapshot?.()?.failures
            if (Array.isArray(failures)) failed = failures.some((f) => f && f.id === clientId)
            if (failed) return 'failed'
          } catch { /* failures 读不到不影响清单结论，按已加载处理 */ }
          return ids.includes(clientId) ? 'loaded' : 'not-loaded'
        }
      }

      // 退回：页面启动清单

      let boot = null
      let bootThrew = false
      try { boot = typeof window === 'undefined' ? null : (window.__DSH_BOOT__ ?? null) } catch { bootThrew = true }
      if (boot) {
        let ids = null
        try { ids = rosterIds(boot) } catch { return 'error' }
        if (ids) return ids.includes(clientId) ? 'loaded' : 'not-loaded'
      }

      // 有清单入口但认不出结构（或读取本身抛了）→ 读失败；

      // 两条入口都根本不存在 → 宿主没给读法，也就是无法判定。

      return (mods || modsThrew || boot || bootThrew) ? 'error' : 'unavailable'
    }


    module.exports.apply = apply
    if (typeof inject !== 'undefined') module.exports.inject = inject
    return module.exports
  },
})
