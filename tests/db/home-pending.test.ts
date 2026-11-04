import { beforeEach, describe, expect, it } from 'vitest'
import { loadHomePending } from '@/app/(app)/(v0)/inicio/pending'
import { prisma } from '@/lib/db'
import {
  adminOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

async function pendingOn(eventId: string, amount = 100_000n) {
  await prisma.payment.create({
    data: {
      eventId,
      amount,
      method: 'TRANSFER',
      paidAt: new Date(),
      registeredById: 'u-owner',
      status: 'PENDING_REVIEW',
    },
  })
}

describe('pendientes de Inicio para quien revisa abonos', () => {
  beforeEach(resetScheduling)

  it('sin abonos en revisión no hay pendientes', async () => {
    expect(await loadHomePending(owner)).toEqual([])
  })

  it('cuenta los abonos por revisar y lista el apartado vencido con dinero solo en revisión', async () => {
    const venue = await seedVenue()
    const live = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: new Date(Date.now() + 3_600_000),
    })
    const stuck = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-17',
      holdExpiresAt: new Date(Date.now() - 3_600_000),
    })
    await pendingOn(live.id)
    await pendingOn(stuck.id)
    const items = await loadHomePending(owner)
    expect(items.map((i) => i.id)).toEqual([
      'abonos-por-revisar',
      `apartado-en-revision:${stuck.id}`,
    ])
    expect(items[0]).toMatchObject({
      title: 'Abonos por revisar (2)',
      href: '/cobros',
      tone: 'warning',
    })
    expect(items[1]).toMatchObject({
      title: 'Apartado vencido con abono en revisión',
      href: `/eventos/${stuck.id}`,
      tone: 'danger',
    })
  })

  it('el Vendedor no ve pendientes de revisión y el Administrador solo los de sus salones', async () => {
    const mine = await seedVenue({ name: 'Mi salón' })
    const theirs = await seedVenue({ name: 'Su salón' })
    const a = await seedHeldEvent(mine.id, {
      eventDate: '2030-04-01',
      holdExpiresAt: new Date(Date.now() + 3_600_000),
    })
    const b = await seedHeldEvent(theirs.id, {
      eventDate: '2030-04-02',
      holdExpiresAt: new Date(Date.now() + 3_600_000),
    })
    await pendingOn(a.id)
    await pendingOn(b.id)
    expect(await loadHomePending(sellerOf(mine.id))).toEqual([])
    const admin = await loadHomePending(adminOf(mine.id))
    expect(admin).toHaveLength(1)
    expect(admin[0]!.title).toBe('Abonos por revisar (1)')
    expect(await loadHomePending(owner, theirs.id)).toHaveLength(1)
  })

  it('el enlace de abonos por revisar lleva el salón filtrado de Inicio y nada con «todos»', async () => {
    const mine = await seedVenue({ name: 'Mi salón' })
    const theirs = await seedVenue({ name: 'Su salón' })
    const a = await seedHeldEvent(mine.id, {
      eventDate: '2030-05-01',
      holdExpiresAt: new Date(Date.now() + 3_600_000),
    })
    const b = await seedHeldEvent(theirs.id, {
      eventDate: '2030-05-02',
      holdExpiresAt: new Date(Date.now() + 3_600_000),
    })
    await pendingOn(a.id)
    await pendingOn(b.id)
    // «Todos»: la cola completa, sin parámetro.
    expect((await loadHomePending(owner))[0]).toMatchObject({
      title: 'Abonos por revisar (2)',
      href: '/cobros',
    })
    // Un salón: el N de Inicio es el de ese salón y /cobros abre filtrado al mismo (`?salon=`).
    expect((await loadHomePending(owner, theirs.id))[0]).toMatchObject({
      title: 'Abonos por revisar (1)',
      href: `/cobros?salon=${theirs.id}`,
    })
  })
})
