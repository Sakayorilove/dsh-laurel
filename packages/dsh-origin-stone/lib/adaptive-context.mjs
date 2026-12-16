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
  const inputReliability = {
    targetTokens: Math.min(128000, Math.floor(usable * .5)),
    triggerTokens: Math.min(160000, Math.floor(usable * .65)),
    urgentTokens: Math.min(224000, Math.floor(usable * .85)),
    limitTokens: usable,
  };
  // A large advertised window must not postpone all maintenance until hundreds
  // of kilobytes accumulate. Conversely, small models need smaller batches.
  const fallback = Math.round(clamp(usable * .12 * bytesPerToken, 8192, 64000));
  const slice = Math.round(clamp(fallback * 1.5, 12000, Math.min(96000, config.contextChunkTokens * config.contextMaxSummaryCalls)));
  // Model summaries need room for source envelopes and an indivisible final
  // unit. Deterministic tool externalization does not consume summary calls.
  const summarySlice = Math.floor(Math.min(slice, config.contextChunkTokens * config.contextMaxSummaryCalls * .65));
  const planningTotal = projectedInput + outputReserve + safetyReserve;
  const pressure = planningTotal >= window * .65 || projectedInput >= inputReliability.triggerTokens;
  const resident = Math.round(clamp(usable * .08 * bytesPerToken, 12000, 48000));
  return { ...config, adaptive: true, inputReliability, planningTotal, pressure,
    contextWorkingLimitTokens: workingLimit,
    contextThresholdRatio: .65, contextFallbackTokens: fallback,
    contextGrowthTokens: Math.floor(fallback / 2), contextRearmTokens: Math.floor(fallback / 4),
    contextSliceTokens: slice, contextSummarySliceTokens: summarySlice, contextRetainMessages: pressure ? 4 : 6,
    contextWorksetMessages: pressure ? 4 : 6,
    contextResidentTokens: resident, contextTier1Tokens: Math.floor(resident / 2),
    contextMinFoldTokens: Math.round(clamp(resident / 4, 3000, 6000)),
    estimateBasis: 'model-window-and-visible-history-per-observed-input', exact: false };
}

