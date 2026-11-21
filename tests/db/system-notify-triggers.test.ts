import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QUEUES } from '@/jobs/boss'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import type { SystemNotificationPayload } from '@/modules/system-notifications/domain/payload'
import { eventsService } from '@/modules/events/service'
import { acceptPayment } from '@/usecases/accept-payment'
import { cancelEvent } from '@/usecases/cancel-event'
import { holdEvent } from '@/usecases/hold-event'
import { notifyEventChangedInTx } from '@/usecases/system-notify'
import { quickCapture } from '@/usecases/quick-capture'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
import { rescheduleEvent } from '@/usecases/reschedule-event'
import { updateEventData } from '@/usecases/update-event-data'
import { jobsOf } from '../helpers/appointments-seed'
import { withPgClient } from '../helpers/db'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

// Disparadores de los avisos del sistema (§5): cada caso de uso que registra algo avisa al grupo.
// Mismo mecanismo que `system-notify.test.ts`: el plan activo se cambia sin reimportar `env`.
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

const GROUP = '120363430624584328@g.us'

describe('disparadores de avisos del sistema', () => {
  const previousGroup = env.WHATSAPP_GROUP_ID
  let venueId: string
  let ctx: ReturnType<typeof sellerOf>

  beforeEach(async () => {
    await resetScheduling()
    await withPgClient(async (c) => {
      const { rows } = await c.query<{ ok: string | null }>(
        "SELECT to_regclass('pgboss.job') AS ok",
      )
      if (rows[0]?.ok)
        await c.query("DELETE FROM pgboss.job WHERE name LIKE 'notifications.system.%'")
    })
    active.name = 'max'
    env.WHATSAPP_GROUP_ID = GROUP
    venueId = (await seedVenue()).id
    ctx = sellerOf(venueId)
  })
  afterEach(() => {
    env.WHATSAPP_GROUP_ID = previousGroup
    active.name = 'max'
  })

  const rows = () => prisma.systemNotification.findMany()
  const jobs = () => jobsOf(QUEUES.systemNotificationsSend)

  describe('Tarea 2.2: borrador creado (quickCapture, D-2)', () => {
    const capture = (
      phone = '6641112233',
      confirmDuplicate?: boolean,
      interestDate = '2030-11-21',
    ) =>
      quickCapture(ctx, {
        newCustomer: { name: 'Luis Ortega', phone },
        interestDate,
        confirmDuplicate,
      })

    it('con grupo y plan Max crea el borrador y el aviso event.created con quien lo registró', async () => {
      const result = await capture()
      if (result.kind !== 'created') throw new Error('se esperaba created')
      const all = await rows()
      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({
        kind: 'event.created',
        eventId: result.eventId,
        status: 'PENDING',
      })
      const payload = all[0]!.payload as SystemNotificationPayload
      expect(payload).toMatchObject({
        kind: 'event.created',
        actor: 'Vendedora',
        event: { customerName: 'Luis Ortega', venueName: 'Salón Jardín', status: 'DRAFT' },
      })
      expect(await jobs()).toBe(1)
    })

    it('sin grupo configurado crea el borrador sin fila ni trabajo', async () => {
      env.WHATSAPP_GROUP_ID = undefined
      const result = await capture()
      expect(result.kind).toBe('created')
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
    })

    it('un rechazo por teléfono repetido no crea fila; confirmarlo sí avisa una vez', async () => {
      await capture()
      expect(await rows()).toHaveLength(1)
      const dup = await capture('6641112233', undefined, '2030-11-22')
      expect(dup.kind).toBe('duplicate')
      expect(await rows()).toHaveLength(1)
      expect(await jobs()).toBe(1)
      const confirmed = await capture('6641112233', true, '2030-11-23')
      expect(confirmed.kind).toBe('created')
      expect(await rows()).toHaveLength(2)
      expect(await jobs()).toBe(2)
    })

    it('un rechazo por fecha tomada no crea borrador, fila ni trabajo (L-0004)', async () => {
      await capture()
      expect(await rows()).toHaveLength(1)
      await expect(capture('6642223344')).rejects.toMatchObject({ code: 'DATE_TAKEN' })
      expect(await rows()).toHaveLength(1)
      expect(await jobs()).toBe(1)
      expect(await prisma.event.count()).toBe(1)
    })
  })

  describe('Tarea 2.3: abono contabilizado (registerPayment / acceptPayment, D-3)', () => {
    afterEach(removeTestProofFiles)

    /** HOLD vigente, contratado 15 000.00 y anticipo del 30 % (4 500.00) por la regla de Settings. */
    async function heldEvent() {
      const event = await seedHeldEvent(venueId, {
        holdExpiresAt: new Date(Date.now() + 3_600_000),
      })
      await prisma.eventLine.create({
        data: {
          eventId: event.id,
          kind: 'BASE',
          description: 'Renta',
          unitAmount: 1_500_000n,
          amount: 1_500_000n,
        },
      })
      return event
    }
    const cash = (amount: string, key = randomUUID()) => ({
      idempotencyKey: key,
      amount,
      method: 'CASH' as const,
    })
    const payloadOf = (n: { payload: unknown }) => n.payload as SystemNotificationPayload
    const paymentRows = async () => (await rows()).filter((n) => n.kind === 'payment.registered')
    async function transfer(eventId: string, amount: string) {
      const proof = await stageTestProof(owner)
      const r = await registerPayment(owner, eventId, {
        idempotencyKey: randomUUID(),
        amount,
        method: 'TRANSFER',
        proofId: proof.proofId,
      })
      return r.paymentId
    }

    it('un abono en efectivo que no alcanza el anticipo avisa con confirmed:false y los totales', async () => {
      const event = await heldEvent()
      await registerPayment(ctx, event.id, cash('1000.00'))
      const all = await paymentRows()
      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({ eventId: event.id, status: 'PENDING' })
      expect(payloadOf(all[0]!)).toMatchObject({
        kind: 'payment.registered',
        actor: 'Vendedora',
        amount: '100000',
        method: 'CASH',
        collected: '100000',
        contracted: '1500000',
        pending: '1400000',
        confirmed: false,
      })
      expect(await jobs()).toBe(1)
    })

    it('el abono que alcanza el anticipo avisa con confirmed:true y el evento queda CONFIRMED', async () => {
      const event = await heldEvent()
      await registerPayment(ctx, event.id, cash('4500.00'))
      expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
        'CONFIRMED',
      )
      const all = await paymentRows()
      expect(all).toHaveLength(1)
      expect(payloadOf(all[0]!)).toMatchObject({
        amount: '450000',
        collected: '450000',
        pending: '1050000',
        confirmed: true,
      })
    })

    it('una transferencia (PENDING_REVIEW) no avisa al registrarse; avisa al aceptarla, con la confirmación', async () => {
      const event = await heldEvent()
      const paymentId = await transfer(event.id, '4500.00')
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
      await acceptPayment(owner, paymentId, { idempotencyKey: randomUUID() })
      const all = await paymentRows()
      expect(all).toHaveLength(1)
      expect(payloadOf(all[0]!)).toMatchObject({
        actor: 'Dueña',
        amount: '450000',
        method: 'TRANSFER',
        collected: '450000',
        pending: '1050000',
        confirmed: true,
      })
      expect(await jobs()).toBe(1)
    })

    it('aceptar una transferencia que no alcanza el anticipo avisa con confirmed:false', async () => {
      const event = await heldEvent()
      const paymentId = await transfer(event.id, '1000.00')
      await acceptPayment(owner, paymentId, { idempotencyKey: randomUUID() })
      const all = await paymentRows()
      expect(all).toHaveLength(1)
      expect(payloadOf(all[0]!)).toMatchObject({ amount: '100000', confirmed: false })
    })

    it('repetir el abono con la misma clave de idempotencia avisa una sola vez', async () => {
      const event = await heldEvent()
      const input = cash('1000.00')
      await registerPayment(ctx, event.id, input)
      await registerPayment(ctx, event.id, input)
      expect(await paymentRows()).toHaveLength(1)
      expect(await prisma.payment.count({ where: { eventId: event.id } })).toBe(1)
      expect(await jobs()).toBe(1)
    })

    it.each(['starter', 'plus'] as const)(
      'con plan %s el abono no deja fila ni trabajo',
      async (name) => {
        const event = await heldEvent()
        active.name = name
        await registerPayment(ctx, event.id, cash('1000.00'))
        expect(await prisma.payment.count({ where: { eventId: event.id } })).toBe(1)
        expect(await rows()).toHaveLength(0)
        expect(await jobs()).toBe(0)
      },
    )

    it('sin grupo configurado el abono no deja fila ni trabajo', async () => {
      const event = await heldEvent()
      env.WHATSAPP_GROUP_ID = undefined
      await registerPayment(ctx, event.id, cash('1000.00'))
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
    })
  })

  describe('Tarea 2.4: gasto registrado (registerExpense, D-4)', () => {
    const expenseRows = async () => (await rows()).filter((n) => n.kind === 'expense.registered')
    const payloadOf = (n: { payload: unknown }) => n.payload as SystemNotificationPayload
    const eventExpense = (eventId: string, key = randomUUID()) => ({
      idempotencyKey: key,
      amount: '2500.00',
      category: 'EVENT_SUPPLIERS' as const,
      method: 'CASH' as const,
      concept: 'DJ de la boda',
      eventId,
    })
    const venueExpense = (key = randomUUID()) => ({
      idempotencyKey: key,
      amount: '500.00',
      category: 'MAINTENANCE' as const,
      method: 'CASH' as const,
      concept: 'Foco',
      venueId,
    })

    it('un gasto con evento avisa con concepto, importe, evento y quien lo registró', async () => {
      const event = await seedHeldEvent(venueId, {
        holdExpiresAt: new Date(Date.now() + 3_600_000),
      })
      const { expenseId } = await registerExpense(adminOf(venueId), eventExpense(event.id))
      const all = await expenseRows()
      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({ eventId: event.id, status: 'PENDING' })
      const payload = payloadOf(all[0]!)
      expect(payload).toMatchObject({
        kind: 'expense.registered',
        actor: 'Admin',
        concept: 'DJ de la boda',
        amount: '250000',
      })
      if (payload.kind !== 'expense.registered') throw new Error('se esperaba expense.registered')
      expect(payload.event?.customerName).toMatch(/^Cliente \d+$/)
      expect(await prisma.expense.count({ where: { id: expenseId } })).toBe(1)
      expect(await jobs()).toBe(1)
    })

    it('un gasto sin evento avisa con event: null', async () => {
      await registerExpense(adminOf(venueId), venueExpense())
      const all = await expenseRows()
      expect(all).toHaveLength(1)
      expect(all[0]!.eventId).toBeNull()
      expect(payloadOf(all[0]!)).toMatchObject({
        kind: 'expense.registered',
        actor: 'Admin',
        concept: 'Foco',
        amount: '50000',
        event: null,
      })
      expect(await jobs()).toBe(1)
    })

    it('repetir el gasto con la misma clave de idempotencia avisa una sola vez', async () => {
      const input = venueExpense()
      await registerExpense(adminOf(venueId), input)
      await registerExpense(adminOf(venueId), input)
      expect(await prisma.expense.count()).toBe(1)
      expect(await expenseRows()).toHaveLength(1)
      expect(await jobs()).toBe(1)
    })

    it('repetir el gasto de un evento con la misma clave avisa una sola vez', async () => {
      const event = await seedHeldEvent(venueId, {
        holdExpiresAt: new Date(Date.now() + 3_600_000),
      })
      const input = eventExpense(event.id)
      await registerExpense(adminOf(venueId), input)
      await registerExpense(adminOf(venueId), input)
      expect(await prisma.expense.count()).toBe(1)
      expect(await expenseRows()).toHaveLength(1)
      expect(await jobs()).toBe(1)
    })

    it('sin grupo configurado el gasto no deja fila ni trabajo', async () => {
      env.WHATSAPP_GROUP_ID = undefined
      await registerExpense(adminOf(venueId), venueExpense())
      expect(await prisma.expense.count()).toBe(1)
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
    })

    it('con plan Plus el gasto no se registra y no deja fila ni trabajo', async () => {
      active.name = 'plus'
      await expect(registerExpense(adminOf(venueId), venueExpense())).rejects.toThrow()
      expect(await prisma.expense.count()).toBe(0)
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
    })
  })

  describe('Tarea 2.5: cambio de detalles del evento (D-5)', () => {
    const changedRows = async () => (await rows()).filter((n) => n.kind === 'event.changed')
    const changesOf = (n: { payload: unknown }) => {
      const p = n.payload as SystemNotificationPayload
      if (p.kind !== 'event.changed') throw new Error('se esperaba event.changed')
      return p.changes
    }
    const key = () => ({ idempotencyKey: randomUUID() })

    it('(a) cambiar la fecha de interés de un borrador avisa con antes y después', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      await updateEventData(ctx, event.id, { interestDate: '2030-03-23' })
      const all = await changedRows()
      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({ eventId: event.id, status: 'PENDING' })
      expect(changesOf(all[0]!)).toEqual([
        { field: 'date', before: '2030-03-16', after: '2030-03-23' },
      ])
      expect((all[0]!.payload as SystemNotificationPayload & { actor: string }).actor).toBe(
        'Vendedora',
      )
      expect(await jobs()).toBe(1)
    })

    it('(b) guardar sin cambios reales no avisa', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      await updateEventData(ctx, event.id, { interestDate: '2030-03-16', attendees: null })
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
    })

    it('un cambio de fecha rechazado por fecha tomada no avisa ni cambia nada (L-0005)', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      await seedEvent(venueId, { eventDate: '2030-03-23' })
      await expect(
        updateEventData(ctx, event.id, { interestDate: '2030-03-23' }),
      ).rejects.toMatchObject({ code: 'DATE_TAKEN' })
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
      const saved = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
      expect(saved.eventDate).toBe('2030-03-16')
    })

    it('(c) cambiar solo notas o tipo no avisa (el cambio sí se guarda)', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      await updateEventData(ctx, event.id, { notes: 'Pide mariachi', type: 'Boda' })
      const saved = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
      expect(saved).toMatchObject({ notes: 'Pide mariachi', type: 'Boda' })
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
    })

    it('(d) cambiar los asistentes avisa con antes y después', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      await updateEventData(ctx, event.id, { attendees: 120 })
      await updateEventData(ctx, event.id, { attendees: 150 })
      const all = await changedRows()
      expect(all).toHaveLength(2)
      const bySize = all.map((n) => changesOf(n)[0])
      expect(bySize).toContainEqual({ field: 'attendees', before: '—', after: '120' })
      expect(bySize).toContainEqual({ field: 'attendees', before: '120', after: '150' })
    })

    it('el horario cambiado llega legible en 12 horas, junto con la fecha', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      await updateEventData(ctx, event.id, {
        interestDate: '2030-03-17',
        startLocal: '11:15',
        endLocal: '15:00',
      })
      const all = await changedRows()
      expect(all).toHaveLength(1)
      expect(changesOf(all[0]!)).toEqual([
        { field: 'date', before: '2030-03-16', after: '2030-03-17' },
        { field: 'time', before: null, after: '11:15 am – 3:00 pm' },
      ])
    })

    it('(e) reprogramar a otro salón y fecha avisa fecha, horario y salón', async () => {
      const a = await seedVenue({ name: 'Salón A', occupancyMode: 'TIME_RANGE' })
      const b = await seedVenue({ name: 'Salón B', occupancyMode: 'TIME_RANGE' })
      const event = await seedEvent(a.id, { eventDate: '2030-03-16' })
      await holdEvent(owner, event.id, { ...key(), startLocal: '14:00', endLocal: '18:00' })
      expect(await rows()).toHaveLength(0)
      await rescheduleEvent(owner, event.id, {
        ...key(),
        venueId: b.id,
        eventDate: '2030-03-23',
        startLocal: '16:00',
        endLocal: '20:00',
      })
      const all = await changedRows()
      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({ eventId: event.id })
      expect(changesOf(all[0]!)).toEqual([
        { field: 'date', before: '2030-03-16', after: '2030-03-23' },
        { field: 'time', before: '2:00 pm – 6:00 pm', after: '4:00 pm – 8:00 pm' },
        { field: 'venue', before: 'Salón A', after: 'Salón B' },
      ])
      expect(await jobs()).toBe(1)
    })

    it('reprogramar solo la fecha en el mismo salón avisa solo la fecha', async () => {
      const event = await seedHeldEvent(venueId, {
        eventDate: '2030-03-16',
        holdExpiresAt: new Date(Date.now() + 3_600_000),
      })
      await rescheduleEvent(owner, event.id, { ...key(), venueId, eventDate: '2030-03-23' })
      const all = await changedRows()
      expect(all).toHaveLength(1)
      expect(changesOf(all[0]!)).toEqual([
        { field: 'date', before: '2030-03-16', after: '2030-03-23' },
      ])
    })

    it('reprogramar en un salón de día completo con montaje y limpieza avisa igual y cabe junto al día vecino (CAL-RN-09)', async () => {
      const jardin = await seedVenue({
        name: 'Jardín con margen',
        bufferBeforeMin: 120,
        bufferAfterMin: 120,
      })
      const vence = new Date(Date.now() + 3_600_000)
      const vecino = await seedHeldEvent(jardin.id, {
        eventDate: '2030-03-17',
        holdExpiresAt: vence,
      })
      const event = await seedHeldEvent(jardin.id, {
        eventDate: '2030-03-23',
        holdExpiresAt: vence,
      })
      await rescheduleEvent(owner, event.id, {
        ...key(),
        venueId: jardin.id,
        eventDate: '2030-03-18',
      })
      const vecinoOcupa = await occupancyOf(vecino.id)
      const movidoOcupa = await occupancyOf(event.id)
      expect(vecinoOcupa!.end.getTime()).toBe(movidoOcupa!.start.getTime())
      const all = await changedRows()
      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({ eventId: event.id })
      expect(changesOf(all[0]!)).toEqual([
        { field: 'date', before: '2030-03-23', after: '2030-03-18' },
      ])
      expect(await jobs()).toBe(1)
    })

    describe('líneas', () => {
      async function lineSetup() {
        const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
        const pkg = await prisma.package.create({
          data: { name: 'Paquete Oro', price: 1_000_000n },
        })
        return { event, pkg }
      }

      it('(f) agregar un paquete avisa la línea y el total', async () => {
        const { event, pkg } = await lineSetup()
        await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
        const all = await changedRows()
        expect(all).toHaveLength(1)
        expect(changesOf(all[0]!)).toEqual([
          { field: 'line', before: null, after: 'Se agregó: Paquete Oro' },
          { field: 'total', before: '0', after: '1000000' },
        ])
        expect(await jobs()).toBe(1)
      })

      it('(g) quitar una línea avisa la línea y el total baja', async () => {
        const { event, pkg } = await lineSetup()
        await quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 })
        const second = await quoteEventLine(owner, event.id, {
          kind: 'PACKAGE',
          sourceId: pkg.id,
          quantity: 1,
        })
        expect(await changedRows()).toHaveLength(2)
        await removeEventLine(owner, event.id, second.lineId)
        const all = (await changedRows()).sort(
          (x, y) => x.createdAt.getTime() - y.createdAt.getTime(),
        )
        expect(all).toHaveLength(3)
        expect(changesOf(all[2]!)).toEqual([
          { field: 'line', before: 'Se quitó: Paquete Oro', after: null },
          { field: 'total', before: '2000000', after: '1000000' },
        ])
      })

      it('agregar un importe libre avisa la línea y el total', async () => {
        const { event } = await lineSetup()
        await quoteEventLine(owner, event.id, {
          kind: 'BASE',
          description: 'Renta',
          unitAmount: '5000.00',
          quantity: 1,
        })
        const all = await changedRows()
        expect(all).toHaveLength(1)
        expect(changesOf(all[0]!).map((c) => c.field)).toEqual(['line', 'total'])
      })
    })

    it('(h) cancelar el evento avisa { field: cancelled }', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      await cancelEvent(owner, event.id, { ...key(), reason: 'Cliente desistió' })
      const all = await changedRows()
      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({ eventId: event.id })
      expect(changesOf(all[0]!)).toEqual([{ field: 'cancelled' }])
      expect(await jobs()).toBe(1)
    })

    it('sin grupo configurado o con plan Plus ningún cambio deja fila ni trabajo', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      env.WHATSAPP_GROUP_ID = undefined
      await updateEventData(ctx, event.id, { attendees: 80 })
      env.WHATSAPP_GROUP_ID = GROUP
      active.name = 'plus'
      await updateEventData(ctx, event.id, { attendees: 90 })
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
      expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).attendees).toBe(90)
    })

    it('(i) si el gancho lanza después de encolar, el cambio y el aviso no persisten', async () => {
      const event = await seedEvent(venueId, { eventDate: '2030-03-16' })
      await expect(
        eventsService.updateNonMonetary(
          ctx,
          event.id,
          { interestDate: '2030-03-23' },
          {
            afterUpdate: async (tx, _before, after) => {
              await notifyEventChangedInTx(tx, ctx, event.id, [
                { field: 'date', before: '2030-03-16', after: after.eventDate },
              ])
              throw new Error('falla del gancho')
            },
          },
        ),
      ).rejects.toThrow('falla del gancho')
      expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).eventDate).toBe(
        '2030-03-16',
      )
      expect(await rows()).toHaveLength(0)
      expect(await jobs()).toBe(0)
    })
  })
})
