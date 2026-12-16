import { homedir } from 'node:os'
import { join } from 'node:path'
import { mountPresentation } from './ui-preferences.js'

export function apply(ctx) {
  const profile = ctx.get('profileContext')
  if (profile?.startedBundles?.includes('laurel-center')) {
    throw new Error('请先停用旧版 Laurel 控制中心，重启 DSH 后再启用外观。')
  }
  // Keep the original profile key, wallpaper directory and share format.
  const dir = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'laurel-center')
  mountPresentation(ctx, dir, profile?.dir || profile?.name || 'default')
}
