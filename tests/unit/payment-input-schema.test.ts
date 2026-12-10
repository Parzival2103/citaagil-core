import { describe, expect, it } from 'vitest'
import { ValidationError } from '@/lib/errors'
import { paymentInputSchema, toPaymentDraft } from '@/modules/payments/schemas'

describe('garantía en la entrada de un abono', () => {
  it('llega en centavos solo cuando viene', () => {
    const base = { amount: '10', method: 'CASH' } as const
    expect(toPaymentDraft({ ...base, guaranteeAmount: '1,000' }).guaranteeAmount).toBe(100_000n)
    expect(toPaymentDraft(base)).not.toHaveProperty('guaranteeAmount')
    for (const guaranteeAmount of ['0', 'abc']) {
      expect(() => toPaymentDraft({ ...base, guaranteeAmount })).toThrow(
        expect.objectContaining({ field: 'guaranteeAmount' }),
      )
    }
  })
})

describe('comprobante en la entrada de un abono', () => {
  it('un proofId vacío cuenta como ausente (el efectivo lo ignora)', () => {
    expect(
      paymentInputSchema.safeParse({ amount: '10', method: 'CASH', proofId: '' }).success,
    ).toBe(true)
    expect(toPaymentDraft({ amount: '10', method: 'CASH', proofId: '' }).proofId).toBeNull()
    expect(toPaymentDraft({ amount: '10', method: 'CASH', proofId: 'abc' }).proofId).toBeNull()
  })

  it('transferencia sin comprobante, o con uno vacío, pide adjuntarlo en español', () => {
    for (const proofId of [undefined, '', '   ']) {
      expect(() => toPaymentDraft({ amount: '10', method: 'TRANSFER', proofId })).toThrow(
        new ValidationError('Adjunta el comprobante del abono', 'proofId'),
      )
    }
  })

  it('un comprobante demasiado largo se avisa en español', () => {
    const result = paymentInputSchema.safeParse({
      amount: '10',
      method: 'TRANSFER',
      proofId: 'x'.repeat(65),
    })
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues[0]!.message).toBe('El comprobante no es válido')
  })

  it('conserva el comprobante de una transferencia', () => {
    expect(toPaymentDraft({ amount: '10', method: 'TRANSFER', proofId: ' abc ' }).proofId).toBe(
      'abc',
    )
  })
})
