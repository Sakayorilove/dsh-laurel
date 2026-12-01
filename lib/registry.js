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
export const SUB_PLUGINS = [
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
export const RETIRED_DIRS = new Set(['dsh-forge', 'dsh-strata']);
export const UNRELATED_DIRS = new Set(['dsh-tool-batch']);

// Shared libraries do not appear in the module directory.
export const SHARED_LIB_DIRS = new Set();

/** 按 id 取一条。 */
export function subPlugin(id) {
  return SUB_PLUGINS.find((p) => p.id === id) ?? null;
}

/** 全部 id。 */
export const SUB_IDS = SUB_PLUGINS.map((p) => p.id);

/** 首次加载时的默认开关表。 */
export function defaultEnabled() {
  return Object.fromEntries(SUB_PLUGINS.map((p) => [p.id, p.defaultOn]));
}

/** 把任意输入规整成完整、布尔化的开关表。 */
export function normalizeEnabled(input) {
  const out = defaultEnabled();
  if (input && typeof input === 'object') {
    for (const p of SUB_PLUGINS) {
      if (typeof input[p.id] === 'boolean') out[p.id] = input[p.id];
    }
  }
  return out;
}
