import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { landingQueries } from '@/modules/landing/queries'
import { truncateAll } from '../helpers/db'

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

type Extra = { isPublic?: boolean; archivedAt?: Date | null }
const paquete = (name: string, price: bigint, extra: Extra = {}) =>
  prisma.package.create({ data: { name, price, ...extra } })
const servicio = (name: string, price: bigint, extra: Extra = {}) =>
  prisma.service.create({ data: { name, price, ...extra } })

describe('landingQueries.getPublicCatalog', () => {
  beforeEach(async () => {
    active.name = 'max'
    await truncateAll()
  })

  it('por omisión nada es público: null', async () => {
    await paquete('Paquete A', 1500000n)
    await servicio('Mesa de dulces', 180000n)
    expect(await landingQueries.getPublicCatalog()).toBeNull()
  })

  it('devuelve solo lo marcado, con id, nombre y precio como cadena, por nombre', async () => {
    const b = await paquete('Paquete B', 2500000n, { isPublic: true })
    const a = await paquete('Paquete A', 1500000n, { isPublic: true })
    await paquete('Paquete oculto', 900000n)
    const s = await servicio('Mesa de dulces', 180000n, { isPublic: true })
    await servicio('Servicio oculto', 50000n)

    const r = await landingQueries.getPublicCatalog()
    expect(r).toEqual({
      paquetes: [
        { id: a.id, nombre: 'Paquete A', precio: '1500000' },
        { id: b.id, nombre: 'Paquete B', precio: '2500000' },
      ],
      servicios: [{ id: s.id, nombre: 'Mesa de dulces', precio: '180000' }],
    })
  })

  it('solo salen id, nombre y precio: ni fechas, ni la marca, ni archivedAt', async () => {
    await paquete('Paquete A', 1500000n, { isPublic: true })
    await servicio('Mesa de dulces', 180000n, { isPublic: true })
    const r = (await landingQueries.getPublicCatalog())!
    for (const item of [...r.paquetes, ...r.servicios])
      expect(Object.keys(item).sort()).toEqual(['id', 'nombre', 'precio'])
    const json = JSON.stringify(r)
    for (const prohibido of ['createdAt', 'updatedAt', 'archivedAt', 'isPublic', 'is_public'])
      expect(json).not.toContain(prohibido)
  })

  it('un archivado con la marca no sale; desarchivarlo lo devuelve con la marca que tenía', async () => {
    const a = await paquete('Paquete A', 1500000n, { isPublic: true })
    const b = await paquete('Paquete B', 2500000n, { isPublic: true, archivedAt: new Date() })
    const s = await servicio('Mesa de dulces', 180000n, { isPublic: true, archivedAt: new Date() })
    let r = (await landingQueries.getPublicCatalog())!
    expect(r.paquetes.map((p) => p.id)).toEqual([a.id])
    expect(r.servicios).toEqual([])

    await prisma.package.update({ where: { id: b.id }, data: { archivedAt: null } })
    await prisma.service.update({ where: { id: s.id }, data: { archivedAt: null } })
    r = (await landingQueries.getPublicCatalog())!
    expect(r.paquetes.map((p) => p.id)).toEqual([a.id, b.id])
    expect(r.servicios.map((x) => x.id)).toEqual([s.id])
  })

  it('servicios públicos sin ningún paquete público: null (no hay bloque)', async () => {
    await paquete('Paquete A', 1500000n)
    await servicio('Mesa de dulces', 180000n, { isPublic: true })
    expect(await landingQueries.getPublicCatalog()).toBeNull()
  })

  it('un paquete público sin servicios públicos: solo el paquete', async () => {
    const a = await paquete('Paquete A', 1500000n, { isPublic: true })
    await servicio('Mesa de dulces', 180000n)
    expect(await landingQueries.getPublicCatalog()).toEqual({
      paquetes: [{ id: a.id, nombre: 'Paquete A', precio: '1500000' }],
      servicios: [],
    })
  })

  it('el precio 0 y los importes grandes viajan exactos', async () => {
    await paquete('Cortesía', 0n, { isPublic: true })
    await servicio('Gran servicio', 10n ** 13n, { isPublic: true })
    const r = (await landingQueries.getPublicCatalog())!
    expect(r.paquetes[0]!.precio).toBe('0')
    expect(r.servicios[0]!.precio).toBe('10000000000000')
  })

  it('la regla de plan: Starter no tiene catálogo, Plus y Max sí', async () => {
    await paquete('Paquete A', 1500000n, { isPublic: true })
    active.name = 'starter'
    expect(await landingQueries.getPublicCatalog()).toBeNull()
    active.name = 'plus'
    expect((await landingQueries.getPublicCatalog())?.paquetes).toHaveLength(1)
    active.name = 'max'
    expect((await landingQueries.getPublicCatalog())?.paquetes).toHaveLength(1)
  })
})
