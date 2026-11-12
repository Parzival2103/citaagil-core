import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  existsSync,
  statSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  nombreFotoSeguro,
  dirTrabajo,
  asegurarTrabajo,
  estadoTrabajo,
  escribirContenidoJson,
  escribirFotos,
  prepararCorrida,
} from './consola/landing-work.mjs'

function tmp() {
  return mkdtempSync(join(tmpdir(), 'landing-work-'))
}

test('nombreFotoSeguro acepta y rechaza', () => {
  assert.equal(nombreFotoSeguro('a.jpg'), 'a.jpg')
  assert.equal(nombreFotoSeguro('../x.jpg'), null)
  assert.equal(nombreFotoSeguro('.hidden'), null)
  assert.equal(nombreFotoSeguro('x.heic'), null)
  assert.equal(nombreFotoSeguro('x.HEIF'), null)
  assert.equal(nombreFotoSeguro('foto 1.jpg'), null)
  assert.equal(nombreFotoSeguro('a'.repeat(121) + '.jpg'), null)
})

test('escribirContenidoJson valida y escribe', () => {
  const raiz = tmp()
  try {
    escribirContenidoJson(raiz, 'c1', Buffer.from('{"ok":1}', 'utf8'))
    assert.equal(readFileSync(join(raiz, 'c1', 'contenido.json'), 'utf8'), '{"ok":1}')
    assert.throws(() => escribirContenidoJson(raiz, 'c1', Buffer.from('not-json', 'utf8')))
    assert.throws(() => escribirContenidoJson(raiz, 'c1', Buffer.alloc(1 * 1024 * 1024 + 1)))
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('escribirFotos reemplaza, topes y lote atómico', () => {
  const raiz = tmp()
  try {
    escribirFotos(raiz, 'c1', [{ nombre: 'a.jpg', cuerpo: Buffer.from('uno') }])
    escribirFotos(raiz, 'c1', [{ nombre: 'a.jpg', cuerpo: Buffer.from('dos') }])
    assert.equal(readFileSync(join(raiz, 'c1', 'fotos', 'a.jpg'), 'utf8'), 'dos')

    assert.throws(() =>
      escribirFotos(raiz, 'c1', [
        { nombre: 'grande.jpg', cuerpo: Buffer.alloc(10 * 1024 * 1024 + 1) },
      ]),
    )
    assert.ok(!existsSync(join(raiz, 'c1', 'fotos', 'grande.jpg')))

    const muchos = Array.from({ length: 40 }, (_, i) => ({
      nombre: `f${i}.jpg`,
      cuerpo: Buffer.from(String(i)),
    }))
    // Cliente limpio: 40 fotos exactas; una más debe fallar sin escribir.
    escribirFotos(raiz, 'c2', muchos)
    assert.throws(() =>
      escribirFotos(raiz, 'c2', [{ nombre: 'extra.jpg', cuerpo: Buffer.from('x') }]),
    )
    assert.ok(!existsSync(join(raiz, 'c2', 'fotos', 'extra.jpg')))
    assert.equal(readdirSync(join(raiz, 'c2', 'fotos')).length, 40)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('prepararCorrida copia work y rechaza symlink', () => {
  const raiz = tmp()
  const landing = join(raiz, 'landing')
  const work = join(raiz, 'work')
  try {
    escribirContenidoJson(work, 'c1', Buffer.from('{"v":1}', 'utf8'))
    escribirFotos(work, 'c1', [{ nombre: 'a.jpg', cuerpo: Buffer.from('foto') }])
    const corrida = prepararCorrida({
      raizWork: work,
      raizLanding: landing,
      cliente: 'c1',
      ahora: () => Date.UTC(2026, 10, 12, 20, 0, 0),
    })
    assert.equal(corrida, '20261112T200000Z')
    const dest = join(landing, 'c1', corrida)
    assert.equal(readFileSync(join(dest, 'contenido.json'), 'utf8'), '{"v":1}')
    assert.equal(readFileSync(join(dest, 'fotos', 'a.jpg'), 'utf8'), 'foto')
    assert.equal(readFileSync(join(work, 'c1', 'contenido.json'), 'utf8'), '{"v":1}')
    assert.equal(statSync(dest).mode & 0o777, 0o700)

    symlinkSync(join(work, 'c1', 'fotos', 'a.jpg'), join(work, 'c1', 'fotos', 'link.jpg'))
    assert.throws(() =>
      prepararCorrida({
        raizWork: work,
        raizLanding: landing,
        cliente: 'c1',
        ahora: () => Date.UTC(2026, 10, 12, 20, 0, 1),
      }),
    )
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('cliente inválido no escribe', () => {
  const raiz = tmp()
  try {
    assert.throws(() => dirTrabajo(raiz, 'Staging'))
    assert.throws(() => escribirContenidoJson(raiz, 'Staging', Buffer.from('{}')))
    assert.deepEqual(readdirSync(raiz), [])
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('estadoTrabajo y asegurarTrabajo', () => {
  const raiz = tmp()
  try {
    const e0 = estadoTrabajo(raiz, 'c1')
    assert.equal(e0.tieneJson, false)
    assert.deepEqual(e0.fotos, [])
    const { dir, fotos } = asegurarTrabajo(raiz, 'c1')
    assert.ok(dir.endsWith(join('c1')))
    assert.ok(existsSync(fotos))
    escribirContenidoJson(raiz, 'c1', Buffer.from('{"a":1}'))
    escribirFotos(raiz, 'c1', [{ nombre: 'b.png', cuerpo: Buffer.from('x') }])
    const e1 = estadoTrabajo(raiz, 'c1')
    assert.equal(e1.tieneJson, true)
    assert.equal(e1.jsonBytes, 7)
    assert.ok(typeof e1.jsonMtimeMs === 'number')
    assert.deepEqual(e1.fotos, ['b.png'])
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})
