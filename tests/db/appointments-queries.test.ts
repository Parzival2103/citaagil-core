import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { notificationsQueries } from '@/modules/notifications/queries'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'
import {
  assign,
  key,
  localIn,
  resetAppointments,
  scheduleIn,
  seedCustomer,
} from '../helpers/appointments-seed'
import { adminOf, owner, seedVenue, sellerOf } from '../helpers/scheduling-seed'

const window = () => ({
  from: new Date(Date.now() - 3_600_000),
  to: new Date(Date.now() + 7 * 86_400_000),
})

async function setup() {
  const a = await seedVenue({ name: 'Salón A' })
  const b = await seedVenue({ name: 'Salón B' })
  await assign('u-seller', a.id)
  await assign('u-admin', a.id)
  const customer = await seedCustomer()
  const sellerA = await scheduleIn(sellerOf(a.id), {
    customerId: customer.id,
    minutes: 120,
    venueId: a.id,
  })
  const adminA = await scheduleIn(adminOf(a.id), {
    customerId: customer.id,
    minutes: 240,
    venueId: a.id,
  })
  const noVenue = await scheduleIn(sellerOf(a.id), { customerId: customer.id, minutes: 360 })
  const inB = await scheduleIn(owner, { customerId: customer.id, minutes: 480, venueId: b.id })
  return { a, b, customer, sellerA, adminA, noVenue, inB }
}

describe('alcance de citas y mensajes (§4.2, CA-1)', () => {
  beforeEach(resetAppointments)

  it('V ve las del salón (propias y de otros); A las de su salón y las sin salón de vendedores afines; P todas', async () => {
    const s = await setup()
    const ids = async (ctx: Parameters<typeof appointmentsQueries.listRange>[0]) =>
      (await appointmentsQueries.listRange(ctx, window())).map((r) => r.id).sort()
    expect(await ids(sellerOf(s.a.id))).toEqual(
      [s.sellerA.appointmentId, s.adminA.appointmentId, s.noVenue.appointmentId].sort(),
    )
    expect(await ids(adminOf(s.a.id))).toEqual(
      [s.sellerA.appointmentId, s.adminA.appointmentId, s.noVenue.appointmentId].sort(),
    )
    expect(await ids(adminOf(s.b.id))).toEqual([s.inB.appointmentId])
    expect(await ids(owner)).toHaveLength(4)
  })

  it('detalle: V ve la de otro como fila; A de otro salón no abre la sin salón', async () => {
    const s = await setup()
    const peerView = await appointmentsQueries.getForView(sellerOf(s.a.id), s.adminA.appointmentId)
    expect(peerView).toMatchObject({ visibility: 'row' })
    expect(peerView).not.toHaveProperty('customer')
    await expect(
      appointmentsQueries.getForView(adminOf(s.b.id), s.noVenue.appointmentId),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    const view = await appointmentsQueries.getForView(adminOf(s.a.id), s.noVenue.appointmentId)
    expect(view.visibility).toBe('full')
    if (view.visibility === 'full') expect(view.customer.id).toBe(s.customer.id)
  })

  it('próximas citas y citas del cliente respetan el mismo alcance', async () => {
    const s = await setup()
    expect(
      (await appointmentsQueries.upcoming(sellerOf(s.a.id), new Date())).map((r) => r.id),
    ).toEqual([s.sellerA.appointmentId, s.adminA.appointmentId, s.noVenue.appointmentId])
    expect(await appointmentsQueries.forCustomer(adminOf(s.b.id), s.customer.id)).toHaveLength(1)
  })

  it('mensajes: solo P/A, con el alcance de la cita; pestañas por estado', async () => {
    const s = await setup()
    await rescheduleAppointment(sellerOf(s.a.id), s.sellerA.appointmentId, {
      idempotencyKey: key(),
      ...localIn(130),
    })
    await expect(notificationsQueries.list(sellerOf(s.a.id), 'pendientes')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    const cancelled = await notificationsQueries.list(adminOf(s.a.id), 'cancelados')
    expect(cancelled.every((m) => m.appointment.id === s.sellerA.appointmentId)).toBe(true)
    expect(cancelled.length).toBe(4)
    const pendingB = await notificationsQueries.list(adminOf(s.b.id), 'pendientes')
    expect(pendingB.every((m) => m.appointment.id === s.inB.appointmentId)).toBe(true)
  })

  it('opciones de vendedor: P/A, del salón o afines si no hay salón, con aviso de teléfono', async () => {
    const s = await setup()
    await expect(appointmentsQueries.sellerOptions(sellerOf(s.a.id), s.a.id)).rejects.toMatchObject(
      { code: 'FORBIDDEN' },
    )
    const options = await appointmentsQueries.sellerOptions(adminOf(s.a.id), s.a.id)
    expect(options.map((o) => o.id).sort()).toEqual(['u-admin', 'u-owner', 'u-seller'])
    expect(options.every((o) => o.hasPhone === false)).toBe(true)
  })

  it('opciones de vendedor del Propietario: todos los activos sin salón; con salón, propietarios y asignados', async () => {
    const s = await setup()
    await prisma.user.createMany({
      data: [
        { id: 'u-seller-b', name: 'Vendedor B', email: 'sb@x.test', role: 'SELLER' },
        {
          id: 'u-archived',
          name: 'Archivado',
          email: 'ar@x.test',
          role: 'SELLER',
          archivedAt: new Date(),
        },
      ],
    })
    await assign('u-seller-b', s.b.id)
    await assign('u-archived', s.a.id)
    const all = await appointmentsQueries.sellerOptions(owner, null)
    expect(all.map((o) => o.id).sort()).toEqual(['u-admin', 'u-owner', 'u-seller', 'u-seller-b'])
    const inA = await appointmentsQueries.sellerOptions(owner, s.a.id)
    expect(inA.map((o) => o.id).sort()).toEqual(['u-admin', 'u-owner', 'u-seller'])
    const inB = await appointmentsQueries.sellerOptions(owner, s.b.id)
    expect(inB.map((o) => o.id).sort()).toEqual(['u-owner', 'u-seller-b'])
  })
})
