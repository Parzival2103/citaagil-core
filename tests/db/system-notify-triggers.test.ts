import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QUEUES } from '@/jobs/boss'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import type { SystemNotificationPayload } from '@/modules/system-notifications/domain/payload'
import { acceptPayment } from '@/usecases/accept-payment'
import { quickCapture } from '@/usecases/quick-capture'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
import { jobsOf } from '../helpers/appointments-seed'
import { withPgClient } from '../helpers/db'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  owner,
  resetScheduling,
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
    const capture = (phone = '6641112233', confirmDuplicate?: boolean) =>
      quickCapture(ctx, {
        newCustomer: { name: 'Luis Ortega', phone },
        interestDate: '2030-11-21',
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
      const dup = await capture()
      expect(dup.kind).toBe('duplicate')
      expect(await rows()).toHaveLength(1)
      expect(await jobs()).toBe(1)
      const confirmed = await capture('6641112233', true)
      expect(confirmed.kind).toBe('created')
      expect(await rows()).toHaveLength(2)
      expect(await jobs()).toBe(2)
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
})
