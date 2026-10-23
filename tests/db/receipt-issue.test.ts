import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { resolveMarkers } from '@/modules/documents/domain/markers'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { lockEventInScope } from '@/modules/events/lock'
import { toPaymentDraft } from '@/modules/payments/schemas'
import { holdEvent } from '@/usecases/hold-event'
import { issueReceiptInTx } from '@/usecases/issue-document'
import { postPaymentInTx } from '@/usecases/post-payment'
import { registerPayment } from '@/usecases/register-payment'
import { renderJobs, seedPaidReceipt } from '../helpers/documents-seed'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

describe('recibo en la transacción del abono (§5.4, CA-4, CA-20)', () => {
  beforeEach(resetScheduling)

  it('el abono deja un RECEIPT PENDING con su snapshot y su trabajo, aunque no haya worker', async () => {
    const { event, paymentId, doc } = await seedPaidReceipt({ ctx: (v) => sellerOf(v) })
    expect(doc).toMatchObject({
      kind: 'RECEIPT',
      eventId: event.id,
      paymentId,
      renderStatus: 'PENDING',
      renderAttempts: 0,
      templateVersion: 1,
      layoutVersion: 1,
      issuedById: 'u-seller',
      originalOf: `RECEIPT:${paymentId}`,
      supersedesId: null,
    })
    expect(doc.folio).toMatch(/^R-\d{6}$/)
    const snapshot = parseSnapshot(doc.dataSnapshot)
    expect(snapshot.kind).toBe('RECEIPT')
    if (snapshot.kind !== 'RECEIPT') return
    expect(snapshot.receipt).toMatchObject({
      paymentId,
      amount: '100000',
      amountInWords: 'MIL PESOS 00/100 M.N.',
      methodLabel: 'Efectivo',
      registeredByName: 'Vendedora',
      // V6a (D-27): el efectivo cuenta al momento, así que su recibo sale «Aceptado».
      reviewStatus: 'ACCEPTED',
    })
    // Saldo después del abono, leído bajo el candado.
    expect(snapshot.balance).toMatchObject({
      contracted: '1500000',
      collected: '100000',
      pending: '1400000',
    })
    expect(snapshot.event.statusLabel).toBe('Apartado')
    expect(await renderJobs(doc.id)).toBe(1)
    const audit = await prisma.auditLog.findMany({ where: { entity: 'IssuedDocument', entityId: doc.id } })
    expect(audit.map((a) => a.action)).toEqual(['document.issue'])
  })

  it('CA-4: la misma clave no emite un segundo recibo', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    const input = { idempotencyKey: randomUUID(), amount: '500.00', method: 'CASH' as const }
    const first = await registerPayment(owner, event.id, input)
    expect(await registerPayment(owner, event.id, input)).toEqual(first)
    expect(await prisma.issuedDocument.count({ where: { eventId: event.id } })).toBe(1)
  })

  it('folios crecientes: un recibo por abono', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    for (const amount of ['100.00', '200.00']) {
      await registerPayment(owner, event.id, { idempotencyKey: randomUUID(), amount, method: 'CASH' })
    }
    const folios = (
      await prisma.issuedDocument.findMany({ where: { eventId: event.id }, orderBy: { folio: 'asc' } })
    ).map((d) => Number(d.folio.slice(2)))
    expect(folios).toHaveLength(2)
    expect(folios[1]).toBeGreaterThan(folios[0]!)
  })

  it('CA-21: si la transacción falla después del recibo, no queda ni fila ni trabajo', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    const before = await renderJobs()
    await expect(
      withTx(async (tx) => {
        await lockEventInScope(tx, owner, event.id)
        await postPaymentInTx(tx, owner, event.id, toPaymentDraft({ amount: '100.00', method: 'CASH' }))
        throw new Error('rollback')
      }),
    ).rejects.toThrow('rollback')
    expect(await prisma.payment.count()).toBe(0)
    expect(await prisma.issuedDocument.count()).toBe(0)
    expect(await renderJobs()).toBe(before)
  })

  it('"Apartar y abonar" también emite el recibo', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
    })
    const result = await holdEvent(sellerOf(venue.id), event.id, {
      idempotencyKey: randomUUID(),
      payment: { amount: '4500.00', method: 'CASH', reference: 'SPEI 123' },
    })
    expect(result.payment).toMatchObject({ confirmed: true })
    const doc = await prisma.issuedDocument.findFirstOrThrow({ where: { eventId: event.id } })
    const snapshot = parseSnapshot(doc.dataSnapshot)
    expect(snapshot.event.statusLabel).toBe('Confirmado')
  })

  it('decisión 5: con el módulo de documentos apagado el recibo se emite igual', async () => {
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { commissions: true, expenses: true, notifications: true, documents: false } },
    })
    const { doc } = await seedPaidReceipt()
    expect(doc.renderStatus).toBe('PENDING')
  })

  it('CA-23: el actor de sistema no emite', async () => {
    const { event, paymentId } = await seedPaidReceipt()
    await expect(
      withTx((tx) => issueReceiptInTx(tx, systemCtx('worker:prueba'), { eventId: event.id, paymentId, reviewStatus: 'ACCEPTED' })),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('toda plantilla activa resuelve sus marcadores con un snapshot real', async () => {
    const { doc } = await seedPaidReceipt()
    const snapshot = parseSnapshot(doc.dataSnapshot)
    const templates = await prisma.documentTemplate.findMany({ where: { isActive: true } })
    expect(templates).toHaveLength(3)
    for (const t of templates) {
      const text = resolveMarkers(t.body, { snapshot, folio: 'X-000001' })
      expect(text).not.toContain('{{')
    }
  })
})
