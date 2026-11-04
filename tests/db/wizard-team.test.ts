import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { settingsService } from '@/modules/settings/service'
import { addTeamMember } from '@/app/(onboarding)/empezar/equipo/add-member'
import { truncateAll } from '../helpers/db'
import { owner, seedVenue } from '../helpers/scheduling-seed'

describe('addTeamMember', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
    await prisma.user.create({
      data: { id: 'u-owner', name: 'Dueña', email: 'owner@x.test', role: 'OWNER' },
    })
  })

  it('crea un vendedor asignado al salón, con cambio de contraseña obligatorio', async () => {
    const venue = await seedVenue()
    const { id } = await addTeamMember(owner, {
      name: 'Ana',
      email: 'Ana@Ejemplo.com',
      role: 'SELLER',
      venueId: venue.id,
      password: 'una-clave-larga-1',
    })
    const user = await prisma.user.findUniqueOrThrow({
      where: { id },
      include: { venueAssignments: true },
    })
    expect(user).toMatchObject({
      role: 'SELLER',
      email: 'ana@ejemplo.com',
      mustChangePassword: true,
    })
    expect(user.venueAssignments.map((a) => a.venueId)).toEqual([venue.id])
    expect((await authAccessQueries.countActive(owner)).nonOwners).toBe(1)
  })

  it('no permite crear otro Propietario ni una contraseña corta', async () => {
    const venue = await seedVenue()
    await expect(
      addTeamMember(owner, {
        name: 'X',
        email: 'x@x.com',
        role: 'OWNER',
        venueId: venue.id,
        password: 'una-clave-larga-1',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(
      addTeamMember(owner, {
        name: 'X',
        email: 'x@x.com',
        role: 'ADMIN',
        venueId: venue.id,
        password: 'corta',
      }),
    ).rejects.toBeTruthy()
    expect(await prisma.user.count()).toBe(1)
  })
})
