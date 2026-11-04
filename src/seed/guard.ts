/**
 * Guardias de entorno de la semilla local.
 *
 * - `APP_MODE=dev` + base `citaagil_dev` → `dev`, corre sin fricción.
 * - `APP_MODE=rehearsal` → `staging`, exige `--i-know-this-is-staging`.
 * - Cualquier otra combinación (o base desconocida) → `forbidden`, aborta siempre.
 *
 * La lista blanca es por nombre de base, no por host: producción nunca se llama `citaagil_dev`.
 */
export type SeedEnvKind = 'dev' | 'staging' | 'forbidden'

export type SeedEnv = { kind: SeedEnvKind; dbName: string }

export const DEV_DB_NAME = 'citaagil_dev'

function databaseName(databaseUrl: string | undefined): string {
  if (!databaseUrl) return ''
  try {
    return new URL(databaseUrl).pathname.replace(/^\//, '')
  } catch {
    return ''
  }
}

export function detectSeedEnv(input: {
  appMode: string | undefined
  databaseUrl: string | undefined
}): SeedEnv {
  const dbName = databaseName(input.databaseUrl)
  if (input.appMode === 'dev' && dbName === DEV_DB_NAME) return { kind: 'dev', dbName }
  if (input.appMode === 'rehearsal') return { kind: 'staging', dbName }
  return { kind: 'forbidden', dbName }
}

export function assertSeedAllowed(env: SeedEnv, stagingOk: boolean): void {
  if (env.kind === 'dev') return
  if (env.kind === 'staging') {
    if (!stagingOk) {
      throw new Error(
        'La base es de staging. Repite con --i-know-this-is-staging si de verdad quieres ' +
          'sembrar o vaciar datos ahí.',
      )
    }
    return
  }
  throw new Error(
    `La semilla local no corre en este entorno (APP_MODE/DB: ${
      env.dbName || 'base sin nombre'
    }). Solo citaagil_dev con APP_MODE=dev, o staging con --i-know-this-is-staging.`,
  )
}
