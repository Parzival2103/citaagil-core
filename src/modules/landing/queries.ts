import { prisma } from '@/lib/db'
import { logger } from '@/lib/logger'
import { areaOn, currentPlan } from '@/lib/plan'
import type { CatalogoPublico } from './domain/cotizacion'
import { landingStoredSchema, type FotoGuardada, type LandingContent } from './schemas'

export type LandingPublica = {
  content: LandingContent
  company: {
    name: string
    logoPath: string | null
    phone: string | null
    email: string | null
    address: string | null
  }
  salones: {
    id: string
    name: string
    capacity: number
    occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
    descripcion: string | null
    foto: FotoGuardada | null
  }[]
}

/** D-31: lectura pública sin ctx. Solo lo que el contenido publica (diseño §1.3). */
export const landingQueries = {
  async getPublished(): Promise<LandingPublica | null> {
    const row = await prisma.landing.findUnique({ where: { id: 1 } })
    if (!row?.publishedAt) return null
    const parsed = landingStoredSchema.safeParse(row.content)
    if (!parsed.success) {
      logger.warn({ issues: parsed.error.issues.length }, 'landing: contenido guardado inválido')
      return null
    }
    const content = parsed.data
    const venues = await prisma.venue.findMany({
      where: { id: { in: content.salones.map((s) => s.venueId) }, archivedAt: null },
      select: { id: true, name: true, capacity: true, occupancyMode: true },
    })
    const porId = new Map(venues.map((v) => [v.id, v]))
    const salones = content.salones.flatMap((s) => {
      const v = porId.get(s.venueId)
      return v ? [{ ...v, descripcion: s.descripcion, foto: s.foto }] : []
    })
    if (salones.length === 0) return null
    const company = await prisma.company.findUniqueOrThrow({
      where: { id: 1 },
      select: { name: true, logoPath: true, phone: true, email: true, address: true },
    })
    return { content, company, salones }
  },
  async hasPublished(): Promise<boolean> {
    const row = await prisma.landing.findUnique({
      where: { id: 1 },
      select: { publishedAt: true },
    })
    return !!row?.publishedAt
  },
  /**
   * D-31 (cotización rápida): lectura pública sin ctx. Solo paquetes y servicios que el Propietario
   * marcó como públicos y que no están archivados, y de cada uno solo `id`, nombre y precio (en
   * centavos, como cadena). Sin el área de catálogo (Starter) o sin ningún paquete público, `null`:
   * el bloque no se pinta.
   */
  async getPublicCatalog(): Promise<CatalogoPublico | null> {
    if (!areaOn(currentPlan().name, 'catalog')) return null
    const where = { isPublic: true, archivedAt: null }
    const select = { id: true, name: true, price: true } as const
    const orderBy = { name: 'asc' } as const
    const [paquetes, servicios] = await Promise.all([
      prisma.package.findMany({ where, select, orderBy }),
      prisma.service.findMany({ where, select, orderBy }),
    ])
    if (paquetes.length === 0) return null
    const item = (r: { id: string; name: string; price: bigint }) => ({
      id: r.id,
      nombre: r.name,
      precio: r.price.toString(),
    })
    return { paquetes: paquetes.map(item), servicios: servicios.map(item) }
  },
  async status() {
    const row = await prisma.landing.findUnique({ where: { id: 1 } })
    const c = row ? landingStoredSchema.safeParse(row.content) : null
    return {
      publicado: !!row?.publishedAt,
      actualizado: row?.updatedAt.toISOString() ?? null,
      fotos: c?.success ? c.data.carrusel.length + c.data.galeria.length : 0,
      salones: c?.success ? c.data.salones.length : 0,
    }
  },
}
