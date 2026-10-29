import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { reportsQueries } from '@/modules/reports/queries'
import { adjustCommission } from '@/usecases/adjust-commission'
import { openDocument } from '@/usecases/document-access'
import { registerExpense } from '@/usecases/register-expense'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import { assign, messagesOf, scheduleIn, seedCustomer } from '../helpers/appointments-seed'
import { seedPaidReceipt } from '../helpers/documents-seed'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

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

const sys = systemCtx(RENDER_ACTOR)

const salonExpense = {
  idempotencyKey: '00000000-0000-4000-8000-0000000000b2',
  amount: '100',
  category: 'MAINTENANCE' as const,
  method: 'CASH' as const,
  concept: 'Foco',
}

async function registerSalonExpense() {
  const venue = await seedVenue()
  return registerExpense(adminOf(venue.id), { ...salonExpense, venueId: venue.id })
}

async function readyReceipt() {
  const seeded = await seedPaidReceipt()
  await renderDocument(sys, seeded.doc.id)
  const doc = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: seeded.doc.id } })
  return { ...seeded, doc, file: path.join(env.FILES_DIR, doc.pdfPath!) }
}

async function bookVisit() {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  const customer = await seedCustomer()
  return scheduleIn(sellerOf(venue.id), {
    customerId: customer.id,
    minutes: 180,
    venueId: venue.id,
  })
}

describe('puertas de plan', () => {
  beforeEach(async () => {
    active.name = 'max'
    await resetScheduling()
  })

  it.each(['starter', 'plus'] as const)(
    '%s rechaza un gasto de salón y no inserta',
    async (name) => {
      active.name = name
      await expect(registerSalonExpense()).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Tu plan no incluye gastos',
      })
      expect(await prisma.expense.count()).toBe(0)
    },
  )

  it('max inserta el gasto de salón', async () => {
    active.name = 'max'
    await registerSalonExpense()
    expect(await prisma.expense.count()).toBe(1)
  })

  it.each(['starter', 'plus'] as const)(
    '%s rechaza un ajuste de comisión y no inserta',
    async (name) => {
      active.name = name
      const venue = await seedVenue()
      const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
      await expect(
        adjustCommission(adminOf(venue.id), event.id, {
          idempotencyKey: randomUUID(),
          beneficiaryUserId: 'u-seller',
          amount: '-100',
          reason: 'No debería pasar',
        }),
      ).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'Tu plan no incluye comisiones',
      })
      expect(await prisma.commissionEntry.count()).toBe(0)
    },
  )

  it('starter no descarga un documento', async () => {
    const { doc } = await readyReceipt()
    active.name = 'starter'
    await expect(openDocument(owner, doc.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye documentos',
    })
  })

  it('max descarga sin fallo de plan', async () => {
    active.name = 'max'
    const { doc } = await readyReceipt()
    await expect(openDocument(owner, doc.id)).resolves.toMatchObject({ kind: 'file' })
  })

  it('starter no agenda una cita', async () => {
    active.name = 'starter'
    await expect(bookVisit()).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye citas',
    })
    expect(await prisma.appointment.count()).toBe(0)
  })

  it('plus agenda la cita sin avisos', async () => {
    active.name = 'plus'
    const { appointmentId } = await bookVisit()
    expect(await prisma.appointment.count()).toBe(1)
    expect(await messagesOf(appointmentId)).toHaveLength(0)
  })

  it('max agenda la cita y deja avisos', async () => {
    active.name = 'max'
    const { appointmentId } = await bookVisit()
    expect(await prisma.appointment.count()).toBe(1)
    expect(await messagesOf(appointmentId)).not.toHaveLength(0)
  })

  it('plus lee movimientos de caja y sigue sin el reporte de pendiente', async () => {
    active.name = 'plus'
    const venue = await seedVenue()
    const range = { from: new Date('2026-10-01T07:00:00Z'), to: new Date('2026-11-01T07:00:00Z') }
    await expect(reportsQueries.movements(owner, { ...range, venueId: venue.id })).resolves.toEqual([])
    await expect(reportsQueries.daily(owner, range)).resolves.toEqual([])
    await expect(
      reportsQueries.pendingCollection(owner, {
        today: '2026-10-28',
        timeZone: 'America/Tijuana',
        venueId: venue.id,
      }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye reportes',
    })
  })

  it('plus cancela un aviso pendiente nacido en Max con PLAN', async () => {
    active.name = 'max'
    const { appointmentId } = await bookVisit()
    const pending = (await messagesOf(appointmentId))[0]!
    expect(pending.status).toBe('PENDING')
    active.name = 'plus'
    expect(await sendReminder(systemCtx(REMINDER_ACTOR), pending.id, { finalAttempt: false })).toBe(
      'cancelled',
    )
    expect(await prisma.outboundMessage.findUniqueOrThrow({ where: { id: pending.id } })).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'PLAN',
    })
  })
})
