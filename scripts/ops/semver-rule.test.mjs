import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareVersions, parseVersion, releaseProblems } from './semver-rule.mjs'

const log = '# Cambios\n\n## 1.4.0 — 2026-11-10\n\n## 1.3.1 — 2026-11-01\n'

test('parseVersion', () => {
  assert.deepEqual(parseVersion('1.4.0'), [1, 4, 0])
  assert.equal(parseVersion('v1.4.0'), null)
  assert.equal(parseVersion('1.4'), null)
})
test('compareVersions', () => {
  assert.ok(compareVersions('1.10.0', '1.9.9') > 0)
  assert.equal(compareVersions('2.0.0', '2.0.0'), 0)
})
test('una versión válida no tiene problemas', () => {
  assert.deepEqual(
    releaseProblems({
      prev: '1.3.1',
      next: '1.4.0',
      newMigration: true,
      newRequiredEnv: false,
      changelog: log,
    }),
    [],
  )
})
test('un PARCHE con migración se rechaza', () => {
  const p = releaseProblems({
    prev: '1.3.0',
    next: '1.3.1',
    newMigration: true,
    newRequiredEnv: false,
    changelog: log,
  })
  assert.match(p.join(), /migración.*MENOR/)
})
test('una variable obligatoria nueva exige MAYOR', () => {
  const p = releaseProblems({
    prev: '1.3.1',
    next: '1.4.0',
    newMigration: false,
    newRequiredEnv: true,
    changelog: log,
  })
  assert.match(p.join(), /MAYOR/)
})
test('sin sección en CHANGELOG o no mayor que la anterior', () => {
  assert.match(
    releaseProblems({
      prev: '1.3.1',
      next: '1.5.0',
      newMigration: false,
      newRequiredEnv: false,
      changelog: log,
    }).join(),
    /CHANGELOG/,
  )
  assert.match(
    releaseProblems({
      prev: '1.4.0',
      next: '1.3.1',
      newMigration: false,
      newRequiredEnv: false,
      changelog: log,
    }).join(),
    /mayor que 1.4.0/,
  )
})
test('la primera versión no compara con nada', () => {
  assert.deepEqual(
    releaseProblems({
      prev: null,
      next: '1.4.0',
      newMigration: true,
      newRequiredEnv: true,
      changelog: log,
    }),
    [],
  )
})
