import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { SPEC_PATH, checkDocs, slugify } from './check.mjs'

const PAGE = `# Clientes

> Estado: Disponible (V1) · Revisado: 2026-10-22 contra \`abc1234\` · Fuente: spec §2.1

## Qué resuelve

Guarda a quien pregunta por una fecha.

## Quién puede hacerlo

Todos los roles.

## Reglas

1. **CLI-RN-01** Si el teléfono ya existe, se avisa y se puede crear otro. Fuente: CA-1, D-01.

## Límites actuales

Ninguno.

## Dónde se ve

Pantalla Clientes.

## Referencias

Spec §2.1.
`

const CASES = `# Casos — Clientes

> Estado: Disponible (V1) · Revisado: 2026-10-22 contra \`abc1234\` · Fuente: spec §2.1

### QA-CLI-01 — Alta de cliente

Cubre CLI-RN-01 y CA-1.
`

function repo(overrides = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'docs-check-'))
  const files = {
    [SPEC_PATH]: '- **CA-1** algo\n- **D-01 Single tenant.** algo\n',
    'docs/README.md': '# Docs\n\n[Clientes](funciones/clientes.md#qué-resuelve)\n',
    'docs/funciones/clientes.md': PAGE,
    'docs/qa/casos/clientes.md': CASES,
    ...overrides,
  }
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
    writeFileSync(path.join(root, rel), content)
  }
  return root
}
const rules = (overrides) => checkDocs(repo(overrides)).map((e) => e.rule)

test('slugify sigue las anclas de GitHub', () => {
  assert.equal(slugify('Qué resuelve'), 'qué-resuelve')
  assert.equal(slugify('QA-CAL-01 — Apartar una fecha'), 'qa-cal-01--apartar-una-fecha')
  assert.equal(slugify('`Estado` y **saldo**'), 'estado-y-saldo')
})

test('un árbol correcto no tiene problemas', () => {
  assert.deepEqual(checkDocs(repo()), [])
})

test('enlace roto y ancla inexistente', () => {
  assert.deepEqual(rules({ 'docs/README.md': '[x](funciones/no-existe.md)\n' }), ['link'])
  assert.deepEqual(rules({ 'docs/README.md': '[x](funciones/clientes.md#no-hay)\n' }), ['anchor'])
})

test('enlaces dentro de código no se revisan', () => {
  assert.deepEqual(rules({ 'docs/README.md': '```\n[x](no-existe.md)\n```\n' }), [])
  assert.deepEqual(rules({ 'docs/README.md': 'Usa `[x](no.md)` así.\n' }), [])
})

test('cabecera de estado obligatoria y con revisión', () => {
  const sinEstado = PAGE.replace(/^> Estado:.*$/m, '')
  assert.deepEqual(rules({ 'docs/funciones/clientes.md': sinEstado }), ['status'])
  const sinRevision = PAGE.replace(/ · Revisado:.*$/m, '')
  assert.deepEqual(rules({ 'docs/funciones/clientes.md': sinRevision }), ['status'])
})

test('secciones del catálogo: presentes y en orden', () => {
  const sinDonde = PAGE.replace('## Dónde se ve\n\nPantalla Clientes.\n\n', '')
  assert.deepEqual(rules({ 'docs/funciones/clientes.md': sinDonde }), ['sections'])
  const limites = '## Límites actuales\n\nNinguno.\n\n'
  const desordenada = PAGE.replace(limites, '') + '\n' + limites
  assert.deepEqual(rules({ 'docs/funciones/clientes.md': desordenada }), ['sections'])
})

test('IDs duplicados y referencias sin definir', () => {
  assert.deepEqual(rules({ 'docs/funciones/otra.md': PAGE }), ['duplicate-id'])
  assert.deepEqual(rules({ 'docs/qa/casos/clientes.md': CASES + '\nCubre CLI-RN-09.\n' }), [
    'unknown-rule',
  ])
  assert.deepEqual(rules({ 'docs/qa/README.md': 'Ver QA-CLI-07.\n' }), ['unknown-qa'])
})

test('CA y D citados deben existir en el spec; DOC-CA no cuenta', () => {
  assert.deepEqual(rules({ 'docs/qa/casos/clientes.md': CASES.replace('CA-1', 'CA-99') }), [
    'unknown-spec-id',
  ])
  assert.deepEqual(rules({ 'docs/README.md': '# Docs\n\nCumple DOC-CA-01.\n' }), [])
})

test('las decisiones del índice docs/decisions.md también cuentan', () => {
  assert.deepEqual(rules({ 'docs/README.md': 'Según D-26.\n' }), ['unknown-spec-id'])
  assert.deepEqual(
    rules({
      'docs/decisions.md': '| D-26 | Algo | Motivo | §3 |\n',
      'docs/README.md': 'Según D-26.\n',
    }),
    [],
  )
})

test('secretos', () => {
  assert.deepEqual(rules({ 'docs/qa/preparacion.md': 'DATABASE_URL=postgresql://u:p@h/db\n' }), [
    'secret',
  ])
  assert.deepEqual(rules({ 'docs/qa/preparacion.md': 'Define `DATABASE_URL` en `.env`.\n' }), [])
})

test('jerga interna en la guía de producto', () => {
  assert.deepEqual(rules({ 'docs/producto/README.md': 'El evento queda en HOLD.\n' }), ['jargon'])
  assert.deepEqual(rules({ 'docs/producto/README.md': 'Usa `src/`.\n' }), ['jargon'])
  assert.deepEqual(rules({ 'docs/producto/README.md': '[Ver](../funciones/clientes.md)\n' }), [])
})
