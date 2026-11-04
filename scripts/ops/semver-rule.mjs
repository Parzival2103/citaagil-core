#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

/** Semver de Cita Ágil (diseño V9 §1): PARCHE sin migración, MENOR con migración, MAYOR con paso manual. */
export function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

export function compareVersions(a, b) {
  const [x, y] = [parseVersion(a), parseVersion(b)]
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}

export function releaseProblems({ prev, next, newMigration, newRequiredEnv, changelog }) {
  const out = []
  const n = parseVersion(next)
  if (!n) return [`${next} no es X.Y.Z`]
  const escaped = next.replaceAll('.', '\\.')
  if (!new RegExp(`^## ${escaped}( |$)`, 'm').test(changelog))
    out.push(`CHANGELOG.md no tiene «## ${next}»`)
  if (prev === null) return out
  if (compareVersions(next, prev) <= 0) return [...out, `${next} no es mayor que ${prev}`]
  const p = parseVersion(prev)
  const kind = n[0] > p[0] ? 'major' : n[1] > p[1] ? 'minor' : 'patch'
  if (newRequiredEnv && kind !== 'major')
    out.push('Hay una variable obligatoria nueva en .env.template: sube el MAYOR')
  if (newMigration && kind === 'patch')
    out.push('Hay una migración nueva: sube el MENOR, no el PARCHE')
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      prev: { type: 'string' },
      next: { type: 'string' },
      migracion: { type: 'string' },
      'env-nueva': { type: 'string' },
      changelog: { type: 'string' },
    },
  })
  const problems = releaseProblems({
    prev: values.prev === 'ninguna' ? null : values.prev,
    next: values.next,
    newMigration: values.migracion === 'si',
    newRequiredEnv: values['env-nueva'] === 'si',
    changelog: readFileSync(values.changelog, 'utf8'),
  })
  for (const p of problems) console.error(`- ${p}`)
  process.exit(problems.length ? 1 : 0)
}
