import { describe, expect, it } from 'vitest'
import { nonMonetaryFields } from '@/modules/events/domain/non-monetary'

describe('datos no monetarios (§4.3, I-02b)', () => {
  it('borrador y cotizado: todo, fecha incluida', () => {
    expect(nonMonetaryFields('SELLER', 'QUOTED')).toEqual({
      editable: true,
      date: true,
      type: true,
    })
  })
  it('apartado: todos, sin fecha (se reprograma)', () => {
    expect(nonMonetaryFields('SELLER', 'HOLD')).toEqual({ editable: true, date: false, type: true })
  })
  it('confirmado: P/A sin fecha; V solo asistentes y notas', () => {
    expect(nonMonetaryFields('ADMIN', 'CONFIRMED')).toEqual({
      editable: true,
      date: false,
      type: true,
    })
    expect(nonMonetaryFields('SELLER', 'CONFIRMED')).toEqual({
      editable: true,
      date: false,
      type: false,
    })
  })
  it('realizado, cancelado y vencido: nada', () => {
    for (const status of ['COMPLETED', 'CANCELLED', 'EXPIRED'] as const) {
      expect(nonMonetaryFields('OWNER', status)).toEqual({
        editable: false,
        date: false,
        type: false,
      })
    }
  })
})
