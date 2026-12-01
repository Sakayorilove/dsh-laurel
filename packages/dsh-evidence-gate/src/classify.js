/**
 * Request classification: who is this instruction for, and can it be verified?
 *
 * The two channels must stay distinguishable at this layer only. Everything
 * downstream receives the verdict and nothing else, so a change of criteria
 * never reaches the prompt text accidentally.
 */

/** @typedef {'creative' | 'engineering'} Channel */

/** Paths, commands, test names, explicit numbers, or enumerations. */
const CONCRETE = [
  /[A-Za-z]:\\/,
  // Any path-like token, with or without a leading ./ or /: "src/app.ts",
  // "packages/x/lib/index.js", "./build". Requires a separator and an ext or
  // a known directory word, so a bare word does not look like a path.
  /(?:^|[\s"'`(])(?:\.{0,2}\/)?(?:[\w.-]+\/)+[\w.-]+\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|py|yml|yaml|css|html|vue|svelte|rs|go|toml)\b/i,
  /\.(?:ts|tsx|js|jsx|mjs|cjs|json|md|py|yml|yaml|css|html|vue|svelte|rs|go|toml)\b/i,
  /\b(?:npm|pnpm|yarn|node|git|python|pip|cargo|go|make|docker|curl|vitest|jest|tsc|pytest|playwright)\b/i,
  /(?:^|\n)\s*(?:\d+[.、)]|[-*]\s)/,
  /\d/,
]

/** Signals that the request targets an existing system and has a checkable outcome. */
const ENGINEERING = [
  /(?:修|改|换|重装|重构|迁移|升级|降级|回滚|删|清|加|补|接|接上|接入|拆|合并|部署|打包|发版|发布|安装|卸载|优化|提速|排查|定位|调试|复现)/,
  /\b(?:fix|refactor|migrate|upgrade|downgrade|deploy|install|bump|patch|revert|remove|rename|optimi[sz]e|debug|profile)\b/i,
  /(?:报错|崩溃|白屏|黑屏|失败|不生效|没生效|跑不起来|报bug|bug|error|exception|stack ?trace)/i,
  /(?:测试|验证|断言|回归|通过率|覆盖率|命中率|性能|耗时|延迟|内存占用|卡住|异常)/,
  /(?:接口|api|schema|类型|依赖|配置|部署|构建|编译|打包|数据库|迁移)/i,
  // Domain nouns that name an existing artifact. A request phrased around one
  // of these is about changing that artifact, whatever its verb.
  /(?:源码|源代码|代码|脚本|插件|仓库|分支|提交|函数|模块|组件|依赖树|工程|项目结构|文件结构)/,
]

/** Signals that the request is exploratory or visual; constraints would cost more than they buy. */
const CREATIVE = [
  /(?:设计|视觉|好看|美观|风格|配色|版式|排版|主题|皮肤|动效|动画|渐变|质感|美学|氛围)/,
  /(?:3d|three\.?js|webgl|canvas|shader|着色器|渲染|建模|场景)/i,
  /(?:游戏|原型|概念|创意|灵感|想象|随便|任意|发挥|自由发挥)/,
  /(?:写一?个|做一个|画一?个|生成一?个|来一?个).{0,12}(?:页面|动画|场景|角色|海报|封面|logo|图标|游戏)/i,
]

/** Requests that only continue the previous one; they never carry a new contract. */
const CONTINUATION =
  /^(?:继续|接着|继续任务|继续吧|继续执行|继续干|好|好的|可以|行|嗯|嗯嗯|收到|对|是的|来吧|开始吧|干吧|冲|ok|okay|go|continue|继续[，,。.!！].*)$/i

/**
 * Harness-generated user-role messages. These are never a human instruction, so
 * no contract belongs on them: attachment digests, cwd switches, and the
 * safety-net's own interception notice all arrive in the user role.
 */
const HARNESS_SYNTHETIC = [
  /^<path>[\s\S]*<\/path>\s*<type>/,
  /^<type>(?:image|file|attachment)<\/type>/i,
  /^The working directory changed from /,
  /^The user changed /,
  /^工具审核意见/,
  /^\[scheduled/i,
]

/**
 * @param {string} text the raw user message text
 * @returns {{ channel: Channel, reason: string, score: { creative: number, engineering: number, concrete: number } }}
 */
export function classifyRequest(text) {
  const raw = (text ?? '').trim()
  const score = { creative: 0, engineering: 0, concrete: 0 }

  if (!raw) return { channel: 'creative', reason: 'empty', score }
  if (HARNESS_SYNTHETIC.some((re) => re.test(raw))) {
    return { channel: 'creative', reason: 'synthetic', score }
  }
  if (CONTINUATION.test(raw)) return { channel: 'creative', reason: 'continuation', score }

  for (const re of CONCRETE) if (re.test(raw)) score.concrete++
  for (const re of ENGINEERING) if (re.test(raw)) score.engineering++
  for (const re of CREATIVE) if (re.test(raw)) score.creative++

  // A creative verdict must STRICTLY outscore engineering. A tie is common and
  // usually incidental: "修一下丹青主题看不见字的问题" hits the visual word
  // "主题" and the engineering verb "修" once each, and is plainly a fix.
  // Ties fall through to engineering, which is safe because the contract only
  // asks for evidence reporting -- it never constrains a design decision.
  if (score.creative > 0 && score.creative > score.engineering) {
    return { channel: 'creative', reason: `creative=${score.creative}`, score }
  }
  if (score.engineering > 0) {
    return { channel: 'engineering', reason: `engineering=${score.engineering}`, score }
  }
  // A request that names a command, a path, or a number is working on something
  // concrete even when it carries no engineering verb: "跑一下 npm test 看看".
  // Asking it to report evidence costs nothing and is exactly the case the
  // measurement found unverified most often.
  if (score.concrete > 0) {
    return { channel: 'engineering', reason: `concrete=${score.concrete}`, score }
  }
  // Neither: a short vague request. Appending a contract here would be guessing
  // at what the user wants, which is the failure this plugin exists to prevent.
  return { channel: 'creative', reason: 'undetermined', score }
}