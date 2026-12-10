import { describe, expect, it } from 'vitest'
import { paymentFieldName, readPaymentFields } from '@/app/(app)/payment-form'

function form(entries: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [key, value] of Object.entries(entries)) fd.set(key, value)
  return fd
}

describe('campos de un abono en el formulario', () => {
  it('el comprobante usa proofId, o payProofId en los formularios combinados', () => {
    expect(paymentFieldName('', 'proofId')).toBe('proofId')
    expect(paymentFieldName('pay', 'proofId')).toBe('payProofId')
  })

  it('lee el comprobante ya subido y lo omite si está vacío', () => {
    expect(
      readPaymentFields(form({ amount: '4500', method: 'TRANSFER', proofId: 'abc123' })),
    ).toEqual({ amount: '4500', method: 'TRANSFER', proofId: 'abc123' })
    expect(
      readPaymentFields(form({ payAmount: '10', payMethod: 'OTHER', payProofId: 'xyz' }), 'pay'),
    ).toEqual({ amount: '10', method: 'OTHER', proofId: 'xyz' })
    expect(readPaymentFields(form({ amount: '10', method: 'CASH', proofId: '  ' }))).toEqual({
      amount: '10',
      method: 'CASH',
    })
  })
})

describe('la garantía que viaja con el abono', () => {
  it('se lee solo cuando viene, también en los formularios combinados', () => {
    expect(
      readPaymentFields(form({ amount: '10', method: 'CASH', guaranteeAmount: '1000' })),
    ).toMatchObject({ guaranteeAmount: '1000' })
    expect(
      readPaymentFields(
        form({ payAmount: '10', payMethod: 'CASH', payGuaranteeAmount: '500' }),
        'pay',
      ),
    ).toMatchObject({ guaranteeAmount: '500' })
    expect(readPaymentFields(form({ amount: '10', method: 'CASH' }))).not.toHaveProperty(
      'guaranteeAmount',
    )
  })
})
