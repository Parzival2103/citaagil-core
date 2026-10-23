import { describe, expect, it } from 'vitest'
import { paymentStatusDisplay } from '@/modules/payments/domain/labels'

describe('presentación del estado de un abono en listas con importe', () => {
  it('un abono registrado se ve como importe ordinario', () => {
    expect(paymentStatusDisplay('POSTED')).toEqual({ struck: false, label: null })
  })

  it('un abono en revisión no se tacha pero lleva su etiqueta (no cuenta como cobrado)', () => {
    expect(paymentStatusDisplay('PENDING_REVIEW')).toEqual({ struck: false, label: 'En revisión' })
  })

  it('un abono rechazado se tacha y lleva su etiqueta', () => {
    expect(paymentStatusDisplay('REJECTED')).toEqual({ struck: true, label: 'Rechazado' })
  })

  it('un abono anulado se tacha y lleva su etiqueta', () => {
    expect(paymentStatusDisplay('REVERSED')).toEqual({ struck: true, label: 'Anulado' })
  })
})
