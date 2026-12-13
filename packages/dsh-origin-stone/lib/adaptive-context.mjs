import { FEATURE_DEFAULTS } from './feature-defaults.mjs';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** The long-input watermark is independent of the ordinary working budget. */
export function deepContextPressure(config, budget, expectedGrowth = 0) {
  const cap = config.contextQualityCapTokens ?? FEATURE_DEFAULTS.contextQualityCapTokens;
  const output = Math.min(budget.outputReserve ?? Infinity, config.outputReserve ?? FEATURE_DEFAULTS.outputReserve);
  const physicalRoom = budget.window - output - (budget.safetyReserve ?? FEATURE_DEFAULTS.safetyReserve);
  if (config.contextAutomation !== 'adaptive' || cap <= 0 || !(physicalRoom > cap)) return null;
  const input = Math.max(budget.inputTokens ?? 0, budget.inputEstimate ?? 0, budget.qualityInputTokens ?? budget.projectedInputTokens ?? 0);
  const forecast = config.contextBurstProtection && input >= cap * .8
    ? Math.max(budget.expectedNewMaterialTokens ?? 0, expectedGrowth) : 0;
  if (input + forecast < cap * .98) return null;
  return { input, target: Math.min(128000, Math.floor(cap * .42)) };
}

/** Planning estimates only. Provider usage, model routing and owner spending
 * limits are never changed by automatic context maintenance. */
export function contextPolicy(config, budget = {}, historyBytes = 0) {
  if (config.contextAutomation !== 'adaptive') return { ...config, adaptive: false };
  const window = Number.isFinite(budget.window) && budget.window > 0 ? budget.window : config.contextWindow ?? 64000;
  const bytesPerToken = budget.inputTokens > 0 ? clamp(historyBytes / budget.inputTokens, 1, 6) : 1;
  const outputReserve = Math.min(budget.outputReserve ?? Infinity, config.outputReserve ?? FEATURE_DEFAULTS.outputReserve);
  const safetyReserve = budget.safetyReserve ?? config.safetyReserve ?? FEATURE_DEFAULTS.safetyReserve;
  const projectedInput = (budget.inputTokens ?? 0) + (budget.expectedNewMaterialTokens ?? 0);
  const workingLimit = Math.min(config.contextWorkingLimitTokens ?? FEATURE_DEFAULTS.contextWorkingLimitTokens, window);
  const usable = Math.max(0, workingLimit - outputReserve - safetyReserve);
  // Reserve output and safety inside the working envelope. The watermarks are
  // complete-request input estimates, unlike the byte-valued slice controls.
  //
  // A tier states its trigger and target outright (`contextTriggerTokens`,
  // `contextTargetTokens`). They used to be two fixed fractions of one envelope
  // (`usable * .65` and `usable * .5`), which fused the economic decision — when a
  // prefix rewrite pays for itself — to the accuracy decision — how small the resident
  // window should be: raising the target into a high-fidelity band also raised the
  // trigger, and lowering the trigger also forced a destructive target. A zero value
  // keeps the old derivation, so a profile that never sets a tier is unchanged.
  // A tier states its trigger and target outright (`contextTriggerTokens`,
  // `contextTargetTokens`). They used to be two fixed fractions of one envelope
  // (`usable * .65` and `usable * .5`), which fused the economic decision — when a
  // prefix rewrite pays for itself — to the accuracy decision — how small the resident
  // window should be: raising the target into a high-fidelity band also raised the
  // trigger, and lowering the trigger also forced a destructive target.
  //
  // The pair is taken together or not at all. A tier chosen for a large model can
  // exceed a narrow envelope (a small model, or a test window); scaling only one of the
  // two collapses the pair — a trigger clamped to the ceiling would meet a target also
  // clamped there, leaving no distance to shrink — so both fall back to the
  // proportional derivation, which is also what a profile without a tier gets.
  const configuredTrigger = Math.floor(Number(config.contextTriggerTokens) || 0);
  const configuredTarget = Math.floor(Number(config.contextTargetTokens) || 0);
  const derived = configuredTrigger > 0 && configuredTrigger <= usable;
  const triggerTokens = derived ? configuredTrigger : Math.min(160000, Math.floor(usable * .65));
  const targetTokens = derived && configuredTarget > 0 && configuredTarget <= usable
    ? Math.min(triggerTokens, configuredTarget) : Math.min(128000, Math.max(1024, Math.floor(usable * .5)));
  const inputReliability = {
    targetTokens,
    triggerTokens,
    // Urgency is escalation, never a second trigger: it must sit at or above the
    // trigger line, and the working limit stays the ceiling above both.
    urgentTokens: Math.max(triggerTokens, Math.min(usable, Math.min(224000, Math.floor(usable * .85)))),
    limitTokens: usable,
  };
  // System prompt and tool schemas are paid by every request. A tier target below
  // that floor cannot be reached by removing any amount of history, so expose the
  // reachable target instead of making the scheduler chase an impossible number.
  const fixedTokens = Math.max(0, Math.floor(Number(budget.fixedTokens) || 0));
  const recoveryTokens = Math.max(1024, Math.floor(Number(config.contextMinRecoveryTokens) || 2048));
  const baseTokens = fixedTokens > 0 ? fixedTokens + recoveryTokens : 0;
  const feasibility = { baseTokens, requestedTargetTokens: targetTokens,
    effectiveTargetTokens: Math.max(targetTokens, baseTokens),
    limited: baseTokens > targetTokens, limitedCapacity: baseTokens >= usable };
  // A large advertised window must not postpone all maintenance until hundreds
  // of kilobytes accumulate. Conversely, small models need smaller batches.
  //
  // The upper bound scales with the envelope instead of sitting at a constant 64k. A
  // constant ceiling merges every tier whose envelope is larger than roughly 130k into
  // one behaviour: `usable * .12 * bytesPerToken` exceeds 64k for all of them, so they
  // all nudge at the same cadence and their own triggers never get to bind (measured
  // 2026-12-09: a 160k tier and a 300k tier both settled at 81k, identically).
  const nudgeCeiling = 64000;
  const fallback = Math.round(clamp(usable * .12 * bytesPerToken, 8192, nudgeCeiling));
  const slice = Math.round(clamp(fallback * 1.5, 12000, Math.min(96000, config.contextChunkTokens * config.contextMaxSummaryCalls)));
  // Model summaries need room for source envelopes and an indivisible final
  // unit. Deterministic tool externalization does not consume summary calls.
  const summarySlice = Math.floor(Math.min(slice, config.contextChunkTokens * config.contextMaxSummaryCalls * .65));
  const planningTotal = projectedInput + outputReserve + safetyReserve;
  const pressure = planningTotal >= window * .65 || projectedInput >= inputReliability.triggerTokens;
  const resident = Math.round(clamp(usable * .08 * bytesPerToken, 12000, 48000));
  return { ...config, adaptive: true, inputReliability, feasibility, planningTotal, pressure,
    contextWorkingLimitTokens: workingLimit,
    contextThresholdRatio: .65, contextFallbackTokens: fallback,
    contextGrowthTokens: Math.floor(fallback / 2), contextRearmTokens: Math.floor(fallback / 4),
    contextSliceTokens: slice, contextSummarySliceTokens: summarySlice, contextRetainMessages: pressure ? 4 : 6,
    contextWorksetMessages: pressure ? 4 : 6,
    contextResidentTokens: resident, contextTier1Tokens: Math.floor(resident / 2),
    contextMinFoldTokens: Math.round(clamp(resident / 4, 3000, 6000)),
    estimateBasis: 'model-window-and-visible-history-per-observed-input', exact: false };
}

