/** Read-only ownership contract. External providers are selected by the owner, not detected. */
export function contextControl(config, settings) {
  const mode = config.autoContext === false ? 'external' : settings.contextMode;
  const active = config.enabled !== false && !settings.paused;
  return { version: 1, mode, requestedMode: settings.contextMode, epoch: settings.contextEpoch,
    reason: config.autoContext === false ? 'deployment-disabled' : 'owner-selected',
    automaticCompaction: mode === 'managed' && active && config.capture !== false && settings.captureEnabled,
    requestBudgetGate: mode === 'managed' && active,
    automaticRestore: mode === 'managed' && active,
    externalProviderDetected: false };
}
