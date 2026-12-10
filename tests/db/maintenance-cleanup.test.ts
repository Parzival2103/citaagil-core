import { mkdir, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { runMaintenanceCleanup } from '@/jobs/handlers/maintenance-cleanup'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { truncateAll } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

const DAY = 86_400_000

/** Evita que `.tmp` de una corrida anterior inflen `renderTemps` cuando `now` es futuro. */
async function clearRenderTemps(): Promise<void> {
  for (const dir of [
    path.join(env.FILES_DIR, 'documents'),
    path.join(env.FILES_DIR, 'documents', 'assets'),
    path.join(env.FILES_DIR, 'proofs'),
  ]) {
    let names: string[]
    try {
      names = await readdir(dir)
    } catch {
      continue
    }
    await Promise.all(
      names.filter((n) => n.endsWith('.tmp')).map((n) => rm(path.join(dir, n), { force: true })),
    )
  }
}

describe('maintenance.cleanup (§8.3)', () => {
  beforeEach(async () => {
    await truncateAll()
    await clearRenderTemps()
  })

  it('borra claves idempotentes y latidos de más de 30 días; conserva lo reciente', async () => {
    const now = new Date('2030-06-01T12:00:00Z')
    await prisma.idempotencyRecord.createMany({
      data: [
        {
          scope: 'event.hold',
          key: 'vieja',
          requestHash: 'h',
          createdAt: new Date(now.getTime() - 31 * DAY),
        },
        {
          scope: 'event.hold',
          key: 'reciente',
          requestHash: 'h',
          createdAt: new Date(now.getTime() - 29 * DAY),
        },
      ],
    })
    await prisma.workerHeartbeat.createMany({
      data: [
        { name: 'cola.retirada', lastRunAt: new Date(now.getTime() - 31 * DAY) },
        { name: 'holds.expire', lastRunAt: new Date(now.getTime() - 60_000) },
      ],
    })
    expect(await runMaintenanceCleanup(now)).toEqual({
      idempotency: 1,
      heartbeats: 1,
      renderTemps: 0,
      stagedProofs: 0,
    })
    expect((await prisma.idempotencyRecord.findMany()).map((r) => r.key)).toEqual(['reciente'])
    expect(
      (await prisma.workerHeartbeat.findMany({ orderBy: { name: 'asc' } })).map((h) => h.name),
    ).toEqual(['holds.expire', 'maintenance.cleanup'])
  })

  it('§8.3: borra los temporales de render de más de un día y deja los recientes', async () => {
    const dir = path.join(env.FILES_DIR, 'documents')
    await mkdir(dir, { recursive: true })
    const old = path.join(dir, 'viejo.pdf.tmp')
    const fresh = path.join(dir, 'reciente.pdf.tmp')
    await writeFile(old, 'x')
    await writeFile(fresh, 'x')
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000)
    await utimes(old, twoDaysAgo, twoDaysAgo)
    const result = await runMaintenanceCleanup(new Date())
    expect(result.renderTemps).toBe(1)
    await expect(stat(old)).rejects.toThrow()
    await expect(stat(fresh)).resolves.toBeTruthy()
    await rm(fresh)
  })

  it('V6a: borra los .tmp de comprobantes de más de un día (escritura que se cortó) y deja los recientes', async () => {
    const dir = path.join(env.FILES_DIR, 'proofs')
    await mkdir(dir, { recursive: true })
    const old = path.join(dir, 'viejo.pdf.abc.tmp')
    const fresh = path.join(dir, 'reciente.pdf.abc.tmp')
    await writeFile(old, 'x')
    await writeFile(fresh, 'x')
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000)
    await utimes(old, twoDaysAgo, twoDaysAgo)
    const result = await runMaintenanceCleanup(new Date())
    expect(result.renderTemps).toBe(1)
    await expect(stat(old)).rejects.toThrow()
    await expect(stat(fresh)).resolves.toBeTruthy()
    await rm(fresh)
  })

  it('un comprobante adjunto a una garantía no se borra aunque tenga más de un día', async () => {
    await resetScheduling()
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'HOLD' })
    const guarantee = await prisma.damageGuarantee.create({
      data: {
        eventId: event.id,
        amount: 100_000n,
        method: 'TRANSFER',
        receivedAt: new Date(),
        registeredById: 'u-seller',
        status: 'PENDING_REVIEW',
      },
    })
    const proof = await prisma.paymentProof.create({
      data: {
        guaranteeId: guarantee.id,
        kind: 'PDF',
        path: 'proofs/garantia.pdf',
        contentHash: 'h',
        bytes: 1,
        uploadedById: 'u-seller',
        createdAt: new Date(Date.now() - 2 * DAY),
      },
    })
    await runMaintenanceCleanup(new Date())
    await expect(prisma.paymentProof.count({ where: { id: proof.id } })).resolves.toBe(1)
  })
})
