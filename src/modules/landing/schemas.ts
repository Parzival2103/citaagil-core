import { z } from 'zod'
import { parseMoney } from '@/lib/money'

export const DIAS = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'] as const
export type Dia = (typeof DIAS)[number]

const texto = (min: number, max: number) => z.string().trim().min(min).max(max)
const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null))
// Relativa a la carpeta, sin `..` ni ruta absoluta.
const archivo = z
  .string()
  .regex(
    /^(?!\/)(?!.*(^|\/)\.\.(\/|$))[\w\-./ ]+\.(jpe?g|png|webp)$/i,
    'archivo: ruta relativa a jpg, png o webp',
  )
const fotoEntrada = z.object({ archivo, alt: texto(3, 120) })
const pesos = z.string().transform((v, ctx) => {
  try {
    return parseMoney(v).toString()
  } catch {
    ctx.addIssue({ code: 'custom', message: 'desde: importe inválido' })
    return z.NEVER
  }
})

export const landingInputSchema = z.object({
  version: z.literal(1),
  titulo: texto(3, 80),
  subtitulo: opcional(160),
  etiqueta: opcional(60),
  whatsapp: z.string().trim().optional(),
  mensajeWhatsapp: opcional(300),
  carrusel: z.array(fotoEntrada).min(1).max(8),
  salones: z
    .array(
      z.object({
        nombre: texto(1, 120),
        descripcion: opcional(200),
        foto: fotoEntrada.optional(),
      }),
    )
    .min(1),
  disponibilidad: z
    .object({
      dias: z.array(z.enum(DIAS)).default(['vie', 'sab', 'dom']),
      sugerencias: z.number().int().min(1).max(10).default(5),
      semanas: z.number().int().min(1).max(8).default(4),
    })
    .default({ dias: ['vie', 'sab', 'dom'], sugerencias: 5, semanas: 4 }),
  paquetes: z
    .object({
      nota: opcional(300),
      extras: opcional(300),
      items: z
        .array(
          z.object({
            titulo: texto(1, 60),
            desde: pesos.optional().transform((v) => v ?? null),
            detalle: opcional(120),
            incluye: z.array(texto(1, 80)).max(12).default([]),
          }),
        )
        .max(12)
        .default([]),
    })
    .default({ nota: null, extras: null, items: [] }),
  amenidades: z
    .object({ items: z.array(texto(1, 80)).max(24).default([]), nota: opcional(300) })
    .default({ items: [], nota: null }),
  reservas: z.array(texto(1, 160)).max(10).default([]),
  galeria: z.array(fotoEntrada).max(24).default([]),
  ubicacion: z
    .object({ texto: opcional(300), consulta: texto(3, 200) })
    .optional()
    .transform((v) => v ?? null),
  cierre: z
    .object({ titulo: texto(1, 80), texto: opcional(300) })
    .optional()
    .transform((v) => v ?? null),
  descripcion: opcional(160),
})
export type LandingInput = z.output<typeof landingInputSchema>

const fotoGuardada = z.object({
  id: z.string().regex(/^[a-f0-9]{16}$/),
  alt: z.string(),
  ancho: z.number().int().positive(),
  alto: z.number().int().positive(),
})
export type FotoGuardada = z.output<typeof fotoGuardada>

export const landingStoredSchema = z.object({
  version: z.literal(1),
  titulo: z.string(),
  subtitulo: z.string().nullable(),
  etiqueta: z.string().nullable(),
  whatsapp: z.string().regex(/^\d{10}$/),
  mensajeWhatsapp: z.string().nullable(),
  carrusel: z.array(fotoGuardada).min(1),
  salones: z
    .array(
      z.object({
        venueId: z.string(),
        descripcion: z.string().nullable(),
        foto: fotoGuardada.nullable(),
      }),
    )
    .min(1),
  disponibilidad: z.object({
    dias: z.array(z.enum(DIAS)),
    sugerencias: z.number().int(),
    semanas: z.number().int(),
  }),
  paquetes: z.object({
    nota: z.string().nullable(),
    extras: z.string().nullable(),
    items: z.array(
      z.object({
        titulo: z.string(),
        desde: z.string().regex(/^\d+$/).nullable(),
        detalle: z.string().nullable(),
        incluye: z.array(z.string()),
      }),
    ),
  }),
  amenidades: z.object({ items: z.array(z.string()), nota: z.string().nullable() }),
  reservas: z.array(z.string()),
  galeria: z.array(fotoGuardada),
  ubicacion: z.object({ texto: z.string().nullable(), consulta: z.string() }).nullable(),
  cierre: z.object({ titulo: z.string(), texto: z.string().nullable() }).nullable(),
  descripcion: z.string().nullable(),
})
export type LandingContent = z.output<typeof landingStoredSchema>
