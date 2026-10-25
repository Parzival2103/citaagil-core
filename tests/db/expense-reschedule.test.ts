import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { registerExpense } from '@/usecases/register-expense'
import { rescheduleEvent } from '@/usecases/reschedule-event'
import { owner, resetScheduling, seedHeldEvent, seedVenue } from '../helpers/scheduling-seed'

describe('reprogramar un evento con gasto', () => {
  beforeEach(resetScheduling)

  it('el gasto publicado sigue al salón nuevo y un salón ajeno sigue en I-03', async () => {
    const origin = await seedVenue({ name: 'Origen' })
    const destination = await seedVenue({ name: 'Destino' })
    const event = await seedHeldEvent(origin.id, {
      holdExpiresAt: new Date('2030-04-01T00:00:00Z'),
    })
    const { expenseId } = await registerExpense(owner, {
      idempotencyKey: randomUUID(),
      amount: '250',
      category: 'EVENT_SUPPLIERS',
      method: 'CASH',
      concept: 'DJ de la boda',
      eventId: event.id,
    })

    await rescheduleEvent(owner, event.id, {
      idempotencyKey: randomUUID(),
      venueId: destination.id,
      eventDate: '2030-03-23',
    })

    const expense = await prisma.expense.findUniqueOrThrow({ where: { id: expenseId } })
    expect(expense.status).toBe('POSTED')
    expect(expense.venueId).toBe(destination.id)
    expect(expense.eventId).toBe(event.id)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).venueId).toBe(
      destination.id,
    )

    await expect(
      prisma.$executeRaw`UPDATE expenses SET venue_id = ${origin.id} WHERE id = ${expenseId}`,
    ).rejects.toThrow(/I-03/)
    expect((await prisma.expense.findUniqueOrThrow({ where: { id: expenseId } })).venueId).toBe(
      destination.id,
    )
  })
})
