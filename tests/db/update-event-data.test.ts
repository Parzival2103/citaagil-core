import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { formatLongDate } from '@/lib/calendar-format'
import { prisma, withTx } from '@/lib/db'
import { addLocalDays, startOfLocalDay } from '@/lib/time'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { schedulingService } from '@/modules/scheduling/service'
import { updateEventData } from '@/usecases/update-event-data'
import {
  adminOf,
  auditOf,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'

const D = '2030-06-15'
const dayStart = (date: string) => startOfLocalDay(date, TZ)
const wholeDay = (date: string) => ({
  start: dayStart(date),
  end: dayStart(addLocalDays(date, 1)),
})

describe('isVenueDateTaken: excluir el propio evento (L-0005)', () => {
  beforeEach(resetScheduling)

  const taken = (
    venue: { id: string; occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE' },
    excludeEventId?: string,
  ) =>
    schedulingQueries.isVenueDateTaken({
      venueId: venue.id,
      date: D,
      occupancyMode: venue.occupancyMode,
      timeZone: TZ,
      ...(excludeEventId ? { excludeEventId } : {}),
    })

  it('el evento que se edita no cuenta contra sí mismo; otro evento sí', async () => {
    const venue = await seedVenue()
    const own = await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' })
    expect(await taken(venue)).toBe(true)
    expect(await taken(venue, own.id)).toBe(false)

    await seedEvent(venue.id, { eventDate: D, status: 'QUOTED' })
    expect(await taken(venue, own.id)).toBe(true)
  })

  it('un bloqueo administrativo sigue contando aunque se excluya un evento', async () => {
    const venue = await seedVenue()
    const own = await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' })
    await withTx((tx) =>
      schedulingService.insertAdminBlock(tx, {
        venueId: venue.id,
        period: wholeDay(D),
        reason: 'Fumigación',
        createdById: null,
        label: { venueName: venue.name, date: D },
      }),
    )
    expect(await taken(venue, own.id)).toBe(true)
  })

  it('lee con la transacción que se le pasa', async () => {
    const venue = await seedVenue()
    const own = await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' })
    const inTx = await prisma.$transaction((tx) =>
      schedulingQueries.isVenueDateTaken({
        venueId: venue.id,
        date: D,
        occupancyMode: venue.occupancyMode,
        timeZone: TZ,
        excludeEventId: own.id,
        db: tx,
      }),
    )
    expect(inTx).toBe(false)
  })
})

describe('updateEventData: fecha de interés tomada (L-0005)', () => {
  const FROM = '2030-06-10'
  const MIN = 60_000
  const message = (venueName: string, date = D) =>
    `${venueName} ya está ocupado el ${formatLongDate(date)}. Elige otra fecha.`

  beforeEach(resetScheduling)

  async function occupy(
    venue: { id: string; name: string },
    eventId: string,
    period: { start: Date; end: Date },
  ) {
    await withTx((tx) =>
      schedulingService.insertEventOccupancy(tx, {
        eventId,
        venueId: venue.id,
        period,
        createdById: null,
        label: { venueName: venue.name, date: D },
      }),
    )
  }

  async function block(venue: { id: string; name: string }, period: { start: Date; end: Date }) {
    await withTx((tx) =>
      schedulingService.insertAdminBlock(tx, {
        venueId: venue.id,
        period,
        reason: 'Fumigación',
        createdById: null,
        label: { venueName: venue.name, date: D },
      }),
    )
  }

  const dateOf = async (eventId: string) =>
    (await prisma.event.findUniqueOrThrow({ where: { id: eventId } })).eventDate

  /** El rechazo es entero: ni la fecha ni los demás campos cambian y no se escribe auditoría. */
  const rejectsAsTaken = async (ctx: Ctx, eventId: string, venueName: string, to: string = D) => {
    const before = await prisma.event.findUniqueOrThrow({ where: { id: eventId } })
    const auditBefore = (await auditOf(eventId)).length
    await expect(
      updateEventData(ctx, eventId, {
        interestDate: to,
        attendees: 99,
        notes: 'No debe guardarse',
      }),
    ).rejects.toMatchObject({ code: 'DATE_TAKEN', status: 409, message: message(venueName, to) })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: eventId } })
    expect(after.eventDate).toBe(before.eventDate)
    expect(after.attendees).toBe(before.attendees)
    expect(after.notes).toBe(before.notes)
    expect(await auditOf(eventId)).toHaveLength(auditBefore)
  }

  it.each(['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED', 'COMPLETED'] as const)(
    'rechaza mover un borrador a una fecha con un evento %s del mismo salón',
    async (status) => {
      const venue = await seedVenue({ name: 'Salón Jardín' })
      const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
      const other = await seedEvent(venue.id, { eventDate: D, status })
      if (status !== 'DRAFT' && status !== 'QUOTED') await occupy(venue, other.id, wholeDay(D))
      await rejectsAsTaken(sellerOf(venue.id), mine.id, 'Salón Jardín')
    },
  )

  it('una cotización se comporta como un borrador', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'QUOTED' })
    await seedEvent(venue.id, { eventDate: D, status: 'CONFIRMED' })
    await rejectsAsTaken(sellerOf(venue.id), mine.id, 'Salón Jardín')

    const free = addLocalDays(D, 5)
    await updateEventData(sellerOf(venue.id), mine.id, { interestDate: free })
    expect(await dateOf(mine.id)).toBe(free)
  })

  it.each(['EXPIRED', 'CANCELLED'] as const)(
    'un evento %s no bloquea la fecha de destino',
    async (status) => {
      const venue = await seedVenue()
      const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
      await seedEvent(venue.id, { eventDate: D, status })
      await updateEventData(sellerOf(venue.id), mine.id, { interestDate: D })
      expect(await dateOf(mine.id)).toBe(D)
    },
  )

  it('un bloqueo administrativo de ese día rechaza; el de otro día no', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    await block(venue, wholeDay(addLocalDays(D, 1)))
    await updateEventData(sellerOf(venue.id), mine.id, { interestDate: D })
    expect(await dateOf(mine.id)).toBe(D)

    const mine2 = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    await block(venue, wholeDay(addLocalDays(D, 3)))
    await rejectsAsTaken(sellerOf(venue.id), mine2.id, 'Salón Jardín', addLocalDays(D, 3))
  })

  it('«Por horario»: un evento a otra hora o un bloqueo de unas horas rechazan la fecha completa', async () => {
    const venue = await seedVenue({
      name: 'Salón Terraza',
      occupancyMode: 'TIME_RANGE',
      bufferBeforeMin: 60,
      bufferAfterMin: 30,
    })
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    const other = await seedEvent(venue.id, { eventDate: D, status: 'CONFIRMED' })
    await occupy(venue, other.id, {
      start: new Date(dayStart(D).getTime() + 18 * 60 * MIN),
      end: new Date(dayStart(D).getTime() + 22 * 60 * MIN),
    })
    await rejectsAsTaken(sellerOf(venue.id), mine.id, 'Salón Terraza')

    const day2 = addLocalDays(D, 2)
    await block(venue, {
      start: new Date(dayStart(day2).getTime() + 9 * 60 * MIN),
      end: new Date(dayStart(day2).getTime() + 12 * 60 * MIN),
    })
    await rejectsAsTaken(sellerOf(venue.id), mine.id, 'Salón Terraza', day2)
  })

  it('«Por turnos»: un evento ese día también rechaza', async () => {
    const venue = await seedVenue({ name: 'Salón Turnos', occupancyMode: 'SHIFTS' })
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' })
    await rejectsAsTaken(sellerOf(venue.id), mine.id, 'Salón Turnos')
  })

  it('día completo: la ocupación que llega del día anterior cuenta; la contigua no', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    const prev = await seedEvent(venue.id, { eventDate: addLocalDays(D, -1), status: 'HOLD' })
    // Ocupación guardada antes de L-0003: el día anterior más 30 min de limpieza que invaden D.
    await occupy(venue, prev.id, {
      start: dayStart(addLocalDays(D, -1)),
      end: new Date(dayStart(D).getTime() + 30 * MIN),
    })
    await rejectsAsTaken(sellerOf(venue.id), mine.id, 'Salón Jardín')

    const venue2 = await seedVenue({ name: 'Salón Contiguo' })
    const mine2 = await seedEvent(venue2.id, { eventDate: FROM, status: 'DRAFT' })
    const prev2 = await seedEvent(venue2.id, { eventDate: addLocalDays(D, -1), status: 'HOLD' })
    await occupy(venue2, prev2.id, wholeDay(addLocalDays(D, -1)))
    await updateEventData(sellerOf(venue2.id), mine2.id, { interestDate: D })
    expect(await dateOf(mine2.id)).toBe(D)
  })

  it('un apartado vencido que el worker aún no libera cuenta y no se libera aquí', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    const held = await seedHeldEvent(venue.id, {
      eventDate: D,
      holdExpiresAt: new Date(Date.now() - 60 * MIN),
    })
    await rejectsAsTaken(sellerOf(venue.id), mine.id, 'Salón Jardín')
    expect((await prisma.event.findUniqueOrThrow({ where: { id: held.id } })).status).toBe('HOLD')
  })

  it('otro salón con la misma fecha libre y una cita sola no bloquean', async () => {
    const a = await seedVenue({ name: 'Salón A' })
    const b = await seedVenue({ name: 'Salón B' })
    await seedEvent(a.id, { eventDate: D, status: 'CONFIRMED' })
    const mine = await seedEvent(b.id, { eventDate: FROM, status: 'DRAFT' })
    const customer = await prisma.customer.create({
      data: { name: 'Cita Sola', phone: '6640000999' },
    })
    await prisma.appointment.create({
      data: {
        customerId: customer.id,
        venueId: b.id,
        sellerId: 'u-seller',
        startsAt: new Date(dayStart(D).getTime() + 10 * 60 * MIN),
        durationMin: 60,
        kind: 'VISIT',
        timeZone: TZ,
        createdById: 'u-seller',
      },
    })
    await updateEventData(sellerOf(a.id, b.id), mine.id, { interestDate: D })
    expect(await dateOf(mine.id)).toBe(D)
  })

  it('solo se revisa un cambio real de fecha: un borrador que ya comparte fecha guarda asistentes y notas', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const mine = await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' })
    await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' }) // anterior a la regla
    // El formulario de Datos manda siempre la fecha que ya tenía.
    await updateEventData(sellerOf(venue.id), mine.id, {
      interestDate: D,
      attendees: 120,
      notes: 'Pide mariachi',
    })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: mine.id } })
    expect(after.eventDate).toBe(D)
    expect(after.attendees).toBe(120)
    expect(after.notes).toBe('Pide mariachi')
    // Sin fecha en el cuerpo, tampoco.
    await updateEventData(sellerOf(venue.id), mine.id, { attendees: 130 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: mine.id } })).attendees).toBe(130)
  })

  it('el propio evento no cuenta: pasar a un día libre guarda y audita', async () => {
    const venue = await seedVenue()
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    await updateEventData(sellerOf(venue.id), mine.id, { interestDate: D, attendees: 80 })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: mine.id } })
    expect(after.eventDate).toBe(D)
    expect(after.attendees).toBe(80)
    expect((await auditOf(mine.id)).map((a) => a.action)).toContain('event.updateNonMonetary')
  })

  it('una fecha pasada sigue diciendo «Elige hoy o un día posterior» aunque esté tomada (S4)', async () => {
    const venue = await seedVenue()
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    await seedEvent(venue.id, { eventDate: '2020-01-01', status: 'DRAFT' })
    await expect(
      updateEventData(sellerOf(venue.id), mine.id, { interestDate: '2020-01-01' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Elige hoy o un día posterior' })
  })

  it('un evento apartado sigue sin cambiar fecha en Datos (I-02b) y un salón archivado no estorba', async () => {
    const venue = await seedVenue()
    const held = await seedHeldEvent(venue.id, {
      eventDate: D,
      holdExpiresAt: new Date(Date.now() + 60 * MIN * 24),
    })
    await expect(
      updateEventData(sellerOf(venue.id), held.id, { interestDate: addLocalDays(D, 4) }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'interestDate' })

    const archived = await seedVenue({ name: 'Salón Viejo' })
    const mine = await seedEvent(archived.id, { eventDate: FROM, status: 'DRAFT' })
    await prisma.venue.update({ where: { id: archived.id }, data: { archivedAt: new Date() } })
    await updateEventData(sellerOf(archived.id), mine.id, { interestDate: D })
    expect(await dateOf(mine.id)).toBe(D)
  })

  it('un salón fuera de alcance se rechaza antes de revisar la fecha', async () => {
    const venue = await seedVenue()
    const other = await seedVenue({ name: 'Otro salón' })
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    await seedEvent(venue.id, { eventDate: D, status: 'CONFIRMED' })
    await expect(
      updateEventData(sellerOf(other.id), mine.id, { interestDate: D }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('el administrador también la recibe; la consulta ve los eventos de todos los vendedores', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const mine = await seedEvent(venue.id, { eventDate: FROM, status: 'DRAFT' })
    await seedEvent(venue.id, { eventDate: D, status: 'QUOTED' })
    await rejectsAsTaken(adminOf(venue.id), mine.id, 'Salón Jardín')
    // `schedulingQueries` no mira al vendedor: la misma fecha sigue tomada.
    expect(
      await schedulingQueries.isVenueDateTaken({
        venueId: venue.id,
        date: D,
        occupancyMode: venue.occupancyMode,
        timeZone: TZ,
        excludeEventId: mine.id,
      }),
    ).toBe(true)
  })
})
