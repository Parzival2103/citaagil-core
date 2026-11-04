import { describe, expect, it } from 'vitest'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/modules/payments/domain/labels'
import {
  canTransition,
  holdExpiredForReview,
  initialStatus,
  requiresProof,
  reviewStatusOf,
} from '@/modules/payments/domain/review'

describe('estado inicial del abono (decisión 3 de V6a)', () => {
  it('solo el efectivo cuenta al momento; transferencia y «depósito u otro» piden comprobante', () => {
    expect(requiresProof('CASH')).toBe(false)
    expect(requiresProof('TRANSFER')).toBe(true)
    expect(requiresProof('OTHER')).toBe(true)
    expect(initialStatus('CASH')).toBe('POSTED')
    expect(initialStatus('TRANSFER')).toBe('PENDING_REVIEW')
    expect(initialStatus('OTHER')).toBe('PENDING_REVIEW')
  })

  it('OTHER se llama «Depósito u otro»', () => {
    expect(PAYMENT_METHOD_LABEL).toEqual({
      CASH: 'Efectivo',
      TRANSFER: 'Transferencia',
      OTHER: 'Depósito u otro',
    })
    expect(PAYMENT_STATUS_LABEL.PENDING_REVIEW).toBe('En revisión')
    expect(PAYMENT_STATUS_LABEL.REJECTED).toBe('Rechazado')
  })
})

describe('transiciones del abono (I-03)', () => {
  it('PENDING_REVIEW → POSTED | REJECTED y POSTED → REVERSED; nada más', () => {
    expect(canTransition('PENDING_REVIEW', 'POSTED')).toBe(true)
    expect(canTransition('PENDING_REVIEW', 'REJECTED')).toBe(true)
    expect(canTransition('POSTED', 'REVERSED')).toBe(true)
    expect(canTransition('PENDING_REVIEW', 'REVERSED')).toBe(false)
    expect(canTransition('POSTED', 'PENDING_REVIEW')).toBe(false)
    expect(canTransition('REJECTED', 'POSTED')).toBe(false)
    expect(canTransition('REVERSED', 'POSTED')).toBe(false)
    expect(canTransition('POSTED', 'POSTED')).toBe(false)
  })

  it('la palabra del recibo sale del estado del abono', () => {
    expect(reviewStatusOf('PENDING_REVIEW')).toBe('PENDING')
    expect(reviewStatusOf('POSTED')).toBe('ACCEPTED')
    expect(reviewStatusOf('REVERSED')).toBe('ACCEPTED')
    expect(reviewStatusOf('REJECTED')).toBe('REJECTED')
  })
})

describe('apartado vencido solo por esperar la revisión (decisión 6 bis)', () => {
  const expiresAt = new Date('2030-03-10T12:00:00Z')
  it('sin vencimiento o aún vigente → no está vencido', () => {
    const recordedAt = new Date('2030-03-09T12:00:00Z')
    expect(holdExpiredForReview({ holdExpiresAt: null, now: expiresAt, recordedAt })).toBe(false)
    expect(
      holdExpiredForReview({
        holdExpiresAt: expiresAt,
        now: new Date('2030-03-10T11:59:59Z'),
        recordedAt,
      }),
    ).toBe(false)
  })

  it('vencido ahora, pero el abono se registró antes del vencimiento → se trata como vigente', () => {
    expect(
      holdExpiredForReview({
        holdExpiresAt: expiresAt,
        now: new Date('2030-03-12T09:00:00Z'),
        recordedAt: new Date('2030-03-10T11:59:00Z'),
      }),
    ).toBe(false)
  })

  it('vencido y el abono se registró después del vencimiento → sigue vencido', () => {
    expect(
      holdExpiredForReview({
        holdExpiresAt: expiresAt,
        now: new Date('2030-03-12T09:00:00Z'),
        recordedAt: new Date('2030-03-10T12:00:00Z'),
      }),
    ).toBe(true)
  })
})
