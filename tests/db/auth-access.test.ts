import { beforeEach, describe, expect, it } from 'vitest'
import { authorize, type Ctx } from '@/lib/authz'
import { buildUserCtx } from '@/lib/authz/server'
import { prisma } from '@/lib/db'
import { AppError, ForbiddenError } from '@/lib/errors'
import { authAccess } from '@/modules/auth-access/service'
import { truncateAll, withPgClient } from '../helpers/db'
import { createVenue } from '../helpers/sync'

const ownerCtx: Ctx = {
  actor: { kind: 'user', id: 'owner', role: 'OWNER', name: 'O' },
  venueIds: 'ALL',
}

describe('auth-access', () => {
  beforeEach(truncateAll)
  it('propietario crea vendedor con asignaciones y el ctx resultante refleja alcance', async () => {
    const v1 = await withPgClient((c) => createVenue(c, 'A'))
    const v2 = await withPgClient((c) => createVenue(c, 'B'))
    const { id } = await authAccess.createUser(ownerCtx, {
      email: 'v@test.local',
      name: 'Vendedor',
      password: 'ContraseñaLarga123',
      role: 'SELLER',
      venueIds: [v1],
    })
    const ctx = await buildUserCtx(id)
    expect(ctx?.venueIds).toEqual([v1])
    expect(() => authorize(ctx!, 'venue.read', v2)).toThrow(ForbiddenError)
    await authAccess.setVenueAssignments(ownerCtx, id, [v1, v2])
    expect((await buildUserCtx(id))?.venueIds).toEqual(expect.arrayContaining([v1, v2]))
    expect(
      await prisma.auditLog.count({ where: { entity: 'User', entityId: id } }),
    ).toBeGreaterThanOrEqual(2)
  })
  it('un administrador no puede crear usuarios', async () => {
    const adminCtx: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: [],
    }
    await expect(
      authAccess.createUser(adminCtx, {
        email: 'x@test.local',
        name: 'X',
        password: 'ContraseñaLarga123',
        role: 'SELLER',
        venueIds: [],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
  it('un correo duplicado no crea otro usuario ni cambia al primero', async () => {
    const v1 = await withPgClient((c) => createVenue(c, 'A'))
    const v2 = await withPgClient((c) => createVenue(c, 'B'))
    const { id } = await authAccess.createUser(ownerCtx, {
      email: 'dup@test.local',
      name: 'Primero',
      password: 'ContraseñaLarga123',
      role: 'SELLER',
      venueIds: [v1],
    })
    const duplicate = authAccess.createUser(ownerCtx, {
      email: 'dup@test.local',
      name: 'Segundo',
      password: 'OtraContraseña456',
      role: 'ADMIN',
      venueIds: [v2],
    })
    await expect(duplicate).rejects.toBeInstanceOf(AppError)
    await expect(duplicate).rejects.toMatchObject({
      code: 'USER_CREATE_FAILED',
      message: 'Ese correo ya está registrado',
      status: 422,
      field: 'email',
    })
    expect(await prisma.user.count()).toBe(1)
    expect(await prisma.userVenueAssignment.count({ where: { userId: { not: id } } })).toBe(0)
    const user = await prisma.user.findUniqueOrThrow({
      where: { id },
      include: { venueAssignments: true },
    })
    expect(user.role).toBe('SELLER')
    expect(user.venueAssignments.map((a) => a.venueId)).toEqual([v1])
  })
  it('usuario archivado no obtiene ctx', async () => {
    const { id } = await authAccess.createUser(ownerCtx, {
      email: 'z@test.local',
      name: 'Z',
      password: 'ContraseñaLarga123',
      role: 'ADMIN',
      venueIds: [],
    })
    await authAccess.archiveUser(ownerCtx, id)
    expect(await buildUserCtx(id)).toBeNull()
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0)
  })
})
