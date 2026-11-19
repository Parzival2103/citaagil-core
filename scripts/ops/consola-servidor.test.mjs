import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crearToma, fila } from './consola/metricas.mjs'
import { hoyEn } from './consola/fichas.mjs'
import { esc } from './consola/html.mjs'
import { CAMPOS } from './consola/paginas.mjs'
import { crearServidor } from './consola/servidor.mjs'
import { Trabajos } from './consola/trabajos.mjs'

const TOKEN = 'a'.repeat(64)
let tmp, ops, ll, srv, p, fichasRuta

const DOBLE = (cuerpo) => `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$LLAMADAS/$(basename "$0")"
${cuerpo}
`

function datos(etiqueta, dir, puerto, version) {
  return {
    dir,
    etiqueta,
    env: {
      APP_URL: `https://${etiqueta}.citaagil.com`,
      WEB_PORT: String(puerto),
      PLAN: 'max',
      WHATSAPP_PROVIDER: 'greenapi',
      GREENAPI_API_URL: 'https://7103.api.greenapi.com',
      GREENAPI_ID_INSTANCE: '7103000001',
    },
    whatsapp: {
      v: 1,
      provider: 'greenapi',
      instance: '7103000001',
      state: 'waiting_qr',
      detail: null,
    },
    health: { http: 200, status: 'ok', version, maintenance: false, migration: 'ok' },
    check: { counts: { dlq: 0, uncertainOld: 0, documentsBad: 0 }, problems: [] },
    stats: { error: 'sin dato' },
    estados: [],
    respaldo: { local: Date.now(), subida: Date.now() },
    ensayo: null,
    ramMb: 300,
  }
}

const instalaciones = [
  { dir: '/srv/citaagil/c1', etiqueta: 'c1' },
  { dir: '/docker/staging-citaagil', etiqueta: 'staging' },
]
const HORA = Date.parse('2026-11-06T18:30:00Z') // 12:30 en Monterrey
// `whatsapp status --json` de c1 ya trae el grupo de avisos; el de staging, no.
const GRUPO_C1 = '120363430624584328@g.us'
// `templates status --json` de c1: contrato en v3 con layout 2; recibo en v1; sin estado de cuenta.
const PLANTILLAS_C1 = [
  { kind: 'contract', version: 3, layoutVersion: 2, fecha: '2026-11-06T17:00:00.000Z' },
  { kind: 'receipt', version: 1, layoutVersion: 1, fecha: '2026-10-01T17:00:00.000Z' },
]
const metricas = {
  pedidas: 0,
  ultima: () => ({
    hora: HORA,
    filas: [
      fila(
        {
          ...datos('c1', '/srv/citaagil/c1', 3101, '1.2.3'),
          plantillas: PLANTILLAS_C1,
          whatsapp: { ...datos('c1', '', 0, '').whatsapp, group: GRUPO_C1 },
        },
        HORA,
      ),
      fila(datos('staging', '/docker/staging-citaagil', 3040, 'main-abc1234'), HORA),
    ],
    instalaciones,
    error: null,
    tomando: false,
  }),
  actualizar() {
    this.pedidas++
  },
}

before(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'consola-srv-'))
  ops = join(tmp, 'ops')
  ll = join(tmp, 'llamadas')
  for (const d of [ops, ll]) mkdirSync(d, { recursive: true })
  const escribir = (n, cuerpo) => {
    writeFileSync(join(ops, n), DOBLE(cuerpo))
    chmodSync(join(ops, n), 0o755)
  }
  escribir(
    'alta-remote.sh',
    'if [[ "$1" == --dry-run ]]; then [[ -f "$LLAMADAS/simfalla" ]] && { echo "simulación: puerto ocupado"; exit 3; }; echo "simulación: nada cambió; puerto 3102"; exit 0; fi; [[ -f "$LLAMADAS/falla" ]] && { echo "RESULTADO: falló"; exit 4; }; sleep "${DORMIR:-0}"; echo "RESULTADO: lista"',
  )
  escribir(
    'enlace-propietario.sh',
    'echo "Enlace de un solo uso (30 min): https://x/restablecer?token=SECRETO123"',
  )
  escribir(
    'upgrade-remote.sh',
    '[[ -f "$LLAMADAS/falla" ]] && exit 4; sleep "${DORMIR_UP:-2}"; echo "RESULTADO: actualizado"',
  )
  escribir(
    'baja-remote.sh',
    'if [[ "$1" == --dry-run ]]; then [[ -f "$LLAMADAS/simfalla" ]] && { echo "sin cambios (sitio ajeno)"; exit 3; }; echo "simulación: se borraría todo"; exit 0; fi; [[ -f "$LLAMADAS/falla" ]] && { echo "RESULTADO: falló"; exit 4; }; echo "RESULTADO: lista"',
  )
  escribir('dominio-remote.sh', '[[ -f "$LLAMADAS/falla" ]] && exit 4; echo listo')
  escribir(
    'whatsapp-remote.sh',
    'cat > "$LLAMADAS/whatsapp.entrada"; env > "$LLAMADAS/whatsapp.env"; [[ -f "$LLAMADAS/falla" ]] && { echo "RESULTADO: no sanó"; exit 4; }; echo "RESULTADO: whatsapp greenapi · waiting_qr"',
  )
  escribir(
    'grupo-prueba-remote.sh',
    '[[ -f "$LLAMADAS/falla" ]] && { echo "RESULTADO: sin grupo configurado"; exit 1; }; echo "RESULTADO: aceptado: el mensaje de prueba salió al grupo"',
  )
  fichasRuta = join(tmp, 'consola', 'clientes.json')
  // Plantilla de landing (misma que ops real) para GET /landing/plantilla.
  mkdirSync(join(ops, 'consola'), { recursive: true })
  writeFileSync(
    join(ops, 'consola/plantilla-landing-contenido.json'),
    readFileSync(join(import.meta.dirname, 'consola/plantilla-landing-contenido.json')),
  )
  // Los ejemplos de plantillas de documentos, como llegan con subir-ops.sh.
  cpSync(
    join(import.meta.dirname, 'consola/plantillas-ejemplo'),
    join(ops, 'consola/plantillas-ejemplo'),
    { recursive: true },
  )
  // `prueba` no está en la lista de la toma: su carpeta en disco basta (o `.baja`, si quedó a medias).
  for (const [c, marca] of [
    ['prueba', '.env'],
    ['medias', '.baja'],
  ]) {
    mkdirSync(join(tmp, 'raiz', c), { recursive: true })
    writeFileSync(join(tmp, 'raiz', c, marca), '')
  }
  const trabajos = new Trabajos({
    rutaEstado: join(tmp, 'trabajo.json'),
    dirLogs: join(tmp, 'logs'),
    env: { ...process.env, LLAMADAS: ll, DORMIR: '1' },
  })
  srv = crearServidor({
    cfg: {
      ops,
      raiz: join(tmp, 'raiz'),
      landingWork: join(tmp, 'landing-work'),
      landingRoot: join(tmp, 'landing'),
      plantillasWork: join(tmp, 'plantillas-work'),
      registro: 'ghcr.io/parzival2103/citaagil',
      fichas: fichasRuta,
      zona: 'America/Monterrey',
    },
    metricas,
    trabajos,
    token: TOKEN,
    ahora: () => HORA,
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  p = srv.address().port
})

after(() => {
  srv.close()
  rmSync(tmp, { recursive: true, force: true })
})

/** `fetch` no deja cambiar `Host`: petición propia. */
function pedir({ metodo = 'GET', ruta = '/', host, origen, cuerpo, tipo, binario = false } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { Host: host ?? `localhost:${p}` }
    if (origen !== null) headers.Origin = origen ?? `http://localhost:${p}`
    let datosCuerpo = null
    if (cuerpo !== undefined) {
      if (Buffer.isBuffer(cuerpo)) {
        datosCuerpo = cuerpo
        headers['Content-Type'] = tipo ?? 'application/octet-stream'
        headers['Content-Length'] = cuerpo.length
      } else {
        datosCuerpo = typeof cuerpo === 'string' ? cuerpo : new URLSearchParams(cuerpo).toString()
        headers['Content-Type'] = tipo ?? 'application/x-www-form-urlencoded'
        headers['Content-Length'] = Buffer.byteLength(datosCuerpo)
      }
    }
    const req = request(
      { host: '127.0.0.1', port: p, method: metodo, path: ruta, headers },
      (res) => {
        if (binario) {
          const chunks = []
          res.on('data', (b) => chunks.push(b))
          res.on('end', () =>
            resolve({
              status: res.statusCode,
              headers: res.headers,
              texto: Buffer.concat(chunks).toString('utf8'),
              buf: Buffer.concat(chunks),
            }),
          )
          return
        }
        let texto = ''
        res.setEncoding('utf8')
        res.on('data', (b) => (texto += b))
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, texto }))
      },
    )
    req.on('error', reject)
    if (datosCuerpo !== null) req.write(datosCuerpo)
    req.end()
  })
}

function multipart(boundary, parts) {
  const chunks = []
  for (const p of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\n`, 'utf8'))
    if (p.filename != null) {
      chunks.push(
        Buffer.from(
          `Content-Disposition: form-data; name="${p.name}"; filename="${p.filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
          'utf8',
        ),
        Buffer.isBuffer(p.data) ? p.data : Buffer.from(p.data),
        Buffer.from('\r\n', 'utf8'),
      )
    } else {
      chunks.push(
        Buffer.from(
          `Content-Disposition: form-data; name="${p.name}"\r\n\r\n${p.data}\r\n`,
          'utf8',
        ),
      )
    }
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'))
  return Buffer.concat(chunks)
}

const post = (ruta, campos, extra = {}) =>
  pedir({ metodo: 'POST', ruta, cuerpo: { token: TOKEN, ...campos }, ...extra })
const lineas = (n) => {
  const f = join(ll, n)
  return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean) : []
}
/** El id del trabajo lleva el segundo: espera solo hasta que cambie (no 1.1 s fijos). */
const siguienteSegundo = () => new Promise((r) => setTimeout(r, 1010 - (Date.now() % 1000)))
async function hasta(fn, ms = 10_000) {
  const fin = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > fin) throw new Error('no se cumplió a tiempo')
    await new Promise((r) => setTimeout(r, 100))
  }
}
const alta = {
  accion: 'alta',
  cliente: 'salonpedro',
  dominio: 'salonpedro.com',
  alias: '',
  version: '1.2.3',
  plan: 'starter',
  salones: '',
  correo: 'pedro@salon.mx',
  nombre: 'Pedro Pérez',
}

test('GET /: filas, hora de la toma, encabezados, CSS propio y sin scripts', async () => {
  const r = await pedir()
  assert.equal(r.status, 200)
  assert.match(r.texto, /<td>c1<\/td>/)
  assert.match(r.texto, /<td>staging<\/td>/)
  assert.match(r.texto, /Última toma: 2026-11-06 12:30/)
  assert.match(r.texto, /<html lang="es">/)
  assert.match(r.texto, /<title>Consola Cita Ágil<\/title>/)
  assert.equal(r.headers['cache-control'], 'no-store')
  assert.equal(r.headers['x-frame-options'], 'DENY')
  assert.equal(
    r.headers['content-security-policy'],
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  )
  assert.equal(r.headers['content-type'], 'text/html; charset=utf-8')
  assert.match(r.texto, /<style>/)
  assert.match(r.texto, /class="card"/)
  assert.doesNotMatch(r.texto, /<script|style=/)
  assert.doesNotMatch(r.texto, /pagadoHasta|Pagado hasta/)
  // Cada formulario POST lleva el token.
  const forms = r.texto.match(/<form method="post"[^]*?<\/form>/g)
  assert.ok(forms.length >= 5)
  for (const f of forms) assert.match(f, new RegExp(`name="token" value="${TOKEN}"`))
  // staging no ofrece cambio de dominio.
  assert.equal((r.texto.match(/name="accion" value="dominio"/g) ?? []).length, 1)
})

test('Host ajeno → 403; también con 127.0.0.1', async () => {
  assert.equal((await pedir({ host: 'evil.com' })).status, 403)
  assert.equal((await pedir({ host: `evil.com:${p}` })).status, 403)
  assert.equal((await pedir({ host: `127.0.0.1:${p}` })).status, 200)
})

test('POST sin token, con token malo, sin Origin o con Origin ajeno → 403 y nada corre', async () => {
  const cuerpo = { ...alta }
  const casos = [
    await pedir({ metodo: 'POST', ruta: '/ejecutar', cuerpo }),
    await pedir({
      metodo: 'POST',
      ruta: '/ejecutar',
      cuerpo: { ...cuerpo, token: 'b'.repeat(64) },
    }),
    await pedir({ metodo: 'POST', ruta: '/ejecutar', cuerpo: { ...cuerpo, token: 'corto' } }),
    await post('/ejecutar', cuerpo, { origen: null }),
    await post('/ejecutar', cuerpo, { origen: 'https://evil.com' }),
    await post('/ejecutar', cuerpo, { host: 'evil.com' }),
    await post('/actualizar', {}, { origen: 'https://evil.com' }),
  ]
  for (const r of casos) assert.equal(r.status, 403)
  assert.deepEqual(lineas('alta-remote.sh'), [])
  assert.equal(metricas.pedidas, 0)
})

test('POST /actualizar pide otra toma y vuelve a la página', async () => {
  const r = await post('/actualizar', {})
  assert.equal(r.status, 303)
  assert.equal(r.headers.location, '/')
  assert.equal(metricas.pedidas, 1)
})

test('revisar con error vuelve al formulario con el motivo y lo ya escrito', async () => {
  const r = await post('/revisar', { ...alta, cliente: 'Salon<b>' })
  assert.equal(r.status, 400)
  assert.match(r.texto, /No se pudo: nombre inválido: «Salon&lt;b&gt;»/)
  assert.match(r.texto, /name="dominio" value="salonpedro.com"/)
  assert.doesNotMatch(r.texto, /<b>/)
})

test('alta: la revisión simula, ejecutar lanza, el enlace se ve una vez y no queda en disco', async () => {
  const rev = await post('/revisar', alta)
  assert.equal(rev.status, 200)
  assert.match(rev.texto, /simulación: nada cambió; puerto 3102/)
  assert.match(rev.texto, /alta-remote\.sh --operador consola salonpedro salonpedro\.com/)
  assert.match(rev.texto, /enlace-propietario\.sh salonpedro pedro@salon\.mx consola/)
  assert.match(rev.texto, /value="Pedro Pérez"/)
  assert.deepEqual(
    lineas('alta-remote.sh').map((l) => l.split(' ')[0]),
    ['--dry-run'],
  )

  const ej = await post('/ejecutar', alta)
  assert.equal(ej.status, 303)
  const ruta = ej.headers.location
  assert.match(ruta, /^\/trabajo\/\d{8}T\d{6}Z-alta-salonpedro$/)

  // Mientras corre, la página se recarga sola y otro trabajo no entra.
  const corriendo = await pedir({ ruta })
  assert.match(corriendo.texto, /http-equiv="refresh" content="2"/)
  const otro = await post('/ejecutar', { accion: 'actualizar', cliente: 'c1', version: '1.2.4' })
  assert.equal(otro.status, 409)
  assert.match(otro.texto, /Hay un trabajo en curso/)
  assert.match(otro.texto, new RegExp(`href="${ruta}"`))
  assert.deepEqual(lineas('upgrade-remote.sh'), [])
  const inicio = await pedir()
  assert.match(inicio.texto, /Hay un trabajo en curso/)

  const fin = await hasta(async () => {
    const r = await pedir({ ruta })
    return /http-equiv="refresh"/.test(r.texto) ? null : r
  })
  // Un GET (o un HEAD) nunca pinta el enlace ni lo gasta: solo ofrece el botón con el token.
  assert.doesNotMatch(fin.texto, /SECRETO123/)
  assert.match(fin.texto, /enlace generado \(no se guarda\)/)
  assert.match(fin.texto, new RegExp(`<form method="post" action="${ruta}/enlace">`))
  assert.match(fin.texto, new RegExp(`name="token" value="${TOKEN}"`))
  await pedir({ metodo: 'HEAD', ruta })
  assert.match((await pedir({ ruta })).texto, /Mostrar el enlace/)
  // Sin token o desde otro origen, no sale ni se gasta.
  const sinToken = await post(`${ruta}/enlace`, { token: 'b'.repeat(64) })
  assert.equal(sinToken.status, 403)
  assert.doesNotMatch(sinToken.texto, /SECRETO123/)
  const ajeno = await post(`${ruta}/enlace`, {}, { origen: 'http://evil.test' })
  assert.equal(ajeno.status, 403)
  assert.doesNotMatch(ajeno.texto, /SECRETO123/)
  // Con el token se ve una vez.
  const visto = await post(`${ruta}/enlace`, {})
  assert.equal(visto.status, 200)
  assert.match(visto.texto, /Cópialo ahora: no se guarda/)
  assert.match(visto.texto, /SECRETO123/)
  const otraVez = await post(`${ruta}/enlace`, {})
  assert.equal(otraVez.status, 410)
  assert.doesNotMatch(otraVez.texto, /SECRETO123/)
  const segunda = await pedir({ ruta })
  assert.doesNotMatch(segunda.texto, /SECRETO123|Mostrar el enlace/)
  assert.equal(lineas('alta-remote.sh').length, 2)
  assert.equal(lineas('enlace-propietario.sh').length, 1)
  for (const f of readdirSync(join(tmp, 'logs')))
    assert.doesNotMatch(readFileSync(join(tmp, 'logs', f), 'utf8'), /SECRETO123/)
  // La ficha nace con contacto, plan/precio del alta y prueba/cobro por defecto.
  const fichas = JSON.parse(readFileSync(fichasRuta, 'utf8'))
  assert.equal(fichas.salonpedro.contacto.nombre, 'Pedro Pérez')
  assert.equal(fichas.salonpedro.contacto.correo, 'pedro@salon.mx')
  assert.equal(fichas.salonpedro.trato.plan, 'starter')
  assert.equal(fichas.salonpedro.trato.precio, '700')
  assert.equal(fichas.salonpedro.pruebaHasta, '2026-12-07') // hoy fijo del test 2026-11-06 + 31
  assert.equal(fichas.salonpedro.cobro.dia, 7)
  // Y aparece en los últimos trabajos.
  assert.match((await pedir()).texto, /alta salonpedro<\/a> · código 0: listo/)
})

test('ficha: guarda, avisa la prueba y pinta escapado', async () => {
  const hoy = hoyEn('America/Monterrey', new Date(HORA))
  const en3 = new Date(Date.parse(`${hoy}T00:00:00Z`) + 3 * 86_400_000).toISOString().slice(0, 10)
  const r = await post('/ficha/c1', {
    nombre: 'Ana',
    pruebaHasta: en3,
    notas: '<script>alert(1)</script>',
  })
  assert.equal(r.status, 303)
  assert.equal(r.headers.location, '/')
  const g = await pedir()
  assert.match(g.texto, new RegExp(`<li>La prueba de c1 vence en 3 días \\(${en3}\\)</li>`))
  assert.match(g.texto, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
  assert.doesNotMatch(g.texto, /<script/)
  const mala = await post('/ficha/c1', { dia: '40' })
  assert.equal(mala.status, 400)
  assert.match(mala.texto, /ficha de c1: el día de cobro va de 1 a 28/)
})

test('ficha de un cliente que no es de la lista → 404 sin tocar el archivo', async () => {
  const antes = readFileSync(fichasRuta)
  for (const c of ['__proto__', 'nadie', 'C1', 'constructor', '..%2Fx']) {
    const r = await post(`/ficha/${c}`, { nombre: 'x' })
    assert.equal(r.status, 404, c)
  }
  assert.deepEqual(readFileSync(fichasRuta), antes)
  assert.equal(Object.getPrototypeOf(JSON.parse(antes.toString())), Object.prototype)
})

test('un cuerpo de 70 KB → 413', async () => {
  const r = await post('/ficha/c1', { notas: 'x'.repeat(70 * 1024) })
  assert.equal(r.status, 413)
})

test('rutas desconocidas → 404', async () => {
  assert.equal((await pedir({ ruta: '/nada' })).status, 404)
  assert.equal((await pedir({ ruta: '/trabajo/..%2F..%2Fetc%2Fpasswd' })).status, 404)
  assert.equal((await post('/borrar', {})).status, 404)
})

/** Espera a que el trabajo de `ruta` termine y devuelve su página. */
const terminado = (ruta) =>
  hasta(async () => {
    const r = await pedir({ ruta })
    return /http-equiv="refresh"/.test(r.texto) ? null : r
  })
const formDe = (texto, accion) =>
  texto.match(new RegExp(`<form method="post" action="${accion}">[^]*?</form>`))?.[0]

test('un alta que falla (código 4) deja datos.json sin token y ofrece reintentar con los mismos datos', async () => {
  const marca = join(ll, 'falla')
  writeFileSync(marca, '')
  try {
    const ej = await post('/ejecutar', { ...alta, cliente: 'salonrosa', token: TOKEN, extra: 'x' })
    assert.equal(ej.status, 303)
    const ruta = ej.headers.location
    const id = ruta.split('/').pop()
    const fin = await terminado(ruta)
    // datos.json: modo 600, solo {accion, campos}, solo los campos del alta y nunca el token.
    const archivo = join(tmp, 'logs', `${id}.datos.json`)
    assert.equal(statSync(archivo).mode & 0o777, 0o600)
    const dat = JSON.parse(readFileSync(archivo, 'utf8'))
    assert.deepEqual(Object.keys(dat).sort(), ['accion', 'campos'])
    assert.deepEqual(Object.keys(dat.campos).sort(), [...CAMPOS.alta].sort())
    assert.equal(dat.campos.cliente, 'salonrosa')
    assert.doesNotMatch(readFileSync(archivo, 'utf8'), new RegExp(TOKEN))
    // La página: formulario de /revisar con token, accion y los mismos campos ocultos.
    assert.match(
      fin.texto,
      /Vuelve a revisar y a simular con estos datos; el script sigue donde quedó/,
    )
    const f = formDe(fin.texto, '/revisar')
    assert.ok(f, 'hay formulario /revisar')
    assert.match(f, new RegExp(`name="token" value="${TOKEN}"`))
    assert.match(f, /name="accion" value="alta"/)
    for (const [k, v] of Object.entries(dat.campos))
      assert.ok(f.includes(`name="${k}" value="${esc(v)}"`), k)
    assert.match(f, />Reintentar con los mismos datos</)
    assert.doesNotMatch(f, /name="extra"/)
    // El historial no confunde el .datos.json con una bitácora.
    assert.match((await pedir()).texto, /alta salonrosa<\/a> · código 4/)
    // Reintentar pasa por la revisión como un alta cualquiera.
    const rev = await post('/revisar', { ...dat.campos, accion: dat.accion })
    assert.equal(rev.status, 200)
    assert.match(rev.texto, /Simulación/)
  } finally {
    rmSync(marca, { force: true })
  }
})

test('una terminada en 0, o sin datos.json, no ofrece reintentar', async () => {
  const ej = await post('/ejecutar', { ...alta, cliente: 'salonluz' })
  const fin = await terminado(ej.headers.location)
  assert.doesNotMatch(fin.texto, /Reintentar con los mismos datos/)
  // Un trabajo de antes de este cambio: bitácora con código 4 y sin datos.json.
  const viejo = '20250101T000000Z-alta-viejo'
  writeFileSync(join(tmp, 'logs', `${viejo}.log`), '# alta viejo\n$ alta-remote.sh\nSALIDA 4\n')
  const r = await pedir({ ruta: `/trabajo/${viejo}` })
  assert.equal(r.status, 200)
  assert.match(r.texto, /código 4/)
  assert.doesNotMatch(r.texto, /Reintentar con los mismos datos/)
  // Un datos.json roto no tumba la página.
  writeFileSync(join(tmp, 'logs', `${viejo}.datos.json`), '{roto')
  assert.equal((await pedir({ ruta: `/trabajo/${viejo}` })).status, 200)
})

test('actualizar y dominio fallidos ofrecen reintentar; enlace no deja datos', async () => {
  const marca = join(ll, 'falla')
  writeFileSync(marca, '')
  try {
    for (const [campos, esperado] of [
      [{ accion: 'actualizar', cliente: 'c1', version: '1.2.9' }, ['cliente', 'version']],
      [
        { accion: 'dominio', cliente: 'c1', dominio: 'nuevo.mx', alias: '1' },
        ['cliente', 'dominio', 'alias'],
      ],
    ]) {
      const ej = await post('/ejecutar', campos)
      assert.equal(ej.status, 303, campos.accion)
      const id = ej.headers.location.split('/').pop()
      const fin = await terminado(ej.headers.location)
      const dat = JSON.parse(readFileSync(join(tmp, 'logs', `${id}.datos.json`), 'utf8'))
      assert.equal(dat.accion, campos.accion)
      assert.deepEqual(Object.keys(dat.campos).sort(), esperado.sort())
      const f = formDe(fin.texto, '/revisar')
      assert.match(f, new RegExp(`name="accion" value="${campos.accion}"`))
      assert.match(f, />Reintentar con los mismos datos</)
    }
  } finally {
    rmSync(marca, { force: true })
  }
  const ej = await post('/ejecutar', { accion: 'enlace', cliente: 'c1', correo: 'a@b.mx' })
  const id = ej.headers.location.split('/').pop()
  const fin = await terminado(ej.headers.location)
  assert.equal(existsSync(join(tmp, 'logs', `${id}.datos.json`)), false)
  assert.doesNotMatch(fin.texto, /Reintentar con los mismos datos/)
})

test('una simulación que no pasa ofrece corregir; /corregir llena el formulario escapado', async () => {
  const marca = join(ll, 'simfalla')
  writeFileSync(marca, '')
  try {
    const campos = { ...alta, nombre: '<i>Pedro</i> "P"' }
    const rev = await post('/revisar', campos)
    assert.equal(rev.status, 200)
    assert.match(rev.texto, /La simulación no terminó bien/)
    assert.match(rev.texto, /corrige el formulario/)
    assert.doesNotMatch(rev.texto, /action="\/ejecutar"/)
    const f = formDe(rev.texto, '/corregir')
    assert.ok(f, 'hay formulario /corregir')
    assert.match(f, new RegExp(`name="token" value="${TOKEN}"`))
    assert.match(f, />Corregir los datos</)
    const c = await post('/corregir', campos)
    assert.equal(c.status, 200)
    const form = c.texto.slice(c.texto.indexOf('<h2>Alta de cliente</h2>'))
    assert.match(form, /name="cliente" value="salonpedro"/)
    assert.match(form, /name="dominio" value="salonpedro.com"/)
    assert.match(form, /name="correo" value="pedro@salon.mx"/)
    assert.match(c.texto, /value="&lt;i&gt;Pedro&lt;\/i&gt; &quot;P&quot;"/)
    assert.doesNotMatch(c.texto, /<i>Pedro/)
    // No corrió nada: solo la simulación de /revisar.
    assert.ok(
      lineas('alta-remote.sh')
        .filter((l) => !l.startsWith('--dry-run'))
        .every((l) => !l.includes('<i>')),
    )
  } finally {
    rmSync(marca, { force: true })
  }
  assert.equal((await post('/corregir', alta, { origen: 'https://evil.com' })).status, 403)
  const sinToken = await pedir({ metodo: 'POST', ruta: '/corregir', cuerpo: alta })
  assert.equal(sinToken.status, 403)
  assert.doesNotMatch(sinToken.texto, /salonpedro/)
})

test('un alta lista sin enlace en memoria ofrece generar otro enlace', async () => {
  const ej = await post('/ejecutar', { ...alta, cliente: 'salonana', correo: 'ana@salon.mx' })
  const ruta = ej.headers.location
  const fin = await terminado(ruta)
  // Con el enlace aún en memoria se ofrece mostrarlo, no generar otro.
  assert.match(fin.texto, /Mostrar el enlace/)
  assert.doesNotMatch(fin.texto, /Generar otro enlace/)
  assert.equal((await post(`${ruta}/enlace`, {})).status, 200)
  const sin = await pedir({ ruta })
  const f = formDe(sin.texto, '/revisar')
  assert.ok(f, 'hay formulario /revisar')
  assert.match(f, /name="accion" value="enlace"/)
  assert.match(f, /name="cliente" value="salonana"/)
  assert.match(f, /name="correo" value="ana@salon.mx"/)
  assert.match(f, />Generar otro enlace</)
  assert.doesNotMatch(sin.texto, /Reintentar con los mismos datos/)
})

test('baja: solo para clientes, la revisión simula y pide escribir el nombre', async () => {
  const r = await pedir()
  // c1 sí; staging no.
  assert.equal((r.texto.match(/name="accion" value="baja"/g) ?? []).length, 1)
  assert.match(r.texto, /Dar de baja/)
  assert.match(
    r.texto,
    /Borra la instalación, sus contenedores, sus datos y su sitio\. Los respaldos del hosting se conservan\./,
  )
  const rev = await post('/revisar', { accion: 'baja', cliente: 'prueba' })
  assert.equal(rev.status, 200)
  assert.match(rev.texto, /simulación: se borraría todo/)
  assert.match(
    rev.texto,
    /<code>[^<]*baja-remote\.sh --operador consola --confirmar prueba prueba<\/code>/,
  )
  const f = formDe(rev.texto, '/ejecutar')
  assert.match(f, /name="accion" value="baja"/)
  assert.match(f, /name="cliente" value="prueba"/)
  assert.match(f, /Escribe «prueba» para confirmar/)
  assert.match(f, /name="confirmacion"[^>]*required/)
  assert.deepEqual(lineas('baja-remote.sh'), [
    '--dry-run --operador consola --confirmar prueba prueba',
  ])
  // Staging se rechaza aun escrito a mano.
  assert.equal((await post('/revisar', { accion: 'baja', cliente: 'staging' })).status, 400)
})

test('baja: confirmación mal escrita → 400 y nada corre; /ejecutar con baja-simular → 400', async () => {
  const antes = lineas('baja-remote.sh').length
  for (const confirmacion of ['Prueba', '', 'prueb']) {
    const r = await post('/ejecutar', { accion: 'baja', cliente: 'prueba', confirmacion })
    assert.equal(r.status, 400)
    assert.match(r.texto, /escribe «prueba» para confirmar/)
  }
  assert.equal((await post('/ejecutar', { accion: 'baja-simular', cliente: 'prueba' })).status, 400)
  assert.equal(lineas('baja-remote.sh').length, antes)
})

test('baja: con la confirmación correcta corre y, al terminar en 0, la ficha recibe bajaEl una sola vez', async () => {
  const ej = await post('/ejecutar', { accion: 'baja', cliente: 'prueba', confirmacion: 'prueba' })
  assert.equal(ej.status, 303)
  const id = ej.headers.location.split('/').pop()
  // La confirmación no se guarda: el reintento la vuelve a pedir.
  const dat = JSON.parse(readFileSync(join(tmp, 'logs', `${id}.datos.json`), 'utf8'))
  assert.deepEqual(dat.campos, { cliente: 'prueba' })
  const fin = await terminado(ej.headers.location)
  assert.match(fin.texto, /Terminó: código 0/)
  assert.ok(lineas('baja-remote.sh').includes('--operador consola --confirmar prueba prueba'))
  const hoy = hoyEn('America/Monterrey', new Date(HORA))
  const ficha = await hasta(() => {
    const t = JSON.parse(readFileSync(fichasRuta, 'utf8'))
    return t.prueba?.bajaEl ? t.prueba : null
  })
  assert.equal(ficha.bajaEl, hoy)
  // Ver la página otra vez no la cambia.
  writeFileSync(
    fichasRuta,
    JSON.stringify({ prueba: { ...ficha, bajaEl: '2026-01-01', notas: 'n' } }),
  )
  await pedir({ ruta: ej.headers.location })
  assert.equal(JSON.parse(readFileSync(fichasRuta, 'utf8')).prueba.bajaEl, '2026-01-01')
})

test('baja: una ficha que ya existe conserva lo demás; una que falla (4) no recibe bajaEl y ofrece reintentar', async () => {
  const previa = { contacto: { nombre: 'Ana', telefono: '', correo: '' }, notas: 'cliente viejo' }
  mkdirSync(join(tmp, 'consola'), { recursive: true })
  writeFileSync(fichasRuta, JSON.stringify({ medias: previa }))
  const marca = join(ll, 'falla')
  writeFileSync(marca, '')
  try {
    const ej = await post('/ejecutar', {
      accion: 'baja',
      cliente: 'medias',
      confirmacion: 'medias',
    })
    const fin = await terminado(ej.headers.location)
    assert.match(fin.texto, /Terminó: código 4, falló a medias, volver a correr/)
    const f = formDe(fin.texto, '/revisar')
    assert.match(f, /name="accion" value="baja"/)
    assert.match(f, /name="cliente" value="medias"/)
    assert.doesNotMatch(f, /confirmacion/)
    assert.match(f, />Reintentar con los mismos datos</)
    assert.deepEqual(JSON.parse(readFileSync(fichasRuta, 'utf8')), { medias: previa })
  } finally {
    rmSync(marca, { force: true })
  }
  // El reintento llega a la revisión, que vuelve a pedir la confirmación. (El id lleva el segundo.)
  await siguienteSegundo()
  const rev = await post('/revisar', { accion: 'baja', cliente: 'medias' })
  assert.match(rev.texto, /Escribe «medias» para confirmar/)
  const ej = await post('/ejecutar', { accion: 'baja', cliente: 'medias', confirmacion: 'medias' })
  await terminado(ej.headers.location)
  const t = await hasta(() => {
    const x = JSON.parse(readFileSync(fichasRuta, 'utf8'))
    return x.medias?.bajaEl ? x : null
  })
  assert.equal(t.medias.bajaEl, hoyEn('America/Monterrey', new Date(HORA)))
  assert.deepEqual({ ...t.medias, bajaEl: undefined }, { ...previa, bajaEl: undefined })
})

test('un alta sobre una ficha dada de baja le quita bajaEl solo al terminar en 0 y conserva lo demás', async () => {
  const previa = {
    contacto: { nombre: 'Ana', telefono: '', correo: '' },
    notas: 'x',
    bajaEl: '2026-01-01',
  }
  mkdirSync(join(tmp, 'consola'), { recursive: true })
  writeFileSync(fichasRuta, JSON.stringify({ salonreactivado: previa }))
  const ej = await post('/ejecutar', { ...alta, cliente: 'salonreactivado' })
  assert.equal(ej.status, 303)
  // Recién lanzada (el doble duerme 1 s) la ficha sigue dada de baja.
  assert.deepEqual(JSON.parse(readFileSync(fichasRuta, 'utf8')), { salonreactivado: previa })
  await terminado(ej.headers.location)
  const resto = { ...previa }
  delete resto.bajaEl
  await hasta(() => !JSON.parse(readFileSync(fichasRuta, 'utf8')).salonreactivado.bajaEl)
  assert.deepEqual(JSON.parse(readFileSync(fichasRuta, 'utf8')), { salonreactivado: resto })
})

test('un alta que falla (4) sobre una ficha dada de baja conserva bajaEl', async () => {
  const previa = { contacto: { nombre: 'Ana', telefono: '', correo: '' }, bajaEl: '2026-01-01' }
  writeFileSync(fichasRuta, JSON.stringify({ salonfallido: previa }))
  const marca = join(ll, 'falla')
  writeFileSync(marca, '')
  try {
    const ej = await post('/ejecutar', { ...alta, cliente: 'salonfallido' })
    const fin = await terminado(ej.headers.location)
    assert.match(fin.texto, /Terminó: código 4/)
    await new Promise((r) => setTimeout(r, 200))
    assert.deepEqual(JSON.parse(readFileSync(fichasRuta, 'utf8')), { salonfallido: previa })
  } finally {
    rmSync(marca, { force: true })
  }
})

test('baja: cliente con espacios no da un 400 confuso en la revisión', async () => {
  const r = await post('/revisar', { accion: 'baja', cliente: ' prueba ' })
  assert.equal(r.status, 200)
  assert.match(r.texto, /Escribe «prueba» para confirmar/)
})

test('baja: si la consola se reinicia, la nueva cierra el trabajo y la ficha recibe bajaEl una vez', async () => {
  const tmp2 = mkdtempSync(join(tmpdir(), 'consola-reinicio-'))
  try {
    const dirLogs = join(tmp2, 'logs')
    mkdirSync(dirLogs, { recursive: true })
    const id = '20261111T120000Z-baja-prueba'
    const bitacora = join(dirLogs, `${id}.log`)
    writeFileSync(bitacora, '# baja prueba\nRESULTADO: lista\nSALIDA 0\n')
    const rutaEstado = join(tmp2, 'trabajo.json')
    // Un trabajo de una consola anterior: su proceso ya no existe (pid muerto) y terminó en 0.
    writeFileSync(
      rutaEstado,
      JSON.stringify({
        id,
        accion: 'baja',
        cliente: 'prueba',
        pid: 2 ** 22 - 3,
        bitacora,
        inicio: new Date().toISOString(),
        script: join(ops, 'baja-remote.sh'),
        pendientes: [],
        enMemoria: false,
      }),
    )
    const fichas2 = join(tmp2, 'clientes.json')
    const nuevos = new Trabajos({ rutaEstado, dirLogs, env: process.env })
    crearServidor({
      cfg: {
        ops,
        raiz: join(tmp, 'raiz'),
        registro: 'r',
        fichas: fichas2,
        zona: 'America/Monterrey',
      },
      metricas,
      trabajos: nuevos,
      token: TOKEN,
    })
    assert.equal(await nuevos.enCurso(), null)
    const ficha = await hasta(() => {
      try {
        return JSON.parse(readFileSync(fichas2, 'utf8')).prueba
      } catch {
        return null
      }
    })
    assert.equal(ficha.bajaEl, hoyEn('America/Monterrey'))
    assert.equal(await nuevos.enCurso(), null)
    assert.equal(existsSync(rutaEstado), false)
  } finally {
    rmSync(tmp2, { recursive: true, force: true })
  }
})

test('crearToma: junta de 2 en 2, guarda la hora y no tumba la toma por una fuente', async () => {
  const insts = [
    ['/s/a', 'a'],
    ['/s/b', 'b'],
    ['/s/c', 'c'],
  ]
  let simultaneas = 0
  let maximo = 0
  const deps = {
    cfg: { ops: '/o', estado: '/e', logs: '/l' },
    async ejecutar(cmd, args) {
      if (args[1].includes('instalaciones')) {
        return { code: 0, stdout: insts.map((x) => x.join('\t')).join('\n'), stderr: '' }
      }
      simultaneas++
      maximo = Math.max(maximo, simultaneas)
      await new Promise((r) => setTimeout(r, 20))
      simultaneas--
      return { code: 1, stdout: '', stderr: '' }
    },
    leer: async () => 'WEB_PORT=1\n',
    listar: async () => [],
    mtimeMs: async () => null,
    http: async () => {
      throw new Error('no contesta')
    },
  }
  const toma = crearToma(deps, { ahora: () => HORA })
  assert.equal(toma.ultima().hora, null)
  const a = toma.actualizar()
  assert.equal(toma.actualizar(), a)
  assert.equal(toma.ultima().tomando, true)
  await a
  const u = toma.ultima()
  assert.equal(u.hora, HORA)
  assert.deepEqual(
    u.filas.map((f) => f.etiqueta),
    ['a', 'b', 'c'],
  )
  assert.deepEqual(u.instalaciones[0], { dir: '/s/a', etiqueta: 'a' })
  assert.match(u.filas[0].estado, /sin dato: no contesta/)
  // 2 instalaciones a la vez, cada una con sus fuentes (check, stats y ps) a la par.
  assert.ok(maximo <= 10, `máximo ${maximo}`)
})

test('baja: una simulación que no pasa no habla de formulario', async () => {
  const marca = join(ll, 'simfalla')
  writeFileSync(marca, '')
  try {
    const r = await post('/revisar', { accion: 'baja', cliente: 'prueba' })
    assert.match(r.texto, /La simulación no terminó bien/)
    assert.match(r.texto, /No se puede ejecutar: revisa la salida de la simulación\./)
    assert.doesNotMatch(r.texto, /corrige el formulario/)
    assert.doesNotMatch(r.texto, /action="\/ejecutar"/)
  } finally {
    rmSync(marca, { force: true })
  }
})

test('GET /landing/plantilla descarga el JSON', async () => {
  const r = await pedir({ ruta: '/landing/plantilla', origen: null, binario: true })
  assert.equal(r.status, 200)
  assert.match(r.headers['content-disposition'] ?? '', /contenido\.json/)
  assert.equal(
    r.buf.toString('utf8'),
    readFileSync(join(ops, 'consola/plantilla-landing-contenido.json'), 'utf8'),
  )
})

test('POST landing contenido: 403 sin token; OK escribe; JSON inválido 400', async () => {
  const b = '----b1'
  const malo = await pedir({
    metodo: 'POST',
    ruta: '/landing/c1/contenido',
    origen: null,
    tipo: `multipart/form-data; boundary=${b}`,
    cuerpo: multipart(b, [
      { name: 'token', data: TOKEN },
      { name: 'contenido', filename: 'contenido.json', data: '{"ok":1}' },
    ]),
  })
  assert.equal(malo.status, 403)

  const ok = await pedir({
    metodo: 'POST',
    ruta: '/landing/c1/contenido',
    tipo: `multipart/form-data; boundary=${b}`,
    cuerpo: multipart(b, [
      { name: 'token', data: TOKEN },
      { name: 'contenido', filename: 'contenido.json', data: '{"ok":1}' },
    ]),
  })
  assert.equal(ok.status, 303)
  assert.equal(readFileSync(join(tmp, 'landing-work', 'c1', 'contenido.json'), 'utf8'), '{"ok":1}')

  const bad = await pedir({
    metodo: 'POST',
    ruta: '/landing/c1/contenido',
    tipo: `multipart/form-data; boundary=${b}`,
    cuerpo: multipart(b, [
      { name: 'token', data: TOKEN },
      { name: 'contenido', filename: 'contenido.json', data: 'no-json' },
    ]),
  })
  assert.equal(bad.status, 400)
})

test('POST landing fotos: path traversal 400; nombre OK escribe', async () => {
  const b = '----b2'
  const malo = await pedir({
    metodo: 'POST',
    ruta: '/landing/c1/fotos',
    tipo: `multipart/form-data; boundary=${b}`,
    cuerpo: multipart(b, [
      { name: 'token', data: TOKEN },
      { name: 'fotos', filename: '../x.jpg', data: Buffer.from('x') },
    ]),
  })
  assert.equal(malo.status, 400)

  const ok = await pedir({
    metodo: 'POST',
    ruta: '/landing/c1/fotos',
    tipo: `multipart/form-data; boundary=${b}`,
    cuerpo: multipart(b, [
      { name: 'token', data: TOKEN },
      { name: 'fotos', filename: 'a.jpg', data: Buffer.from('foto') },
    ]),
  })
  assert.equal(ok.status, 303)
  assert.equal(readFileSync(join(tmp, 'landing-work', 'c1', 'fotos', 'a.jpg'), 'utf8'), 'foto')
})

test('GET / muestra sección Página pública sin Apagar', async () => {
  const r = await pedir()
  assert.match(r.texto, /Página pública/)
  assert.match(r.texto, /Descargar plantilla/)
  assert.match(r.texto, /name="accion" value="landing-simular"|Simular/)
  assert.match(r.texto, /name="accion" value="landing-publicar"|Publicar/)
  assert.doesNotMatch(r.texto, /\bApagar\b/)
})

test('landing-publicar: dry-run código 3 permite Ejecutar; código 1 no', async () => {
  writeFileSync(join(ops, 'landing-work-remote.sh'), DOBLE('echo aviso; exit 3'))
  chmodSync(join(ops, 'landing-work-remote.sh'), 0o755)
  const ok = await post('/revisar', { accion: 'landing-publicar', cliente: 'c1' })
  assert.equal(ok.status, 200)
  assert.match(ok.texto, /Hay avisos; puedes publicar/)
  assert.match(ok.texto, /action="\/ejecutar"/)

  writeFileSync(join(ops, 'landing-work-remote.sh'), DOBLE('echo falla; exit 1'))
  chmodSync(join(ops, 'landing-work-remote.sh'), 0o755)
  const bad = await post('/revisar', { accion: 'landing-publicar', cliente: 'c1' })
  assert.equal(bad.status, 200)
  assert.match(bad.texto, /No se puede ejecutar/)
  assert.doesNotMatch(bad.texto, /action="\/ejecutar"/)
})

test('landing-simular lanza trabajo dry-run', async () => {
  writeFileSync(join(ops, 'landing-work-remote.sh'), DOBLE('echo sim; exit 0'))
  chmodSync(join(ops, 'landing-work-remote.sh'), 0o755)
  const r = await post('/ejecutar', { accion: 'landing-simular', cliente: 'c1' })
  assert.equal(r.status, 303, r.texto.slice(0, 500))
  assert.match(r.headers.location ?? '', /\/trabajo\//)
  await hasta(() => lineas('landing-work-remote.sh').some((l) => /c1 dry-run consola/.test(l)))
})

// --- Documentos (plantillas) ---------------------------------------------------------------------

/** Espera a que no haya trabajo en curso (el anterior pudo dejar uno corriendo). */
const libre = () =>
  hasta(async () =>
    /<h2>Trabajo en curso<\/h2>\s*<p class="muted">Ninguno\.<\/p>/.test((await pedir()).texto),
  )
const subir = (ruta, partes, extra = {}) => {
  const b = '----plantillas'
  return pedir({
    metodo: 'POST',
    ruta,
    tipo: `multipart/form-data; boundary=${b}`,
    cuerpo: multipart(b, [{ name: 'token', data: TOKEN }, ...partes]),
    ...extra,
  })
}
const PW = () => join(tmp, 'plantillas-work')
// El doble de plantillas-remote.sh: dry-run falla con la marca `plantilla-mala`; apply, con `starter`.
function doblePlantillas() {
  writeFileSync(
    join(ops, 'plantillas-remote.sh'),
    DOBLE(`case "$3" in
  dry-run) [[ -f "$LLAMADAS/plantilla-mala" ]] && { echo "Línea 3: variable desconocida {{cliente.apodo}}"; exit 1; }; echo "La plantilla es válida" ;;
  apply) [[ -f "$LLAMADAS/starter" ]] && { echo "Tu plan no incluye documentos"; exit 1; }; echo "Publicada la versión 4 de contract" ;;
  *) echo "listo" ;;
esac`),
  )
  chmodSync(join(ops, 'plantillas-remote.sh'), 0o755)
}

test('GET /: sección Documentos con una fila por tipo, versión activa y ejemplo; sin archivos no hay vista previa ni publicar', async () => {
  await libre() // la prueba anterior pudo dejar un trabajo corriendo, y con él no hay botones
  const r = await pedir()
  assert.equal(r.status, 200)
  assert.match(r.texto, /<h4>Documentos<\/h4>/)
  for (const t of ['Contrato', 'Recibo', 'Estado de cuenta'])
    assert.match(r.texto, new RegExp(`<h5>${t}</h5>`))
  assert.match(r.texto, /Activa: versión 3 \(formato 2\), desde 2026-11-06 11:00/)
  assert.match(r.texto, /Activa: versión 1 \(formato 1\), desde 2026-10-01 11:00/)
  // staging no trae `templates status`: «—».
  assert.match(r.texto, /Activa: —/)
  assert.match(r.texto, /href="\/plantillas-ejemplo\/contrato\/plantilla\.txt"/)
  assert.match(r.texto, /href="\/plantillas-ejemplo\/estado-de-cuenta\/datos\.json"/)
  assert.match(
    r.texto,
    /<form method="post" action="\/plantillas\/c1\/recibo" enctype="multipart\/form-data">/,
  )
  assert.match(r.texto, /name="accion" value="plantillas-traer"/)
  assert.doesNotMatch(r.texto, /name="accion" value="plantillas-vista"/)
  assert.doesNotMatch(r.texto, /name="accion" value="plantillas-publicar"/)
  assert.doesNotMatch(r.texto, /href="\/plantillas\/c1\//)
  assert.doesNotMatch(r.texto, /<script|style=/)
})

test('GET /plantillas-ejemplo: los dos archivos de cada ejemplo; nada más', async () => {
  for (const [tipo, archivo, tipoMime] of [
    ['contrato', 'plantilla.txt', /^text\/plain; charset=utf-8$/],
    ['recibo', 'datos.json', /^application\/json; charset=utf-8$/],
    ['estado-de-cuenta', 'plantilla.txt', /^text\/plain/],
  ]) {
    const r = await pedir({
      ruta: `/plantillas-ejemplo/${tipo}/${archivo}`,
      origen: null,
      binario: true,
    })
    assert.equal(r.status, 200, `${tipo}/${archivo}`)
    assert.match(r.headers['content-type'], tipoMime)
    assert.match(
      r.headers['content-disposition'],
      new RegExp(`attachment; filename="ejemplo-${tipo}-${archivo}"`),
    )
    assert.equal(r.headers['x-content-type-options'], 'nosniff')
    assert.deepEqual(
      r.buf,
      readFileSync(join(import.meta.dirname, 'consola/plantillas-ejemplo', tipo, archivo)),
    )
  }
  for (const ruta of [
    '/plantillas-ejemplo/contract/plantilla.txt',
    '/plantillas-ejemplo/contrato/prueba.pdf',
    '/plantillas-ejemplo/contrato/..%2F..%2Fplantilla-landing-contenido.json',
    '/plantillas-ejemplo/%E0%A4%A/plantilla.txt',
  ])
    assert.equal((await pedir({ ruta })).status, 404, ruta)
})

test('POST /plantillas/<cliente>/<tipo>: origen y token; escribe solo en la carpeta del cliente; valida antes de escribir', async () => {
  const dir = join(PW(), 'c1', 'contrato')
  const buenos = [
    { name: 'plantilla', filename: 'plantilla.txt', data: 'CONTRATO {{evento.nombre}}\n' },
    { name: 'datos', filename: 'datos.json', data: '{"titulo":"Contrato"}' },
  ]
  // Sin Origin: 403 y nada escrito.
  assert.equal((await subir('/plantillas/c1/contrato', buenos, { origen: null })).status, 403)
  assert.ok(!existsSync(dir))
  // Inválidos: 400 y nada escrito.
  for (const [ruta, partes] of [
    ['/plantillas/nadie/contrato', buenos],
    ['/plantillas/c1/contract', buenos],
    ['/plantillas/c1/..%2Fc1', buenos],
    ['/plantillas/c1/contrato', [{ name: 'datos', filename: 'datos.json', data: '{"titulo":' }]],
    ['/plantillas/c1/contrato', [buenos[0], { name: 'datos', filename: 'd.json', data: 'no' }]],
    [
      '/plantillas/c1/contrato',
      [{ name: 'plantilla', filename: 'p.txt', data: Buffer.from([0x41, 0xff, 0x42]) }],
    ],
    [
      '/plantillas/c1/contrato',
      [{ name: 'plantilla', filename: 'p.txt', data: Buffer.alloc(64 * 1024 + 1, 0x61) }],
    ],
    // Un campo de archivo sin elegir (el navegador manda filename="") no cuenta.
    ['/plantillas/c1/contrato', [{ name: 'plantilla', filename: '', data: '' }]],
  ]) {
    const r = await subir(ruta, partes)
    assert.equal(r.status, 400, `${ruta} ${JSON.stringify(partes).slice(0, 80)}`)
  }
  assert.ok(!existsSync(join(dir, 'plantilla.txt')) && !existsSync(join(dir, 'datos.json')))
  assert.ok(!existsSync(join(PW(), 'nadie')))
  // Bien: los dos archivos; luego solo uno reemplaza ese.
  const ok = await subir('/plantillas/c1/contrato', buenos)
  assert.equal(ok.status, 303)
  assert.equal(ok.headers.location, '/')
  assert.equal(readFileSync(join(dir, 'plantilla.txt'), 'utf8'), 'CONTRATO {{evento.nombre}}\n')
  assert.equal(statSync(join(dir, 'datos.json')).mode & 0o777, 0o600)
  const uno = await subir('/plantillas/c1/contrato', [
    { name: 'plantilla', filename: 'otra.txt', data: 'OTRA' },
    { name: 'datos', filename: '', data: '' },
  ])
  assert.equal(uno.status, 303)
  assert.equal(readFileSync(join(dir, 'plantilla.txt'), 'utf8'), 'OTRA')
  assert.equal(readFileSync(join(dir, 'datos.json'), 'utf8'), '{"titulo":"Contrato"}')
})

test('GET /plantillas/<cliente>/<tipo>/<archivo>: descarga de la carpeta de trabajo; con archivos aparecen vista previa y publicar', async () => {
  const dir = join(PW(), 'c1', 'recibo')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'plantilla.txt'), 'RECIBO')
  writeFileSync(join(dir, 'datos.json'), '{"titulo":"Recibo"}')
  const r = await pedir({ ruta: '/plantillas/c1/recibo/datos.json', origen: null, binario: true })
  assert.equal(r.status, 200)
  assert.match(r.headers['content-type'], /^application\/json/)
  assert.match(r.headers['content-disposition'], /filename="c1-recibo-datos\.json"/)
  assert.equal(r.texto, '{"titulo":"Recibo"}')
  // Sin prueba.pdf todavía, un archivo que no se sirve, otro cliente, ruta con `..`: 404.
  for (const ruta of [
    '/plantillas/c1/recibo/prueba.pdf',
    '/plantillas/c1/recibo/.env',
    '/plantillas/nadie/recibo/datos.json',
    '/plantillas/c1/recibo/..%2F..%2F..%2Ftrabajo.json',
    '/plantillas/c1/contract/datos.json',
  ])
    assert.equal((await pedir({ ruta })).status, 404, ruta)
  writeFileSync(join(dir, 'prueba.pdf'), '%PDF-1.4 falso')
  const pdf = await pedir({ ruta: '/plantillas/c1/recibo/prueba.pdf', binario: true })
  assert.equal(pdf.status, 200)
  assert.equal(pdf.headers['content-type'], 'application/pdf')
  assert.equal(pdf.texto, '%PDF-1.4 falso')
  const p = await pedir()
  assert.match(p.texto, /href="\/plantillas\/c1\/recibo\/plantilla\.txt"/)
  assert.match(p.texto, /href="\/plantillas\/c1\/recibo\/prueba\.pdf">Descargar PDF de prueba/)
  assert.match(p.texto, /name="accion" value="plantillas-vista"/)
  assert.match(p.texto, /name="accion" value="plantillas-publicar"/)
})

test('plantillas: Traer la actual y Vista previa lanzan trabajos con el cliente y el tipo', async () => {
  doblePlantillas()
  await libre()
  const traer = await post('/ejecutar', {
    accion: 'plantillas-traer',
    cliente: 'c1',
    tipo: 'contrato',
  })
  assert.equal(traer.status, 303, traer.texto.slice(0, 300))
  let fin = await terminado(traer.headers.location)
  assert.match(fin.texto, /Traer la plantilla actual: c1/)
  assert.match(fin.texto, /código 0/)
  assert.ok(lineas('plantillas-remote.sh').includes('c1 contrato export consola'))
  assert.match(fin.texto, /href="\/plantillas\/c1\/contrato\/datos\.json"/)

  const vista = await post('/ejecutar', {
    accion: 'plantillas-vista',
    cliente: 'c1',
    tipo: 'recibo',
  })
  assert.equal(vista.status, 303)
  fin = await terminado(vista.headers.location)
  assert.ok(lineas('plantillas-remote.sh').includes('c1 recibo preview consola'))
  assert.match(fin.texto, /href="\/plantillas\/c1\/recibo\/prueba\.pdf">Descargar PDF de prueba/)

  // Tipo o cliente fuera de lista: 400 y nada corre.
  const antes = lineas('plantillas-remote.sh').length
  for (const campos of [
    { accion: 'plantillas-vista', cliente: 'c1', tipo: 'contract' },
    { accion: 'plantillas-traer', cliente: 'nadie', tipo: 'recibo' },
  ])
    assert.equal((await post('/ejecutar', campos)).status, 400)
  assert.equal(lineas('plantillas-remote.sh').length, antes)
})

test('plantillas-publicar: la revisión corre el dry-run; con errores no hay Ejecutar; si pasa, Ejecutar corre apply', async () => {
  doblePlantillas()
  await libre()
  const marca = join(ll, 'plantilla-mala')
  writeFileSync(marca, '')
  try {
    const mala = await post('/revisar', {
      accion: 'plantillas-publicar',
      cliente: 'c1',
      tipo: 'contrato',
    })
    assert.equal(mala.status, 200)
    assert.match(mala.texto, /Revisar: Publicar plantilla/)
    assert.match(mala.texto, /Línea 3: variable desconocida \{\{cliente\.apodo\}\}/)
    assert.match(mala.texto, /No se puede ejecutar/)
    assert.doesNotMatch(mala.texto, /action="\/ejecutar"/)
  } finally {
    rmSync(marca, { force: true })
  }
  assert.ok(lineas('plantillas-remote.sh').includes('c1 contrato dry-run consola'))

  const buena = await post('/revisar', {
    accion: 'plantillas-publicar',
    cliente: 'c1',
    tipo: 'contrato',
  })
  assert.equal(buena.status, 200)
  assert.match(buena.texto, /la plantilla es válida; nada cambió/)
  assert.match(buena.texto, /Contrato de c1/)
  const f = formDe(buena.texto, '/ejecutar')
  assert.ok(f, 'hay Ejecutar')
  assert.match(f, /name="accion" value="plantillas-publicar"/)
  assert.match(f, /name="tipo" value="contrato"/)
  assert.ok(!lineas('plantillas-remote.sh').includes('c1 contrato apply consola'))

  // La simulación sola no se ejecuta por /ejecutar.
  const sim = await post('/ejecutar', {
    accion: 'plantillas-publicar-simular',
    cliente: 'c1',
    tipo: 'contrato',
  })
  assert.equal(sim.status, 400)

  const ej = await post('/ejecutar', {
    accion: 'plantillas-publicar',
    cliente: 'c1',
    tipo: 'contrato',
  })
  assert.equal(ej.status, 303)
  const fin = await terminado(ej.headers.location)
  assert.match(fin.texto, /Publicada la versión 4 de contract/)
  assert.ok(lineas('plantillas-remote.sh').includes('c1 contrato apply consola'))
})

test('plantillas-publicar en Starter: el rechazo del CLI se ve en el trabajo y ofrece reintentar', async () => {
  doblePlantillas()
  await libre()
  // El id del trabajo lleva el segundo: otro publicar de c1 en el mismo segundo chocaría.
  await siguienteSegundo()
  const marca = join(ll, 'starter')
  writeFileSync(marca, '')
  try {
    const ej = await post('/ejecutar', {
      accion: 'plantillas-publicar',
      cliente: 'c1',
      tipo: 'recibo',
    })
    assert.equal(ej.status, 303)
    const fin = await terminado(ej.headers.location)
    assert.match(fin.texto, /Tu plan no incluye documentos/)
    assert.match(fin.texto, /código 1, plantilla inválida, plan sin documentos o faltan archivos/)
    const f = formDe(fin.texto, '/revisar')
    assert.match(f, /name="accion" value="plantillas-publicar"/)
    assert.match(f, /name="tipo" value="recibo"/)
    assert.match(f, />Reintentar con los mismos datos</)
  } finally {
    rmSync(marca, { force: true })
  }
})

const TOK_WA = 'tok-prueba-9f3a|x&1234'
const waForm = {
  accion: 'whatsapp',
  cliente: 'c1',
  proveedor: 'greenapi',
  url: 'https://7103.api.greenapi.com',
  instancia: '7103000001',
  apiToken: TOK_WA,
}
const borradorDe = (texto) => /name="borrador" value="([0-9a-f]+)"/.exec(texto)?.[1]

test('GET /: la ficha muestra WhatsApp (proveedor, instancia, estado) y el formulario con el token oculto', async () => {
  const r = await pedir()
  assert.match(r.texto, /<h4>WhatsApp<\/h4>/)
  assert.match(r.texto, /Proveedor: Green API/)
  assert.match(r.texto, /Instancia: 7103000001/)
  assert.match(r.texto, /Estado: esperando QR/)
  const f = r.texto.match(/<form[^]*?name="accion" value="whatsapp"[^]*?<\/form>/)?.[0]
  assert.ok(f)
  assert.match(f, /<input name="apiToken" value="" type="password" autocomplete="off"/)
  assert.match(f, /<option value="greenapi" selected>Green API<\/option>/)
  assert.match(f, /<option value="fake">Simulado<\/option>/)
  // Uno por instalación, staging incluido (la puerta de la entrega lo configura).
  assert.equal((r.texto.match(/name="accion" value="whatsapp"/g) ?? []).length, 2)
})

test('whatsapp: la revisión enmascara el token, ejecutar lo manda por stdin y no queda en ningún lado', async () => {
  const rev = await post('/revisar', waForm)
  assert.equal(rev.status, 200)
  assert.ok(!rev.texto.includes('tok-prueba'), 'el token no sale en la revisión')
  assert.ok(!rev.texto.includes(esc(TOK_WA)))
  assert.match(rev.texto, /••••1234/)
  assert.match(rev.texto, /Green API/)
  assert.match(rev.texto, /7103000001/)
  assert.match(rev.texto, /https:\/\/7103\.api\.greenapi\.com/)
  assert.match(rev.texto, /whatsapp-remote\.sh c1/)
  const borrador = borradorDe(rev.texto)
  assert.ok(borrador)
  const f = formDe(rev.texto, '/ejecutar')
  assert.doesNotMatch(f, /apiToken/)

  await libre()
  const ej = await post('/ejecutar', { accion: 'whatsapp', borrador })
  assert.equal(ej.status, 303)
  const id = ej.headers.location.split('/').pop()
  assert.match(id, /-whatsapp-c1$/)
  const fin = await terminado(ej.headers.location)
  assert.equal(
    readFileSync(join(ll, 'whatsapp.entrada'), 'utf8'),
    'WHATSAPP_PROVIDER=greenapi\nGREENAPI_API_URL=https://7103.api.greenapi.com\n' +
      `GREENAPI_ID_INSTANCE=7103000001\nGREENAPI_API_TOKEN=${TOK_WA}\n`,
  )
  assert.ok(!readFileSync(join(ll, 'whatsapp.env'), 'utf8').includes('tok-prueba'))
  assert.deepEqual(lineas('whatsapp-remote.sh').at(-1), 'c1')
  const datos = readFileSync(join(tmp, 'logs', `${id}.datos.json`), 'utf8')
  assert.deepEqual(JSON.parse(datos), {
    accion: 'whatsapp',
    campos: { proveedor: 'greenapi', instancia: '7103000001' },
  })
  assert.ok(!readFileSync(join(tmp, 'logs', `${id}.log`), 'utf8').includes('tok-prueba'))
  assert.ok(!fin.texto.includes('tok-prueba'))
  assert.match(fin.texto, /Configurar WhatsApp: c1/)

  // El borrador es de un solo uso; sin borrador (aunque traiga el token) no corre nada.
  const antes = lineas('whatsapp-remote.sh').length
  const otra = await post('/ejecutar', { accion: 'whatsapp', borrador })
  assert.equal(otra.status, 410)
  assert.ok(!otra.texto.includes('tok-prueba'))
  const directo = await post('/ejecutar', waForm)
  assert.equal(directo.status, 410)
  assert.ok(!directo.texto.includes('tok-prueba'))
  assert.equal(lineas('whatsapp-remote.sh').length, antes)
})

test('whatsapp: un dato inválido vuelve con el motivo y sin el token', async () => {
  const r = await post('/revisar', { ...waForm, apiToken: 'tok-prueba con espacio' })
  assert.equal(r.status, 400)
  assert.match(r.texto, /token/)
  assert.ok(!r.texto.includes('tok-prueba'))
  assert.equal(borradorDe(r.texto), undefined)
})

test('whatsapp: un trabajo fallido no ofrece reintentar con los mismos datos', async () => {
  const marca = join(ll, 'falla')
  writeFileSync(marca, '')
  try {
    const rev = await post('/revisar', waForm)
    await libre()
    // El id del trabajo es por segundo: otro whatsapp-c1 en el mismo segundo chocaría.
    await siguienteSegundo()
    const ej = await post('/ejecutar', { accion: 'whatsapp', borrador: borradorDe(rev.texto) })
    assert.equal(ej.status, 303)
    const fin = await terminado(ej.headers.location)
    assert.match(fin.texto, /código 4, no sanó; volvió al \.env anterior/)
    assert.doesNotMatch(fin.texto, /Reintentar con los mismos datos/)
    assert.ok(!fin.texto.includes('tok-prueba'))
  } finally {
    rmSync(marca, { force: true })
  }
})

// Grupo de avisos (avisos-del-sistema §7): guardar o quitar el id por whatsapp-remote.sh y «Enviar prueba».
test('GET /: la ficha muestra el grupo de avisos («sin grupo» si no hay) y su formulario con los tres botones', async () => {
  const r = await pedir()
  assert.match(r.texto, /<h4>Grupo de avisos<\/h4>/)
  assert.match(r.texto, /Grupo de avisos: 120363430624584328@g\.us/)
  assert.match(r.texto, /Grupo de avisos: sin grupo/)
  // Guardar y quitar (dos formularios con la acción `grupo`) y la prueba, por instalación, staging incluido.
  assert.equal((r.texto.match(/name="accion" value="grupo"/g) ?? []).length, 4)
  assert.equal((r.texto.match(/name="quitar" value="1"/g) ?? []).length, 2)
  assert.equal((r.texto.match(/name="accion" value="grupo-prueba"/g) ?? []).length, 2)
  const guardar = r.texto.match(/<form[^]*?name="accion" value="grupo"[^]*?<\/form>/)?.[0]
  assert.ok(guardar)
  assert.match(guardar, /action="\/revisar"/)
  assert.match(guardar, /<input name="grupo" value="120363430624584328@g\.us"/)
  assert.match(guardar, /<button type="submit">Guardar grupo<\/button>/)
  const quitar = r.texto.match(
    /<form[^>]*>(?:(?!<\/form>)[^])*name="quitar" value="1"(?:(?!<\/form>)[^])*<\/form>/,
  )?.[0]
  assert.ok(quitar)
  assert.match(quitar, /action="\/revisar"/)
  assert.match(quitar, /name="accion" value="grupo"/)
  assert.match(quitar, /<button type="submit">Quitar grupo<\/button>/)
  const prueba = r.texto.match(
    /<form[^>]*>(?:(?!<\/form>)[^])*name="accion" value="grupo-prueba"(?:(?!<\/form>)[^])*<\/form>/,
  )?.[0]
  assert.ok(prueba)
  assert.match(prueba, /action="\/ejecutar"/)
  assert.match(prueba, /name="cliente" value="c1"/)
  assert.match(prueba, /<button type="submit">Enviar prueba<\/button>/)
  // El grupo no es un secreto, pero la ficha tampoco trae ningún token.
  assert.ok(!r.texto.includes('tok-prueba'))
})

test('grupo: la revisión muestra el comando sin el id (va por la entrada estándar) y ejecutar lo manda', async () => {
  const rev = await post('/revisar', { accion: 'grupo', cliente: 'c1', grupo: GRUPO_C1 })
  assert.equal(rev.status, 200)
  assert.match(rev.texto, /Revisar: Grupo de avisos/)
  assert.match(rev.texto, /whatsapp-remote\.sh c1/)
  assert.match(rev.texto, /entrada estándar/)
  assert.match(rev.texto, /web y worker se recrean/)
  assert.doesNotMatch(rev.texto, /<code>[^<]*@g\.us/)
  const f = formDe(rev.texto, '/ejecutar')
  assert.match(f, /name="accion" value="grupo"/)
  assert.match(f, /name="cliente" value="c1"/)
  assert.match(f, new RegExp(`name="grupo" value="${esc(GRUPO_C1)}"`))

  await libre()
  await siguienteSegundo()
  const ej = await post('/ejecutar', { accion: 'grupo', cliente: 'c1', grupo: GRUPO_C1 })
  assert.equal(ej.status, 303)
  const id = ej.headers.location.split('/').pop()
  assert.match(id, /-grupo-c1$/)
  const fin = await terminado(ej.headers.location)
  assert.equal(
    readFileSync(join(ll, 'whatsapp.entrada'), 'utf8'),
    `WHATSAPP_GROUP_ID=${GRUPO_C1}\n`,
  )
  assert.deepEqual(lineas('whatsapp-remote.sh').at(-1), 'c1')
  assert.match(fin.texto, /Grupo de avisos: c1/)
  assert.match(fin.texto, /código 0, listo/)
  const datos = JSON.parse(readFileSync(join(tmp, 'logs', `${id}.datos.json`), 'utf8'))
  assert.equal(datos.accion, 'grupo')
  assert.equal(datos.campos.grupo, GRUPO_C1)
})

test('grupo: quitar manda WHATSAPP_GROUP_ID=- y la revisión lo dice', async () => {
  const rev = await post('/revisar', { accion: 'grupo', cliente: 'c1', quitar: '1' })
  assert.equal(rev.status, 200)
  assert.match(rev.texto, /Se quita el grupo de avisos/)
  const f = formDe(rev.texto, '/ejecutar')
  assert.match(f, /name="quitar" value="1"/)
  await libre()
  await siguienteSegundo()
  const ej = await post('/ejecutar', { accion: 'grupo', cliente: 'c1', quitar: '1', grupo: '' })
  assert.equal(ej.status, 303)
  await terminado(ej.headers.location)
  assert.equal(readFileSync(join(ll, 'whatsapp.entrada'), 'utf8'), 'WHATSAPP_GROUP_ID=-\n')
})

test('grupo: un id inválido o un cliente que no existe vuelven con el motivo y no corren nada', async () => {
  const antes = lineas('whatsapp-remote.sh').length
  for (const [campos, motivo] of [
    [{ cliente: 'c1', grupo: '123@c.us' }, /grupo inválido/],
    [{ cliente: 'c1', grupo: '' }, /grupo inválido/],
    [{ cliente: 'c1', grupo: '1203634306 @g.us' }, /grupo inválido/],
    [{ cliente: 'nadie', grupo: GRUPO_C1 }, /no existe/],
  ]) {
    const r = await post('/revisar', { accion: 'grupo', ...campos })
    assert.equal(r.status, 400, JSON.stringify(campos))
    assert.match(r.texto, motivo)
    const e = await post('/ejecutar', { accion: 'grupo', ...campos })
    assert.equal(e.status, 400, JSON.stringify(campos))
  }
  assert.equal(lineas('whatsapp-remote.sh').length, antes)
})

test('grupo-prueba: corre grupo-prueba-remote.sh con el cliente y un fallo ofrece reintentar directo', async () => {
  await libre()
  await siguienteSegundo()
  const ej = await post('/ejecutar', { accion: 'grupo-prueba', cliente: 'c1' })
  assert.equal(ej.status, 303)
  assert.match(ej.headers.location, /-grupo-prueba-c1$/)
  const fin = await terminado(ej.headers.location)
  assert.deepEqual(lineas('grupo-prueba-remote.sh').at(-1), 'c1')
  assert.match(fin.texto, /Enviar prueba al grupo: c1/)
  assert.match(fin.texto, /código 0, aceptado/)
  assert.doesNotMatch(fin.texto, /Reintentar con los mismos datos/)

  const marca = join(ll, 'falla')
  writeFileSync(marca, '')
  try {
    await libre()
    await siguienteSegundo()
    const mal = await post('/ejecutar', { accion: 'grupo-prueba', cliente: 'c1' })
    assert.equal(mal.status, 303)
    const f2 = await terminado(mal.headers.location)
    assert.match(f2.texto, /código 1, rechazado o sin grupo/)
    assert.match(f2.texto, />Reintentar con los mismos datos</)
    assert.match(formDe(f2.texto, '/ejecutar'), /name="accion" value="grupo-prueba"/)
  } finally {
    rmSync(marca, { force: true })
  }
  // Cliente que no existe: no corre nada.
  const n = lineas('grupo-prueba-remote.sh').length
  const no = await post('/ejecutar', { accion: 'grupo-prueba', cliente: 'nadie' })
  assert.equal(no.status, 400)
  assert.equal(lineas('grupo-prueba-remote.sh').length, n)
})
