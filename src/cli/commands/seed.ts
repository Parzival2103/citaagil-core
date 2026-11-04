import { parseSeedArgs } from '@/seed/cli'
import { runSeed } from '@/seed/index'

/** V9: la semilla dentro de la imagen, para la CI y futuras demos. La guardia de `runSeed` sigue mandando. */
export async function seedCommand(argv: string[]): Promise<void> {
  await runSeed(parseSeedArgs(argv))
}
