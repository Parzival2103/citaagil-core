import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { documentsQueries } from '@/modules/documents/queries'
import { reissueContract } from '@/usecases/issue-contract'
import { registerPayment } from '@/usecases/register-payment'
import { seedPaidReceipt } from '../helpers/documents-seed'
import { adminOf, owner, resetScheduling, sellerOf } from '../helpers/scheduling-seed'

describe('recibos del evento (§7.2, CA-1)', () => {
  beforeEach(resetScheduling)

  it('devuelve el recibo por pago', async () => {
    const { event, paymentId, doc } = await seedPaidReceipt()
    const receipts = await documentsQueries.receiptsForEvent(owner, event.id)
    expect(receipts.get(paymentId)).toEqual({
      id: doc.id,
      folio: doc.folio,
      renderStatus: 'PENDING',
    })
    expect(await documentsQueries.pendingRenderIds()).toEqual([doc.id])
  })

  it('fuera de alcance no revela nada', async () => {
    const a = await seedPaidReceipt({ venueName: 'Salón A' })
    const b = await seedPaidReceipt({ venueName: 'Salón B' })
    await expect(
      documentsQueries.receiptsForEvent(sellerOf(a.venue.id), b.event.id),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})

describe('documentos del evento (§7.2)', () => {
  beforeEach(resetScheduling)

  it('lista la cadena de contratos con quién sustituye a quién, más recibos', async () => {
    const { venue, event } = await seedPaidReceipt()
    await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '3500.00',
      method: 'CASH',
    })
    const v2 = await reissueContract(adminOf(venue.id), event.id, {
      idempotencyKey: randomUUID(),
      reason: 'Cambió el horario',
    })
    const rows = await documentsQueries.forEvent(owner, event.id)
    const contracts = rows.filter((r) => r.kind === 'CONTRACT')
    expect(contracts).toHaveLength(2)
    expect(contracts[0]?.supersededByFolio).toBe(v2.folio)
    expect(contracts[1]).toMatchObject({
      folio: v2.folio,
      supersededByFolio: null,
      reason: 'Cambió el horario',
    })
    expect(rows.filter((r) => r.kind === 'RECEIPT')).toHaveLength(2)
    expect(rows.every((r, i) => i === 0 || r.issuedAt >= rows[i - 1]!.issuedAt)).toBe(true)
  })

  it('fuera de alcance no revela nada', async () => {
    const a = await seedPaidReceipt({ venueName: 'Salón A' })
    const b = await seedPaidReceipt({ venueName: 'Salón B' })
    await expect(documentsQueries.forEvent(sellerOf(a.venue.id), b.event.id)).rejects.toMatchObject(
      {
        code: 'FORBIDDEN',
      },
    )
  })
})
