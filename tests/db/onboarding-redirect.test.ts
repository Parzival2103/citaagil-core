import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { needsOnboarding } from '@/usecases/onboarding-progress'
import { truncateAll } from '../helpers/db'
import { adminOf, owner, sellerOf } from '../helpers/scheduling-seed'

describe('desvío al asistente', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('la instalación nueva desvía solo al Propietario', async () => {
    expect(await needsOnboarding(owner)).toBe(true)
    expect(await needsOnboarding(adminOf('v'))).toBe(false)
    expect(await needsOnboarding(sellerOf('v'))).toBe(false)
  })

  it('las dos marcas y un salón en uso dejan de desviar', async () => {
    await prisma.venue.create({ data: { name: 'En uso' } })
    await settingsService.updateCompany(owner, { name: 'Villa' }, { confirmOnboarding: true })
    await settingsService.updateSettings(owner, { holdHours: 48 }, { confirmOnboarding: true })
    expect(await needsOnboarding(owner)).toBe(false)
  })
})
