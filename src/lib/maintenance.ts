import { existsSync } from 'node:fs'
import path from 'node:path'

export const MAINTENANCE_FILE = 'MAINTENANCE'

let cache: { at: number; dir: string; on: boolean } | null = null

/** §10 P-20: `upgrade-remote.sh` marca la ventana con un archivo en el volumen de archivos. */
export function isMaintenance(
  now: number = Date.now(),
  dir: string = process.env.FILES_DIR ?? './files',
): boolean {
  if (cache && cache.dir === dir && now - cache.at < 2_000) return cache.on
  const on = existsSync(path.join(dir, MAINTENANCE_FILE))
  cache = { at: now, dir, on }
  return on
}

export function resetMaintenanceCache(): void {
  cache = null
}
