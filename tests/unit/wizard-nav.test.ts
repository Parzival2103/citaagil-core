import { describe, expect, it } from 'vitest'
import { STEP_TITLE, wizardBar } from '@/app/(onboarding)/empezar/wizard-bar'

describe('wizardBar', () => {
  it('marca hechos los anteriores, el actual y por hacer los siguientes', () => {
    const bar = wizardBar('max', 'salon')
    expect(bar.map((b) => b.state)).toEqual(['done', 'current', 'todo', 'todo', 'todo', 'todo'])
    expect(bar.map((b) => b.id)).toEqual([
      'empresa',
      'salon',
      'politicas',
      'catalogo',
      'equipo',
      'listo',
    ])
    expect(bar[1]?.label).toBe(STEP_TITLE.salon)
  })
  it('Starter tiene cuatro segmentos', () => {
    expect(wizardBar('starter', 'empresa')).toHaveLength(4)
  })
})
