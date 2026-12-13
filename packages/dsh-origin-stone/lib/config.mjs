import Schema from '@deepseek-ai/schemastery'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { CONTEXT_PRESETS, CONTEXT_TIERS, CONTEXT_WORKING_LIMIT_MAX, FEATURE_DEFAULTS, PAID_SUMMARY_MODES } from './feature-defaults.mjs'
export { CONTEXT_PRESETS, CONTEXT_TIERS } from './feature-defaults.mjs'

/**
 * Named context-maintenance tiers.
 *
 * The runtime estimator (see estimateTokens in context.mjs) measures UTF-8 BYTES,
 * and Chinese prose is ~3 bytes per character at roughly one token per character,
 * so ~3.3 bytes ≈ 1 token. Every number below is therefore a byte budget; the
 * token figure in each comment is a rough conversion, not a billing figure.
 *
 * In manual mode, effective trigger ≈ max(fallback, lastCompactFloor + rearm):
 * without rearm the runtime re-compacts as soon as eligible history is back over
 * fallback, which in a long turn means one full prefix rewrite per step and a
 * permanently cold prompt cache. Automatic mode derives its own bounded
 * budgets from the active model and drains untouched material without rearm.
 */

/** Validated deployment controls. Real profile installation is a separate action. */
export const Config = Schema.object({
  root: Schema.string().default(''),
  owner: Schema.string().default(''),
  domain: Schema.union(['desktop', 'isolated']).default('desktop'),
  enabled: Schema.boolean().default(true),
  // Chunk repair runs before the host persists a model chunk. `always` keeps the
  // guard active even while the memory engine is paused or another owner holds
  // the session; `managed` restores the old "only while enabled" behaviour.
  streamGuard: Schema.union(['always', 'managed']).default('always'),
  capture: Schema.boolean().default(true),
  autoRecall: Schema.boolean().default(true),
  autoContext: Schema.boolean().default(FEATURE_DEFAULTS.autoContext),
  contextAutomation: Schema.union(['adaptive', 'manual']).default(FEATURE_DEFAULTS.contextAutomation),
  cacheAdmissionMode: Schema.union(['observe', 'enforce']).default(FEATURE_DEFAULTS.cacheAdmissionMode),
  observeRequestPrefixes: Schema.boolean().default(FEATURE_DEFAULTS.observeRequestPrefixes),
  privacyVaultEnabled: Schema.boolean().default(FEATURE_DEFAULTS.privacyVaultEnabled),
  contextPreset: Schema.union(Object.keys(CONTEXT_PRESETS)).default('cache-first'),
  // The owner-facing maintenance tier. It bundles the watermarks below; the settings
  // page writes the bundle into the vault so the choice is self-contained.
  contextTier: Schema.union(Object.keys(CONTEXT_TIERS)).default(FEATURE_DEFAULTS.contextTier),
  // Tier-owned keys carry NO schema default on purpose. A host resolves the schema
  // before `apply()` runs, so a key with a `.default()` arrives indistinguishable from
  // one the owner typed, and the tier bundle could never override it. Leaving them
  // unset makes "absent" mean "the tier decides", while an explicit value — including
  // one that happens to equal a packaged default — is always honoured. `resolveConfig`
  // fills every one of them from the tier, so they are never absent downstream.
  contextPaidSummary: Schema.union(PAID_SUMMARY_MODES),
  contextThresholdRatio: Schema.number().min(0.3).max(0.95), // 留空跟随 contextPreset,
  contextGrowthTokens: Schema.natural().min(1024).max(1000000), // 留空跟随档位,
  contextFallbackTokens: Schema.natural().min(1024).max(2000000), // 留空跟随档位,
  contextRearmTokens: Schema.natural().max(2000000), // 留空跟随档位,
  contextSliceTokens: Schema.natural().min(1024).max(128000), // 留空跟随档位,
  contextNudgeIntervalSteps: Schema.natural().min(1).max(100), // 留空跟随档位,
  contextNewMaterialTokens: Schema.natural().max(32768).default(FEATURE_DEFAULTS.contextNewMaterialTokens),
  contextWorkingLimitTokens: Schema.natural().min(4096).max(CONTEXT_WORKING_LIMIT_MAX),
  contextTriggerTokens: Schema.natural().max(CONTEXT_WORKING_LIMIT_MAX),
  contextTargetTokens: Schema.natural().max(CONTEXT_WORKING_LIMIT_MAX),
  contextHardWatermarkTokens: Schema.natural().max(CONTEXT_WORKING_LIMIT_MAX),
  contextQualityCapTokens: Schema.natural().max(2000000),
  contextBurstProtection: Schema.boolean().default(FEATURE_DEFAULTS.contextBurstProtection),
  contextSummaryTokens: Schema.natural().min(256).max(8192),
  contextChunkTokens: Schema.natural().min(1024).max(32768).default(FEATURE_DEFAULTS.contextChunkTokens),
  contextMaxSummaryCalls: Schema.natural().min(1).max(32).default(FEATURE_DEFAULTS.contextMaxSummaryCalls),
  contextRetainMessages: Schema.natural().min(1).max(32), // 留空跟随档位,
  // The legacy option remains readable. Adaptive maintenance has its own wait budget.
  // Both are the background total budget for a summary call; the user-visible block
  // is contextHotPathMs below.
  contextTimeoutMs: Schema.natural().min(50).max(120000).default(FEATURE_DEFAULTS.contextTimeoutMs),
  contextAdaptiveWaitMs: Schema.natural().min(100).max(120000).default(FEATURE_DEFAULTS.contextAdaptiveWaitMs),
  // Hard cap on how long a pre-step may block the user's next request on summary
  // preparation. 0 means never wait: the summary is deferred to the next safe step.
  // A profile that only knows contextAdaptiveWaitMs still resolves to this default.
  contextHotPathMs: Schema.natural().max(45000).default(FEATURE_DEFAULTS.contextHotPathMs),
  contextCooldownMs: Schema.natural().max(300000).default(FEATURE_DEFAULTS.contextCooldownMs),
  contextMaxFailures: Schema.natural().min(1).max(10).default(FEATURE_DEFAULTS.contextMaxFailures),
  contextMinShrinkTokens: Schema.natural().max(8192).default(FEATURE_DEFAULTS.contextMinShrinkTokens),
  contextWarmPaybackRequests: Schema.natural().min(1).max(200),
  // Share of the surface a commit must shed to pay for the prefix re-cache it
  // forces. Calibrated on the real ledger: replaying all 3,552 historical
  // commits against the requests each one actually caused gives net -274.7M
  // tokens at no floor, -40.5M at 5%, while 10% keeps too little to be worth
  // it. The default stays at the contractual 10%; a profile may lower it.
  contextShrinkRatio: Schema.number().min(0).max(.5).default(FEATURE_DEFAULTS.contextShrinkRatio),
  contextWorksetMessages: Schema.natural().max(16), // 留空跟随档位,
  contextReadTokens: Schema.natural().min(512).max(16000),
  contextToolCardTokens: Schema.natural().min(256).max(8192),
  contextCollaboration: Schema.union(['off', 'observe', 'suggest', 'apply']).default('off'),
  contextCollaborationCandidates: Schema.natural().min(1).max(3).default(3),
  contextCandidateTtlMs: Schema.natural().min(1000).max(300000).default(FEATURE_DEFAULTS.contextCandidateTtlMs),
  contextV2: Schema.boolean().default(FEATURE_DEFAULTS.contextV2),
  contextResidentTokens: Schema.natural().min(4096).max(2000000).default(FEATURE_DEFAULTS.contextResidentTokens),
  contextTier1Tokens: Schema.natural().min(4096).max(1000000).default(FEATURE_DEFAULTS.contextTier1Tokens),
  contextMinFoldTokens: Schema.natural().min(1024).max(500000).default(FEATURE_DEFAULTS.contextMinFoldTokens),
  contextFoldRatio: Schema.number().min(0.1).max(0.9).default(FEATURE_DEFAULTS.contextFoldRatio),
  // Folding controls. Every key carries the winning value of the 2026-11-22 port and
  // can be turned back independently; an old profile that names none of them still
  // resolves, and only loses the new behaviour where the value gates it.
  contextFoldAdjacentCards: Schema.boolean().default(FEATURE_DEFAULTS.contextFoldAdjacentCards),
  contextFoldGainFloorTokens: Schema.natural().max(8192).default(FEATURE_DEFAULTS.contextFoldGainFloorTokens),
  contextFoldCardBudgetTokens: Schema.natural().min(256).max(65536).default(FEATURE_DEFAULTS.contextFoldCardBudgetTokens),
  contextMaxFoldBlocks: Schema.natural().min(2).max(1000).default(FEATURE_DEFAULTS.contextMaxFoldBlocks),
  contextFoldFloorTokens: Schema.natural().max(1000000).default(FEATURE_DEFAULTS.contextFoldFloorTokens),
  // 0 restores the legacy derivation min(16000, max(2400, tier1*0.6)).
  contextFoldMaxCardTokens: Schema.natural().max(16000).default(FEATURE_DEFAULTS.contextFoldMaxCardTokens),
  // -1 follows the preset (historical). 0..64 is an explicit override; 0 means recent
// tool rounds are not resident at all (原文仍可按块 ID 精确回读).
contextRetainToolRounds: Schema.number().min(-1).max(64).default(FEATURE_DEFAULTS.contextRetainToolRounds),
  // Estimated-token ceiling for the *body* of a resident `tool/result` node. The seat,
  // its neighbours and the tool-call pairing are untouched; only the rendered text is
  // bounded (bounded-tools.mjs). 0 keeps bodies verbatim.
  contextMaxResidentToolTokens: Schema.natural().min(0).max(200000).default(FEATURE_DEFAULTS.contextMaxResidentToolTokens),
  deliveryCheck: Schema.boolean().default(FEATURE_DEFAULTS.deliveryCheck),
  deliveryMaxCorrections: Schema.natural().max(2).default(FEATURE_DEFAULTS.deliveryMaxCorrections),
  deliveryCheckTokens: Schema.natural().min(256).max(8192).default(FEATURE_DEFAULTS.deliveryCheckTokens),
  auxiliaryOutputBytes: Schema.natural().min(4096).max(262144).default(65536),
  deliveryTimeoutMs: Schema.natural().min(50).max(120000).default(FEATURE_DEFAULTS.deliveryTimeoutMs),
  extraction: Schema.boolean().default(FEATURE_DEFAULTS.extraction),
  memoryConsolidationEnabled: Schema.boolean().default(FEATURE_DEFAULTS.memoryConsolidationEnabled),
  extractionTokens: Schema.natural().min(256).max(8192).default(FEATURE_DEFAULTS.extractionTokens),
  extractionMinIntervalMs: Schema.natural().max(300000).default(30000),
  extractionMaxRecords: Schema.natural().min(1).max(30).default(FEATURE_DEFAULTS.extractionMaxRecords),
  maintenanceDailyCalls: Schema.natural().min(1).max(256).default(FEATURE_DEFAULTS.maintenanceDailyCalls),
  maintenanceDailyTokens: Schema.natural().min(10000).max(10000000).default(FEATURE_DEFAULTS.maintenanceDailyTokens),
  maintenanceDailyMillis: Schema.natural().min(15000).max(3600000).default(FEATURE_DEFAULTS.maintenanceDailyMillis),
  maintenanceIdleMs: Schema.natural().min(100).max(60000).default(FEATURE_DEFAULTS.maintenanceIdleMs),
  management: Schema.boolean().default(true),
  aiProvider: Schema.string().default(''),
  aiModel: Schema.string().default(''),
  auxiliaryCallsEnabled: Schema.boolean().default(true),
  workModesEnabled: Schema.boolean().default(true),
  contextualRecallEnabled: Schema.boolean().default(true),
  experienceLearningEnabled: Schema.boolean().default(true),
  skillGenerationEnabled: Schema.boolean().default(true),
  skillAutoActivate: Schema.boolean().default(true),
  resultReductionEnabled: Schema.boolean().default(true),
  contextProjectLargeLogs: Schema.boolean().default(true),
  contextProjectLargeReads: Schema.boolean().default(true),
  contextCompactReadCards: Schema.boolean().default(true),
  cachedPreparationEnabled: Schema.boolean().default(true),
  workModeCandidateLimit: Schema.natural().min(1).max(80).default(40),
  workModeMaxPages: Schema.natural().min(1).max(16).default(4),
  requestSnapshotMaxBytes: Schema.natural().min(4096).max(8388608).default(1048576),
  requestSnapshotTtlMs: Schema.natural().min(1000).max(600000).default(120000),
  contextWindow: Schema.natural().min(4096).max(10000000),
  outputReserve: Schema.natural().min(256).max(1000000).default(FEATURE_DEFAULTS.outputReserve),
  safetyReserve: Schema.natural().min(256).max(1000000).default(FEATURE_DEFAULTS.safetyReserve),
  recallTokens: Schema.natural().min(128).max(32768).default(1600),
  maxEventBytes: Schema.natural().min(1024).max(8388608).default(524288),
  archiveMaxBytes: Schema.natural().min(1024).max(8388608).default(8388608),
  archiveChunkBytes: Schema.natural().min(4096).max(1048576).default(524288),
  archiveHighWaterBytes: Schema.natural().max(Number.MAX_SAFE_INTEGER).default(0),
  archiveMinFreeBytes: Schema.natural().max(Number.MAX_SAFE_INTEGER).default(0),
  maxRequestBytes: Schema.natural().min(1024).max(16777216).default(1048576),
})

export function resolveConfig(input = {}) {
  const preset = input.contextPreset ?? 'cache-first'
  const tier = CONTEXT_PRESETS[preset]
  if (!tier) throw new TypeError(`源石：未知的上下文档位 ${preset}（可选 ${Object.keys(CONTEXT_PRESETS).join(' / ')}）`)
  // The maintenance tier is a second, independent bundle: the preset above owns the
  // byte-valued slice controls, the tier owns the adaptive watermarks.
  const maintenanceTier = CONTEXT_TIERS[input.contextTier ?? FEATURE_DEFAULTS.contextTier]
  if (!maintenanceTier) throw new TypeError(`源石：未知的维护档位 ${input.contextTier}（可选 ${Object.keys(CONTEXT_TIERS).join(' / ')}）`)
  // Explicit keys win over the tier so a single value can be tuned without leaving it.
  // Tier-owned keys have no schema default, so "absent" really does mean "not chosen".
  const explicit = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined))
  const merged = { ...tier, ...maintenanceTier, ...explicit }
  // The tier's rearm window is scaled to the tier's own fallback budget. When a caller only
  // narrows the fallback (tests, small windows), keep the hysteresis proportional instead of
  // demanding more new material than the budget allows; an explicit rearm always wins.
  if (!('contextRearmTokens' in explicit) && merged.contextRearmTokens > 0) {
    merged.contextRearmTokens = Math.min(merged.contextRearmTokens, Math.floor(merged.contextFallbackTokens / 3))
  }
  const config = Config(merged)
  if (config.contextFallbackTokens < config.contextGrowthTokens) throw new RangeError('源石：自动整理阈值不得低于模型提示阈值')
  if (config.contextRearmTokens >= config.contextFallbackTokens) throw new RangeError('源石：重压间隔预算必须小于自动整理阈值')
  if (config.contextTier1Tokens > config.contextResidentTokens) {
    throw new RangeError('源石：一级上下文预算不得高于常驻预算')
  }
  if (config.contextWindow !== undefined && config.outputReserve + config.safetyReserve >= config.contextWindow) {
    throw new RangeError('源石：输出预留和安全余量必须小于上下文窗口')
  }
  if (config.domain === 'isolated' && !config.root.trim()) {
    throw new TypeError('源石：隔离运行必须明确提供 root')
  }
  // A root outside the operator's own store is not the desktop identity, and downstream code
  // trusts the identity rather than the path. Throwing here would break existing callers that
  // only set root, so instead the domain follows the root: an explicit foreign root becomes an
  // isolated run instead of silently staying 'desktop'. Cordis fills omitted root with the schema's
  // empty-string default before apply(); that still selects the default desktop store.
  if (config.root.trim() && config.domain === 'desktop'
    && resolve(config.root.trim()) !== resolve(join(homedir(), '.dsh', 'origin-stone'))) {
    config.domain = 'isolated'
  }
  if (!!config.aiProvider.trim() !== !!config.aiModel.trim()) throw new TypeError('源石：供应商和模型必须一起指定，或一起跟随当前会话')
  return config
}
