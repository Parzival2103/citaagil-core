import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getBoss, QUEUES } from '@/jobs/boss'
import { runSystemNotificationsSend } from '@/jobs/handlers/system-notifications'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import {
  fakeCalls,
  fakeProvider,
  resetFakeProvider,
  scriptFakeSends,
  scriptFakeStatuses,
} from '@/modules/notifications/providers/fake'
import type { SystemNotificationPayload } from '@/modules/system-notifications/domain/payload'
import { renderSystemNotification } from '@/modules/system-notifications/domain/render'
import { systemNotificationsService } from '@/modules/system-notifications/service'
import {
  pollSystemNotification,
  reconcileSystemNotifications,
} from '@/usecases/poll-system-notification'
import {
  SYSTEM_NOTIFICATIONS_ACTOR,
  sendSystemNotification,
} from '@/usecases/send-system-notification'
import { jobsOf } from '../helpers/appointments-seed'
import { withPgClient } from '../helpers/db'
import { resetScheduling } from '../helpers/scheduling-seed'

// Mismo mecanismo que `plan-gates.test.ts`: el plan activo se cambia sin reimportar `env`.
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
const sys = systemCtx(SYSTEM_NOTIFICATIONS_ACTOR)
const transient = { kind: 'transient' as const, detail: 'HTTP 503' }

const payload: SystemNotificationPayload = {
  kind: 'event.created',
  actor: 'Laura',
  event: {
    customerName: 'María López',
    customerPhone: '6645550101',
    eventDate: '2026-12-12',
    venueName: 'Salón Jardín',
    eventType: 'Boda',
    status: 'DRAFT',
  },
}

let n = 0
async function make(): Promise<string> {
  const made = await withTx((tx) =>
    systemNotificationsService.insert(tx, {
      kind: payload.kind,
      eventId: null,
      payload,
      dedupeKey: `test:${(n += 1)}`,
    }),
  )
  return made.id
}

const row = (id: string) => prisma.systemNotification.findUniqueOrThrow({ where: { id } })

describe('avisos del sistema: servicio y envío al grupo (D-6, D-7)', () => {
  const previousGroup = env.WHATSAPP_GROUP_ID
  beforeEach(async () => {
    await resetScheduling()
    await withPgClient(async (c) => {
      const { rows } = await c.query<{ ok: string | null }>(
        "SELECT to_regclass('pgboss.job') AS ok",
      )
      if (rows[0]?.ok)
        await c.query("DELETE FROM pgboss.job WHERE name LIKE 'notifications.system.%'")
    })
    resetFakeProvider()
    active.name = 'max'
    env.WHATSAPP_GROUP_ID = GROUP
  })
  afterEach(() => {
    env.WHATSAPP_GROUP_ID = previousGroup
    active.name = 'max'
  })

  it('insert: misma dedupeKey no crea otra fila ni aborta la transacción', async () => {
    const input = { kind: payload.kind, eventId: null, payload, dedupeKey: 'dup:1' }
    const first = await withTx((tx) => systemNotificationsService.insert(tx, input))
    const second = await withTx(async (tx) => {
      const again = await systemNotificationsService.insert(tx, input)
      // La transacción sigue viva tras el duplicado.
      await tx.systemNotification.count()
      return again
    })
    expect(first.created).toBe(true)
    expect(second).toEqual({ id: first.id, created: false })
    expect(await prisma.systemNotification.count()).toBe(1)
  })

  it('1. envía al grupo: ACCEPTED con el cuerpo renderizado y encola la consulta de estado', async () => {
    const id = await make()
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('accepted')
    const m = await row(id)
    expect(m).toMatchObject({ status: 'ACCEPTED', attempts: 1 })
    expect(m.renderedBody).toBe(renderSystemNotification(payload))
    expect(m.providerMessageId).toMatch(/^fake-/)
    const calls = fakeCalls()
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ to: GROUP, idempotencyKey: m.providerIdempotencyKey })
    expect(await jobsOf(QUEUES.systemNotificationsStatus, m.providerMessageId!)).toBe(1)
  })

  it('2. sin grupo configurado: FAILED(NO_GROUP) y el proveedor no recibe nada', async () => {
    env.WHATSAPP_GROUP_ID = undefined
    const id = await make()
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('failed')
    expect(await row(id)).toMatchObject({
      status: 'FAILED',
      lastErrorKind: 'NO_GROUP',
      lastErrorDetail: 'Sin grupo configurado',
    })
    expect(fakeCalls()).toHaveLength(0)
  })

  it('3. plan sin avisos: CANCELLED sin envío', async () => {
    active.name = 'plus'
    const id = await make()
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('cancelled')
    expect(await row(id)).toMatchObject({ status: 'CANCELLED', lastErrorKind: 'PLAN' })
    expect(fakeCalls()).toHaveLength(0)
  })

  it('4. transitorio: retry con la fila en SENDING y luego accepted con la misma clave', async () => {
    const id = await make()
    scriptFakeSends([transient])
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('retry')
    expect(await row(id)).toMatchObject({
      status: 'SENDING',
      attempts: 1,
      lastErrorKind: 'TRANSIENT',
      lastErrorDetail: 'HTTP 503',
    })
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('accepted')
    expect(await row(id)).toMatchObject({ status: 'ACCEPTED', attempts: 2 })
    expect(new Set(fakeCalls().map((c) => c.idempotencyKey)).size).toBe(1)
  })

  it('5. último intento transitorio: exhausted y FAILED', async () => {
    const id = await make()
    scriptFakeSends([transient])
    expect(await sendSystemNotification(sys, id, { finalAttempt: true })).toBe('exhausted')
    expect(await row(id)).toMatchObject({ status: 'FAILED', lastErrorDetail: 'HTTP 503' })
  })

  it('6. rechazo definitivo: FAILED con REJECTED_<código> y no se repite', async () => {
    const id = await make()
    scriptFakeSends([{ kind: 'rejected', code: 'INVALID_RECIPIENT', detail: 'x' }])
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('failed')
    expect(await row(id)).toMatchObject({
      status: 'FAILED',
      lastErrorKind: 'REJECTED_INVALID_RECIPIENT',
      lastErrorDetail: 'x',
    })
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('skipped')
  })

  describe('proveedor sin idempotencia (Green API)', () => {
    const provider = fakeProvider as { idempotent: boolean }
    beforeEach(() => {
      provider.idempotent = false
    })
    afterEach(() => {
      provider.idempotent = true
    })

    it('7. incierto: UNCERTAIN y no se reintenta solo', async () => {
      const id = await make()
      scriptFakeSends([{ kind: 'uncertain', detail: 'timeout' }])
      expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('failed')
      expect(await row(id)).toMatchObject({
        status: 'UNCERTAIN',
        attempts: 1,
        lastErrorKind: 'UNCERTAIN',
        lastErrorDetail: 'El proveedor no permite reintentar sin duplicar; revisa el grupo',
      })
      expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('skipped')
      expect(fakeCalls()).toHaveLength(1)
    })

    it('un intento anterior sin resultado guardado (worker caído) no se repite', async () => {
      const id = await make()
      await prisma.systemNotification.update({
        where: { id },
        data: { status: 'SENDING', attempts: 1, firstAttemptAt: new Date() },
      })
      expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('skipped')
      expect(await row(id)).toMatchObject({ status: 'UNCERTAIN', attempts: 1 })
      expect(fakeCalls()).toHaveLength(0)
    })
  })

  it('8. dos ejecuciones a la vez producen un solo envío', async () => {
    const id = await make()
    const outcomes = await Promise.all([
      sendSystemNotification(sys, id, { finalAttempt: false }),
      sendSystemNotification(sys, id, { finalAttempt: false }),
    ])
    expect([...outcomes].sort()).toEqual(['accepted', 'skipped'])
    expect(fakeCalls()).toHaveLength(1)
    expect(await row(id)).toMatchObject({ status: 'ACCEPTED', attempts: 1 })
  })

  it('un SENDING reclamado hace poco (llamada en vuelo de otra ejecución) no se toca', async () => {
    const id = await make()
    await prisma.systemNotification.update({
      where: { id },
      data: { status: 'SENDING', attempts: 1, claimedAt: new Date(), firstAttemptAt: new Date() },
    })
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('skipped')
    expect(fakeCalls()).toHaveLength(0)
    expect(await row(id)).toMatchObject({ status: 'SENDING', attempts: 1 })
  })

  it('con proveedor idempotente, un SENDING viejo sin resultado (worker caído) se reenvía con la misma clave', async () => {
    const id = await make()
    const before = await row(id)
    await prisma.systemNotification.update({
      where: { id },
      data: {
        status: 'SENDING',
        attempts: 1,
        claimedAt: new Date(Date.now() - 120_000),
        firstAttemptAt: new Date(Date.now() - 120_000),
      },
    })
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('accepted')
    expect(fakeCalls()[0]?.idempotencyKey).toBe(before.providerIdempotencyKey)
    expect(await row(id)).toMatchObject({ status: 'ACCEPTED', attempts: 2 })
  })

  it('un resultado tardío no degrada un aviso que ya no está en SENDING', async () => {
    const id = await make()
    scriptFakeSends([transient])
    await prisma.systemNotification.update({ where: { id }, data: { status: 'PENDING' } })
    // El proveedor responde después de que otro actor cerró la fila.
    const spy = vi.spyOn(fakeProvider, 'send').mockImplementationOnce(async () => {
      await prisma.systemNotification.update({ where: { id }, data: { status: 'CANCELLED' } })
      return transient
    })
    expect(await sendSystemNotification(sys, id, { finalAttempt: false })).toBe('skipped')
    spy.mockRestore()
    expect(await row(id)).toMatchObject({ status: 'CANCELLED' })
  })

  describe('9. estado del proveedor', () => {
    async function accepted(): Promise<string> {
      const id = await make()
      await sendSystemNotification(sys, id, { finalAttempt: false })
      return id
    }

    it('sent → SENT con sentAt', async () => {
      const id = await accepted()
      scriptFakeStatuses(['sent'])
      expect(await pollSystemNotification(sys, id, { finalAttempt: false })).toBe('sent')
      const m = await row(id)
      expect(m.status).toBe('SENT')
      expect(m.sentAt).not.toBeNull()
    })

    it('failed → FAILED_PROVIDER', async () => {
      const id = await accepted()
      scriptFakeStatuses(['failed'])
      expect(await pollSystemNotification(sys, id, { finalAttempt: false })).toBe('failed')
      expect(await row(id)).toMatchObject({
        status: 'FAILED_PROVIDER',
        lastErrorKind: 'PROVIDER_FAILED',
      })
    })

    it('unknown → retry y, al agotar, done sin cambiar el estado', async () => {
      const id = await accepted()
      scriptFakeStatuses(['unknown', 'unknown'])
      expect(await pollSystemNotification(sys, id, { finalAttempt: false })).toBe('retry')
      expect(await pollSystemNotification(sys, id, { finalAttempt: true })).toBe('done')
      expect((await row(id)).status).toBe('ACCEPTED')
    })

    it('un aviso que no está ACCEPTED se omite', async () => {
      const id = await make()
      expect(await pollSystemNotification(sys, id, { finalAttempt: false })).toBe('skipped')
    })

    it('la conciliación revisa los ACCEPTED de más de 24 h y no hace nada sin plan Max', async () => {
      const old = await accepted()
      const fresh = await accepted()
      await prisma.systemNotification.update({
        where: { id: old },
        data: { acceptedAt: new Date(Date.now() - 25 * 3_600_000) },
      })
      scriptFakeStatuses(['sent'])
      active.name = 'plus'
      expect(await reconcileSystemNotifications(sys)).toEqual({ checked: 0 })
      active.name = 'max'
      expect(await reconcileSystemNotifications(sys)).toEqual({ checked: 1 })
      expect((await row(old)).status).toBe('SENT')
      expect((await row(fresh)).status).toBe('ACCEPTED')
    })
  })

  describe('worker', () => {
    it('el handler lanza en retry y en exhausted para que pg-boss reintente o use la DLQ', async () => {
      const id = await make()
      scriptFakeSends([transient, transient])
      await expect(
        runSystemNotificationsSend([{ data: { notificationId: id }, retryCount: 0 }]),
      ).rejects.toThrow(/retry/)
      await expect(
        runSystemNotificationsSend([{ data: { notificationId: id }, retryCount: 4 }]),
      ).rejects.toThrow(/exhausted/)
      expect(await row(id)).toMatchObject({ status: 'FAILED', attempts: 2 })
    })

    it('las colas existen y la de envío usa la DLQ propia', async () => {
      const boss = await getBoss()
      const send = await boss.getQueue(QUEUES.systemNotificationsSend)
      expect(send).toMatchObject({ retryLimit: 4, deadLetter: QUEUES.systemNotificationsDlq })
      expect(await boss.getQueue(QUEUES.systemNotificationsStatus)).toMatchObject({
        retryLimit: 4,
      })
      expect(await boss.getQueue(QUEUES.systemNotificationsDlq)).not.toBeNull()
    })
  })
})
