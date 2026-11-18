// Trabajos de la consola (diseño §3): uno a la vez, con bitácora, y los largos sobreviven a la consola.
//
// Estado en `trabajo.json` = { id, accion, cliente, pid, bitacora, inicio, script, pendientes,
// enMemoria?, tarde? }. `pendientes` son los pasos que faltan después del que corre.
// - Un paso `largo` corre como proceso aparte (grupo propio) con la salida directo a la bitácora,
//   que termina en `SALIDA <n>`. Si la consola se reinicia, la nueva lo ve por su pid.
// - Un paso `secreto` (el enlace del Propietario) corre dentro de la consola, con la salida solo en
//   memoria. Mientras corre, `pid` es el de la consola y `enMemoria` es true; si la consola muere en
//   ese momento, la nueva lo vuelve a correr (genera otro enlace).
// - Un paso con `entrada` (WhatsApp: el token) la recibe por la entrada estándar y nada más: nunca va a
//   los argumentos, al entorno, a `trabajo.json` ni a la bitácora. Si la consola se reinicia antes de
//   correrlo, el paso corre sin entrada y el script la rechaza (hay que volver a escribir el token).
// Las transiciones de estado son síncronas: dentro de un proceso no se cruzan.
import { spawn as spawnReal } from 'node:child_process'
import {
  appendFileSync,
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { comoTexto, significado } from './acciones.mjs'

// Acción puede llevar guiones (`landing-simular`); el cliente es el resto tras la acción.
const ID = /^(\d{8}T\d{6}Z)-([a-z]+(?:-[a-z]+)*)-([a-z0-9-]+)$/
const TOPE_MEMORIA_MS = 120_000

/** `AAAAMMDDTHHMMSSZ` en UTC. */
const sello = (ms) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')

function vivo(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e?.code === 'EPERM'
  }
}

/** El código de la última línea `SALIDA <n>` del texto; `null` si no hay. */
export function ultimaSalida(texto) {
  const m = [...String(texto).matchAll(/^SALIDA (\d+)$/gm)].at(-1)
  return m ? Number(m[1]) : null
}

/** El script del último paso anotado en la bitácora (`$ <comando>`). */
const ultimoScript = (texto) =>
  [...String(texto).matchAll(/^\$ (\S+)/gm)].at(-1)?.[1]?.replace(/^'|'$/g, '') ?? null

export class Trabajos {
  constructor({
    rutaEstado,
    dirLogs,
    spawn = spawnReal,
    alerta = () => {},
    ahora = Date.now,
    env = process.env,
    alCerrar = () => {},
  }) {
    this.rutaEstado = rutaEstado
    this.dirLogs = dirLogs
    this.spawn = spawn
    this.alerta = alerta
    this.ahora = ahora
    // (trabajo, código): una vez por trabajo, al cerrarse. Un fallo suyo no tumba al trabajo.
    this.alCerrar = alCerrar
    this.env = { ...env, OPERATOR: 'consola' }
    // id → salida del paso secreto. Solo en memoria: nunca a disco.
    this.secretos = new Map()
  }

  // --- estado en disco -------------------------------------------------------------------------

  _leer() {
    try {
      return JSON.parse(readFileSync(this.rutaEstado, 'utf8'))
    } catch (e) {
      if (e?.code === 'ENOENT') return null
      throw e
    }
  }

  _escribir(t) {
    mkdirSync(dirname(this.rutaEstado), { recursive: true, mode: 0o700 })
    const tmp = `${this.rutaEstado}.tmp-${process.pid}`
    // La entrada de un paso (un secreto) nunca llega a disco.
    const enDisco = { ...t, pendientes: (t.pendientes ?? []).map(sinEntrada) }
    writeFileSync(tmp, JSON.stringify(enDisco) + '\n', { mode: 0o600 })
    renameSync(tmp, this.rutaEstado)
  }

  _borrar() {
    try {
      unlinkSync(this.rutaEstado)
    } catch (e) {
      if (e?.code !== 'ENOENT') throw e
    }
  }

  _anotar(t, texto) {
    appendFileSync(t.bitacora, texto.endsWith('\n') ? texto : texto + '\n')
  }

  /** Cierra el trabajo: deja el significado en la bitácora y borra `trabajo.json`. */
  _cerrar(t, code) {
    this._anotar(t, `== ${significado(t.script, code)}`)
    this._borrar()
    try {
      this.alCerrar(t, code)
    } catch {
      // El aviso es un extra: el trabajo ya quedó cerrado.
    }
  }

  // --- pasos -----------------------------------------------------------------------------------

  /** Corre el siguiente paso de `t.pendientes`; si no queda ninguno, cierra con `code`. */
  _siguiente(t, code) {
    const paso = t.pendientes[0]
    if (!paso) return this._cerrar(t, code)
    const resto = t.pendientes.slice(1)
    this._anotar(t, `$ ${comoTexto(paso)}`)
    if (paso.largo) return this._largo(t, paso, resto)
    return this._enMemoria(t, paso, resto)
  }

  _largo(t, paso, resto) {
    const fd = openSync(t.bitacora, 'a')
    let p
    try {
      p = this.spawn('bash', ['-c', '"$@"; echo "SALIDA $?"', '_', paso.script, ...paso.args], {
        detached: true,
        stdio: [conEntrada(paso) ? 'pipe' : 'ignore', fd, fd],
        env: this.env,
      })
    } finally {
      closeSync(fd)
    }
    if (!p?.pid) {
      this._anotar(t, 'no se pudo lanzar el paso\nSALIDA 127')
      return this._cerrar({ ...t, script: paso.script }, 127)
    }
    darEntrada(p, paso)
    p.on?.('error', () => {})
    // Al salir, avanza enseguida; si la consola ya no es la que lo lanzó, lo hace `enCurso()`.
    p.on?.('exit', () => setImmediate(() => this.enCurso().catch(() => {})))
    p.unref?.()
    const nuevo = {
      ...t,
      pid: p.pid,
      script: paso.script,
      pendientes: resto.map(sinEntrada),
      enMemoria: false,
    }
    this._escribir(nuevo)
    return nuevo
  }

  _enMemoria(t, paso, resto) {
    const nuevo = {
      ...t,
      pid: process.pid,
      script: paso.script,
      pendientes: [paso, ...resto],
      enMemoria: true,
    }
    this._escribir(nuevo)
    correr(this.spawn, paso, this.env, TOPE_MEMORIA_MS).then(({ code, salida }) => {
      const actual = this._leer()
      if (!actual || actual.id !== t.id) return
      if (paso.secreto) {
        this.secretos.set(t.id, salida)
        this._anotar(
          t,
          code === 0 ? 'enlace generado (no se guarda)' : `enlace: falló (código ${code})`,
        )
      } else {
        this._anotar(t, salida)
      }
      this._anotar(t, `SALIDA ${code}`)
      const sigue = { ...actual, pendientes: resto, enMemoria: false }
      if (code === 0 && resto.length) this._siguiente(sigue, code)
      else this._cerrar(sigue, code)
    })
    return nuevo
  }

  // --- API -------------------------------------------------------------------------------------

  /** El trabajo en curso o `null`. Si el proceso terminó, sigue con el paso que falte o lo cierra. */
  async enCurso() {
    const t = this._leer()
    if (!t) return null
    if (vivo(t.pid)) return t
    let texto = ''
    try {
      texto = readFileSync(t.bitacora, 'utf8')
    } catch {
      // Sin bitácora no hay código: se cierra como «sin código de salida».
    }
    if (t.enMemoria) {
      // La consola murió con el paso en memoria a medias: se vuelve a correr.
      const sigue = this._siguiente({ ...t, enMemoria: false }, 0)
      return this._leer() ? sigue : null
    }
    const code = ultimaSalida(texto)
    if (code === 0 && t.pendientes.length) {
      const sigue = this._siguiente(t, code)
      return this._leer() ? sigue : null
    }
    if (code === null) this._anotar(t, 'el proceso terminó sin dejar SALIDA')
    this._cerrar(t, code)
    return null
  }

  /**
   * Lanza un trabajo. Lanza `Error('ocupado')` si ya hay uno. Con `campos`, deja
   * `<id>.datos.json` = { accion, campos } (modo 600) para poder reintentarlo con los mismos datos.
   */
  async lanzar(accion, cliente, pasos, campos = null) {
    if (await this.enCurso()) throw new Error('ocupado')
    // Acciones con guion (`landing-simular`, `landing-publicar`).
    if (!/^[a-z]+(-[a-z]+)*$/.test(accion) || !/^[a-z0-9-]+$/.test(cliente))
      throw new Error('acción o cliente inválido')
    const inicio = this.ahora()
    const id = `${sello(inicio)}-${accion}-${cliente}`
    const bitacora = join(this.dirLogs, `${id}.log`)
    mkdirSync(this.dirLogs, { recursive: true, mode: 0o700 })
    // `wx`: dos trabajos en el mismo segundo no comparten bitácora.
    writeFileSync(
      bitacora,
      `# ${accion} ${cliente} · ${new Date(inicio).toISOString()} · operador consola\n`,
      {
        flag: 'wx',
        mode: 0o600,
      },
    )
    if (campos) {
      writeFileSync(join(this.dirLogs, `${id}.datos.json`), JSON.stringify({ accion, campos }), {
        flag: 'wx',
        mode: 0o600,
      })
    }
    const t = {
      id,
      accion,
      cliente,
      pid: null,
      bitacora,
      inicio: new Date(inicio).toISOString(),
      script: null,
      pendientes: pasos,
    }
    return this._siguiente(t, 0) ?? { ...t, pendientes: [] }
  }

  /** Corre un paso no largo con la salida en memoria. No toma el turno, pero respeta el que hay. */
  async simular(paso, timeoutMs = TOPE_MEMORIA_MS) {
    if (await this.enCurso()) throw new Error('ocupado')
    return correr(this.spawn, paso, this.env, timeoutMs)
  }

  /** La salida del paso secreto, si sigue en memoria. */
  secreto(id) {
    return this.secretos.get(id) ?? null
  }

  olvidarSecreto(id) {
    this.secretos.delete(id)
  }

  /** Los `n` trabajos más recientes, por el nombre de su bitácora. */
  historial(n = 20) {
    let nombres
    try {
      nombres = readdirSync(this.dirLogs)
    } catch (e) {
      if (e?.code === 'ENOENT') return []
      throw e
    }
    return nombres
      .filter((x) => x.endsWith('.log') && ID.test(x.slice(0, -4)))
      .sort()
      .reverse()
      .slice(0, n)
      .map((x) => this.leerTrabajo(x.slice(0, -4)))
  }

  /** Bitácora y resultado de un trabajo; `null` si el id no es válido o no existe. */
  leerTrabajo(id) {
    const m = ID.exec(String(id))
    if (!m) return null
    const bitacora = join(this.dirLogs, `${id}.log`)
    let texto
    try {
      texto = readFileSync(bitacora, 'utf8')
    } catch {
      return null
    }
    let datos = null
    try {
      datos = JSON.parse(readFileSync(join(this.dirLogs, `${id}.datos.json`), 'utf8'))
    } catch {
      // Sin datos (trabajos de antes) o ilegibles: la página no ofrece reintentar.
    }
    const actual = this._leer()
    const corriendo = actual?.id === id
    const code = corriendo ? null : ultimaSalida(texto)
    const script = ultimoScript(texto)
    return {
      id,
      fecha: m[1],
      accion: m[2],
      cliente: m[3],
      bitacora,
      texto,
      datos,
      corriendo,
      tarde: corriendo && Boolean(actual.tarde),
      code,
      script: script ? basename(script) : null,
      significado: corriendo ? 'en curso' : significado(script, code),
    }
  }

  /** Si el trabajo en curso pasa el tope, avisa una sola vez. No lo mata. */
  async vigilarTope(ms = 30 * 60_000) {
    const t = await this.enCurso()
    if (!t || t.tarde || this.ahora() - Date.parse(t.inicio) <= ms) return
    this._escribir({ ...t, tarde: true })
    await this.alerta(
      `FALLA consola: ${t.accion} ${t.cliente} lleva más de ${Math.round(ms / 60_000)} min`,
    )
  }
}

const conEntrada = (paso) => typeof paso?.entrada === 'string'

/** El paso sin su `entrada`, para lo que se guarda o se devuelve. */
function sinEntrada(paso) {
  if (!paso || !Object.hasOwn(paso, 'entrada')) return paso
  const resto = { ...paso }
  delete resto.entrada
  return resto
}

/** Escribe la `entrada` del paso en la entrada estándar del hijo y la cierra. */
function darEntrada(p, paso) {
  if (!conEntrada(paso) || !p?.stdin) return
  // Si el hijo sale sin leerla (EPIPE), el paso falla por su cuenta: no tumba la consola.
  p.stdin.on?.('error', () => {})
  p.stdin.end(paso.entrada)
}

/** Corre un paso con la salida en memoria (stdout y stderr juntos) y su propio tope. */
function correr(spawn, paso, env, timeoutMs) {
  return new Promise((resolve) => {
    let salida = ''
    let listo = false
    const fin = (code, extra = '') => {
      if (listo) return
      listo = true
      clearTimeout(tope)
      resolve({ code, salida: salida + extra })
    }
    let p
    try {
      p = spawn(paso.script, paso.args, {
        env,
        stdio: [conEntrada(paso) ? 'pipe' : 'ignore', 'pipe', 'pipe'],
        detached: true,
      })
    } catch (e) {
      resolve({ code: 127, salida: String(e?.message ?? e) })
      return
    }
    darEntrada(p, paso)
    const tope = setTimeout(() => {
      try {
        process.kill(-p.pid, 'SIGKILL')
      } catch {
        // Ya no existe.
      }
      fin(124, `\nsin respuesta en ${Math.round(timeoutMs / 1000)} s`)
    }, timeoutMs)
    p.stdout.on('data', (b) => (salida += b))
    p.stderr.on('data', (b) => (salida += b))
    p.on('error', (e) => fin(127, String(e?.message ?? e)))
    p.on('close', (code, signal) =>
      fin(code ?? 128, signal ? `\nterminó por la señal ${signal}` : ''),
    )
  })
}
