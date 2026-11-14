import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { contracted } from '@/modules/payments/domain/balance'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { quoteEventLine } from '@/usecases/quote-event-line'
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import { truncateAll } from '../helpers/db'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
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

const inOneHour = () => new Date(Date.now() + 3_600_000)

/** Renta de $15,000: el anticipo de la empresa (30 %) son $4,500. */
async function heldWithPrice() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  return { venue, event }
}

function transfer(amount: string) {
  return { idempotencyKey: randomUUID(), amount, method: 'TRANSFER' as const }
}

describe('cuenta corta de Starter', () => {
  beforeEach(async () => {
    active.name = 'max'
    await truncateAll()
    await resetScheduling()
  })

  it('un abono por transferencia sin comprobante queda cobrado, sin recibo y sin confirmar', async () => {
    active.name = 'starter'
    const { event } = await heldWithPrice()
    const { paymentId } = await registerPayment(owner, event.id, transfer('4500.00'))
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { proof: true },
    })
    expect(payment.status).toBe('POSTED')
    expect(payment.proof).toBeNull()
    expect(await prisma.issuedDocument.count()).toBe(0)
    expect(await prisma.commissionEntry.count({ where: { kind: 'ACCRUAL' } })).toBe(1)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('el mismo abono en borrador se rechaza', async () => {
    active.name = 'starter'
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await expect(registerPayment(owner, event.id, transfer('4500.00'))).rejects.toMatchObject({
      code: 'PAYMENT_NOT_ALLOWED_IN_STATE',
    })
    expect(await prisma.payment.count()).toBe(0)
  })

  it('el propietario anula ese abono cobrado', async () => {
    active.name = 'starter'
    const { event } = await heldWithPrice()
    const { paymentId } = await registerPayment(owner, event.id, transfer('4500.00'))
    await reversePayment(owner, paymentId, {
      idempotencyKey: randomUUID(),
      reason: 'Se capturó dos veces',
    })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe(
      'REVERSED',
    )
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('Plus sigue exigiendo el comprobante de la transferencia', async () => {
    active.name = 'plus'
    const { event } = await heldWithPrice()
    await expect(registerPayment(owner, event.id, transfer('4500.00'))).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Adjunta el comprobante del abono',
      field: 'proofId',
    })
    expect(await prisma.payment.count()).toBe(0)
  })

  it('el vendedor fija un solo precio y no abre el catálogo', async () => {
    active.name = 'starter'
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    const seller = sellerOf(venue.id)
    await quoteEventLine(seller, event.id, {
      kind: 'BASE',
      description: 'Renta libre',
      unitAmount: '15000.00',
      quantity: 3,
    })
    const first = await prisma.eventLine.findMany({ where: { eventId: event.id, removedAt: null } })
    expect(first).toHaveLength(1)
    expect(first[0]).toMatchObject({
      kind: 'BASE',
      description: 'Precio del evento',
      quantity: 1,
      amount: 1_500_000n,
    })
    expect(contracted(first)).toBe(1_500_000n)
    const retiredId = first[0]!.id

    await expect(
      quoteEventLine(seller, event.id, { kind: 'PACKAGE', sourceId: 'no-existe', quantity: 1 }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Tu plan no incluye catálogo',
    })

    await quoteEventLine(seller, event.id, {
      kind: 'BASE',
      description: 'Otro texto',
      unitAmount: '8000.00',
      quantity: 2,
    })
    const activeLines = await prisma.eventLine.findMany({
      where: { eventId: event.id, removedAt: null },
    })
    expect(activeLines).toHaveLength(1)
    expect(activeLines[0]).toMatchObject({
      description: 'Precio del evento',
      quantity: 1,
      amount: 800_000n,
    })
    expect(contracted(activeLines)).toBe(800_000n)
    expect(await prisma.eventLine.count({ where: { eventId: event.id } })).toBe(2)
    const retired = await prisma.eventLine.findUniqueOrThrow({ where: { id: retiredId } })
    expect(retired.removedById).toBe('u-seller')
    const removal = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'event.removeLine', entity: 'Event', entityId: event.id },
    })
    expect(removal.before).toEqual({ lineId: retiredId, amount: '1500000' })
  })

  it('con abono cobrado el vendedor no cambia el precio y el propietario lo sustituye con motivo', async () => {
    active.name = 'starter'
    const { venue, event } = await heldWithPrice()
    await registerPayment(owner, event.id, transfer('100.00'))
    const seller = sellerOf(venue.id)
    const next = {
      kind: 'BASE' as const,
      description: 'Otro texto',
      unitAmount: '9000.00',
      quantity: 1,
    }

    await expect(quoteEventLine(seller, event.id, next)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Con un abono ya cobrado, solo un administrador cambia el precio.',
    })
    const stayed = await prisma.eventLine.findMany({
      where: { eventId: event.id, removedAt: null },
    })
    expect(stayed).toHaveLength(1)
    expect(stayed[0]?.amount).toBe(1_500_000n)

    await expect(quoteEventLine(owner, event.id, next)).rejects.toMatchObject({
      code: 'LINE_CHANGE_REASON_REQUIRED',
    })
    expect(await prisma.eventLine.count({ where: { eventId: event.id, removedAt: null } })).toBe(1)

    await quoteEventLine(owner, event.id, next, { reason: 'Ajuste del precio' })
    const activeLines = await prisma.eventLine.findMany({
      where: { eventId: event.id, removedAt: null },
    })
    expect(activeLines).toHaveLength(1)
    expect(activeLines[0]).toMatchObject({
      kind: 'BASE',
      description: 'Precio del evento',
      quantity: 1,
      amount: 900_000n,
    })
    expect(await prisma.eventLine.count({ where: { eventId: event.id } })).toBe(2)

    // Subir el precio no baja el contratado: no pide motivo (cambio aprobado por el usuario, 2026-11-14).
    await quoteEventLine(owner, event.id, { ...next, unitAmount: '12000.00' })
    const raised = await prisma.eventLine.findMany({
      where: { eventId: event.id, removedAt: null },
    })
    expect(raised).toHaveLength(1)
    expect(raised[0]?.amount).toBe(1_200_000n)
  })

  it('confirmar sin anticipo no emite documentos', async () => {
    active.name = 'starter'
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    await confirmWithoutDeposit(owner, event.id, { reason: 'Cliente de confianza' })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
    expect(await prisma.issuedDocument.count()).toBe(0)
  })
})
