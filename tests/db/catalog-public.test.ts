import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { catalogService } from '@/modules/catalog/service'
import { truncateAll } from '../helpers/db'

// Mismo mecanismo que `plan-gates.test.ts`: el plan activo se cambia sin reimportar `env`.
const active = { name: 'max' as PlanName }
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () =>
      actual.resolvePlan(
        active.name === 'starter'
          ? { PLAN: 'starter', MAX_VENUES: 1, MAX_USERS: 3 }
          : active.name === 'plus'
            ? { PLAN: 'plus', MAX_VENUES: 3, MAX_USERS: 8 }
            : { PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 },
      ),
  }
})

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: [] }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }

const auditOf = (entity: string, entityId: string) =>
  prisma.auditLog.findMany({ where: { entity, entityId }, orderBy: { at: 'asc' } })

describe('catálogo: cambiar la marca pública', () => {
  beforeEach(async () => {
    active.name = 'max'
    await truncateAll()
  })

  it('P enciende y apaga un paquete; cada cambio deja su entrada de auditoría', async () => {
    const { id } = await catalogService.createPackage(owner, {
      name: 'Paquete 100',
      price: '15000.00',
    })
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)

    await catalogService.setPackagePublic(owner, id, true)
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(true)
    await catalogService.setPackagePublic(owner, id, false)
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)

    const rows = (await auditOf('Package', id)).filter((r) => /publish/.test(r.action))
    expect(rows.map((r) => r.action)).toEqual(['package.publish', 'package.unpublish'])
    expect(rows[0]).toMatchObject({ before: { isPublic: false }, after: { isPublic: true } })
    expect(rows[1]).toMatchObject({ before: { isPublic: true }, after: { isPublic: false } })
    expect(rows[0]!.actorLabel).toBeTruthy()
  })

  it('P enciende y apaga un servicio con su auditoría', async () => {
    const { id } = await catalogService.createService(owner, {
      name: 'Mesa de dulces',
      price: '1800.00',
    })
    await catalogService.setServicePublic(owner, id, true)
    await catalogService.setServicePublic(owner, id, false)
    expect((await prisma.service.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)
    const rows = (await auditOf('Service', id)).filter((r) => /publish/.test(r.action))
    expect(rows.map((r) => r.action)).toEqual(['service.publish', 'service.unpublish'])
  })

  it('poner el mismo valor no escribe ni audita', async () => {
    const { id } = await catalogService.createPackage(owner, {
      name: 'Paquete 100',
      price: '15000.00',
    })
    await catalogService.setPackagePublic(owner, id, false)
    await catalogService.setPackagePublic(owner, id, true)
    await catalogService.setPackagePublic(owner, id, true)
    const rows = (await auditOf('Package', id)).filter((r) => /publish/.test(r.action))
    expect(rows).toHaveLength(1)
  })

  it('el Administrador y el Vendedor reciben FORBIDDEN y la marca no cambia', async () => {
    const pkg = await catalogService.createPackage(owner, {
      name: 'Paquete 100',
      price: '15000.00',
    })
    const svc = await catalogService.createService(owner, {
      name: 'Mesa de dulces',
      price: '1800.00',
    })
    for (const ctx of [admin, seller]) {
      await expect(catalogService.setPackagePublic(ctx, pkg.id, true)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      })
      await expect(catalogService.setServicePublic(ctx, svc.id, true)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      })
    }
    expect((await prisma.package.findUniqueOrThrow({ where: { id: pkg.id } })).isPublic).toBe(false)
    expect((await prisma.service.findUniqueOrThrow({ where: { id: svc.id } })).isPublic).toBe(false)
  })

  it('un archivado o un id inexistente responde como si no existiera', async () => {
    const { id } = await catalogService.createPackage(owner, {
      name: 'Paquete 100',
      price: '15000.00',
    })
    await catalogService.archivePackage(owner, id)
    await expect(catalogService.setPackagePublic(owner, id, true)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    await expect(catalogService.setPackagePublic(owner, 'no-existe', true)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    const svc = await catalogService.createService(owner, {
      name: 'Mesa de dulces',
      price: '1800.00',
    })
    await catalogService.archiveService(owner, svc.id)
    await expect(catalogService.setServicePublic(owner, svc.id, true)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('Starter no tiene catálogo: FORBIDDEN', async () => {
    const { id } = await catalogService.createPackage(owner, {
      name: 'Paquete 100',
      price: '15000.00',
    })
    active.name = 'starter'
    await expect(catalogService.setPackagePublic(owner, id, true)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('editar nombre o precio no cambia la marca', async () => {
    const { id } = await catalogService.createPackage(owner, {
      name: 'Paquete 100',
      price: '15000.00',
    })
    await catalogService.setPackagePublic(owner, id, true)
    await catalogService.updatePackage(owner, id, { name: 'Paquete 120', price: '17000.00' })
    const row = await prisma.package.findUniqueOrThrow({ where: { id } })
    expect(row).toMatchObject({ name: 'Paquete 120', price: 1700000n, isPublic: true })
  })
})
