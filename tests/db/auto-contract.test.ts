import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { settingsService } from '@/modules/settings/service'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { registerPayment } from '@/usecases/register-payment'
import { testDatabaseUrl } from '../helpers/db'
import { CONTRACT_BODY_V1, STATEMENT_BODY_V1 } from '../helpers/document-snapshots'
import { renderJobs } from '../helpers/documents-seed'
import {
  adminOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

/** HOLD vigente, contratado 15 000.00, anticipo 30 % = 4 500.00. */
async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  return { venue, event }
}

const contractsOf = (eventId: string) =>
  prisma.issuedDocument.findMany({ where: { eventId, kind: 'CONTRACT' }, orderBy: { issuedAt: 'asc' } })

describe('contrato automático al confirmar (O-02, §3.2)', () => {
  beforeEach(resetScheduling)

  it('las plantillas sembradas son las de los fixtures', async () => {
    const active = await prisma.documentTemplate.findMany({ where: { isActive: true } })
    expect(active.find((t) => t.kind === 'CONTRACT')?.body).toBe(CONTRACT_BODY_V1)
    expect(active.find((t) => t.kind === 'STATEMENT')?.body).toBe(STATEMENT_BODY_V1)
  })

  it('el abono que confirma emite recibo y contrato PENDING en la misma transacción', async () => {
    const { venue, event } = await heldEvent()
    const result = await registerPayment(sellerOf(venue.id), event.id, pay('4500.00'))
    expect(result.confirmed).toBe(true)
    const [contract, ...rest] = await contractsOf(event.id)
    expect(rest).toHaveLength(0)
    expect(contract).toMatchObject({
      renderStatus: 'PENDING',
      originalOf: `CONTRACT:${event.id}`,
      supersedesId: null,
      issuedById: 'u-seller',
      paymentId: null,
    })
    expect(contract?.folio).toMatch(/^C-\d{6}$/)
    const snapshot = parseSnapshot(contract?.dataSnapshot)
    expect(snapshot).toMatchObject({ kind: 'CONTRACT', supersedes: null })
    expect(snapshot.event.statusLabel).toBe('Confirmado')
    expect(snapshot.balance.collected).toBe('450000')
    expect(await renderJobs(contract!.id)).toBe(1)
    expect(await prisma.issuedDocument.count({ where: { eventId: event.id, kind: 'RECEIPT' } })).toBe(1)
  })

  it('un abono que no confirma no emite contrato', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, pay('1000.00'))
    expect(await contractsOf(event.id)).toHaveLength(0)
  })

  it('"Confirmar sin anticipo" también lo emite', async () => {
    const { venue, event } = await heldEvent()
    await confirmWithoutDeposit(adminOf(venue.id), event.id, { reason: 'Confirmado por teléfono' })
    const contracts = await contractsOf(event.id)
    expect(contracts.map((c) => [c.issuedById, c.renderStatus])).toEqual([['u-admin', 'PENDING']])
  })

  it('con el interruptor apagado no se emite; solo el propietario lo cambia', async () => {
    const { venue, event } = await heldEvent()
    await expect(
      settingsService.updateSettings(adminOf(venue.id), { autoIssueContract: false }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await settingsService.updateSettings(owner, { autoIssueContract: false })
    await registerPayment(owner, event.id, pay('4500.00'))
    expect(await contractsOf(event.id)).toHaveLength(0)
  })

  it('decisión 5: con el módulo apagado se emite igual', async () => {
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { commissions: true, expenses: true, notifications: true, documents: false } },
    })
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, pay('4500.00'))
    expect(await contractsOf(event.id)).toHaveLength(1)
  })

  it('CA-16 (a): dos abonos simultáneos que confirman → un solo contrato', async () => {
    const { event } = await heldEvent()
    await prisma.settings.update({
      where: { id: 1 },
      data: { depositRuleType: 'FIXED', depositRuleValue: 500_000n },
    })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const a = registerPayment(owner, event.id, pay('3000.00'))
      await waitForLockWait(observer, 1)
      const b = registerPayment(owner, event.id, pay('3000.00'))
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      expect([await a, await b].map((r) => r.confirmed)).toEqual([false, true])
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await contractsOf(event.id)).toHaveLength(1)
    expect(await prisma.issuedDocument.count({ where: { eventId: event.id, kind: 'RECEIPT' } })).toBe(2)
  })
})
