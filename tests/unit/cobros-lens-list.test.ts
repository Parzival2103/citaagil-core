import { describe, expect, it } from 'vitest'
import {
  groupByDay,
  RECENT_COUNT,
  sortRecentFirst,
  splitRecent,
} from '@/app/(app)/cobros/lens-list'

const row = (id: string, effectiveAt: string, recordedAt: string, signedAmount = '100') => ({
  sourceId: id,
  effectiveAt,
  recordedAt,
  signedAmount,
})

describe('sortRecentFirst', () => {
  it('ordena por fecha efectiva descendente y desempata por captura descendente', () => {
    const sorted = sortRecentFirst([
      row('a', '2026-11-10T20:00:00.000Z', '2026-11-10T21:00:00.000Z'),
      row('b', '2026-11-12T20:00:00.000Z', '2026-11-12T09:00:00.000Z'),
      row('c', '2026-11-12T20:00:00.000Z', '2026-11-12T18:00:00.000Z'),
    ])
    expect(sorted.map((r) => r.sourceId)).toEqual(['c', 'b', 'a'])
  })

  it('no modifica el arreglo recibido', () => {
    const input = [row('a', '2026-11-01T20:00:00.000Z', '2026-11-01T20:00:00.000Z')]
    sortRecentFirst(input)
    expect(input).toHaveLength(1)
  })
})

describe('splitRecent', () => {
  it('toma los 5 más recientes y deja el resto en orden', () => {
    const rows = Array.from({ length: 8 }, (_, i) =>
      row(
        `r${i}`,
        `2026-11-${String(i + 1).padStart(2, '0')}T20:00:00.000Z`,
        '2026-11-01T00:00:00.000Z',
      ),
    )
    const { recent, rest } = splitRecent(rows)
    expect(RECENT_COUNT).toBe(5)
    expect(recent.map((r) => r.sourceId)).toEqual(['r7', 'r6', 'r5', 'r4', 'r3'])
    expect(rest.map((r) => r.sourceId)).toEqual(['r2', 'r1', 'r0'])
  })

  it('con menos de 5 no deja resto', () => {
    const { recent, rest } = splitRecent([
      row('a', '2026-11-01T20:00:00.000Z', '2026-11-01T20:00:00.000Z'),
    ])
    expect(recent).toHaveLength(1)
    expect(rest).toEqual([])
  })
})

describe('groupByDay', () => {
  it('agrupa por día local, del más nuevo al más viejo, con su neto', () => {
    // América/Tijuana va 8 h detrás de UTC en noviembre: 08:00Z es 00:00 del 20.
    const rows = [
      row('x', '2026-11-21T05:00:00.000Z', '2026-11-21T05:00:00.000Z', '-4000'),
      row('y', '2026-11-20T08:00:00.000Z', '2026-11-20T08:00:00.000Z', '10000'),
      row('z', '2026-11-19T12:00:00.000Z', '2026-11-19T12:00:00.000Z', '500'),
    ]
    const groups = groupByDay(rows, 'America/Tijuana')
    expect(groups.map((g) => g.day)).toEqual(['2026-11-20', '2026-11-19'])
    expect(groups[0]?.rows.map((r) => r.sourceId)).toEqual(['x', 'y'])
    expect(groups[0]?.net).toBe(6000n)
    expect(groups[1]?.net).toBe(500n)
  })
})
