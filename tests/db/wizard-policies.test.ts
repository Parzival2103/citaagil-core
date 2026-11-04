import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { policiesFromForm } from '@/app/(app)/(v0)/configuracion/politicas/parse'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }

function form(entries: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(entries)) fd.set(k, v)
  return fd
}
const mark = async () =>
  (await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).policiesConfirmedAt

describe('paso Políticas', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('Starter: solo horas de apartado; deja el resto como estaba y marca', async () => {
    await settingsService.updateSettings(
      owner,
      policiesFromForm(form({ holdHours: '24' }), false),
      { confirmOnboarding: true },
    )
    const s = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(s.holdHours).toBe(24)
    expect(s.depositRuleValue).toBe(2000n)
    expect(s.policiesConfirmedAt).not.toBeNull()
  })

  it('Plus y Max: anticipo, liquidación y descuento', async () => {
    const policies = policiesFromForm(
      form({
        holdHours: '72',
        settlementDaysBefore: '10',
        sellerDiscountPercent: '5',
        depositRuleType: 'PERCENT',
        depositPercent: '40',
      }),
      true,
    )
    await settingsService.updateSettings(owner, policies, { confirmOnboarding: true })
    const s = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(s).toMatchObject({
      holdHours: 72,
      settlementDaysBefore: 10,
      sellerMaxDiscountBps: 500,
      depositRuleValue: 4000n,
    })
  })

  it('horas vacías se rechazan en el campo y no marcan', async () => {
    expect(() => policiesFromForm(form({ holdHours: '' }), false)).toThrow(/horas de apartado/i)
    expect(await mark()).toBeNull()
  })

  it('el Administrador recibe Forbidden', async () => {
    await expect(
      settingsService.updateSettings(admin, { holdHours: 24 }, { confirmOnboarding: true }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
