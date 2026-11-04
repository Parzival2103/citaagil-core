/**
 * Capa de historial: meses pasados relativos a hoy, escritos **directo** con Prisma/SQL.
 *
 * Los casos de uso rechazan registrar movimientos en días pasados (Hallazgo 22), así que el
 * historial no pasa por ellos. La capa viva (`live.ts`) sí usa casos de uso.
 *
 * Ocupaciones: se insertan con SQL porque la columna es `tstzrange` y tiene exclusión GiST. Aquí se
 * evita solapar dos eventos del mismo salón el mismo día antes de tocar la base.
 */
import { randomUUID } from 'node:crypto'
import type { ExpenseCategory } from '@/generated/prisma/enums'
import { applyBps } from '@/lib/money'
import { prisma } from '@/lib/db'
import { addLocalDays, instantToLocal, localToInstant, startOfLocalDay } from '@/lib/time'
import { periodFor } from '@/modules/scheduling/period'
import type { SeedBase } from './base'
import {
  buildHistoryMonths,
  eventsPerMonth,
  paymentSchedule,
  pickEventDateInMonth,
} from './calendar'
import { EXPENSE_CONCEPTS, mxPhone, personName } from './names'
import { createRng, type Rng } from './rng'

/** Si una corrida `metrics` se pasa de ~3 min en una máquina típica, bajar a 0.5 y volver a medir. */
const DENSITY_SCALE = 1

const EVENT_TYPES = [
  'Boda',
  'XV años',
  'Cumpleaños',
  'Graduación',
  'Aniversario',
  'Evento corporativo',
  'Baby shower',
  'Bautizo',
] as const

export type SeedHistoryResult = {
  events: number
  payments: number
  expenses: number
  /** Eventos que no se insertaron porque no quedó un día libre en ningún salón. */
  skipped: number
}

type PlannedKind = 'paid' | 'cancelled' | 'partial' | 'quoted'

function plannedKind(rng: Rng): PlannedKind {
  const roll = rng.next()
  if (roll < 0.7) return 'paid'
  if (roll < 0.8) return 'cancelled'
  if (roll < 0.95) return 'partial'
  return 'quoted'
}

const conceptCategory = (concept: string): ExpenseCategory => {
  if (/luz|agua|internet/i.test(concept)) return 'UTILITIES'
  if (/limpieza|cloro|quím|fumig|baño|jardín|aire/i.test(concept)) return 'MAINTENANCE'
  if (/silla|mantel|vajilla|carpa|hielo|insumo|cocina/i.test(concept)) return 'SUPPLIES'
  if (/publicidad|redes/i.test(concept)) return 'ADVERTISING'
  if (/mesero|uniforme|personal/i.test(concept)) return 'STAFF'
  if (/renta/i.test(concept)) return 'RENT'
  return 'OTHER'
}

/** `today` es un instante; se convierte a la fecha local de la empresa. */
export async function seedHistory(opts: {
  base: SeedBase
  monthsBack: number
  seed: number
  today: Date
  scale?: number
}): Promise<SeedHistoryResult> {
  const { base } = opts
  const tz = base.timeZone
  const scale = opts.scale ?? DENSITY_SCALE
  const todayLocalDate = instantToLocal(opts.today, tz).date
  const rng = createRng(opts.seed)

  const venues = await prisma.venue.findMany({
    where: { id: { in: [base.venues.jardinId, base.venues.terrazaId] } },
  })
  const jardin = venues.find((v) => v.id === base.venues.jardinId)
  const terraza = venues.find((v) => v.id === base.venues.terrazaId)
  if (!jardin || !terraza) throw new Error('Faltan los salones de la capa base')

  const sellerIds = base.sellers
    .map((s) => (s.actor.kind === 'user' ? s.actor.id : null))
    .filter((id): id is string => id !== null)
  if (sellerIds.length === 0) throw new Error('La capa base no tiene vendedores')
  const sellerRows = await prisma.user.findMany({
    where: { id: { in: sellerIds } },
    select: { id: true, defaultCommissionBps: true },
  })
  const rateOf = new Map(sellerRows.map((s) => [s.id, s.defaultCommissionBps]))
  const byId = (index: number) => sellerIds[index % sellerIds.length]!
  const expenseById = base.owner.actor.kind === 'user' ? base.owner.actor.id : sellerIds[0]!

  const usedPhones = new Set(
    (await prisma.customer.findMany({ select: { phone: true } })).map((c) => c.phone),
  )
  /** `${venueId}|${date}` de las ocupaciones que ya existen o se acaban de insertar. */
  const taken = new Set<string>()

  let events = 0
  let payments = 0
  let expenses = 0
  let skipped = 0

  const months = buildHistoryMonths({
    todayLocalDate,
    monthsBack: opts.monthsBack,
    timeZone: tz,
  })

  for (const month of months) {
    const raw = eventsPerMonth(month.band, rng, scale)
    // El mes en curso solo tiene los días ya vividos y dos salones: más eventos que eso no caben
    // sin solaparse. Así la corrida del día 1 no se llena de avisos de «día libre».
    const isCurrentMonth = month.yearMonth === todayLocalDate.slice(0, 7)
    const daysSoFar = Number(todayLocalDate.slice(8, 10))
    const count = isCurrentMonth ? Math.min(raw, 2 * daysSoFar) : raw
    for (let i = 0; i < count; i += 1) {
      const kind = plannedKind(rng)
      const status = kind === 'quoted' ? 'QUOTED' : kind === 'cancelled' ? 'CANCELLED' : 'COMPLETED'
      const occupies = status === 'COMPLETED'

      let venue = rng.next() < 0.5 ? jardin : terraza
      let eventDate = pickEventDateInMonth(month.yearMonth, rng, todayLocalDate)

      if (occupies) {
        let found = false
        for (let attempt = 0; attempt < 12; attempt += 1) {
          if (!taken.has(`${venue.id}|${eventDate}`)) {
            found = true
            break
          }
          // Alterna de salón cada 4 intentos para no atorarse en una temporada llena.
          if (attempt === 4) venue = venue.id === jardin.id ? terraza : jardin
          eventDate = pickEventDateInMonth(month.yearMonth, rng, todayLocalDate)
        }
        if (!found) {
          skipped += 1
          continue
        }
      }

      const sellerId = byId(events + i)
      const rateBps = rateOf.get(sellerId) ?? 1000
      const createdDate = addLocalDays(eventDate, -rng.int(15, 60))
      const createdAt = localToInstant(createdDate, '12:00', tz)
      const customer = await prisma.customer.create({
        data: {
          name: personName(rng),
          phone: mxPhone(rng, usedPhones),
          createdAt,
          updatedAt: createdAt,
        },
      })
      usedPhones.add(customer.phone)

      const contractedCents = BigInt(rng.int(4_000, 25_000)) * 100n
      const timeRange = venue.occupancyMode === 'TIME_RANGE'
      const startLocal = timeRange ? '14:00' : null
      const endLocal = timeRange ? '22:00' : null

      const event = await prisma.event.create({
        data: {
          customerId: customer.id,
          venueId: venue.id,
          sellerId,
          commissionRateBps: rateBps,
          status,
          eventDate,
          startLocal,
          endLocal,
          timeZone: tz,
          attendees: rng.int(40, 220),
          type: rng.pick(EVENT_TYPES),
          notes: null,
          createdAt,
          completedAt:
            status === 'COMPLETED' ? startOfLocalDay(addLocalDays(eventDate, 1), tz) : null,
          cancelledAt: status === 'CANCELLED' ? createdAt : null,
          cancelReason: status === 'CANCELLED' ? 'El cliente canceló la fecha' : null,
        },
      })
      await prisma.eventLine.create({
        data: {
          eventId: event.id,
          kind: 'BASE',
          description: `Renta de ${venue.name.toLowerCase()} para el evento`,
          quantity: 1,
          unitAmount: contractedCents,
          amount: contractedCents,
          createdAt,
        },
      })
      events += 1

      if (occupies) {
        taken.add(`${venue.id}|${eventDate}`)
        const period = periodFor(
          {
            occupancyMode: venue.occupancyMode,
            bufferBeforeMin: venue.bufferBeforeMin,
            bufferAfterMin: venue.bufferAfterMin,
          },
          {
            date: eventDate,
            startLocal,
            endLocal,
            endsNextDay: false,
            timeZone: tz,
          },
        )
        await prisma.$executeRaw`
          INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_by_id, created_at)
          VALUES (${randomUUID()}, ${venue.id},
            tstzrange(${period.start.toISOString()}::timestamptz, ${period.end.toISOString()}::timestamptz, '[)'),
            'EVENT', ${event.id}, ${null}, ${createdAt})`
      }

      if (status === 'COMPLETED') {
        const collected =
          kind === 'paid' ? contractedCents : (contractedCents * BigInt(rng.int(20, 60))) / 100n
        if (collected > 0n) {
          const parts = paymentSchedule({
            createdLocal: createdDate,
            eventDate,
            totalCents: collected,
            rng,
          })
          let consumedBase = 0n
          for (const part of parts) {
            const paidAt = localToInstant(part.paidAtLocal, '12:00', tz)
            const payment = await prisma.payment.create({
              data: {
                eventId: event.id,
                amount: part.amountCents,
                method: 'CASH',
                paidAt,
                recordedAt: paidAt,
                reference: null,
                note: 'Abono en efectivo',
                registeredById: sellerId,
                status: 'POSTED',
              },
            })
            payments += 1
            const available = contractedCents - consumedBase
            const baseAmount =
              available <= 0n ? 0n : part.amountCents < available ? part.amountCents : available
            consumedBase += baseAmount
            await prisma.commissionEntry.create({
              data: {
                eventId: event.id,
                beneficiaryUserId: sellerId,
                rateBps,
                kind: 'ACCRUAL',
                amount: applyBps(baseAmount, rateBps),
                baseAmount,
                sourceType: 'PAYMENT',
                sourceId: payment.id,
                createdAt: paidAt,
              },
            })
          }
        }
      }

      if (status === 'COMPLETED') {
        const eventExpenses = rng.int(0, 2)
        for (let e = 0; e < eventExpenses; e += 1) {
          const spentAt = localToInstant(eventDate, '12:00', tz)
          await prisma.expense.create({
            data: {
              amount: BigInt(rng.int(300, 2_500)) * 100n,
              category: 'EVENT_SUPPLIERS',
              method: 'CASH',
              spentAt,
              recordedAt: spentAt,
              venueId: venue.id,
              eventId: event.id,
              concept: rng.pick(EXPENSE_CONCEPTS),
              byId: expenseById,
              status: 'POSTED',
            },
          })
          expenses += 1
        }
      }
    }

    // Operación del mes: 3–6 gastos sin evento (limpieza, servicios, mantenimiento).
    const operating = rng.int(3, 6)
    for (let e = 0; e < operating; e += 1) {
      const spentDate = pickEventDateInMonth(month.yearMonth, rng, todayLocalDate)
      const spentAt = localToInstant(spentDate, '12:00', tz)
      const concept = rng.pick(EXPENSE_CONCEPTS)
      const venue = rng.next() < 0.5 ? jardin : terraza
      await prisma.expense.create({
        data: {
          amount: BigInt(rng.int(200, 5_000)) * 100n,
          category: conceptCategory(concept),
          method: rng.next() < 0.5 ? 'CASH' : 'TRANSFER',
          spentAt,
          recordedAt: spentAt,
          venueId: venue.id,
          concept,
          byId: expenseById,
          status: 'POSTED',
        },
      })
      expenses += 1
    }
  }

  if (skipped > 0) {
    console.warn(`Semilla: ${skipped} eventos del historial se saltaron por falta de día libre.`)
  }
  // El historial no pasa por `holdEvent`, que es quien fija la zona (D-23). Con ocupaciones ya
  // escritas, se bloquea como lo haría el primer apartado real.
  const occupied = await prisma.occupancy.count()
  if (occupied > 0) {
    await prisma.company.updateMany({
      where: { id: 1, timeZoneLockedAt: null },
      data: { timeZoneLockedAt: new Date() },
    })
  }
  return { events, payments, expenses, skipped }
}
