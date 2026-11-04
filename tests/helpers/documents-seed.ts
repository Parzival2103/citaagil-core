import { randomUUID } from 'node:crypto'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { registerPayment } from '@/usecases/register-payment'
import { withPgClient } from './db'
import { owner, seedHeldEvent, seedVenue } from './scheduling-seed'

/** HOLD vigente con contratado 15 000.00 y un abono de 1 000.00; devuelve su recibo. */
export async function seedPaidReceipt(
  opts: { ctx?: (venueId: string) => Ctx; venueName?: string } = {},
) {
  const venue = await seedVenue(opts.venueName ? { name: opts.venueName } : {})
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  const ctx = opts.ctx ? opts.ctx(venue.id) : owner
  const result = await registerPayment(ctx, event.id, {
    idempotencyKey: randomUUID(),
    amount: '1000.00',
    method: 'CASH',
  })
  const doc = await prisma.issuedDocument.findFirstOrThrow({
    where: { paymentId: result.paymentId, kind: 'RECEIPT' },
  })
  return { venue, event, paymentId: result.paymentId, doc }
}

/** Trabajos `documents.render` en pg-boss (todos, o los de un documento por `singletonKey`). */
export function renderJobs(documentId?: string): Promise<number> {
  return withPgClient(async (c) => {
    const r = documentId
      ? await c.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pgboss.job WHERE name = 'documents.render' AND singleton_key = $1`,
          [documentId],
        )
      : await c.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pgboss.job WHERE name = 'documents.render'`,
        )
    return r.rows[0]?.n ?? 0
  })
}
