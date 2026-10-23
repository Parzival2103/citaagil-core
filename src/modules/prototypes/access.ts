import type { Ctx } from '@/lib/authz'

export function showVenueSelect(venueCount: number): boolean {
  return venueCount > 1
}

/** Solo desarrollo: ni la demo (`rehearsal`) ni producción sirven las propuestas de V0.5. */
export function prototypesAllowed(mode: 'production' | 'rehearsal' | 'dev'): boolean {
  return mode === 'dev'
}

/** Igual chequeo que `/configuracion/apariencia`: solo el propietario ve las propuestas visuales. */
export function ownerOnly(ctx: Ctx): boolean {
  return ctx.actor.kind === 'user' && ctx.actor.role === 'OWNER'
}
