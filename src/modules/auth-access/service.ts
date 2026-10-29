import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { auth } from '@/lib/auth'
import { actorId, actorLabel, authorize, type Ctx, type Role } from '@/lib/authz'
import { prisma, type Tx, withTx } from '@/lib/db'
import { AppError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { currentPlan, userCapMessage } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { issueResetLink } from './reset-link'
import { createUserSchema, ownProfileSchema, setPhoneSchema, type CreateUserInput } from './schemas'

async function assertVenuesExist(venueIds: string[]): Promise<void> {
  if (venueIds.length === 0) return
  const n = await prisma.venue.count({ where: { id: { in: venueIds }, archivedAt: null } })
  if (n !== new Set(venueIds).size)
    throw new AppError('VENUE_NOT_FOUND', 'Algún salón no existe', 422, 'venueIds')
}

type LockedUserRow = { id: string; role: Role; archivedAt: Date | null }

async function assertActiveOwnerRemains(
  tx: Tx,
  userId: string,
  nextRole: Role,
): Promise<LockedUserRow> {
  const rows = await tx.$queryRaw<LockedUserRow[]>`
    SELECT id, role, "archivedAt" AS "archivedAt"
    FROM "user"
    WHERE id = ${userId} OR (role = 'OWNER' AND "archivedAt" IS NULL)
    ORDER BY id
    FOR UPDATE`
  const target = rows.find((r) => r.id === userId)
  if (!target || target.archivedAt !== null) throw new NotFoundError('Usuario')
  let remaining = 0
  for (const row of rows) {
    if (row.id === userId) continue
    if (row.role === 'OWNER' && row.archivedAt === null) remaining += 1
  }
  if (nextRole === 'OWNER') remaining += 1
  if (remaining === 0) throw new ValidationError('Tiene que quedar al menos un propietario', 'role')
  return target
}

export async function updateUserCommission(ctx: Ctx, userId: string, bps: number): Promise<void> {
  authorize(ctx, 'user.manage')
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) {
    throw new ValidationError(
      'La comisión debe ser un entero entre 0 y 100 %',
      'defaultCommissionBps',
    )
  }
  await withTx(async (tx) => {
    const u = await tx.user.findUnique({ where: { id: userId } })
    if (!u) throw new NotFoundError('Usuario')
    await tx.user.update({ where: { id: userId }, data: { defaultCommissionBps: bps } })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'user.commission',
      entity: 'User',
      entityId: userId,
      before: u.defaultCommissionBps,
      after: bps,
    })
  })
}

export const authAccess = {
  async createUser(ctx: Ctx, raw: CreateUserInput): Promise<{ id: string }> {
    authorize(ctx, 'user.manage')
    const input = createUserSchema.parse(raw)
    await assertVenuesExist(input.venueIds)
    // Conteo rápido: si ya no cabe, no se crea la cuenta en Better Auth.
    const plan = currentPlan()
    const activeUsers = await prisma.user.count({ where: { archivedAt: null } })
    if (activeUsers >= plan.maxUsers) {
      throw new ValidationError(userCapMessage(plan.maxUsers))
    }
    // Better Auth crea el usuario fuera de nuestra transacción; después fijamos rol y asignaciones en una.
    let created: { user: { id: string } }
    try {
      created = await auth.api.signUpEmail({
        body: { email: input.email, password: input.password, name: input.name },
      })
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
    const persisted = await prisma.user.findUnique({ where: { id }, select: { email: true } })
    if (!persisted || persisted.email !== input.email) {
      throw new AppError('USER_CREATE_FAILED', 'Ese correo ya está registrado', 422, 'email')
    }
    let overCap = false
    try {
      overCap = await withTx(async (tx) => {
        // La cuenta ya existe fuera de la transacción. El candado se suelta al confirmar:
        // si no cabe, el borrado va en la misma transacción para que la otra alta en espera
        // no cuente esta fila.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'plan-cap:user'}::text))`
        const cap = currentPlan()
        const others = await tx.user.count({ where: { archivedAt: null, id: { not: id } } })
        if (others + 1 > cap.maxUsers) {
          await tx.user.delete({ where: { id } })
          return true
        }
        await tx.user.update({
          where: { id },
          data: {
            role: input.role,
            phone: input.phone ?? null,
            defaultCommissionBps: input.defaultCommissionBps,
            mustChangePassword: input.mustChangePassword,
          },
        })
        if (input.venueIds.length)
          await tx.userVenueAssignment.createMany({
            data: input.venueIds.map((venueId) => ({ userId: id, venueId })),
          })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'user.create',
          entity: 'User',
          entityId: id,
          after: { email: input.email, role: input.role, venueIds: input.venueIds },
        })
        return false
      })
    } catch (error) {
      await prisma.user.deleteMany({ where: { id } })
      throw error
    }
    if (overCap) throw new ValidationError(userCapMessage(currentPlan().maxUsers))
    return { id }
  },

  async setVenueAssignments(ctx: Ctx, userId: string, venueIds: string[]): Promise<void> {
    authorize(ctx, 'user.manage')
    await assertVenuesExist(venueIds)
    await withTx(async (tx) => {
      const before = await tx.userVenueAssignment.findMany({
        where: { userId },
        select: { venueId: true },
      })
      await tx.userVenueAssignment.deleteMany({ where: { userId } })
      if (venueIds.length)
        await tx.userVenueAssignment.createMany({
          data: venueIds.map((venueId) => ({ userId, venueId })),
        })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'user.assignments',
        entity: 'User',
        entityId: userId,
        before: before.map((b) => b.venueId),
        after: venueIds,
      })
    })
  },

  async setRole(ctx: Ctx, userId: string, role: Role): Promise<void> {
    authorize(ctx, 'user.manage')
    await withTx(async (tx) => {
      const u = await assertActiveOwnerRemains(tx, userId, role)
      await tx.user.update({ where: { id: userId }, data: { role } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'user.role',
        entity: 'User',
        entityId: userId,
        before: u.role,
        after: role,
      })
    })
  },

  async updateAccess(
    ctx: Ctx,
    input: { userId: string; role: Role; venueIds: string[] },
  ): Promise<void> {
    authorize(ctx, 'user.manage')
    if (input.role !== 'OWNER') await assertVenuesExist(input.venueIds)
    await withTx(async (tx) => {
      const u = await assertActiveOwnerRemains(tx, input.userId, input.role)
      const beforeAssignments = await tx.userVenueAssignment.findMany({
        where: { userId: input.userId },
        select: { venueId: true },
      })
      await tx.user.update({ where: { id: input.userId }, data: { role: input.role } })
      await tx.userVenueAssignment.deleteMany({ where: { userId: input.userId } })
      if (input.role !== 'OWNER' && input.venueIds.length)
        await tx.userVenueAssignment.createMany({
          data: input.venueIds.map((venueId) => ({ userId: input.userId, venueId })),
        })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'user.role',
        entity: 'User',
        entityId: input.userId,
        before: u.role,
        after: input.role,
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'user.assignments',
        entity: 'User',
        entityId: input.userId,
        before: beforeAssignments.map((b) => b.venueId),
        after: input.role === 'OWNER' ? [] : input.venueIds,
      })
    })
  },

  async updateOwnProfile(
    ctx: Ctx,
    raw: { name: string; email: string; phone: string },
  ): Promise<void> {
    if (ctx.actor.kind !== 'user') throw new ForbiddenError()
    const parsed = ownProfileSchema.safeParse(raw)
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 'name')
    }
    const phone = parsed.data.phone === '' ? null : parsed.data.phone
    const email = parsed.data.email
    const id = ctx.actor.id
    const taken = await prisma.user.findFirst({
      where: { email, NOT: { id } },
      select: { id: true },
    })
    if (taken) throw new ValidationError('Ese correo ya está registrado', 'email')
    await withTx(async (tx) => {
      const rows = await tx.$queryRaw<
        { id: string; name: string; email: string; phone: string | null; archivedAt: Date | null }[]
      >`
        SELECT id, name, email, phone, "archivedAt" AS "archivedAt"
        FROM "user"
        WHERE id = ${id}
        FOR UPDATE`
      const u = rows[0]
      if (!u || u.archivedAt !== null) throw new NotFoundError('Usuario')
      await tx.user.update({
        where: { id },
        data: { name: parsed.data.name, email, phone },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'user.profile',
        entity: 'User',
        entityId: id,
        before: { name: u.name, email: u.email, phone: u.phone },
        after: { name: parsed.data.name, email, phone },
      })
    })
  },

  /** Igual que el enlace de recuperación: contraseña nueva y se cierran todas las sesiones. */
  async resetOwnPassword(ctx: Ctx, password: string, confirm: string): Promise<void> {
    if (ctx.actor.kind !== 'user') throw new ForbiddenError()
    if (password.length < 10 || password.length > 128) {
      throw new ValidationError('La contraseña debe tener al menos 10 caracteres', 'password')
    }
    if (password !== confirm) throw new ValidationError('Las contraseñas no coinciden', 'password')
    const userId = ctx.actor.id
    const account = await prisma.account.findFirst({
      where: { userId, providerId: 'credential' },
    })
    if (!account?.password) throw new NotFoundError('Usuario')
    if (await verifyPassword({ hash: account.password, password })) {
      throw new ValidationError('Elige una contraseña distinta a la actual', 'password')
    }
    const hashed = await hashPassword(password)
    await withTx(async (tx) => {
      const u = await tx.user.findUnique({ where: { id: userId } })
      if (!u || u.archivedAt) throw new NotFoundError('Usuario')
      await tx.account.update({ where: { id: account.id }, data: { password: hashed } })
      await tx.user.update({ where: { id: userId }, data: { mustChangePassword: false } })
      await tx.session.deleteMany({ where: { userId } })
      await audit.record(tx, {
        actorId: userId,
        actorLabel: actorLabel(ctx),
        action: 'user.password',
        entity: 'User',
        entityId: userId,
      })
    })
  },

  async setPhone(ctx: Ctx, raw: { userId: string; phone: string }): Promise<void> {
    authorize(ctx, 'user.manage')
    const parsed = setPhoneSchema.safeParse(raw)
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 'phone')
    }
    const phone = parsed.data.phone === '' ? null : parsed.data.phone
    await withTx(async (tx) => {
      const u = await tx.user.findUnique({ where: { id: parsed.data.userId } })
      if (!u) throw new NotFoundError('Usuario')
      await tx.user.update({ where: { id: u.id }, data: { phone } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'user.phone',
        entity: 'User',
        entityId: u.id,
        before: u.phone,
        after: phone,
      })
    })
  },

  async issueResetLinkForUser(ctx: Ctx, userId: string): Promise<{ url: string }> {
    authorize(ctx, 'user.manage')
    const user = await prisma.user.findUnique({ where: { id: userId } })
    if (!user || user.archivedAt) throw new NotFoundError('Usuario')
    return issueResetLink({
      email: user.email,
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      reason: 'desde Equipo',
    })
  },

  async archiveUser(ctx: Ctx, userId: string): Promise<void> {
    authorize(ctx, 'user.manage')
    if (ctx.actor.kind === 'user' && ctx.actor.id === userId)
      throw new AppError('SELF_ARCHIVE', 'No puedes archivar tu propio usuario', 422)
    await withTx(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { archivedAt: new Date() } })
      await tx.session.deleteMany({ where: { userId } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'user.archive',
        entity: 'User',
        entityId: userId,
      })
    })
  },
}

/** Quien entró con la contraseña del alta elige otra. La sesión actual se conserva. */
export async function replaceTemporaryPassword(
  userId: string,
  password: string,
  confirm: string,
): Promise<void> {
  if (password.length < 10 || password.length > 128) {
    throw new ValidationError('La contraseña debe tener al menos 10 caracteres', 'password')
  }
  if (password !== confirm) throw new ValidationError('Las contraseñas no coinciden', 'password')
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user || user.archivedAt) throw new NotFoundError('Usuario')
  if (!user.mustChangePassword) {
    throw new ValidationError('No hay una contraseña temporal pendiente', 'password')
  }
  const account = await prisma.account.findFirst({ where: { userId, providerId: 'credential' } })
  if (!account?.password) {
    throw new ValidationError('No hay una contraseña temporal pendiente', 'password')
  }
  if (await verifyPassword({ hash: account.password, password })) {
    throw new ValidationError('Elige una contraseña distinta a la temporal', 'password')
  }
  const hashed = await hashPassword(password)
  await withTx(async (tx) => {
    await tx.account.update({ where: { id: account.id }, data: { password: hashed } })
    await tx.user.update({ where: { id: userId }, data: { mustChangePassword: false } })
    await audit.record(tx, {
      actorId: userId,
      actorLabel: `user:${userId}`,
      action: 'user.password',
      entity: 'User',
      entityId: userId,
    })
  })
}
