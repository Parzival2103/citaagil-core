import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Cotizador } from '@/components/landing/cotizador'
import type { CatalogoPublico, Seleccion } from '@/modules/landing/domain/cotizacion'

const catalogo: CatalogoPublico = {
  paquetes: [
    { id: 'p1', nombre: 'Paquete básico', precio: '1500000' },
    { id: 'p2', nombre: 'Paquete plus', precio: '2500000' },
  ],
  servicios: [{ id: 's1', nombre: 'Mesa de dulces', precio: '180000' }],
}
const LEYENDA =
  'Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.'

const html = (
  over: { catalogo?: CatalogoPublico; whatsapp?: string | null; inicial?: Seleccion } = {},
) =>
  renderToStaticMarkup(
    createElement(Cotizador, {
      catalogo: over.catalogo ?? catalogo,
      empresa: 'Salón Jardín',
      whatsapp: over.whatsapp === undefined ? '6641234567' : over.whatsapp,
      ...(over.inicial ? { inicial: over.inicial } : {}),
    }),
  )

describe('Cotizador', () => {
  it('sin paquete elegido: lista los paquetes, no hay subtotal, servicios ni botón', () => {
    const h = html()
    expect(h).toContain('Arma tu cotización')
    expect(h).toContain('Paquete básico')
    expect(h).toContain('Paquete plus')
    expect(h).toContain('Elige un paquete para ver tu subtotal.')
    expect(h).toContain(LEYENDA)
    expect(h).not.toContain('Subtotal estimado')
    expect(h).not.toContain('Mesa de dulces')
    expect(h).not.toContain('Cantidad de')
    expect(h).not.toContain('wa.me')
  })

  it('con paquete elegido: subtotal, servicios con cantidad y el botón de WhatsApp', () => {
    const h = html({ inicial: { paqueteId: 'p1', cantidades: { s1: 2 } } })
    expect(h).toContain('Subtotal estimado')
    expect(h).toContain('$18,600.00')
    expect(h).toContain('Mesa de dulces')
    expect(h).toContain('Cantidad de Mesa de dulces')
    expect(h).toContain('Enviar mi cotización por WhatsApp')
    const href = /href="(https:\/\/wa\.me\/526641234567\?text=[^"]+)"/.exec(h)?.[1]
    expect(href).toBeTruthy()
    const texto = new URL(href!).searchParams.get('text')!
    expect(texto).toContain('Hola, quiero cotizar con Salón Jardín:')
    expect(texto).toContain('• Paquete básico — $15,000.00')
    expect(texto).toContain('• 2 × Mesa de dulces — $3,600.00')
    expect(texto).toContain('Subtotal estimado: $18,600.00')
  })

  it('sin WhatsApp no se pinta el botón y el subtotal sigue', () => {
    const h = html({ whatsapp: null, inicial: { paqueteId: 'p2', cantidades: {} } })
    expect(h).toContain('$25,000.00')
    expect(h).not.toContain('wa.me')
    expect(h).not.toContain('Enviar mi cotización por WhatsApp')
  })

  it('con paquete elegido pinta la barra inferior con el subtotal y el mismo enlace; sin paquete no', () => {
    const sin = html()
    expect(sin).not.toContain('barra-cotizacion')

    const h = html({ inicial: { paqueteId: 'p1', cantidades: { s1: 2 } } })
    expect(h).toContain('data-testid="barra-cotizacion"')
    const apertura = /<div[^>]*data-testid="barra-cotizacion"[^>]*>/.exec(h)?.[0] ?? ''
    expect(apertura).toContain('data-visible="false"')
    expect(apertura).toContain('aria-hidden="true"')
    expect(h).toContain('Tu subtotal')
    expect(h.match(/\$18,600\.00/g)!.length).toBeGreaterThanOrEqual(2)
    expect(h.match(/Enviar mi cotización por WhatsApp/g)).toHaveLength(2)
    const hrefs = [...h.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g)].map((m) => m[1])
    expect(hrefs).toHaveLength(2)
    expect(hrefs[0]).toBe(hrefs[1])
  })

  it('sin WhatsApp la barra muestra solo el subtotal', () => {
    const h = html({ whatsapp: null, inicial: { paqueteId: 'p2', cantidades: {} } })
    expect(h).toContain('data-testid="barra-cotizacion"')
    expect(h).toContain('Tu subtotal')
    expect(h).not.toContain('wa.me')
  })

  it('paquete público sin servicios públicos: solo el paquete, sin sección de servicios', () => {
    const h = html({
      catalogo: { paquetes: catalogo.paquetes, servicios: [] },
      inicial: { paqueteId: 'p1', cantidades: {} },
    })
    expect(h).toContain('$15,000.00')
    expect(h).not.toContain('Cantidad de')
    expect(h).not.toContain('Servicios extra')
  })

  it('el nombre muy largo se parte; no hay estado guardado en el navegador', () => {
    const largo = 'A'.repeat(120)
    const h = html({
      catalogo: { paquetes: [{ id: 'p', nombre: largo, precio: '100' }], servicios: [] },
    })
    expect(h).toContain(largo)
    expect(h).toContain('[overflow-wrap:anywhere]')
  })
})
