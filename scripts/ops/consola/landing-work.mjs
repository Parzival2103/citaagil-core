// Carpeta de trabajo de la página pública (diseño 2026-11-12 §2–§3).
// Paths anclados al cliente validado; nunca se toma un path del formulario.
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  chmodSync,
} from 'node:fs'
import { basename, join, resolve, sep } from 'node:path'
import { CLIENTE } from './acciones.mjs'

export const TOPE_JSON = 1 * 1024 * 1024
export const TOPE_FOTO = 10 * 1024 * 1024
export const TOPE_FOTOS = 40

const FOTO_OK = /^[a-zA-Z0-9._-]{1,120}$/

/** `null` si el nombre no es seguro para `fotos/`. */
export function nombreFotoSeguro(nombre) {
  const s = String(nombre ?? '')
  // Rechaza paths (`../x.jpg`): el nombre debe ser solo el basename.
  if (!s || s !== basename(s) || s.includes('/') || s.includes('\\')) return null
  if (!FOTO_OK.test(s) || s.startsWith('.')) return null
  if (/\.(heic|heif)$/i.test(s)) return null
  return s
}

function exigirCliente(cliente) {
  const c = String(cliente ?? '').trim()
  // Misma forma que validar_cliente; staging sí puede tener landing (no usa errorCliente).
  if (!CLIENTE.test(c))
    throw new Error(`nombre inválido: «${c}» (minúsculas, números y guiones; 2 a 24)`)
  return c
}

function bajo(raiz, ...partes) {
  const base = resolve(raiz)
  const full = resolve(base, ...partes)
  if (full !== base && !full.startsWith(base + sep))
    throw new Error('ruta fuera de la carpeta de trabajo')
  return full
}

/** Lo que la última publicación guardó para rellenar la tarjeta. `null` si no hay. */
export function leerFichaVitrina(raizWork, cliente) {
  let texto
  try {
    texto = readFileSync(join(dirTrabajo(raizWork, cliente), 'ficha.json'), 'utf8')
  } catch {
    return null
  }
  let j
  try {
    j = JSON.parse(texto)
  } catch {
    return null
  }
  if (!j || typeof j !== 'object') return null
  const textoDe = (k) => (typeof j[k] === 'string' ? j[k] : '')
  return {
    dominio: textoDe('dominio'),
    empresa: textoDe('empresa'),
    capacidad: textoDe('capacidad'),
    zona: textoDe('zona'),
    version: textoDe('version'),
  }
}

/** Etiquetas con carpeta propia. Ignora nombres que no pasarían `validar_cliente`. */
export function listarEtiquetas(raizWork) {
  if (!existsSync(raizWork)) return []
  return readdirSync(raizWork)
    .filter((n) => CLIENTE.test(n))
    .sort()
}

/** Directorio de trabajo del cliente (sin crearlo). */
export function dirTrabajo(raizWork, cliente) {
  const c = exigirCliente(cliente)
  return bajo(raizWork, c)
}

/** Crea `…/<cliente>/` y `fotos/` en 0700. */
export function asegurarTrabajo(raizWork, cliente) {
  const dir = dirTrabajo(raizWork, cliente)
  const fotos = join(dir, 'fotos')
  mkdirSync(fotos, { recursive: true, mode: 0o700 })
  chmodSync(dir, 0o700)
  chmodSync(fotos, 0o700)
  return { dir, fotos }
}

/** Estado legible para la ficha. */
export function estadoTrabajo(raizWork, cliente) {
  const dir = dirTrabajo(raizWork, cliente)
  const json = join(dir, 'contenido.json')
  const fotosDir = join(dir, 'fotos')
  let tieneJson = false
  let jsonBytes
  let jsonMtimeMs
  if (existsSync(json) && lstatSync(json).isFile()) {
    const st = statSync(json)
    tieneJson = true
    jsonBytes = st.size
    jsonMtimeMs = st.mtimeMs
  }
  const fotos = []
  if (existsSync(fotosDir) && lstatSync(fotosDir).isDirectory()) {
    for (const n of readdirSync(fotosDir).sort()) {
      const p = join(fotosDir, n)
      if (lstatSync(p).isFile() && nombreFotoSeguro(n)) fotos.push(n)
    }
  }
  return { tieneJson, jsonBytes, jsonMtimeMs, fotos }
}

/** Escribe `contenido.json` tras parsear JSON UTF-8 (≤ 1 MiB). */
export function escribirContenidoJson(raizWork, cliente, buf) {
  if (!Buffer.isBuffer(buf)) throw new Error('contenido.json inválido')
  if (buf.length > TOPE_JSON) throw new Error('contenido.json pasa de 1 MiB')
  let texto
  try {
    texto = buf.toString('utf8')
    JSON.parse(texto)
  } catch {
    throw new Error('contenido.json no es JSON válido')
  }
  const { dir } = asegurarTrabajo(raizWork, cliente)
  const dest = join(dir, 'contenido.json')
  const tmp = join(dir, `.contenido.json.${process.pid}.tmp`)
  writeFileSync(tmp, texto, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmp, dest)
}

/**
 * Valida todo el lote y luego escribe. Reemplaza mismo nombre.
 * Si el lote haría superar 40 archivos en `fotos/`, no escribe ninguno.
 */
export function escribirFotos(raizWork, cliente, archivos) {
  if (!Array.isArray(archivos)) throw new Error('fotos inválidas')
  const validados = []
  for (const a of archivos) {
    const nombre = nombreFotoSeguro(a?.nombre)
    if (!nombre) throw new Error(`nombre de foto inválido: «${a?.nombre ?? ''}»`)
    if (!Buffer.isBuffer(a?.cuerpo)) throw new Error(`foto «${nombre}» inválida`)
    if (a.cuerpo.length > TOPE_FOTO) throw new Error(`foto «${nombre}» pasa de 10 MiB`)
    validados.push({ nombre, cuerpo: a.cuerpo })
  }
  const { fotos } = asegurarTrabajo(raizWork, cliente)
  const actuales = new Set(
    readdirSync(fotos).filter((n) => {
      try {
        return lstatSync(join(fotos, n)).isFile() && nombreFotoSeguro(n)
      } catch {
        return false
      }
    }),
  )
  for (const { nombre } of validados) actuales.add(nombre)
  if (actuales.size > TOPE_FOTOS) throw new Error(`como máximo ${TOPE_FOTOS} fotos en la carpeta`)
  for (const { nombre, cuerpo } of validados) {
    const dest = join(fotos, nombre)
    const tmp = join(fotos, `.${nombre}.${process.pid}.tmp`)
    writeFileSync(tmp, cuerpo, { mode: 0o600 })
    renameSync(tmp, dest)
  }
}

function selloUtc(ms) {
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`
  )
}

function haySymlink(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    const st = lstatSync(p)
    if (st.isSymbolicLink()) return true
    if (st.isDirectory()) {
      if (haySymlink(p)) return true
    }
  }
  return false
}

/**
 * Copia work → `/<raizLanding>/<cliente>/<corrida>/` (0700).
 * Devuelve el sello de corrida. No toca el work.
 */
export function prepararCorrida({ raizWork, raizLanding, cliente, ahora = Date.now }) {
  const c = exigirCliente(cliente)
  const work = dirTrabajo(raizWork, c)
  const json = join(work, 'contenido.json')
  if (!existsSync(json) || !lstatSync(json).isFile()) throw new Error(`falta ${c}/contenido.json`)
  if (haySymlink(work)) throw new Error(`hay un enlace simbólico en la carpeta de trabajo de ${c}`)
  const ms = typeof ahora === 'function' ? ahora() : ahora
  const corrida = selloUtc(ms)
  if (!/^\d{8}T\d{6}Z$/.test(corrida)) throw new Error('corrida inválida')
  const dest = bajo(raizLanding, c, corrida)
  mkdirSync(dest, { recursive: true, mode: 0o700 })
  chmodSync(dest, 0o700)
  // Padre del cliente también 0700 si lo creamos.
  chmodSync(join(raizLanding, c), 0o700)
  copyFileSync(json, join(dest, 'contenido.json'))
  const fotosSrc = join(work, 'fotos')
  const fotosDst = join(dest, 'fotos')
  mkdirSync(fotosDst, { recursive: true, mode: 0o700 })
  chmodSync(fotosDst, 0o700)
  if (existsSync(fotosSrc) && lstatSync(fotosSrc).isDirectory()) {
    for (const n of readdirSync(fotosSrc)) {
      const src = join(fotosSrc, n)
      const st = lstatSync(src)
      if (st.isSymbolicLink()) throw new Error(`symlink en fotos: ${n}`)
      if (!st.isFile()) continue
      if (!nombreFotoSeguro(n)) continue
      copyFileSync(src, join(fotosDst, n))
    }
  }
  return corrida
}
