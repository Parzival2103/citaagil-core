import { randomUUID } from 'node:crypto'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { scheduleAppointment } from '@/usecases/schedule-appointment'
import { withPgClient } from './db'
import { resetScheduling, TZ } from './scheduling-seed'

export const key = () => randomUUID()

/** Fecha y hora locales de la empresa a `minutes` de ahora (truncadas al minuto). */
export function localIn(minutes: number): { date: string; time: string } {
  return instantToLocal(new Date(Date.now() + minutes * 60_000), TZ)
}

export function seedCustomer(phone = '6645550900', name = 'Cliente Cita') {
  return prisma.customer.create({ data: { name, phone } })
}

export async function setPhone(userId: string, phone: string | null): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { phone } })
}

export async function assign(userId: string, venueId: string): Promise<void> {
  await prisma.userVenueAssignment.create({ data: { userId, venueId } })
}

export async function setNotifications(on: boolean): Promise<void> {
  await prisma.settings.update({
    where: { id: 1 },
    data: {
      enabledModules: { commissions: true, expenses: true, notifications: on, documents: true },
    },
  })
}

/** Cita a `minutes` de ahora con los valores por defecto del formulario. */
export function scheduleIn(
  ctx: Ctx,
  p: {
    customerId: string
    minutes: number
    venueId?: string
    sellerId?: string
    durationMin?: number
    overlapOverrideReason?: string
  },
) {
  const { date, time } = localIn(p.minutes)
  return scheduleAppointment(ctx, {
    idempotencyKey: key(),
    customerId: p.customerId,
    kind: 'VISIT',
    date,
    time,
    ...(p.venueId ? { venueId: p.venueId } : {}),
    ...(p.sellerId ? { sellerId: p.sellerId } : {}),
    ...(p.durationMin ? { durationMin: p.durationMin } : {}),
    ...(p.overlapOverrideReason ? { overlapOverrideReason: p.overlapOverrideReason } : {}),
  })
}

export function messagesOf(appointmentId: string) {
  return prisma.outboundMessage.findMany({
    where: { appointmentId },
    orderBy: [{ scheduleVersion: 'asc' }, { scheduledFor: 'asc' }, { templateKey: 'asc' }],
  })
}

/** Trabajos de una cola de pg-boss (todos, o los de un `singletonKey`). */
export function jobsOf(queue: string, singletonKey?: string): Promise<number> {
  return withPgClient(async (c) => {
    const r = singletonKey
      ? await c.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1 AND singleton_key = $2',
          [queue, singletonKey],
        )
      : await c.query<{ n: number }>('SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1', [
          queue,
        ])
    return r.rows[0]?.n ?? 0
  })
}

/** `truncateAll` no toca `pgboss`: quita los trabajos de recordatorios de pruebas anteriores. */
export async function clearReminderJobs(): Promise<void> {
  await withPgClient(async (c) => {
    const { rows } = await c.query<{ ok: string | null }>("SELECT to_regclass('pgboss.job') AS ok")
    if (rows[0]?.ok) await c.query("DELETE FROM pgboss.job WHERE name LIKE 'reminders.%'")
  })
}

/** Base limpia de V5: tablas de la app + trabajos de recordatorios. */
export async function resetAppointments(): Promise<void> {
  await resetScheduling()
  await clearReminderJobs()
}
