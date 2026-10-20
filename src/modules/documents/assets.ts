import path from 'node:path'
import type { LogoRef } from './domain/snapshot'

/** Copias del logo por contenido (decisión 12). Nunca se borran: un PDF viejo las sigue usando. */
export const ASSETS_DIR = path.join('documents', 'assets')

/** react-pdf no lee WebP: el PDF muestra solo el nombre de la empresa. */
export function logoAssetPath(filesDir: string, logo: LogoRef | null): string | null {
  if (!logo || logo.ext === 'webp') return null
  return path.join(filesDir, ASSETS_DIR, `${logo.sha256}.${logo.ext}`)
}
