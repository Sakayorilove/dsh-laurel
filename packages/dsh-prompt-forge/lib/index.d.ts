import type { Context } from '@deepseek-ai/cordis'

export declare const name: string
export declare const inject: string[]
export declare const Config: unknown
export declare const DEFAULTS: Record<string, unknown>
export declare function matchesPattern(value: string, pattern: string): boolean
export declare function boundTemplateIds(
  snapshot: { bindings: { id: string; templateId: string }[] },
  workspacePath?: string,
): string[]
export declare function detectModelFamily(modelId?: string): 'deepseek-v4.1-flash-1017' | 'gpt-6.2-sol' | 'any'
export declare function chooseTemplate(
  text: string,
  snapshot: unknown,
  workspacePath?: string,
  selectedId?: string,
  modelFamily?: 'deepseek-v4.1-flash-1017' | 'gpt-6.2-sol' | 'any',
  forcedTask?: string,
): {
  template: unknown
  score: number
  hits: string[]
  bound: boolean
  task: string
  generic: boolean
} | undefined
export declare function detectTask(text: string): {
  task: string
  scores: { task: string; score: number; hits: string[] }[]
  confident: boolean
}
export declare function cleanRewrite(raw: string): string
export declare function apply(ctx: Context, config?: Record<string, unknown>): void
