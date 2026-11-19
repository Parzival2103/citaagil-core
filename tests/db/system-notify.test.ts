import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QUEUES } from '@/jobs/boss'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import type { SystemNotificationPayload } from '@/modules/system-notifications/domain/payload'
import {
  notifyEventChangedInTx,
  notifyEventCreatedInTx,
  notifyExpenseInTx,
  notifyPaymentPostedInTx,
} from '@/usecases/system-notify'
import { jobsOf } from '../helpers/appointments-seed'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'

// Mismo mecanismo que `system-notifications-send.test.ts`: el plan activo se cambia sin reimportar `env`.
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

describe('ayudas notify…InTx para los casos de uso (D-6, §4.2)', () => {
  const previousGroup = env.WHATSAPP_GROUP_ID
  let venueId: string
  let eventId: string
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
    const venue = await seedVenue()
    venueId = venue.id
    eventId = (await seedEvent(venueId)).id
    ctx = sellerOf(venueId)
  })
  afterEach(() => {
    env.WHATSAPP_GROUP_ID = previousGroup
    active.name = 'max'
  })

  const created = (c = ctx) => withTx((tx) => notifyEventCreatedInTx(tx, c, eventId))
  const rows = () => prisma.systemNotification.findMany()
  const jobs = () => jobsOf(QUEUES.systemNotificationsSend)

  it('a. con grupo, plan Max y usuario: inserta el aviso y encola el envío', async () => {
    await created()
    const all = await rows()
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({ kind: 'event.created', eventId, status: 'PENDING' })
    const payload = all[0]!.payload as SystemNotificationPayload
    expect(payload).toMatchObject({
      kind: 'event.created',
      actor: 'Vendedora',
      event: { customerName: 'Cliente 1', venueName: 'Salón Jardín', status: 'DRAFT' },
    })
    expect(await jobs()).toBe(1)
  })

  it('b. sin grupo configurado no hay fila ni trabajo', async () => {
    env.WHATSAPP_GROUP_ID = undefined
    await created()
    expect(await rows()).toHaveLength(0)
    expect(await jobs()).toBe(0)
  })

  it('c. con plan Plus (sin avisos) no hay fila ni trabajo', async () => {
    active.name = 'plus'
    await created()
    expect(await rows()).toHaveLength(0)
    expect(await jobs()).toBe(0)
  })

  it('d. un actor de sistema no avisa', async () => {
    await created(systemCtx('importador'))
    expect(await rows()).toHaveLength(0)
    expect(await jobs()).toBe(0)
  })

  it('e. la misma dedupeKey dos veces: una fila y un solo trabajo', async () => {
    await created()
    await created()
    expect(await rows()).toHaveLength(1)
    expect(await jobs()).toBe(1)
  })

  it('f. si la transacción falla tras el aviso, no queda fila ni trabajo', async () => {
    await expect(
      withTx(async (tx) => {
        await notifyEventCreatedInTx(tx, ctx, eventId)
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect(await rows()).toHaveLength(0)
    expect(await jobs()).toBe(0)
  })

  it('g. notifyEventChangedInTx con changes vacío no inserta nada', async () => {
    await withTx((tx) => notifyEventChangedInTx(tx, ctx, eventId, []))
    expect(await rows()).toHaveLength(0)
    expect(await jobs()).toBe(0)
  })

  it('event.changed con cambios inserta un aviso por llamada y encola cada uno', async () => {
    const changes = [{ field: 'attendees' as const, before: '50', after: '80' }]
    await withTx((tx) => notifyEventChangedInTx(tx, ctx, eventId, changes))
    await withTx((tx) => notifyEventChangedInTx(tx, ctx, eventId, changes))
    expect(await rows()).toHaveLength(2)
    expect(await jobs()).toBe(2)
  })

  it('abono: importes en cadena, pendiente y confirmación', async () => {
    await prisma.eventLine.create({
      data: {
        eventId,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_000_000n,
        amount: 1_000_000n,
      },
    })
    const payment = await prisma.payment.create({
      data: {
        eventId,
        amount: 250_000n,
        method: 'CASH',
        paidAt: new Date(),
        registeredById: 'u-seller',
      },
    })
    await withTx((tx) =>
      notifyPaymentPostedInTx(tx, ctx, { eventId, paymentId: payment.id, confirmed: false }),
    )
    const [row] = await rows()
    expect(row).toMatchObject({ kind: 'payment.registered', eventId })
    expect(row!.payload).toMatchObject({
      actor: 'Vendedora',
      amount: '250000',
      method: 'CASH',
      collected: '250000',
      contracted: '1000000',
      pending: '750000',
      confirmed: false,
    })
    expect(await jobs()).toBe(1)
  })

  it('gasto sin evento: event null y aviso encolado', async () => {
    const expense = await prisma.expense.create({
      data: {
        amount: 80_000n,
        category: 'OTHER',
        method: 'CASH',
        spentAt: new Date(),
        concept: 'Flores',
        byId: 'u-seller',
      },
    })
    await withTx((tx) => notifyExpenseInTx(tx, ctx, expense.id))
    const [row] = await rows()
    expect(row).toMatchObject({ kind: 'expense.registered', eventId: null })
    expect(row!.payload).toMatchObject({ concept: 'Flores', amount: '80000', event: null })
    expect(await jobs()).toBe(1)
  })
})
