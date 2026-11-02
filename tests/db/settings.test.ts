import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { MAX_ABS_CENTS } from '@/lib/money'
import { settingsQueries } from '@/modules/settings/queries'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }

describe('settings', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })
  it('defaults: Tijuana, MXN, apartado 48 h, anticipo 20 %, 14 días y 5 %', async () => {
    const c = await settingsQueries.getCompany()
    const s = await settingsQueries.getSettings(owner)
    expect(c.timeZone).toBe('America/Tijuana')
    expect(c.currency).toBe('MXN')
    expect(s.holdHours).toBe(48)
    expect(s.depositRuleType).toBe('PERCENT')
    expect(s.depositRuleValue).toBe(2000n)
    expect(s.settlementDaysBefore).toBe(14)
    expect(s.sellerMaxDiscountBps).toBe(500)
  })
  it('solo propietario edita; valida zona horaria', async () => {
    await expect(settingsService.updateCompany(admin, { name: 'X' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      settingsService.updateCompany(owner, { name: 'X', timeZone: 'Marte/Base' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await settingsService.updateCompany(owner, {
      name: 'Villa Demo',
      timeZone: 'America/Mexico_City',
    })
    expect((await settingsQueries.getCompany()).timeZone).toBe('America/Mexico_City')
  })
  it('zona bloqueada tras timeZoneLockedAt', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await expect(
      settingsService.updateCompany(owner, { timeZone: 'America/Mexico_City' }),
    ).rejects.toMatchObject({ code: 'TIMEZONE_LOCKED' })
    await settingsService.updateCompany(owner, { name: 'Sigue editable' })
  })
  it('settings: anticipo fijo en centavos y auditoría', async () => {
    await settingsService.updateSettings(owner, {
      depositRuleType: 'FIXED',
      depositRuleValue: '500000',
      holdHours: 24,
    })
    const s = await settingsQueries.getSettings(owner)
    expect(s.depositRuleValue).toBe(500000n)
    expect(s.holdHours).toBe(24)
    expect(await prisma.auditLog.count({ where: { entity: 'Settings' } })).toBe(1)
  })
  it('cabecera pública sin RFC; la fila completa exige settings.manage', async () => {
    await settingsService.updateCompany(owner, { taxId: 'XAXX010101000' })
    await expect(settingsQueries.getCompanyPrivate(admin)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect((await settingsQueries.getCompanyPrivate(owner)).taxId).toBe('XAXX010101000')
    expect(await settingsQueries.getCompany()).not.toHaveProperty('taxId')
  })
  it('anticipo parcial: por ciento sobre 100 % o centavos sobre el techo no se guardan', async () => {
    await expect(
      settingsService.updateSettings(owner, { depositRuleValue: '20000' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'depositRuleValue' })
    expect((await settingsQueries.getSettings(owner)).depositRuleValue).toBe(2000n)
    await settingsService.updateSettings(owner, {
      depositRuleType: 'FIXED',
      depositRuleValue: '500000',
    })
    await expect(
      settingsService.updateSettings(owner, { depositRuleType: 'PERCENT' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'depositRuleValue' })
    const kept = await settingsQueries.getSettings(owner)
    expect(kept.depositRuleType).toBe('FIXED')
    expect(kept.depositRuleValue).toBe(500000n)
    const over = (MAX_ABS_CENTS + 1n).toString()
    await expect(
      settingsService.updateSettings(owner, { depositRuleValue: over }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'depositRuleValue' })
    expect((await settingsQueries.getSettings(owner)).depositRuleValue).toBe(500000n)
  })
})
