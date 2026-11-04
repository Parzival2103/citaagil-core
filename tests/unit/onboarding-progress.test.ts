import { describe, expect, it } from 'vitest'
import {
  buildProgress,
  firstRequiredPending,
  neighbours,
  needsWizard,
  stepHref,
  wizardSteps,
  type OnboardingFacts,
} from '@/modules/onboarding/domain'
import { checklistRows } from '@/modules/onboarding/links'

const EMPTY: OnboardingFacts = {
  companyConfirmed: false,
  policiesConfirmed: false,
  activeVenues: 0,
  everHadVenue: false,
  catalogItems: 0,
  teamMembers: 0,
  customers: 0,
  bookings: 0,
  payments: 0,
}
const facts = (over: Partial<OnboardingFacts>): OnboardingFacts => ({ ...EMPTY, ...over })
const REQUIRED_DONE = {
  companyConfirmed: true,
  policiesConfirmed: true,
  activeVenues: 1,
  everHadVenue: true,
}

describe('wizardSteps', () => {
  it('Starter tiene tres pasos antes de Listo; Plus y Max cinco', () => {
    expect(wizardSteps('starter')).toEqual(['empresa', 'salon', 'politicas'])
    expect(wizardSteps('plus')).toEqual(['empresa', 'salon', 'politicas', 'catalogo', 'equipo'])
    expect(wizardSteps('max')).toEqual(wizardSteps('plus'))
  })
})

describe('buildProgress', () => {
  it('instalación nueva: nada hecho, lo obligatorio pendiente, siguiente = Empresa', () => {
    const p = buildProgress('max', EMPTY)
    expect(p.requiredDone).toBe(false)
    expect(p.allDone).toBe(false)
    expect(p.doneCount).toBe(0)
    expect(p.total).toBe(8)
    expect(p.next).toBe('empresa')
  })

  it('Starter no lista Catálogo ni Equipo', () => {
    const ids = buildProgress('starter', EMPTY).items.map((i) => i.id)
    expect(ids).toEqual(['empresa', 'salon', 'politicas', 'cliente', 'apartado', 'abono'])
  })

  it('a medias: Empresa y Salón hechos, Políticas no', () => {
    const p = buildProgress(
      'plus',
      facts({ companyConfirmed: true, activeVenues: 1, everHadVenue: true }),
    )
    expect(p.requiredDone).toBe(false)
    expect(p.next).toBe('politicas')
    expect(
      firstRequiredPending(facts({ companyConfirmed: true, activeVenues: 1, everHadVenue: true })),
    ).toBe('politicas')
  })

  it('lo obligatorio hecho: ya no desvía y el siguiente es Catálogo en Plus', () => {
    const p = buildProgress('plus', facts(REQUIRED_DONE))
    expect(p.requiredDone).toBe(true)
    expect(p.next).toBe('catalogo')
    expect(firstRequiredPending(facts(REQUIRED_DONE))).toBeNull()
  })

  it('Abono queda bloqueado mientras no haya un apartado, y el siguiente lo salta', () => {
    const p = buildProgress('starter', facts({ ...REQUIRED_DONE, customers: 1 }))
    const abono = p.items.find((i) => i.id === 'abono')
    expect(abono).toMatchObject({ done: false, blocked: true })
    expect(p.next).toBe('apartado')
    const q = buildProgress('starter', facts({ ...REQUIRED_DONE, customers: 1, bookings: 1 }))
    expect(q.items.find((i) => i.id === 'abono')).toMatchObject({ blocked: false })
    expect(q.next).toBe('abono')
  })

  it('salón archivado: lo obligatorio cuenta como hecho pero Salón vuelve a estar pendiente', () => {
    const p = buildProgress('max', facts({ ...REQUIRED_DONE, activeVenues: 0 }))
    expect(p.requiredDone).toBe(true)
    expect(p.items.find((i) => i.id === 'salon')?.done).toBe(false)
    expect(p.allDone).toBe(false)
    expect(p.next).toBe('salon')
  })

  it('todo hecho en Max', () => {
    const p = buildProgress(
      'max',
      facts({
        ...REQUIRED_DONE,
        catalogItems: 2,
        teamMembers: 1,
        customers: 1,
        bookings: 1,
        payments: 1,
      }),
    )
    expect(p).toMatchObject({ allDone: true, doneCount: 8, total: 8, next: null })
  })

  it('un abono ya registrado cuenta aunque el conteo de apartados sea cero', () => {
    const p = buildProgress('starter', facts({ ...REQUIRED_DONE, payments: 1 }))
    expect(p.items.find((i) => i.id === 'abono')?.done).toBe(true)
  })
})

describe('rutas del asistente', () => {
  it('Starter: Empresa no tiene Atrás; Políticas sigue a Listo; Listo va a Inicio', () => {
    expect(neighbours('starter', 'empresa')).toEqual({ prev: null, next: '/empezar/salon' })
    expect(neighbours('starter', 'politicas')).toEqual({
      prev: '/empezar/salon',
      next: '/empezar/listo',
    })
    expect(neighbours('starter', 'listo')).toEqual({ prev: '/empezar/politicas', next: '/inicio' })
  })
  it('Max: Políticas sigue a Catálogo y Equipo a Listo', () => {
    expect(neighbours('max', 'politicas').next).toBe('/empezar/catalogo')
    expect(neighbours('max', 'equipo')).toEqual({
      prev: '/empezar/catalogo',
      next: '/empezar/listo',
    })
    expect(stepHref('salon')).toBe('/empezar/salon')
  })
})

describe('needsWizard', () => {
  it('solo el Propietario con lo obligatorio pendiente', () => {
    expect(needsWizard('OWNER', false)).toBe(true)
    expect(needsWizard('OWNER', true)).toBe(false)
    expect(needsWizard('ADMIN', false)).toBe(false)
    expect(needsWizard('SELLER', false)).toBe(false)
  })
})

describe('checklistRows', () => {
  it('Abono sin apartado dice «Tras apartar» y no tiene enlace; con apartado abre el evento', () => {
    const none = checklistRows(buildProgress('starter', facts(REQUIRED_DONE)), null)
    expect(none.find((r) => r.id === 'abono')).toMatchObject({ href: null, hint: 'Tras apartar' })
    const some = checklistRows(
      buildProgress('starter', facts({ ...REQUIRED_DONE, bookings: 1 })),
      'ev-1',
    )
    expect(some.find((r) => r.id === 'abono')?.href).toBe('/eventos/ev-1?tab=pagos')
  })
  it('Catálogo y Equipo abren su paso y regresan a Inicio; cliente y apartado van a su alta', () => {
    const rows = checklistRows(buildProgress('max', facts(REQUIRED_DONE)), null)
    const href = (id: string) => rows.find((r) => r.id === id)?.href
    expect(href('catalogo')).toBe('/empezar/catalogo?volver=inicio')
    expect(href('equipo')).toBe('/empezar/equipo?volver=inicio')
    expect(href('cliente')).toBe('/clientes?nuevo=1')
    expect(href('apartado')).toBe('/calendario?reserva=1')
  })
})
