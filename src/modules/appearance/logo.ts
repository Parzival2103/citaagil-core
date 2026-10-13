import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { env } from '@/lib/config'
import { ValidationError } from '@/lib/errors'

const TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const

const EXTS = ['png', 'jpg', 'webp'] as const
const MAX_BYTES = 1_000_000

export function assertLogo(file: { type: string; size: number }): 'png' | 'jpg' | 'webp' {
  const ext = TYPES[file.type as keyof typeof TYPES]
  if (!ext) throw new ValidationError('El logo debe ser PNG, JPEG o WebP', 'logo')
  if (file.size > MAX_BYTES) throw new ValidationError('El logo no puede pasar de 1 MB', 'logo')
  return ext
}

/** Escribe `brand/logo.<ext>` bajo `env.FILES_DIR` y devuelve esa ruta relativa. */
export async function saveLogo(file: File): Promise<string> {
  const ext = assertLogo({ type: file.type, size: file.size })
  const dir = path.join(env.FILES_DIR, 'brand')
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, `logo.${ext}`), Buffer.from(await file.arrayBuffer()))
  await Promise.all(
    EXTS.filter((other) => other !== ext).map((other) =>
      rm(path.join(dir, `logo.${other}`), { force: true }),
    ),
  )
  return `brand/logo.${ext}`
}
