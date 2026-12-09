import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { landingInputSchema, landingStoredSchema } from '@/modules/landing/schemas'

const foto = (archivo = 'fotos/a.jpg') => ({ archivo, alt: 'Jardín de día' })
const minimo = {
  version: 1,
  titulo: 'Tu evento',
  carrusel: [foto()],
  salones: [{ nombre: 'Jardín' }],
}

describe('landingInputSchema', () => {
  it('acepta el mínimo y completa los valores por defecto', () => {
    const r = landingInputSchema.parse(minimo)
    expect(r.disponibilidad).toEqual({ dias: ['vie', 'sab', 'dom'], sugerencias: 5, semanas: 4 })
    expect(r.paquetes.items).toEqual([])
    expect(r.galeria).toEqual([])
  })
  it('rechaza otra versión, título corto y carrusel vacío o con más de 8', () => {
    expect(landingInputSchema.safeParse({ ...minimo, version: 2 }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, titulo: 'Ab' }).success).toBe(false)
    expect(landingInputSchema.safeParse({ ...minimo, carrusel: [] }).success).toBe(false)
    expect(
      landingInputSchema.safeParse({ ...minimo, carrusel: Array(9).fill(foto()) }).success,
    ).toBe(false)
  })
  it('rechaza rutas con .., absolutas y alt corto', () => {
    expect(landingInputSchema.safeParse({ ...minimo, carrusel: [foto('../x.jpg')] }).success).toBe(
      false,
    )
    expect(
      landingInputSchema.safeParse({ ...minimo, carrusel: [foto('/etc/x.jpg')] }).success,
    ).toBe(false)
    expect(
      landingInputSchema.safeParse({ ...minimo, carrusel: [{ archivo: 'a.jpg', alt: 'x' }] })
        .success,
    ).toBe(false)
  })
  it('desde en pesos pasa a centavos como cadena; inválido rechaza', () => {
    const r = landingInputSchema.parse({
      ...minimo,
      paquetes: { items: [{ titulo: '50 personas', desde: '10,000' }] },
    })
    expect(r.paquetes.items[0]!.desde).toBe('1000000')
    expect(
      landingInputSchema.safeParse({
        ...minimo,
        paquetes: { items: [{ titulo: 'x', desde: 'diez' }] },
      }).success,
    ).toBe(false)
  })
  it('días válidos y topes de sugerencias y semanas', () => {
    expect(
      landingInputSchema.safeParse({ ...minimo, disponibilidad: { dias: ['sabado'] } }).success,
    ).toBe(false)
    expect(
      landingInputSchema.safeParse({ ...minimo, disponibilidad: { sugerencias: 11 } }).success,
    ).toBe(false)
    expect(
      landingInputSchema.safeParse({ ...minimo, disponibilidad: { semanas: 9 } }).success,
    ).toBe(false)
  })
})

describe('landingStoredSchema', () => {
  it('lee de vuelta un contenido guardado', () => {
    const guardado = {
      version: 1,
      titulo: 'Tu evento',
      subtitulo: null,
      etiqueta: null,
      whatsapp: '6641234567',
      mensajeWhatsapp: null,
      carrusel: [{ id: 'a'.repeat(16), alt: 'Jardín de día', ancho: 1600, alto: 900 }],
      salones: [{ venueId: 'v1', descripcion: null, foto: null }],
      disponibilidad: { dias: ['sab'], sugerencias: 5, semanas: 4 },
      paquetes: { nota: null, extras: null, items: [] },
      amenidades: { items: [], nota: null },
      reservas: [],
      galeria: [],
      ubicacion: null,
      cierre: null,
      descripcion: null,
      vitrina: false,
      cotizacion: null,
    }
    expect(landingStoredSchema.parse(guardado)).toEqual(guardado)
    const viejo = { ...guardado }
    delete (viejo as { vitrina?: boolean }).vitrina
    delete (viejo as { cotizacion?: unknown }).cotizacion
    expect(landingStoredSchema.parse(viejo)).toEqual(guardado)
  })
  it('vitrina true exige la lista y guarda el precio en centavos', () => {
    expect(landingInputSchema.safeParse({ ...minimo, vitrina: true }).success).toBe(false)
    const r = landingInputSchema.parse({
      ...minimo,
      vitrina: true,
      cotizacion: {
        paquetes: [{ nombre: 'Renta por persona', precio: '250' }],
        servicios: [{ nombre: 'DJ', precio: '3500' }],
      },
    })
    expect(r.vitrina).toBe(true)
    expect(r.cotizacion?.paquetes[0]?.precio).toBe('25000')
    expect(r.cotizacion?.servicios[0]?.precio).toBe('350000')
  })
  it('cotizacion admite 24 paquetes y, sin vitrina, una lista más larga no frena la carga', () => {
    const paquetes = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ nombre: `Paquete ${i + 1}`, precio: '100' }))
    expect(
      landingInputSchema.safeParse({
        ...minimo,
        vitrina: true,
        cotizacion: { paquetes: paquetes(24) },
      }).success,
    ).toBe(true)
    expect(
      landingInputSchema.safeParse({
        ...minimo,
        vitrina: true,
        cotizacion: { paquetes: paquetes(25) },
      }).success,
    ).toBe(false)
    const sinMarca = landingInputSchema.parse({
      ...minimo,
      vitrina: false,
      cotizacion: { paquetes: paquetes(40) },
    })
    expect(sinMarca.vitrina).toBe(false)
    expect(sinMarca.cotizacion).toBeUndefined()
  })
  it('la plantilla de la consola es válida y deja el cotizador en el JSON', () => {
    const raw = JSON.parse(
      readFileSync('scripts/ops/consola/plantilla-landing-contenido.json', 'utf8'),
    )
    const r = landingInputSchema.parse(raw)
    expect(r.vitrina).toBe(true)
    expect(r.cotizacion?.paquetes[0]).toMatchObject({
      nombre: 'Renta por persona',
      precio: '25000',
    })
    expect(r.cotizacion?.servicios[0]?.precio).toBe('350000')
  })
})
