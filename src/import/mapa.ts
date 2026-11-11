import { z } from 'zod'
import { ImportFatalError } from './tipos'

const dict = <T extends z.ZodType>(v: T) => z.record(z.string(), v)
const categoria = z.enum([
  'STAFF',
  'EVENT_SUPPLIERS',
  'MAINTENANCE',
  'UTILITIES',
  'SUPPLIES',
  'RENT',
  'ADVERTISING',
  'OTHER',
])

export const mapaSchema = z
  .object({
    sistema: z.string().regex(/^[a-z0-9-]+$/, 'sistema: minúsculas, números y guiones'),
    usuarioPorDefecto: z.string().trim().toLowerCase().email(),
    formatos: z
      .object({
        fecha: z.enum(['AAAA-MM-DD', 'DD/MM/AAAA', 'MM/DD/AAAA']),
        hora: z.enum(['HH:mm', 'HH:mm:ss']),
        decimal: z.enum(['.', ',']),
      })
      .strict(),
    columnas: z
      .partialRecord(
        z.enum(['clientes', 'eventos', 'lineas', 'abonos', 'gastos']),
        dict(z.string()),
      )
      .default({}),
    valores: z
      .object({
        estadoEvento: dict(z.enum(['cotizado', 'activo', 'completado', 'cancelado'])),
        estadoAbono: dict(z.enum(['aceptado', 'por_revisar', 'rechazado', 'anulado'])).optional(),
        estadoGasto: dict(z.enum(['vigente', 'anulado'])).optional(),
        metodo: dict(z.enum(['CASH', 'TRANSFER', 'OTHER'])).optional(),
        categoria: dict(categoria).optional(),
      })
      .strict(),
    vendedores: dict(z.string().trim().toLowerCase().email())
      .refine(
        (v) => !('*' in v),
        'vendedores no admite comodín: lo no listado va a usuarioPorDefecto',
      )
      .default({}),
    salones: dict(z.string().trim().min(1)).default({}),
  })
  .strict() // una clave mal escrita (`vendedor`, `estadoAbonos`) hace fallar el mapa en vez de ignorarse
export type Mapa = z.output<typeof mapaSchema>

export function leerMapa(raw: unknown): Mapa {
  const r = mapaSchema.safeParse(raw)
  if (!r.success) {
    const i = r.error.issues[0]
    throw new ImportFatalError(
      `Mapa inválido: ${i?.path.join('.') ?? ''} ${i?.message ?? ''}`.trim(),
    )
  }
  return r.data
}

/** Sin comodín no se adivina: `null` = valor no mapeado (diseño §3). */
export function traducirValor(d: Record<string, string> | undefined, celda: string): string | null {
  if (!d) return null
  if (Object.hasOwn(d, celda)) return d[celda]!
  if (Object.hasOwn(d, '*')) return d['*']!
  return null
}
