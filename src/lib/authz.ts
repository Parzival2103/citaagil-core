import {
  createAuthz,
  type Ctx as PlatformCtx,
  type Actor as PlatformActor,
} from '@citaagil/platform/authz'
import { ForbiddenError } from '@citaagil/platform/errors'

/** Tiny demo matrix — product apps define their own Actions. */
const roles = ['OWNER', 'ADMIN', 'SELLER'] as const
export type Role = (typeof roles)[number]

const actions = ['demo.read', 'demo.write'] as const
export type Action = (typeof actions)[number]

export type Ctx = PlatformCtx<Role>
export type Actor = PlatformActor<Role>

const matrix: Record<Role, ReadonlySet<Action>> = {
  OWNER: new Set(actions),
  ADMIN: new Set<Action>(['demo.read']),
  SELLER: new Set<Action>(['demo.read']),
}

export const { can, authorize, inScope, scopeFilter, systemCtx, isRole, actorId, actorLabel } =
  createAuthz({
    roles,
    matrix,
    systemActions: new Set<Action>(['demo.read']),
    forbidden: (message) =>
      message === undefined ? new ForbiddenError() : new ForbiddenError(message),
  })
