/**
 * Parseo de argumentos de `pnpm seed:local -- …`. Sin `--profile` no se siembra: evita llenar
 * `metrics` por accidente.
 */
export type SeedProfile = 'empty' | 'smoke' | 'metrics' | 'full'

export type SeedArgs = {
  profile: SeedProfile
  /** Meses de historial hacia atrás. Default 7. */
  months: number
  /** Semilla RNG. Default 1. */
  seed: number
  /** `--no-wipe`: no vacía antes de sembrar (recuperación manual, excepcional). */
  noWipe: boolean
  /** `--i-know-this-is-staging`: obligatorio para tocar staging. */
  stagingOk: boolean
}

export const SEED_PROFILES: readonly SeedProfile[] = ['empty', 'smoke', 'metrics', 'full']

function isProfile(value: string): value is SeedProfile {
  return (SEED_PROFILES as readonly string[]).includes(value)
}

function readValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1]
  if (value === undefined || value.startsWith('--')) {
    throw new Error(`Falta el valor de ${flag}`)
  }
  return value
}

function parseIntArg(value: string, flag: string, min: number): number {
  if (!/^-?\d+$/.test(value)) throw new Error(`${flag} espera un entero (recibí ${value})`)
  const n = Number(value)
  if (!Number.isSafeInteger(n)) throw new Error(`${flag} está fuera de rango`)
  if (n < min) throw new Error(`${flag} debe ser mayor o igual a ${min}`)
  return n
}

/**
 * Recorre `argv` (sin `node` ni el script). Acepta `--flag valor` y `--flag=valor`.
 * Un flag o valor desconocido aborta con el flag en el mensaje.
 *
 * pnpm 12 reenvía el `--` de `pnpm seed:local -- --profile …` tal cual; se descarta al inicio para
 * que el comando documentado funcione.
 */
export function parseSeedArgs(rawArgv: string[]): SeedArgs {
  const argv = rawArgv[0] === '--' ? rawArgv.slice(1) : rawArgv
  let profile: SeedProfile | undefined
  let months = 7
  let seed = 1
  let noWipe = false
  let stagingOk = false

  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i]!
    if (!raw.startsWith('--')) throw new Error(`Argumento desconocido: ${raw}`)
    const eq = raw.indexOf('=')
    const flag = eq === -1 ? raw : raw.slice(0, eq)
    const inline = eq === -1 ? undefined : raw.slice(eq + 1)

    switch (flag) {
      case '--profile': {
        const value = inline ?? readValue(argv, i, flag)
        if (inline === undefined) i += 1
        if (!isProfile(value)) {
          throw new Error(`--profile inválido: ${value} (usa ${SEED_PROFILES.join(' | ')})`)
        }
        profile = value
        break
      }
      case '--months': {
        const value = inline ?? readValue(argv, i, flag)
        if (inline === undefined) i += 1
        months = parseIntArg(value, flag, 1)
        break
      }
      case '--seed': {
        const value = inline ?? readValue(argv, i, flag)
        if (inline === undefined) i += 1
        seed = parseIntArg(value, flag, Number.MIN_SAFE_INTEGER)
        break
      }
      case '--no-wipe':
        if (inline !== undefined) throw new Error('--no-wipe no lleva valor')
        noWipe = true
        break
      case '--i-know-this-is-staging':
        if (inline !== undefined) throw new Error('--i-know-this-is-staging no lleva valor')
        stagingOk = true
        break
      default:
        throw new Error(`Argumento desconocido: ${flag}`)
    }
  }

  if (!profile) throw new Error('Falta --profile (empty | smoke | metrics | full)')
  return { profile, months, seed, noWipe, stagingOk }
}
