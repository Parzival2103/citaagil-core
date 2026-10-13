import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ValidationError } from '@/lib/errors'

const TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const

const EXTS = ['png', 'jpg', 'webp'] as const
const MAX_BYTES = 1_000_000

export type LogoExt = (typeof EXTS)[number]

function incomingName(ext: LogoExt): string {
  return `.incoming-logo.${ext}`
}

export function assertLogo(file: { type: string; size: number }): LogoExt {
  const ext = TYPES[file.type as keyof typeof TYPES]
  if (!ext) throw new ValidationError('El logo debe ser PNG, JPEG o WebP', 'logo')
  if (file.size > MAX_BYTES) throw new ValidationError('El logo no puede pasar de 1 MB', 'logo')
  return ext
}

/** Escribe un archivo entrante. No toca `brand/logo.*`. Devuelve la ruta final relativa. */
export async function stageLogoBytes(
  root: string,
  file: { type: string; size: number; bytes: Uint8Array },
): Promise<string> {
  const ext = assertLogo(file)
  const dir = path.join(root, 'brand')
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, incomingName(ext)), file.bytes)
  return `brand/logo.${ext}`
}

/** Sustituye el logo vigente y borra las otras extensiones. Solo después de confirmar. */
export async function publishStagedLogo(root: string, ext: LogoExt): Promise<void> {
  const dir = path.join(root, 'brand')
  await rename(path.join(dir, incomingName(ext)), path.join(dir, `logo.${ext}`))
  await Promise.all(
    EXTS.filter((other) => other !== ext).map((other) =>
      rm(path.join(dir, `logo.${other}`), { force: true }),
    ),
  )
}

/** Borra solo el archivo entrante. El logo vigente se queda. */
export async function discardStagedLogo(root: string, ext: LogoExt): Promise<void> {
  await rm(path.join(root, 'brand', incomingName(ext)), { force: true })
}
