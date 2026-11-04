import { cache } from 'react'
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'

/**
 * Datos de cabecera visibles para cualquier usuario autenticado (nombre, logo, marca, zona,
 * moneda). `cache()` de React deduplica esta consulta dentro del mismo árbol de render: tanto
 * el layout raíz como el layout de `(app)` la llaman por separado en cada request.
 */
const getCompany = cache(async function getCompany() {
  return prisma.company.findUniqueOrThrow({
    where: { id: 1 },
    select: {
      name: true,
      logoPath: true,
      primaryColor: true,
      menuScheme: true,
      timeZone: true,
      currency: true,
    },
  })
})

export const settingsQueries = {
  getCompany,
  async getCompanyPrivate(ctx: Ctx) {
    authorize(ctx, 'settings.manage')
    return prisma.company.findUniqueOrThrow({ where: { id: 1 } })
  },
  async getSettings(ctx: Ctx) {
    authorize(ctx, 'venue.read')
    return prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  },
  async onboardingMarks(
    ctx: Ctx,
  ): Promise<{ companyConfirmed: boolean; policiesConfirmed: boolean }> {
    authorize(ctx, 'settings.manage')
    const [company, settings] = await Promise.all([
      prisma.company.findUniqueOrThrow({
        where: { id: 1 },
        select: { onboardingConfirmedAt: true },
      }),
      prisma.settings.findUniqueOrThrow({
        where: { id: 1 },
        select: { policiesConfirmedAt: true },
      }),
    ])
    return {
      companyConfirmed: company.onboardingConfirmedAt !== null,
      policiesConfirmed: settings.policiesConfirmedAt !== null,
    }
  },
}
