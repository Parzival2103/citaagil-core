import { beforeEach, describe, expect, it } from 'vitest'
import { documentsQueries } from '@/modules/documents/queries'
import { seedPaidReceipt } from '../helpers/documents-seed'
import { owner, resetScheduling, sellerOf } from '../helpers/scheduling-seed'

describe('recibos del evento (§7.2, CA-1)', () => {
  beforeEach(resetScheduling)

  it('devuelve el recibo por pago', async () => {
    const { event, paymentId, doc } = await seedPaidReceipt()
    const receipts = await documentsQueries.receiptsForEvent(owner, event.id)
    expect(receipts.get(paymentId)).toEqual({ id: doc.id, folio: doc.folio, renderStatus: 'PENDING' })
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
