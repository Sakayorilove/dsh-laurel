import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
/** Describe the actual installation only when its named manifest is readable; SDK tests may not have one. */
export function observedHostIdentity(env = process.env) {
  const root = typeof env.DSH_INSTALL_DIR === 'string' ? env.DSH_INSTALL_DIR : '';
  // Reobserve the bounded manifest: upgrades and rollback may replace it at the same path.
  let value = { host: 'unreported', hostIdentity: 'unreported' };
  if (root) {
    try {
      const path = join(root, 'package.json');
      if (statSync(path).size > 65536) throw new Error('Installation manifest is not bounded');
      const metadata = JSON.parse(readFileSync(path, 'utf8'));
      if (metadata.name === '@deepseek-ai/dsh' && typeof metadata.version === 'string' && /^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/u.test(metadata.version))
        value = { host: metadata.version, hostIdentity: 'installed-cli-manifest' };
    } catch { /* Unknown is intentional: never relabel the SDK cohort as the running host. */ }
  }
  return { ...value };
}
