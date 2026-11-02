import type { Ctx } from '@/lib/authz'
import { currentPlan, type PlanName } from '@/lib/plan'
import { authAccessQueries } from '@/modules/auth-access/queries'
import { catalogQueries } from '@/modules/catalog/queries'
import { customersQueries } from '@/modules/customers/queries'
import { eventsQueries } from '@/modules/events/queries'
import {
  buildProgress,
  needsWizard,
  requiredDone,
  type OnboardingFacts,
  type Progress,
} from '@/modules/onboarding/domain'
import { paymentsQueries } from '@/modules/payments/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'

export type OnboardingView = {
  plan: PlanName
  progress: Progress
  latestBookingId: string | null
  activeUsers: number
}

function isOwner(ctx: Ctx): boolean {
  return ctx.actor.kind === 'user' && ctx.actor.role === 'OWNER'
}

/** Avance completo para el asistente y la franja. Solo el Propietario lo recibe. */
export async function loadOnboarding(ctx: Ctx): Promise<OnboardingView | null> {
  if (!isOwner(ctx)) return null
  const [marks, venues, catalogItems, users, customers, bookings, payments] = await Promise.all([
    settingsQueries.onboardingMarks(ctx),
    venuesQueries.countForOnboarding(ctx),
    catalogQueries.countActive(ctx),
    authAccessQueries.countActive(ctx),
    customersQueries.countAll(ctx),
    eventsQueries.bookingSummary(ctx),
    paymentsQueries.countAll(ctx),
  ])
  const facts: OnboardingFacts = {
    companyConfirmed: marks.companyConfirmed,
    policiesConfirmed: marks.policiesConfirmed,
    activeVenues: venues.active,
    everHadVenue: venues.ever,
    catalogItems,
    teamMembers: users.nonOwners,
    customers,
    bookings: bookings.count,
    payments,
  }
  const plan = currentPlan().name
  return {
    plan,
    progress: buildProgress(plan, facts),
    latestBookingId: bookings.latestId,
    activeUsers: users.total,
  }
}

/** Consulta corta del layout: ¿falta algo obligatorio para el Propietario? */
export async function needsOnboarding(ctx: Ctx): Promise<boolean> {
  if (!isOwner(ctx) || ctx.actor.kind !== 'user') return false
  const [marks, venues] = await Promise.all([
    settingsQueries.onboardingMarks(ctx),
    venuesQueries.countForOnboarding(ctx),
  ])
  return needsWizard(
    ctx.actor.role,
    requiredDone({ ...marks, everHadVenue: venues.ever }),
  )
}
