import { describe, expect, it } from 'vitest'
import { hasEventActions } from '@/app/(app)/eventos/[id]/event-action-rules'

describe('pestaña «Acciones» del detalle', () => {
  it('solo P/A la ven', () => {
    expect(hasEventActions('DRAFT', true)).toBe(true)
    expect(hasEventActions('DRAFT', false)).toBe(false)
  })
  it.each(['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED'])('%s ofrece acciones', (status) => {
    expect(hasEventActions(status, true)).toBe(true)
  })
  it.each(['COMPLETED', 'CANCELLED', 'EXPIRED'])('%s no ofrece acciones (D-20)', (status) => {
    expect(hasEventActions(status, true)).toBe(false)
  })
  it('Confirmado con P/A abre Acciones para reprogramar o marcar realizado', () => {
    expect(hasEventActions('CONFIRMED', true)).toBe(true)
    expect(hasEventActions('CONFIRMED', false)).toBe(false)
  })
})
