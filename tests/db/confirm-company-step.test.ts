import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { confirmCompanyStep } from '@/usecases/confirm-company-step'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v'] }
const input = {
  name: 'Villa Aurora',
  primaryColor: '#1F4D3A',
  menuScheme: 'LIGHT' as const,
  timeZone: 'America/Mexico_City',
}
const company = () => prisma.company.findUniqueOrThrow({ where: { id: 1 } })

describe('confirmCompanyStep', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('guarda nombre, color, esquema y zona, y marca el paso', async () => {
    await confirmCompanyStep(owner, input)
    const c = await company()
    expect(c).toMatchObject({
      name: 'Villa Aurora',
      menuScheme: 'LIGHT',
      timeZone: 'America/Mexico_City',
    })
    expect(c.onboardingConfirmedAt).not.toBeNull()
  })

  it('con la zona fija, otra zona se rechaza y el paso no queda marcado', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await expect(confirmCompanyStep(owner, input)).rejects.toMatchObject({
      code: 'TIMEZONE_LOCKED',
    })
    expect((await company()).onboardingConfirmedAt).toBeNull()
  })

  it('con la zona fija, mandar la misma zona sí confirma', async () => {
    await prisma.company.update({ where: { id: 1 }, data: { timeZoneLockedAt: new Date() } })
    await confirmCompanyStep(owner, { ...input, timeZone: 'America/Tijuana' })
    expect((await company()).onboardingConfirmedAt).not.toBeNull()
  })

  it('un nombre corto o un color inválido se rechazan sin marcar', async () => {
    await expect(confirmCompanyStep(owner, { ...input, name: 'A' })).rejects.toMatchObject({
      code: 'VALIDATION',
    })
    await expect(
      confirmCompanyStep(owner, { ...input, primaryColor: 'rojo' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect((await company()).onboardingConfirmedAt).toBeNull()
  })

  it('el Vendedor recibe Forbidden', async () => {
    await expect(confirmCompanyStep(seller, input)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
