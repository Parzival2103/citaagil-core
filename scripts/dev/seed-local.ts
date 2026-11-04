/**
 * Semilla local de desarrollo. El trabajo vive en `scripts/dev/seed/`; este archivo solo engancha
 * `seed:local` con la limpieza de procesos (pg-boss y Prisma).
 *
 *   SEED_PASSWORD='una frase de 10 o más' pnpm seed:local -- --profile smoke
 *   SEED_PASSWORD='una frase de 10 o más' pnpm seed:local -- --profile metrics --months 7 --seed 1
 *
 * El diseño y los perfiles están en `docs/tecnica/operacion.md`.
 */
import 'dotenv/config'
import { prisma } from '@/lib/db'
import { stopBoss } from '@/jobs/boss'
import { main } from './seed/index'

main(process.argv.slice(2))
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
