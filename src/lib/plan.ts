import { env } from '@/lib/config'
import { ForbiddenError } from '@/lib/errors'

export type PlanName = 'starter' | 'plus' | 'max'
export type PlanArea =
  | 'catalog'
  | 'documents'
  | 'appointments'
  | 'cobros'
  | 'commissions'
  | 'expenses'
  | 'reports'
  | 'whatsapp'

export type ResolvedPlan = { name: PlanName; maxVenues: number; maxUsers: number }

const PLUS_AREAS: readonly PlanArea[] = ['catalog', 'documents', 'appointments', 'cobros']
const MAX_EXTRA_AREAS: readonly PlanArea[] = ['commissions', 'expenses', 'reports', 'whatsapp']

const AREA_LABEL: Record<PlanArea, string> = {
  catalog: 'catálogo',
  documents: 'documentos',
  appointments: 'citas',
  cobros: 'Cobros',
  commissions: 'comisiones',
  expenses: 'gastos',
  reports: 'reportes',
  whatsapp: 'avisos de WhatsApp',
}

function areasForPlan(plan: PlanName): Set<PlanArea> {
  if (plan === 'starter') return new Set()
  if (plan === 'plus') return new Set(PLUS_AREAS)
  return new Set([...PLUS_AREAS, ...MAX_EXTRA_AREAS])
}

export function resolvePlan(raw: {
  PLAN: PlanName
  MAX_VENUES: number
  MAX_USERS: number
}): ResolvedPlan {
  return {
    name: raw.PLAN,
    maxVenues: raw.MAX_VENUES,
    maxUsers: raw.MAX_USERS,
  }
}

export function currentPlan(): ResolvedPlan {
  return resolvePlan(env)
}

export function areaOn(plan: PlanName, area: PlanArea): boolean {
  return areasForPlan(plan).has(area)
}

export function assertArea(plan: PlanName, area: PlanArea): void {
  if (areaOn(plan, area)) return
  throw new ForbiddenError(`Tu plan no incluye ${AREA_LABEL[area]}`)
}

export function venueCapMessage(maxVenues: number): string {
  const noun = maxVenues === 1 ? 'salón' : 'salones'
  return `Tu plan permite ${maxVenues} ${noun}. Archiva uno para crear otro.`
}

export function userCapMessage(maxUsers: number): string {
  return `Tu plan permite ${maxUsers} usuarios. Archiva uno para crear otro.`
}
