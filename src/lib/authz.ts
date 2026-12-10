import { createAuthz, type Ctx as PlatformCtx } from '@citaagil/platform/authz'
import { ForbiddenError } from './errors'

export const ROLES = ['OWNER', 'ADMIN', 'SELLER'] as const
export type Role = (typeof ROLES)[number]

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

export type Actor =
  | { kind: 'user'; id: string; role: Role; name: string }
  | { kind: 'system'; name: string; operator?: string }
export type Ctx = PlatformCtx<Role>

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

const authz = createAuthz<Role, Action>({
  roles: ROLES,
  matrix: MATRIX,
  systemActions: SYSTEM_SET,
  forbidden: (message) =>
    message === undefined ? new ForbiddenError() : new ForbiddenError(message),
})

export const isRole = authz.isRole
export const can = authz.can
export const inScope = authz.inScope
export const authorize = authz.authorize
export const scopeFilter = authz.scopeFilter
export const visibleVenueIds = authz.visibleVenueIds
export const systemCtx = authz.systemCtx
export const actorId = authz.actorId
export const actorLabel = authz.actorLabel
