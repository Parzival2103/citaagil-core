import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v'] }

const companyMark = async () =>
  (await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).onboardingConfirmedAt
const policiesMark = async () =>
  (await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).policiesConfirmedAt

describe('confirmOnboarding', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('sin la opción, guardar no marca', async () => {
    await settingsService.updateCompany(owner, { name: 'Villa' })
    await settingsService.updateSettings(owner, { holdHours: 24 })
    expect(await companyMark()).toBeNull()
    expect(await policiesMark()).toBeNull()
  })

  it('con la opción marca en el mismo guardado y conserva la primera fecha', async () => {
    await settingsService.updateCompany(owner, { name: 'Villa' }, { confirmOnboarding: true })
    await settingsService.updateSettings(owner, { holdHours: 24 }, { confirmOnboarding: true })
    const first = await companyMark()
    expect(first).not.toBeNull()
    expect(await policiesMark()).not.toBeNull()
    expect((await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).holdHours).toBe(24)
    await settingsService.updateCompany(owner, { name: 'Villa 2' }, { confirmOnboarding: true })
    expect((await companyMark())?.getTime()).toBe(first?.getTime())
  })

  it('si el guardado falla, la marca no queda', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await expect(
      settingsService.updateCompany(
        owner,
        { timeZone: 'America/Mexico_City' },
        { confirmOnboarding: true },
      ),
    ).rejects.toMatchObject({ code: 'TIMEZONE_LOCKED' })
    expect(await companyMark()).toBeNull()
    await expect(
      settingsService.updateSettings(
        owner,
        { depositRuleType: 'PERCENT', depositRuleValue: '20000' },
        { confirmOnboarding: true },
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await policiesMark()).toBeNull()
  })

  it('Administrador y Vendedor reciben Forbidden y no marcan', async () => {
    for (const ctx of [admin, seller]) {
      await expect(
        settingsService.updateCompany(ctx, { name: 'X' }, { confirmOnboarding: true }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
      await expect(
        settingsService.updateSettings(ctx, { holdHours: 12 }, { confirmOnboarding: true }),
      ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    }
    expect(await companyMark()).toBeNull()
    expect(await policiesMark()).toBeNull()
  })
})
