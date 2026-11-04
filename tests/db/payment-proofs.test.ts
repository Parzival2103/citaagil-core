import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runMaintenanceCleanup } from '@/jobs/handlers/maintenance-cleanup'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { sha256 } from '@/modules/documents/domain/hash'
import { PROOF_MAX_UPLOAD_BYTES } from '@/modules/payments/domain/proof-file'
import { writeProofFile } from '@/modules/payments/proof-storage'
import { paymentsService } from '@/modules/payments/service'
import { openPaymentProof } from '@/usecases/open-payment-proof'
import { stagePaymentProof } from '@/usecases/stage-payment-proof'
import {
  listProofFiles,
  pdfBytes,
  pngBytes,
  removeTestProofFiles,
  stageTestProof,
} from '../helpers/proofs-seed'
import { owner, resetScheduling, seedEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'

async function pendingPayment(venueId: string) {
  const event = await seedEvent(venueId, { status: 'HOLD' })
  return prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 100_000n,
      method: 'TRANSFER',
      paidAt: new Date(),
      registeredById: 'u-seller',
      status: 'PENDING_REVIEW',
    },
  })
}

const attach = (proofId: string, paymentId: string, uploadedById = 'u-seller') =>
  withTx((tx) => paymentsService.attachProof(tx, { proofId, paymentId, uploadedById }))

describe('subir comprobantes (decisiones 11 y 12 de V6a)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('una imagen grande se compacta a JPEG de 2000 px y queda en espera con su hash', async () => {
    const big = new Uint8Array(
      await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#336699' } })
        .png()
        .toBuffer(),
    )
    const staged = await stagePaymentProof(sellerOf('v'), big)
    expect(staged.kind).toBe('IMAGE')
    const row = await prisma.paymentProof.findUniqueOrThrow({ where: { id: staged.proofId } })
    expect(row).toMatchObject({
      paymentId: null,
      attachedAt: null,
      uploadedById: 'u-seller',
      kind: 'IMAGE',
    })
    expect(row.path).toBe(`proofs/${staged.proofId}.jpg`)
    const stored = await readFile(path.resolve(env.FILES_DIR, row.path))
    expect(sha256(stored)).toBe(row.contentHash)
    expect(stored.byteLength).toBe(row.bytes)
    const meta = await sharp(stored).metadata()
    expect([meta.format, meta.width]).toEqual(['jpeg', 2000])
  })

  it('un PDF se guarda tal cual', async () => {
    const pdf = pdfBytes()
    const staged = await stagePaymentProof(owner, pdf)
    expect(staged).toMatchObject({ kind: 'PDF', bytes: pdf.byteLength })
    const row = await prisma.paymentProof.findUniqueOrThrow({ where: { id: staged.proofId } })
    expect(row.path).toBe(`proofs/${staged.proofId}.pdf`)
    expect(new Uint8Array(await readFile(path.resolve(env.FILES_DIR, row.path)))).toEqual(pdf)
  })

  it('un archivo inválido se rechaza sin dejar fila ni archivo', async () => {
    const before = await listProofFiles()
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>')
    await expect(stagePaymentProof(owner, html)).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'proof',
    })
    const huge = new Uint8Array(PROOF_MAX_UPLOAD_BYTES + 1)
    huge.set([0x25, 0x50, 0x44, 0x46, 0x2d])
    await expect(stagePaymentProof(owner, huge)).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(
      stagePaymentProof(owner, new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02])),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await prisma.paymentProof.count()).toBe(0)
    expect(await listProofFiles()).toEqual(before)
  })

  it('el actor de sistema no sube comprobantes', async () => {
    await expect(
      stagePaymentProof(systemCtx('worker:prueba'), await pngBytes()),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })
})

describe('adjuntar un comprobante a un abono', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('se adjunta una sola vez y solo quien lo subió', async () => {
    const venue = await seedVenue()
    const first = await pendingPayment(venue.id)
    const second = await pendingPayment(venue.id)
    const proof = await stageTestProof(sellerOf(venue.id))
    await expect(attach(proof.proofId, first.id, 'u-owner')).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'proofId',
    })
    await attach(proof.proofId, first.id)
    const row = await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof.proofId } })
    expect(row.paymentId).toBe(first.id)
    expect(row.attachedAt).toBeInstanceOf(Date)
    await expect(attach(proof.proofId, second.id)).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'proofId',
    })
    await expect(attach('no-existe', second.id)).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'proofId',
    })
  })
})

describe('abrir un comprobante (CA-1, decisión 14 y T-4)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  async function attached() {
    const venue = await seedVenue()
    const payment = await pendingPayment(venue.id)
    const proof = await stageTestProof(sellerOf(venue.id))
    await attach(proof.proofId, payment.id)
    return { venue, payment, proof }
  }

  it('P y el Vendedor del salón lo ven; otro salón recibe NOT_FOUND', async () => {
    const { venue, payment } = await attached()
    const other = await seedVenue({ name: 'Otro salón' })
    const asOwner = await openPaymentProof(owner, payment.id)
    expect(asOwner.contentType).toBe('image/jpeg')
    expect(asOwner.filename).toBe(`comprobante-${payment.id}.jpg`)
    expect(asOwner.bytes.byteLength).toBeGreaterThan(0)
    expect(
      (await openPaymentProof(sellerOf(venue.id), payment.id)).bytes.equals(asOwner.bytes),
    ).toBe(true)
    await expect(openPaymentProof(sellerOf(other.id), payment.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    await expect(openPaymentProof(owner, 'no-existe')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('un archivo que falta o que cambió se detecta', async () => {
    const { payment, proof } = await attached()
    const row = await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof.proofId } })
    const file = path.resolve(env.FILES_DIR, row.path)
    await writeFile(file, new Uint8Array([1, 2, 3]))
    await expect(openPaymentProof(owner, payment.id)).rejects.toMatchObject({
      code: 'PROOF_ALTERED',
    })
    await rm(file)
    await expect(openPaymentProof(owner, payment.id)).rejects.toMatchObject({
      code: 'PROOF_MISSING',
    })
  })
})

describe('limpieza de comprobantes en espera (decisión 11)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('borra los en espera de más de 24 h y conserva los recientes y los adjuntos', async () => {
    const venue = await seedVenue()
    const payment = await pendingPayment(venue.id)
    const now = new Date('2030-06-01T12:00:00Z')
    const old = new Date(now.getTime() - 25 * 3_600_000)
    const seed = async (id: string, createdAt: Date) => {
      const rel = await writeProofFile(env.FILES_DIR, id, 'pdf', pdfBytes())
      await prisma.paymentProof.create({
        data: {
          id,
          kind: 'PDF',
          path: rel,
          contentHash: 'h',
          bytes: 10,
          uploadedById: 'u-seller',
          createdAt,
        },
      })
      return path.resolve(env.FILES_DIR, rel)
    }
    const staleFile = await seed('stale-proof', old)
    const freshFile = await seed('fresh-proof', new Date(now.getTime() - 3_600_000))
    const attachedFile = await seed('attached-proof', old)
    await attach('attached-proof', payment.id)

    const result = await runMaintenanceCleanup(now)
    expect(result.stagedProofs).toBe(1)
    expect(
      (await prisma.paymentProof.findMany({ orderBy: { id: 'asc' } })).map((p) => p.id),
    ).toEqual(['attached-proof', 'fresh-proof'])
    await expect(stat(staleFile)).rejects.toThrow()
    await expect(stat(freshFile)).resolves.toBeTruthy()
    await expect(stat(attachedFile)).resolves.toBeTruthy()
  })

  it('si no se puede borrar un archivo la corrida sigue, deja su latido y cuenta solo lo borrado', async () => {
    const now = new Date('2030-06-01T12:00:00Z')
    const old = new Date(now.getTime() - 25 * 3_600_000)
    // `proofs/estorbo.pdf` es una carpeta: `rm` sin `recursive` falla con EISDIR.
    const blocked = path.resolve(env.FILES_DIR, 'proofs', 'estorbo.pdf')
    await mkdir(blocked, { recursive: true })
    const rel = await writeProofFile(env.FILES_DIR, 'good-proof', 'pdf', pdfBytes())
    await prisma.paymentProof.createMany({
      data: [
        {
          id: 'a-blocked',
          kind: 'PDF',
          path: 'proofs/estorbo.pdf',
          contentHash: 'h',
          bytes: 1,
          uploadedById: 'u-seller',
          createdAt: old,
        },
        {
          id: 'b-good',
          kind: 'PDF',
          path: rel,
          contentHash: 'h',
          bytes: 1,
          uploadedById: 'u-seller',
          createdAt: old,
        },
      ],
    })
    try {
      const result = await runMaintenanceCleanup(now)
      expect(result.stagedProofs).toBe(1)
      expect(await prisma.paymentProof.count()).toBe(0)
      await expect(stat(path.resolve(env.FILES_DIR, rel))).rejects.toThrow()
      expect(
        await prisma.workerHeartbeat.findUnique({ where: { name: 'maintenance.cleanup' } }),
      ).not.toBeNull()
    } finally {
      await rm(blocked, { recursive: true, force: true })
    }
  })
})
