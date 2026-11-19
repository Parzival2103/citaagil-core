import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QUEUES } from '@/jobs/boss'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import type { SystemNotificationPayload } from '@/modules/system-notifications/domain/payload'
import { quickCapture } from '@/usecases/quick-capture'
import { jobsOf } from '../helpers/appointments-seed'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedVenue, sellerOf } from '../helpers/scheduling-seed'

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
})
