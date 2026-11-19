import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { depsReales, fila, listarInstalaciones, recolectar } from './consola/metricas.mjs'

const H = 3_600_000
const ahora = Date.parse('2026-11-06T18:00:00Z') // 12:00 en America/Monterrey

const bien = () => ({
  dir: '/srv/citaagil/c1',
  etiqueta: 'c1',
  env: {
    APP_URL: 'https://c1.com',
    WEB_PORT: '3101',
    PLAN: 'plus',
    MAX_VENUES: '5',
    MAX_USERS: '20',
  },
  health: {
    http: 200,
    status: 'ok',
    version: '1.0.0',
    maintenance: false,
    db: 'ok',
    migration: '20261103193000_restore_cancel_reason',
    workerHeartbeatAgeSec: 12,
  },
  check: { ok: true, counts: { dlq: 0, uncertainOld: 0, documentsBad: 0 }, problems: [] },
  stats: {
    v: 1,
    usuarios: { activos: 4, archivados: 1 },
    salones: { activos: 2, archivados: 0 },
    alta: '2026-10-20T18:04:11.000Z',
    ultimoInicioSesion: '2026-11-06T15:30:00.000Z',
    eventos: { proximos: 12, creados30d: 7 },
    citas30d: 9,
    mensajes30d: { enviados: 31, fallidos: 1 },
    documentos30d: 14,
  },
  estados: [],
  respaldo: { local: ahora - 3 * H, subida: ahora - 2 * H },
  ensayo: { fecha: '2026-11-01T09:00:00Z', resultado: 'bien', min: 3 },
  ramMb: 512,
})

test('fila con todo bien: sin problemas y columnas llenas', () => {
  const f = fila(bien(), ahora)
  assert.deepEqual(f.problemas, [])
  assert.equal(f.usuarios, '4 / 20')
  assert.equal(f.salones, '2 / 5')
  assert.equal(f.version, '1.0.0')
  assert.equal(f.estado, 'ok')
  assert.equal(f.url, 'https://c1.com')
  assert.equal(f.puerto, '3101')
  assert.equal(f.plan, 'plus')
  assert.equal(f.eventosProximos, '12')
  assert.equal(f.alta, '2026-10-20')
  assert.equal(f.ultimoInicioSesion, '2026-11-06 09:30')
  assert.equal(f.respaldoLocal, '2026-11-06 09:00')
  assert.equal(f.ram, '512 MiB')
  assert.equal(f.ensayo, 'bien, 3 min (2026-11-01)')
  assert.equal(f.fallas, '—')
})

test('fila sin cli stats: «—» en esas columnas, sin problema por eso', () => {
  for (const stats of [{ error: 'sin dato' }, { v: 2, usuarios: { activos: 9 } }]) {
    const f = fila({ ...bien(), stats }, ahora)
    assert.deepEqual(f.problemas, [])
    for (const c of [
      'usuarios',
      'salones',
      'alta',
      'ultimoInicioSesion',
      'eventosProximos',
      'eventosCreados30d',
      'citas30d',
      'mensajesEnviados30d',
      'mensajesFallidos30d',
      'documentos30d',
    ]) {
      assert.equal(f[c], '—', c)
    }
    assert.equal(f.version, '1.0.0')
    assert.equal(f.url, 'https://c1.com')
    assert.equal(f.avisosFallidos, '0')
  }
})

test('fila con salud degradada, falla abierta, subida vieja y ensayo fallido', () => {
  const f = fila(
    {
      ...bien(),
      health: { http: 503, status: 'degraded', version: '1.0.0', workerHeartbeatAgeSec: 900 },
      estados: [{ sufijo: 'resp', desde: Date.parse('2026-11-06T14:05:00Z') }],
      respaldo: { local: ahora - H, subida: ahora - 27 * H },
      ensayo: { fecha: '2026-11-01T09:00:00Z', resultado: 'FALLA', min: 130 },
    },
    ahora,
  )
  assert.deepEqual(f.problemas, [
    'c1: degradada',
    'c1: falla abierta resp desde 08:05',
    'c1: subida atrasada',
    'c1: el último ensayo falló (2026-11-01)',
  ])
  assert.equal(f.fallas, 'resp desde 08:05')
})

test('fila: caída, sin marcas de respaldo y problemas de cli check', () => {
  const f = fila(
    {
      ...bien(),
      health: { error: 'connect ECONNREFUSED' },
      estados: [{ sufijo: 'app', desde: Date.parse('2026-11-05T14:05:00Z') }],
      respaldo: { local: null, subida: null },
      check: { ok: false, counts: { dlq: 2 }, problems: ['2 avisos en la cola de fallidos'] },
    },
    ahora,
  )
  assert.deepEqual(f.problemas, [
    'c1: caída',
    'c1: falla abierta app desde 2026-11-05 08:05',
    'c1: respaldo local atrasado',
    'c1: subida atrasada',
    'c1: 2 avisos en la cola de fallidos',
  ])
  assert.equal(f.estado, 'sin dato: connect ECONNREFUSED')
  assert.equal(f.version, '—')
  assert.equal(f.respaldoLocal, 'sin marca')
})

test('fila: una fuente con error dice «sin dato» y el motivo, sin tumbar la fila', () => {
  const f = fila({ ...bien(), check: { error: 'se colgó' }, ramMb: { error: 'sin docker' } }, ahora)
  assert.equal(f.avisosFallidos, 'sin dato: se colgó')
  assert.equal(f.ram, 'sin dato: sin docker')
  assert.equal(f.usuarios, '4 / 20')
  assert.deepEqual(f.problemas, [])
})

/** Dobles de E/S: nada toca Docker ni el disco real. */
function dobles({ envTexto, falla = {} } = {}) {
  const llamadas = []
  const dir = '/srv/citaagil/c1'
  const archivos = {
    [`${dir}/.env`]:
      envTexto ?? 'APP_URL=https://c1.com\nWEB_PORT=3101\nPLAN=plus\nMAX_USERS=20\nMAX_VENUES=5\n',
    '/estado/c1.resp': 'falla 1762437900 1762441500\n',
    '/estado/c1.app': 'ok 1762437900 1762441500\n',
    '/estado/c10.app': 'falla 1762437900 1762441500\n',
    '/logs/ensayos.log':
      '2026-10-01T09:00:00Z c1 FALLA 130 min respaldo x\n' +
      '2026-11-01T09:00:00Z c1 bien 3 min respaldo y\n' +
      '2026-11-02T09:00:00Z c2 FALLA 1 min respaldo z\n',
  }
  const deps = {
    cfg: { ops: '/ops', estado: '/estado', logs: '/logs' },
    async ejecutar(cmd, args) {
      llamadas.push([cmd, ...args])
      if (cmd === 'docker')
        return { code: 0, stdout: '100MiB / 1.9GiB\n1.5GiB / 1.9GiB\n512KiB / 1GiB\n', stderr: '' }
      const sub = args.at(-1)
      if (falla[sub]) throw new Error(falla[sub])
      if (sub === 'check')
        return {
          code: 0,
          stdout: 'aviso suelto\n{"ok":true,"counts":{"dlq":0},"problems":[]}\n',
          stderr: '',
        }
      if (sub === 'stats')
        return { code: 0, stdout: JSON.stringify(bien().stats) + '\n', stderr: '' }
      return { code: 0, stdout: 'id1\nid2\nid3\n', stderr: '' } // dc ps -q
    },
    async leer(ruta) {
      if (ruta in archivos) return archivos[ruta]
      throw Object.assign(new Error(`ENOENT ${ruta}`), { code: 'ENOENT' })
    },
    async listar(d) {
      return Object.keys(archivos)
        .filter((r) => r.startsWith(d + '/'))
        .map((r) => r.slice(d.length + 1))
    },
    async mtimeMs(ruta) {
      if (ruta.endsWith('ULTIMO_LOCAL')) return ahora - H
      throw Object.assign(new Error('no existe'), { code: 'ENOENT' })
    },
    async http(url) {
      llamadas.push(['http', url])
      return { status: 503, json: { status: 'degraded', version: '1.0.0' } }
    },
  }
  return { deps, llamadas, inst: { dir, etiqueta: 'c1' } }
}

test('recolectar: una fuente que falla deja { error } y las demás se llenan', async () => {
  const { deps, inst, llamadas } = dobles({ falla: { check: 'se colgó' } })
  const d = await recolectar(inst, deps)
  assert.deepEqual(d.check, { error: 'se colgó' })
  assert.equal(d.stats.v, 1)
  assert.deepEqual(d.health, { http: 503, status: 'degraded', version: '1.0.0' })
  assert.ok(llamadas.some((l) => l[0] === 'http' && l[1] === 'http://127.0.0.1:3101/api/health'))
  assert.deepEqual(d.estados, [{ sufijo: 'resp', desde: 1762437900000 }])
  assert.deepEqual(d.respaldo, { local: ahora - H, subida: null })
  assert.deepEqual(d.ensayo, { fecha: '2026-11-01T09:00:00Z', resultado: 'bien', min: 3 })
  assert.equal(d.ramMb, 1637) // 100 + 1536 + 0.5 MiB, redondeado
  // Argumentos como arreglo: la carpeta y el subcomando nunca entran en la cadena de shell.
  const cli = llamadas.find((l) => l.at(-1) === 'stats')
  assert.deepEqual(cli.slice(0, 2), ['bash', '-c'])
  assert.deepEqual(cli.slice(3), ['_', '/ops', '/srv/citaagil/c1', 'stats'])
  assert.deepEqual(
    llamadas.find((l) => l[0] === 'docker'),
    ['docker', 'stats', '--no-stream', '--format', '{{.MemUsage}}', 'id1', 'id2', 'id3'],
  )
})

const PLANTILLAS = [
  { kind: 'contract', version: 3, layoutVersion: 2, fecha: '2026-11-16T20:15:00.000Z' },
  { kind: 'receipt', version: 1, layoutVersion: 1, fecha: '2026-10-20T18:04:11.000Z' },
]

test('recolectar: check, stats, landing, plantillas y whatsapp corren de uno en uno (un solo CLI a la vez en el web)', async () => {
  const { deps, inst } = dobles()
  let activos = 0
  let maximo = 0
  const orden = []
  const d = await recolectar(inst, {
    ...deps,
    async ejecutar(cmd, args) {
      if (!String(args[1]).includes('cli_web')) return deps.ejecutar(cmd, args)
      activos++
      maximo = Math.max(maximo, activos)
      const sub = String(args[1])
      const que = sub.includes('landing')
        ? 'landing'
        : sub.includes('templates')
          ? 'plantillas'
          : sub.includes('whatsapp')
            ? 'whatsapp'
            : args.at(-1)
      orden.push(que)
      await new Promise((r) => setTimeout(r, 15))
      activos--
      if (que === 'landing') return { code: 0, stdout: '{"estado":"x"}\n', stderr: '' }
      if (que === 'plantillas')
        return { code: 0, stdout: `aviso\n${JSON.stringify(PLANTILLAS)}\n`, stderr: '' }
      if (que === 'whatsapp')
        return { code: 0, stdout: '{"v":1,"state":"connected"}\n', stderr: '' }
      return deps.ejecutar(cmd, args)
    },
  })
  assert.equal(maximo, 1)
  assert.deepEqual(orden, ['check', 'stats', 'landing', 'plantillas', 'whatsapp'])
  assert.deepEqual(d.whatsapp, { v: 1, state: 'connected' })
  assert.deepEqual(d.check, { ok: true, counts: { dlq: 0 }, problems: [] })
  assert.equal(d.stats.v, 1)
  assert.deepEqual(d.landing, { estado: 'x' })
  assert.deepEqual(d.plantillas, PLANTILLAS)
})

test('recolectar: templates status con argumentos fijos; si falla o no es una lista, { error } y lo demás sigue', async () => {
  const { deps, inst, llamadas } = dobles()
  const d = await recolectar(inst, deps)
  const cli = llamadas.find((l) => String(l[2]).includes('templates'))
  assert.match(cli[2], /cli_web templates status --json$/)
  assert.deepEqual(cli.slice(3), ['_', '/ops', '/srv/citaagil/c1'])
  // El doble contesta la lista de `dc ps`: no es JSON, así que «sin dato».
  assert.deepEqual(d.plantillas, { error: 'sin dato' })
  assert.equal(d.stats.v, 1)
  for (const [code, stdout] of [
    [1, 'Uso: cli <create-owner|…>\n'],
    [0, '{"ok":true}\n'],
    [75, ''],
  ]) {
    const r = await recolectar(inst, {
      ...deps,
      async ejecutar(cmd, args) {
        if (String(args[1]).includes('templates')) return { code, stdout, stderr: '' }
        return deps.ejecutar(cmd, args)
      },
    })
    assert.ok(r.plantillas.error, `${code} ${stdout}`)
    assert.equal(r.stats.v, 1)
  }
})

test('fila: versión activa por tipo de documento; sin dato, «—» y sin problema', () => {
  const f = fila({ ...bien(), plantillas: PLANTILLAS }, ahora)
  assert.deepEqual(f.plantillas, {
    contrato: { version: 3, layoutVersion: 2, desde: '2026-11-16 14:15' },
    recibo: { version: 1, layoutVersion: 1, desde: '2026-10-20 12:04' },
    'estado-de-cuenta': null,
  })
  assert.deepEqual(f.problemas, [])
  for (const plantillas of [undefined, { error: 'sin dato (código 1)' }, { ok: true }]) {
    const g = fila({ ...bien(), plantillas }, ahora)
    assert.deepEqual(g.plantillas, { error: plantillas?.error ?? 'sin dato' })
    assert.deepEqual(g.problemas, [])
  }
  // Un renglón raro no tumba los demás.
  const h = fila(
    {
      ...bien(),
      plantillas: [
        null,
        { kind: 'otro', version: 9 },
        { kind: 'statement', version: 'x' },
        { kind: 'receipt', version: 2, layoutVersion: 2, fecha: 'no-es-fecha' },
      ],
    },
    ahora,
  )
  assert.deepEqual(h.plantillas, {
    contrato: null,
    recibo: { version: 2, layoutVersion: 2, desde: '—' },
    'estado-de-cuenta': null,
  })
})

test('recolectar: el ensayo también se encuentra por el nombre de la carpeta', async () => {
  const { deps } = dobles()
  const d = await recolectar(
    { dir: '/docker/staging-citaagil', etiqueta: 'staging' },
    {
      ...deps,
      async leer(ruta) {
        if (ruta === '/docker/staging-citaagil/.env') return 'WEB_PORT=3040\n'
        if (ruta === '/logs/ensayos.log')
          return '2026-10-01T09:00:00Z staging-citaagil FALLA 3 min respaldo x\n'
        return deps.leer(ruta)
      },
    },
  )
  assert.deepEqual(d.ensayo, { fecha: '2026-10-01T09:00:00Z', resultado: 'FALLA', min: 3 })
})

test('recolectar: del .env no sale ningún secreto', async () => {
  const { deps, inst } = dobles({
    envTexto: 'WEB_PORT=3101\nPOSTGRES_PASSWORD=supersecreto-123\nBETTER_AUTH_SECRET=otro-456\n',
  })
  const texto = JSON.stringify(await recolectar(inst, deps))
  assert.ok(!texto.includes('supersecreto-123'))
  assert.ok(!texto.includes('otro-456'))
})

test('recolectar: sin cli stats (versión vieja) da «sin dato» y la fila no lo cuenta como problema', async () => {
  const { deps, inst } = dobles()
  const d = await recolectar(inst, {
    ...deps,
    async ejecutar(cmd, args) {
      if (args.at(-1) === 'stats') return { code: 1, stdout: '', stderr: 'Uso: cli <…>' }
      return deps.ejecutar(cmd, args)
    },
  })
  assert.match(d.stats.error, /^sin dato/)
  const f = fila(d, ahora)
  assert.equal(f.usuarios, '—')
  assert.ok(!f.problemas.some((p) => /stats|sin dato/.test(p)))
})

test('recolectar: sin .env legible, la salud no se consulta y queda { error }', async () => {
  const { deps } = dobles()
  const d = await recolectar({ dir: '/srv/citaagil/nadie', etiqueta: 'nadie' }, deps)
  assert.ok(d.env.error)
  assert.ok(d.health.error)
})

const bashMayor = Number(/version (\d+)/.exec(execFileSync('bash', ['--version']).toString())?.[1])

test(
  'listarInstalaciones usa la lista de lib/comun.sh: clientes y staging, sin ensayos',
  { skip: bashMayor < 4 && 'necesita bash >= 4 (macOS trae 3.2); córrela en un contenedor' },
  async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'consola-'))
    try {
      for (const d of ['srv/c1', 'srv/_ensayo-c1', 'srv/c2', 'staging'])
        mkdirSync(join(tmp, d), { recursive: true })
      for (const d of ['srv/c1', 'srv/_ensayo-c1', 'staging'])
        writeFileSync(join(tmp, d, '.env'), 'WEB_PORT=1\n')
      const ops = fileURLToPath(new URL('.', import.meta.url)).replace(/\/$/, '')
      const deps = depsReales({
        ops,
        env: {
          ...process.env,
          CITAAGIL_ROOT: join(tmp, 'srv'),
          CITAAGIL_EXTRA: join(tmp, 'staging'),
        },
      })
      assert.deepEqual(await listarInstalaciones(deps), [
        { dir: join(tmp, 'srv/c1'), etiqueta: 'c1' },
        { dir: join(tmp, 'staging'), etiqueta: 'staging' },
      ])
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  },
)

test('depsReales.ejecutar: da código y salida', async () => {
  const { ejecutar } = depsReales({ ops: '/nada' })
  assert.deepEqual(await ejecutar('bash', ['-c', 'echo hola; echo mal >&2; exit 2']), {
    code: 2,
    stdout: 'hola\n',
    stderr: 'mal\n',
  })
})

test('depsReales.ejecutar: al vencer el tope mata el grupo entero, no solo el bash', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'consola-'))
  try {
    const archivo = join(tmp, 'hijo.pid')
    const { ejecutar } = depsReales({ ops: '/nada' })
    const inicio = Date.now()
    await assert.rejects(
      ejecutar('bash', ['-c', 'sleep 30 & echo $! > "$1"; wait', '_', archivo], {
        timeoutMs: 200,
      }),
      /sin respuesta en/,
    )
    assert.ok(Date.now() - inicio < 2000)
    const hijo = Number(readFileSync(archivo, 'utf8'))
    assert.ok(hijo > 0)
    // El huérfano lo recoge init: se espera hasta 2 s a que deje de existir.
    const vivo = () => {
      try {
        process.kill(hijo, 0)
        return true
      } catch (e) {
        assert.equal(e.code, 'ESRCH')
        return false
      }
    }
    for (let i = 0; i < 40 && vivo(); i++) await new Promise((r) => setTimeout(r, 50))
    assert.throws(() => process.kill(hijo, 0), { code: 'ESRCH' })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('recolectar: whatsapp con cli_web whatsapp status --json; código 1 (config inválida) es «sin dato»', async () => {
  const { deps, inst, llamadas } = dobles()
  const json =
    '{"v":1,"provider":"greenapi","instance":"7103000001","state":"waiting_qr","detail":null}'
  const con = (code, stdout) => ({
    ...deps,
    async ejecutar(cmd, args) {
      if (String(args[1]).includes('whatsapp')) {
        llamadas.push([cmd, ...args])
        return { code, stdout, stderr: '' }
      }
      return deps.ejecutar(cmd, args)
    },
  })
  const d = await recolectar(inst, con(0, `{"level":30}\n${json}\n`))
  assert.deepEqual(d.whatsapp, JSON.parse(json))
  const l = llamadas.find((x) => String(x[2]).includes('whatsapp'))
  assert.equal(l[2], 'source "$1/lib/comun.sh"; cd "$2" && cli_web whatsapp status --json')
  assert.deepEqual(l.slice(3), ['_', '/ops', '/srv/citaagil/c1'])
  const mal = await recolectar(inst, con(1, 'Configuración inválida: …\n'))
  assert.deepEqual(mal.whatsapp, { error: 'sin dato (código 1)' })
})

test('fila: whatsapp con proveedor, instancia y estado; sin CLI, lo del .env', () => {
  const d = bien()
  d.env = { ...d.env, WHATSAPP_PROVIDER: 'greenapi', GREENAPI_ID_INSTANCE: '7103000001' }
  d.whatsapp = {
    v: 1,
    provider: 'greenapi',
    instance: '7103000001',
    state: 'error',
    detail: 'bloqueado',
    group: '120363430624584328@g.us',
  }
  assert.deepEqual(fila(d, ahora).whatsapp, {
    proveedor: 'greenapi',
    instancia: '7103000001',
    url: null,
    estado: 'error',
    detalle: 'bloqueado',
    grupo: '120363430624584328@g.us',
    error: null,
  })
  d.env.GREENAPI_API_URL = 'https://7103.api.greenapi.com'
  d.whatsapp = { error: 'sin dato (código 1)' }
  assert.deepEqual(fila(d, ahora).whatsapp, {
    proveedor: 'greenapi',
    instancia: '7103000001',
    url: 'https://7103.api.greenapi.com',
    estado: null,
    detalle: null,
    grupo: null,
    error: 'sin dato (código 1)',
  })
  // Sin respuesta del CLI, el grupo sale del .env; con un CLI viejo (sin `group`), también.
  d.env.WHATSAPP_GROUP_ID = '120363999999999999@g.us'
  assert.equal(fila(d, ahora).whatsapp.grupo, '120363999999999999@g.us')
  d.whatsapp = { v: 1, provider: 'greenapi', instance: '7103000001', state: 'connected' }
  assert.equal(fila(d, ahora).whatsapp.grupo, '120363999999999999@g.us')
  // Si el CLI responde con `group`, manda él (aunque sea null).
  d.whatsapp = { ...d.whatsapp, group: null }
  assert.equal(fila(d, ahora).whatsapp.grupo, null)
  d.whatsapp = { error: 'sin dato (código 1)' }
  // Lebytek: la instancia sale de su variable; sin nada en el .env, «fake» no se inventa.
  d.env = { ...bien().env, WHATSAPP_PROVIDER: 'lebytek', LEBYTEK_INSTANCE_ID: 'inst-1' }
  assert.equal(fila(d, ahora).whatsapp.instancia, 'inst-1')
  d.env = bien().env
  d.whatsapp = undefined
  assert.equal(fila(d, ahora).whatsapp.proveedor, null)
})
