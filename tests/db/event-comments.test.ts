import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { eventsService } from '@/modules/events/service'
import { truncateAll, withPgClient } from '../helpers/db'

type Role = 'OWNER' | 'ADMIN' | 'SELLER'

async function user(id: string, name: string, role: Role) {
  await prisma.user.create({ data: { id, name, email: `${id}@x.test`, role } })
}

function ctx(id: string, name: string, role: Role, venueIds: Ctx['venueIds']): Ctx {
  return { actor: { kind: 'user', id, role, name }, venueIds }
}

async function seed(status: 'CONFIRMED' | 'COMPLETED' = 'COMPLETED') {
  const venue = await prisma.venue.create({ data: { name: 'Jardín' } })
  const otherVenue = await prisma.venue.create({ data: { name: 'Terraza' } })
  await user('owner', 'Dueño', 'OWNER')
  await user('admin', 'Adela', 'ADMIN')
  await user('ana', 'Ana', 'SELLER')
  await user('bea', 'Bea', 'SELLER')
  const customer = await prisma.customer.create({ data: { name: 'Cliente', phone: '6641111111' } })
  const event = await prisma.event.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: 'ana',
      commissionRateBps: 0,
      eventDate: '2026-12-02',
      timeZone: 'America/Tijuana',
      status,
      notes: 'Nota previa',
    },
  })
  return {
    event,
    owner: ctx('owner', 'Dueño', 'OWNER', 'ALL'),
    admin: ctx('admin', 'Adela', 'ADMIN', [venue.id]),
    foreignAdmin: ctx('admin', 'Adela', 'ADMIN', [otherVenue.id]),
    seller: ctx('ana', 'Ana', 'SELLER', [venue.id]),
    peer: ctx('bea', 'Bea', 'SELLER', [venue.id]),
  }
}

describe('comentarios posteriores del evento realizado (CA-30)', () => {
  beforeEach(truncateAll)

  it('Propietario y Administrador agregan; quedan con autor, en orden, y las notas no cambian', async () => {
    const { event, owner, admin, seller } = await seed()
    await eventsService.addComment(owner, event.id, { body: '  Todo salió bien.  ' })
    await eventsService.addComment(admin, event.id, { body: 'Faltaron sillas.' })

    const seen = await eventsQueries.listComments(seller, event.id)
    expect(seen.map((c) => [c.authorName, c.body])).toEqual([
      ['Adela', 'Faltaron sillas.'],
      ['Dueño', 'Todo salió bien.'],
    ])
    const stored = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(stored.notes).toBe('Nota previa')
    expect(
      await prisma.auditLog.count({ where: { entityId: event.id, action: 'event.comment' } }),
    ).toBe(2)
  })

  it('el vendedor asignado no escribe', async () => {
    const { event, seller } = await seed()
    await expect(eventsService.addComment(seller, event.id, { body: 'Mío' })).rejects.toMatchObject(
      { code: 'FORBIDDEN' },
    )
    expect(await prisma.eventComment.count()).toBe(0)
  })

  it('otro vendedor y un administrador de otro salón no los ven ni escriben', async () => {
    const { event, owner, peer, foreignAdmin } = await seed()
    await eventsService.addComment(owner, event.id, { body: 'Reservado' })
    for (const outsider of [peer, foreignAdmin]) {
      await expect(eventsQueries.listComments(outsider, event.id)).rejects.toMatchObject({
        code: 'FORBIDDEN',
      })
    }
    await expect(
      eventsService.addComment(foreignAdmin, event.id, { body: 'Ajeno' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(await prisma.eventComment.count()).toBe(1)
  })

  it('solo se comenta un evento realizado', async () => {
    const { event, owner } = await seed('CONFIRMED')
    await expect(
      eventsService.addComment(owner, event.id, { body: 'Antes de tiempo' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await prisma.eventComment.count()).toBe(0)
  })

  it('rechaza el texto vacío y el de más de 2000 caracteres', async () => {
    const { event, owner } = await seed()
    for (const body of ['   ', 'a'.repeat(2001)]) {
      await expect(eventsService.addComment(owner, event.id, { body })).rejects.toMatchObject({
        code: 'VALIDATION',
        field: 'body',
      })
    }
    expect(await prisma.eventComment.count()).toBe(0)
  })

  it('un comentario no se edita ni se borra', async () => {
    const { event, owner } = await seed()
    await eventsService.addComment(owner, event.id, { body: 'Original' })
    await withPgClient(async (c) => {
      await expect(c.query(`UPDATE event_comments SET body = 'otro'`)).rejects.toThrow()
      await expect(c.query('DELETE FROM event_comments')).rejects.toThrow()
    })
    expect(await prisma.eventComment.count()).toBe(1)
  })
})
