import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { testDatabaseUrl } from '../helpers/db'
import { auditOf, owner, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

async function draftWithPackage() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id)
  const pkg = await prisma.package.create({ data: { name: 'Paquete boda', price: 1_000_000n } })
  return { event, pkg }
}

describe('líneas idempotentes (I-11, §5.5)', () => {
  beforeEach(resetScheduling)

  it('agregar con la misma clave y datos → una línea y la misma respuesta; datos distintos → IDEMPOTENCY_MISMATCH', async () => {
    const { event, pkg } = await draftWithPackage()
    const idempotencyKey = randomUUID()
    const line = { kind: 'PACKAGE' as const, sourceId: pkg.id, quantity: 1 }
    const first = await quoteEventLine(owner, event.id, line, { idempotencyKey })
    expect(await quoteEventLine(owner, event.id, line, { idempotencyKey })).toEqual(first)
    expect(await prisma.eventLine.count({ where: { eventId: event.id, removedAt: null } })).toBe(1)
    await expect(
      quoteEventLine(owner, event.id, { ...line, quantity: 2 }, { idempotencyKey }),
    ).rejects.toMatchObject({
      code: 'IDEMPOTENCY_MISMATCH',
    })
    expect((await auditOf(event.id)).filter((a) => a.action === 'event.addLine')).toHaveLength(1)
  })

  it('quitar con la misma clave repite el éxito; sin clave, el segundo intento no encuentra la línea', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'QUOTED' })
    const line = await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 500_000n,
        amount: 500_000n,
      },
    })
    const idempotencyKey = randomUUID()
    const first = await removeEventLine(owner, event.id, line.id, { idempotencyKey })
    expect(first).toEqual({ lineId: line.id })
    expect(await removeEventLine(owner, event.id, line.id, { idempotencyKey })).toEqual(first)
    expect((await auditOf(event.id)).filter((a) => a.action === 'event.removeLine')).toHaveLength(1)
    await expect(removeEventLine(owner, event.id, line.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('una clave que no es UUID se rechaza sin efectos', async () => {
    const { event, pkg } = await draftWithPackage()
    await expect(
      quoteEventLine(
        owner,
        event.id,
        { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 },
        { idempotencyKey: '' },
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'idempotencyKey' })
    expect(await prisma.eventLine.count()).toBe(0)
  })
})

describe('precio de catálogo bajo candado (I-06, D-20)', () => {
  beforeEach(resetScheduling)

  it('un cambio de precio en curso se espera y la línea toma el precio vigente al confirmar', async () => {
    const { event, pkg } = await draftWithPackage()
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('UPDATE packages SET price = 1200000 WHERE id = $1', [pkg.id])
      const pending = quoteEventLine(owner, event.id, {
        kind: 'PACKAGE',
        sourceId: pkg.id,
        quantity: 1,
      })
      await waitForLockWait(observer, 1)
      await holder.query('COMMIT')
      const { lineId } = await pending
      expect((await prisma.eventLine.findUniqueOrThrow({ where: { id: lineId } })).amount).toBe(
        1_200_000n,
      )
    } finally {
      await holder.end()
      await observer.end()
    }
  })

  it('un paquete archivado no se cotiza', async () => {
    const { event, pkg } = await draftWithPackage()
    await prisma.package.update({ where: { id: pkg.id }, data: { archivedAt: new Date() } })
    await expect(
      quoteEventLine(owner, event.id, { kind: 'PACKAGE', sourceId: pkg.id, quantity: 1 }),
    ).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })
})
