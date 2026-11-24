import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { truncateAll } from '../helpers/db'

describe('catálogo: marca pública', () => {
  beforeEach(truncateAll)

  it('un paquete y un servicio nuevos no son públicos', async () => {
    const p = await prisma.package.create({ data: { name: 'Paquete', price: 100n } })
    const s = await prisma.service.create({ data: { name: 'Servicio', price: 100n } })
    expect(p.isPublic).toBe(false)
    expect(s.isPublic).toBe(false)
  })

  it('una fila escrita sin la columna (como las que ya existían) queda no pública', async () => {
    await prisma.$executeRawUnsafe(
      `INSERT INTO packages (id, name, price, updated_at) VALUES ('p-viejo', 'Viejo', 100, now())`,
    )
    await prisma.$executeRawUnsafe(
      `INSERT INTO services (id, name, price, updated_at) VALUES ('s-viejo', 'Viejo', 100, now())`,
    )
    const p = await prisma.$queryRawUnsafe<{ is_public: boolean }[]>(
      `SELECT is_public FROM packages WHERE id = 'p-viejo'`,
    )
    const s = await prisma.$queryRawUnsafe<{ is_public: boolean }[]>(
      `SELECT is_public FROM services WHERE id = 's-viejo'`,
    )
    expect(p[0]?.is_public).toBe(false)
    expect(s[0]?.is_public).toBe(false)
  })
})
