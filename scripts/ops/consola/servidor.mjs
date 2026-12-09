// Servidor de la consola (diseño §2, §3 y §6). Antes de cualquier ruta: `Host` en lista cerrada y,
// en POST, `Origin` propio y el token. Las acciones se validan otra vez al ejecutar.
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import * as accionesReales from './acciones.mjs'
import {
  avisosFicha,
  camposDeAlta,
  guardarFichas,
  hoyEn,
  leerFichas,
  validarFicha,
} from './fichas.mjs'
import { hostPermitido, origenPermitido } from './html.mjs'
import {
  escribirContenidoJson,
  escribirFotos,
  estadoTrabajo,
  leerFichaVitrina,
  listarEtiquetas,
} from './landing-work.mjs'
import { boundaryDe, parseMultipart } from './multipart.mjs'
import * as paginas from './paginas.mjs'
import {
  escribirPlantilla,
  estadoPlantillas,
  rutaDescarga,
  rutaEjemplo,
} from './plantillas-work.mjs'

// Borradores de WhatsApp: el token escrito en la ficha vive solo en memoria entre la revisión y
// «Ejecutar» (la revisión nunca lo pinta). Un solo uso, 15 min, a lo más 20 a la vez.
const BORRADOR_MS = 15 * 60_000
const TOPE_BORRADORES = 20
const TOPE_CUERPO = 64 * 1024
const TOPE_MULTIPART = 40 * 1024 * 1024
const ENCABEZADOS = {
  'Cache-Control': 'no-store',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  'Content-Type': 'text/html; charset=utf-8',
}

// Tipo de cada descarga de plantillas, por extensión (lista cerrada de plantillas-work.mjs).
const MIME = {
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
}
// La acción de la simulación que corre la revisión de cada acción que la exige.
const SIMULACION = {
  alta: 'alta-simular',
  baja: 'baja-simular',
  'landing-publicar': 'landing-publicar-simular',
  'vitrina-publicar': 'vitrina-publicar-simular',
  'vitrina-baja': 'vitrina-baja-simular',
  'plantillas-publicar': 'plantillas-publicar-simular',
}
const SOLO_SIMULACION = new Set(Object.values(SIMULACION))

/** `decodeURIComponent` que no lanza: una ruta mal codificada no es un 500. */
const decodificar = (s) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return ''
  }
}

class Corte extends Error {
  constructor(status, texto) {
    super(texto)
    this.status = status
  }
}

/** Campos + archivos opcionales; iterable como pares [k,v] para `plano`. */
function cuerpoDe(fields, files = []) {
  return {
    get(k) {
      return Object.hasOwn(fields, k) ? fields[k] : null
    },
    files,
    *[Symbol.iterator]() {
      for (const k of Object.keys(fields)) yield [k, fields[k]]
    },
  }
}

function leerCuerpo(req) {
  return new Promise((resolve, reject) => {
    const ct = String(req.headers['content-type'] ?? '')
    const tipo = ct.split(';')[0].trim().toLowerCase()
    const esUrl = tipo === 'application/x-www-form-urlencoded'
    const esMulti = tipo === 'multipart/form-data'
    if (!esUrl && !esMulti) {
      reject(
        new Corte(
          415,
          'el formulario debe llegar como application/x-www-form-urlencoded o multipart/form-data',
        ),
      )
      return
    }
    const tope = esMulti ? TOPE_MULTIPART : TOPE_CUERPO
    const partes = []
    let largo = 0
    req.on('data', (b) => {
      largo += b.length
      if (largo > tope) {
        req.removeAllListeners('data')
        req.resume()
        reject(
          new Corte(413, esMulti ? 'el formulario pasa de 40 MiB' : 'el formulario pasa de 64 KB'),
        )
        return
      }
      partes.push(b)
    })
    req.on('end', () => {
      try {
        const buf = Buffer.concat(partes)
        if (esUrl) {
          const params = new URLSearchParams(buf.toString('utf8'))
          const fields = Object.create(null)
          for (const [k, v] of params) if (!(k in fields)) fields[k] = v
          resolve(cuerpoDe(fields))
          return
        }
        const boundary = boundaryDe(ct)
        if (!boundary) throw new Corte(400, 'falta el boundary del multipart')
        const { fields, files } = parseMultipart(buf, boundary, { maxBytes: TOPE_MULTIPART })
        resolve(cuerpoDe(fields, files))
      } catch (e) {
        if (e instanceof Corte) reject(e)
        else reject(new Corte(400, e?.message ?? String(e)))
      }
    })
    req.on('error', reject)
  })
}

const igual = (a, b) => {
  const x = Buffer.from(String(a ?? ''))
  const y = Buffer.from(String(b ?? ''))
  return x.length === y.length && timingSafeEqual(x, y)
}

/** Los campos del formulario como objeto plano, sin el token. Solo la primera vez de cada clave. */
function plano(params) {
  const out = Object.create(null)
  for (const [k, v] of params) if (k !== 'token' && !(k in out)) out[k] = v
  return out
}

export function crearServidor({
  cfg,
  metricas,
  trabajos,
  fichas,
  acciones = accionesReales,
  token = randomBytes(32).toString('hex'),
  ahora = Date.now,
}) {
  const zona = cfg.zona ?? 'America/Monterrey'
  const almacen = fichas ?? {
    leer: () => leerFichas(cfg.fichas),
    guardar: (t) => guardarFichas(cfg.fichas, t),
  }
  const ctx = () => ({
    ops: cfg.ops,
    registro: cfg.registro,
    raiz: cfg.raiz,
    existe: existsSync,
    instalaciones: metricas.ultima().instalaciones ?? [],
    vitrinaWork: cfg.vitrinaWork ?? '/root/vitrina-work',
  })
  const landingWork = cfg.landingWork ?? '/root/landing-work'
  const vitrinaWork = cfg.vitrinaWork ?? '/root/vitrina-work'
  const plantillasWork = cfg.plantillasWork ?? '/root/plantillas-work'
  const plantillasEjemplo = join(cfg.ops, 'consola/plantillas-ejemplo')

  const borradores = new Map() // id → { campos, vence }
  function podarBorradores() {
    for (const [id, b] of borradores) if (b.vence <= ahora()) borradores.delete(id)
  }
  function guardarBorrador(campos) {
    podarBorradores()
    while (borradores.size >= TOPE_BORRADORES) borradores.delete(borradores.keys().next().value)
    const id = randomBytes(16).toString('hex')
    borradores.set(id, { campos, vence: ahora() + BORRADOR_MS })
    return id
  }
  function leerBorrador(id) {
    podarBorradores()
    return borradores.get(String(id ?? ''))?.campos ?? null
  }

  /** Etiqueta de una instalación de la lista actual (nunca un path del formulario). */
  function clienteDeLista(raw) {
    const c = String(raw ?? '').trim()
    if (!accionesReales.CLIENTE.test(c)) return null
    return (metricas.ultima().instalaciones ?? []).some((i) => i.etiqueta === c) ? c : null
  }

  async function principal(res, { status = 200, error = null, campos = null } = {}) {
    const toma = metricas.ultima()
    const enCurso = await trabajos.enCurso()
    let todas = {}
    const avisos = toma.filas.flatMap((f) => f.problemas ?? [])
    try {
      todas = await almacen.leer()
    } catch (e) {
      avisos.unshift(`La ficha de clientes no se pudo leer: ${e.message}`)
    }
    const hoy = hoyEn(zona, new Date(ahora()))
    for (const c of Object.keys(todas).sort()) avisos.push(...avisosFicha(c, todas[c], hoy))
    const landingPorCliente = Object.create(null)
    for (const f of toma.filas) {
      try {
        landingPorCliente[f.etiqueta] = estadoTrabajo(landingWork, f.etiqueta)
      } catch {
        landingPorCliente[f.etiqueta] = { tieneJson: false, fotos: [], error: 'sin dato' }
      }
    }
    const plantillasPorCliente = Object.create(null)
    for (const f of toma.filas) {
      try {
        plantillasPorCliente[f.etiqueta] = estadoPlantillas(plantillasWork, f.etiqueta)
      } catch {
        plantillasPorCliente[f.etiqueta] = null
      }
    }
    const vitrinas = listarEtiquetas(vitrinaWork).map((etiqueta) => {
      try {
        return {
          etiqueta,
          estado: estadoTrabajo(vitrinaWork, etiqueta),
          ficha: leerFichaVitrina(vitrinaWork, etiqueta),
        }
      } catch {
        return { etiqueta, estado: { tieneJson: false, fotos: [] }, ficha: null }
      }
    })
    const html = paginas.principal({
      token,
      toma,
      avisos,
      enCurso,
      historial: trabajos.historial(20),
      fichas: todas,
      landingWork: landingPorCliente,
      plantillasWork: plantillasPorCliente,
      vitrinas,
      zona,
      error,
      campos,
    })
    enviar(res, status, html)
  }

  function enviar(res, status, html, extra = {}) {
    res.writeHead(status, { ...ENCABEZADOS, ...extra })
    res.end(html)
  }
  const redirigir = (res, a) => enviar(res, 303, '', { Location: a })
  /** Un archivo ya validado como adjunto, con su tipo por extensión. */
  function descargar(req, res, ruta, nombre) {
    const bytes = readFileSync(ruta)
    res.writeHead(200, {
      ...ENCABEZADOS,
      'Content-Type': MIME[extname(ruta)] ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${nombre}"`,
      'Content-Length': bytes.length,
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : bytes)
  }
  const pagina = (res, status, titulo, texto, enlace) =>
    enviar(res, status, paginas.mensaje({ titulo, texto, enlace }))
  const ocupado = (res, t) =>
    t
      ? pagina(
          res,
          409,
          'Hay un trabajo en curso',
          `${t.accion} ${t.cliente} todavía corre; espera a que termine.`,
          {
            href: `/trabajo/${t.id}`,
            texto: 'Ver el trabajo en curso',
          },
        )
      : pagina(
          res,
          409,
          'Hay un trabajo en curso',
          'Acaba de terminar otro trabajo; vuelve a intentarlo.',
        )

  async function revisar(res, campos) {
    const accion = String(campos.accion ?? '')
    // La confirmación de la baja se escribe en la pantalla de revisión: aquí solo se muestra el
    // comando que correría, y `ejecutar` la exige de verdad.
    const r = acciones.armar(
      accion,
      accion === 'baja' ? { ...campos, confirmacion: String(campos.cliente ?? '').trim() } : campos,
      ctx(),
    )
    // Lo escrito vuelve al formulario solo en el alta; el de WhatsApp lleva el token y no vuelve.
    if (!r.ok)
      return principal(res, {
        status: 400,
        error: r.error,
        campos: accion === 'whatsapp' ? null : campos,
      })
    if (accion === 'whatsapp') {
      // El token se queda en memoria; la página solo lleva el id del borrador y la máscara.
      const w = r.whatsapp
      const borrador = guardarBorrador({ accion, cliente: r.cliente, ...w })
      return enviar(
        res,
        200,
        paginas.revision({
          token,
          accion,
          campos: { cliente: r.cliente },
          pasos: r.pasos,
          comoTexto: acciones.comoTexto,
          whatsapp: {
            proveedor: w.proveedor,
            url: w.url,
            instancia: w.instancia,
            mascara: paginas.mascara(w.apiToken),
          },
          borrador,
        }),
      )
    }
    let simulacion = null
    if (Object.hasOwn(SIMULACION, accion)) {
      const sim = acciones.armar(SIMULACION[accion], campos, ctx())
      if (!sim.ok) return principal(res, { status: 400, error: sim.error, campos })
      try {
        const s = await trabajos.simular(sim.pasos[0])
        // En la simulación, 0 no es «lista»: es que pasaría las revisiones previas.
        const que =
          s.code === 0
            ? accion === 'landing-publicar'
              ? 'pasaría la carga; nada cambió'
              : accion === 'vitrina-publicar'
                ? 'pasaría la carga; el dominio no se abre'
                : accion === 'vitrina-baja'
                  ? 'se quitaría solo ese subdominio'
                  : accion === 'plantillas-publicar'
                    ? 'la plantilla es válida; nada cambió'
                    : 'pasaría las revisiones; nada cambió'
            : acciones.significado(sim.pasos[0].script, s.code)
        simulacion = { ...s, significado: que }
      } catch (e) {
        if (e.message !== 'ocupado') throw e
        return ocupado(res, await trabajos.enCurso())
      }
    }
    const actual =
      accion === 'actualizar'
        ? (metricas.ultima().filas.find((f) => f.etiqueta === r.cliente)?.version ?? '—')
        : null
    enviar(
      res,
      200,
      paginas.revision({
        token,
        accion,
        campos,
        pasos: r.pasos,
        comoTexto: acciones.comoTexto,
        simulacion,
        actual,
      }),
    )
  }

  async function ejecutar(res, recibidos) {
    const accion = String(recibidos.accion ?? '')
    // WhatsApp: los datos salen del borrador de la revisión, nunca del formulario.
    let campos = recibidos
    let borrador = null
    if (accion === 'whatsapp') {
      borrador = String(recibidos.borrador ?? '')
      campos = leerBorrador(borrador)
      if (!campos)
        return pagina(
          res,
          410,
          'Vuelve a escribir el token',
          'La revisión ya no está a la mano (ya se ejecutó, pasaron 15 min o la consola se reinició). El token no se guarda: escríbelo otra vez en la ficha.',
        )
    }
    // No confía en la revisión: vuelve a validar todo.
    const r = SOLO_SIMULACION.has(accion)
      ? { ok: false, error: 'acción desconocida' }
      : acciones.armar(accion, campos, ctx())
    // Lo escrito vuelve al formulario solo en el alta; el de WhatsApp lleva el token y no vuelve.
    if (!r.ok)
      return principal(res, {
        status: 400,
        error: r.error,
        campos: accion === 'whatsapp' ? null : campos,
      })
    let t
    try {
      // Los datos del formulario (sin el token) quedan para «Reintentar con los mismos datos».
      // WhatsApp guarda solo proveedor e instancia: el token nunca va a disco.
      const claves =
        accion === 'whatsapp' ? ['proveedor', 'instancia'] : (paginas.CAMPOS[accion] ?? [])
      const guardar = Object.fromEntries(
        claves.filter((k) => k in campos).map((k) => [k, campos[k]]),
      )
      t = await trabajos.lanzar(accion, r.cliente, r.pasos, accion === 'enlace' ? null : guardar)
    } catch (e) {
      if (e.message !== 'ocupado') throw e
      return ocupado(res, await trabajos.enCurso())
    }
    if (borrador) borradores.delete(borrador)
    if (accion === 'alta') {
      // La ficha nace con contacto del Propietario, plan/precio del select y prueba/cobro por defecto;
      // si ya había una, no se toca (salvo quitarle `bajaEl` al cerrar el alta en 0).
      try {
        const todas = await almacen.leer()
        if (!Object.hasOwn(todas, r.cliente)) {
          const trato = camposDeAlta(campos.plan, hoyEn(zona, new Date(ahora()))) ?? {}
          const f = validarFicha({
            nombre: campos.nombre,
            correo: campos.correo,
            ...trato,
          })
          if (f.ok) await almacen.guardar({ ...todas, [r.cliente]: f.ficha })
        }
        // Un alta sobre un cliente dado de baja lo reactiva, pero al cerrar en 0 (ver `alCerrar`).
      } catch {
        // Una ficha ilegible no detiene el alta; la página principal avisa.
      }
    }
    redirigir(res, `/trabajo/${t.id}`)
  }

  async function verTrabajo(res, id) {
    await trabajos.enCurso() // avanza al siguiente paso si el anterior ya terminó
    const info = trabajos.leerTrabajo(id)
    if (!info) return pagina(res, 404, 'No existe', 'No hay un trabajo con ese nombre.')
    // Un GET nunca pinta ni gasta el enlace: solo ofrece el botón, que lo pide con el token.
    const hayEnlace = !info.corriendo && trabajos.secreto(id) !== null
    enviar(res, 200, paginas.trabajo({ info, secreto: null, hayEnlace, token, zona }))
  }

  /** POST con token y origen propio: pinta el enlace del Propietario una vez y lo olvida. */
  async function verEnlace(res, id) {
    await trabajos.enCurso()
    const info = trabajos.leerTrabajo(id)
    if (!info) return pagina(res, 404, 'No existe', 'No hay un trabajo con ese nombre.')
    const secreto = info.corriendo ? null : trabajos.secreto(id)
    if (secreto === null)
      return pagina(
        res,
        410,
        'El enlace ya no está',
        'Ya se mostró, o la consola se reinició. Genera otro con «Enlace de acceso del Propietario».',
      )
    trabajos.olvidarSecreto(id)
    enviar(res, 200, paginas.trabajo({ info, secreto, token, zona }))
  }

  async function guardarFicha(res, cliente, campos) {
    let todas
    try {
      todas = await almacen.leer()
    } catch (e) {
      return pagina(res, 500, 'La ficha no se guardó', e.message)
    }
    const conocido =
      acciones.CLIENTE.test(cliente) &&
      (ctx().instalaciones.some((i) => i.etiqueta === cliente) || Object.hasOwn(todas, cliente))
    if (!conocido) return pagina(res, 404, 'No existe', `No hay una instalación «${cliente}».`)
    const v = validarFicha(campos)
    if (!v.ok) return principal(res, { status: 400, error: `ficha de ${cliente}: ${v.error}` })
    const previa = Object.hasOwn(todas, cliente) ? todas[cliente] : {}
    await almacen.guardar({ ...todas, [cliente]: { ...previa, ...v.ficha } })
    redirigir(res, '/')
  }

  // Al terminar una baja en 0 (`Trabajos` avisa una sola vez, al cerrar el trabajo), la ficha
  // recibe `bajaEl`; si el cliente no tenía ficha, nace solo con ese dato. Una ficha ilegible no
  // rompe nada: la página principal ya avisa.
  async function marcarBaja(cliente) {
    try {
      const todas = await almacen.leer()
      const previa = Object.hasOwn(todas, cliente) ? todas[cliente] : {}
      if (previa.bajaEl) return
      const bajaEl = hoyEn(zona, new Date(ahora()))
      const f = Object.hasOwn(todas, cliente)
        ? { ok: true, ficha: { ...previa, bajaEl } }
        : validarFicha({ bajaEl })
      if (f.ok) await almacen.guardar({ ...todas, [cliente]: f.ficha })
    } catch {
      // Ver arriba.
    }
  }
  // Un alta que cierra en 0 reactiva al cliente dado de baja: sin `bajaEl` vuelven sus avisos. Si falla,
  // la ficha conserva `bajaEl` para no reactivar avisos de una instalación que no existe.
  async function quitarBaja(cliente) {
    try {
      const todas = await almacen.leer()
      if (!Object.hasOwn(todas, cliente) || !todas[cliente].bajaEl) return
      const resto = { ...todas[cliente] }
      delete resto.bajaEl
      await almacen.guardar({ ...todas, [cliente]: resto })
    } catch {
      // Ver arriba.
    }
  }
  const previo = trabajos.alCerrar // el que ya hubiera sigue corriendo
  trabajos.alCerrar = (t, code) => {
    previo?.(t, code)
    if (t.accion === 'baja' && code === 0) marcarBaja(t.cliente)
    if (t.accion === 'alta' && code === 0) quitarBaja(t.cliente)
  }

  const srv = createServer(async (req, res) => {
    try {
      const puerto = srv.address()?.port
      if (!hostPermitido(req.headers.host, puerto))
        return pagina(res, 403, 'Prohibido', 'Host no permitido.')
      const url = new URL(req.url ?? '/', 'http://localhost')
      const ruta = url.pathname

      if (req.method === 'GET' || req.method === 'HEAD') {
        if (ruta === '/') return await principal(res)
        if (ruta === '/landing/plantilla') {
          const archivo = join(cfg.ops, 'consola/plantilla-landing-contenido.json')
          if (!existsSync(archivo))
            return pagina(res, 404, 'No existe', 'Falta la plantilla en el despliegue de ops.')
          const bytes = readFileSync(archivo)
          res.writeHead(200, {
            ...ENCABEZADOS,
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': 'attachment; filename="contenido.json"',
            'Content-Length': bytes.length,
          })
          return res.end(req.method === 'HEAD' ? undefined : bytes)
        }
        // Plantillas de documentos: el ejemplo del repositorio y la carpeta de trabajo del cliente.
        const ej = /^\/plantillas-ejemplo\/([^/]+)\/([^/]+)$/.exec(ruta)
        if (ej) {
          const [tipo, archivo] = [decodificar(ej[1]), decodificar(ej[2])]
          const p = rutaEjemplo(plantillasEjemplo, tipo, archivo)
          if (!p) return pagina(res, 404, 'No existe', 'Ese ejemplo no existe.')
          return descargar(req, res, p, `ejemplo-${tipo}-${archivo}`)
        }
        const dl = /^\/plantillas\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(ruta)
        if (dl) {
          const cliente = clienteDeLista(decodificar(dl[1]))
          const [tipo, archivo] = [decodificar(dl[2]), decodificar(dl[3])]
          const p = cliente ? rutaDescarga(plantillasWork, cliente, tipo, archivo) : null
          if (!p)
            return pagina(res, 404, 'No existe', 'Ese archivo no está en la carpeta de trabajo.')
          return descargar(req, res, p, `${cliente}-${tipo}-${archivo}`)
        }
        const m = /^\/trabajo\/([^/]+)$/.exec(ruta)
        if (m) return await verTrabajo(res, decodeURIComponent(m[1]))
        return pagina(res, 404, 'No existe', 'Esa página no existe.')
      }
      if (req.method !== 'POST') return pagina(res, 405, 'Método no permitido', 'Solo GET y POST.')

      // Antes de leer el cuerpo: el formulario debe venir de la propia página.
      if (!origenPermitido(req.headers.origin, puerto)) {
        req.resume()
        return pagina(res, 403, 'Prohibido', 'El formulario no viene de la consola.')
      }
      const params = await leerCuerpo(req)
      if (!igual(params.get('token'), token))
        return pagina(res, 403, 'Prohibido', 'Token inválido.')
      const campos = plano(params)

      if (ruta === '/actualizar') {
        metricas.actualizar()
        return redirigir(res, '/')
      }
      if (ruta === '/revisar') return await revisar(res, campos)
      if (ruta === '/ejecutar') return await ejecutar(res, campos)
      // Vuelve al formulario del alta con lo escrito; no corre nada.
      if (ruta === '/corregir') return await principal(res, { campos })
      const e = /^\/trabajo\/([^/]+)\/enlace$/.exec(ruta)
      if (e) return await verEnlace(res, decodeURIComponent(e[1]))
      const f = /^\/ficha\/([^/]+)$/.exec(ruta)
      if (f) return await guardarFicha(res, decodeURIComponent(f[1]), campos)

      const upJson = /^\/landing\/([^/]+)\/contenido$/.exec(ruta)
      if (upJson) {
        const cliente = clienteDeLista(decodeURIComponent(upJson[1]))
        if (!cliente) return pagina(res, 400, 'No se pudo', 'instalación desconocida')
        const file = (params.files ?? []).find((x) => x.field === 'contenido')
        if (!file) return pagina(res, 400, 'No se pudo', 'falta el archivo contenido')
        try {
          escribirContenidoJson(landingWork, cliente, file.data)
        } catch (err) {
          return pagina(res, 400, 'No se pudo', err?.message ?? String(err))
        }
        return redirigir(res, '/')
      }
      const upFotos = /^\/landing\/([^/]+)\/fotos$/.exec(ruta)
      if (upFotos) {
        const cliente = clienteDeLista(decodeURIComponent(upFotos[1]))
        if (!cliente) return pagina(res, 400, 'No se pudo', 'instalación desconocida')
        const files = (params.files ?? []).filter((x) => x.field === 'fotos')
        if (files.length === 0) return pagina(res, 400, 'No se pudo', 'falta al menos una foto')
        try {
          escribirFotos(
            landingWork,
            cliente,
            files.map((x) => ({ nombre: x.filename, cuerpo: x.data })),
          )
        } catch (err) {
          return pagina(res, 400, 'No se pudo', err?.message ?? String(err))
        }
        return redirigir(res, '/')
      }
      const etiquetaVitrina = (raw) => {
        const c = String(raw ?? '').trim()
        return accionesReales.errorCliente(c) ? null : c
      }
      if (ruta === '/vitrina/contenido') {
        const etiqueta = etiquetaVitrina(params.get('etiqueta'))
        if (!etiqueta) return pagina(res, 400, 'No se pudo', 'etiqueta inválida')
        const file = (params.files ?? []).find((x) => x.field === 'contenido')
        if (!file) return pagina(res, 400, 'No se pudo', 'falta el archivo contenido')
        try {
          escribirContenidoJson(vitrinaWork, etiqueta, file.data)
        } catch (err) {
          return pagina(res, 400, 'No se pudo', err?.message ?? String(err))
        }
        return redirigir(res, '/')
      }
      if (ruta === '/vitrina/fotos') {
        const etiqueta = etiquetaVitrina(params.get('etiqueta'))
        if (!etiqueta) return pagina(res, 400, 'No se pudo', 'etiqueta inválida')
        const files = (params.files ?? []).filter((x) => x.field === 'fotos')
        if (files.length === 0) return pagina(res, 400, 'No se pudo', 'falta al menos una foto')
        try {
          escribirFotos(
            vitrinaWork,
            etiqueta,
            files.map((x) => ({ nombre: x.filename, cuerpo: x.data })),
          )
        } catch (err) {
          return pagina(res, 400, 'No se pudo', err?.message ?? String(err))
        }
        return redirigir(res, '/')
      }
      const upPlantilla = /^\/plantillas\/([^/]+)\/([^/]+)$/.exec(ruta)
      if (upPlantilla) {
        const cliente = clienteDeLista(decodificar(upPlantilla[1]))
        if (!cliente) return pagina(res, 400, 'No se pudo', 'instalación desconocida')
        const tipo = decodificar(upPlantilla[2])
        if (!accionesReales.esTipoPlantilla(tipo))
          return pagina(res, 400, 'No se pudo', `tipo inválido: «${tipo}»`)
        // Un campo de archivo sin elegir llega con `filename=""`: no cuenta.
        const elegido = (campo) =>
          (params.files ?? []).find((x) => x.field === campo && x.filename !== '')
        const plantilla = elegido('plantilla')
        const datos = elegido('datos')
        if (!plantilla && !datos)
          return pagina(res, 400, 'No se pudo', 'elige plantilla.txt, datos.json o los dos')
        try {
          escribirPlantilla(plantillasWork, cliente, tipo, {
            plantilla: plantilla?.data,
            datos: datos?.data,
          })
        } catch (err) {
          return pagina(res, 400, 'No se pudo', err?.message ?? String(err))
        }
        return redirigir(res, '/')
      }
      return pagina(res, 404, 'No existe', 'Esa ruta no existe.')
    } catch (e) {
      if (res.headersSent) return res.end()
      if (e instanceof Corte) return pagina(res, e.status, 'No se pudo', e.message)
      console.error(e)
      return pagina(res, 500, 'Error de la consola', e?.message ?? String(e))
    }
  })
  return srv
}
