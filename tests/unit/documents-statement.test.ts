import { describe, expect, it } from 'vitest'
import { statementMovements } from '@/modules/documents/domain/statement'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { contractSnapshot, statementSnapshot } from '../helpers/document-snapshots'

const at = (iso: string) => new Date(iso)

describe('movimientos del estado de cuenta (§3.4)', () => {
  it('cada anulación compensa su hecho; la suma es el cobrado', () => {
    const movements = statementMovements(
      [
        {
          amount: 500_000n,
          method: 'CASH',
          paidAt: at('2026-01-10T20:00:00Z'),
          reference: 'A1',
          reversal: null,
        },
        {
          amount: 100_000n,
          method: 'TRANSFER',
          paidAt: at('2026-01-11T20:00:00Z'),
          reference: null,
          reversal: { at: at('2026-01-12T20:00:00Z') },
        },
      ],
      [
        {
          amount: 50_000n,
          refundedAt: at('2026-01-13T20:00:00Z'),
          void: { at: at('2026-01-14T20:00:00Z') },
        },
        { amount: 20_000n, refundedAt: at('2026-01-15T20:00:00Z'), void: null },
      ],
      'America/Tijuana',
    )
    expect(movements).toEqual([
      { dateLabel: '10 ene 2026', concept: 'Abono · Efectivo · A1', amount: '500000' },
      { dateLabel: '11 ene 2026', concept: 'Abono · Transferencia', amount: '100000' },
      { dateLabel: '12 ene 2026', concept: 'Abono anulado', amount: '-100000' },
      { dateLabel: '13 ene 2026', concept: 'Devolución', amount: '-50000' },
      { dateLabel: '14 ene 2026', concept: 'Devolución anulada', amount: '50000' },
      { dateLabel: '15 ene 2026', concept: 'Devolución', amount: '-20000' },
    ])
    // Cobrado = 500 000 − 20 000 (el abono anulado y la devolución anulada se compensan).
    expect(movements.reduce((sum, m) => sum + BigInt(m.amount), 0n)).toBe(480_000n)
  })

  it('la fecha es la del evento, no la de UTC', () => {
    // 2026-01-11 05:00 UTC = 10 de enero, 21:00 en Tijuana.
    const [m] = statementMovements(
      [
        {
          amount: 1n,
          method: 'CASH',
          paidAt: at('2026-01-11T05:00:00Z'),
          reference: null,
          reversal: null,
        },
      ],
      [],
      'America/Tijuana',
    )
    expect(m?.dateLabel).toBe('10 ene 2026')
  })

  it('sin movimientos, lista vacía', () => {
    expect(statementMovements([], [], 'America/Tijuana')).toEqual([])
  })
})

describe('snapshots de contrato y estado de cuenta', () => {
  it('pasan el esquema y conservan su tipo', () => {
    expect(parseSnapshot(JSON.parse(JSON.stringify(contractSnapshot)))).toEqual(contractSnapshot)
    expect(parseSnapshot(JSON.parse(JSON.stringify(statementSnapshot)))).toEqual(statementSnapshot)
  })

  it('un contrato sin `supersedes` no pasa', () => {
    const withoutSupersedes: Record<string, unknown> = { ...contractSnapshot }
    delete withoutSupersedes.supersedes
    expect(() => parseSnapshot(withoutSupersedes)).toThrow()
  })
})
