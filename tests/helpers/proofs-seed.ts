import { readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { PROOFS_DIR } from '@/modules/payments/proof-storage'
import { stagePaymentProof, type StagedProof } from '@/usecases/stage-payment-proof'

export async function pngBytes(width = 64, height = 48): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp({ create: { width, height, channels: 3, background: '#2255aa' } })
      .png()
      .toBuffer(),
  )
}

export const pdfBytes = (): Uint8Array =>
  new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')

export async function stageTestProof(ctx: Ctx): Promise<StagedProof> {
  return stagePaymentProof(ctx, await pngBytes())
}

/** Archivos que hay ahora en `FILES_DIR/proofs` (vacío si la carpeta no existe). */
export async function listProofFiles(): Promise<string[]> {
  try {
    return (await readdir(path.join(env.FILES_DIR, PROOFS_DIR))).sort()
  } catch {
    return []
  }
}

/**
 * Borra solo los archivos de los comprobantes que las pruebas dejaron en la base (llámalo en
 * `afterEach`, antes de que `truncateAll` vacíe las filas). No toca nada más de `FILES_DIR`.
 */
export async function removeTestProofFiles(): Promise<void> {
  const rows = await prisma.paymentProof.findMany({ select: { path: true } })
  await Promise.all(rows.map((r) => rm(path.resolve(env.FILES_DIR, r.path), { force: true })))
}
