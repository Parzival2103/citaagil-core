import { describe, expect, it } from 'vitest'
import type { ProtoStatus } from '@/modules/prototypes/fixtures'
import { STATUS_ORDER, STATUS_PAINT, statusBadgeClass } from '@/modules/prototypes/status'

const ALL_STATUSES: ProtoStatus[] = ['apartado', 'confirmado', 'realizado', 'bloqueo']

describe('STATUS_PAINT', () => {
  it('cubre los cuatro estados', () => {
    expect(STATUS_ORDER).toEqual(ALL_STATUSES)
    for (const status of ALL_STATUSES) {
      expect(STATUS_PAINT[status].label).toBeTruthy()
    }
  })
  it('usa solo utilidades nombradas, nunca valores arbitrarios tipo [var(--x)]', () => {
    for (const status of ALL_STATUSES) {
      const paint = STATUS_PAINT[status]
      expect(paint.dot).not.toContain('[var(')
      expect(paint.border).not.toContain('[var(')
      expect(paint.text).not.toContain('[var(')
    }
  })
  it('statusBadgeClass combina borde y texto del mismo estado', () => {
    expect(statusBadgeClass('apartado')).toBe('border-warning text-warning')
    expect(statusBadgeClass('confirmado')).toBe('border-info text-info')
    expect(statusBadgeClass('realizado')).toBe('border-success text-success')
    expect(statusBadgeClass('bloqueo')).toBe('border-muted-foreground text-muted-foreground')
  })
})
