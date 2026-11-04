import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { catalogQueries } from '@/modules/catalog/queries'
import { catalogService } from '@/modules/catalog/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }

describe('catalog', () => {
  beforeEach(truncateAll)

  it('P crea, actualiza y archiva paquetes y servicios; V no', async () => {
    const { id: pkgId } = await catalogService.createPackage(owner, {
      name: 'Paquete 100 personas',
      price: '12500.00',
    })
    await expect(
      catalogService.createPackage(seller, { name: 'X', price: '100.00' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })

    await catalogService.updatePackage(owner, pkgId, {
      name: 'Paquete 120 personas',
      price: '15000.00',
    })
    const packages = await catalogQueries.listPackages(seller)
    expect(packages).toHaveLength(1)
    expect(packages[0]?.price).toBe(1500000n)

    await catalogService.archivePackage(owner, pkgId)
    expect(await catalogQueries.listPackages(owner)).toHaveLength(0)

    const { id: svcId } = await catalogService.createService(owner, {
      name: 'Mesa de dulces',
      price: '1800.00',
    })
    const services = await catalogQueries.listServices(seller)
    expect(services.map((s) => s.id)).toEqual([svcId])
  })

  it('editar un archivado responde como si no existiera', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete', price: '100.00' })
    await catalogService.archivePackage(owner, id)
    await expect(
      catalogService.updatePackage(owner, id, { name: 'Paquete', price: '100.00' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(await catalogQueries.listPackages(owner)).toHaveLength(0)
  })

  it('rechaza nombre corto y precio inválido', async () => {
    await expect(
      catalogService.createPackage(owner, { name: 'A', price: '100.00' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(
      catalogService.createPackage(owner, { name: 'Paquete', price: 'abc' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })
})
