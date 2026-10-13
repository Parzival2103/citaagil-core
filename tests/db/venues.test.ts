import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { MAX_ABS_CENTS } from '@/lib/money'
import { venuesQueries } from '@/modules/venues/queries'
import { venuesService } from '@/modules/venues/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const base = {
  name: 'Salón Norte',
  capacity: 150,
  occupancyMode: 'FULL_DAY' as const,
  shifts: [],
  bufferBeforeMin: 60,
  bufferAfterMin: 120,
}

describe('venues', () => {
  beforeEach(truncateAll)
  it('crea, lista por alcance y archiva', async () => {
    const { id: v1 } = await venuesService.create(owner, base)
    const { id: v2 } = await venuesService.create(owner, { ...base, name: 'Jardín Sur' })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' },
      venueIds: [v1],
    }
    expect((await venuesQueries.listForCtx(seller)).map((v) => v.id)).toEqual([v1])
    expect((await venuesQueries.listForCtx(owner)).length).toBe(2)
    await expect(venuesQueries.getInScope(seller, v2)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await venuesService.archive(owner, v2)
    expect((await venuesQueries.listForCtx(owner)).length).toBe(1)
  })
  it('SHIFTS exige turnos válidos; vendedor no crea', async () => {
    await expect(
      venuesService.create(owner, { ...base, occupancyMode: 'SHIFTS', shifts: [] }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await venuesService.create(owner, {
      ...base,
      occupancyMode: 'SHIFTS',
      shifts: [
        { name: 'Matutino', start: '09:00', end: '15:00', endsNextDay: false },
        { name: 'Nocturno', start: '19:00', end: '02:00', endsNextDay: true },
      ],
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' },
      venueIds: [],
    }
    await expect(venuesService.create(seller, base)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
  it('anticipo: 10001 rechaza, 10000 persiste, centavos sobre el techo no se escriben', async () => {
    await expect(
      venuesService.create(owner, {
        ...base,
        depositRuleType: 'PERCENT',
        depositRuleValue: '10001',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'depositRuleValue' })
    expect(await venuesQueries.listForCtx(owner)).toEqual([])
    const { id } = await venuesService.create(owner, {
      ...base,
      depositRuleType: 'PERCENT',
      depositRuleValue: '10000',
    })
    expect((await venuesQueries.getInScope(owner, id)).depositRuleValue).toBe(10000n)
    await expect(
      venuesService.create(owner, {
        ...base,
        name: 'Techo',
        depositRuleType: 'FIXED',
        depositRuleValue: (MAX_ABS_CENTS + 1n).toString(),
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'depositRuleValue' })
    expect((await venuesQueries.listForCtx(owner)).map((v) => v.id)).toEqual([id])
  })
  it('actualizar solo el tipo conserva la fila; null limpia el anticipo', async () => {
    const { id } = await venuesService.create(owner, {
      ...base,
      depositRuleType: 'FIXED',
      depositRuleValue: '500000',
    })
    await expect(
      venuesService.update(owner, id, {
        ...base,
        name: 'No debe guardarse',
        depositRuleType: 'PERCENT',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'depositRuleValue' })
    const kept = await venuesQueries.getInScope(owner, id)
    expect(kept.name).toBe('Salón Norte')
    expect(kept.depositRuleType).toBe('FIXED')
    expect(kept.depositRuleValue).toBe(500000n)
    await venuesService.update(owner, id, {
      ...base,
      depositRuleType: null,
      depositRuleValue: null,
    })
    const cleared = await venuesQueries.getInScope(owner, id)
    expect(cleared.depositRuleType).toBeNull()
    expect(cleared.depositRuleValue).toBeNull()
  })
})
