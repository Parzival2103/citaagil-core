import { describe, expect, it } from 'vitest'
import {
  acotarCantidad,
  CANTIDAD_MAX,
  cotizar,
  enlaceCotizacion,
  mensajeCotizacion,
  type CatalogoPublico,
} from '@/modules/landing/domain/cotizacion'

const catalogo: CatalogoPublico = {
  paquetes: [
    { id: 'p1', nombre: 'Paquete básico', precio: '1500000' },
    { id: 'p2', nombre: 'Paquete plus', precio: '2500000' },
  ],
  servicios: [
    { id: 's1', nombre: 'Mesa de dulces', precio: '180000' },
    { id: 's2', nombre: 'Foto cabina', precio: '350000' },
  ],
}

describe('acotarCantidad', () => {
  it.each([
    [0, 0],
    [1, 1],
    [99, 99],
    [100, 99],
    [-3, 0],
    [2.9, 2],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
  ])('acota %s a %s', (entrada, salida) => {
    expect(acotarCantidad(entrada)).toBe(salida)
  })
  it('el tope es 99', () => {
    expect(CANTIDAD_MAX).toBe(99)
  })
})

describe('cotizar', () => {
  it('sin paquete elegido no hay cotización', () => {
    expect(cotizar(catalogo, { paqueteId: null, cantidades: { s1: 2 } })).toBeNull()
    expect(cotizar(catalogo, { paqueteId: 'no-existe', cantidades: {} })).toBeNull()
  })

  it('solo el paquete: el subtotal es su precio', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: {} })!
    expect(c.subtotal).toBe(1500000n)
    expect(c.servicios).toEqual([])
    expect(c.paquete).toEqual({ nombre: 'Paquete básico', cantidad: 1, importe: 1500000n })
  })

  it('paquete más servicios con cantidad', () => {
    const c = cotizar(catalogo, { paqueteId: 'p2', cantidades: { s1: 2, s2: 1 } })!
    expect(c.servicios).toEqual([
      { nombre: 'Mesa de dulces', cantidad: 2, importe: 360000n },
      { nombre: 'Foto cabina', cantidad: 1, importe: 350000n },
    ])
    expect(c.subtotal).toBe(2500000n + 360000n + 350000n)
  })

  it('cantidad 0 equivale a no elegirlo; un id desconocido se ignora', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 0, s2: 3, fantasma: 5 } })!
    expect(c.servicios.map((s) => s.nombre)).toEqual(['Foto cabina'])
    expect(c.subtotal).toBe(1500000n + 3n * 350000n)
  })

  it('cantidad 99 y una cantidad fuera de rango se acotan', () => {
    const a = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 99 } })!
    expect(a.servicios[0]).toMatchObject({ cantidad: 99, importe: 99n * 180000n })
    const b = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 150 } })!
    expect(b.servicios[0]!.cantidad).toBe(99)
  })

  it('el precio 0 se muestra y suma igual', () => {
    const gratis: CatalogoPublico = {
      paquetes: [{ id: 'p0', nombre: 'Cortesía', precio: '0' }],
      servicios: [{ id: 's0', nombre: 'Globos', precio: '0' }],
    }
    const c = cotizar(gratis, { paqueteId: 'p0', cantidades: { s0: 3 } })!
    expect(c.subtotal).toBe(0n)
    expect(c.servicios).toEqual([{ nombre: 'Globos', cantidad: 3, importe: 0n }])
  })

  it('suma en bigint sin perder precisión por encima de 2^53', () => {
    const grande: CatalogoPublico = {
      paquetes: [{ id: 'p', nombre: 'Gran paquete', precio: '1' }],
      servicios: [{ id: 's', nombre: 'Gran servicio', precio: '9007199254740993' }], // 2^53 + 1
    }
    const c = cotizar(grande, { paqueteId: 'p', cantidades: { s: 99 } })!
    expect(c.subtotal).toBe(1n + 99n * 9007199254740993n)
    expect(c.subtotal.toString()).toBe('891712726219358308')
  })
})

describe('mensajeCotizacion', () => {
  it('con servicios: el formato del diseño, una línea por renglón', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 2 } })!
    expect(mensajeCotizacion('Salón Jardín', c)).toBe(
      [
        'Hola, quiero cotizar con Salón Jardín:',
        '• Paquete básico — $15,000.00',
        '• 2 × Mesa de dulces — $3,600.00',
        'Subtotal estimado: $18,600.00',
        '¿Me confirman disponibilidad y el precio final?',
      ].join('\n'),
    )
  })

  it('sin servicios: solo el paquete', () => {
    const c = cotizar(catalogo, { paqueteId: 'p2', cantidades: {} })!
    expect(mensajeCotizacion('Salón Jardín', c)).toBe(
      [
        'Hola, quiero cotizar con Salón Jardín:',
        '• Paquete plus — $25,000.00',
        'Subtotal estimado: $25,000.00',
        '¿Me confirman disponibilidad y el precio final?',
      ].join('\n'),
    )
  })

  it('una sola unidad también lleva «1 ×»', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s2: 1 } })!
    expect(mensajeCotizacion('X', c)).toContain('• 1 × Foto cabina — $3,500.00')
  })

  it('precio 0 y cantidad 99 salen con su formato', () => {
    const c = cotizar(
      { paquetes: [{ id: 'p', nombre: 'Cortesía', precio: '0' }], servicios: catalogo.servicios },
      { paqueteId: 'p', cantidades: { s1: 99 } },
    )!
    const m = mensajeCotizacion('X', c)
    expect(m).toContain('• Cortesía — $0.00')
    expect(m).toContain('• 99 × Mesa de dulces — $178,200.00')
    expect(m).toContain('Subtotal estimado: $178,200.00')
  })
})

describe('mensajeCotizacion con fecha', () => {
  const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: { s1: 2 } })!

  it('con fecha y un solo salón: «para el <fecha larga>:» y sin salón', () => {
    expect(mensajeCotizacion('Salón Jardín', c, { fecha: '2026-12-12' })).toBe(
      [
        'Hola, quiero cotizar con Salón Jardín para el sábado 12 de diciembre de 2026:',
        '• Paquete básico — $15,000.00',
        '• 2 × Mesa de dulces — $3,600.00',
        'Subtotal estimado: $18,600.00',
        '¿Me confirman disponibilidad y el precio final?',
      ].join('\n'),
    )
  })

  it('con fecha y salón (más de un salón): «… en <Salón>:»', () => {
    const m = mensajeCotizacion('Salón Jardín', c, { fecha: '2026-12-12', salon: 'Terraza Ñandú' })
    expect(m.split('\n')[0]).toBe(
      'Hola, quiero cotizar con Salón Jardín para el sábado 12 de diciembre de 2026 en Terraza Ñandú:',
    )
  })

  it('sin fecha el mensaje queda exactamente como antes, con o sin referencia vacía', () => {
    const base = mensajeCotizacion('Salón Jardín', c)
    expect(mensajeCotizacion('Salón Jardín', c, null)).toBe(base)
    expect(mensajeCotizacion('Salón Jardín', c, undefined)).toBe(base)
    expect(base.split('\n')[0]).toBe('Hola, quiero cotizar con Salón Jardín:')
  })

  it('un salón nulo o vacío no se menciona', () => {
    const sinSalon = mensajeCotizacion('X', c, { fecha: '2026-12-12' })
    expect(mensajeCotizacion('X', c, { fecha: '2026-12-12', salon: null })).toBe(sinSalon)
    expect(mensajeCotizacion('X', c, { fecha: '2026-12-12', salon: '' })).toBe(sinSalon)
  })

  it('el enlace lleva la fecha con acentos y símbolos intactos', () => {
    const href = enlaceCotizacion('6641234567', 'Pasteles & Fiestas «Ñ»', c, {
      fecha: '2027-03-01',
      salon: 'Jardín #1 & 50%',
    })
    expect(href.startsWith('https://wa.me/526641234567?text=')).toBe(true)
    expect(href).not.toMatch(/[\s\n]/)
    const texto = new URL(href).searchParams.get('text')!
    expect(texto.split('\n')[0]).toBe(
      'Hola, quiero cotizar con Pasteles & Fiestas «Ñ» para el lunes 1 de marzo de 2027 en Jardín #1 & 50%:',
    )
  })
})

describe('enlaceCotizacion', () => {
  it('abre wa.me con 52, el teléfono y el texto codificado', () => {
    const c = cotizar(catalogo, { paqueteId: 'p1', cantidades: {} })!
    const href = enlaceCotizacion('6641234567', 'Salón Jardín', c)
    expect(href.startsWith('https://wa.me/526641234567?text=')).toBe(true)
    expect(href).not.toMatch(/[\s\n]/)
    expect(new URL(href).searchParams.get('text')).toBe(mensajeCotizacion('Salón Jardín', c))
  })

  it('acentos, & , # , % y comillas viajan intactos', () => {
    const raro: CatalogoPublico = {
      paquetes: [{ id: 'p', nombre: 'Café & Música «VIP» 50% #1 ñandú', precio: '100' }],
      servicios: [{ id: 's', nombre: 'Piñata "estrella" & más', precio: '250' }],
    }
    const c = cotizar(raro, { paqueteId: 'p', cantidades: { s: 2 } })!
    const href = enlaceCotizacion('6641234567', 'Pasteles & Fiestas «Ñ»', c)
    const texto = new URL(href).searchParams.get('text')!
    expect(texto).toBe(mensajeCotizacion('Pasteles & Fiestas «Ñ»', c))
    expect(texto).toContain('Café & Música «VIP» 50% #1 ñandú')
    expect(texto).toContain('2 × Piñata "estrella" & más — $5.00')
  })

  it('una cotización con muchos servicios sigue siendo un enlace razonable', () => {
    const muchos: CatalogoPublico = {
      paquetes: [{ id: 'p', nombre: 'Paquete', precio: '100' }],
      servicios: Array.from({ length: 20 }, (_, i) => ({
        id: `s${i}`,
        nombre: `Servicio número ${i} con un nombre bastante largo`,
        precio: '100',
      })),
    }
    const cantidades = Object.fromEntries(muchos.servicios.map((s) => [s.id, 1]))
    const href = enlaceCotizacion(
      '6641234567',
      'Salón',
      cotizar(muchos, { paqueteId: 'p', cantidades })!,
    )
    expect(href.length).toBeLessThan(4000)
  })
})
