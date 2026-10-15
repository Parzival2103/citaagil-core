import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { computePeriod } from '@/lib/time'
import { adminBlock, removeAdminBlock } from '@/usecases/admin-block'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })

async function blockRow(occupancyId: string) {
  const rows = await prisma.$queryRaw<
    { kind: string; reason: string | null; created_by_id: string | null; start: Date; end: Date }[]
  >`
    SELECT kind::text AS kind, reason, created_by_id, lower(period) AS start, upper(period) AS "end"
    FROM occupancies WHERE id = ${occupancyId}`
  return rows[0] ?? null
}

function blockAudit(occupancyId: string) {
  return prisma.auditLog.findMany({
    where: { entity: 'Occupancy', entityId: occupancyId },
    orderBy: [{ at: 'asc' }, { id: 'asc' }],
  })
}

describe('adminBlock / removeAdminBlock', () => {
  beforeEach(resetScheduling)

  it('P/A bloquean el día completo, sin buffers del salón, con zona congelada y auditoría', async () => {
    const venue = await seedVenue({ bufferBeforeMin: 60, bufferAfterMin: 60 })
    const { occupancyId } = await adminBlock(adminOf(venue.id), {
      venueId: venue.id,
      date: '2030-03-16',
      reason: 'Fumigación',
    })
    const row = await blockRow(occupancyId)
    expect(row).toMatchObject({
      kind: 'ADMIN_BLOCK',
      reason: 'Fumigación',
      created_by_id: 'u-admin',
    })
    expect({ start: row!.start, end: row!.end }).toEqual(
      computePeriod({
        mode: 'FULL_DAY',
        eventDate: '2030-03-16',
        timeZone: TZ,
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
      }),
    )
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.timeZoneLockedAt).not.toBeNull()
    expect((await blockAudit(occupancyId)).map((a) => [a.action, a.reason])).toEqual([
      ['venue.block', 'Fumigación'],
    ])
  })

  it('TIME_RANGE pide hora de inicio y fin; SHIFTS no se admite', async () => {
    const range = await seedVenue({ name: 'Terraza', occupancyMode: 'TIME_RANGE' })
    const shifts = await seedVenue({ name: 'Patio', occupancyMode: 'SHIFTS' })
    await expect(
      adminBlock(owner, { venueId: range.id, date: '2030-03-16', reason: 'Evento privado' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'startLocal' })
    const { occupancyId } = await adminBlock(owner, {
      venueId: range.id,
      date: '2030-03-16',
      reason: 'Evento privado',
      startLocal: '22:00',
      endLocal: '02:00',
      endsNextDay: true,
    })
    const row = await blockRow(occupancyId)
    expect({ start: row!.start, end: row!.end }).toEqual(
      computePeriod({
        mode: 'TIME_RANGE',
        eventDate: '2030-03-16',
        startLocal: '22:00',
        endLocal: '02:00',
        endsNextDay: true,
        timeZone: TZ,
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
      }),
    )
    await expect(
      adminBlock(owner, { venueId: shifts.id, date: '2030-03-16', reason: 'Evento privado' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('permisos y validación: V → Forbidden; A fuera de alcance → Forbidden; motivo corto → VALIDATION', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    await expect(
      adminBlock(sellerOf(a.id), { venueId: a.id, date: '2030-03-16', reason: 'Fumigación' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      adminBlock(adminOf(a.id), { venueId: b.id, date: '2030-03-16', reason: 'Fumigación' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      adminBlock(owner, { venueId: a.id, date: '2030-03-16', reason: 'x' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'reason' })
  })

  it('CA-2: un bloqueo choca con un HOLD y un HOLD choca con un bloqueo', async () => {
    const venue = await seedVenue({ name: 'Salón Real' })
    const held = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, held.id, key())
    const error = await adminBlock(owner, {
      venueId: venue.id,
      date: '2030-03-16',
      reason: 'Fumigación',
    }).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'OCCUPANCY_CONFLICT' })
    expect((error as Error).message).toBe(
      'Salón Real ya está ocupado el sábado 16 de marzo de 2030',
    )

    await adminBlock(owner, { venueId: venue.id, date: '2030-03-17', reason: 'Fumigación' })
    const late = await seedEvent(venue.id, { eventDate: '2030-03-17' })
    await expect(holdEvent(owner, late.id, key())).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
  })

  it('removeAdminBlock libera la fecha y audita; no toca ocupaciones de evento', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const { occupancyId } = await adminBlock(owner, {
      venueId: a.id,
      date: '2030-03-16',
      reason: 'Fumigación',
    })
    await expect(removeAdminBlock(sellerOf(a.id), occupancyId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(removeAdminBlock(adminOf(b.id), occupancyId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await removeAdminBlock(adminOf(a.id), occupancyId)
    expect(await blockRow(occupancyId)).toBeNull()
    expect((await blockAudit(occupancyId)).map((r) => r.action)).toEqual([
      'venue.block',
      'venue.unblock',
    ])

    const event = await seedEvent(a.id, { eventDate: '2030-03-16' })
    await holdEvent(owner, event.id, key())
    const [eventOccupancy] = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM occupancies WHERE event_id = ${event.id}`
    await expect(removeAdminBlock(owner, eventOccupancy!.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })
})
