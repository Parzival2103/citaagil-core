import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { venuesService } from '@/modules/venues/service'
import { saveVenueStep } from '@/app/(onboarding)/empezar/salon/save-venue'
import { venueStepFromForm } from '@/app/(onboarding)/empezar/salon/parse'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const input = {
  name: 'Jardín',
  capacity: 100,
  occupancyMode: 'FULL_DAY' as const,
  shifts: [],
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
}

describe('saveVenueStep', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('sin salón crea uno', async () => {
    await saveVenueStep(owner, input)
    expect(await prisma.venue.count({ where: { archivedAt: null } })).toBe(1)
  })

  it('con un salón activo lo edita sin duplicar y conserva su anticipo propio', async () => {
    const { id } = await venuesService.create(owner, {
      ...input,
      depositRuleType: 'FIXED',
      depositRuleValue: '500000',
    })
    await saveVenueStep(owner, { ...input, name: 'Jardín Real', capacity: 200 })
    const rows = await prisma.venue.findMany({ where: { archivedAt: null } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id,
      name: 'Jardín Real',
      capacity: 200,
      depositRuleType: 'FIXED',
      depositRuleValue: 500000n,
    })
  })

  it('día completo con montaje y limpieza ya guardados: el paso los reenvía y no se pierden (S5)', async () => {
    const { id } = await venuesService.create(owner, {
      ...input,
      bufferBeforeMin: 60,
      bufferAfterMin: 30,
    })
    const fd = new FormData()
    fd.append('name', 'Jardín Real')
    fd.append('capacity', '200')
    fd.append('occupancyMode', 'FULL_DAY')
    fd.append('bufferBeforeMin', '60')
    fd.append('bufferAfterMin', '30')
    await saveVenueStep(owner, venueStepFromForm(fd))
    const rows = await prisma.venue.findMany({ where: { archivedAt: null } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      id,
      name: 'Jardín Real',
      bufferBeforeMin: 60,
      bufferAfterMin: 30,
    })
  })

  it('un salón archivado no se reutiliza', async () => {
    await prisma.venue.create({ data: { name: 'Viejo', archivedAt: new Date() } })
    await saveVenueStep(owner, input)
    expect(await prisma.venue.count({ where: { archivedAt: null } })).toBe(1)
    expect(await prisma.venue.count()).toBe(2)
  })
})
