import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { ALL_MODULES_ON } from '@/modules/appearance/schemas'
import { registerExpense } from '@/usecases/register-expense'
import { voidExpense } from '@/usecases/void-expense'
import { adminOf, owner, resetScheduling, seedEvent, seedHeldEvent, seedVenue } from '../helpers/scheduling-seed'

describe('registerExpense (evento)', { concurrent: false }, () => {
  beforeEach(resetScheduling)

  it('toma el salón del evento y rechaza un borrador', async () => {
    const venue = await seedVenue()
    const held = await seedHeldEvent(venue.id, { holdExpiresAt: new Date('2030-04-01T00:00:00Z') })
    const created = await registerExpense(adminOf(venue.id), {
      idempotencyKey: '00000000-0000-4000-8000-0000000000e1',
      amount: '2500',
      category: 'EVENT_SUPPLIERS',
      method: 'CASH',
      concept: 'DJ de la boda',
      eventId: held.id,
      venueId: 'salon-falso',
    })
    const row = await prisma.expense.findUniqueOrThrow({ where: { id: created.expenseId } })
    expect(row.venueId).toBe(venue.id)
    expect(row.eventId).toBe(held.id)

    const draft = await seedEvent(venue.id, { status: 'DRAFT' })
    await expect(
      registerExpense(adminOf(venue.id), {
        idempotencyKey: '00000000-0000-4000-8000-0000000000e2',
        amount: '10',
        category: 'OTHER',
        method: 'CASH',
        concept: 'No',
        eventId: draft.id,
      }),
    ).rejects.toMatchObject({ code: 'EXPENSE_NOT_ALLOWED_IN_STATE' })
  })

  it('un administrador de otro salón no registra el gasto aunque mande el venueId', async () => {
    const venue = await seedVenue()
    const other = await seedVenue({ name: 'Otro' })
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    await expect(
      registerExpense(adminOf(other.id), {
        idempotencyKey: '00000000-0000-4000-8000-0000000000e3',
        amount: '10',
        category: 'RENT',
        method: 'CASH',
        concept: 'Renta',
        eventId: event.id,
        venueId: other.id,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('con el módulo de gastos apagado no inserta', async () => {
    await prisma.settings.update({
      where: { id: 1 },
      data: {
        enabledModules: { ...ALL_MODULES_ON, expenses: false },
      },
    })
    const venue = await seedVenue()
    await expect(
      registerExpense(owner, {
        idempotencyKey: '00000000-0000-4000-8000-0000000000e4',
        amount: '100',
        category: 'OTHER',
        method: 'CASH',
        concept: 'General',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Módulo apagado' })
    expect(await prisma.expense.count()).toBe(0)
  })

  it('con el módulo apagado rechaza anular un gasto de evento y uno de salón, y no inserta', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
    const eventExpense = await registerExpense(owner, {
      idempotencyKey: '00000000-0000-4000-8000-0000000000a4',
      amount: '100',
      category: 'OTHER',
      method: 'CASH',
      concept: 'Del evento',
      eventId: event.id,
    })
    const venueExpense = await registerExpense(owner, {
      idempotencyKey: '00000000-0000-4000-8000-0000000000a5',
      amount: '80',
      category: 'SUPPLIES',
      method: 'CASH',
      concept: 'Del salón',
      venueId: venue.id,
    })
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { ...ALL_MODULES_ON, expenses: false } },
    })
    await expect(
      voidExpense(owner, eventExpense.expenseId, {
        idempotencyKey: '00000000-0000-4000-8000-0000000000a6',
        reason: 'Módulo apagado',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Módulo apagado' })
    await expect(
      voidExpense(owner, venueExpense.expenseId, {
        idempotencyKey: '00000000-0000-4000-8000-0000000000a7',
        reason: 'Módulo apagado',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Módulo apagado' })
    expect(await prisma.expenseVoid.count()).toBe(0)
    const rows = await prisma.expense.findMany()
    expect(rows.map((row) => row.status)).toEqual(['POSTED', 'POSTED'])
  })

  it('anula un gasto de salón y no permite repetir', async () => {
    const venue = await seedVenue()
    const { expenseId } = await registerExpense(adminOf(venue.id), {
      idempotencyKey: '00000000-0000-4000-8000-0000000000a1',
      amount: '500',
      category: 'MAINTENANCE',
      method: 'CASH',
      concept: 'Foco',
      venueId: venue.id,
    })
    const voided = await voidExpense(adminOf(venue.id), expenseId, {
      idempotencyKey: '00000000-0000-4000-8000-0000000000a2',
      reason: 'Error de captura',
    })
    expect(voided.expenseId).toBe(expenseId)
    const row = await prisma.expense.findUniqueOrThrow({ where: { id: expenseId } })
    expect(row.status).toBe('VOIDED')
    expect(await prisma.expenseVoid.count({ where: { expenseId } })).toBe(1)
    await expect(
      voidExpense(adminOf(venue.id), expenseId, {
        idempotencyKey: '00000000-0000-4000-8000-0000000000a3',
        reason: 'Otra vez',
      }),
    ).rejects.toMatchObject({ code: 'STATE_CHANGED' })
  })
})
