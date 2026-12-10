/**
 * Motor RBAC genérico. Cada app define sus `Role`/`Action` y la matriz; este módulo no conoce
 * Venue/Event ni Actions de salones.
 */

export type Actor<Role extends string = string> =
  | { kind: 'user'; id: string; role: Role; name: string }
  | { kind: 'system'; name: string; operator?: string }

export type Ctx<Role extends string = string> = {
  actor: Actor<Role>
  venueIds: 'ALL' | string[]
}

export type AuthzForbiddenFactory = (message?: string) => Error

export type CreateAuthzOptions<Role extends string, Action extends string> = {
  roles: readonly Role[]
  matrix: Record<Role, ReadonlySet<Action>>
  systemActions: ReadonlySet<Action>
  /** Por defecto lanza `Error`; la app suele inyectar `ForbiddenError`. */
  forbidden?: AuthzForbiddenFactory
}

export function createAuthz<Role extends string, Action extends string>(
  opts: CreateAuthzOptions<Role, Action>,
) {
  const roleSet = new Set<string>(opts.roles)
  const forbidden: AuthzForbiddenFactory =
    opts.forbidden ?? ((message = 'No tienes permiso para esta acción') => new Error(message))

  const isRole = (x: unknown): x is Role => typeof x === 'string' && roleSet.has(x)

  function can(ctx: Ctx<Role>, action: Action): boolean {
    return ctx.actor.kind === 'system'
      ? opts.systemActions.has(action)
      : opts.matrix[ctx.actor.role].has(action)
  }

  /** venueId null = ámbito global: solo quien tiene todos los ámbitos. */
  function inScope(ctx: Ctx<Role>, venueId: string | null): boolean {
    if (ctx.venueIds === 'ALL') return true
    if (venueId === null) return false
    return ctx.venueIds.includes(venueId)
  }

  function authorize(ctx: Ctx<Role>, action: Action, venueId?: string | null): void {
    if (!can(ctx, action)) throw forbidden()
    if (venueId !== undefined && !inScope(ctx, venueId))
      throw forbidden('Este salón está fuera de tu alcance')
  }

  function scopeFilter(ctx: Ctx<Role>): { venueId?: { in: string[] } } {
    return ctx.venueIds === 'ALL' ? {} : { venueId: { in: ctx.venueIds } }
  }

  function visibleVenueIds(ctx: Ctx<Role>, all: string[]): string[] {
    return ctx.venueIds === 'ALL' ? all : all.filter((id) => (ctx.venueIds as string[]).includes(id))
  }

  function systemCtx(name: string, operator?: string): Ctx<Role> {
    return {
      actor: operator ? { kind: 'system', name, operator } : { kind: 'system', name },
      venueIds: 'ALL',
    }
  }

  const actorId = (ctx: Ctx<Role>): string | null =>
    ctx.actor.kind === 'user' ? ctx.actor.id : null

  const actorLabel = (ctx: Ctx<Role>): string =>
    ctx.actor.kind === 'user'
      ? `user:${ctx.actor.id}`
      : ctx.actor.operator
        ? `${ctx.actor.name} (${ctx.actor.operator})`
        : ctx.actor.name

  return {
    isRole,
    can,
    inScope,
    authorize,
    scopeFilter,
    visibleVenueIds,
    systemCtx,
    actorId,
    actorLabel,
  }
}
