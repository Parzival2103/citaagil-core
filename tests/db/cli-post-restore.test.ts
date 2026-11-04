import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getBoss, QUEUES } from '@/jobs/boss'
import { prisma } from '@/lib/db'
import { postRestore } from '@/cli/commands/post-restore'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedVenue } from '../helpers/scheduling-seed'

const dueJobAt = new Date('2026-11-01T04:00:00Z')
const futureJobAt = new Date('2026-11-02T09:00:00Z')

async function seedMessages(at: Date[]) {
  const venue = await seedVenue()
  const customer = await prisma.customer.create({ data: { name: 'Ana', phone: '6645550900' } })
  const appt = await prisma.appointment.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: 'u-seller',
      startsAt: new Date('2030-01-10T18:00:00Z'),
      durationMin: 60,
      kind: 'VISIT',
      timeZone: 'America/Tijuana',
      createdById: 'u-seller',
    },
  })
  for (const [i, scheduledFor] of at.entries()) {
    await prisma.outboundMessage.create({
      data: {
        appointmentId: appt.id,
        templateKey: 'appointment.created',
        recipientRole: 'STAFF',
        scheduleVersion: i + 1,
        scheduledFor,
        dedupeKey: `${appt.id}:appointment.created:STAFF:${i + 1}`,
        providerIdempotencyKey: randomUUID(),
      },
    })
  }
}

/** Asegura el esquema de pg-boss y siembra dos trabajos reales: uno vencido y uno futuro. */
async function seedReminderJobs(
  past: Date,
  future: Date,
): Promise<{ due: string; future: string }> {
  await getBoss()
  return withPgClient(async (c) => {
    await c.query('DELETE FROM pgboss.job WHERE name = $1', [QUEUES.remindersSend])
    const insert = async (startAfter: Date) => {
      const r = await c.query<{ id: string }>(
        `INSERT INTO pgboss.job (name, data, start_after, state)
         VALUES ($1, '{}'::jsonb, $2, 'created') RETURNING id`,
        [QUEUES.remindersSend, startAfter],
      )
      return r.rows[0]!.id
    }
    const due = await insert(past)
    const next = await insert(future)
    return { due, future: next }
  })
}

describe('post-restore', () => {
  beforeEach(resetScheduling)
  // `truncateAll` no toca `pgboss`: el archivo deja la cola como la encontró.
  afterEach(async () => {
    await withPgClient(async (c) => {
      const { rows } = await c.query<{ ok: string | null }>(
        "SELECT to_regclass('pgboss.job')::text AS ok",
      )
      if (!rows[0]?.ok) return
      await c.query(
        `DELETE FROM pgboss.job WHERE name = $1 AND start_after = ANY($2::timestamptz[])`,
        [QUEUES.remindersSend, [dueJobAt, futureJobAt]],
      )
    })
  })
  it('cancela los PENDING que debieron salir y los deja para revisión', async () => {
    const backupAt = new Date('2026-11-01T03:00:00Z')
    const now = new Date('2026-11-01T09:00:00Z')
    await seedMessages([
      new Date('2026-11-01T02:00:00Z'), // a) antes del respaldo
      new Date('2026-11-01T04:00:00Z'), // b) en el intervalo perdido
      new Date('2026-11-02T09:00:00Z'), // c) todavía no toca
    ])
    const jobs = await seedReminderJobs(
      dueJobAt, // vencido al momento de restaurar
      futureJobAt, // todavía futuro
    )
    const r = await postRestore({ backupAt, now, operator: 't' })
    expect(r.cancelled).toBe(2) // a y b ya pasaron
    expect(r.toReview.map((m) => m.scheduledFor)).toEqual(['2026-11-01T04:00:00.000Z']) // solo b
    expect(r.purgedJobs).toBe(1) // solo el trabajo vencido
    const remaining = await withPgClient(async (c) => {
      const res = await c.query<{ id: string }>('SELECT id FROM pgboss.job WHERE name = $1', [
        QUEUES.remindersSend,
      ])
      return res.rows.map((row) => row.id)
    })
    expect(remaining).toEqual([jobs.future])
    expect(remaining).not.toContain(jobs.due)
    const c = await prisma.outboundMessage.findFirstOrThrow({ where: { status: 'PENDING' } })
    expect(c.scheduledFor > now).toBe(true)
    const cancelled = await prisma.outboundMessage.findMany({ where: { status: 'CANCELLED' } })
    expect(cancelled.every((m) => m.cancelReason === 'RESTORED')).toBe(true)
  })
})
