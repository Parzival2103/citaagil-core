import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { catalogQueries } from '@/modules/catalog/queries'
import { catalogService } from '@/modules/catalog/service'
import { settingsService } from '@/modules/settings/service'
import { saveCatalogRows } from '@/app/(onboarding)/empezar/catalogo/save-rows'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v'] }

describe('saveCatalogRows', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('crea paquetes y servicios con el precio en centavos', async () => {
    await saveCatalogRows(owner, [
      { kind: 'package', name: 'Boda', price: '25000.00' },
      { kind: 'service', name: 'DJ', price: '3000' },
    ])
    expect((await prisma.package.findFirstOrThrow()).price).toBe(2_500_000n)
    expect((await prisma.service.findFirstOrThrow()).price).toBe(300_000n)
    expect(await catalogQueries.countActive(owner)).toBe(2)
  })

  it('con el catálogo vacío y sin renglones se rechaza; con catálogo existente pasa', async () => {
    await expect(saveCatalogRows(owner, [])).rejects.toMatchObject({ code: 'VALIDATION' })
    await catalogService.createPackage(owner, { name: 'Previo', price: '100.00' })
    await expect(saveCatalogRows(owner, [])).resolves.toBeUndefined()
  })

  it('el Vendedor recibe Forbidden y no crea nada', async () => {
    await expect(
      saveCatalogRows(seller, [{ kind: 'package', name: 'Boda', price: '1.00' }]),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(await prisma.package.count()).toBe(0)
  })
})
