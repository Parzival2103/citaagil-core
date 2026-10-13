import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'

export const settingsQueries = {
  /** Datos de cabecera visibles para cualquier usuario autenticado (nombre, logo, marca, zona, moneda). */
  async getCompany() {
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
  },
  async getCompanyPrivate(ctx: Ctx) {
    authorize(ctx, 'settings.manage')
    return prisma.company.findUniqueOrThrow({ where: { id: 1 } })
  },
  async getSettings(ctx: Ctx) {
    authorize(ctx, 'venue.read')
    return prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  },
}
