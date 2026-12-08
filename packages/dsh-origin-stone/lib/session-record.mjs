import * as legacySession from '@deepseek-ai/dsh-session';

// The 0.2.3 prereleases moved the persistent record helper to the session store.
export const appendPluginRecord = legacySession.appendPluginRecord
  ?? (await import('@deepseek-ai/dsh-session-store')).appendPluginRecord;
