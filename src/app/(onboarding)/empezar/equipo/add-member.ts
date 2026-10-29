import type { Ctx } from '@/lib/authz'
import { ValidationError } from '@/lib/errors'
import { authAccess } from '@/modules/auth-access/service'

export async function addTeamMember(
  ctx: Ctx,
  input: {
    name: string
    email: string
    role: string
    venueId: string
    password: string
  },
): Promise<{ id: string }> {
  if (input.role !== 'ADMIN' && input.role !== 'SELLER') {
    throw new ValidationError('El rol no es válido.', 'role')
  }
  return authAccess.createUser(ctx, {
    name: input.name,
    email: input.email,
    password: input.password,
    role: input.role,
    venueIds: input.venueId ? [input.venueId] : [],
  })
}
