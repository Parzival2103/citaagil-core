import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { acceptGuarantee } from '@/usecases/review-guarantee'
import { guaranteeEvent, receive } from '../helpers/guarantee-seed'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import { owner, resetScheduling } from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })
const receipts = () =>
  prisma.issuedDocument.findMany({
    where: { kind: 'RECEIPT' },
    orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
  })
const snapshotOf = (doc: { dataSnapshot: unknown }) => {
  const snapshot = parseSnapshot(doc.dataSnapshot)
  if (snapshot.kind !== 'RECEIPT') throw new Error('foto inesperada')
  return snapshot
}

beforeEach(resetScheduling)
afterEach(removeTestProofFiles)

describe('recibos de la garantía (CA-31 b, g)', () => {
  it('el envío conjunto emite un solo recibo; el rechazo lo vuelve a emitir con la garantía', async () => {
    const { event } = await guaranteeEvent()
    const proof = await stageTestProof(owner)
    const { paymentId } = await registerPayment(owner, event.id, {
      ...key(),
      amount: '5000',
      method: 'TRANSFER',
      proofId: proof.proofId,
      guaranteeAmount: '1000',
    })
    await rejectPayment(owner, paymentId, { ...key(), reason: 'No llegó' })

    const [first, second, ...rest] = await receipts()
    expect(rest).toEqual([])
    expect(second!.supersedesId).toBe(first!.id)
    for (const doc of [first!, second!]) {
      expect(doc.guaranteeId).toBeNull()
      expect(snapshotOf(doc).guarantee).toEqual({
        amount: '100000',
        standalone: false,
        totalDelivered: '600000',
      })
    }
    expect(snapshotOf(second!).receipt.reviewStatus).toBe('REJECTED')
    expect(snapshotOf(first!).receipt.amount).toBe('500000')
  })

  it('la garantía sola tiene folio propio y al aceptarse se sustituye', async () => {
    const { event } = await guaranteeEvent()
    const { guaranteeId } = await receive(owner, event.id, { method: 'TRANSFER' })
    await acceptGuarantee(owner, guaranteeId, key())

    const [first, second] = await receipts()
    expect(first!.folio).toMatch(/^R-/)
    expect(first).toMatchObject({ guaranteeId, paymentId: null })
    expect(first!.originalOf).toBe(`RECEIPT:${guaranteeId}`)
    expect(second!.supersedesId).toBe(first!.id)
    expect(snapshotOf(second!)).toMatchObject({
      receipt: { paymentId: null, reviewStatus: 'ACCEPTED', amount: '100000' },
      guarantee: { standalone: true },
    })
  })
})
