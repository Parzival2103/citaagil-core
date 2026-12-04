import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { formatMoney } from '@/lib/money'
import { tryNormalizeMxPhone } from '@/lib/phone-mx'
import {
  escribirFotos,
  idsUsados,
  podarFotos,
  prepararFoto,
  type FotoPreparada,
} from '@/modules/landing/photos'
import {
  catalogoDeCotizacion,
  landingInputSchema,
  type FotoGuardada,
  type LandingContent,
} from '@/modules/landing/schemas'
import { landingService } from '@/modules/landing/service'
import { depositRuleFor } from '@/modules/payments/domain/balance'

export type LandingLoadReport = {
  modo: 'dry-run' | 'apply'
  salones: { nombre: string; capacidad: number; anticipo: string }[] // «20 %» o «$1,000.00»
  fotos: number
  paquetes: number
  amenidades: number
  reservas: string[] // tal cual, para compararlas con `anticipo`
  avisos: string[]
}

/**
 * Valida y carga el contenido de la página pública desde una carpeta (diseño §6). Todo se valida y
 * las fotos se preparan en memoria antes de escribir nada; con `dry-run` no se escribe.
 */
export async function landingLoad(
  ctx: Ctx,
  p: { dir: string; modo: 'dry-run' | 'apply'; filesDir: string },
): Promise<LandingLoadReport> {
  authorize(ctx, 'system.landing')
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(path.join(p.dir, 'contenido.json'), 'utf8'))
  } catch {
    throw new ValidationError('No se pudo leer contenido.json', 'contenido')
  }
  const r = landingInputSchema.safeParse(raw)
  if (!r.success) {
    const i = r.error.issues[0]
    throw new ValidationError(`contenido.json: ${i?.path.join('.')} ${i?.message}`, 'contenido')
  }
  const input = r.data
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  const venues = await prisma.venue.findMany({ where: { archivedAt: null } })
  const porNombre = new Map(venues.map((v) => [v.name, v]))
  for (const s of input.salones) {
    if (!porNombre.has(s.nombre)) {
      throw new ValidationError(`El salón «${s.nombre}» no existe o está archivado`, 'salones')
    }
  }
  const company = await prisma.company.findUniqueOrThrow({
    where: { id: 1 },
    select: { phone: true },
  })
  const whatsapp = tryNormalizeMxPhone(input.whatsapp ?? company.phone ?? '')
  if (!whatsapp) {
    throw new ValidationError(
      'Falta un WhatsApp válido en el contenido o en la empresa',
      'whatsapp',
    )
  }

  // Fotos: todas en memoria antes de escribir nada.
  const preparadas = new Map<string, FotoPreparada>()
  const guardar = async (f: { archivo: string; alt: string }): Promise<FotoGuardada> => {
    let foto = preparadas.get(f.archivo)
    if (!foto) {
      let bytes: Uint8Array
      try {
        bytes = new Uint8Array(await readFile(path.join(p.dir, f.archivo)))
      } catch {
        throw new ValidationError(`${f.archivo}: no existe`, 'foto')
      }
      foto = await prepararFoto(bytes, f.archivo)
      preparadas.set(f.archivo, foto)
    }
    return { id: foto.id, alt: f.alt, ancho: foto.ancho, alto: foto.alto }
  }
  const { vitrina, cotizacion: cotizacionIn, ...resto } = input
  const content: LandingContent = {
    ...resto,
    vitrina,
    cotizacion: vitrina && cotizacionIn ? catalogoDeCotizacion(cotizacionIn) : null,
    whatsapp,
    carrusel: await Promise.all(input.carrusel.map(guardar)),
    galeria: await Promise.all(input.galeria.map(guardar)),
    salones: await Promise.all(
      input.salones.map(async (s) => ({
        venueId: porNombre.get(s.nombre)!.id,
        descripcion: s.descripcion,
        foto: s.foto ? await guardar(s.foto) : null,
      })),
    ),
  }
  const avisos: string[] = []
  const reporte: LandingLoadReport = {
    modo: p.modo,
    salones: input.salones.map((s) => {
      const v = porNombre.get(s.nombre)!
      if (v.capacity === 0) avisos.push(`${s.nombre}: capacidad 0, la página no mostrará cupo`)
      const rule = depositRuleFor(v, settings)
      return {
        nombre: s.nombre,
        capacidad: v.capacity,
        // PERCENT viene en bps (2000 = 20 %); FIXED en centavos.
        anticipo:
          rule.type === 'PERCENT' ? `${Number(rule.value) / 100} %` : formatMoney(rule.value),
      }
    }),
    fotos: idsUsados(content).size,
    paquetes: content.paquetes.items.length,
    amenidades: content.amenidades.items.length,
    reservas: content.reservas,
    avisos,
  }
  if (content.disponibilidad.dias.length === 0) {
    avisos.push('disponibilidad.dias vacío: no habrá sugerencias')
  }
  for (const it of content.paquetes.items) {
    if (!it.desde) avisos.push(`Paquete «${it.titulo}» sin precio «desde»`)
  }
  if (content.mensajeWhatsapp && !content.mensajeWhatsapp.includes('{fecha}')) {
    avisos.push(
      'mensajeWhatsapp sin {fecha}: «Apartar por WhatsApp» no llevará la fecha consultada',
    )
  }
  if (p.modo === 'dry-run') return reporte
  await escribirFotos(p.filesDir, [...preparadas.values()])
  await landingService.publish(ctx, content)
  await podarFotos(p.filesDir, idsUsados(content))
  return reporte
}
