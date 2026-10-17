import fs from 'node:fs'
import path from 'node:path'

/** Última carpeta de `prisma/migrations`; health y verify-restore deben reportarla. */
export function latestMigrationName(): string {
  const names = fs
    .readdirSync(path.resolve('prisma/migrations'))
    .filter((name) => /^\d{14}_/.test(name))
    .sort()
  const last = names.at(-1)
  if (!last) throw new Error('sin migraciones')
  return last
}
