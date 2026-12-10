import { describe, expect, it } from 'vitest'
import { describeEffect } from '@/app/(app)/cobros/effect-text'

const base = {
  collected: 0n,
  pendingAfter: 1_050_000n,
  creditAfter: 0n,
  minDeposit: 450_000n as bigint | null,
  confirms: false,
  blockedMessage: null as string | null,
}

describe('lo que pasa al aceptar, en palabras', () => {
  it('confirma el apartado cuando alcanza el anticipo', () => {
    expect(
      describeEffect({
        eventStatus: 'HOLD',
        amount: 450_000n,
        effect: { ...base, confirms: true },
      }),
    ).toBe(
      'Con este abono el apartado se confirma. Saldo después: pendiente $10,500.00 · a favor $0.00.',
    )
  })

  it('dice cuánto falta de anticipo si no alcanza', () => {
    expect(
      describeEffect({
        eventStatus: 'HOLD',
        amount: 100_000n,
        effect: { ...base, pendingAfter: 1_400_000n },
      }),
    ).toBe('Aún faltan $3,500.00 de anticipo. Saldo después: pendiente $14,000.00 · a favor $0.00.')
  })

  it('en un evento que no es apartado solo dice el saldo', () => {
    expect(
      describeEffect({
        eventStatus: 'CONFIRMED',
        amount: 100_000n,
        effect: { ...base, collected: 450_000n, pendingAfter: 950_000n },
      }),
    ).toBe('Saldo después: pendiente $9,500.00 · a favor $0.00.')
  })

  it('con saldo a favor lo muestra', () => {
    expect(
      describeEffect({
        eventStatus: 'CONFIRMED',
        amount: 100_000n,
        effect: { ...base, pendingAfter: 0n, creditAfter: 50_000n },
      }),
    ).toBe('Saldo después: pendiente $0.00 · a favor $500.00.')
  })
})

describe('al aceptar una garantía sola', () => {
  it('queda en custodia y no habla del saldo', () => {
    expect(
      describeEffect({ kind: 'guarantee', eventStatus: 'HOLD', amount: 100_000n, effect: base }),
    ).toBe('Queda en custodia. No cuenta como cobrado.')
  })
})
