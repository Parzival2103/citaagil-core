import { describe, expect, it } from 'vitest'
import { commissionEntryLabel } from '@/modules/commissions/entry-labels'

describe('commissionEntryLabel', () => {
  it('rotula el asiento de comisión que suma como «Comisión generada» (H-0015)', () => {
    expect(commissionEntryLabel('ACCRUAL', 'PAYMENT')).toBe('Comisión generada')
  })

  it('conserva las demás etiquetas', () => {
    expect(commissionEntryLabel('REFUND_ADJ', 'REFUND')).toBe('Ajuste por devolución')
    expect(commissionEntryLabel('MANUAL_ADJ', 'MANUAL')).toBe('Ajuste manual')
    expect(commissionEntryLabel('PAYOUT', 'COMMISSION_PAYMENT')).toBe('Pago')
    expect(commissionEntryLabel('REVERSAL', 'COMMISSION_PAYMENT_VOID')).toBe('Anulación de pago')
    expect(commissionEntryLabel('REVERSAL', 'REVERSAL')).toBe('Anulación')
  })
})
