// Carpeta de trabajo de las plantillas de documentos (diseño plantillas-documentos §7):
// `<raíz>/<cliente>/<tipo>/` con `plantilla.txt`, `datos.json` y, tras la vista previa, `prueba.pdf`.
// Rutas armadas solo con el cliente validado y un tipo de la lista cerrada; nunca un path del formulario.
// Ningún enlace simbólico se sigue: ni al escribir ni al servir una descarga.
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  realpathSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { CLIENTE, TIPOS_PLANTILLA, esTipoPlantilla } from './acciones.mjs'

export const TOPE_PLANTILLA = 64 * 1024
export const TOPE_DATOS = 256 * 1024
export const TIPOS = Object.keys(TIPOS_PLANTILLA)
const DESCARGABLES = ['plantilla.txt', 'datos.json', 'prueba.pdf']
const EJEMPLOS = ['plantilla.txt', 'datos.json']

function exigir(cliente, tipo) {
  const c = String(cliente ?? '').trim()
  if (!CLIENTE.test(c))
    throw new Error(`nombre inválido: «${c}» (minúsculas, números y guiones; 2 a 24)`)
  if (!esTipoPlantilla(tipo))
    throw new Error(`tipo inválido: «${tipo}» (contrato, recibo o estado-de-cuenta)`)
  return c
}

/** Carpeta de trabajo de un cliente y un tipo (sin crearla). */
export function dirTipo(raizWork, cliente, tipo) {
  return join(raizWork, exigir(cliente, tipo), tipo)
}

const lstatO = (p) => {
  try {
    return lstatSync(p)
  } catch (e) {
    if (e?.code === 'ENOENT') return null
    throw e
  }
}

/** La ruta real de `p` es exactamente `<raíz real>/<partes>`: ningún tramo es un enlace. */
function sinEnlaces(raizWork, p, ...partes) {
  return realpathSync(p) === join(realpathSync(raizWork), ...partes)
}

/** Crea `<raíz>/<cliente>/<tipo>/` en 0700; falla si el cliente o el tipo no son carpetas reales. */
function asegurarTipo(raizWork, cliente, tipo) {
  const dir = dirTipo(raizWork, cliente, tipo)
  const c = exigir(cliente, tipo)
  mkdirSync(raizWork, { recursive: true, mode: 0o700 })
  for (const d of [join(raizWork, c), dir]) {
    const st = lstatO(d)
    if (st && !st.isDirectory()) throw new Error(`${d} no es una carpeta (¿un enlace simbólico?)`)
    if (!st) mkdirSync(d, { mode: 0o700 })
    chmodSync(d, 0o700)
  }
  if (!sinEnlaces(raizWork, dir, c, tipo)) throw new Error('ruta fuera de la carpeta de trabajo')
  return dir
}

function utf8(buf, nombre) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    throw new Error(`${nombre} no es texto UTF-8 válido`)
  }
}

/**
 * Escribe `plantilla.txt` (≤ 64 KB, UTF-8) y/o `datos.json` (≤ 256 KB, JSON válido). Valida todo
 * antes de escribir: si uno no pasa, no se escribe ninguno.
 */
export function escribirPlantilla(raizWork, cliente, tipo, { plantilla, datos } = {}) {
  exigir(cliente, tipo)
  const lote = []
  if (plantilla !== undefined) {
    if (!Buffer.isBuffer(plantilla)) throw new Error('plantilla.txt inválida')
    if (plantilla.length > TOPE_PLANTILLA) throw new Error('plantilla.txt pasa de 64 KB')
    utf8(plantilla, 'plantilla.txt')
    lote.push(['plantilla.txt', plantilla])
  }
  if (datos !== undefined) {
    if (!Buffer.isBuffer(datos)) throw new Error('datos.json inválido')
    if (datos.length > TOPE_DATOS) throw new Error('datos.json pasa de 256 KB')
    const texto = utf8(datos, 'datos.json')
    try {
      JSON.parse(texto)
    } catch {
      throw new Error('datos.json no es JSON válido')
    }
    lote.push(['datos.json', datos])
  }
  if (lote.length === 0) throw new Error('falta plantilla.txt o datos.json')
  const dir = asegurarTipo(raizWork, cliente, tipo)
  for (const [nombre, cuerpo] of lote) {
    const tmp = join(dir, `.${nombre}.${process.pid}.tmp`)
    writeFileSync(tmp, cuerpo, { mode: 0o600 })
    // `rename` reemplaza la entrada (aunque fuera un enlace), no escribe a través de ella.
    renameSync(tmp, join(dir, nombre))
  }
}

/**
 * Ruta de un archivo de la carpeta de trabajo para descargarlo, o `null`: solo `plantilla.txt`,
 * `datos.json` y `prueba.pdf`, archivos regulares, sin enlaces en ningún tramo.
 */
export function rutaDescarga(raizWork, cliente, tipo, archivo) {
  let c
  try {
    c = exigir(cliente, tipo)
  } catch {
    return null
  }
  if (!DESCARGABLES.includes(archivo)) return null
  const p = join(raizWork, c, tipo, archivo)
  try {
    if (!lstatSync(p).isFile()) return null
    return sinEnlaces(raizWork, p, c, tipo, archivo) ? p : null
  } catch {
    return null
  }
}

/** Ruta de un archivo del ejemplo del repositorio (`plantillas-ejemplo/<tipo>/`), o `null`. */
export function rutaEjemplo(raizEjemplos, tipo, archivo) {
  if (!esTipoPlantilla(tipo) || !EJEMPLOS.includes(archivo)) return null
  const p = join(raizEjemplos, tipo, archivo)
  return existsSync(p) && lstatSync(p).isFile() ? p : null
}

/** Qué hay en la carpeta de trabajo de cada tipo. No crea nada. */
export function estadoPlantillas(raizWork, cliente) {
  const out = {}
  for (const t of TIPOS) {
    const hay = (a) => rutaDescarga(raizWork, cliente, t, a) !== null
    out[t] = {
      plantilla: hay('plantilla.txt'),
      datos: hay('datos.json'),
      prueba: hay('prueba.pdf'),
    }
  }
  return out
}
