import { prisma } from '@/lib/db'

export const appearanceQueries = {
  /** Cabecera: nombre, logo y marca. Sin `authorize`. */
  async getAppearance() {
    return prisma.company.findUniqueOrThrow({
      where: { id: 1 },
      select: { name: true, logoPath: true, primaryColor: true, menuScheme: true },
    })
  },
}
