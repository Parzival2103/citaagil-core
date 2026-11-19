// Métricas de cada instalación para la consola (diseño §2). Lee lo que ya existe; no reimplementa
// la lista de instalaciones ni consulta tablas de la app: de la app solo llegan conteos y fechas.
import { spawn } from 'node:child_process'
import { readFile, readdir, stat } from 'node:fs/promises'
import { basename } from 'node:path'
import { TIPOS_PLANTILLA } from './acciones.mjs'
import { leerEnv } from './envfile.mjs'

/** El mismo umbral que `healthcheck.sh`: 26 h. */
export const UMBRAL_RESPALDO_MS = 93_600_000
const SIN = '—'
const ZONA = 'America/Monterrey'

const LISTA =
  'source "$1/lib/comun.sh"; mapfile -t ds < <(instalaciones); ' +
  'for d in "${ds[@]}"; do printf "%s\\t%s\\n" "$d" "$(etiqueta "$d")"; done'
// `$3` es `check` o `stats`, nunca un valor del formulario.
// Con `cli_web`: node directo y de uno en uno por instalación (candado compartido con el healthcheck).
const CLI = 'source "$1/lib/comun.sh"; cd "$2" && cli_web "$3" --json'
const CLI_LANDING = 'source "$1/lib/comun.sh"; cd "$2" && cli_web landing status'
// Versión activa de cada plantilla de documentos (diseño plantillas-documentos §7).
const CLI_PLANTILLAS = 'source "$1/lib/comun.sh"; cd "$2" && cli_web templates status --json'
// Estado de la conexión de WhatsApp (diseño whatsapp-conexion §5): nunca imprime el token ni el QR.
const CLI_WHATSAPP = 'source "$1/lib/comun.sh"; cd "$2" && cli_web whatsapp status --json'
// Más que los 20 s de antes: el candado puede esperar hasta 25 s a que termine otro CLI.
const TOPE_CLI_MS = 40_000
const PS = 'source "$1/lib/comun.sh"; cd "$2" && dc ps -q'

/** E/S real. `cfg` trae `ops`, `estado`, `logs` y, opcional, `env` para los procesos. */
export function depsReales(cfg) {
  const env = cfg.env ?? process.env
  return {
    cfg,
    ejecutar(cmd, args, { timeoutMs = 20_000, env: envExtra } = {}) {
      return new Promise((resolve, reject) => {
        // Grupo propio: al vencer el tope muere todo lo que lanzó el bash (por ejemplo, un
        // `docker compose exec` contra un contenedor colgado), no solo el bash. El `timeout` de
        // `spawn` solo mataría al bash y dejaría huérfanos en cada vuelta.
        const p = spawn(cmd, args, {
          env: envExtra ?? env,
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: true,
        })
        let stdout = ''
        let stderr = ''
        let listo = false
        const tope = setTimeout(() => {
          listo = true
          try {
            process.kill(-p.pid, 'SIGKILL')
          } catch {
            // El grupo ya no existe.
          }
          reject(new Error(`sin respuesta en ${Math.round(timeoutMs / 1000)} s`))
        }, timeoutMs)
        p.stdout.on('data', (b) => (stdout += b))
        p.stderr.on('data', (b) => (stderr += b))
        p.on('error', (e) => {
          clearTimeout(tope)
          if (!listo) reject(e)
          listo = true
        })
        p.on('close', (code, signal) => {
          clearTimeout(tope)
          if (listo) return
          listo = true
          if (signal) reject(new Error(`terminó por la señal ${signal}`))
          else resolve({ code, stdout, stderr })
        })
      })
    },
    leer: (ruta) => readFile(ruta, 'utf8'),
    listar: (dir) => readdir(dir),
    mtimeMs: async (ruta) => (await stat(ruta)).mtimeMs,
    async http(url, timeoutMs) {
      const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
      let json = null
      try {
        json = await r.json()
      } catch {
        // Un cuerpo que no es JSON se trata como sin dato.
      }
      return { status: r.status, json }
    },
  }
}

/** La lista única de `lib/comun.sh` (clientes y staging, sin `_ensayo-*`). */
export async function listarInstalaciones(deps) {
  const r = await deps.ejecutar('bash', ['-c', LISTA, '_', deps.cfg.ops], { timeoutMs: 10_000 })
  if (r.code !== 0) throw new Error(`instalaciones salió con ${r.code}: ${r.stderr.trim()}`)
  return r.stdout
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [dir, etiqueta] = l.split('\t')
      return { dir, etiqueta }
    })
}

const motivo = (e) => (e instanceof Error ? e.message : String(e))
const noExiste = (e) => e?.code === 'ENOENT'

/** Corre una fuente; si falla deja `{ error }` y nunca rechaza. */
async function fuente(fn) {
  try {
    return await fn()
  } catch (e) {
    return { error: motivo(e) }
  }
}

/** La última línea de stdout que parsea como JSON. */
function ultimoJson(texto) {
  const lineas = texto
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  for (let i = lineas.length - 1; i >= 0; i--) {
    try {
      const v = JSON.parse(lineas[i])
      if (v && typeof v === 'object') return v
    } catch {
      // sigue con la anterior
    }
  }
  return null
}

const MIB = {
  B: 1 / 1048576,
  KiB: 1 / 1024,
  MiB: 1,
  GiB: 1024,
  kB: 1 / 1048.576,
  MB: 1 / 1.048576,
  GB: 953.674,
}

/** Suma la parte antes de `/` de cada línea de `docker stats --format '{{.MemUsage}}'`, en MiB. */
export function sumarMemoria(texto) {
  let total = 0
  for (const linea of texto.split('\n')) {
    const m = /^\s*([\d.]+)\s*([A-Za-z]+)\s*\//.exec(linea)
    if (m && MIB[m[2]] !== undefined) total += Number(m[1]) * MIB[m[2]]
  }
  return Math.round(total)
}

/** Junta los datos de una instalación. Cada fuente tiene su tope y su `try`. */
export async function recolectar(inst, deps) {
  const { dir, etiqueta } = inst
  const { ops, estado, logs } = deps.cfg

  const cli = (sub) =>
    fuente(async () => {
      const r = await deps.ejecutar('bash', ['-c', CLI, '_', ops, dir, sub], {
        timeoutMs: TOPE_CLI_MS,
      })
      const json = r.code === 0 || r.code === 2 ? ultimoJson(r.stdout) : null
      if (!json)
        return { error: r.code === 0 || r.code === 2 ? 'sin dato' : `sin dato (código ${r.code})` }
      return json
    })

  const mtime = async (ruta) => {
    try {
      return await deps.mtimeMs(ruta)
    } catch (e) {
      if (noExiste(e)) return null
      throw e
    }
  }

  const env = await fuente(async () => leerEnv(await deps.leer(`${dir}/.env`)))

  const landing = () =>
    fuente(async () => {
      const r = await deps.ejecutar('bash', ['-c', CLI_LANDING, '_', ops, dir], {
        timeoutMs: TOPE_CLI_MS,
      })
      const json = r.code === 0 ? ultimoJson(r.stdout) : null
      if (!json) throw new Error(r.code === 0 ? 'sin dato' : `sin dato (código ${r.code})`)
      return json
    })

  const plantillas = () =>
    fuente(async () => {
      const r = await deps.ejecutar('bash', ['-c', CLI_PLANTILLAS, '_', ops, dir], {
        timeoutMs: TOPE_CLI_MS,
      })
      const json = r.code === 0 ? ultimoJson(r.stdout) : null
      if (!Array.isArray(json))
        throw new Error(r.code === 0 ? 'sin dato' : `sin dato (código ${r.code})`)
      return json
    })

  // Salida 0 con cualquier estado; 1 si la configuración es inválida (o la app no trae el comando).
  const whatsapp = () =>
    fuente(async () => {
      const r = await deps.ejecutar('bash', ['-c', CLI_WHATSAPP, '_', ops, dir], {
        timeoutMs: TOPE_CLI_MS,
      })
      const json = r.code === 0 ? ultimoJson(r.stdout) : null
      if (!json) throw new Error(r.code === 0 ? 'sin dato' : `sin dato (código ${r.code})`)
      return json
    })

  // check, stats, landing, whatsapp y plantillas van uno tras otro: cada CLI suma ~220 MB en el `web`
  // (tope 768 MB). Nunca en paralelo.
  const cliEnFila = (async () => {
    const check = await cli('check')
    const stats = await cli('stats')
    const landingDatos = await landing()
    const plantillasDatos = await plantillas()
    const whatsappDatos = await whatsapp()
    return { check, stats, landingDatos, plantillasDatos, whatsappDatos }
  })()

  const [health, estados, respaldo, ensayo, ramMb, enFila] = await Promise.all([
    fuente(async () => {
      if (env.error) throw new Error('sin .env')
      if (!/^\d+$/.test(env.WEB_PORT ?? '')) throw new Error('sin WEB_PORT en el .env')
      // El cuerpo vale también con 503: distingue «degradada» de «no contesta».
      const r = await deps.http(`http://127.0.0.1:${env.WEB_PORT}/api/health`, 3000)
      if (!r.json || typeof r.json !== 'object') throw new Error(`HTTP ${r.status} sin cuerpo`)
      return { http: r.status, ...r.json }
    }),
    fuente(async () => {
      let nombres
      try {
        nombres = await deps.listar(estado)
      } catch (e) {
        if (noExiste(e)) return []
        throw e
      }
      const out = []
      for (const n of nombres.filter((x) => x.startsWith(`${etiqueta}.`)).sort()) {
        const [que, desde] = (await deps.leer(`${estado}/${n}`)).trim().split(/\s+/)
        if (que === 'falla')
          out.push({ sufijo: n.slice(etiqueta.length + 1), desde: Number(desde) * 1000 })
      }
      return out
    }),
    fuente(async () => ({
      local: await mtime(`${dir}/backups/ULTIMO_LOCAL`),
      subida: await mtime(`${dir}/backups/ULTIMA_SUBIDA`),
    })),
    fuente(async () => {
      let texto
      try {
        texto = await deps.leer(`${logs}/ensayos.log`)
      } catch (e) {
        if (noExiste(e)) return null
        throw e
      }
      // Las líneas viejas usan el nombre de la carpeta (staging-citaagil) en vez de la etiqueta.
      const nombres = new Set([etiqueta, basename(dir)])
      const linea = texto
        .split('\n')
        .map((l) => l.trim().split(/\s+/))
        .filter((c) => c.length >= 4 && nombres.has(c[1]))
        .at(-1)
      return linea ? { fecha: linea[0], resultado: linea[2], min: Number(linea[3]) } : null
    }),
    fuente(async () => {
      const ps = await deps.ejecutar('bash', ['-c', PS, '_', ops, dir], { timeoutMs: 10_000 })
      if (ps.code !== 0) throw new Error(`dc ps salió con ${ps.code}`)
      const ids = ps.stdout
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
      if (ids.length === 0) return 0
      const r = await deps.ejecutar(
        'docker',
        ['stats', '--no-stream', '--format', '{{.MemUsage}}', ...ids],
        { timeoutMs: 15_000 },
      )
      if (r.code !== 0) throw new Error(`docker stats salió con ${r.code}`)
      return sumarMemoria(r.stdout)
    }),
    cliEnFila,
  ])
  const { check, stats, landingDatos, plantillasDatos, whatsappDatos } = enFila

  return {
    dir,
    etiqueta,
    env,
    health,
    check,
    stats,
    estados,
    respaldo,
    ensayo,
    ramMb,
    landing: landingDatos,
    plantillas: plantillasDatos,
    whatsapp: whatsappDatos,
  }
}

/** `AAAA-MM-DD HH:mm` en la zona dada. */
function partes(ms, zona) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zona,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  )
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}
const fechaHora = (ms, zona) => {
  const p = partes(ms, zona)
  return `${p.dia} ${p.hora}`
}

const sinDato = (x) => `sin dato: ${x.error}`
const texto = (v) => (v === undefined || v === null || v === '' ? SIN : String(v))

/** Columnas listas para pintar y los problemas que van a Avisos. Pura: no hace E/S. */
export function fila(datos, ahora, zona = ZONA) {
  const { dir, etiqueta } = datos
  const env = datos.env?.error ? null : (datos.env ?? {})
  const h = datos.health ?? { error: 'sin dato' }
  const c = datos.check ?? { error: 'sin dato' }
  const s = datos.stats?.v === 1 ? datos.stats : null
  const problemas = []

  const deEnv = (k) => (env ? texto(env[k]) : sinDato(datos.env))
  const contraTope = (n, tope) => (s ? `${n} / ${texto(tope)}` : SIN)
  const fechaIso = (iso, conHora) => {
    if (!s) return SIN
    if (!iso) return SIN
    const ms = Date.parse(iso)
    if (Number.isNaN(ms)) return SIN
    return conHora ? fechaHora(ms, zona) : partes(ms, zona).dia
  }
  const deCheck = (k) => (c.error ? sinDato(c) : texto(c.counts?.[k] ?? 0))

  // Salud
  if (h.error || h.status === 'down') problemas.push(`${etiqueta}: caída`)
  else if (h.status !== 'ok') problemas.push(`${etiqueta}: degradada`)

  // Fallas abiertas de healthcheck.sh
  const hoy = partes(ahora, zona).dia
  const fallas = Array.isArray(datos.estados)
    ? datos.estados.map((e) => {
        const p = partes(e.desde, zona)
        return `${e.sufijo} desde ${p.dia === hoy ? p.hora : `${p.dia} ${p.hora}`}`
      })
    : []
  for (const f of fallas) problemas.push(`${etiqueta}: falla abierta ${f}`)

  // Respaldos
  const r = datos.respaldo ?? { error: 'sin dato' }
  const respaldoCol = (ms) => (r.error ? sinDato(r) : ms ? fechaHora(ms, zona) : 'sin marca')
  if (!r.error) {
    if (!r.local || ahora - r.local > UMBRAL_RESPALDO_MS)
      problemas.push(`${etiqueta}: respaldo local atrasado`)
    if (!r.subida || ahora - r.subida > UMBRAL_RESPALDO_MS)
      problemas.push(`${etiqueta}: subida atrasada`)
  }

  // cli check
  if (!c.error) for (const p of c.problems ?? []) problemas.push(`${etiqueta}: ${p}`)

  // Ensayo
  const e = datos.ensayo
  let ensayo = 'sin ensayo'
  if (e?.error) ensayo = sinDato(e)
  else if (e) {
    const ms = Date.parse(e.fecha)
    const dia = Number.isNaN(ms) ? e.fecha : partes(ms, zona).dia
    ensayo = `${e.resultado}, ${e.min} min (${dia})`
    if (e.resultado === 'FALLA') problemas.push(`${etiqueta}: el último ensayo falló (${dia})`)
  }

  const ram = datos.ramMb
  return {
    dir,
    etiqueta,
    url: deEnv('APP_URL'),
    puerto: deEnv('WEB_PORT'),
    plan: deEnv('PLAN'),
    topeSalones: deEnv('MAX_VENUES'),
    topeUsuarios: deEnv('MAX_USERS'),
    estado: h.error ? sinDato(h) : texto(h.status),
    version: h.error ? SIN : texto(h.version),
    mantenimiento: h.error || h.maintenance === undefined ? SIN : h.maintenance ? 'sí' : 'no',
    migracion: h.error ? SIN : texto(h.migration),
    latido: h.error || h.workerHeartbeatAgeSec == null ? SIN : `${h.workerHeartbeatAgeSec} s`,
    usuarios: contraTope(s?.usuarios?.activos, env?.MAX_USERS),
    salones: contraTope(s?.salones?.activos, env?.MAX_VENUES),
    alta: fechaIso(s?.alta, false),
    ultimoInicioSesion: fechaIso(s?.ultimoInicioSesion, true),
    eventosProximos: s ? texto(s.eventos?.proximos) : SIN,
    eventosCreados30d: s ? texto(s.eventos?.creados30d) : SIN,
    citas30d: s ? texto(s.citas30d) : SIN,
    mensajesEnviados30d: s ? texto(s.mensajes30d?.enviados) : SIN,
    mensajesFallidos30d: s ? texto(s.mensajes30d?.fallidos) : SIN,
    documentos30d: s ? texto(s.documentos30d) : SIN,
    avisosFallidos: deCheck('dlq'),
    mensajesInciertos: deCheck('uncertainOld'),
    documentosRotos: deCheck('documentsBad'),
    fallas: datos.estados?.error ? sinDato(datos.estados) : fallas.join('; ') || SIN,
    respaldoLocal: respaldoCol(r.local),
    respaldoSubida: respaldoCol(r.subida),
    ensayo,
    ram: ram?.error ? sinDato(ram) : typeof ram === 'number' ? `${ram} MiB` : SIN,
    landing: (() => {
      const L = datos.landing
      if (!L || L.error) return { error: L?.error ?? 'sin dato' }
      return {
        publicado: !!L.publicado,
        actualizado: L.actualizado ?? null,
        fotos: L.fotos ?? null,
        salones: L.salones ?? null,
      }
    })(),
    plantillas: plantillasDe(datos.plantillas, zona),
    whatsapp: (() => {
      // Proveedor e instancia: del CLI si respondió; si no, del .env. El token nunca está aquí.
      const W = datos.whatsapp
      const cli = W && !W.error ? W : null
      const proveedor = cli?.provider ?? env?.WHATSAPP_PROVIDER ?? null
      const instanciaEnv =
        proveedor === 'greenapi'
          ? env?.GREENAPI_ID_INSTANCE
          : proveedor === 'lebytek'
            ? env?.LEBYTEK_INSTANCE_ID
            : null
      return {
        proveedor,
        instancia: cli?.instance ?? instanciaEnv ?? null,
        url: env?.GREENAPI_API_URL ?? null,
        estado: cli?.state ?? null,
        detalle: cli?.detail ?? null,
        // Grupo de avisos: el que informa el CLI (aunque sea null); si no respondió, el del .env.
        grupo: cli && 'group' in cli ? (cli.group ?? null) : (env?.WHATSAPP_GROUP_ID ?? null),
        error: cli ? null : (W?.error ?? 'sin dato'),
      }
    })(),
    problemas,
  }
}

/**
 * `templates status --json` por tipo de la consola: `{ contrato: { version, layoutVersion, desde } |
 * null, … }`, o `{ error }` si no hubo dato. Un renglón raro deja ese tipo en `null`.
 */
function plantillasDe(lista, zona) {
  if (!Array.isArray(lista)) return { error: lista?.error ?? 'sin dato' }
  const out = {}
  for (const [tipo, kind] of Object.entries(TIPOS_PLANTILLA)) {
    const x = lista.find((r) => r && typeof r === 'object' && r.kind === kind)
    if (!x || !Number.isInteger(x.version) || !Number.isInteger(x.layoutVersion)) {
      out[tipo] = null
      continue
    }
    const ms = Date.parse(x.fecha)
    out[tipo] = {
      version: x.version,
      layoutVersion: x.layoutVersion,
      desde: Number.isNaN(ms) ? SIN : fechaHora(ms, zona),
    }
  }
  return out
}

/**
 * La toma de métricas en segundo plano (diseño §2): la página pinta la última y nunca espera.
 * `actualizar()` junta todas las instalaciones de `lote` en `lote`; si ya hay una en curso, no
 * empieza otra.
 */
export function crearToma(deps, { lote = 2, ahora = Date.now, zona = ZONA } = {}) {
  let ultima = { hora: null, filas: [], instalaciones: [], error: null }
  let corriendo = null
  return {
    ultima: () => ({ ...ultima, tomando: Boolean(corriendo) }),
    actualizar() {
      corriendo ??= (async () => {
        try {
          const instalaciones = await listarInstalaciones(deps)
          const datos = []
          for (let i = 0; i < instalaciones.length; i += lote) {
            datos.push(
              ...(await Promise.all(
                instalaciones.slice(i, i + lote).map((x) => recolectar(x, deps)),
              )),
            )
          }
          const hora = ahora()
          ultima = {
            hora,
            filas: datos.map((d) => fila(d, hora, zona)),
            instalaciones,
            error: null,
          }
        } catch (e) {
          ultima = { ...ultima, error: motivo(e) }
        } finally {
          corriendo = null
        }
      })()
      return corriendo
    },
  }
}
