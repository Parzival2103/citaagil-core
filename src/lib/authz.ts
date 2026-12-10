import { ForbiddenError } from './errors'

export const ROLES = ['OWNER', 'ADMIN', 'SELLER'] as const
export type Role = (typeof ROLES)[number]
export const isRole = (x: unknown): x is Role =>
  typeof x === 'string' && (ROLES as readonly string[]).includes(x)

export type Actor =
  | { kind: 'user'; id: string; role: Role; name: string }
  | { kind: 'system'; name: string; operator?: string }
export type Ctx = { actor: Actor; venueIds: 'ALL' | string[] }

export type Action =
  | 'settings.manage'
  | 'venue.manage'
  | 'user.manage'
  | 'catalog.manage'
  | 'template.manage'
  | 'whatsapp.connect'
  | 'audit.read'
  | 'venue.read'
  | 'venue.block'
  | 'customer.write'
  | 'customer.update'
  | 'customer.archive'
  | 'appointment.write'
  | 'appointment.manage'
  | 'event.write'
  | 'event.hold'
  | 'event.manage'
  | 'event.price.free'
  | 'event.price.catalog'
  | 'payment.register'
  | 'payment.reverse'
  | 'payment.review'
  | 'refund.manage'
  | 'guarantee.manage'
  | 'commission.read.own'
  | 'commission.manage'
  | 'commission.pay'
  | 'expense.venue'
  | 'expense.general'
  | 'document.issue'
  | 'document.reissue'
  | 'report.read'
  | 'cash.read'
  | 'message.manage'
  | 'system.expireHold'
  | 'system.completeEvent'
  | 'system.sendMessage'
  | 'system.pollMessage'
  | 'system.renderDocument'
  | 'system.cleanup'
  | 'system.createOwner'
  | 'system.resetAccess'
  | 'system.verifyRestore'
  | 'system.postRestore'
  | 'system.import'
  | 'system.landing'
  | 'system.templates'

const OWNER_ONLY: Action[] = [
  'settings.manage',
  'venue.manage',
  'user.manage',
  'catalog.manage',
  'template.manage',
  'whatsapp.connect',
  'audit.read',
  'commission.pay',
  'expense.general',
]
const ADMIN_PLUS: Action[] = [
  'venue.block',
  'customer.update',
  'customer.archive',
  'appointment.manage',
  'event.manage',
  'event.price.free',
  'payment.reverse',
  'payment.review',
  'refund.manage',
  'guarantee.manage',
  'commission.manage',
  'expense.venue',
  'document.reissue',
  'report.read',
  'cash.read',
  'message.manage',
]
const SELLER_PLUS: Action[] = [
  'venue.read',
  'customer.write',
  'appointment.write',
  'event.write',
  'event.hold',
  'event.price.catalog',
  'payment.register',
  'commission.read.own',
  'document.issue',
]
const SYSTEM: Action[] = [
  'system.expireHold',
  'system.completeEvent',
  'system.sendMessage',
  'system.pollMessage',
  'system.renderDocument',
  'system.cleanup',
  'system.createOwner',
  'system.resetAccess',
  'system.verifyRestore',
  'system.postRestore',
  'system.import',
  'system.landing',
  'system.templates',
]

const MATRIX: Record<Role, ReadonlySet<Action>> = {
  OWNER: new Set([...OWNER_ONLY, ...ADMIN_PLUS, ...SELLER_PLUS]),
  ADMIN: new Set([...ADMIN_PLUS, ...SELLER_PLUS]),
  SELLER: new Set(SELLER_PLUS),
}
const SYSTEM_SET: ReadonlySet<Action> = new Set(SYSTEM)

export function can(ctx: Ctx, action: Action): boolean {
  return ctx.actor.kind === 'system' ? SYSTEM_SET.has(action) : MATRIX[ctx.actor.role].has(action)
}

/** venueId null = ámbito global (p. ej. gastos generales): solo quien tiene todos los salones. */
export function inScope(ctx: Ctx, venueId: string | null): boolean {
  if (ctx.venueIds === 'ALL') return true
  if (venueId === null) return false
  return ctx.venueIds.includes(venueId)
}

export function authorize(ctx: Ctx, action: Action, venueId?: string | null): void {
  if (!can(ctx, action)) throw new ForbiddenError()
  if (venueId !== undefined && !inScope(ctx, venueId))
    throw new ForbiddenError('Este salón está fuera de tu alcance')
}

export function scopeFilter(ctx: Ctx): { venueId?: { in: string[] } } {
  return ctx.venueIds === 'ALL' ? {} : { venueId: { in: ctx.venueIds } }
}

export function visibleVenueIds(ctx: Ctx, all: string[]): string[] {
  return ctx.venueIds === 'ALL' ? all : all.filter((id) => (ctx.venueIds as string[]).includes(id))
}

export function systemCtx(name: string, operator?: string): Ctx {
  return {
    actor: operator ? { kind: 'system', name, operator } : { kind: 'system', name },
    venueIds: 'ALL',
  }
}

export const actorId = (ctx: Ctx): string | null =>
  ctx.actor.kind === 'user' ? ctx.actor.id : null
export const actorLabel = (ctx: Ctx): string =>
  ctx.actor.kind === 'user'
    ? `user:${ctx.actor.id}`
    : ctx.actor.operator
      ? `${ctx.actor.name} (${ctx.actor.operator})`
      : ctx.actor.name
