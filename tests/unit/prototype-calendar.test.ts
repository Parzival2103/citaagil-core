import { describe, expect, it } from 'vitest'
import { dayIntent, eventsOn } from '@/modules/prototypes/calendar'

describe('calendario prototipo', () => {
  it('el 18 de octubre tiene la comida antes que la boda', () => {
    const list = eventsOn('2026-10-18', 'todos', 'todos')
    expect(list.map((e) => e.id)).toEqual(['e4', 'e3'])
  })
  it('un día libre abre reserva', () => {
    expect(dayIntent(eventsOn('2026-10-01', 'todos', 'todos'))).toBe('reserva')
  })
  it('un día con bloqueo abre detalle', () => {
    expect(dayIntent(eventsOn('2026-10-14', 'todos', 'todos'))).toBe('detalle')
  })
})
