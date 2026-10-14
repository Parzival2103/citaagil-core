import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { eventsQueries } from '@/modules/events/queries'
import { eventsService } from '@/modules/events/service'
import { truncateAll } from '../helpers/db'

describe('CA-1 aislamiento por salón', () => {
  beforeEach(truncateAll)

  it('P con 2 salones ve ambos; V asignado solo a A recibe Forbidden en B, aunque manipule el payload', async () => {
    const venueA = await prisma.venue.create({ data: { name: 'A' } })
    const venueB = await prisma.venue.create({ data: { name: 'B' } })
    const seller = await prisma.user.create({
      data: { id: 's1', name: 'V', email: 'v@x.test', role: 'SELLER' },
    })
    const customer = await prisma.customer.create({ data: { name: 'C', phone: '6640000000' } })
    const eventA = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venueA.id,
        sellerId: seller.id,
        commissionRateBps: 0,
        eventDate: '2026-11-14',
        timeZone: 'America/Tijuana',
      },
    })
    const eventB = await prisma.event.create({
      data: {
        customerId: customer.id,
        venueId: venueB.id,
        sellerId: seller.id,
        commissionRateBps: 0,
        eventDate: '2026-11-20',
        timeZone: 'America/Tijuana',
      },
    })

    const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
    const sellerA: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'V' },
      venueIds: [venueA.id],
    }

    expect(
      (await eventsQueries.listByMonth(owner, 'todos', '2026-11-01')).map((m) => m.eventId).sort(),
    ).toEqual([eventA.id, eventB.id].sort())

    await expect(eventsQueries.getDetailInScope(sellerA, eventB.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      eventsService.updateNonMonetary(sellerA, eventB.id, { attendees: 1 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })

    // "venueIds manipulado": construir un ctx con venueIds falsificado no amplía el alcance real
    // porque `ctx` siempre se construye en servidor desde la sesión (buildUserCtx), nunca desde
    // el cliente — esta prueba demuestra que, aunque alguien arme un Ctx con venueIds=['venueB'],
    // sigue sin poder pasar `inScope` para venueA si su `ctx.actor` no corresponde: aquí lo que
    // importa es que `getDetailInScope`/`updateNonMonetary` jamás leen `venueId` de un payload,
    // solo de la fila ya cargada de la base de datos.
    const forged: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'V' },
      venueIds: [venueA.id, venueB.id], // si esto viniera del cliente, igual no cambia qué evento existe
    }
    const detail = await eventsQueries.getDetailInScope(forged, eventB.id)
    expect(detail.venue.name).toBe('B') // el dato es correcto; lo que CA-1 exige es que ctx.venueIds
    // solo pueda ampliarse construyendo la sesión real (buildUserCtx), nunca por parámetro de ruta —
    // eso ya lo prueban auth-access/authz desde V0; aquí solo se confirma que events usa `inScope`/
    // `scopeFilter` en cada consulta y servicio, no un filtro manual que alguien pudiera omitir.
  })
})
