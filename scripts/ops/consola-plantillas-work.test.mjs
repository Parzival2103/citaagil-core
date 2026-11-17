import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  TOPE_DATOS,
  TOPE_PLANTILLA,
  dirTipo,
  escribirPlantilla,
  estadoPlantillas,
  rutaDescarga,
  rutaEjemplo,
} from './consola/plantillas-work.mjs'

const EJEMPLOS = join(import.meta.dirname, 'consola/plantillas-ejemplo')
const tmp = () => mkdtempSync(join(tmpdir(), 'plantillas-work-'))
const txt = (s) => Buffer.from(s, 'utf8')

test('dirTipo: cliente validado y tipo de la lista cerrada', () => {
  const raiz = tmp()
  try {
    assert.equal(dirTipo(raiz, 'c1', 'contrato'), join(raiz, 'c1', 'contrato'))
    assert.equal(dirTipo(raiz, 'c1', 'estado-de-cuenta'), join(raiz, 'c1', 'estado-de-cuenta'))
    for (const [c, t] of [
      ['C1', 'contrato'],
      ['..', 'contrato'],
      ['c1/..', 'contrato'],
      ['c1', 'contract'],
      ['c1', '../contrato'],
      ['c1', ''],
      ['c1', 'recibo/..'],
    ])
      assert.throws(() => dirTipo(raiz, c, t), undefined, `${c} ${t}`)
    assert.deepEqual(readdirSync(raiz), [])
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('escribirPlantilla: escribe los dos archivos en 0600 bajo carpetas 0700', () => {
  const raiz = tmp()
  try {
    escribirPlantilla(raiz, 'c1', 'recibo', {
      plantilla: txt('Recibo {{folio}} — señal\n'),
      datos: txt('{"titulo":"Recibo"}'),
    })
    const d = join(raiz, 'c1', 'recibo')
    assert.equal(readFileSync(join(d, 'plantilla.txt'), 'utf8'), 'Recibo {{folio}} — señal\n')
    assert.equal(readFileSync(join(d, 'datos.json'), 'utf8'), '{"titulo":"Recibo"}')
    assert.equal(statSync(d).mode & 0o777, 0o700)
    assert.equal(statSync(join(raiz, 'c1')).mode & 0o777, 0o700)
    assert.equal(statSync(join(d, 'plantilla.txt')).mode & 0o777, 0o600)
    // Uno solo reemplaza ese y deja el otro.
    escribirPlantilla(raiz, 'c1', 'recibo', { datos: txt('{"titulo":"Otro"}') })
    assert.equal(readFileSync(join(d, 'plantilla.txt'), 'utf8'), 'Recibo {{folio}} — señal\n')
    assert.equal(readFileSync(join(d, 'datos.json'), 'utf8'), '{"titulo":"Otro"}')
    assert.deepEqual(readdirSync(d).sort(), ['datos.json', 'plantilla.txt'])
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('escribirPlantilla: topes, UTF-8, JSON y nada a medias', () => {
  const raiz = tmp()
  const d = join(raiz, 'c1', 'contrato')
  try {
    const malos = [
      { plantilla: Buffer.alloc(TOPE_PLANTILLA + 1, 0x61) },
      { plantilla: Buffer.from([0x48, 0xc3, 0x28]) }, // UTF-8 inválido
      { datos: Buffer.alloc(TOPE_DATOS + 1, 0x20) },
      { datos: txt('{"titulo":') },
      { datos: Buffer.from([0x7b, 0xff, 0x7d]) },
      // Uno bueno y otro malo: no se escribe ninguno.
      { plantilla: txt('bien'), datos: txt('mal') },
      {},
    ]
    for (const m of malos) assert.throws(() => escribirPlantilla(raiz, 'c1', 'contrato', m))
    assert.ok(!existsSync(join(d, 'plantilla.txt')))
    assert.ok(!existsSync(join(d, 'datos.json')))
    // Justo en el tope sí.
    escribirPlantilla(raiz, 'c1', 'contrato', { plantilla: Buffer.alloc(TOPE_PLANTILLA, 0x61) })
    assert.equal(statSync(join(d, 'plantilla.txt')).size, TOPE_PLANTILLA)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('escribirPlantilla: un enlace simbólico en la carpeta del cliente o del tipo no se sigue', () => {
  const raiz = tmp()
  const fuera = tmp()
  try {
    mkdirSync(join(raiz, 'c1'), { recursive: true })
    symlinkSync(fuera, join(raiz, 'c1', 'contrato'))
    assert.throws(() => escribirPlantilla(raiz, 'c1', 'contrato', { plantilla: txt('x') }))
    symlinkSync(fuera, join(raiz, 'c2'))
    assert.throws(() => escribirPlantilla(raiz, 'c2', 'recibo', { plantilla: txt('x') }))
    assert.deepEqual(readdirSync(fuera), [])
  } finally {
    rmSync(raiz, { recursive: true, force: true })
    rmSync(fuera, { recursive: true, force: true })
  }
})

test('estadoPlantillas: qué hay por tipo, sin crear nada', () => {
  const raiz = tmp()
  try {
    const vacio = estadoPlantillas(raiz, 'c1')
    assert.deepEqual(Object.keys(vacio), ['contrato', 'recibo', 'estado-de-cuenta'])
    for (const e of Object.values(vacio))
      assert.deepEqual(e, { plantilla: false, datos: false, prueba: false })
    assert.deepEqual(readdirSync(raiz), [])
    escribirPlantilla(raiz, 'c1', 'contrato', { plantilla: txt('x'), datos: txt('{}') })
    writeFileSync(join(raiz, 'c1', 'contrato', 'prueba.pdf'), '%PDF')
    mkdirSync(join(raiz, 'c1', 'recibo'))
    symlinkSync('/etc/hosts', join(raiz, 'c1', 'recibo', 'plantilla.txt'))
    const e = estadoPlantillas(raiz, 'c1')
    assert.deepEqual(e.contrato, { plantilla: true, datos: true, prueba: true })
    assert.deepEqual(e.recibo, { plantilla: false, datos: false, prueba: false })
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
})

test('rutaDescarga: solo los tres archivos, solo archivos regulares dentro de la carpeta', () => {
  const raiz = tmp()
  const fuera = tmp()
  try {
    escribirPlantilla(raiz, 'c1', 'contrato', { plantilla: txt('x'), datos: txt('{}') })
    const d = join(raiz, 'c1', 'contrato')
    assert.equal(rutaDescarga(raiz, 'c1', 'contrato', 'plantilla.txt'), join(d, 'plantilla.txt'))
    assert.equal(rutaDescarga(raiz, 'c1', 'contrato', 'datos.json'), join(d, 'datos.json'))
    assert.equal(rutaDescarga(raiz, 'c1', 'contrato', 'prueba.pdf'), null) // no existe
    for (const a of ['../../c1/contrato/datos.json', '.env', 'otro.txt', ''])
      assert.equal(rutaDescarga(raiz, 'c1', 'contrato', a), null, a)
    assert.equal(rutaDescarga(raiz, 'C1', 'contrato', 'datos.json'), null)
    assert.equal(rutaDescarga(raiz, 'c1', 'contract', 'datos.json'), null)
    // Enlaces: el archivo, o la carpeta del tipo, apuntando afuera.
    writeFileSync(join(fuera, 'prueba.pdf'), 'secreto')
    symlinkSync(join(fuera, 'prueba.pdf'), join(d, 'prueba.pdf'))
    assert.equal(rutaDescarga(raiz, 'c1', 'contrato', 'prueba.pdf'), null)
    writeFileSync(join(fuera, 'datos.json'), '{}')
    mkdirSync(join(raiz, 'c1'), { recursive: true })
    symlinkSync(fuera, join(raiz, 'c1', 'recibo'))
    assert.equal(rutaDescarga(raiz, 'c1', 'recibo', 'datos.json'), null)
  } finally {
    rmSync(raiz, { recursive: true, force: true })
    rmSync(fuera, { recursive: true, force: true })
  }
})

test('rutaEjemplo: los dos archivos de cada ejemplo del repositorio, nada más', () => {
  for (const tipo of ['contrato', 'recibo', 'estado-de-cuenta']) {
    for (const a of ['plantilla.txt', 'datos.json']) {
      const r = rutaEjemplo(EJEMPLOS, tipo, a)
      assert.equal(r, join(EJEMPLOS, tipo, a))
      assert.ok(readFileSync(r).length > 0)
    }
    assert.equal(rutaEjemplo(EJEMPLOS, tipo, 'prueba.pdf'), null)
  }
  assert.equal(rutaEjemplo(EJEMPLOS, '..', 'plantilla.txt'), null)
  assert.equal(rutaEjemplo(EJEMPLOS, 'contract', 'plantilla.txt'), null)
  assert.equal(rutaEjemplo(EJEMPLOS, 'contrato', '../recibo/datos.json'), null)
  // Los ejemplos son JSON válido y caben en los topes de subida.
  for (const tipo of ['contrato', 'recibo', 'estado-de-cuenta']) {
    JSON.parse(readFileSync(join(EJEMPLOS, tipo, 'datos.json'), 'utf8'))
    assert.ok(statSync(join(EJEMPLOS, tipo, 'plantilla.txt')).size <= TOPE_PLANTILLA)
    assert.ok(statSync(join(EJEMPLOS, tipo, 'datos.json')).size <= TOPE_DATOS)
  }
})
