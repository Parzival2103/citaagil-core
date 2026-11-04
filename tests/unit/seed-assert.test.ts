import { describe, expect, it } from 'vitest'
import { assertSeed, type SeedCounts } from '@/seed/assert'

const empty: SeedCounts = {
  events: 0,
  customers: 0,
  packages: 0,
  venues: 0,
  users: 1,
  paymentsPosted: 0,
  expenses: 0,
  appointments: 0,
  pendingReview: 0,
  wizardMarks: 0,
}

const smoke: SeedCounts = {
  events: 2,
  customers: 2,
  packages: 2,
  venues: 2,
  users: 4,
  paymentsPosted: 3,
  expenses: 0,
  appointments: 1,
  pendingReview: 0,
  wizardMarks: 2,
}

const metrics: SeedCounts = {
  events: 40,
  customers: 40,
  packages: 2,
  venues: 2,
  users: 4,
  paymentsPosted: 20,
  expenses: 10,
  appointments: 1,
  pendingReview: 1,
  wizardMarks: 2,
}

describe('assertSeed', () => {
  it('empty exige todo en cero y un solo usuario', () => {
    expect(() => assertSeed('empty', empty)).not.toThrow()
    expect(() => assertSeed('empty', { ...empty, users: 2 })).toThrow(/usuarios|usuario/)
    expect(() => assertSeed('empty', { ...empty, events: 1 })).toThrow(/eventos/)
    expect(() => assertSeed('empty', { ...empty, packages: 1 })).toThrow(/paquetes/)
    expect(() => assertSeed('empty', { ...empty, venues: 1 })).toThrow(/salones/)
    expect(() => assertSeed('empty', { ...empty, wizardMarks: 1 })).toThrow(/asistente/)
  })

  it('smoke exige salones, equipo y eventos vivos', () => {
    expect(() => assertSeed('smoke', smoke)).not.toThrow()
    expect(() => assertSeed('smoke', { ...smoke, venues: 1 })).toThrow(/salones/)
    expect(() => assertSeed('smoke', { ...smoke, users: 3 })).toThrow(/usuarios/)
    expect(() => assertSeed('smoke', { ...smoke, events: 1 })).toThrow(/eventos/)
    expect(() => assertSeed('smoke', { ...smoke, wizardMarks: 1 })).toThrow(/asistente/)
  })

  it('metrics exige eventos, abonos aceptados y gastos', () => {
    expect(() => assertSeed('metrics', metrics)).not.toThrow()
    expect(() => assertSeed('metrics', { ...metrics, events: 39 })).toThrow(/eventos/)
    expect(() => assertSeed('metrics', { ...metrics, paymentsPosted: 19 })).toThrow(/abonos/)
    expect(() => assertSeed('metrics', { ...metrics, expenses: 9 })).toThrow(/gastos/)
  })

  it('metrics con meses o escala chicos baja el umbral', () => {
    expect(() =>
      assertSeed(
        'metrics',
        { ...metrics, events: 3, paymentsPosted: 1, expenses: 3 },
        { months: 1, scale: 0.15 },
      ),
    ).not.toThrow()
  })

  it('full además exige cita o abono por revisar', () => {
    expect(() => assertSeed('full', metrics)).not.toThrow()
    expect(() => assertSeed('full', { ...metrics, appointments: 0, pendingReview: 0 })).toThrow(
      /cita|revisar/,
    )
  })
})
