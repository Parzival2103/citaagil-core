import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsQueries } from '@/modules/settings/queries'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }

describe('settings', () => {
  beforeEach(async () => { await truncateAll(); await settingsService.ensureDefaults() })
  it('defaults: Tijuana, MXN, apartado 48 h, anticipo 30 %', async () => {
    const c = await settingsQueries.getCompany(); const s = await settingsQueries.getSettings(owner)
    expect(c.timeZone).toBe('America/Tijuana'); expect(c.currency).toBe('MXN'); expect(s.holdHours).toBe(48); expect(s.depositRuleType).toBe('PERCENT'); expect(s.depositRuleValue).toBe(3000n)
  })
  it('solo propietario edita; valida zona horaria', async () => {
    await expect(settingsService.updateCompany(admin, { name: 'X' })).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(settingsService.updateCompany(owner, { name: 'X', timeZone: 'Marte/Base' })).rejects.toMatchObject({ code: 'VALIDATION' })
    await settingsService.updateCompany(owner, { name: 'Villa Demo', timeZone: 'America/Mexico_City' })
    expect((await settingsQueries.getCompany()).timeZone).toBe('America/Mexico_City')
  })
  it('zona bloqueada tras timeZoneLockedAt', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await expect(settingsService.updateCompany(owner, { timeZone: 'America/Mexico_City' })).rejects.toMatchObject({ code: 'TIMEZONE_LOCKED' })
    await settingsService.updateCompany(owner, { name: 'Sigue editable' })
  })
  it('settings: anticipo fijo en centavos y auditoría', async () => {
    await settingsService.updateSettings(owner, { depositRuleType: 'FIXED', depositRuleValue: '500000', holdHours: 24 })
    const s = await settingsQueries.getSettings(owner)
    expect(s.depositRuleValue).toBe(500000n); expect(s.holdHours).toBe(24)
    expect(await prisma.auditLog.count({ where: { entity: 'Settings' } })).toBe(1)
  })
})
