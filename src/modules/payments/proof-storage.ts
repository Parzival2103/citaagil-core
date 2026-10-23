import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import path from 'node:path'

export const PROOFS_DIR = 'proofs'
export type ProofExt = 'jpg' | 'pdf'

export function proofRelativePath(id: string, ext: ProofExt): string {
  return `${PROOFS_DIR}/${id}.${ext}`
}

/** Resuelve dentro de `FILES_DIR/proofs`; cualquier ruta que se salga lanza (no es un error del usuario). */
function absolute(root: string, relativePath: string): string {
  const base = path.resolve(root, PROOFS_DIR)
  const full = path.resolve(root, relativePath)
  if (!full.startsWith(base + path.sep)) throw new Error('Ruta de comprobante fuera de su carpeta')
  return full
}

/** §8.2: temporal → `fsync` → `rename` atómico, igual que los PDF de documentos. */
export async function writeProofFile(
  root: string,
  id: string,
  ext: ProofExt,
  bytes: Uint8Array,
): Promise<string> {
  const relativePath = proofRelativePath(id, ext)
  const target = absolute(root, relativePath)
  await mkdir(path.dirname(target), { recursive: true })
  const tmp = `${target}.${randomUUID()}.tmp`
  const handle = await open(tmp, 'w')
  try {
    await handle.writeFile(bytes)
    await handle.sync()
  } finally {
    await handle.close()
  }
  await rename(tmp, target)
  return relativePath
}

export async function readProofFile(root: string, relativePath: string): Promise<Buffer | null> {
  try {
    return await readFile(absolute(root, relativePath))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function removeProofFile(root: string, relativePath: string): Promise<void> {
  await rm(absolute(root, relativePath), { force: true })
}
