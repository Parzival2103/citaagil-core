import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { env } from '@/lib/config'

/**
 * Lee el logo guardado y lo devuelve como data URL, o `null` si no hay logo, si la ruta
 * sale de `FILES_DIR`, si la extensión no es de imagen soportada o si el archivo no existe.
 */
export async function logoDataUrl(logoPath: string | null): Promise<string | null> {
  if (!logoPath) return null
  const root = path.resolve(env.FILES_DIR)
  const full = path.resolve(root, logoPath)
  if (full !== root && !full.startsWith(`${root}${path.sep}`)) return null
  try {
    const bytes = await readFile(full)
    const ext = path.extname(full).toLowerCase()
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
            ? 'image/webp'
            : null
    if (!mime) return null
    return `data:${mime};base64,${bytes.toString('base64')}`
  } catch {
    return null
  }
}
