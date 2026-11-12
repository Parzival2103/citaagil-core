// Ficha comercial de cada cliente (diseño §5). Es solo un registro: no cobra, no bloquea y no avisa
// al cliente. La app no la lee (D-24).
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

const TOPES = { nombre: 120, telefono: 30, correo: 200, plan: 40, precio: 60, notas: 5000 }
const CAMPOS = [
  'nombre',
  'telefono',
  'correo',
  'plan',
  'precio',
  'pruebaHasta',
  'dia',
  'pagadoHasta',
  'notas',
  'bajaEl',
]
export const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DIA_MS = 86_400_000

/** Precio acordado por plan al nacer la ficha con el alta (texto en la ficha). */
export const PRECIO_PLAN = { starter: '700', plus: '1400', max: '2100' }

const utc = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

const ymd = (ms) => {
  const t = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`
}

/**
 * Campos de trato/prueba/cobro al crear la ficha con un alta: plan, precio fijo,
 * prueba hasta = hoy + 31 días, día de cobro = día de esa fecha (tope 28).
 * `null` si el plan no es starter/plus/max.
 */
export function camposDeAlta(plan, hoy) {
  const precio = PRECIO_PLAN[plan]
  if (!precio || !esFecha(hoy)) return null
  const pruebaHasta = ymd(utc(hoy) + 31 * DIA_MS)
  const diaMes = Number(pruebaHasta.slice(8, 10))
  return { plan, precio, pruebaHasta, dia: String(Math.min(diaMes, 28)) }
}

/** `AAAA-MM-DD` que existe en el calendario (`2026-02-30` no). */
export function esFecha(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const t = new Date(utc(s))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/** Valida el formulario plano de la ficha y lo devuelve con su forma guardada. */
export function validarFicha(campos) {
  const v = {}
  for (const k of CAMPOS) v[k] = String(campos?.[k] ?? '').trim()
  for (const [k, tope] of Object.entries(TOPES)) {
    if (v[k].length > tope) return { ok: false, error: `«${k}» admite hasta ${tope} caracteres` }
  }
  if (v.correo && !CORREO.test(v.correo)) return { ok: false, error: 'el correo no es válido' }
  for (const k of ['pruebaHasta', 'pagadoHasta', 'bajaEl']) {
    if (v[k] && !esFecha(v[k]))
      return { ok: false, error: `«${k}» no es una fecha AAAA-MM-DD válida` }
  }
  let dia = null
  if (v.dia) {
    dia = /^\d{1,2}$/.test(v.dia) ? Number(v.dia) : NaN
    if (!(dia >= 1 && dia <= 28)) return { ok: false, error: 'el día de cobro va de 1 a 28' }
  }
  return {
    ok: true,
    ficha: {
      contacto: { nombre: v.nombre, telefono: v.telefono, correo: v.correo },
      trato: { plan: v.plan, precio: v.precio },
      pruebaHasta: v.pruebaHasta,
      cobro: { dia, pagadoHasta: v.pagadoHasta },
      notas: v.notas,
      // Solo la pone la consola al terminar una baja; el formulario de la ficha no la manda.
      ...(v.bajaEl ? { bajaEl: v.bajaEl } : {}),
    },
  }
}

/** Hoy como `AAAA-MM-DD` en la zona dada. */
export function hoyEn(zona, ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora)
}

/** Días de `a` a `b` (positivo si `b` es posterior), con fechas `AAAA-MM-DD`. */
export const diasEntre = (a, b) => Math.round((utc(b) - utc(a)) / DIA_MS)

/** Avisos de prueba y cobro de una ficha, con `hoy` en `AAAA-MM-DD`. */
export function avisosFicha(cliente, ficha, hoy) {
  const out = []
  // Una instalación dada de baja ya no tiene prueba ni cobro que vigilar (diseño §3.2).
  if (ficha?.bajaEl) return out
  const prueba = ficha?.pruebaHasta
  if (prueba && esFecha(prueba)) {
    const n = diasEntre(hoy, prueba)
    if (n < 0) out.push(`La prueba de ${cliente} venció el ${prueba}`)
    else if (n === 0) out.push(`La prueba de ${cliente} vence hoy`)
    else if (n <= 7)
      out.push(`La prueba de ${cliente} vence en ${n} ${n === 1 ? 'día' : 'días'} (${prueba})`)
  }
  // `pagadoHasta` ya no se muestra ni genera avisos; se conserva en JSON por si había datos viejos.
  return out
}

/** Todas las fichas; `{}` si el archivo no existe. Un JSON roto lanza un error y no se pisa. */
export async function leerFichas(ruta) {
  let texto
  try {
    texto = await readFile(ruta, 'utf8')
  } catch (e) {
    if (e?.code === 'ENOENT') return {}
    throw e
  }
  let datos
  try {
    datos = JSON.parse(texto)
  } catch (e) {
    throw new Error(`la ficha de clientes ${ruta} no es JSON válido; no se toca (${e.message})`)
  }
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new Error(`la ficha de clientes ${ruta} no es un objeto; no se toca`)
  }
  return datos
}

/** Escribe todas las fichas: carpeta 700, archivo 600, temporal y renombre (nunca a medias). */
export async function guardarFichas(ruta, todas) {
  await mkdir(dirname(ruta), { recursive: true, mode: 0o700 })
  const tmp = `${ruta}.tmp-${process.pid}`
  await writeFile(tmp, JSON.stringify(todas, null, 2) + '\n', { mode: 0o600 })
  await chmod(tmp, 0o600) // por si el temporal ya existía con otro modo
  await rename(tmp, ruta)
}
