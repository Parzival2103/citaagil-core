import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setCatalogItemPublicAction } from '@/app/(app)/(v0)/configuracion/catalogo/actions'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { catalogService } from '@/modules/catalog/service'
import { truncateAll } from '../helpers/db'

const session = vi.hoisted(() => ({ ctx: null as Ctx | null }))
vi.mock('@/lib/authz/server', () => ({
  requireCtx: async () => {
    if (!session.ctx) throw new Error('sin sesión de prueba')
    return session.ctx
  },
}))
const revalidatePath = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath }))

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }

function form(fields: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

describe('setCatalogItemPublicAction', () => {
  beforeEach(async () => {
    session.ctx = owner
    revalidatePath.mockClear()
    await truncateAll()
  })

  it('el Propietario enciende y apaga un paquete y se refresca la lista', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete', price: '100.00' })
    const on = await setCatalogItemPublicAction(
      null,
      form({ kind: 'package', id, isPublic: 'true' }),
    )
    expect(on).toEqual({ ok: true, data: { isPublic: true } })
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(true)
    expect(revalidatePath).toHaveBeenCalledWith('/configuracion/catalogo')

    const off = await setCatalogItemPublicAction(
      null,
      form({ kind: 'package', id, isPublic: 'false' }),
    )
    expect(off).toEqual({ ok: true, data: { isPublic: false } })
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)
  })

  it('un servicio también; cualquier valor que no sea «true» apaga', async () => {
    const { id } = await catalogService.createService(owner, { name: 'Mesa', price: '100.00' })
    await setCatalogItemPublicAction(null, form({ kind: 'service', id, isPublic: 'true' }))
    expect((await prisma.service.findUniqueOrThrow({ where: { id } })).isPublic).toBe(true)
    const r = await setCatalogItemPublicAction(
      null,
      form({ kind: 'service', id, isPublic: 'quizá' }),
    )
    expect(r).toEqual({ ok: true, data: { isPublic: false } })
    expect((await prisma.service.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)
  })

  it('el Vendedor recibe FORBIDDEN y nada cambia ni se refresca', async () => {
    const { id } = await catalogService.createPackage(owner, { name: 'Paquete', price: '100.00' })
    session.ctx = seller
    const r = await setCatalogItemPublicAction(
      null,
      form({ kind: 'package', id, isPublic: 'true' }),
    )
    expect(r).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } })
    expect((await prisma.package.findUniqueOrThrow({ where: { id } })).isPublic).toBe(false)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('un id que no existe responde NOT_FOUND', async () => {
    const r = await setCatalogItemPublicAction(
      null,
      form({ kind: 'package', id: 'no-existe', isPublic: 'true' }),
    )
    expect(r).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
  })
})
