import { createElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AvisoError, ResultadoConsulta } from '@/components/landing/consulta'
import { FechaCotizacionProvider } from '@/components/landing/cotizacion-fecha'
import { Cotizador } from '@/components/landing/cotizador'
import type { CatalogoPublico, FechaCotizada, Seleccion } from '@/modules/landing/domain/cotizacion'

const catalogo: CatalogoPublico = {
  paquetes: [{ id: 'p1', nombre: 'Paquete básico', precio: '1500000' }],
  servicios: [{ id: 's1', nombre: 'Mesa de dulces', precio: '180000' }],
}

type Resultado = Parameters<typeof ResultadoConsulta>[0]['r']

const resultado = (over: Partial<Resultado> = {}): Resultado => ({
  fecha: '2026-12-12',
  estado: 'disponible',
  sugerencias: [],
  salonNombre: 'Salón Jardín',
  ...over,
})

/** Envuelve en el proveedor de la fecha; `children` va como argumento, no como propiedad. */
const conProveedor = (el: ReactElement, inicial?: FechaCotizada) =>
  createElement(
    FechaCotizacionProvider,
    (inicial ? { inicial } : {}) as { children: ReactNode; inicial?: FechaCotizada },
    el,
  )

const consulta = (r: Resultado, conCotizacion: boolean, conSalon = false) => {
  const el = createElement(ResultadoConsulta, {
    r,
    whatsapp: '6641234567',
    plantilla: null,
    conSalon,
  })
  return renderToStaticMarkup(conCotizacion ? conProveedor(el) : el)
}

const cotizador = (over: { fecha?: FechaCotizada; inicial?: Seleccion } = {}) => {
  const el = createElement(Cotizador, {
    catalogo,
    empresa: 'Salón Jardín',
    whatsapp: '6641234567',
    ...(over.inicial ? { inicial: over.inicial } : {}),
  })
  return renderToStaticMarkup(conProveedor(el, over.fecha))
}

const veces = (h: string, t: string) => h.split(t).length - 1

describe('«Cotizar evento aquí» en el resultado de la consulta', () => {
  it('disponible con cotización: el botón va después de «Apartar por WhatsApp»', () => {
    const h = consulta(resultado(), true)
    expect(veces(h, 'Cotizar evento aquí')).toBe(1)
    expect(h.indexOf('Apartar por WhatsApp')).toBeLessThan(h.indexOf('Cotizar evento aquí'))
    expect(h).toMatch(/<button[^>]*type="button"[^>]*>(?:(?!<\/button>).)*Cotizar evento aquí/s)
  })

  it('sin cotización (sin proveedor) no se pinta el botón y «Apartar» sigue', () => {
    const h = consulta(resultado(), false)
    expect(h).not.toContain('Cotizar evento aquí')
    expect(h).toContain('Apartar por WhatsApp')
  })

  it('ocupada: un botón por cada fecha sugerida, con la fecha para el lector de pantalla', () => {
    const r = resultado({
      estado: 'ocupado',
      sugerencias: ['2026-12-19', '2026-12-26', '2027-01-02'],
    })
    const h = consulta(r, true)
    expect(veces(h, 'Cotizar evento aquí')).toBe(3)
    expect(veces(h, 'Apartar por WhatsApp')).toBe(3)
    expect(h).toMatch(/Cotizar evento aquí<span class="sr-only"> el sábado 19 de diciembre/)
  })

  it('ocupada sin cotización: ningún botón; parcial no ofrece cotizar', () => {
    const r = resultado({ estado: 'ocupado', sugerencias: ['2026-12-19'] })
    expect(consulta(r, false)).not.toContain('Cotizar evento aquí')
    expect(consulta(resultado({ estado: 'parcial' }), true)).not.toContain('Cotizar evento aquí')
  })
})

describe('Cotizador con la fecha traída de la consulta', () => {
  it('sin fecha no hay línea «Fecha:» ni «Quitar»', () => {
    const h = cotizador()
    expect(h).not.toContain('Fecha:')
    expect(h).not.toContain('Quitar la fecha')
  })

  it('con fecha, aunque no haya paquete: la línea «Fecha:» y su botón «Quitar»', () => {
    const h = cotizador({ fecha: { fecha: '2026-12-12' } })
    expect(h).toContain('Elige un paquete para ver tu subtotal.')
    expect(h).toContain('Fecha:')
    expect(h).toContain('sábado 12 de diciembre de 2026')
    expect(h).toMatch(/aria-label="Quitar la fecha sábado 12 de diciembre de 2026"/)
    expect(h).toMatch(/>Quitar</)
    expect(h).not.toContain('wa.me')
  })

  it('con fecha y paquete: el enlace de WhatsApp lleva la fecha', () => {
    const h = cotizador({
      fecha: { fecha: '2026-12-12' },
      inicial: { paqueteId: 'p1', cantidades: { s1: 2 } },
    })
    const href = /href="(https:\/\/wa\.me\/526641234567\?text=[^"]+)"/.exec(h)?.[1]
    const texto = new URL(href!).searchParams.get('text')!
    expect(texto.split('\n')[0]).toBe(
      'Hola, quiero cotizar con Salón Jardín para el sábado 12 de diciembre de 2026:',
    )
    expect(texto).toContain('Subtotal estimado: $18,600.00')
  })

  it('con más de un salón la fecha lleva el salón, también en el cuadro', () => {
    const h = cotizador({
      fecha: { fecha: '2026-12-12', salon: 'Terraza' },
      inicial: { paqueteId: 'p1', cantidades: {} },
    })
    expect(h).toContain('Terraza')
    const href = /href="(https:\/\/wa\.me\/[^"]+)"/.exec(h)?.[1]
    expect(new URL(href!).searchParams.get('text')!.split('\n')[0]).toBe(
      'Hola, quiero cotizar con Salón Jardín para el sábado 12 de diciembre de 2026 en Terraza:',
    )
  })

  it('sin proveedor el cotizador funciona como antes', () => {
    const h = renderToStaticMarkup(
      createElement(Cotizador, {
        catalogo,
        empresa: 'Salón Jardín',
        whatsapp: '6641234567',
        inicial: { paqueteId: 'p1', cantidades: {} },
      }),
    )
    expect(h).not.toContain('Fecha:')
    const href = /href="(https:\/\/wa\.me\/[^"]+)"/.exec(h)?.[1]
    expect(new URL(href!).searchParams.get('text')!.split('\n')[0]).toBe(
      'Hola, quiero cotizar con Salón Jardín:',
    )
  })
})

describe('salón en el resultado de la consulta', () => {
  it('con más de un salón, el resultado dice el salón en un elemento aparte del título', () => {
    const h = consulta(resultado(), false, true)
    expect(h).toContain('Salón Jardín')
    expect(h).toMatch(/<p class="font-semibold">Disponible<\/p>/)
  })

  it('con un solo salón no aparece el nombre', () => {
    const h = consulta(resultado(), false, false)
    expect(h).not.toContain('Salón Jardín')
  })
})

describe('«Escríbenos por WhatsApp» cuando la consulta no resuelve', () => {
  const aviso = (ofrecerWhatsapp: boolean) =>
    renderToStaticMarkup(
      createElement(AvisoError, {
        mensaje: 'No pudimos consultar; intenta de nuevo',
        ofrecerWhatsapp,
        whatsapp: '6641234567',
        plantilla: 'Hola[ para el {fecha}][ en {salon}].',
      }),
    )

  it('un error que el visitante no arregla trae el enlace con el mensaje general', () => {
    const h = aviso(true)
    expect(h).toContain('No pudimos consultar; intenta de nuevo')
    expect(h).toContain('Escríbenos por WhatsApp')
    const href = /href="([^"]+)"/.exec(h)![1]!.replaceAll('&amp;', '&')
    expect(href).toMatch(/^https:\/\/wa\.me\/52\d{10}\?text=/)
    expect(new URL(href).searchParams.get('text')).toBe('Hola.')
  })

  it('el 400 de fecha fuera de rango no lleva el enlace', () => {
    const h = aviso(false)
    expect(h).toContain('No pudimos consultar')
    expect(h).not.toContain('Escríbenos por WhatsApp')
  })

  it('ocupada sin fechas cercanas: el texto trae el enlace; con sugerencias no', () => {
    const sin = consulta(resultado({ estado: 'ocupado', sugerencias: [] }), false)
    expect(sin).toContain('No encontramos fechas libres cercanas')
    expect(veces(sin, 'Escríbenos por WhatsApp')).toBe(1)
    const con = consulta(resultado({ estado: 'ocupado', sugerencias: ['2026-12-19'] }), false)
    expect(con).not.toContain('Escríbenos por WhatsApp')
  })
})
