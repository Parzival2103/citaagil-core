import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { formatLongDate } from '@/lib/calendar-format'
import { prisma, withTx } from '@/lib/db'
import { addLocalDays, instantToLocal, startOfLocalDay } from '@/lib/time'
import { schedulingService } from '@/modules/scheduling/service'
import { settingsService } from '@/modules/settings/service'
import { quickCapture } from '@/usecases/quick-capture'
import { truncateAll } from '../helpers/db'
import {
  adminOf,
  occupancyOf,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'

describe('quickCapture', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('crea cliente nuevo + evento DRAFT con un solo salón (autocompletado)', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único salón' } })
    await prisma.user.create({
      data: {
        id: 's1',
        name: 'Vendedor',
        email: 's1@x.test',
        role: 'SELLER',
        defaultCommissionBps: 800,
      },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const result = await quickCapture(seller, {
      newCustomer: { name: 'Luis Ortega', phone: '6641112233' },
      interestDate: '2030-11-21',
    })
    expect(result).toMatchObject({ kind: 'created' })
    if (result.kind !== 'created') throw new Error('se esperaba created')
    const event = await prisma.event.findUniqueOrThrow({ where: { id: result.eventId } })
    expect(event.venueId).toBe(venue.id)
    expect(event.status).toBe('DRAFT')
    expect(event.commissionRateBps).toBe(800)
    expect(event.eventDate).toBe('2030-11-21')
  })

  it('guarda el teléfono en 10 dígitos y avisa del duplicado escrito con 01', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único salón' } })
    await prisma.user.create({
      data: {
        id: 's1',
        name: 'Vendedor',
        email: 's1@x.test',
        role: 'SELLER',
        defaultCommissionBps: 800,
      },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const first = await quickCapture(seller, {
      newCustomer: { name: 'Luis Ortega', phone: '+52 (664) 111-2233' },
      interestDate: '2030-11-21',
    })
    if (first.kind !== 'created') throw new Error('se esperaba created')
    const customer = await prisma.customer.findUniqueOrThrow({ where: { id: first.customerId } })
    expect(customer.phone).toBe('6641112233')
    const again = await quickCapture(seller, {
      newCustomer: { name: 'Luis O.', phone: '01 664 111 2233' },
      interestDate: '2030-11-22',
    })
    expect(again).toMatchObject({ kind: 'duplicate' })
  })

  it('con 2+ salones exige elegir uno', async () => {
    const v1 = await prisma.venue.create({ data: { name: 'A' } })
    await prisma.venue.create({ data: { name: 'B' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: 'ALL',
    }
    await expect(
      quickCapture(seller, {
        newCustomer: { name: 'XX', phone: '6640000001' },
        interestDate: '2030-11-21',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'venueId' })
    const ok = await quickCapture(seller, {
      newCustomer: { name: 'XX', phone: '6640000001' },
      venueId: v1.id,
      interestDate: '2030-11-21',
    })
    expect(ok).toMatchObject({ kind: 'created' })
  })

  it('teléfono duplicado avisa antes de crear cliente o evento', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quickCapture(seller, {
      newCustomer: { name: 'Primero', phone: '6645556677' },
      interestDate: '2030-11-21',
    })
    const warned = await quickCapture(seller, {
      newCustomer: { name: 'Segundo', phone: '6645556677' },
      interestDate: '2030-11-22',
    })
    expect(warned).toMatchObject({ kind: 'duplicate' })
    expect(await prisma.event.count()).toBe(1)

    const confirmed = await quickCapture(seller, {
      newCustomer: { name: 'Segundo', phone: '6645556677' },
      interestDate: '2030-11-22',
      confirmDuplicate: true,
    })
    expect(confirmed).toMatchObject({ kind: 'created' })
    expect(await prisma.customer.count()).toBe(2)
    expect(await prisma.event.count()).toBe(2)
  })

  it('enlaza un cliente existente sin crear uno nuevo', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const customer = await prisma.customer.create({
      data: { name: 'Existente', phone: '6649990000' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const result = await quickCapture(seller, {
      customerId: customer.id,
      interestDate: '2030-12-01',
    })
    expect(result).toMatchObject({ kind: 'created', customerId: customer.id })
    expect(await prisma.customer.count()).toBe(1)
  })

  it('teléfono repetido: elegir un cliente de las coincidencias enlaza el evento sin crear otro (huecos 1 y 2)', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quickCapture(seller, {
      newCustomer: { name: 'Ana Ruiz', phone: '6645551234' },
      interestDate: '2030-11-21',
    })
    const warned = await quickCapture(seller, {
      newCustomer: { name: 'Ana R.', phone: '6645551234' },
      interestDate: '2030-11-28',
    })
    if (warned.kind !== 'duplicate') throw new Error('se esperaba el aviso de duplicado')
    const chosen = warned.matches[0]!
    const result = await quickCapture(seller, { customerId: chosen.id, interestDate: '2030-11-28' })
    if (result.kind !== 'created') throw new Error('se esperaba created')
    expect(result.customerId).toBe(chosen.id)
    expect(await prisma.customer.count()).toBe(1)
    const event = await prisma.event.findUniqueOrThrow({ where: { id: result.eventId } })
    expect(event.customerId).toBe(chosen.id)
    expect(event.eventDate).toBe('2030-11-28')
  })

  it('un salón archivado o inexistente no recibe borradores', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Viejo', archivedAt: new Date() } })
    await prisma.venue.create({ data: { name: 'Activo' } })
    await prisma.user.create({ data: { id: 'o', name: 'Dueña', email: 'o@x.test', role: 'OWNER' } })
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'Dueña' },
      venueIds: 'ALL',
    }
    const input = {
      newCustomer: { name: 'Ana Ruiz', phone: '6649998877' },
      interestDate: '2030-05-10',
    }
    await expect(quickCapture(owner, { ...input, venueId: venue.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    await expect(quickCapture(owner, { ...input, venueId: 'no-existe' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    expect(await prisma.event.count()).toBe(0)
  })

  it('un día pasado se rechaza antes de crear nada; hoy sí se acepta (Hallazgo 22)', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await expect(
      quickCapture(seller, {
        newCustomer: { name: 'Ana Ruiz', phone: '6645551234' },
        interestDate: '2020-01-01',
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'date',
      message: 'Elige hoy o un día posterior',
    })
    expect(await prisma.event.count()).toBe(0)
    expect(await prisma.customer.count()).toBe(0)

    const today = instantToLocal(new Date(), 'America/Tijuana').date
    const ok = await quickCapture(seller, {
      newCustomer: { name: 'Ana Ruiz', phone: '6645551234' },
      interestDate: today,
    })
    expect(ok).toMatchObject({ kind: 'created' })
  })
})

describe('quickCapture: fecha tomada (L-0004)', () => {
  const D = '2030-06-15'
  const MIN = 60_000
  const dayStart = (date: string) => startOfLocalDay(date, TZ)
  const wholeDay = (date: string) => ({
    start: dayStart(date),
    end: dayStart(addLocalDays(date, 1)),
  })
  const input = { newCustomer: { name: 'Carla Nueva', phone: '6645559900' }, interestDate: D }
  const message = (venueName: string) =>
    `${venueName} ya está ocupado el ${formatLongDate(D)}. Elige otra fecha.`

  beforeEach(resetScheduling)

  const counts = async () => ({
    customers: await prisma.customer.count(),
    events: await prisma.event.count(),
    audit: await prisma.auditLog.count(),
  })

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

  const rejectsAsTaken = async (
    ctx: Ctx,
    venueName: string,
    raw: Parameters<typeof quickCapture>[1] = input,
  ) => {
    const before = await counts()
    await expect(quickCapture(ctx, raw)).rejects.toMatchObject({
      code: 'DATE_TAKEN',
      status: 409,
      message: message(venueName),
    })
    expect(await counts()).toEqual(before)
  }

  it.each(['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED', 'COMPLETED'] as const)(
    'rechaza la fecha con un evento %s del mismo salón y no crea cliente ni evento',
    async (status) => {
      const venue = await seedVenue({ name: 'Salón Jardín' })
      const ev = await seedEvent(venue.id, { eventDate: D, status })
      if (status !== 'DRAFT' && status !== 'QUOTED') await occupy(venue, ev.id, wholeDay(D))
      await rejectsAsTaken(sellerOf(venue.id), 'Salón Jardín')
    },
  )

  it.each(['EXPIRED', 'CANCELLED'] as const)('un evento %s no bloquea la fecha', async (status) => {
    const venue = await seedVenue()
    await seedEvent(venue.id, { eventDate: D, status })
    expect(await quickCapture(sellerOf(venue.id), input)).toMatchObject({ kind: 'created' })
  })

  it('un evento de otro vendedor también cuenta (la consulta ve todo el salón)', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' }) // vendedora u-seller
    await rejectsAsTaken(adminOf(venue.id), 'Salón Jardín')
  })

  it('un bloqueo administrativo de ese día rechaza con el mismo aviso', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    await block(venue, wholeDay(D))
    await rejectsAsTaken(sellerOf(venue.id), 'Salón Jardín')
  })

  it('un bloqueo del día siguiente no bloquea esta fecha', async () => {
    const venue = await seedVenue()
    await block(venue, wholeDay(addLocalDays(D, 1)))
    expect(await quickCapture(sellerOf(venue.id), input)).toMatchObject({ kind: 'created' })
  })

  it('«Por horario»: un bloqueo de unas horas o un evento a otra hora rechazan la fecha', async () => {
    const venue = await seedVenue({
      name: 'Salón Terraza',
      occupancyMode: 'TIME_RANGE',
      bufferBeforeMin: 60,
      bufferAfterMin: 30,
    })
    const nine = new Date(dayStart(D).getTime() + 9 * 60 * MIN)
    const twelve = new Date(dayStart(D).getTime() + 12 * 60 * MIN)
    await block(venue, { start: nine, end: twelve })
    await rejectsAsTaken(sellerOf(venue.id), 'Salón Terraza')

    const other = await seedVenue({ name: 'Otra Terraza', occupancyMode: 'TIME_RANGE' })
    const ev = await seedEvent(other.id, { eventDate: D, status: 'CONFIRMED' })
    await occupy(other, ev.id, {
      start: new Date(dayStart(D).getTime() + 18 * 60 * MIN),
      end: new Date(dayStart(D).getTime() + 22 * 60 * MIN),
    })
    await rejectsAsTaken(sellerOf(other.id), 'Otra Terraza', { ...input, venueId: other.id })
  })

  it('«Por turnos»: un evento ese día también rechaza la captura', async () => {
    const venue = await seedVenue({ name: 'Salón Turnos', occupancyMode: 'SHIFTS' })
    await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' })
    await rejectsAsTaken(sellerOf(venue.id), 'Salón Turnos')
  })

  it('día completo: la ocupación guardada antes de L-0003 que viene del día anterior cuenta; la que termina justo a medianoche no', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const prev = await seedEvent(venue.id, { eventDate: addLocalDays(D, -1), status: 'HOLD' })
    // Ocupación histórica con limpieza (L-0003 ya no la produce): el día anterior más 30 min que invaden D.
    await occupy(venue, prev.id, {
      start: dayStart(addLocalDays(D, -1)),
      end: new Date(dayStart(D).getTime() + 30 * MIN),
    })
    await rejectsAsTaken(sellerOf(venue.id), 'Salón Jardín')

    // Contiguo: termina exactamente cuando empieza D (intervalo semiabierto).
    const venue2 = await seedVenue({ name: 'Salón Contiguo' })
    const prev2 = await seedEvent(venue2.id, { eventDate: addLocalDays(D, -1), status: 'HOLD' })
    await occupy(venue2, prev2.id, wholeDay(addLocalDays(D, -1)))
    expect(await quickCapture(sellerOf(venue2.id), { ...input, venueId: venue2.id })).toMatchObject(
      { kind: 'created' },
    )
  })

  it('día completo: el montaje histórico de un evento del día siguiente que cae en esta fecha también cuenta', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const next = await seedEvent(venue.id, { eventDate: addLocalDays(D, 1), status: 'HOLD' })
    await occupy(venue, next.id, {
      start: new Date(dayStart(addLocalDays(D, 1)).getTime() - 60 * MIN),
      end: dayStart(addLocalDays(D, 2)),
    })
    await rejectsAsTaken(sellerOf(venue.id), 'Salón Jardín')
  })

  it('«Por horario»: la ocupación de otro día que cruza la medianoche no bloquea (solo cuenta en día completo)', async () => {
    const venue = await seedVenue({ occupancyMode: 'TIME_RANGE' })
    const prev = await seedEvent(venue.id, { eventDate: addLocalDays(D, -1), status: 'CONFIRMED' })
    await occupy(venue, prev.id, {
      start: new Date(dayStart(D).getTime() - 120 * MIN),
      end: new Date(dayStart(D).getTime() + 120 * MIN),
    })
    expect(await quickCapture(sellerOf(venue.id), input)).toMatchObject({ kind: 'created' })
  })

  it('con las reglas actuales, dos eventos de día completo en días seguidos no se estorban', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín', bufferBeforeMin: 60, bufferAfterMin: 60 })
    const held = await seedHeldEvent(venue.id, {
      eventDate: addLocalDays(D, -1),
      holdExpiresAt: new Date(Date.now() + 60 * MIN),
    })
    // L-0003: el día completo ocupa el día exacto aunque el salón guarde montaje y limpieza.
    const occ = await occupancyOf(held.id)
    expect(occ).toEqual({
      venueId: venue.id,
      start: dayStart(addLocalDays(D, -1)),
      end: dayStart(D),
    })
    expect(await quickCapture(sellerOf(venue.id), input)).toMatchObject({ kind: 'created' })
  })

  it('un apartado vencido que el worker aún no libera cuenta y la captura no lo libera', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const held = await seedHeldEvent(venue.id, {
      eventDate: D,
      holdExpiresAt: new Date(Date.now() - 60 * MIN),
    })
    await rejectsAsTaken(sellerOf(venue.id), 'Salón Jardín')
    const after = await prisma.event.findUniqueOrThrow({ where: { id: held.id } })
    expect(after.status).toBe('HOLD')
    expect(await occupancyOf(held.id)).not.toBeNull()
  })

  it('otro salón con la misma fecha libre sí recibe la captura', async () => {
    const a = await seedVenue({ name: 'Salón A' })
    const b = await seedVenue({ name: 'Salón B' })
    await seedEvent(a.id, { eventDate: D, status: 'CONFIRMED' })
    expect(await quickCapture(sellerOf(a.id, b.id), { ...input, venueId: b.id })).toMatchObject({
      kind: 'created',
    })
  })

  it('una cita sola en esa fecha no bloquea', async () => {
    const venue = await seedVenue()
    const customer = await prisma.customer.create({
      data: { name: 'Cita Sola', phone: '6640000999' },
    })
    await prisma.appointment.create({
      data: {
        customerId: customer.id,
        venueId: venue.id,
        sellerId: 'u-seller',
        startsAt: new Date(dayStart(D).getTime() + 10 * 60 * MIN),
        durationMin: 60,
        kind: 'VISIT',
        timeZone: TZ,
        createdById: 'u-seller',
      },
    })
    expect(await quickCapture(sellerOf(venue.id), input)).toMatchObject({ kind: 'created' })
  })

  it('con un cliente existente la fecha tomada también rechaza', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    await seedEvent(venue.id, { eventDate: D, status: 'QUOTED' })
    const customer = await prisma.customer.create({
      data: { name: 'Existente', phone: '6640000998' },
    })
    await rejectsAsTaken(sellerOf(venue.id), 'Salón Jardín', {
      customerId: customer.id,
      interestDate: D,
    })
  })

  it('primero la fecha tomada y después el teléfono repetido', async () => {
    const venue = await seedVenue({ name: 'Salón Jardín' })
    const ev = await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' })
    const owner = await prisma.customer.findUniqueOrThrow({ where: { id: ev.customerId } })
    const repeated = { newCustomer: { name: 'Otra Persona', phone: owner.phone }, interestDate: D }
    await rejectsAsTaken(sellerOf(venue.id), 'Salón Jardín', repeated)
    // Con la fecha libre, el mismo teléfono sí avisa del repetido.
    expect(
      await quickCapture(sellerOf(venue.id), { ...repeated, interestDate: addLocalDays(D, 3) }),
    ).toMatchObject({ kind: 'duplicate' })
  })

  it('la sentencia de docs/qa/preparacion.md crea el segundo borrador en la misma fecha y salón', async () => {
    const venue = await seedVenue()
    const first = await seedEvent(venue.id, { eventDate: D, status: 'DRAFT' })
    const other = await prisma.customer.create({
      data: { name: 'Otro Cliente', phone: '6640000997' },
    })
    await prisma.$executeRaw`
      INSERT INTO events (id, customer_id, venue_id, seller_id, commission_rate_bps, event_date, time_zone, updated_at)
      SELECT gen_random_uuid()::text, ${other.id}::text, venue_id, seller_id, commission_rate_bps, ${D}, time_zone, now()
      FROM events WHERE id = ${first.id}::text`
    const events = await prisma.event.findMany({ where: { venueId: venue.id, eventDate: D } })
    expect(events).toHaveLength(2)
    expect(events.every((e) => e.status === 'DRAFT')).toBe(true)
  })
})
