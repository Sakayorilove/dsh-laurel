/**
 * Built-in presets: five task families x two model families.
 *
 * A preset is not "a style the user picks". It is the rendering skeleton a
 * *reconstruction* uses when the user explicitly asks for one, plus the guide
 * that tells the rewriting model how the target model wants to be addressed.
 * Day to day the user works from the cards and the diagnosis; presets exist so
 * "just fix the whole thing" still has a model-specific shape.
 *
 * Content rules encoded here come from two sources, both cited in
 * RESEARCH-v0.4.md:
 *  - 1017: needs explicit boundaries, a stop condition, file-level delivery and
 *    a self-check list; a written format rule beats an example (4/4 vs 0/4 in
 *    the community A/B).
 *  - GPT-6.2 Sol: already terse, so never "be concise"; stops to ask, so it
 *    needs an authorization boundary with four stop reasons; writes lean code,
 *    so ask for reuse instead of abstraction; frontend wants imagery and
 *    typography named and decorative filler banned.
 */

import { normalizeTemplate } from './templates.js'

export const PRESET_TASKS = ['plugin', 'engineering', 'discuss', 'ui', 'delivery']

/** @type {Record<string, { name: string, guide: string, render: string, antiPatterns: string[] }>} */
const englishFrames = {
  preset_1017_plugin: {
    name: '1017 · Plugin Contract',
    guide: [
      'Target model: DeepSeek-V4.1-Flash-1017 (writing a DSH plugin).',
      '1. Open with the deliverable shape, the target profile, and the visible symptom after restart.',
      '2. Lift the identity contract into top-level bullets: package name = loader row name = client id, platform:"web", exports["./client"].',
      '3. End with two verifications: cold install into a fresh profile, and the browser actually receiving the client bundle.',
      '4. If a host API is uncertain, keep the user wording and flag it; never rename a field for them.',
    ].join('\n'),
    render: [
      'Deliverable: one npm package <name> (bundle form) installed into <profile>; after restart <visible symptom>.',
      '',
      'Contract (copy, do not invent):',
      '1. package name = loader row name = client id',
      '2. client declares platform:"web" and exports["./client"]',
      '3. register only conversation.input.left, never reuse a built-in id',
      '4. any failure must fail open',
      '5. never write to the system prompt',
      '',
      'Scope: add this package directory only; do not touch the host or other plugins.',
      'Order: list files and their jobs first, then write code. No omitted files, no pseudocode.',
      '',
      'Self-check before finishing: <command> green; cold install shows <symptom>; the boot-wire URL returns 200.',
      'Close with three lines: changed / verified (command + output) / not verified.',
    ].join('\n'),
    antiPatterns: [
      'Do not bury the identity contract inside prose.',
      'Do not claim done without a cold-install run.',
    ],
  },
  preset_1017_engineering: {
    name: '1017 · Engineering Loop',
    guide: [
      'Target model: DeepSeek-V4.1-Flash-1017 (engineering changes).',
      '1. Put the target scope and an explicit do-not-touch list at the top.',
      '2. Lift negative constraints and tool/permission rules into top-level bullets.',
      '3. Turn "fix it" into a runnable finish line (command + observable output), and require a three-line close-out.',
      '4. Never invent a constraint the user did not state; if the boundary is unstated, leave it open and flag it. Never silently rename a suspicious proper noun.',
    ].join('\n'),
    render: [
      'Goal & scope: <what to change, and what must not change>',
      '',
      'Hard constraints (top-level, one per line):',
      '- <preserved APIs, constants, layouts, forbidden approaches>',
      '',
      'Finish line:',
      '- <exact command> must pass with <observable output> before this counts as done',
      '- Close with: changed / verified (command + result) / not verified',
    ].join('\n'),
    antiPatterns: [
      'Do not bury a do-not-touch rule inside a paragraph.',
      'Do not end at 90% without a runnable check.',
    ],
  },
  preset_1017_discuss: {
    name: '1017 · Think First',
    guide: [
      'Target model: DeepSeek-V4.1-Flash-1017 (discussion, not execution).',
      '1. State in the first line that this round produces no code, no files and no plan document.',
      '2. Ask for: a restatement of the goal, three directions with their costs, and the two open questions.',
      '3. End with exactly one question. Do not turn the discussion into a report with a summary section.',
    ].join('\n'),
    render: [
      'This round: no code, no files, no plan document -- we are only talking.',
      '',
      'Topic: <one sentence>',
      '',
      'Answer in this order, nothing extra:',
      '1. What you think the goal is (max 3 lines; correct me first if it differs)',
      '2. Three directions, each with its biggest cost (3 lines each)',
      '3. Two things I have not decided yet, each with one question I must answer',
      '',
      'End the turn with exactly one question.',
    ].join('\n'),
    antiPatterns: [
      'Do not produce a document or a step-by-step implementation plan.',
      'Do not answer with a single "best practice".',
    ],
  },
  preset_1017_ui: {
    name: '1017 · Generative Wish',
    guide: [
      'Target model: DeepSeek-V4.1-Flash-1017 (single-file HTML, Three.js, SVG, interactive prototypes).',
      '1. First line: deliverable form and runtime, with a pinned dependency version.',
      '2. Define the skeleton (bars, split ratios, fixed panel widths) before any visual detail; the main visual must not overlap the panel.',
      '3. Then look and motion, then controls and numeric rules with explicit limits.',
      '4. Close the usual failure modes up front: procedural assets only, zero console errors, no horizontal overflow at 375px, complete code.',
      '5. Do not wrap a visual wish in engineering-document boilerplate.',
    ].join('\n'),
    render: [
      'Deliverable: single index.html, openable by double click, zero build; the only external dependency is <lib@version>.',
      '',
      'Skeleton first: <top bar height / main split ratio / panel width>; the visual canvas must not overlap the panel.',
      '',
      'Look & motion: <palette, typography, material, motion loop>',
      'Controls & numbers: <inputs, limits, element counts, durations>',
      '',
      'Technical: assets are procedural or inline; check zero console errors and every control; output complete code.',
    ].join('\n'),
    antiPatterns: [
      'Do not add heavy engineering review sections to a visual task.',
      'Do not leave asset loading ambiguous for an offline single-file demo.',
    ],
  },
  preset_1017_delivery: {
    name: '1017 · Self-Contained Delivery',
    guide: [
      'Target model: DeepSeek-V4.1-Flash-1017 (reports, memos, external prose).',
      '1. Name the reader and the register in the first line.',
      '2. Require the final text to stand on its own, with verified facts separated from inferences.',
    ].join('\n'),
    render: [
      'Reader & form: <who reads this, in what shape>',
      '',
      'Voice: <what must be preserved, how formal>',
      '',
      'Delivery standard: readable without the intermediate process; no internal shorthand; facts and inferences separated.',
    ].join('\n'),
    antiPatterns: ['Do not turn an external message into engineering bullets.'],
  },
  preset_sol_plugin: {
    name: 'Sol · Plugin, Lean',
    guide: [
      'Target model: GPT-6.2 Sol (writing a DSH plugin).',
      '1. Four sentences, no more: goal, existing skeleton to reuse, boundaries, definition of done.',
      '2. Grant autonomy explicitly: reading, writing, testing and cold-install verification proceed without asking; stop only for destructive actions, edits to some other package, or a product decision.',
      '3. Done = the button appears after a cold install and the draft is written back, tests green.',
      '4. Never add "be concise" or "think step by step"; it already writes tersely.',
    ].join('\n'),
    render: [
      'Goal: add a DSH plugin so that <X> works; install into <profile>, effective after restart.',
      '',
      'Reuse the existing plugin skeleton in this repo (bundle + patch + locale + icon), and existing storageDomain / slot registration patterns. No new abstraction for one-off logic.',
      '',
      'Boundaries: add the package directory only; do not touch the host or other plugins; control-plane failures must not block sending.',
      '',
      'Autonomy: reading, writing, tests and cold install are yours to finish; list assumptions in one line. Stop only for destructive actions, other packages, or a product call I must make.',
      '',
      'Done = <visible symptom after cold install> and tests green; paste the npm pack and cold-install output.',
    ].join('\n'),
    antiPatterns: [
      'Do not add length or "think step by step" instructions.',
      'Do not ask permission for reversible work.',
    ],
  },
  preset_sol_engineering: {
    name: 'Sol · Lean Outcome-First',
    guide: [
      'Target model: GPT-6.2 Sol (coding, refactoring, multi-step agent work).',
      '1. Lean and outcome-first: goal, conventions, autonomy boundary, definition of done. Remove filler scaffolding.',
      '2. Ask for reuse of existing classes/methods/APIs and forbid unnecessary abstractions.',
      '3. New tests only when requested, required by the repo, or needed for a specific regression.',
      '4. Do not add CoT instructions, length instructions, or micro-steps.',
    ].join('\n'),
    render: [
      'Goal: <the end state, one line>.',
      '',
      'Conventions: reuse <existing helpers>; keep <caller contracts>; no new abstraction; no extra tests unless the regression needs one.',
      '',
      'Autonomy: finish reversible edits and checks yourself, list assumptions at the end; stop only for scope changes, a real blocker, a decision I must make, or an irreversible action.',
      '',
      'Done = <smallest verification> passes; say what changed.',
    ].join('\n'),
    antiPatterns: [
      'Do not add redundant CoT or "be brief" meta-instructions.',
      'Do not prescribe micro-steps when the outcome and invariants suffice.',
    ],
  },
  preset_sol_discuss: {
    name: 'Sol · Decision Talk',
    guide: [
      'Target model: GPT-6.2 Sol (discussion).',
      '1. Say "do not execute yet, we are only talking" -- otherwise it proposes a next step and waits.',
      '2. Ask for judgement, not a plan: where this dies, what it costs, what is cheaper.',
      '3. One decision per turn; no step-by-step plan; no "shall I continue".',
    ].join('\n'),
    render: [
      'Do not execute yet -- we are only talking. My idea: <...>.',
      '',
      'I want judgement, not a plan: where this most likely fails, what it costs, and whether there is a cheaper route.',
      '',
      'Do not ask whether to continue, and do not end with a step-by-step plan. One decision per turn.',
      'Ask at most one question if you need context.',
    ].join('\n'),
    antiPatterns: ['Do not offer to start implementing.', 'Do not produce a multi-phase plan.'],
  },
  preset_sol_ui: {
    name: 'Sol · Frontend Craft',
    guide: [
      'Target model: GPT-6.2 Sol (web UI, landing pages, themes, Three.js).',
      '1. Name the imagery and the typography directly; realistic images by default, SVG only when asked.',
      '2. When replicating an existing screen, freeze region order and size relationships.',
      '3. Ban decorative numbering, filler badges and helper text that repeats the interface.',
      '4. Verify render errors, theme contrast and narrow-viewport overflow.',
    ].join('\n'),
    render: [
      'Deliverable & stack: <page/component + how it opens>.',
      '',
      'Imagery & typography: main visual is a realistic image (generated or sourced, not an SVG illustration); headings <font>, body <font>; accent <colour>.',
      '',
      'Layout: replicate <existing screen> 1:1 -- region order and size relationships unchanged.',
      '',
      'Copy: only labels a real user needs; no decorative numbering, filler badges or repeated explanations.',
      '',
      'Done = opens in a browser, theme toggle works, no console errors; check contrast and narrow-viewport overlap and say so.',
    ].join('\n'),
    antiPatterns: [
      'Do not invent layout changes when a 1:1 replication was asked for.',
      'Do not put decorative filler text inside the interface.',
    ],
  },
  preset_sol_delivery: {
    name: 'Sol · Self-Contained Prose',
    guide: [
      'Target model: GPT-6.2 Sol (reports, emails, external messaging).',
      '1. Name the audience and fill in the background that audience lacks.',
      '2. When editing, preserve the author meaning and phrasing.',
      '3. The final text must stand on its own; keep verified facts and inferences separate.',
    ].join('\n'),
    render: [
      'Audience & form: <who reads this, in what shape>.',
      '',
      'Key points first; add the background this reader lacks; keep my wording where I made a judgement.',
      '',
      'Standalone: no internal shorthand; verified facts and inferences separated.',
    ].join('\n'),
    antiPatterns: ['Do not flatten a human message into terse engineering bullets.'],
  },
}

/** @type {any[]} */
export const RAW_BUILTINS = [
  // ── 1017 ──────────────────────────────────────────────────────────────────
  {
    id: 'preset_1017_plugin',
    name: '1017 · 插件工程',
    version: 2,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'deepseek-v4.1-flash-1017',
    taskKind: 'plugin',
    match: { anyOf: [['插件', 'plugin', 'cordis', 'loader'], ['冷装', 'slot', 'bundle', '补丁', 'profile']], minScore: 1 },
    slots: [],
    cards: ['pl_deliverable', 'pl_contract', 'pl_scope', 'pl_read_first', 'pl_failopen', 'pl_client_slot', 'pl_storage', 'pl_no_system', 'pl_cold', 'pl_wire', 'pl_report3', 'pl_limits'],
    guide: [
      '目标执行模型是 DeepSeek-V4.1-Flash-1017（写 DSH 插件）。',
      '1. 第一行写清「交付形态 + 装到哪个 profile + 重启后什么现象」。',
      '2. 把三处身份契约（包名 / loader 行 / client 注册 id）、platform:"web"、exports["./client"] 作为硬约束逐条置顶，不要埋在段落里。',
      '3. 结尾必须给两步验证：冷装进全新 profile，以及浏览器真收到 client 代码；并要三行交代（改了什么 / 怎么验 / 没验到什么）。',
      '4. 宿主 API 不确定时保留原话并列入疑点，不要替用户改字段名；猜错的症状是「装上但激活失败」。',
    ].join('\n'),
    render: [
      '交付：一个 npm 包 <包名>（bundle 形态），装进 <profile>，重启后 <可见现象>。',
      '',
      '必须先满足的契约（照抄，不要自创）：',
      '1. package name = loader 行 name = client 注册 id，三处一致',
      '2. client 声明 platform:"web"，且 exports["./client"] 存在',
      '3. 只往 conversation.input.left 注册，id 不复用内置',
      '4. 任何故障必须放行发送（fail-open）',
      '5. 不写 system prompt',
      '',
      '改动范围：只新增插件包目录；不要动宿主 @deepseek-ai/* 和其他插件。',
      '交付顺序：先列文件清单与每个文件的职责，再写代码；不要省略文件，不要用伪代码。',
      '',
      '完成前自检：',
      '- <命令> 全绿',
      '- 冷装进全新 profile 后 <可见现象>',
      '- boot wire 里本插件那条 url 返回 200',
      '',
      '收尾三行：改了什么 / 怎么验的（命令+输出）/ 没验到什么。',
    ].join('\n'),
    antiPatterns: [
      '不要把三处 id 一致性写在长段中间。',
      '不要在没有冷装的情况下宣称完成。',
    ],
    policy: { strength: 'rewrite', askAtMost: 2, neverInvent: true },
  },
  {
    id: 'preset_1017_engineering',
    name: '1017 · 工程闭环',
    version: 2,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'deepseek-v4.1-flash-1017',
    taskKind: 'engineering',
    match: {
      anyOf: [
        ['bug', '报错', '出错', '崩溃', '异常', '修一下', '修复', '排查', '重构', '回归', 'fix', 'debug', 'diagnose', 'refactor', 'regression'],
        ['接口', '函数', '配置', '测试', '构建', '类型检查', 'test', 'build', 'lint', 'config', 'api'],
      ],
      minScore: 1,
    },
    slots: [],
    cards: ['eng_goal', 'eng_donottouch', 'eng_repro', 'eng_stop', 'eng_reuse', 'eng_neg', 'eng_tests', 'eng_verify', 'eng_report3', 'eng_bounded', 'eng_assume'],
    guide: [
      '目标执行模型是 DeepSeek-V4.1-Flash-1017（工程改动类）。',
      '1. 把「修改目标与范围」和「明确不动的部分」放在最前面单列。',
      '2. 将隐含在口语里的负向约束、禁用手段、工具/权限要求提炼成置顶硬约束。',
      '3. 把「修好/调对/看看」改写成可执行终点线（具体命令与可观察输出），并要求结尾三行交代；防止 1017 干到 90% 后空转或无验证宣称完成。',
      '4. 原话没说不许动什么时，宁可留空并列疑点，也不要替用户编约束；疑似错字原样保留并提示核对。',
    ].join('\n'),
    render: [
      '目标与范围：<改什么文件/模块，以及明确不动什么>',
      '',
      '硬性前置约束（逐条，置顶）：',
      '- <不能动的既有逻辑、禁用方案、指定工具>',
      '',
      '终点线：',
      '- 跑通 <具体命令> 且 <可观察输出> 之前不算完成',
      '- 收尾三行：改了什么 / 怎么验的（命令+结果）/ 没验到什么',
    ].join('\n'),
    antiPatterns: [
      '不要把「不许动布局/保留某常量」埋在长段中间。',
      '不要替用户编造他没说过的约束。',
      '不要擅自修改可疑专有名词，放到疑点里提醒。',
    ],
    policy: { strength: 'rewrite', askAtMost: 2, neverInvent: true },
  },
  {
    id: 'preset_1017_discuss',
    name: '1017 · 先想后做',
    version: 1,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'deepseek-v4.1-flash-1017',
    taskKind: 'discuss',
    match: { anyOf: [['聊', '想法', '思路', '纠结', '要不要', '怎么看', '权衡', '判断'], ['方案', '方向', '选型', 'brainstorm']], minScore: 1 },
    slots: [],
    cards: ['dis_no_exec', 'dis_focus', 'dis_context', 'dis_shape', 'dis_three', 'dis_judgement', 'dis_unknown', 'dis_one_question', 'dis_no_doc', 'dis_decision', 'dis_park'],
    guide: [
      '目标执行模型是 DeepSeek-V4.1-Flash-1017（讨论，不是执行）。',
      '1. 第一行必须声明这一轮不写代码、不建文件、不输出方案文档。',
      '2. 要求它按固定顺序回：先复述理解，再给三个方向与各自代价，最后指出两个待定点。',
      '3. 结尾限定只问一个问题；不要把它改写成报告或带总结章节的文档。',
    ].join('\n'),
    render: [
      '这一轮不要写代码、不要建文件、不要输出方案文档，我们只是在聊。',
      '',
      '要聊的是：<一句话>',
      '',
      '按这个顺序回，不要多写：',
      '1. 你理解的目标（3 行内；我表达的和你理解的不一致，先指出来）',
      '2. 三个方向 + 各自最大的代价（各 3 行）',
      '3. 我还没想清楚的两点，各配一个必须由我回答的问题',
      '',
      '这一轮结束时只问我一个问题。',
    ].join('\n'),
    antiPatterns: [
      '不要输出方案文档或分步实施计划。',
      '不要只给一个「最佳实践」。',
    ],
    policy: { strength: 'rewrite', askAtMost: 1, neverInvent: true },
  },
  {
    id: 'preset_1017_ui',
    name: '1017 · 许愿创意',
    version: 2,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'deepseek-v4.1-flash-1017',
    taskKind: 'ui',
    match: {
      anyOf: [
        ['three.js', 'threejs', 'webgl', 'canvas', 'svg', '3d', '单文件', 'index.html', 'html', '小游戏', '动画', '动效', '粒子', 'shader'],
        ['界面', '页面', '主题', '样式', '布局', '视觉', '前端', 'ui', 'css'],
      ],
      minScore: 1,
    },
    slots: [],
    cards: ['ui_deliverable', 'ui_stack', 'ui_skeleton', 'ui_1to1', 'ui_visual', 'ui_copy', 'ui_assets', 'ui_numbers', 'ui_render', 'ui_responsive', 'ui_contrast', 'ui_only_change'],
    guide: [
      '目标执行模型是 DeepSeek-V4.1-Flash-1017（单文件 HTML / Three.js / SVG / 交互原型）。',
      '1. 第一行锁死交付形态与运行环境，外部依赖写明确切版本。',
      '2. 先骨架（区域、分栏比例、面板宽度、不许重叠），再视觉（配色/字体/材质/动效），最后数值规则与上下限。',
      '3. 前置堵死翻车点：素材程序化生成、控制台零报错、375px 不横向溢出、输出完整代码不截断。',
      '4. 不要塞工程文档八股；保留它的视觉发挥空间。',
    ].join('\n'),
    render: [
      '交付：单个 index.html，双击可直接打开，零构建；唯一外部依赖 <库@版本>。',
      '',
      '先定骨架：<顶栏高度 / 主区分栏比例 / 面板宽度>；主视觉不许和面板重叠。',
      '',
      '外观与运动：<配色、字体、材质、动效或自动巡游>',
      '交互与数值：<输入、缩放下限、元素数量、时长>',
      '',
      '技术约束：素材程序化或内联，不引失效外链；完成前自检控制台零报错与交互可用；输出完整代码不省略。',
    ].join('\n'),
    antiPatterns: [
      '不要给视觉任务强加工程文档章节。',
      '不要漏掉单文件离线可运行和输出不截断。',
    ],
    policy: { strength: 'rewrite', askAtMost: 2, neverInvent: true },
  },
  {
    id: 'preset_1017_delivery',
    name: '1017 · 自足交付',
    version: 2,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'deepseek-v4.1-flash-1017',
    taskKind: 'delivery',
    match: { anyOf: [['邮件', '公告', '汇报', '报告', '方案书', '润色', '发给', '写给', '对外', '文章'], ['总结', '说明', '备忘录', 'email', 'memo', 'report']], minScore: 1 },
    slots: [],
    cards: [],
    guide: [
      '目标执行模型是 DeepSeek-V4.1-Flash-1017（报告、备忘、对外文本）。',
      '1. 第一行写清读者与体裁。',
      '2. 要求成稿脱离中间过程独立可读，事实与推断分开。',
      '3. 写完正文就停：不要加附录，不要加总结章节，不要问「需要我调整吗」。',
    ].join('\n'),
    render: [
      '读者与体裁：<谁看、什么格式>',
      '',
      '语体：<必须保留的原意、语气分寸>',
      '',
      '交付标准：脱离中间过程也能读懂；不用过程缩写；事实与推断分层。',
    ].join('\n'),
    antiPatterns: ['不要把对外说明改写成机械的工程条目。'],
    policy: { strength: 'rewrite', askAtMost: 1, neverInvent: true },
  },

  // ── GPT-6.2 Sol ───────────────────────────────────────────────────────────
  {
    id: 'preset_sol_plugin',
    name: 'Sol · 插件工程（精简）',
    version: 1,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'gpt-6.2-sol',
    taskKind: 'plugin',
    match: { anyOf: [['插件', 'plugin', 'cordis', 'loader'], ['冷装', 'slot', 'bundle', '补丁', 'profile']], minScore: 1 },
    slots: [],
    cards: ['pl_deliverable', 'pl_contract', 'pl_scope', 'pl_read_first', 'pl_failopen', 'pl_client_slot', 'pl_storage', 'pl_no_system', 'pl_cold', 'pl_wire', 'pl_report3', 'pl_limits'],
    guide: [
      '目标执行模型是 GPT-6.2 Sol（写 DSH 插件）。',
      '1. 四句话说清：目标、沿用哪套现有骨架、边界、完成定义。不要堆小标题。',
      '2. 明确授权：读文件、写代码、跑测试、冷装验证都直接做完；只在删数据、改别人包、需要产品取舍时停。',
      '3. 完成定义写成「冷装后可见现象 + 单测全绿」。',
      '4. 不要加「请简洁」「请分步思考」；它默认就短，也不缺思考链。',
    ].join('\n'),
    render: [
      '目标：在 DSH 里加一个插件，让 <X> 可用；装到 <profile>，重启后生效。',
      '',
      '沿用本仓库现有插件骨架（bundle + patch + locale + icon），复用已有 storageDomain 与 slots 注册写法；不要为一次性逻辑加 helper。',
      '',
      '边界：只新增包目录，不动宿主与其他插件；控制面不可用时必须放行发送。',
      '',
      '自主推进：读文件、写代码、跑测试、冷装验证都直接做完，假设在末尾列一行；只有要删数据、改别人的包、或要我定产品取舍时才停。',
      '',
      '完成 = 冷装后 <可见现象> + 单测全绿；把 npm pack 与冷装输出贴给我。',
    ].join('\n'),
    antiPatterns: [
      '不要加长度指令或分步思考指令。',
      '不要为可逆操作征求许可。',
    ],
    policy: { strength: 'rewrite', askAtMost: 1, neverInvent: true },
  },
  {
    id: 'preset_sol_engineering',
    name: 'Sol · 结果优先工程',
    version: 3,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'gpt-6.2-sol',
    taskKind: 'engineering',
    match: {
      anyOf: [
        ['bug', '报错', '出错', '修复', '排查', '重构', '迁移', 'fix', 'debug', 'refactor', 'migrate'],
        ['接口', '函数', '配置', '测试', '构建', 'test', 'build', 'api', 'config'],
      ],
      minScore: 1,
    },
    slots: [],
    cards: ['eng_goal', 'eng_donottouch', 'eng_repro', 'eng_stop', 'eng_reuse', 'eng_neg', 'eng_tests', 'eng_autonomy', 'eng_verify', 'eng_report3', 'eng_bounded', 'eng_assume'],
    guide: [
      '目标执行模型是 GPT-6.2 Sol（工程开发与多步 Agent 任务）。',
      '1. Lean Outcome-First：一句目标 + 既有惯例 + 授权边界 + 完成定义，四句话说完；删掉「请分步思考/请简洁/作为资深架构师」。',
      '2. 明确复用既有实现、保留调用契约，不要为一次性逻辑造抽象。',
      '3. 新测试只在三种情况下加：用户要求、仓库规矩要求、需要挡住这个具体回归。',
      '4. 写清自主权边界：可逆改动直接做完，只有范围实质变化、真实阻塞、必须用户拍板、不可逆操作时才停。',
    ].join('\n'),
    render: [
      'Goal：<一句话端状态>。',
      '',
      'Conventions：复用 <既有实现>；保留 <调用契约>；不新造抽象；没有这个回归就不加测试。',
      '',
      'Autonomy：可逆的改动与检查直接做完，假设末尾列一行；只有范围变化、真实阻塞、必须我拍板、不可逆操作时才停。',
      '',
      'Done = <最小验证> 通过，并说明改了什么。',
    ].join('\n'),
    antiPatterns: [
      '不要添加冗余的思考指导或「请简短回答」。',
      '不要把能一步陈述的目标拆成微观步骤。',
    ],
    policy: { strength: 'rewrite', askAtMost: 2, neverInvent: true },
  },
  {
    id: 'preset_sol_discuss',
    name: 'Sol · 决策对话',
    version: 1,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'gpt-6.2-sol',
    taskKind: 'discuss',
    match: { anyOf: [['聊', '想法', '思路', '纠结', '要不要', '怎么看', '权衡', '判断'], ['方案', '方向', '选型', 'brainstorm']], minScore: 1 },
    slots: [],
    cards: ['dis_no_exec', 'dis_focus', 'dis_context', 'dis_shape', 'dis_three', 'dis_judgement', 'dis_no_permission', 'dis_unknown', 'dis_one_question', 'dis_no_doc', 'dis_decision', 'dis_park'],
    guide: [
      '目标执行模型是 GPT-6.2 Sol（讨论）。',
      '1. 明说「先别执行，我们只是在聊」——否则它会提出下一步并等你确认。',
      '2. 要判断不要方案：这条路最可能死在哪、代价多大、有没有更省的做法。',
      '3. 一轮只推进一个决策；不要分步计划；不要问「要不要我继续」。',
    ].join('\n'),
    render: [
      '先别执行，我们只是在聊。我的想法是：<...>。',
      '',
      '我要判断不是方案：这条路最可能死在哪、要付什么代价、有没有更省的做法。',
      '',
      '不要问我要不要继续，也不要在结尾给分步计划。一轮只推进一个决策。',
      '需要背景就只问一个最关键的问题。',
    ].join('\n'),
    antiPatterns: [
      '不要主动提议开始实现。',
      '不要输出多阶段计划。',
    ],
    policy: { strength: 'rewrite', askAtMost: 1, neverInvent: true },
  },
  {
    id: 'preset_sol_ui',
    name: 'Sol · 前端精雕',
    version: 3,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'gpt-6.2-sol',
    taskKind: 'ui',
    match: {
      anyOf: [
        ['界面', '样式', '布局', '主题', '前端', '着陆页', '落地页', '日夜', '复刻', 'ui', 'css', 'frontend', 'landing page', 'theme', 'layout', 'design', 'three.js'],
        ['页面', '视觉', '设计稿', '原型', '动效'],
      ],
      minScore: 1,
    },
    slots: [],
    cards: ['ui_deliverable', 'ui_stack', 'ui_skeleton', 'ui_1to1', 'ui_visual', 'ui_copy', 'ui_assets', 'ui_numbers', 'ui_render', 'ui_responsive', 'ui_contrast', 'ui_only_change'],
    guide: [
      '目标执行模型是 GPT-6.2 Sol（Web UI、主题复刻、落地页）。',
      '1. 直接点名图像与字体：默认用真实感图像（生成或检索），SVG 只在我要求时用。',
      '2. 1:1 复刻时锁死区域顺序与尺寸关系，不许自己发明布局。',
      '3. 界面文案克制：禁装饰性编号、凑数角标、重复说明。',
      '4. 交付前检查渲染报错、主题对比度、窄视口遮挡。',
      '5. 不要用「请简洁」压它；它默认就短。',
    ].join('\n'),
    render: [
      '交付与技术栈：<页面/组件 + 怎么打开>。',
      '',
      '图像与字体：主视觉用真实感图像（生成或检索，不要用 SVG 插画顶替）；标题 <字体>、正文 <字体>；强调色 <色值>。',
      '',
      '版式：按 <现有界面> 1:1 复刻，区域顺序与尺寸关系不动。',
      '',
      '文案：只留真实操作与导航需要的字；不要装饰性编号、凑数角标与重复说明。',
      '',
      '完成 = 浏览器能打开、主题切换生效、无控制台报错；交付前查对比度与窄视口遮挡并说一句。',
    ].join('\n'),
    antiPatterns: [
      '不要在要求 1:1 复刻时改动版式。',
      '不要在界面里放装饰性填充文字。',
    ],
    policy: { strength: 'rewrite', askAtMost: 2, neverInvent: true },
  },
  {
    id: 'preset_sol_delivery',
    name: 'Sol · 对外表达与自足交付',
    version: 3,
    builtin: true,
    kind: 'rewrite',
    targetModel: 'gpt-6.2-sol',
    taskKind: 'delivery',
    match: { anyOf: [['邮件', '回复', '公告', '文档', '报告', '总结', '调研', '方案书', '对外', '发给', '写给', '润色', '文章', 'email', 'memo', 'report', 'document', 'summary', 'write to', 'draft a message', 'proposal']], minScore: 1 },
    slots: [],
    cards: [],
    guide: [
      '目标执行模型是 GPT-6.2 Sol（文档、对外邮件、深度调研汇报）。',
      '1. 明确受众与语体边界：内部结论前置；对外文本补背景、保留自然人话。',
      '2. 编辑既有文字时保留作者原意与措辞。',
      '3. 成稿必须脱离过程独立可读；事实与推断分开。',
    ].join('\n'),
    render: [
      '读者与体裁：<谁看、什么格式>。',
      '',
      '结论前置；补上这个读者缺的背景；我做过判断的地方保留我的措辞。',
      '',
      '自足：不使用过程缩写；已验证事实与推断分开写。',
    ].join('\n'),
    antiPatterns: ['不要把发给外部人的说明改写成冷冰冰的工程条目。'],
    policy: { strength: 'rewrite', askAtMost: 1, neverInvent: true },
  },
]

export const BUILTIN_TEMPLATES = RAW_BUILTINS.map((raw) => {
  const result = normalizeTemplate(raw)
  if ('issues' in result) {
    throw new Error(`builtin template "${raw.id}" is invalid: ${result.issues.join('; ')}`)
  }
  return result.template
})

/** Preset id per family and task, so the UI can say what it will use before a click. */
export const PRESET_BY_TASK = {
  'deepseek-v4.1-flash-1017': {
    plugin: 'preset_1017_plugin',
    engineering: 'preset_1017_engineering',
    discuss: 'preset_1017_discuss',
    ui: 'preset_1017_ui',
    delivery: 'preset_1017_delivery',
  },
  'gpt-6.2-sol': {
    plugin: 'preset_sol_plugin',
    engineering: 'preset_sol_engineering',
    discuss: 'preset_sol_discuss',
    ui: 'preset_sol_ui',
    delivery: 'preset_sol_delivery',
  },
  any: {
    plugin: 'preset_1017_plugin',
    engineering: 'preset_1017_engineering',
    discuss: 'preset_1017_discuss',
    ui: 'preset_1017_ui',
    delivery: 'preset_1017_delivery',
  },
}

/**
 * @param {'deepseek-v4.1-flash-1017'|'gpt-6.2-sol'|'any'} family
 * @param {string} task
 * @returns {string | undefined}
 */
export function presetIdFor(family, task) {
  return PRESET_BY_TASK[family]?.[task] ?? PRESET_BY_TASK[family]?.engineering
}

export function localizeBuiltinTemplate(template, locale) {
  const frame = locale === 'en' && template.builtin && englishFrames[template.id]
  const original = frame && BUILTIN_TEMPLATES.find(({ id }) => id === template.id)
  if (!original || template.version !== original.version || template.render !== original.render) return template
  return {
    ...template,
    name: frame.name,
    guide: frame.guide,
    render: frame.render,
    antiPatterns: frame.antiPatterns,
  }
}
