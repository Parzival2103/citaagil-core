import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { HomeDate } from '@/app/(app)/(v0)/inicio/home-date'

function render(today: string): string {
  return renderToStaticMarkup(createElement(HomeDate, { today }))
}

describe('tarjeta de fecha de Inicio', () => {
  it('expone la fecha completa en un <time> y oculta el bloque decorativo', () => {
    const html = render('2026-09-30')
    expect(html).toMatch(/datetime="2026-09-30"/i)
    expect(html).toContain('Hoy es miércoles 30 de septiembre de 2026')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('SEP')
    expect(html).toContain('MIÉ')
    expect(html).toContain('>Hoy<')
    expect(html).toContain('>Miércoles<')
    expect(html).not.toContain("'26")
    expect(html).toContain('color-mix(in_srgb,var(--primary)')
  })

  it('pinta el día grande y el día de la semana, sin año', () => {
    const html = render('2026-10-23')
    expect(html).toContain('OCT')
    expect(html).toContain('>23<')
    expect(html).toContain('VIE')
    expect(html).toContain('>Viernes<')
    expect(html).not.toContain("'26")
  })

  it('no incluye la explicación de estados del KPI', () => {
    const html = render('2026-10-23')
    expect(html).not.toMatch(/borradores|cotizados|apartados/i)
  })
})
