import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  bandejaRoot,
  choques,
  leerBandeja,
  nextId,
  parseFrontmatter,
  tablaEstado,
  vigente,
} from './bandeja.mjs'

function tmp() {
  return realpathSync(mkdtempSync(join(tmpdir(), 'bandeja-')))
}

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
}

function brief(dir, id, campos) {
  mkdirSync(join(dir, 'lotes', id), { recursive: true })
  const lines = Object.entries({ id, ...campos }).map(
    ([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`,
  )
  writeFileSync(join(dir, 'lotes', id, 'brief.md'), `---\n${lines.join('\n')}\n---\n\nCuerpo\n`)
}

test('parseFrontmatter: escalares, null, booleanos, listas, comillas y comentarios', () => {
  const { data, body } = parseFrontmatter(
    [
      '---',
      'id: L-0003',
      'estado: clasificado      # ver §3',
      'rama: null',
      'migracion: false',
      'nucleo: true',
      'archivos: [src/app/(app)/calendario/page.tsx, "docs/a b.md"]',
      'depende_de: []',
      "titulo: 'con # dentro'",
      '---',
      'Texto',
    ].join('\n'),
  )
  assert.deepEqual(data, {
    id: 'L-0003',
    estado: 'clasificado',
    rama: null,
    migracion: false,
    nucleo: true,
    archivos: ['src/app/(app)/calendario/page.tsx', 'docs/a b.md'],
    depende_de: [],
    titulo: 'con # dentro',
  })
  assert.equal(body, 'Texto')
})

test('parseFrontmatter: errores claros con el origen', () => {
  assert.throws(() => parseFrontmatter('hola', 'x.md'), /x\.md: falta el frontmatter/)
  assert.throws(() => parseFrontmatter('---\nid: 1\n', 'x.md'), /x\.md: el frontmatter no cierra/)
  assert.throws(() => parseFrontmatter('---\n- suelto\n---\n', 'x.md'), /x\.md:2: línea no válida/)
  assert.throws(() => parseFrontmatter('---\na: [1, 2\n---\n', 'x.md'), /x\.md:2: lista sin cerrar/)
})

test('nextId: consecutivo desde el mayor existente, con cuatro dígitos', () => {
  const dir = tmp()
  try {
    assert.equal(nextId(dir, 'hallazgo'), 'H-0001')
    assert.equal(nextId(dir, 'lote'), 'L-0001')
    mkdirSync(join(dir, 'hallazgos'), { recursive: true })
    writeFileSync(join(dir, 'hallazgos', 'H-0001.md'), '')
    writeFileSync(join(dir, 'hallazgos', 'H-0009.md'), '')
    writeFileSync(join(dir, 'hallazgos', 'notas.md'), '')
    assert.equal(nextId(dir, 'hallazgo'), 'H-0010')
    mkdirSync(join(dir, 'lotes', 'L-0002'), { recursive: true })
    assert.equal(nextId(dir, 'lote'), 'L-0003')
    assert.throws(() => nextId(dir, 'otro'), /tipo desconocido/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('leerBandeja: lee hallazgos y lotes; un archivo roto va a errores sin detener la lectura', () => {
  const dir = tmp()
  try {
    mkdirSync(join(dir, 'hallazgos'), { recursive: true })
    writeFileSync(
      join(dir, 'hallazgos', 'H-0001.md'),
      '---\nid: H-0001\nestado: nuevo\nlote: null\n---\nTexto\n',
    )
    writeFileSync(join(dir, 'hallazgos', 'H-0002.md'), 'sin frontmatter')
    brief(dir, 'L-0001', {
      estado: 'aprobado',
      prioridad: 'pronto',
      tamano: 'S',
      archivos: ['a.ts'],
    })
    const b = leerBandeja(dir)
    assert.deepEqual(b.hallazgos, [{ id: 'H-0001', estado: 'nuevo', lote: null }])
    assert.equal(b.lotes.length, 1)
    assert.deepEqual(b.lotes[0].archivos, ['a.ts'])
    assert.deepEqual(b.lotes[0].depende_de, [])
    assert.equal(b.errores.length, 1)
    assert.match(b.errores[0], /H-0002\.md: falta el frontmatter/)
    const tabla = tablaEstado(b)
    assert.match(tabla, /H-0001 {2}nuevo/)
    assert.match(tabla, /L-0001 {2}aprobado {2}pronto {2}S/)
    assert.match(tabla, /ERRORES/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('leerBandeja: archivos y depende_de que no son listas van a errores y el lote se omite', () => {
  const dir = tmp()
  try {
    brief(dir, 'L-0001', { estado: 'aprobado', archivos: 'a.ts' })
    brief(dir, 'L-0002', { estado: 'aprobado', archivos: ['b.ts'], depende_de: 'L-0001' })
    brief(dir, 'L-0003', { estado: 'aprobado', archivos: ['c.ts'], depende_de: ['L-0001'] })
    const b = leerBandeja(dir)
    assert.deepEqual(
      b.lotes.map((l) => l.id),
      ['L-0003'],
    )
    assert.equal(b.errores.length, 2)
    assert.match(b.errores[0], /L-0001[\\/]brief\.md: archivos debe ser una lista \[a, b\]/)
    assert.match(b.errores[1], /L-0002[\\/]brief\.md: depende_de debe ser una lista \[a, b\]/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('choques: archivos en común, migración y núcleo; sin choque si no comparten nada', () => {
  const base = { migracion: false, nucleo: false, depende_de: [] }
  const a = { ...base, id: 'L-0001', archivos: ['x.ts', 'y.ts'] }
  const b = { ...base, id: 'L-0002', archivos: ['y.ts'] }
  const c = { ...base, id: 'L-0003', archivos: ['z.ts'] }
  const m = { ...base, id: 'L-0004', archivos: ['prisma/schema.prisma'], migracion: true }
  const n = { ...base, id: 'L-0005', archivos: ['src/lib/time/index.ts'], nucleo: true }
  assert.deepEqual(choques([a, c]), [])
  assert.deepEqual(choques([a, b]), [
    { a: 'L-0001', b: 'L-0002', motivos: ['archivos en común: y.ts'] },
  ])
  assert.deepEqual(choques([c, m]), [
    { a: 'L-0003', b: 'L-0004', motivos: ['L-0004 trae migración'] },
  ])
  assert.deepEqual(choques([c, n]), [
    { a: 'L-0003', b: 'L-0005', motivos: ['L-0005 toca núcleo compartido'] },
  ])
})

test('vigente: lista los archivos del lote que cambiaron en main desde la auditoría', () => {
  const repo = tmp()
  try {
    git(repo, 'init', '-q', '-b', 'main')
    git(repo, 'config', 'user.email', 'test@example.com')
    git(repo, 'config', 'user.name', 'Test')
    writeFileSync(join(repo, 'a.ts'), '1')
    writeFileSync(join(repo, 'b.ts'), '1')
    git(repo, 'add', '.')
    git(repo, 'commit', '-q', '-m', 'uno')
    const auditado = git(repo, 'rev-parse', '--short', 'HEAD')
    const lote = { id: 'L-0001', commit_auditoria: auditado, archivos: ['a.ts', 'b.ts'] }
    assert.deepEqual(vigente(lote, { cwd: repo }), [])
    writeFileSync(join(repo, 'b.ts'), '2')
    git(repo, 'commit', '-q', '-am', 'dos')
    assert.deepEqual(vigente(lote, { cwd: repo }), ['b.ts'])
    assert.throws(
      () => vigente({ id: 'L-0002', archivos: ['a.ts'] }, { cwd: repo }),
      /falta commit_auditoria/,
    )
    assert.throws(
      () =>
        vigente(
          { id: 'L-0003', commit_auditoria: '--output=/tmp/x', archivos: ['a.ts'] },
          { cwd: repo },
        ),
      /commit_auditoria no válido/,
    )
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('bandejaRoot: la misma .bandeja desde el checkout principal y desde un worktree', () => {
  const repo = tmp()
  try {
    git(repo, 'init', '-q', '-b', 'main')
    git(repo, 'config', 'user.email', 'test@example.com')
    git(repo, 'config', 'user.name', 'Test')
    writeFileSync(join(repo, 'a.ts'), '1')
    git(repo, 'add', '.')
    git(repo, 'commit', '-q', '-m', 'uno')
    const wt = join(repo, '.worktrees', 'w1')
    git(repo, 'worktree', 'add', '-q', wt, '-b', 'w1')
    assert.equal(bandejaRoot({ cwd: repo }), join(repo, '.bandeja'))
    assert.equal(bandejaRoot({ cwd: wt }), join(repo, '.bandeja'))
    assert.equal(bandejaRoot({ cwd: repo, override: 'otra' }), join(repo, 'otra'))
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})
