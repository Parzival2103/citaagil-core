import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  avisosFicha,
  diasEntre,
  guardarFichas,
  hoyEn,
  leerFichas,
  validarFicha,
} from './consola/fichas.mjs'

const completa = {
  nombre: '  Pedro Salón  ',
  telefono: '664 123 4567',
  correo: 'pedro@salon.mx',
  plan: 'max (prueba)',
  precio: '1500 MXN/mes',
  pruebaHasta: '2026-11-20',
  dia: '5',
  pagadoHasta: '2026-12-05',
  notas: 'Llamar los lunes',
}

test('validarFicha: forma guardada, espacios recortados', () => {
  assert.deepEqual(validarFicha(completa), {
    ok: true,
    ficha: {
      contacto: { nombre: 'Pedro Salón', telefono: '664 123 4567', correo: 'pedro@salon.mx' },
      trato: { plan: 'max (prueba)', precio: '1500 MXN/mes' },
      pruebaHasta: '2026-11-20',
      cobro: { dia: 5, pagadoHasta: '2026-12-05' },
      notas: 'Llamar los lunes',
    },
  })
})

test('validarFicha conserva bajaEl (AAAA-MM-DD) y solo lo guarda si viene', () => {
  const r = validarFicha({ ...completa, bajaEl: '2026-11-11' })
  assert.equal(r.ok, true)
  assert.equal(r.ficha.bajaEl, '2026-11-11')
  assert.equal(Object.hasOwn(validarFicha(completa).ficha, 'bajaEl'), false)
  assert.equal(validarFicha({ bajaEl: '2026-02-30' }).ok, false)
  assert.equal(validarFicha({ bajaEl: 'ayer' }).ok, false)
})

test('avisosFicha: una ficha con bajaEl no genera avisos de prueba ni de cobro', () => {
  const vencida = { pruebaHasta: '2026-11-05', cobro: { pagadoHasta: '2026-10-01' } }
  assert.equal(avisosFicha('c1', vencida, '2026-11-11').length, 2)
  assert.deepEqual(avisosFicha('c1', { ...vencida, bajaEl: '2026-11-01' }, '2026-11-11'), [])
})

test('validarFicha: vacía queda en blanco y el día en null', () => {
  assert.deepEqual(validarFicha({}), {
    ok: true,
    ficha: {
      contacto: { nombre: '', telefono: '', correo: '' },
      trato: { plan: '', precio: '' },
      pruebaHasta: '',
      cobro: { dia: null, pagadoHasta: '' },
      notas: '',
    },
  })
})

test('validarFicha: cada regla rechaza con su motivo', () => {
  const mal = (cambio, re) => {
    const r = validarFicha({ ...completa, ...cambio })
    assert.equal(r.ok, false, JSON.stringify(cambio))
    assert.match(r.error, re)
  }
  mal({ nombre: 'x'.repeat(121) }, /nombre/)
  mal({ telefono: '1'.repeat(31) }, /telefono/)
  mal({ correo: 'a@b.c' + 'x'.repeat(200) }, /correo/)
  mal({ plan: 'p'.repeat(41) }, /plan/)
  mal({ precio: '1'.repeat(61) }, /precio/)
  mal({ notas: 'n'.repeat(5001) }, /notas/)
  mal({ correo: 'sin-arroba' }, /correo/)
  mal({ correo: 'a@b' }, /correo/)
  mal({ pruebaHasta: '2026-02-30' }, /pruebaHasta/)
  mal({ pruebaHasta: '20/11/2026' }, /pruebaHasta/)
  mal({ pagadoHasta: '2026-13-01' }, /pagadoHasta/)
  for (const dia of ['0', '29', '1.5', 'cinco', '-3']) mal({ dia }, /día/)
  // En el tope exacto sí pasa.
  assert.equal(validarFicha({ ...completa, nombre: 'x'.repeat(120), dia: '28' }).ok, true)
  assert.equal(validarFicha({ ...completa, pruebaHasta: '2028-02-29' }).ok, true)
})

test('avisosFicha con hoy fijo 2026-11-06', () => {
  const hoy = '2026-11-06'
  const prueba = (pruebaHasta) => avisosFicha('c1', { pruebaHasta, cobro: {} }, hoy)
  assert.deepEqual(prueba('2026-11-06'), ['La prueba de c1 vence hoy'])
  assert.deepEqual(prueba('2026-11-07'), ['La prueba de c1 vence en 1 día (2026-11-07)'])
  assert.deepEqual(prueba('2026-11-13'), ['La prueba de c1 vence en 7 días (2026-11-13)'])
  assert.deepEqual(prueba('2026-11-14'), [])
  assert.deepEqual(prueba('2026-11-05'), ['La prueba de c1 venció el 2026-11-05'])
  assert.deepEqual(prueba(''), [])
  assert.deepEqual(avisosFicha('c1', { cobro: { pagadoHasta: '2026-11-05' } }, hoy), [
    'Cobro de c1 vencido desde el 2026-11-05',
  ])
  assert.deepEqual(avisosFicha('c1', { cobro: { pagadoHasta: '2026-11-06' } }, hoy), [])
  assert.deepEqual(avisosFicha('c1', undefined, hoy), [])
})

test('hoyEn y diasEntre', () => {
  assert.equal(hoyEn('America/Monterrey', new Date('2026-11-07T05:30:00Z')), '2026-11-06')
  assert.equal(hoyEn('America/Monterrey', new Date('2026-11-07T06:30:00Z')), '2026-11-07')
  assert.equal(diasEntre('2026-11-06', '2026-11-13'), 7)
  assert.equal(diasEntre('2026-11-06', '2026-11-05'), -1)
  assert.equal(diasEntre('2026-12-31', '2027-01-01'), 1)
})

test('guardarFichas y leerFichas: ida y vuelta, archivo 600 y carpeta 700', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'fichas-'))
  try {
    const ruta = join(tmp, 'consola', 'clientes.json')
    assert.deepEqual(await leerFichas(ruta), {})
    const todas = { c1: validarFicha(completa).ficha }
    await guardarFichas(ruta, todas)
    assert.deepEqual(await leerFichas(ruta), todas)
    assert.equal(statSync(ruta).mode & 0o777, 0o600)
    assert.equal(statSync(join(tmp, 'consola')).mode & 0o777, 0o700)
    // Una segunda escritura reemplaza sin dejar temporales.
    await guardarFichas(ruta, { ...todas, c2: validarFicha({}).ficha })
    assert.deepEqual(Object.keys(await leerFichas(ruta)), ['c1', 'c2'])
    assert.equal(statSync(ruta).mode & 0o777, 0o600)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('leerFichas de un JSON roto lanza un error y el archivo sigue igual', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'fichas-'))
  try {
    const ruta = join(tmp, 'clientes.json')
    writeFileSync(ruta, '{"c1": {"notas": "a medias"')
    await assert.rejects(leerFichas(ruta), /no es JSON válido/)
    assert.equal(readFileSync(ruta, 'utf8'), '{"c1": {"notas": "a medias"')
    writeFileSync(ruta, '[1, 2]')
    await assert.rejects(leerFichas(ruta), /no es un objeto/)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
