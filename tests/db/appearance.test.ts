import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { appearanceService, assertModule } from '@/modules/appearance/service'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v'] }

describe('appearance', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })
  it('admin y vendedor no mutan la marca', async () => {
    await expect(appearanceService.update(admin, { name: 'X' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      appearanceService.update(seller, { primaryColor: '#0B5FFF' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(appearanceService.setModules(admin, { commissions: false })).rejects.toMatchObject(
      { code: 'FORBIDDEN' },
    )
  })
  it('no guarda #F5F5F5', async () => {
    await expect(
      appearanceService.update(owner, { primaryColor: '#F5F5F5' }),
    ).rejects.toMatchObject({
      code: 'CONTRAST_UNSAFE',
    })
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).primaryColor).toBe(
      '#1F4D3A',
    )
  })
  it('guarda un azul legible y restablecer vuelve al sello', async () => {
    await appearanceService.update(owner, {
      name: 'Jardines del Valle',
      primaryColor: '#0B5FFF',
      menuScheme: 'DARK',
    })
    const row = await appearanceQueries.getAppearance()
    expect(row.name).toBe('Jardines del Valle')
    expect(row.primaryColor).toBe('#0B5FFF')
    expect(row.menuScheme).toBe('DARK')
    await appearanceService.reset(owner)
    const back = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(back.primaryColor).toBe('#1F4D3A')
    expect(back.menuScheme).toBe('LIGHT')
    expect(back.name).toBe('Jardines del Valle')
  })
  it('apagar comisiones se lee y assertModule rechaza', async () => {
    await appearanceService.setModules(owner, { commissions: false })
    const mods = await appearanceQueries.getModules(seller)
    expect(mods.commissions).toBe(false)
    expect(mods.expenses).toBe(true)
    expect(() => assertModule(mods, 'commissions')).toThrow(/apagado/i)
  })
})
