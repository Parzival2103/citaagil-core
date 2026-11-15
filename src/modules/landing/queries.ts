import { prisma } from '@/lib/db'
import { logger } from '@/lib/logger'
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
