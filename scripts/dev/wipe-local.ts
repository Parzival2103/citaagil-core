/**
 * `pnpm wipe:local`: el mismo vaciado duro que `seed:local -- --profile empty`.
 *
 * No acepta `--profile` ni otros flags de siembra: el vaciado siempre deja la instalación vacía.
 */
import 'dotenv/config'
import { prisma } from '@/lib/db'
import { stopBoss } from '@/jobs/boss'
import type { SeedArgs } from './seed/cli'
import { runSeed } from './seed/index'

const STAGING_FLAG = '--i-know-this-is-staging'

function argsOf(rawArgv: string[]): SeedArgs {
  // pnpm 12 reenvía el `--` de `pnpm wipe:local -- --i-know-this-is-staging`.
  const argv = rawArgv[0] === '--' ? rawArgv.slice(1) : rawArgv
  for (const arg of argv) {
    if (arg !== STAGING_FLAG) {
      throw new Error(`wipe:local no acepta «${arg}». Solo ${STAGING_FLAG} en staging.`)
    }
  }
  return {
    profile: 'empty',
    months: 7,
    seed: 1,
    noWipe: false,
    stagingOk: argv.includes(STAGING_FLAG),
  }
}

runSeed(argsOf(process.argv.slice(2)))
  .then(async () => {
    await stopBoss()
    await prisma.$disconnect()
  })
  .catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    await stopBoss().catch(() => undefined)
    await prisma.$disconnect().catch(() => undefined)
    process.exit(1)
  })
