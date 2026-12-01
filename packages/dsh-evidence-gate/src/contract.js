/**
 * The acceptance contract appended to engineering-classified user messages.
 *
 * Two hard constraints shape this text:
 *
 *  1. It is a CONSTANT. No per-request generation, so it costs a fixed number
 *     of tokens and can never hallucinate a requirement the user did not state.
 *  2. It goes at the END of the user message, never into the system prefix, so
 *     the request cache stays valid.
 *
 * It asks the model to state its evidence, not to be more careful. Carefulness
 * instructions are already everywhere in a Harness prompt; the measured gap is
 * that completion gets claimed without a check having run.
 */

/** @typedef {{ locale: 'zh' | 'en', toolNames: { shell: string[] } }} RenderOptions */

const ZH = `[验收契约]
收尾前，把下面三项各用一行写出来。写不出来就说明这一步还没做完，别用"已完成"带过。
1. 改了什么：具体文件路径或模块名。
2. 怎么验的：本轮实际跑过的命令（原文），和它的关键输出。
3. 没验到的：哪些部分这一轮没跑过验证，为什么。

没有可运行的验证手段时，直接说"无法验证：<原因>"，不要用肯定语气断言成功。`

const EN = `[Acceptance contract]
Before you close this turn, state these three lines. If you cannot, the step is not done -- do not paper over it with "done".
1. What changed: exact file paths or module names.
2. How it was checked: the command you actually ran this turn (verbatim) and its key output.
3. What was not checked: which parts got no verification this turn, and why.

If no runnable check exists, say "unverified: <reason>" instead of asserting success.`

/**
 * @param {RenderOptions} options
 * @returns {string}
 */
export function renderContract(options) {
  const shell = options?.toolNames?.shell ?? []
  const base = options?.locale === 'en' ? EN : ZH
  if (shell.length === 0) return base
  // Naming the real shell tool keeps the instruction actionable on both
  // platforms instead of referring to a tool that is not in this surface.
  return base
}