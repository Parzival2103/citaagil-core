import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { armar, comoTexto, significado } from './consola/acciones.mjs'
import { principal } from './consola/paginas.mjs'
import { Trabajos, ultimaSalida } from './consola/trabajos.mjs'

// Scripts dobles: anotan sus argumentos en $LLAMADAS/<script> e imprimen algo.
const DOBLE = (cuerpo) => `#!/usr/bin/env bash
n="$(basename "$0")"
printf '%s\\n' "$*" >> "$LLAMADAS/$n"
${cuerpo}
`
function preparar() {
  const tmp = mkdtempSync(join(tmpdir(), 'consola-acc-'))
  const ops = join(tmp, 'ops')
  const llamadas = join(tmp, 'llamadas')
  const escribir = (n, cuerpo) => {
    const ruta = join(ops, n)
    writeFileSync(ruta, DOBLE(cuerpo))
    chmodSync(ruta, 0o755)
  }
  for (const d of [ops, llamadas]) mkdirSync(d, { recursive: true })
  escribir(
    'alta-remote.sh',
    'echo "alta: $*"; [[ -n "${DORMIR:-}" ]] && sleep "$DORMIR"; exit "${SALIDA_ALTA:-0}"',
  )
  escribir(
    'enlace-propietario.sh',
    'echo "Enlace de un solo uso (30 min): https://x/restablecer?token=SECRETO123"',
  )
  escribir(
    'upgrade-remote.sh',
    'echo "actualizando $1"; [[ -n "${DORMIR:-}" ]] && sleep "$DORMIR"; echo "RESULTADO: actualizado"; exit "${SALIDA_UP:-0}"',
  )
  escribir('dominio-remote.sh', 'echo "dominio $*"')
  // Guarda su entrada estándar y su entorno para comprobar por dónde llegó el token.
  escribir(
    'whatsapp-remote.sh',
    'cat > "$LLAMADAS/whatsapp.entrada"; env > "$LLAMADAS/whatsapp.env"; [[ -n "${DORMIR:-}" ]] && sleep "$DORMIR"; echo "RESULTADO: whatsapp x"; exit "${SALIDA_WA:-0}"',
  )
  return { tmp, ops, llamadas }
}

const ctxDe = (ops) => ({
  ops,
  registro: 'ghcr.io/parzival2103/citaagil',
  instalaciones: [
    { dir: '/srv/citaagil/c1', etiqueta: 'c1' },
    { dir: '/docker/staging-citaagil', etiqueta: 'staging' },
  ],
})

const alta = {
  cliente: 'salonpedro',
  dominio: 'salonpedro.com',
  alias: 'salonpedro.citaagil.com\n\n  www.salonpedro.com  \n',
  version: '1.2.3',
  plan: 'max',
  salones: '6',
  correo: 'pedro@salon.mx',
  nombre: 'Pedro Pérez',
}

const llamadas = (dir, n) => {
  const f = join(dir, n)
  return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean) : []
}

async function hasta(fn, ms = 8000) {
  const fin = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > fin) throw new Error('no se cumplió a tiempo')
    await new Promise((r) => setTimeout(r, 50))
  }
}

const nuevos = (tmp, extra = {}) =>
  new Trabajos({
    rutaEstado: join(tmp, 'estado', 'trabajo.json'),
    dirLogs: join(tmp, 'logs'),
    ...extra,
    env: { ...process.env, LLAMADAS: join(tmp, 'llamadas'), ...extra.env },
  })

test('armar alta-simular: los argumentos exactos, con --alias por línea', () => {
  const ctx = ctxDe('/opt/ops')
  assert.deepEqual(armar('alta-simular', alta, ctx), {
    ok: true,
    cliente: 'salonpedro',
    pasos: [
      {
        script: '/opt/ops/alta-remote.sh',
        args: [
          '--dry-run',
          '--operador',
          'consola',
          '--alias',
          'salonpedro.citaagil.com',
          '--alias',
          'www.salonpedro.com',
          'salonpedro',
          'salonpedro.com',
          'ghcr.io/parzival2103/citaagil:1.2.3',
          'max',
          '6',
          'pedro@salon.mx',
          'Pedro Pérez',
        ],
        largo: false,
        secreto: false,
      },
    ],
  })
  const real = armar('alta', { ...alta, salones: '' }, ctx)
  assert.equal(real.ok, true)
  assert.equal(real.pasos.length, 2)
  assert.equal(real.pasos[0].largo, true)
  assert.equal(real.pasos[0].args[0], '--operador')
  assert.equal(real.pasos[0].args.at(-3), '-')
  assert.deepEqual(real.pasos[1], {
    script: '/opt/ops/enlace-propietario.sh',
    args: ['salonpedro', 'pedro@salon.mx', 'consola'],
    largo: false,
    secreto: true,
  })
})

test('armar: cada regla rechaza con su motivo', () => {
  const ctx = ctxDe('/opt/ops')
  const no = (cambio, re) => {
    const r = armar('alta', { ...alta, ...cambio }, ctx)
    assert.equal(r.ok, false, JSON.stringify(cambio))
    assert.match(r.error, re)
  }
  no({ cliente: 'staging-x' }, /reservado/)
  no({ cliente: 'citaagil2' }, /reservado/)
  no({ cliente: 'Salon' }, /nombre inválido/)
  no({ cliente: 'x; rm -rf /' }, /nombre inválido/)
  no({ cliente: 'a' }, /nombre inválido/)
  no({ dominio: 'https://x.com' }, /dominio inválido/)
  no({ dominio: 'x.com/' }, /dominio inválido/)
  no({ dominio: 'staging.citaagil.com' }, /reservado/)
  no({ alias: 'bien.com\nmal_alias' }, /dominio inválido/)
  no({ alias: 'salonpedro.com' }, /canónico/)
  no({ version: '1.0' }, /versión inválida/)
  no({ version: 'main-abc' }, /versión inválida/)
  no({ plan: 'oro' }, /plan inválido/)
  no({ plan: 'starter', salones: '2' }, /no cuadra/)
  no({ plan: 'max', salones: '4' }, /no cuadra/)
  no({ plan: 'max', salones: '123' }, /no cuadra/)
  no({ correo: 'sin-arroba' }, /correo/)
  no({ nombre: '' }, /nombre del Propietario/)
  no({ nombre: 'a\nb' }, /saltos de línea/)
  no({ nombre: 'x'.repeat(121) }, /1 a 120/)
  assert.equal(armar('alta', { ...alta, version: 'main-abc1234' }, ctx).ok, true)
  assert.equal(armar('alta', { ...alta, plan: 'plus', salones: '3' }, ctx).ok, true)
  assert.equal(armar('borrar', {}, ctx).ok, false)
})

test('comoTexto pone entre comillas lo que lo necesita; un nombre con ; es un solo argumento', () => {
  const r = armar('alta', { ...alta, nombre: "Pedro; rm -rf / O'Hara" }, ctxDe('/opt/ops'))
  assert.equal(r.ok, true)
  assert.equal(r.pasos[0].args.at(-1), "Pedro; rm -rf / O'Hara")
  assert.match(comoTexto(r.pasos[0]), / 'Pedro; rm -rf \/ O'\\''Hara'$/)
  assert.equal(comoTexto({ script: '/o/x.sh', args: ['a b', 'c'] }), "/o/x.sh 'a b' c")
})

test('armar actualizar, enlace y dominio: el dir sale de la lista, nunca del formulario', () => {
  const ctx = ctxDe('/opt/ops')
  assert.equal(armar('actualizar', { cliente: 'nadie', version: '1.2.3' }, ctx).ok, false)
  assert.deepEqual(
    armar('actualizar', { cliente: 'c1', version: '1.2.4', dir: '/etc' }, ctx).pasos[0],
    {
      script: '/opt/ops/upgrade-remote.sh',
      args: ['/srv/citaagil/c1', 'ghcr.io/parzival2103/citaagil:1.2.4', '1.2.4'],
      largo: true,
      secreto: false,
    },
  )
  assert.equal(armar('actualizar', { cliente: 'c1', version: 'v1' }, ctx).ok, false)
  assert.deepEqual(armar('enlace', { cliente: 'c1', correo: 'a@b.mx' }, ctx).pasos[0].args, [
    'c1',
    'a@b.mx',
    'consola',
  ])
  assert.equal(armar('enlace', { cliente: 'otro', correo: 'a@b.mx' }, ctx).ok, false)
  assert.deepEqual(
    armar('dominio', { cliente: 'c1', dominio: 'c1.com', alias: 'on' }, ctx).pasos[0].args,
    ['--alias', '--operador', 'consola', 'c1', 'c1.com'],
  )
  assert.deepEqual(armar('dominio', { cliente: 'c1', dominio: 'c1.com' }, ctx).pasos[0].args, [
    '--operador',
    'consola',
    'c1',
    'c1.com',
  ])
  // staging no es un cliente de $CITAAGIL_ROOT: dominio-remote.sh lo rechazaría.
  assert.match(armar('dominio', { cliente: 'staging', dominio: 'x.com' }, ctx).error, /reservado/)
  assert.equal(armar('dominio', { cliente: 'nadie', dominio: 'x.com' }, ctx).ok, false)
})

test('armar baja-simular y baja: comando exacto, confirmación escrita y directorio nunca del formulario', () => {
  // `prueba` no está en la lista pero su carpeta está en disco (el doble de `existe`): baja a medias.
  const enDisco = new Set(['/srv/citaagil/prueba/.baja', '/srv/citaagil/medias/.env'])
  const ctx = { ...ctxDe('/opt/ops'), raiz: '/srv/citaagil', existe: (r) => enDisco.has(r) }
  const comando = (extra) => [...extra, '--operador', 'consola', '--confirmar', 'prueba', 'prueba']
  assert.deepEqual(armar('baja-simular', { cliente: 'prueba' }, ctx), {
    ok: true,
    cliente: 'prueba',
    pasos: [
      {
        script: '/opt/ops/baja-remote.sh',
        args: comando(['--dry-run']),
        largo: false,
        secreto: false,
      },
    ],
  })
  assert.deepEqual(armar('baja', { cliente: 'prueba', confirmacion: 'prueba' }, ctx), {
    ok: true,
    cliente: 'prueba',
    pasos: [{ script: '/opt/ops/baja-remote.sh', args: comando([]), largo: true, secreto: false }],
  })
  for (const confirmacion of ['Prueba', '', ' prueba', 'prueba ', undefined]) {
    const r = armar('baja', { cliente: 'prueba', confirmacion }, ctx)
    assert.equal(r.ok, false, String(confirmacion))
    assert.match(r.error, /escribe «prueba» para confirmar/)
  }
  // Una lista de la consola o una carpeta con .env también valen; staging y desconocidos, no.
  assert.equal(armar('baja', { cliente: 'c1', confirmacion: 'c1' }, ctx).ok, true)
  assert.equal(armar('baja', { cliente: 'medias', confirmacion: 'medias' }, ctx).ok, true)
  assert.equal(armar('baja', { cliente: 'staging', confirmacion: 'staging' }, ctx).ok, false)
  assert.equal(armar('baja-simular', { cliente: 'staging' }, ctx).ok, false)
  assert.equal(armar('baja', { cliente: 'nadie', confirmacion: 'nadie' }, ctx).ok, false)
  assert.equal(armar('baja', { cliente: '../etc', confirmacion: '../etc' }, ctx).ok, false)
  // Sin `existe` (ctx de otras pruebas) solo vale la lista.
  assert.equal(armar('baja', { cliente: 'prueba', confirmacion: 'prueba' }, ctxDe('/o')).ok, false)
  // La simulación no pide confirmación.
  assert.equal(armar('baja-simular', { cliente: 'c1' }, ctx).ok, true)
})

test('significado según la cabecera de cada script', () => {
  assert.equal(significado('/o/baja-remote.sh', 4), 'falló a medias, volver a correr')
  assert.equal(significado('baja-remote.sh', 0), 'lista')
  assert.equal(significado('baja-remote.sh', 2), 'uso o confirmación distinta')
  assert.match(significado('baja-remote.sh', 3), /se detuvo sin cambiar nada/)
  assert.equal(significado('/o/alta-remote.sh', 4), 'falló a medias, volver a correr')
  assert.equal(significado('/o/upgrade-remote.sh', 3), 'sin cambios')
  assert.equal(significado('dominio-remote.sh', 5), 'se volvió al .env anterior')
  assert.equal(significado('enlace-propietario.sh', 2), 'no existe la instalación')
  assert.equal(significado('enlace-propietario.sh', 1), 'código 1')
  assert.equal(significado('otro.sh', 0), 'código 0')
  assert.equal(significado('alta-remote.sh', null), 'sin código de salida')
  assert.equal(ultimaSalida('x\nSALIDA 3\ny\nSALIDA 0\n'), 0)
  assert.equal(ultimaSalida('nada'), null)
})

test('lanzar alta: corren los dos pasos y el enlace queda solo en memoria', async () => {
  const { tmp, ops, llamadas: ll } = preparar()
  try {
    const tr = nuevos(tmp)
    const r = armar('alta', alta, ctxDe(ops))
    const t = await tr.lanzar('alta', r.cliente, r.pasos)
    assert.match(t.id, /^\d{8}T\d{6}Z-alta-salonpedro$/)
    await hasta(async () => (await tr.enCurso()) === null)
    assert.equal(llamadas(ll, 'alta-remote.sh').length, 1)
    assert.doesNotMatch(llamadas(ll, 'alta-remote.sh')[0], /--dry-run/)
    assert.deepEqual(llamadas(ll, 'enlace-propietario.sh'), ['salonpedro pedro@salon.mx consola'])
    assert.match(tr.secreto(t.id), /SECRETO123/)
    const log = readFileSync(t.bitacora, 'utf8')
    assert.doesNotMatch(log, /SECRETO123/)
    assert.doesNotMatch(log, /restablecer/)
    assert.match(log, /enlace generado \(no se guarda\)/)
    assert.equal(ultimaSalida(log), 0)
    assert.match(log, /SALIDA 0\n== listo\n$/)
    assert.match(log, /^\$ .*alta-remote\.sh --operador consola/m)
    tr.olvidarSecreto(t.id)
    assert.equal(tr.secreto(t.id), null)
    const [h] = tr.historial()
    assert.equal(h.id, t.id)
    assert.equal(h.code, 0)
    assert.equal(h.significado, 'listo')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('un trabajo a la vez, aunque la consola se reinicie; al terminar queda en el historial', async () => {
  const { tmp, ops, llamadas: ll } = preparar()
  try {
    const tr = nuevos(tmp, { env: { DORMIR: '2' } })
    const r = armar('actualizar', { cliente: 'c1', version: '1.2.4' }, ctxDe(ops))
    const t = await tr.lanzar('actualizar', 'c1', r.pasos)
    await assert.rejects(tr.lanzar('actualizar', 'c1', r.pasos), /ocupado/)
    await assert.rejects(tr.simular(armar('alta-simular', alta, ctxDe(ops)).pasos[0]), /ocupado/)
    // Otra consola sobre el mismo trabajo.json también lo ve.
    const otra = nuevos(tmp)
    assert.equal((await otra.enCurso())?.id, t.id)
    await assert.rejects(otra.lanzar('enlace', 'c1', []), /ocupado/)
    assert.equal(otra.leerTrabajo(t.id).corriendo, true)
    await hasta(async () => (await otra.enCurso()) === null)
    assert.equal(llamadas(ll, 'upgrade-remote.sh').length, 1)
    const [h] = otra.historial()
    assert.equal(h.id, t.id)
    assert.equal(h.code, 0)
    assert.equal(h.significado, 'actualizado')
    assert.equal(h.accion, 'actualizar')
    assert.equal(h.cliente, 'c1')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('si la consola se reinicia a mitad del alta, la nueva genera el enlace al terminar', async () => {
  const { tmp, ops, llamadas: ll } = preparar()
  try {
    // La primera consola «muere»: su hijo no le avisa (sin `on`).
    const muda = (...a) => {
      const c = spawn(...a)
      return { pid: c.pid, unref: () => c.unref() }
    }
    const vieja = nuevos(tmp, { spawn: muda, env: { DORMIR: '1' } })
    const r = armar('alta', alta, ctxDe(ops))
    const t = await vieja.lanzar('alta', r.cliente, r.pasos)
    const nueva = nuevos(tmp)
    assert.equal((await nueva.enCurso())?.id, t.id)
    await hasta(async () => (await nueva.enCurso()) === null)
    assert.equal(llamadas(ll, 'enlace-propietario.sh').length, 1)
    assert.match(nueva.secreto(t.id), /SECRETO123/)
    assert.equal(vieja.secreto(t.id), null)
    assert.doesNotMatch(readFileSync(t.bitacora, 'utf8'), /SECRETO123/)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('un paso largo que sale 4 no corre el enlace', async () => {
  const { tmp, ops, llamadas: ll } = preparar()
  try {
    const tr = nuevos(tmp, { env: { SALIDA_ALTA: '4' } })
    const r = armar('alta', alta, ctxDe(ops))
    const t = await tr.lanzar('alta', r.cliente, r.pasos)
    await hasta(async () => (await tr.enCurso()) === null)
    assert.deepEqual(llamadas(ll, 'enlace-propietario.sh'), [])
    assert.equal(tr.secreto(t.id), null)
    const h = tr.leerTrabajo(t.id)
    assert.equal(h.code, 4)
    assert.equal(h.significado, 'falló a medias, volver a correr')
    assert.equal(significado('alta-remote.sh', 4), 'falló a medias, volver a correr')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('lanzar con campos deja datos.json (modo 600) antes del primer paso y leerTrabajo lo devuelve', async () => {
  const { tmp, ops } = preparar()
  try {
    const tr = nuevos(tmp, { env: { DORMIR: '1' } })
    const r = armar('alta', alta, ctxDe(ops))
    const campos = { cliente: 'salonpedro', version: '1.2.3' }
    const t = await tr.lanzar('alta', r.cliente, r.pasos, campos)
    const archivo = join(tmp, 'logs', `${t.id}.datos.json`)
    // El paso largo sigue corriendo (DORMIR): el archivo ya está.
    assert.equal(statSync(archivo).mode & 0o777, 0o600)
    assert.deepEqual(JSON.parse(readFileSync(archivo, 'utf8')), { accion: 'alta', campos })
    assert.deepEqual(tr.leerTrabajo(t.id).datos, { accion: 'alta', campos })
    await hasta(async () => (await tr.enCurso()) === null)
    // El historial solo lista bitácoras.
    assert.deepEqual(
      tr.historial().map((h) => h.id),
      [t.id],
    )
    // Sin campos no hay archivo; con JSON roto, `datos` es null y no se cae.
    writeFileSync(archivo, '{roto')
    assert.equal(tr.leerTrabajo(t.id).datos, null)
    rmSync(archivo)
    assert.equal(tr.leerTrabajo(t.id).datos, null)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('simular corre en memoria y no toma el turno', async () => {
  const { tmp, ops, llamadas: ll } = preparar()
  try {
    const tr = nuevos(tmp)
    const r = await tr.simular(armar('alta-simular', alta, ctxDe(ops)).pasos[0])
    assert.equal(r.code, 0)
    assert.match(r.salida, /alta: --dry-run --operador consola/)
    assert.equal(await tr.enCurso(), null)
    assert.deepEqual(tr.historial(), [])
    assert.equal(llamadas(ll, 'alta-remote.sh').length, 1)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('vigilarTope avisa una sola vez y no mata el proceso', async () => {
  const { tmp, ops } = preparar()
  try {
    let reloj = Date.now()
    const avisos = []
    const tr = nuevos(tmp, {
      // Basta con que siga vivo durante las tres llamadas de abajo (milisegundos).
      env: { DORMIR: '1' },
      ahora: () => reloj,
      alerta: (t) => avisos.push(t),
    })
    const r = armar('actualizar', { cliente: 'c1', version: '1.2.4' }, ctxDe(ops))
    const t = await tr.lanzar('actualizar', 'c1', r.pasos)
    await tr.vigilarTope()
    assert.deepEqual(avisos, [])
    reloj += 31 * 60_000
    await tr.vigilarTope()
    await tr.vigilarTope()
    assert.deepEqual(avisos, ['FALLA consola: actualizar c1 lleva más de 30 min'])
    const vivo = await tr.enCurso()
    assert.equal(vivo?.tarde, true)
    assert.doesNotThrow(() => process.kill(vivo.pid, 0))
    assert.equal(tr.leerTrabajo(t.id).tarde, true)
    await hasta(async () => (await tr.enCurso()) === null)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('leerTrabajo rechaza ids que no son de una bitácora', () => {
  const tr = nuevos(mkdtempSync(join(tmpdir(), 'consola-acc-')))
  assert.equal(tr.leerTrabajo('../../etc/passwd'), null)
  assert.equal(tr.leerTrabajo('20261106T000000Z-alta-nadie'), null)
})

test('armar landing-simular y landing-publicar', () => {
  const { tmp, ops } = preparar()
  try {
    writeFileSync(join(ops, 'landing-work-remote.sh'), DOBLE('echo ok'), { mode: 0o755 })
    const ctx = ctxDe(ops)
    const s = armar('landing-simular', { cliente: 'c1' }, ctx)
    assert.equal(s.ok, true)
    assert.equal(s.pasos[0].script, join(ops, 'landing-work-remote.sh'))
    assert.deepEqual(s.pasos[0].args, ['c1', 'dry-run', 'consola'])
    const p = armar('landing-publicar', { cliente: 'c1' }, ctx)
    assert.deepEqual(p.pasos[0].args, ['c1', 'apply', 'consola'])
    const bad = armar('landing-simular', { cliente: 'nope' }, ctx)
    assert.equal(bad.ok, false)
    assert.equal(significado(join(ops, 'landing-work-remote.sh'), 3), 'lista con avisos')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('armar plantillas: traer, vista previa, publicar y su simulación', () => {
  const ctx = ctxDe('/ops')
  const script = '/ops/plantillas-remote.sh'
  const casos = [
    ['plantillas-traer', 'contrato', 'export'],
    ['plantillas-vista', 'recibo', 'preview'],
    ['plantillas-publicar', 'estado-de-cuenta', 'apply'],
    ['plantillas-publicar-simular', 'contrato', 'dry-run'],
  ]
  for (const [accion, tipo, modo] of casos) {
    const r = armar(accion, { cliente: 'c1', tipo }, ctx)
    assert.equal(r.ok, true, accion)
    assert.equal(r.cliente, 'c1')
    assert.deepEqual(r.pasos, [
      { script, args: ['c1', tipo, modo, 'consola'], largo: true, secreto: false },
    ])
  }
  // staging sí (como la página pública): está en la lista.
  assert.equal(armar('plantillas-traer', { cliente: 'staging', tipo: 'recibo' }, ctx).ok, true)
  // Cliente fuera de la lista, tipo fuera de la lista cerrada: no arma nada.
  for (const campos of [
    { cliente: 'nope', tipo: 'contrato' },
    { cliente: '../c1', tipo: 'contrato' },
    { cliente: 'c1', tipo: 'contract' },
    { cliente: 'c1', tipo: '../recibo' },
    { cliente: 'c1', tipo: 'constructor' },
    { cliente: 'c1' },
  ]) {
    const r = armar('plantillas-vista', campos, ctx)
    assert.equal(r.ok, false, JSON.stringify(campos))
    assert.match(r.error, /no existe la instalación|tipo inválido/)
  }
  assert.equal(significado(script, 0), 'lista')
  assert.match(significado(script, 1), /plantilla|plan/)
  assert.match(significado(script, 75), /CLI/)
})

const TOK = 'tok-prueba-9f3a|x&1234'
const green = {
  cliente: 'c1',
  proveedor: 'greenapi',
  url: 'https://7103.api.greenapi.com',
  instancia: '7103000001',
  apiToken: TOK,
}

test('armar whatsapp: el token va solo en la entrada estándar del paso', () => {
  const ctx = ctxDe('/opt/ops')
  const r = armar('whatsapp', green, ctx)
  assert.equal(r.ok, true)
  assert.equal(r.cliente, 'c1')
  assert.deepEqual(r.pasos, [
    {
      script: '/opt/ops/whatsapp-remote.sh',
      args: ['c1'],
      largo: true,
      secreto: false,
      entrada:
        'WHATSAPP_PROVIDER=greenapi\nGREENAPI_API_URL=https://7103.api.greenapi.com\n' +
        `GREENAPI_ID_INSTANCE=7103000001\nGREENAPI_API_TOKEN=${TOK}\n`,
    },
  ])
  assert.ok(!comoTexto(r.pasos[0]).includes('tok-prueba'))
  // Lebytek sin URL usa la de siempre; instancia con letras, _ y -.
  const l = armar(
    'whatsapp',
    { ...green, proveedor: 'lebytek', url: '', instancia: 'inst_salon-1' },
    ctx,
  )
  assert.equal(
    l.pasos[0].entrada,
    'WHATSAPP_PROVIDER=lebytek\nLEBYTEK_API_URL=https://api.lebytek.com/api/v1\n' +
      `LEBYTEK_INSTANCE_ID=inst_salon-1\nLEBYTEK_API_TOKEN=${TOK}\n`,
  )
  // staging sí (está en la lista).
  assert.deepEqual(armar('whatsapp', { ...green, cliente: 'staging' }, ctx).pasos[0].args, [
    'staging',
  ])
  // Simulado: solo el proveedor; lo demás del formulario se ignora.
  const f = armar('whatsapp', { ...green, proveedor: 'fake' }, ctx)
  assert.equal(f.pasos[0].entrada, 'WHATSAPP_PROVIDER=fake\n')
})

test('armar whatsapp: cada regla rechaza con su motivo y el motivo nunca trae el token', () => {
  const ctx = ctxDe('/opt/ops')
  const casos = [
    [{ proveedor: 'twilio' }, /proveedor/],
    [{ cliente: 'citaagil-x' }, /reservado/],
    [{ cliente: 'nadie' }, /no existe/],
    [{ url: 'http://7103.api.greenapi.com' }, /https/],
    [{ url: 'https://x.com/a b' }, /https/],
    [{ url: '' }, /https/], // Green API no tiene URL por defecto
    [{ instancia: 'inst-1' }, /dígitos/], // Green API: solo dígitos, como la app
    [{ instancia: '' }, /instancia/],
    [{ proveedor: 'lebytek', instancia: 'a/b' }, /instancia/],
    [{ proveedor: 'lebytek', instancia: 'x'.repeat(65) }, /instancia/],
    [{ apiToken: 'corto' }, /token/],
    [{ apiToken: 't'.repeat(257) }, /token/],
    [{ apiToken: 'tok-prueba con-espacio' }, /token/],
    [{ apiToken: 'tok-prueba"comilla' }, /token/],
    [{ apiToken: 'tok-prueba$HOME' }, /token/],
    [{ apiToken: 'tok-prueba\\barra' }, /token/],
  ]
  for (const [cambio, motivo] of casos) {
    const r = armar('whatsapp', { ...green, ...cambio }, ctx)
    assert.equal(r.ok, false, JSON.stringify(cambio))
    assert.match(r.error, motivo, JSON.stringify(cambio))
    assert.ok(!r.error.includes('tok-prueba'), r.error)
  }
})

test('significado de whatsapp-remote.sh', () => {
  assert.equal(significado('/x/whatsapp-remote.sh', 0), 'listo')
  assert.equal(significado('whatsapp-remote.sh', 4), 'no sanó; volvió al .env anterior')
})

test('lanzar whatsapp: el token llega por stdin y no queda en disco, en el entorno ni en la bitácora', async () => {
  const { tmp, ops, llamadas: ll } = preparar()
  try {
    const tr = nuevos(tmp, { env: { DORMIR: '1' } })
    const r = armar('whatsapp', green, ctxDe(ops))
    const t = await tr.lanzar('whatsapp', r.cliente, r.pasos, {
      proveedor: 'greenapi',
      instancia: '7103000001',
    })
    // Mientras corre: trabajo.json no lleva la entrada.
    const enDisco = readFileSync(join(tmp, 'estado', 'trabajo.json'), 'utf8')
    assert.ok(!enDisco.includes('tok-prueba'))
    assert.ok(!JSON.stringify(t).includes('tok-prueba'))
    await hasta(async () => (await tr.enCurso()) === null)
    assert.equal(readFileSync(join(ll, 'whatsapp.entrada'), 'utf8'), r.pasos[0].entrada)
    assert.ok(!readFileSync(join(ll, 'whatsapp.env'), 'utf8').includes('tok-prueba'))
    assert.deepEqual(llamadas(ll, 'whatsapp-remote.sh'), ['c1'])
    const log = readFileSync(t.bitacora, 'utf8')
    assert.ok(!log.includes('tok-prueba'), log)
    assert.match(log, /SALIDA 0\n== listo\n$/)
    const datos = readFileSync(join(tmp, 'logs', `${t.id}.datos.json`), 'utf8')
    assert.ok(!datos.includes('tok-prueba'))
    assert.deepEqual(JSON.parse(datos), {
      accion: 'whatsapp',
      campos: { proveedor: 'greenapi', instancia: '7103000001' },
    })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

// Grupo de avisos (avisos-del-sistema §7): el id no es un secreto; el script vuelve a validar.
const GRUPO_ID = '120363430624584328@g.us'

test('armar grupo: el id va por la entrada estándar de whatsapp-remote.sh', () => {
  const ctx = ctxDe('/opt/ops')
  const r = armar('grupo', { cliente: 'c1', grupo: GRUPO_ID }, ctx)
  assert.equal(r.ok, true)
  assert.equal(r.cliente, 'c1')
  assert.deepEqual(r.pasos, [
    {
      script: '/opt/ops/whatsapp-remote.sh',
      args: ['c1'],
      largo: true,
      secreto: false,
      entrada: `WHATSAPP_GROUP_ID=${GRUPO_ID}\n`,
    },
  ])
  // Con guion y sufijo numérico (grupos viejos) y con espacios alrededor (se recortan).
  const v = armar('grupo', { cliente: 'c1', grupo: '  120363999999999999-1600000000@g.us ' }, ctx)
  assert.equal(v.pasos[0].entrada, 'WHATSAPP_GROUP_ID=120363999999999999-1600000000@g.us\n')
  // staging sí (está en la lista).
  assert.deepEqual(armar('grupo', { cliente: 'staging', grupo: GRUPO_ID }, ctx).pasos[0].args, [
    'staging',
  ])
})

test('armar grupo: quitar manda WHATSAPP_GROUP_ID=- y no exige id', () => {
  const ctx = ctxDe('/opt/ops')
  const r = armar('grupo', { cliente: 'c1', quitar: '1' }, ctx)
  assert.equal(r.ok, true)
  assert.equal(r.pasos[0].entrada, 'WHATSAPP_GROUP_ID=-\n')
  assert.equal(r.pasos[0].script, '/opt/ops/whatsapp-remote.sh')
  // Con quitar, lo que haya en la caja se ignora.
  assert.equal(
    armar('grupo', { cliente: 'c1', quitar: '1', grupo: '123@c.us' }, ctx).pasos[0].entrada,
    'WHATSAPP_GROUP_ID=-\n',
  )
  // Otro valor de `quitar` no quita: se valida el id.
  assert.equal(armar('grupo', { cliente: 'c1', quitar: '0' }, ctx).ok, false)
})

test('armar grupo: cada regla rechaza con su motivo', () => {
  const ctx = ctxDe('/opt/ops')
  const casos = [
    [{ grupo: '123@c.us' }, /grupo inválido/], // chat individual
    [{ grupo: '' }, /grupo inválido/], // vacío sin quitar
    [{ grupo: undefined }, /grupo inválido/],
    [{ grupo: '1203634306 @g.us' }, /grupo inválido/], // espacio
    [{ grupo: '12345@g.us' }, /grupo inválido/], // menos de 8 dígitos
    [{ grupo: '1203634306@G.US' }, /grupo inválido/],
    [{ grupo: '1203634306@g.us\nWHATSAPP_PROVIDER=fake' }, /grupo inválido/], // otra línea
    [{ grupo: '"1203634306@g.us"' }, /grupo inválido/],
    [{ grupo: '--' }, /grupo inválido/],
    [{ cliente: 'citaagil-x' }, /reservado/],
    [{ cliente: 'nadie' }, /no existe/],
    [{ cliente: '../c1' }, /nombre inválido/],
  ]
  for (const [cambio, motivo] of casos) {
    const r = armar('grupo', { cliente: 'c1', grupo: GRUPO_ID, ...cambio }, ctx)
    assert.equal(r.ok, false, JSON.stringify(cambio))
    assert.match(r.error, motivo, JSON.stringify(cambio))
  }
})

test('armar grupo-prueba: grupo-prueba-remote.sh con solo el cliente, sin entrada', () => {
  const ctx = ctxDe('/opt/ops')
  const r = armar('grupo-prueba', { cliente: 'c1' }, ctx)
  assert.equal(r.ok, true)
  assert.equal(r.cliente, 'c1')
  assert.deepEqual(r.pasos, [
    { script: '/opt/ops/grupo-prueba-remote.sh', args: ['c1'], largo: false, secreto: false },
  ])
  assert.equal(comoTexto(r.pasos[0]), '/opt/ops/grupo-prueba-remote.sh c1')
  assert.equal(armar('grupo-prueba', { cliente: 'staging' }, ctx).pasos[0].args[0], 'staging')
  for (const cliente of ['nadie', 'citaagil-x', '../c1', '']) {
    assert.equal(armar('grupo-prueba', { cliente }, ctx).ok, false, cliente)
  }
})

test('comoTexto de grupo: el comando lleva solo el cliente; el id va por la entrada estándar', () => {
  const r = armar('grupo', { cliente: 'c1', grupo: GRUPO_ID }, ctxDe('/opt/ops'))
  assert.equal(comoTexto(r.pasos[0]), '/opt/ops/whatsapp-remote.sh c1')
  assert.ok(!comoTexto(r.pasos[0]).includes('@g.us'))
})

test('significado de grupo-prueba-remote.sh', () => {
  assert.equal(significado('/x/grupo-prueba-remote.sh', 0), 'aceptado')
  assert.equal(significado('grupo-prueba-remote.sh', 1), 'rechazado o sin grupo')
  assert.equal(significado('grupo-prueba-remote.sh', 2), 'uso')
  assert.equal(significado('grupo-prueba-remote.sh', 3), 'no existe u otra operación en curso')
})

test('armar vitrina-publicar exige contenido.json y arma la imagen', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'consola-acc-'))
  try {
    const work = join(tmp, 'vitrina-work')
    mkdirSync(join(work, 'luna'), { recursive: true })
    const ctx = { ...ctxDe(join(tmp, 'ops')), vitrinaWork: work, existe: existsSync }
    const campos = {
      etiqueta: 'luna',
      dominio: 'luna.prueba.test',
      empresa: 'Jardín de Luna',
      capacidad: '80',
      zona: 'America/Monterrey',
      version: 'main-26d6442',
    }
    const falta = armar('vitrina-publicar', campos, ctx)
    assert.equal(falta.ok, false)
    writeFileSync(join(work, 'luna', 'contenido.json'), '{}')
    const pub = armar('vitrina-publicar', campos, ctx)
    assert.equal(pub.ok, true)
    assert.equal(pub.cliente, 'luna')
    assert.ok(pub.pasos[0].script.endsWith('vitrina-publicar.sh'))
    assert.deepEqual(pub.pasos[0].args, [
      'luna',
      'luna.prueba.test',
      'Jardín de Luna',
      '80',
      'America/Monterrey',
      'apply',
      'consola',
      'ghcr.io/parzival2103/citaagil:main-26d6442',
    ])
    const sim = armar('vitrina-publicar-simular', campos, ctx)
    assert.equal(sim.pasos[0].args[5], 'dry-run')
    assert.equal(
      significado(pub.pasos[0].script, 3),
      'simulación con avisos o el dominio no apunta',
    )
    assert.equal(
      armar('vitrina-publicar', { ...campos, dominio: 'https://luna.test' }, ctx).ok,
      false,
    )
    const bajaMal = armar('vitrina-baja', { etiqueta: 'luna', dominio: 'luna.prueba.test' }, ctx)
    assert.equal(bajaMal.ok, false)
    const baja = armar(
      'vitrina-baja',
      { etiqueta: 'luna', dominio: 'luna.prueba.test', confirmacion: 'luna' },
      ctx,
    )
    assert.equal(baja.ok, true)
    assert.ok(baja.pasos[0].script.endsWith('vitrina-baja.sh'))
    assert.deepEqual(baja.pasos[0].args, ['luna', 'luna.prueba.test', 'apply', 'consola'])
    assert.equal(
      armar('vitrina-baja-simular', { etiqueta: 'luna', dominio: 'luna.prueba.test' }, ctx).pasos[0]
        .args[2],
      'dry-run',
    )
    assert.equal(significado(baja.pasos[0].script, 3), 'se detuvo sin cambiar nada')
    const html = principal({
      token: 't',
      toma: { hora: null, tomando: false, error: null, filas: [] },
      avisos: [],
      enCurso: null,
      historial: [],
      fichas: {},
      zona: 'America/Monterrey',
      vitrinas: [
        {
          etiqueta: 'luna',
          estado: { tieneJson: true, fotos: ['1.jpg'] },
          ficha: {
            dominio: 'luna.prueba.test',
            empresa: 'Jardín de Luna',
            capacidad: '80',
            zona: 'America/Monterrey',
            version: 'main-26d6442',
          },
        },
      ],
    })
    assert.match(html, /luna\.prueba\.test/)
    assert.match(html, /Dar de baja/)
    assert.match(html, /Publicar de nuevo/)
    assert.match(html, /name="accion" value="vitrina-baja"/)
    const sinFicha = principal({
      token: 't',
      toma: { hora: null, tomando: false, error: null, filas: [] },
      avisos: [],
      enCurso: null,
      historial: [],
      fichas: {},
      zona: 'America/Monterrey',
      vitrinas: [{ etiqueta: 'sol', estado: { tieneJson: true, fotos: [] }, ficha: null }],
    })
    assert.doesNotMatch(sinFicha, /value="vitrina-baja"/)
    assert.match(sinFicha, /Publícala una vez/)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
