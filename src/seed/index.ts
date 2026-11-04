/**
 * Orquestación de la semilla local. Un solo camino:
 *
 *   guardia de entorno → propietario → (wipe) → base → historial → vivo → asserts
 *
 * `wipe:local` llama `runSeed` con `profile: 'empty'`.
 */
import { prisma } from '@/lib/db'
import { assertSeed, type SeedCounts } from './assert'
import { seedBase, type SeedBase } from './base'
import { parseSeedArgs, type SeedArgs } from './cli'
import { detectSeedEnv, assertSeedAllowed } from './guard'
import { seedHistory } from './history'
import { seedLive } from './live'
import { requireSeedPassword } from './password'
import { findKeptOwner, wipeHard } from './wipe'

export async function readSeedCounts(): Promise<SeedCounts> {
  const [
    events,
    customers,
    packages,
    venues,
    users,
    paymentsPosted,
    expenses,
    appointments,
    pendingReview,
    company,
    settings,
  ] = await Promise.all([
    prisma.event.count(),
    prisma.customer.count(),
    prisma.package.count(),
    prisma.venue.count(),
    prisma.user.count(),
    prisma.payment.count({ where: { status: 'POSTED' } }),
    prisma.expense.count(),
    prisma.appointment.count(),
    prisma.payment.count({ where: { status: 'PENDING_REVIEW' } }),
    prisma.company.findUnique({ where: { id: 1 }, select: { onboardingConfirmedAt: true } }),
    prisma.settings.findUnique({ where: { id: 1 }, select: { policiesConfirmedAt: true } }),
  ])
  return {
    events,
    customers,
    packages,
    venues,
    users,
    paymentsPosted,
    expenses,
    appointments,
    pendingReview,
    wizardMarks: (company?.onboardingConfirmedAt ? 1 : 0) + (settings?.policiesConfirmedAt ? 1 : 0),
  }
}

export async function runSeed(args: SeedArgs): Promise<void> {
  const env = detectSeedEnv({
    appMode: process.env.APP_MODE,
    databaseUrl: process.env.DATABASE_URL,
  })
  assertSeedAllowed(env, args.stagingOk)

  // `empty` no recrea usuarios, así que no exige contraseña; todo perfil con datos sí.
  const password = args.profile === 'empty' ? null : await requireSeedPassword()
  const ownerRow = await findKeptOwner()

  if (!args.noWipe) await wipeHard(ownerRow.id)

  if (args.profile === 'empty') {
    const counts = await readSeedCounts()
    assertSeed('empty', counts)
    report(args, counts)
    return
  }

  const base: SeedBase = await seedBase({ ownerRow, password: password! })

  if (args.profile === 'metrics' || args.profile === 'full') {
    const history = await seedHistory({
      base,
      monthsBack: args.months,
      seed: args.seed,
      today: new Date(),
    })
    console.log(
      `Historial: ${history.events} eventos, ${history.payments} abonos, ${history.expenses} gastos.`,
    )
  }

  await seedLive({ base, profile: args.profile, password: password!, seed: args.seed })

  const counts = await readSeedCounts()
  assertSeed(args.profile, counts, { months: args.months, scale: 1 })
  report(args, counts, base)
}

function report(args: SeedArgs, counts: SeedCounts, base?: SeedBase): void {
  console.log(`Perfil: ${args.profile} · semilla: ${args.seed} · meses: ${args.months}`)
  console.log(
    `Eventos ${counts.events} · clientes ${counts.customers} · paquetes ${counts.packages} · ` +
      `salones ${counts.venues} · usuarios ${counts.users}`,
  )
  console.log(
    `Abonos aceptados ${counts.paymentsPosted} · por revisar ${counts.pendingReview} · ` +
      `gastos ${counts.expenses} · citas ${counts.appointments}`,
  )
  if (base) {
    console.log(
      'Equipo (misma contraseña de SEED_PASSWORD): andrea.solis@citaagil.local · ' +
        'diego.ramos@citaagil.local · lucia.herrera@citaagil.local',
    )
  }
}

export async function main(argv: string[]): Promise<void> {
  await runSeed(parseSeedArgs(argv))
}

export type { SeedArgs, SeedProfile } from './cli'
