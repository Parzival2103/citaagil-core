import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { auth } from '@/lib/auth'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { createOwner } from '@/cli/commands/create-owner'
import { resetAccess } from '@/cli/commands/reset-access'
import { verifyRestore } from '@/cli/commands/verify-restore'
import { truncateAll } from '../helpers/db'
import { seedPaidReceipt } from '../helpers/documents-seed'
import { latestMigrationName } from '../helpers/migrations'
import { resetScheduling } from '../helpers/scheduling-seed'

describe('CLI de operación', () => {
  beforeEach(truncateAll)
  it('create-owner crea propietario, defaults de empresa y audita como actor de sistema (CA-23)', async () => {
    const { id } = await createOwner({
      email: 'p@test.local',
      name: 'Propietaria',
      password: 'ContraseñaLarga123',
      operator: 'brandon',
    })
    const u = await prisma.user.findUniqueOrThrow({ where: { id } })
    expect(u.role).toBe('OWNER')
    expect(await prisma.company.count()).toBe(1)
    expect(await prisma.settings.count()).toBe(1)
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'owner.create' } })
    expect(log.actorId).toBeNull()
    expect(log.actorLabel).toBe('cli:create-owner (brandon)')
    await expect(
      createOwner({
        email: 'otro@test.local',
        name: 'X',
        password: 'ContraseñaLarga123',
        operator: 'brandon',
      }),
    ).rejects.toMatchObject({ code: 'OWNER_EXISTS' })
  })
  it('un correo ya registrado no se convierte en propietario con un id sintético', async () => {
    await auth.api.signUpEmail({
      body: { email: 'p@test.local', password: 'ContraseñaLarga123', name: 'P' },
    })
    await expect(
      createOwner({
        email: 'p@test.local',
        name: 'Propietaria',
        password: 'ContraseñaLarga123',
        operator: 'brandon',
      }),
    ).rejects.toMatchObject({
      code: 'USER_CREATE_FAILED',
      message: 'Ese correo ya está registrado',
    })
    expect(await prisma.user.count()).toBe(1)
    expect(await prisma.user.findFirstOrThrow()).toMatchObject({ role: 'SELLER' })
    expect(await prisma.auditLog.count({ where: { action: 'owner.create' } })).toBe(0)
  })
  it('reset-access produce enlace de un solo uso, 30 min, y audita (CA-22)', async () => {
    await createOwner({
      email: 'p@test.local',
      name: 'P',
      password: 'ContraseñaLarga123',
      operator: 'brandon',
    })
    await auth.api.signInEmail({ body: { email: 'p@test.local', password: 'ContraseñaLarga123' } })
    const { url } = await resetAccess({ email: 'p@test.local', operator: 'brandon' })
    const token = new URL(url).searchParams.get('token')!
    expect(url.startsWith('http://localhost:3000/restablecer?token=')).toBe(true)
    const v = await prisma.verification.findFirstOrThrow({
      where: { identifier: { contains: token } },
    })
    expect(v.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(30 * 60_000 + 5_000)
    expect(v.expiresAt.getTime() - Date.now()).toBeGreaterThan(29 * 60_000)
    await auth.api.resetPassword({ body: { newPassword: 'NuevaContraseña456', token } })
    expect(await prisma.session.count()).toBe(0)
    await expect(
      auth.api.resetPassword({ body: { newPassword: 'Otra789Contraseña', token } }),
    ).rejects.toThrow()
    expect(
      await prisma.auditLog.count({
        where: { action: 'access.reset-link', actorLabel: 'cli:reset-access (brandon)' },
      }),
    ).toBe(1)
  })
  it('verify-restore reporta migración y conteos', async () => {
    await createOwner({
      email: 'p@test.local',
      name: 'P',
      password: 'ContraseñaLarga123',
      operator: 'ci',
    })
    const r = await verifyRestore()
    expect(r.ok).toBe(true)
    expect(r.migration).toBe(latestMigrationName())
    expect(r.counts.user).toBe(1)
    expect(r.problems).toEqual([])
  })
  it('verify-restore exige la migración esperada', async () => {
    await createOwner({
      email: 'p@test.local',
      name: 'P',
      password: 'ContraseñaLarga123',
      operator: 't',
    })
    expect((await verifyRestore({ expectMigration: latestMigrationName() })).ok).toBe(true)
    const r = await verifyRestore({ expectMigration: '20990101000000_otra' })
    expect(r.ok).toBe(false)
    expect(r.problems.join()).toMatch(/migración/)
  })
  it('verify-restore detecta un PDF alterado y uno que falta', async () => {
    await resetScheduling()
    // `resetScheduling` ya siembra `u-owner` (OWNER sin credencial): el propietario con
    // contraseña que exige verify-restore se crea aparte.
    await createOwner({
      email: 'p@test.local',
      name: 'P',
      password: 'ContraseñaLarga123',
      operator: 't',
      allowAdditional: true,
    })
    const { doc } = await seedPaidReceipt()
    expect(await renderDocument(systemCtx(RENDER_ACTOR), doc.id)).toBe('READY')
    const ready = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })
    const file = path.join(env.FILES_DIR, ready.pdfPath!)
    const ok = await verifyRestore()
    expect(ok.documentsChecked).toBe(1)
    expect(ok.ok).toBe(true)
    await writeFile(file, 'alterado')
    expect((await verifyRestore()).problems.join()).toMatch(/contentHash/)
    await rm(file)
    expect((await verifyRestore()).problems.join()).toMatch(/no existe/)
  })
  it('verify-restore pide un Propietario con contraseña', async () => {
    const r = await verifyRestore()
    expect(r.problems.join()).toMatch(/Propietario/)
  })
})
