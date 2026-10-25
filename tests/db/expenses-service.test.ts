import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { ALL_MODULES_ON } from '@/modules/appearance/schemas'
import { registerExpense } from '@/usecases/register-expense'
import { adminOf, owner, resetScheduling, seedVenue } from '../helpers/scheduling-seed'

describe('registerExpense (sin evento)', () => {
  beforeEach(resetScheduling)

  it('el administrador registra un gasto de su salón y no uno general', async () => {
    const venue = await seedVenue()
    const created = await registerExpense(adminOf(venue.id), {
      idempotencyKey: '00000000-0000-4000-8000-000000000001',
      amount: '850',
      category: 'MAINTENANCE',
      method: 'CASH',
      concept: 'Reparación del aire acondicionado',
      supplierName: 'Clima Norte',
      venueId: venue.id,
    })
    const row = await prisma.expense.findUniqueOrThrow({ where: { id: created.expenseId } })
    expect(row.amount).toBe(85_000n)
    expect(row.venueId).toBe(venue.id)
    await expect(
      registerExpense(adminOf(venue.id), {
        idempotencyKey: '00000000-0000-4000-8000-000000000002',
        amount: '100',
        category: 'ADVERTISING',
        method: 'TRANSFER',
        concept: 'Anuncios',
      }),
    ).rejects.toThrow(/alcance|permiso/)
  })

  it('el propietario registra un gasto general y la misma clave no lo duplica', async () => {
    const input = {
      idempotencyKey: '00000000-0000-4000-8000-000000000010',
      amount: '1200',
      category: 'ADVERTISING' as const,
      method: 'TRANSFER' as const,
      concept: 'Anuncios del mes',
    }
    const a = await registerExpense(owner, input)
    const b = await registerExpense(owner, input)
    expect(b.expenseId).toBe(a.expenseId)
    expect(await prisma.expense.count()).toBe(1)
  })

  it('misma clave y otro importe → IDEMPOTENCY_MISMATCH y no inserta otro gasto', async () => {
    const venue = await seedVenue()
    const key = '00000000-0000-4000-8000-0000000000b1'
    await registerExpense(owner, {
      idempotencyKey: key,
      amount: '100',
      category: 'OTHER',
      method: 'CASH',
      concept: 'Uno',
      venueId: venue.id,
    })
    await expect(
      registerExpense(owner, {
        idempotencyKey: key,
        amount: '200',
        category: 'OTHER',
        method: 'CASH',
        concept: 'Uno',
        venueId: venue.id,
      }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
    expect(await prisma.expense.count()).toBe(1)
  })

  it('con el módulo apagado rechaza un gasto de salón y no inserta', async () => {
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { ...ALL_MODULES_ON, expenses: false } },
    })
    const venue = await seedVenue()
    await expect(
      registerExpense(adminOf(venue.id), {
        idempotencyKey: '00000000-0000-4000-8000-0000000000b2',
        amount: '100',
        category: 'MAINTENANCE',
        method: 'CASH',
        concept: 'Foco',
        venueId: venue.id,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Módulo apagado' })
    expect(await prisma.expense.count()).toBe(0)
  })

  it('fecha futura en spentOn → PAID_AT_INVALID', async () => {
    const venue = await seedVenue()
    await expect(
      registerExpense(owner, {
        idempotencyKey: '00000000-0000-4000-8000-00000000000f',
        amount: '100',
        category: 'OTHER',
        method: 'CASH',
        concept: 'Prueba',
        venueId: venue.id,
        spentOn: '2099-01-01',
      }),
    ).rejects.toMatchObject({ code: 'PAID_AT_INVALID' })
  })
})
