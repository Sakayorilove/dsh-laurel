/**
 * Task family classification: which of the five kinds of request is this?
 *
 * Local, deterministic, and free. The rewrite prompt is picked by
 * `(model family, task family)`, so this is the only thing that decides which
 * of the ten built-in presets a click uses. It never sees the model.
 *
 * The rule that keeps it honest: a cue must be present in the text. There is no
 * "probably" branch. When nothing matches, `task` is `general` and the caller
 * falls back to the engineering preset for the active model, and says so.
 *
 * @module dsh-prompt-forge/classify
 */

/** Task families. `delivery` is prose (email, report) and has no UI surface. */
export const TASKS = ['plugin', 'engineering', 'discuss', 'ui', 'delivery']

/**
 * Cue lists per task. `weight` marks cues that state the user's *meta-intent*
 * ("let's talk about it") rather than the subject matter, because those must
 * win: "我想聊聊插件" is a discussion about plugins, not a request to build one.
 *
 * `strong` cues are symptoms rather than subjects. "登录页按钮点着没反应"
 * contains two UI words and one failure word; the failure is what the user
 * wants fixed, so it outweighs the subject nouns instead of tying with them.
 */
const TASK_CUES = {
  plugin: {
    weight: 1,
    cues: ['插件', 'dsh plugin', 'plugin add', 'cordis', 'loader', 'bundle 形态', '补丁', 'bundle patch', '插件页', 'typert', 'ctx.provide'],
  },
  ui: {
    weight: 1,
    cues: [
      '界面', '页面', 'ui', '样式', '主题', '落地页', '前端', 'html', 'css', 'three.js', 'threejs',
      '动效', '视觉', '布局', '设计稿', '原型', '好看', '美化', '配色', '排版', '按钮', '弹窗',
      '表单', '首页', '登录页', '图标', '导航', '动画',
    ],
  },
  discuss: {
    weight: 2,
    cues: ['聊聊', '想聊', '讨论', '想法', '思路', '纠结', '要不要', '怎么看', '权衡', '拿不准', 'brainstorm', '帮我判断', '该不该'],
  },
  delivery: {
    weight: 1,
    cues: ['邮件', '公告', '汇报', '报告', '方案书', '润色', '发给', '写给', '对外', '文章', '致辞', '说明信', '周报'],
  },
  engineering: {
    weight: 1,
    strong: ['没反应', '不工作', '报错', '崩溃', '失败', '卡住', '超时', '异常', '闪退', '无效', '报错信息', 'stack trace'],
    cues: [
      'bug', '报错', '修复', '重构', '测试', '接口', '函数', '构建', '日志', '性能', '崩溃', '异常',
      '部署', '脚本', '依赖', '失败', '没反应', '不工作', '卡住', '超时', '逻辑', '上传', '下载',
      '编译', '类型', '内存', '并发',
    ],
  },
}

/** Tie-break order when two tasks score the same. */
const TASK_ORDER = ['discuss', 'plugin', 'ui', 'delivery', 'engineering']

/** Which kind of finish line the draft can carry. */
export const CHANNELS = ['wish', 'execute']

/**
 * Wish vs execute, the only routing decision 0.6 adds.
 *
 * The split follows P0's evidence rather than taste: a creative/wish request
 * gets a finish line and nothing else, because constraints on 1017 kill the
 * first draft; a bounded engineering change gets a finish line plus a runnable
 * check, because that is the 65.6% gap. Unknown drafts default to `wish` --
 * adding a constraint where none was wanted is the more expensive mistake.
 *
 * @param {string} text
 * @param {string} [task] - a `detectTask` result, if already computed
 * @returns {'wish'|'execute'}
 */
export function detectChannel(text, task) {
  const resolved = TASKS.includes(task) ? task : detectTask(text).task
  return resolved === 'plugin' || resolved === 'engineering' ? 'execute' : 'wish'
}

/**
 * Classify a draft into one task family.
 *
 * @param {string} text
 * @returns {{ task: string, scores: { task: string, score: number, hits: string[] }[], confident: boolean }}
 */
export function detectTask(text) {
  const haystack = typeof text === 'string' ? text.toLowerCase() : ''
  /** @type {{ task: string, score: number, hits: string[] }[]} */
  const scores = []
  for (const [task, spec] of Object.entries(TASK_CUES)) {
    /** @type {string[]} */
    const hits = []
    let score = 0
    for (const cue of spec.cues) {
      if (haystack.includes(cue)) {
        score += spec.weight
        hits.push(cue)
      }
    }
    for (const cue of spec.strong ?? []) {
      if (haystack.includes(cue)) {
        score += 3
        hits.push(cue)
      }
    }
    scores.push({ task, score, hits })
  }
  scores.sort((a, b) => b.score - a.score || TASK_ORDER.indexOf(a.task) - TASK_ORDER.indexOf(b.task))
  const top = scores[0]
  return {
    task: top.score > 0 ? top.task : 'general',
    scores,
    confident: top.score > 0 && (scores[1]?.score ?? 0) < top.score,
  }
}
