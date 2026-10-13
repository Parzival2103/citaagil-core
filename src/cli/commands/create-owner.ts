import { auth } from '@/lib/auth'
import { actorLabel, systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { settingsService } from '@/modules/settings/service'

export async function createOwner(p: {
  email: string
  name: string
  password: string
  operator: string
  allowAdditional?: boolean
}): Promise<{ id: string }> {
  const ctx = systemCtx('cli:create-owner', p.operator)
  await settingsService.ensureDefaults()
  const owners = await prisma.user.count({ where: { role: 'OWNER', archivedAt: null } })
  if (owners > 0 && !p.allowAdditional) {
    throw new AppError(
      'OWNER_EXISTS',
      'Ya existe un propietario; usa --allow-additional para crear otro',
      409,
    )
  }
  const email = p.email.trim().toLowerCase()
  let created: { user: { id: string } }
  try {
    created = await auth.api.signUpEmail({ body: { email, password: p.password, name: p.name } })
  } catch (e) {
    throw new AppError(
      'USER_CREATE_FAILED',
      e instanceof Error && /exist/i.test(e.message)
        ? 'Ese correo ya está registrado'
        : 'No se pudo crear el usuario',
      422,
      'email',
    )
  }
  const id = created.user.id
  // autoSignIn false: un correo existente devuelve un id sintético que no tiene fila.
  const persisted = await prisma.user.findUnique({ where: { id }, select: { email: true } })
  if (!persisted || persisted.email !== email) {
    throw new AppError('USER_CREATE_FAILED', 'Ese correo ya está registrado', 422, 'email')
  }
  await withTx(async (tx) => {
    await tx.user.update({ where: { id }, data: { role: 'OWNER' } })
    await audit.record(tx, {
      actorId: null,
      actorLabel: actorLabel(ctx),
      action: 'owner.create',
      entity: 'User',
      entityId: id,
      after: { email: p.email },
    })
  })
  return { id }
}
