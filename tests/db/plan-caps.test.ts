import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { authAccess } from '@/modules/auth-access/service'
import { venuesService } from '@/modules/venues/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const base = {
  name: 'Salón Norte',
  capacity: 150,
  occupancyMode: 'FULL_DAY' as const,
  shifts: [],
  bufferBeforeMin: 60,
  bufferAfterMin: 120,
}

const ownerCtx: Ctx = {
  actor: { kind: 'user', id: 'owner', role: 'OWNER', name: 'O' },
  venueIds: 'ALL',
}

describe('topes del plan', () => {
  beforeEach(truncateAll)

  it('el sexto salón vigente no cabe en Max 5', async () => {
    for (let i = 0; i < 5; i++) {
      await venuesService.create(owner, { ...base, name: `Salón ${i}` })
    }
    await expect(venuesService.create(owner, { ...base, name: 'De más' })).rejects.toThrow(
      'Tu plan permite 5 salones. Archiva uno para crear otro.',
    )
  })

  it('un salón archivado libera un lugar', async () => {
    const ids: string[] = []
    for (let i = 0; i < 5; i++) {
      ids.push((await venuesService.create(owner, { ...base, name: `S${i}` })).id)
    }
    await venuesService.archive(owner, ids[0]!)
    const extra = await venuesService.create(owner, { ...base, name: 'Hueco' })
    expect(extra.id).toBeTruthy()
  })

  it('el usuario que no cabe se rechaza y uno archivado libera el lugar', async () => {
    const { id: ownerId } = await authAccess.createUser(ownerCtx, {
      email: 'unico@test.local',
      name: 'Único',
      password: 'ContraseñaLarga123',
      role: 'OWNER',
      venueIds: [],
    })
    const sellerIds: string[] = []
    for (let i = 0; i < 19; i++) {
      const created = await authAccess.createUser(ownerCtx, {
        email: `vendedor-${i}@test.local`,
        name: `Vendedor ${i}`,
        password: 'ContraseñaLarga123',
        role: 'SELLER',
        venueIds: [],
      })
      sellerIds.push(created.id)
    }
    await expect(
      authAccess.createUser(ownerCtx, {
        email: 'de-mas@test.local',
        name: 'De más',
        password: 'ContraseñaLarga123',
        role: 'SELLER',
        venueIds: [],
      }),
    ).rejects.toThrow('Tu plan permite 20 usuarios. Archiva uno para crear otro.')
    expect(await prisma.user.findUnique({ where: { email: 'de-mas@test.local' } })).toBeNull()
    expect(await prisma.user.count({ where: { archivedAt: null } })).toBe(20)
    expect(await prisma.user.findUnique({ where: { id: ownerId } })).toMatchObject({
      archivedAt: null,
    })
    await authAccess.archiveUser(ownerCtx, sellerIds[0]!)
    const extra = await authAccess.createUser(ownerCtx, {
      email: 'hueco@test.local',
      name: 'Hueco',
      password: 'ContraseñaLarga123',
      role: 'SELLER',
      venueIds: [],
    })
    expect(extra.id).toBeTruthy()
    expect(await prisma.user.findUnique({ where: { id: ownerId } })).toMatchObject({
      archivedAt: null,
    })
  })

  it('dos altas de salón a la vez dejan exactamente el tope', async () => {
    for (let round = 0; round < 5; round++) {
      await truncateAll()
      for (let i = 0; i < 4; i++) {
        await venuesService.create(owner, { ...base, name: `R${round}-${i}` })
      }
      const settled = await Promise.allSettled([
        venuesService.create(owner, { ...base, name: `R${round}-A` }),
        venuesService.create(owner, { ...base, name: `R${round}-B` }),
      ])
      expect(settled.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
      const rejected = settled.find((r) => r.status === 'rejected')
      expect(rejected?.status).toBe('rejected')
      if (rejected?.status === 'rejected') {
        expect(rejected.reason).toMatchObject({
          message: 'Tu plan permite 5 salones. Archiva uno para crear otro.',
        })
      }
      expect(await prisma.venue.count({ where: { archivedAt: null } })).toBe(5)
    }
  })

  it('dos altas de usuario a la vez dejan exactamente el tope', async () => {
    await authAccess.createUser(ownerCtx, {
      email: 'dueno@test.local',
      name: 'Dueño',
      password: 'ContraseñaLarga123',
      role: 'OWNER',
      venueIds: [],
    })
    for (let i = 0; i < 18; i++) {
      await authAccess.createUser(ownerCtx, {
        email: `base-${i}@test.local`,
        name: `Base ${i}`,
        password: 'ContraseñaLarga123',
        role: 'SELLER',
        venueIds: [],
      })
    }
    expect(await prisma.user.count({ where: { archivedAt: null } })).toBe(19)

    for (let round = 0; round < 5; round++) {
      const settled = await Promise.allSettled([
        authAccess.createUser(ownerCtx, {
          email: `carrera-${round}-a@test.local`,
          name: `A ${round}`,
          password: 'ContraseñaLarga123',
          role: 'SELLER',
          venueIds: [],
        }),
        authAccess.createUser(ownerCtx, {
          email: `carrera-${round}-b@test.local`,
          name: `B ${round}`,
          password: 'ContraseñaLarga123',
          role: 'SELLER',
          venueIds: [],
        }),
      ])
      expect(settled.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
      const rejected = settled.find((r) => r.status === 'rejected')
      expect(rejected?.status).toBe('rejected')
      if (rejected?.status === 'rejected') {
        expect(rejected.reason).toMatchObject({
          message: 'Tu plan permite 20 usuarios. Archiva uno para crear otro.',
        })
      }
      expect(await prisma.user.count({ where: { archivedAt: null } })).toBe(20)
      const emails = [`carrera-${round}-a@test.local`, `carrera-${round}-b@test.local`]
      expect(await prisma.user.count({ where: { email: { in: emails } } })).toBe(1)
      if (round < 4) {
        const winner = settled.find((r) => r.status === 'fulfilled')
        if (winner?.status === 'fulfilled') await authAccess.archiveUser(ownerCtx, winner.value.id)
        expect(await prisma.user.count({ where: { archivedAt: null } })).toBe(19)
      }
    }
  }, 60_000)
})
