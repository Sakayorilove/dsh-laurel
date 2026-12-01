/**
 * The evidence check itself.
 *
 * Given what a turn actually did, decide whether a completion claim is backed.
 * The record only observes; it never asserts that work succeeded.
 */

/** Commands that count as verification when they appear in a shell invocation. */
const VERIFY_COMMAND =
  /\b(?:npm (?:run )?(?:test|build|lint|check)|pnpm (?:run )?(?:test|build|lint|check)|yarn (?:test|build|lint)|node --test|vitest|jest|mocha|tsc|pytest|cargo (?:test|build|check)|go (?:test|build|vet)|make (?:test|check)|tsx --test|deno test)\b/i

/** Shells whose arguments are worth inspecting for a verification command. */
const SHELL_TOOLS = new Set(['pwsh', 'bash', 'shell', 'run_code'])

/** Phrases that assert something got done. */
const CLAIM =
  /(?:已完成|已经完成|已修复|已解决|已处理|已实现|已添加|已新增|已删除|已更新|已创建|已安装|已配置|已迁移|搞定了|弄好了|做好了|改好了|修好了|全部通过|测试通过|构建通过|可以用了|没问题了|大功告成)|\b(?:done|fixed|resolved|implemented|added|removed|updated|created|installed|migrated|all passing|tests pass|build passes|it works)\b/i

/**
 * @param {{ text: string, tools: Array<{ name: string, args: string }> }} turn
 * @returns {{ claimed: boolean, verified: boolean, commands: string[], gaps: string[] }}
 */
export function inspectTurn(turn) {
  const text = turn?.text ?? ''
  const tools = turn?.tools ?? []
  const commands = []

  for (const tool of tools) {
    if (!SHELL_TOOLS.has(tool.name)) continue
    const args = tool.args ?? ''
    if (VERIFY_COMMAND.test(args)) commands.push(args.slice(0, 240))
  }

  const claimed = CLAIM.test(text)
  const verified = commands.length > 0
  const gaps = []

  if (claimed && !verified) gaps.push('claimed-without-verification')

  return { claimed, verified, commands, gaps }
}

export { CLAIM, VERIFY_COMMAND, SHELL_TOOLS }