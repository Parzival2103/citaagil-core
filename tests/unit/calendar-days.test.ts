import { describe, expect, it } from 'vitest'
import { buildDayMarks } from '@/modules/scheduling/calendar-days'

describe('buildDayMarks (C-6)', () => {
  it('interés en su fecha; ocupación en cada día que toca, sin repetir; bloqueos por fecha', () => {
    const marks = buildDayMarks({
      events: [
        { eventId: 'interes', eventDate: '2030-03-10', status: 'DRAFT' },
        { eventId: 'noche', eventDate: '2030-03-14', status: 'CONFIRMED' },
        { eventId: 'vencido', eventDate: '2030-03-14', status: 'EXPIRED' },
      ],
      occupancies: [{ eventId: 'noche', status: 'CONFIRMED', dates: ['2030-03-14', '2030-03-15'] }],
      blocks: [{ id: 'b1', dates: ['2030-03-15'] }],
    })
    expect(marks.get('2030-03-10')).toEqual([{ id: 'interes', kind: 'pendiente' }])
    expect(marks.get('2030-03-14')).toEqual([{ id: 'noche', kind: 'apartado' }])
    expect(marks.get('2030-03-15')).toEqual([
      { id: 'noche', kind: 'apartado' },
      { id: 'b1', kind: 'bloqueo' },
    ])
    expect([...marks.keys()].sort()).toEqual(['2030-03-10', '2030-03-14', '2030-03-15'])
  })
  it('las citas se pintan como «pendiente» en su fecha, junto a eventos y bloqueos', () => {
    const marks = buildDayMarks({
      events: [{ eventId: 'e', eventDate: '2030-03-10', status: 'CONFIRMED' }],
      occupancies: [],
      blocks: [{ id: 'b', dates: ['2030-03-10'] }],
      appointments: [
        { id: 'c1', date: '2030-03-10' },
        { id: 'c2', date: '2030-03-11' },
      ],
    })
    expect(marks.get('2030-03-10')).toEqual([
      { id: 'e', kind: 'apartado' },
      { id: 'c1', kind: 'pendiente' },
      { id: 'b', kind: 'bloqueo' },
    ])
    expect(marks.get('2030-03-11')).toEqual([{ id: 'c2', kind: 'pendiente' }])
  })
  it('una fila de compañero vencida o cancelada marca el día sin `CalendarKind`', () => {
    const marks = buildDayMarks({
      events: [
        { eventId: 'vencido', eventDate: '2030-03-20', status: 'EXPIRED', visibility: 'row' },
      ],
      occupancies: [],
      blocks: [],
    })
    expect(marks.get('2030-03-20')).toEqual([{ id: 'vencido', kind: null, status: 'EXPIRED' }])
  })
  it('un evento del mes anterior que ocupa el día 1 se pinta solo por su ocupación', () => {
    const marks = buildDayMarks({
      events: [],
      occupancies: [{ eventId: 'e', status: 'HOLD', dates: ['2030-04-01'] }],
      blocks: [],
    })
    expect(marks.get('2030-04-01')).toEqual([{ id: 'e', kind: 'pendiente' }])
  })
})
