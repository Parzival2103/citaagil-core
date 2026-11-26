import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SalonConsultaProvider } from '@/components/landing/cotizacion-fecha'
import { Espacios } from '@/components/landing/espacios'
import type { LandingPublica } from '@/modules/landing/queries'

type Salones = LandingPublica['salones']

const salon = (id: string, name: string) =>
  ({ id, name, capacity: 100, descripcion: null, foto: null }) as Salones[number]

const render = (salones: Salones, conProveedor = true) => {
  const el = createElement(Espacios, { salones })
  return renderToStaticMarkup(
    conProveedor ? createElement(SalonConsultaProvider, {} as { children: ReactNode }, el) : el,
  )
}

const veces = (h: string, t: string) => h.split(t).length - 1

describe('«Ver disponibilidad» en las tarjetas de salón', () => {
  it('con dos salones, un botón por tarjeta con el nombre del salón para el lector', () => {
    const h = render([salon('a', 'Jardín'), salon('b', 'Terraza')])
    expect(veces(h, 'Ver disponibilidad')).toBe(2)
    expect(h).toContain('<span class="sr-only"> de Terraza</span>')
    expect(h).toMatch(/<button[^>]*type="button"/)
  })

  it('con un solo salón no hay botón', () => {
    expect(render([salon('a', 'Jardín')])).not.toContain('Ver disponibilidad')
  })

  it('sin el proveedor no se pinta (la página nunca lo monta así)', () => {
    expect(render([salon('a', 'Jardín'), salon('b', 'Terraza')], false)).not.toContain(
      'Ver disponibilidad',
    )
  })
})
