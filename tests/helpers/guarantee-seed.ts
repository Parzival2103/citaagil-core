import { randomUUID } from 'node:crypto'
import pg from 'pg'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { receiveGuarantee } from '@/usecases/receive-guarantee'
import { testDatabaseUrl } from './db'
import { stageTestProof } from './proofs-seed'
import { seedHeldEvent, seedVenue } from './scheduling-seed'
import { waitForLockWait } from './sync'

export const inOneHour = () => new Date(Date.now() + 3_600_000)

/** HOLD en un salón FULL_DAY, vendedora u-seller a 1000 bps y 30 % de anticipo. */
export async function guaranteeEvent(opts: { contracted?: bigint; holdExpiresAt?: Date } = {}) {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: opts.holdExpiresAt ?? inOneHour() })
  await prisma.venue.update({
    where: { id: venue.id },
    data: { depositRuleType: 'PERCENT', depositRuleValue: 3000n },
  })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  const amount = opts.contracted ?? 1_500_000n
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: amount, amount },
  })
  return { venue, event }
}

/** Recibe por el camino real; una transferencia sube su comprobante. */
export async function receive(
  ctx: Ctx,
  eventId: string,
  data: { amount?: string; method?: 'CASH' | 'TRANSFER' | 'OTHER'; paidOn?: string } = {},
) {
  const method = data.method ?? 'CASH'
  const proofId = method === 'CASH' ? undefined : (await stageTestProof(ctx)).proofId
  return receiveGuarantee(ctx, eventId, {
    idempotencyKey: randomUUID(),
    amount: data.amount ?? '1000',
    method,
    paidOn: data.paidOn,
    proofId,
  })
}

/** Toma el candado del evento en otra conexión, suelta las dos operaciones y las deja competir. */
export async function race<A, B>(
  eventId: string,
  first: () => Promise<A>,
  second: () => Promise<B>,
): Promise<{ a: A | unknown; b: B | unknown }> {
  const holder = new pg.Client({ connectionString: testDatabaseUrl })
  const observer = new pg.Client({ connectionString: testDatabaseUrl })
  await holder.connect()
  await observer.connect()
  try {
    await holder.query('BEGIN')
    await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId])
    const a = first().catch((e: unknown) => e)
    await waitForLockWait(observer, 1)
    const b = second().catch((e: unknown) => e)
    await waitForLockWait(observer, 2)
    await holder.query('COMMIT')
    return { a: await a, b: await b }
  } finally {
    await holder.end()
    await observer.end()
  }
}
