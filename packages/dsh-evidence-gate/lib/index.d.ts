import type { Context } from '@deepseek-ai/cordis'

export declare const name: string
export declare const Config: unknown
export declare function apply(ctx: Context, config?: Record<string, unknown>): unknown
export declare function plainText(message: unknown): string
export declare function hasContract(text: string): boolean
export declare function withText(message: unknown, text: string): unknown
export declare function classifyRequest(text: string): {
  channel: 'creative' | 'engineering'
  reason: string
  score: { creative: number; engineering: number; concrete: number }
}
export declare function renderContract(options?: {
  locale?: 'zh' | 'en'
  toolNames?: { shell?: string[] }
}): string
