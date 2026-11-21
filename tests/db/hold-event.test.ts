import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { computePeriod, localToInstant } from '@/lib/time'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { periodFor } from '@/modules/scheduling/period'
import { schedulingService } from '@/modules/scheduling/service'
import { settingsService } from '@/modules/settings/service'
import { holdEvent } from '@/usecases/hold-event'
import { testDatabaseUrl } from '../helpers/db'
import {
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const key = () => ({ idempotencyKey: randomUUID() })
const oneSecondAgo = () => new Date(Date.now() - 1_000)
const inOneHour = () => new Date(Date.now() + 3_600_000)
const fullDay = (date: string) => ({
  date,
  startLocal: null,
  endLocal: null,
  endsNextDay: false,
  timeZone: TZ,
})

describe('holdEvent', () => {
  beforeEach(resetScheduling)

  it('FULL_DAY con montaje y limpieza: HOLD, vence en now + holdHours, ocupación = día local exacto y zona congelada (D-23, CA-14)', async () => {
    const venue = await seedVenue({ bufferBeforeMin: 60, bufferAfterMin: 30 })
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    const before = Date.now()
    const result = await holdEvent(sellerOf(venue.id), event.id, key())
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('HOLD')
    expect(after.timeZone).toBe(TZ)
    const expires = after.holdExpiresAt!.getTime()
    expect(expires).toBeGreaterThanOrEqual(before + 48 * 3_600_000)
    expect(expires).toBeLessThanOrEqual(Date.now() + 48 * 3_600_000)
    const expected = computePeriod({
      mode: 'FULL_DAY',
      eventDate: '2030-03-16',
      timeZone: TZ,
      bufferBeforeMin: 60,
      bufferAfterMin: 30,
    })
    expect(expected).toEqual({
      start: localToInstant('2030-03-16', '00:00', TZ),
      end: localToInstant('2030-03-17', '00:00', TZ),
    })
    expect(await occupancyOf(event.id)).toEqual({ venueId: venue.id, ...expected })
    expect(result).toEqual({
      eventId: event.id,
      holdExpiresAt: after.holdExpiresAt!.toISOString(),
      start: expected.start.toISOString(),
      end: expected.end.toISOString(),
      payment: null,
    })
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.timeZoneLockedAt).not.toBeNull()
    await expect(
      settingsService.updateCompany(owner, { timeZone: 'America/Mexico_City' }),
    ).rejects.toMatchObject({ code: 'TIMEZONE_LOCKED' })
    expect((await auditOf(event.id)).map((a) => a.action)).toEqual(['event.hold'])
  })

  it('FULL_DAY con montaje y limpieza: dos días seguidos se apartan sin chocar (CA-2, CAL-RN-09)', async () => {
    const venue = await seedVenue({ bufferBeforeMin: 120, bufferAfterMin: 120 })
    const e1 = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    const e2 = await seedEvent(venue.id, { eventDate: '2030-03-17' })
    await holdEvent(owner, e1.id, key())
    await holdEvent(owner, e2.id, key())
    const o1 = await occupancyOf(e1.id)
    const o2 = await occupancyOf(e2.id)
    expect(o1!.end.getTime()).toBe(o2!.start.getTime())
    const e3 = await seedEvent(venue.id, { eventDate: '2030-03-17' })
    await expect(holdEvent(owner, e3.id, key())).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
  })

  it('TIME_RANGE pide hora de inicio y fin y admite cruzar la medianoche', async () => {
    const venue = await seedVenue({ occupancyMode: 'TIME_RANGE' })
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'startLocal',
    })
    await holdEvent(owner, event.id, {
      ...key(),
      startLocal: '20:00',
      endLocal: '02:00',
      endsNextDay: true,
    })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect([after.startLocal, after.endLocal, after.endsNextDay]).toEqual(['20:00', '02:00', true])
    expect(await occupancyOf(event.id)).toEqual({
      venueId: venue.id,
      ...computePeriod({
        mode: 'TIME_RANGE',
        eventDate: '2030-03-16',
        startLocal: '20:00',
        endLocal: '02:00',
        endsNextDay: true,
        timeZone: TZ,
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
      }),
    })
  })

  it('SHIFTS no se puede apartar en V2', async () => {
    const venue = await seedVenue({ occupancyMode: 'SHIFTS' })
    const event = await seedEvent(venue.id)
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await occupancyOf(event.id)).toBeNull()
  })

  it('permisos: V fuera de alcance → Forbidden; actor de sistema → Forbidden (CA-23)', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await seedEvent(a.id)
    await expect(holdEvent(sellerOf(b.id), event.id, key())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      holdEvent(systemCtx('worker:holds.expire'), event.id, key()),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('solo desde DRAFT, QUOTED o EXPIRED', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({
      code: 'STATE_CHANGED',
    })
  })

  it('CA-2: adyacentes no chocan; con buffer sí, con salón y fecha en el mensaje', async () => {
    const plain = await seedVenue({ name: 'Terraza', occupancyMode: 'TIME_RANGE' })
    const e1 = await seedEvent(plain.id)
    const e2 = await seedEvent(plain.id)
    await holdEvent(owner, e1.id, { ...key(), startLocal: '10:00', endLocal: '14:00' })
    await holdEvent(owner, e2.id, { ...key(), startLocal: '14:00', endLocal: '18:00' })

    const buffered = await seedVenue({
      name: 'Salón Real',
      occupancyMode: 'TIME_RANGE',
      bufferAfterMin: 30,
    })
    const e3 = await seedEvent(buffered.id)
    const e4 = await seedEvent(buffered.id)
    await holdEvent(owner, e3.id, { ...key(), startLocal: '10:00', endLocal: '14:00' })
    const error = await holdEvent(owner, e4.id, {
      ...key(),
      startLocal: '14:00',
      endLocal: '18:00',
    }).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'OCCUPANCY_CONFLICT' })
    expect((error as Error).message).toBe(
      'Salón Real ya está ocupado el sábado 16 de marzo de 2030',
    )
    expect((await prisma.event.findUniqueOrThrow({ where: { id: e4.id } })).status).toBe('DRAFT')
  })

  it('CA-2: un bloqueo administrativo impide el apartado', async () => {
    const venue = await seedVenue()
    await withTx((tx) =>
      schedulingService.insertAdminBlock(tx, {
        venueId: venue.id,
        period: periodFor(venue, fullDay('2030-03-16')),
        reason: 'Fumigación',
        createdById: 'u-owner',
        label: { venueName: venue.name, date: '2030-03-16' },
      }),
    )
    const event = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
  })

  for (const ending of ['COMMIT', 'ROLLBACK'] as const) {
    it(`CA-2 con dos conexiones: A ${ending} → B ${ending === 'COMMIT' ? 'recibe ConflictError' : 'commitea'}`, async () => {
      const venue = await seedVenue({ name: 'Salón Real' })
      const e1 = await seedEvent(venue.id)
      const e2 = await seedEvent(venue.id)
      const period = periodFor(venue, fullDay('2030-03-16'))
      const a = new pg.Client({ connectionString: testDatabaseUrl })
      const observer = new pg.Client({ connectionString: testDatabaseUrl })
      await a.connect()
      await observer.connect()
      try {
        // A: apartado de e1 en curso, sin commit.
        await a.query('BEGIN')
        await a.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [e1.id])
        await a.query(
          `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
           VALUES (gen_random_uuid()::text, $1, tstzrange($2::timestamptz, $3::timestamptz, '[)'), 'EVENT', $4, now())`,
          [venue.id, period.start.toISOString(), period.end.toISOString(), e1.id],
        )
        await a.query(
          `UPDATE events SET status = 'HOLD',
             hold_expires_at = (now() + interval '48 hours') AT TIME ZONE 'UTC'
           WHERE id = $1`,
          [e1.id],
        )
        // B: holdEvent real sobre e2; su INSERT espera la decisión de A en la exclusión.
        const b = holdEvent(owner, e2.id, key()).then(
          () => 'ok' as const,
          (e: unknown) => e,
        )
        await waitForLockWait(observer, 1)
        await a.query(ending)
        const outcome = await b
        if (ending === 'COMMIT') {
          expect(outcome).toMatchObject({ code: 'OCCUPANCY_CONFLICT' })
          expect((outcome as Error).message).toContain('Salón Real')
          expect((await prisma.event.findUniqueOrThrow({ where: { id: e2.id } })).status).toBe(
            'DRAFT',
          )
        } else {
          expect(outcome).toBe('ok')
          expect((await prisma.event.findUniqueOrThrow({ where: { id: e2.id } })).status).toBe(
            'HOLD',
          )
        }
        expect(await prisma.$queryRaw`SELECT count(*)::int AS n FROM occupancies`).toEqual([
          { n: 1 },
        ])
      } finally {
        await a.end()
        await observer.end()
      }
    })
  }

  it('CA-3: un apartado vencido se expira en línea y el nuevo commitea; el cron después no hace nada', async () => {
    const venue = await seedVenue()
    const old = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: oneSecondAgo(),
    })
    const fresh = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await holdEvent(sellerOf(venue.id), fresh.id, key())
    const oldAfter = await prisma.event.findUniqueOrThrow({ where: { id: old.id } })
    expect(oldAfter.status).toBe('EXPIRED')
    expect(oldAfter.expiredAt).not.toBeNull()
    expect(await occupancyOf(old.id)).toBeNull()
    expect((await prisma.event.findUniqueOrThrow({ where: { id: fresh.id } })).status).toBe('HOLD')
    expect((await auditOf(old.id)).map((a) => [a.action, a.actorLabel])).toEqual([
      ['event.expire', 'inline:event.hold (user:u-seller)'],
    ])
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
  })

  it('un apartado vigente no se expira en línea: ConflictError y sigue HOLD', async () => {
    const venue = await seedVenue()
    const live = await seedHeldEvent(venue.id, {
      eventDate: '2030-03-16',
      holdExpiresAt: inOneHour(),
    })
    const fresh = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await expect(holdEvent(owner, fresh.id, key())).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: live.id } })).status).toBe('HOLD')
  })

  it('CA-3: re-apartar desde EXPIRED crea ocupación nueva y conserva expiredAt', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    await runHoldsExpire()
    const expired = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(expired.status).toBe('EXPIRED')
    await holdEvent(owner, event.id, key())
    const again = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(again.status).toBe('HOLD')
    expect(again.expiredAt).toEqual(expired.expiredAt)
    expect(await occupancyOf(event.id)).not.toBeNull()
    expect((await auditOf(event.id)).map((a) => a.action)).toEqual(['event.expire', 'event.hold'])
  })

  it('idempotencia: misma clave y payload → un efecto y la misma respuesta; payload distinto → IDEMPOTENCY_MISMATCH', async () => {
    const venue = await seedVenue({ occupancyMode: 'TIME_RANGE' })
    const event = await seedEvent(venue.id)
    const input = { ...key(), startLocal: '18:00', endLocal: '23:00' }
    const first = await holdEvent(owner, event.id, input)
    const second = await holdEvent(owner, event.id, input)
    expect(second).toEqual(first)
    expect((await auditOf(event.id)).filter((a) => a.action === 'event.hold')).toHaveLength(1)
    expect(await prisma.$queryRaw`SELECT count(*)::int AS n FROM occupancies`).toEqual([{ n: 1 }])
    await expect(holdEvent(owner, event.id, { ...input, endLocal: '23:30' })).rejects.toMatchObject(
      { code: 'IDEMPOTENCY_MISMATCH' },
    )
  })

  it('un evento con fecha en un día pasado no se aparta: rechaza y no deja ocupación (Hallazgo 22)', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { eventDate: '2020-01-01' })
    await expect(holdEvent(owner, event.id, key())).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'date',
      message: 'Elige hoy o un día posterior',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('DRAFT')
    expect(await occupancyOf(event.id)).toBeNull()
  })
})
