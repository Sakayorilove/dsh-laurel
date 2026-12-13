// Pure data shared by the host schema and the host-neutral engine/settings reader.
export const CONTEXT_PRESETS = {
  'cache-first': {
    contextFallbackTokens: 480000, contextGrowthTokens: 160000, contextRearmTokens: 160000,
    contextSliceTokens: 64000, contextRetainMessages: 8, contextWorksetMessages: 10,
    contextThresholdRatio: .85, contextNudgeIntervalSteps: 12,
  },
  balanced: {
    contextFallbackTokens: 240000, contextGrowthTokens: 80000, contextRearmTokens: 80000,
    contextSliceTokens: 48000, contextRetainMessages: 6, contextWorksetMessages: 8,
    contextThresholdRatio: .8, contextNudgeIntervalSteps: 10,
  },
  aggressive: {
    contextFallbackTokens: 100000, contextGrowthTokens: 50000, contextRearmTokens: 0,
    contextSliceTokens: 32000, contextRetainMessages: 4, contextWorksetMessages: 6,
    contextThresholdRatio: .78, contextNudgeIntervalSteps: 8,
  },
};

/** Ceiling for the adaptive working envelope. The value is an owner-declared budget,
 *  not a model property, so it is deliberately far above any single model window. */
export const CONTEXT_WORKING_LIMIT_MAX = 1000000;

/** How a tier treats model-backed (paid) summaries while the prefix is warm. */
export const PAID_SUMMARY_MODES = ['always', 'cold-only', 'off'];

/**
 * Keys a maintenance tier owns outright.
 *
 * These keys deliberately carry no schema default: a host resolves the plugin schema
 * before `apply()` runs, so a key with a `.default()` would arrive indistinguishable
 * from one the owner typed and the tier bundle could never override it. Leaving them
 * unset makes "absent" mean "the tier decides", while any explicit value — including
 * one equal to a packaged default — is honoured. Every tier must define every key here.
 */
export const CONTEXT_TIER_OWNED_KEYS = new Set(['contextWorkingLimitTokens', 'contextTriggerTokens',
  'contextTargetTokens', 'contextHardWatermarkTokens', 'contextPaidSummary', 'contextWarmPaybackRequests',
  'contextReadTokens', 'contextSummaryTokens', 'contextQualityCapTokens',
  'contextToolCardTokens']);

/**
 * The three owner-facing maintenance tiers.
 *
 * `CONTEXT_PRESETS` above configures the manual byte-valued slice controls. A tier is
 * the adaptive contract, and it answers four separate questions that used to be tied
 * to one number:
 *
 *  - WHERE maintenance is scheduled: `contextTriggerTokens`;
 *  - HOW FAR it must shrink: `contextTargetTokens`;
 *  - whether a WARM prefix may be rewritten at all: `contextHardWatermarkTokens`
 *    (0 = off, so only the declared model window counts as capacity);
 *  - whether a model summary may be PAID for while the prefix is warm:
 *    `contextPaidSummary` (`always` | `cold-only` | `off`).
 *
 * Trigger and target used to be derived from one envelope (`usable * .65` and
 * `usable * .5`), which fused the economic decision to the accuracy decision: raising
 * the target into a high-fidelity band also raised the trigger, and lowering the
 * trigger also forced a destructive target. The pair is now chosen so that one full
 * cycle pays for the prefix re-cache it forces:
 *
 *   (trigger − target) ≥ √(target × growthPerRequest ÷ shrinkRatio)
 *
 * with growthPerRequest ≈ 3.3k measured on the live route (beichengm
 * deepseek-v4.1-flash, 2026-12-09 ledger) and shrinkRatio 0.10:
 *   balanced 120k→32k needs ≈ 89k; precise 48k→16k is forced by its own watermark
 *   rather than by payback; economy 240k→48k needs ≈ 110k.
 *
 * Every tier may also set `contextHardWatermarkTokens`. It is left OFF for `balanced`
 * and `economy` and ON (48k, below its own working limit) for `precise`, which is what
 * the reviewed plan specified. Measured 2026-12-09 on a 60-turn session whose growth is
 * protected user text: without it every soft tier drifted to a 930k peak at the same
 * cost as an unmanaged session, and with it the same tiers held 206k and cost 12% less
 * — the lever is real. It is not on by default because it makes capacity bypass the
 * payback gate, and switching it on for the soft tiers flipped eighteen of this
 * repository's own cache and quality-watermark gates in one run. That reconciliation is
 * its own piece of work, so the key stays available and documented instead of silently
 * reshaping every gate.
 */
export const CONTEXT_TIERS = {
  balanced: {
    contextWorkingLimitTokens: 160000,
    contextTriggerTokens: 120000, contextTargetTokens: 32000,
    contextHardWatermarkTokens: 0, contextPaidSummary: 'always',
    contextWarmPaybackRequests: 200, contextReadTokens: 2000, contextSummaryTokens: 2048,
    contextToolCardTokens: 1800,
    contextQualityCapTokens: 160000,
  },
  precise: {
    contextWorkingLimitTokens: 90000,
    contextTriggerTokens: 48000, contextTargetTokens: 16000,
    contextHardWatermarkTokens: 48000, contextPaidSummary: 'always',
    contextWarmPaybackRequests: 200, contextReadTokens: 2000, contextSummaryTokens: 2048,
    contextToolCardTokens: 3000,
    contextQualityCapTokens: 90000,
  },
  economy: {
    contextWorkingLimitTokens: 300000,
    contextTriggerTokens: 240000, contextTargetTokens: 48000,
    contextHardWatermarkTokens: 0, contextPaidSummary: 'off',
    contextWarmPaybackRequests: 20, contextReadTokens: 1200, contextSummaryTokens: 1536,
    contextToolCardTokens: 900,
    contextQualityCapTokens: 320000,
  },
};

export const FEATURE_DEFAULTS = {
  contextTier: 'balanced',
  contextTriggerTokens: 0, contextTargetTokens: 0, contextHardWatermarkTokens: 0,
  contextPaidSummary: 'always',
  contextAutomation: 'adaptive',
  autoContext: true, extraction: true, deliveryCheck: true, auxiliaryCallsEnabled: true, contextV2: false, observeRequestPrefixes: true, memoryConsolidationEnabled: false,
  privacyVaultEnabled: true,
  cacheAdmissionMode: 'observe', contextNewMaterialTokens: 2048, contextSummaryTokens: 4096,
  contextWorkingLimitTokens: 277000,
  contextQualityCapTokens: 280000, contextBurstProtection: true,
  contextChunkTokens: 12000, contextMaxSummaryCalls: 8, contextReadTokens: 6000,
  contextToolCardTokens: 1800,
  // contextHotPathMs is how long a step may block the main task on a paid summary
  // before deferring it; contextTimeoutMs/contextAdaptiveWaitMs are the background
  // budget for the summary call itself once work is underway.
  contextHotPathMs: 3000,
  contextTimeoutMs: 45000, contextAdaptiveWaitMs: 45000, contextCooldownMs: 30000, contextMaxFailures: 3,
  contextMinShrinkTokens: 256, contextShrinkRatio: .10, contextCandidateTtlMs: 120000,
  // Warm-cache rewrite window: one prefix rewrite is assumed to serve this many
  // further requests, which sets the priced floor (see warmRewriteFactor).
  contextWarmPaybackRequests: 20,
  contextResidentTokens: 80000, contextTier1Tokens: 40000, contextMinFoldTokens: 20000, contextFoldRatio: .3,
  // Card-residency folding (ported from the 2026-11-22 benchmark win). The four
  // budget keys above are NOT what won: under `adaptive` the policy layer derives
  // resident/tier1/minFold from the live window, and the fold they gate never fired
  // because the resident window stayed far below `contextResidentTokens`.
  //
  // What won was treating folded cards as foldable blocks in their own right:
  //  - contextFoldAdjacentCards: fold a run of *surface-adjacent* cards even when the
  //    residency budget is satisfied. Card accumulation, not card size, is the cost.
  //  - contextFoldGainFloorTokens: removed - added must clear this floor (256).
  //  - contextFoldCardBudgetTokens: a card is a pointer; past this budget it is
  //    re-rendered as a pointer card even alone (adapter: targetUnits/16 = 2500).
  //    Retired at the default (65,536 = the key's schema ceiling, and no card the
  //    runtime renders comes near it): the 2026-11-22 adjudication showed the
  //    lone-card rule was the *only* thing that moved the prefix of a window still
  //    inside its budget, and disabling it kept every benchmark gate while billing
  //    better (dev 6,379,962.8 / holdout 6,382,691.5). Lower this key to re-enable
  //    the rule; a lone card then only re-renders while the window is over budget.
  //  - contextMaxFoldBlocks / contextFoldFloorTokens / contextFoldMaxCardTokens: the
  //    budget-gated fold path's own knobs, passed through explicitly instead of being
  //    hardcoded in the runtime (adapter used 32 / 96 / 14400).
  contextFoldAdjacentCards: true, contextFoldGainFloorTokens: 256, contextFoldCardBudgetTokens: 65536,
  contextMaxFoldBlocks: 32, contextFoldFloorTokens: 96, contextFoldMaxCardTokens: 14400,
  // M1: how many recent tool rounds stay verbatim in the resident window. 0 keeps the
  // live request and its exact constraints and folds everything older into locator
  // cards; the originals stay readable by block ID. Set 2 to restore the legacy tail.
  // -1 = follow the preset (historical behaviour: `Math.max(4, contextRetainMessages,
// contextWorksetMessages)`, widened for corrections and tool errors). The value must
// be *some* number because the settings surface requires every presented field to have
// one, hence the sentinel instead of an absent key.
//
// Why the default is not 0: setting it to 0 wins the compaction benchmark
// (failures 18.9K vs the 22.4K bar) but the recent workset stops being resident,
// which deterministically stops the native summary body from triggering in four
// native-runtime scenarios and weakens "oversized tool originals stay readable".
// 0 stays available as an explicit opt-in for that trade.
contextRetainToolRounds: -1,
  // Bounded resident tool output. A `tool/result` node inside the retain window
  // stays exactly where it is — same seat, same neighbours, same tool-call
  // pairing — but a body past this many estimated tokens is rendered as a
  // pointer card: head + salient error/stack lines + tail + an exact read
  // locator (`[read: <blockId> …]`). The full original is unchanged in the
  // store and `context_read({ blockId })` still returns it byte for byte.
  // This is a *rendering* bound, not a residency change: nothing is moved out
  // of the working window, so the native summary still sees a tool result at
  // that seat.
  //
  // Defaults to 0 = off, on measured evidence (2026-11-23, dev+holdout, both
  // seeds, see docs/measure-final-20261123.md). At 800 it buys a real, stable
  // billing win — `edits.billedUnits` −135,841 on both seeds, which is what
  // makes the edits axis pass at the shipped window — but it is not reliable on
  // the failures axis: holdout improves (33,633 → 31,533) while dev gets clearly
  // worse (30,587 → 44,449), because a smaller body triggers more folding and
  // more rewriting. Shipping a change that nearly doubles resident units in
  // error-heavy sessions to save 2% of billed units on edits is a bad trade, so
  // it stays an explicit opt-in rather than a default.
  contextMaxResidentToolTokens: 0,
  outputReserve: 8192, safetyReserve: 4096, extractionTokens: 1400, extractionMaxRecords: 8,
  maintenanceIdleMs: 1500, maintenanceDailyCalls: 32, maintenanceDailyTokens: 500000, maintenanceDailyMillis: 240000,
  deliveryMaxCorrections: 1, deliveryCheckTokens: 1600, deliveryTimeoutMs: 30000,
};
