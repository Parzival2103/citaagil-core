import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

describe('appearance schema', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })
  it('la empresa nace con el sello y el menú claro', async () => {
    const c = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(c.primaryColor).toBe('#1F4D3A')
    expect(c.menuScheme).toBe('LIGHT')
  })
  it('los cuatro módulos nacen encendidos', async () => {
    const s = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(s.enabledModules).toEqual({
      commissions: true,
      expenses: true,
      notifications: true,
      documents: true,
    })
  })
})
