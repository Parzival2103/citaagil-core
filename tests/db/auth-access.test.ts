import { beforeEach, describe, expect, it } from 'vitest'
import { formError } from '@/app/(app)/form-error'
import { authorize, type Ctx } from '@/lib/authz'
import { buildUserCtx } from '@/lib/authz/server'
import { prisma } from '@/lib/db'
import { AppError, ForbiddenError } from '@/lib/errors'
import { authAccessQueries } from '@/modules/auth-access/queries'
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
    expect(await prisma.user.findUnique({ where: { id } })).toMatchObject({
      mustChangePassword: true,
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

  it('no deja la instalación sin propietario, ni al bajarse el rol uno mismo', async () => {
    const { id } = await authAccess.createUser(ownerCtx, {
      email: 'unico@test.local',
      name: 'Único',
      password: 'ContraseñaLarga123',
      role: 'OWNER',
      venueIds: [],
    })
    const self: Ctx = { actor: { kind: 'user', id, role: 'OWNER', name: 'Único' }, venueIds: 'ALL' }
    await expect(
      authAccess.updateAccess(self, { userId: id, role: 'SELLER', venueIds: [] }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Tiene que quedar al menos un propietario',
      field: 'role',
    })
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).role).toBe('OWNER')
    await expect(authAccess.setRole(ownerCtx, id, 'ADMIN')).rejects.toMatchObject({
      message: 'Tiene que quedar al menos un propietario',
    })
  })

  it('con dos propietarios, uno baja al otro y guardar como propietario borra asignaciones', async () => {
    const venueId = await withPgClient((c) => createVenue(c, 'Norte'))
    const first = await authAccess.createUser(ownerCtx, {
      email: 'p1@test.local',
      name: 'P1',
      password: 'ContraseñaLarga123',
      role: 'OWNER',
      venueIds: [venueId],
    })
    const second = await authAccess.createUser(ownerCtx, {
      email: 'p2@test.local',
      name: 'P2',
      password: 'ContraseñaLarga123',
      role: 'OWNER',
      venueIds: [],
    })
    await authAccess.updateAccess(ownerCtx, {
      userId: second.id,
      role: 'SELLER',
      venueIds: [venueId],
    })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: second.id } })).role).toBe('SELLER')
    expect(await prisma.userVenueAssignment.count({ where: { userId: second.id, venueId } })).toBe(
      1,
    )
    await authAccess.updateAccess(ownerCtx, {
      userId: first.id,
      role: 'OWNER',
      venueIds: [venueId],
    })
    expect(await prisma.userVenueAssignment.count({ where: { userId: first.id } })).toBe(0)
  })

  it('dos bajas a la vez dejan un propietario', async () => {
    const a = await authAccess.createUser(ownerCtx, {
      email: 'pa@test.local',
      name: 'A',
      password: 'ContraseñaLarga123',
      role: 'OWNER',
      venueIds: [],
    })
    const b = await authAccess.createUser(ownerCtx, {
      email: 'pb@test.local',
      name: 'B',
      password: 'ContraseñaLarga123',
      role: 'OWNER',
      venueIds: [],
    })
    const results = await Promise.allSettled([
      authAccess.updateAccess(ownerCtx, { userId: a.id, role: 'ADMIN', venueIds: [] }),
      authAccess.updateAccess(ownerCtx, { userId: b.id, role: 'ADMIN', venueIds: [] }),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1)
    const owners = await prisma.user.count({ where: { role: 'OWNER', archivedAt: null } })
    expect(owners).toBe(1)
  })

  it('el perfil solo escribe a quien tiene la sesión', async () => {
    const seller = await authAccess.createUser(ownerCtx, {
      email: 'vende@test.local',
      name: 'Vende',
      password: 'ContraseñaLarga123',
      role: 'SELLER',
      phone: '6641111111',
      venueIds: [],
    })
    const other = await authAccess.createUser(ownerCtx, {
      email: 'otra@test.local',
      name: 'Otra',
      password: 'ContraseñaLarga123',
      role: 'SELLER',
      venueIds: [],
    })
    const sellerCtx: Ctx = {
      actor: { kind: 'user', id: seller.id, role: 'SELLER', name: 'Vende' },
      venueIds: [],
    }
    await authAccess.updateOwnProfile(sellerCtx, {
      name: 'Vendedora',
      email: 'vende@test.local',
      phone: '',
    })
    const row = await prisma.user.findUniqueOrThrow({ where: { id: seller.id } })
    expect(row.name).toBe('Vendedora')
    expect(row.phone).toBeNull()
    expect((await prisma.user.findUniqueOrThrow({ where: { id: other.id } })).name).toBe('Otra')
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'user.profile', entityId: seller.id },
    })
    expect(audit.before).toMatchObject({
      name: 'Vende',
      email: 'vende@test.local',
      phone: '6641111111',
    })
    expect(audit.after).toMatchObject({ name: 'Vendedora', email: 'vende@test.local', phone: null })
    await authAccess.updateOwnProfile(sellerCtx, {
      name: 'Vendedora',
      email: 'vende.nueva@test.local',
      phone: '',
    })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: seller.id } })).email).toBe(
      'vende.nueva@test.local',
    )
    await expect(
      authAccess.updateOwnProfile(sellerCtx, {
        name: 'Vendedora',
        email: 'otra@test.local',
        phone: '',
      }),
    ).rejects.toMatchObject({ message: 'Ese correo ya está registrado' })
    await expect(
      authAccess.updateOwnProfile(sellerCtx, {
        name: '',
        email: 'vende.nueva@test.local',
        phone: '123',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await authAccessQueries.getOwn(sellerCtx)).toMatchObject({
      name: 'Vendedora',
      email: 'vende.nueva@test.local',
      phone: null,
    })
  })

  it('un teléfono inválido en Equipo y Perfil llega a la interfaz con el mensaje en español', async () => {
    const { id } = await authAccess.createUser(ownerCtx, {
      email: 'tel@test.local',
      name: 'Tel',
      password: 'ContraseñaLarga123',
      role: 'SELLER',
      venueIds: [],
    })
    const sellerCtx: Ctx = {
      actor: { kind: 'user', id, role: 'SELLER', name: 'Tel' },
      venueIds: [],
    }
    for (const phone of ['12345', '+1 664 123 4567', 'abc']) {
      const viaTeam = await authAccess.setPhone(ownerCtx, { userId: id, phone }).catch(formError)
      expect(viaTeam).toEqual({
        ok: false,
        error: { code: 'VALIDATION', message: 'Teléfono a 10 dígitos', field: 'phone' },
      })
      const viaProfile = await authAccess
        .updateOwnProfile(sellerCtx, { name: 'Tel', email: 'tel@test.local', phone })
        .catch(formError)
      expect(viaProfile).toMatchObject({
        ok: false,
        error: { code: 'VALIDATION', message: 'Teléfono a 10 dígitos' },
      })
    }
    await authAccess.setPhone(ownerCtx, { userId: id, phone: '+52 (664) 123-4567' })
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).phone).toBe('6641234567')
    await authAccess.setPhone(ownerCtx, { userId: id, phone: '' })
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).phone).toBeNull()
  })

  it('un usuario archivado no se edita', async () => {
    const { id } = await authAccess.createUser(ownerCtx, {
      email: 'arch@test.local',
      name: 'Arch',
      password: 'ContraseñaLarga123',
      role: 'SELLER',
      venueIds: [],
    })
    await authAccess.archiveUser(ownerCtx, id)
    await expect(
      authAccess.updateAccess(ownerCtx, { userId: id, role: 'ADMIN', venueIds: [] }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })
})
