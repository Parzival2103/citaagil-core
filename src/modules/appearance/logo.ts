import { createHash, randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { ValidationError } from '@/lib/errors'
import { ASSETS_DIR } from '@/modules/documents/assets'

const TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const

const EXTS = ['png', 'jpg', 'webp'] as const
const MAX_BYTES = 1_000_000

export type LogoExt = (typeof EXTS)[number]

/** Identifica un archivo entrante concreto. Cada llamada a `stageLogoBytes` genera uno nuevo,
 *  así dos guardados a la vez (mismo tipo de archivo) nunca comparten el mismo nombre en disco. */
export type StagedLogo = { ext: LogoExt; token: string }

function incomingName(staged: StagedLogo): string {
  return `.incoming-logo.${staged.token}.${staged.ext}`
}

export function assertLogo(file: { type: string; size: number }): LogoExt {
  const ext = TYPES[file.type as keyof typeof TYPES]
  if (!ext) throw new ValidationError('El logo debe ser PNG, JPEG o WebP', 'logo')
  if (file.size > MAX_BYTES) throw new ValidationError('El logo no puede pasar de 1 MB', 'logo')
  return ext
}

/** Escribe un archivo entrante con nombre único. No toca `brand/logo.*`. */
export async function stageLogoBytes(
  root: string,
  file: { type: string; size: number; bytes: Uint8Array },
): Promise<StagedLogo> {
  const ext = assertLogo(file)
  const staged: StagedLogo = { ext, token: randomUUID() }
  const dir = path.join(root, 'brand')
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, incomingName(staged)), file.bytes)
  return staged
}

/** Sustituye el logo vigente y borra las otras extensiones. Se llama antes de confirmar la
 *  transacción: así la base nunca guarda un `logoPath` que apunte a un archivo que no existe. */
export async function publishStagedLogo(root: string, staged: StagedLogo): Promise<void> {
  const dir = path.join(root, 'brand')
  await rename(path.join(dir, incomingName(staged)), path.join(dir, `logo.${staged.ext}`))
  await Promise.all(
    EXTS.filter((other) => other !== staged.ext).map((other) =>
      rm(path.join(dir, `logo.${other}`), { force: true }),
    ),
  )
}

/** Borra solo el archivo entrante. El logo vigente se queda. */
export async function discardStagedLogo(root: string, staged: StagedLogo): Promise<void> {
  await rm(path.join(root, 'brand', incomingName(staged)), { force: true })
}

/**
 * Decisión 12 de V4: copia del logo por contenido para los PDF. No se borra nunca; un documento
 * emitido sigue apuntando a su hash aunque el logo vigente cambie. Devuelve el sha256.
 */
export async function publishLogoAsset(
  root: string,
  bytes: Uint8Array,
  ext: LogoExt,
): Promise<string> {
  const sha = createHash('sha256').update(bytes).digest('hex')
  const dir = path.join(root, ASSETS_DIR)
  await mkdir(dir, { recursive: true })
  const target = path.join(dir, `${sha}.${ext}`)
  const tmp = `${target}.${randomUUID()}.tmp`
  await writeFile(tmp, bytes)
  await rename(tmp, target)
  return sha
}
