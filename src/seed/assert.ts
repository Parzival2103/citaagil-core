/**
 * Conteos mínimos al final de una corrida. Falla antes de dar la semilla por buena: un perfil que
 * iba a dejar `metrics` y quedó vacío es un error, no un detalle.
 *
 * Las pruebas unitarias usan la tabla de `docs/superpowers/plans/2026-10-29-seed-dev-wipe-implementation.md`;
 * los umbrales bajan con `months`/`scale` para que una corrida chica de CI no sea flaky.
 */
import type { SeedProfile } from './cli'

export type SeedCounts = {
  events: number
  customers: number
  packages: number
  venues: number
  users: number
  paymentsPosted: number
  expenses: number
  appointments: number
  pendingReview: number
  /** Marcas del asistente puestas (0 a 2): `onboardingConfirmedAt` y `policiesConfirmedAt`. */
  wizardMarks: number
}

const DEFAULT_EXPECTATION = { months: 7, scale: 1 } as const

/**
 * Piso conservador de eventos: los meses pasados aportan al menos la banda baja (8) y el mes en
 * curso puede aportar muy poco (el día 1 solo caben dos, uno por salón). Así `--months 1` no falla
 * el assert por pedir 40 eventos que no existen.
 */
function expectedEvents(months: number, scale: number): number {
  const perPastMonth = 8
  return Math.max(2, Math.min(40, Math.round((months - 1) * perPastMonth * scale + 2)))
}

export function assertSeed(
  profile: SeedProfile,
  counts: SeedCounts,
  opts: { months?: number; scale?: number } = {},
): void {
  const months = opts.months ?? DEFAULT_EXPECTATION.months
  const scale = opts.scale ?? DEFAULT_EXPECTATION.scale
  const fail = (message: string): never => {
    throw new Error(`Semilla «${profile}» incompleta: ${message}`)
  }

  if (profile === 'empty') {
    if (counts.events !== 0) fail(`esperaba 0 eventos y hay ${counts.events}`)
    if (counts.customers !== 0) fail(`esperaba 0 clientes y hay ${counts.customers}`)
    if (counts.packages !== 0) fail(`esperaba 0 paquetes y hay ${counts.packages}`)
    if (counts.venues !== 0) fail(`esperaba 0 salones y hay ${counts.venues}`)
    if (counts.users !== 1) fail(`esperaba 1 usuario (el propietario) y hay ${counts.users}`)
    if (counts.wizardMarks !== 0) fail('el asistente debía quedar abierto y tiene marcas puestas')
    return
  }

  if (counts.venues < 2) fail(`esperaba 2 salones y hay ${counts.venues}`)
  if (counts.users < 4) fail(`esperaba al menos 4 usuarios y hay ${counts.users}`)
  if (counts.wizardMarks !== 2) fail('el asistente debía quedar marcado como hecho')

  if (profile === 'smoke') {
    if (counts.events < 2) fail(`esperaba al menos 2 eventos vivos y hay ${counts.events}`)
    return
  }

  const minEvents = expectedEvents(months, scale)
  const minPayments = Math.max(1, Math.min(20, Math.round(minEvents * 0.5)))
  const minExpenses = Math.max(3, Math.min(10, Math.round(months * 3 * Math.min(1, scale))))
  if (counts.events < minEvents)
    fail(`esperaba al menos ${minEvents} eventos y hay ${counts.events}`)
  if (counts.paymentsPosted < minPayments) {
    fail(`esperaba al menos ${minPayments} abonos aceptados y hay ${counts.paymentsPosted}`)
  }
  if (counts.expenses < minExpenses) {
    fail(`esperaba al menos ${minExpenses} gastos y hay ${counts.expenses}`)
  }

  if (profile === 'full') {
    if (counts.appointments < 1 && counts.pendingReview < 1) {
      fail('esperaba al menos una cita o un abono por revisar')
    }
  }
}
