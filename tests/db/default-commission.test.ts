import { beforeEach, describe, expect, it } from 'vitest'
import { type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { authAccess, updateUserCommission } from '@/modules/auth-access/service'
import { truncateAll } from '../helpers/db'
import { adminOf, owner, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

const ownerCtx: Ctx = {
  actor: { kind: 'user', id: 'owner', role: 'OWNER', name: 'O' },
  venueIds: 'ALL',
}

describe('defaultCommissionBps', { concurrent: false }, () => {
  beforeEach(resetScheduling)

  it('un usuario nuevo nace al 10 % y editarlo no cambia el evento ya asignado', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 0 } })
    await updateUserCommission(owner, 'u-seller', 800)
    const user = await prisma.user.findUniqueOrThrow({ where: { id: 'u-seller' } })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(user.defaultCommissionBps).toBe(800)
    expect(after.commissionRateBps).toBe(0)
    await expect(updateUserCommission(owner, 'u-seller', 10_001)).rejects.toThrow()
    await expect(updateUserCommission(adminOf(venue.id), 'u-seller', 500)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })
})

describe('createUser default commission', { concurrent: false }, () => {
  beforeEach(truncateAll)

  it('sin defaultCommissionBps queda en 1000', async () => {
    const { id } = await authAccess.createUser(ownerCtx, {
      email: 'v@test.local',
      name: 'Vendedor',
      password: 'ContraseñaLarga123',
      role: 'SELLER',
      venueIds: [],
    })
    const user = await prisma.user.findUniqueOrThrow({ where: { id } })
    expect(user.defaultCommissionBps).toBe(1000)
  })
})
