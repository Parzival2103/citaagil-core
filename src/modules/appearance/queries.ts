import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { parseEnabledModules, type EnabledModules } from './schemas'

export const appearanceQueries = {
  /** Cabecera: nombre, logo y marca. Sin `authorize`. */
  async getAppearance() {
    return prisma.company.findUniqueOrThrow({
      where: { id: 1 },
      select: { name: true, logoPath: true, primaryColor: true, menuScheme: true },
    })
  },
  async getModules(ctx: Ctx): Promise<EnabledModules> {
    authorize(ctx, 'venue.read')
    const row = await prisma.settings.findUniqueOrThrow({
      where: { id: 1 },
      select: { enabledModules: true },
    })
    return parseEnabledModules(row.enabledModules)
  },
}
