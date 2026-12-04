import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { formatLongDate } from '@/lib/calendar-format'
import { ValidationError } from '@/lib/errors'
import { createUserRateLimit } from '@/lib/limits'
import { tryNormalizeMxPhone } from '@/lib/phone-mx'
import { addLocalDays, instantToLocal, isValidLocalDate, isValidTimeZone } from '@/lib/time'
import type { LandingPublica } from '@/modules/landing/queries'
import {
  idsUsados,
  prepararFoto,
  escribirFotosEn,
  podarFotosEn,
  type FotoPreparada,
} from '@/modules/landing/photos'
import {
  catalogoDeCotizacion,
  landingInputSchema,
  landingStoredSchema,
  type LandingContent,
} from './schemas'

const DOMINIO = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/
const DIAS_MAX = 548
const MENSAJE_429 = 'Hiciste muchas consultas; intenta en un momento'

let porMinuto = createUserRateLimit({ max: 20, windowMs: 60_000 })
let porDia = createUserRateLimit({ max: 200, windowMs: 86_400_000 })

/** Solo para pruebas. */
export function resetVitrinaLimits() {
  porMinuto = createUserRateLimit({ max: 20, windowMs: 60_000 })
  porDia = createUserRateLimit({ max: 200, windowMs: 86_400_000 })
}

/** `true` solo en el contenedor de muestras. Una instalación normal no lo trae. */
export function vitrinaActiva(): boolean {
  return process.env.VITRINA === '1'
}

/** Host público, sin puerto y en minúsculas. `null` si no es un dominio. */
export function hostDe(raw: string | null): string | null {
  if (!raw) return null
  let h = raw.split(',')[0]!.trim().toLowerCase()
  const puerto = /:\d+$/.exec(h)
  if (puerto) h = h.slice(0, -puerto[0].length)
  if (h.length > 253 || !DOMINIO.test(h)) return null
  return h
}

export type VitrinaLista = {
  zona: string
  pub: LandingPublica
}

export type VitrinaReporte = {
  modo: 'dry-run' | 'apply'
  host: string
  empresa: string
  salones: { nombre: string; id: string; capacidad: number }[]
  fotos: number
  paquetes: number
  amenidades: number
  avisos: string[]
}

function carpetaDe(filesDir: string, host: string): string {
  const ok = hostDe(host)
  if (!ok) throw new ValidationError('dominio inválido', 'host')
  const base = path.resolve(filesDir, 'vitrina')
  const full = path.resolve(base, ok)
  if (!full.startsWith(base + path.sep)) throw new ValidationError('dominio inválido', 'host')
  return full
}

function idSalon(nombre: string, usados: Set<string>): string {
  const base = nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
  let id = `v-${base || 'salon'}`
  let n = 2
  while (usados.has(id)) {
    id = `v-${base || 'salon'}-${n}`
    n += 1
  }
  usados.add(id)
  return id
}

async function escribirJson(destino: string, datos: unknown) {
  await mkdir(path.dirname(destino), { recursive: true })
  const tmp = `${destino}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(datos), 'utf8')
  await rename(tmp, destino)
}

/**
 * Arma la página de una vitrina desde `contenido.json` y sus fotos.
 * No toca la base: el calendario queda vacío y «Consulta tu fecha» responde libre.
 */
export async function publicarVitrina(p: {
  dir: string
  host: string
  empresa: string
  capacidad: number
  zona: string
  filesDir: string
  modo: 'dry-run' | 'apply'
}): Promise<VitrinaReporte> {
  const empresa = p.empresa.trim()
  if (empresa.length < 1 || empresa.length > 120) {
    throw new ValidationError(
      'el nombre de la empresa debe tener entre 1 y 120 caracteres',
      'empresa',
    )
  }
  if (!Number.isInteger(p.capacidad) || p.capacidad < 1 || p.capacidad > 5000) {
    throw new ValidationError('la capacidad debe ser un entero entre 1 y 5000', 'capacidad')
  }
  if (!isValidTimeZone(p.zona)) throw new ValidationError('zona horaria inválida', 'zona')
  const host = hostDe(p.host)
  if (!host) throw new ValidationError('dominio inválido', 'host')

  let crudo: unknown
  try {
    crudo = JSON.parse(await readFile(path.join(p.dir, 'contenido.json'), 'utf8'))
  } catch {
    throw new ValidationError('contenido.json no existe o no es JSON', 'contenido')
  }
  const parsed = landingInputSchema.safeParse(crudo)
  if (!parsed.success) {
    const msg = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'contenido'}: ${i.message}`)
      .join('; ')
    throw new ValidationError(msg, 'contenido')
  }
  const input = parsed.data
  const whatsapp = input.whatsapp ? tryNormalizeMxPhone(input.whatsapp) : null
  if (!whatsapp) {
    throw new ValidationError('Falta un WhatsApp válido en el contenido', 'whatsapp')
  }

  const preparadas = new Map<string, FotoPreparada>()
  const guardar = async (f: { archivo: string; alt: string }) => {
    let foto = preparadas.get(f.archivo)
    if (!foto) {
      let bytes: Uint8Array
      try {
        bytes = new Uint8Array(await readFile(path.join(p.dir, f.archivo)))
      } catch {
        throw new ValidationError(`${f.archivo}: no existe`, 'foto')
      }
      foto = await prepararFoto(bytes, f.archivo)
      preparadas.set(f.archivo, foto)
    }
    return { id: foto.id, alt: f.alt, ancho: foto.ancho, alto: foto.alto }
  }

  const usados = new Set<string>()
  const salonesMeta = input.salones.map((s) => ({
    nombre: s.nombre,
    id: idSalon(s.nombre, usados),
    capacidad: p.capacidad,
  }))
  const { vitrina, cotizacion: cotizacionIn, ...resto } = input
  const content: LandingContent = {
    ...resto,
    vitrina,
    cotizacion: vitrina && cotizacionIn ? catalogoDeCotizacion(cotizacionIn) : null,
    whatsapp,
    carrusel: await Promise.all(input.carrusel.map(guardar)),
    galeria: await Promise.all(input.galeria.map(guardar)),
    salones: await Promise.all(
      input.salones.map(async (s, i) => ({
        venueId: salonesMeta[i]!.id,
        descripcion: s.descripcion,
        foto: s.foto ? await guardar(s.foto) : null,
      })),
    ),
  }
  const avisos: string[] = []
  if (content.disponibilidad.dias.length === 0) {
    avisos.push('disponibilidad.dias vacío: no habrá sugerencias')
  }
  for (const it of content.paquetes.items) {
    if (!it.desde) avisos.push(`Paquete «${it.titulo}» sin precio «desde»`)
  }
  if (content.mensajeWhatsapp && !content.mensajeWhatsapp.includes('{fecha}')) {
    avisos.push(
      'mensajeWhatsapp sin {fecha}: «Apartar por WhatsApp» no llevará la fecha consultada',
    )
  }
  const reporte: VitrinaReporte = {
    modo: p.modo,
    host,
    empresa,
    salones: salonesMeta,
    fotos: idsUsados(content).size,
    paquetes: content.paquetes.items.length,
    amenidades: content.amenidades.items.length,
    avisos,
  }
  if (p.modo === 'dry-run') return reporte

  const carpeta = carpetaDe(p.filesDir, host)
  const fotosDir = path.join(carpeta, 'fotos')
  await escribirFotosEn(fotosDir, [...preparadas.values()])
  await podarFotosEn(fotosDir, idsUsados(content))
  const pub: LandingPublica = {
    content,
    company: {
      name: empresa,
      logoPath: null,
      phone: whatsapp,
      email: null,
      address: content.ubicacion?.texto ?? null,
    },
    salones: salonesMeta.map((s, i) => ({
      id: s.id,
      name: s.nombre,
      capacity: s.capacidad,
      occupancyMode: 'FULL_DAY' as const,
      descripcion: content.salones[i]!.descripcion,
      foto: content.salones[i]!.foto,
    })),
  }
  await escribirJson(path.join(carpeta, 'publicado.json'), { zona: p.zona, pub })
  return reporte
}

/** La página publicada de ese host, o `null` si no hay. */
export async function leerVitrina(filesDir: string, host: string): Promise<VitrinaLista | null> {
  const ok = hostDe(host)
  if (!ok) return null
  let texto: string
  try {
    texto = await readFile(path.join(carpetaDe(filesDir, ok), 'publicado.json'), 'utf8')
  } catch {
    return null
  }
  let crudo: unknown
  try {
    crudo = JSON.parse(texto)
  } catch {
    return null
  }
  if (!crudo || typeof crudo !== 'object') return null
  const zona = (crudo as { zona?: unknown }).zona
  const pub = (crudo as { pub?: { content?: unknown; company?: unknown; salones?: unknown } }).pub
  if (typeof zona !== 'string' || !isValidTimeZone(zona) || !pub) return null
  const content = landingStoredSchema.safeParse(pub.content)
  if (!content.success) return null
  if (!pub.company || typeof pub.company !== 'object') return null
  const company = pub.company as LandingPublica['company']
  if (typeof company.name !== 'string' || !company.name) return null
  if (!Array.isArray(pub.salones) || pub.salones.length === 0) return null
  const salones = pub.salones.flatMap((s) => {
    if (!s || typeof s !== 'object') return []
    const row = s as LandingPublica['salones'][number]
    if (typeof row.id !== 'string' || typeof row.name !== 'string') return []
    if (!Number.isInteger(row.capacity) || row.capacity < 1) return []
    return [row]
  })
  if (salones.length !== pub.salones.length) return null
  return { zona, pub: { content: content.data, company, salones } }
}

export type VitrinaDisponibilidad =
  | {
      status: 200
      body: { fecha: string; estado: 'disponible' | 'ocupado' | 'parcial'; sugerencias: string[] }
    }
  | { status: 400 | 404; body: { mensaje: string } }
  | { status: 429; body: { mensaje: string }; retryAfterSec: number }

/**
 * Calendario vacío: la fecha pedida está libre y no hay sugerencias.
 * Misma forma que la consulta de una instalación, sin base de datos.
 */
export async function disponibilidadVitrina(p: {
  host: string | null
  salon: string | null
  fecha: string | null
  ip: string
  filesDir: string
  now?: Date
}): Promise<VitrinaDisponibilidad> {
  const m = porMinuto.hit(p.ip)
  if (!m.ok) return { status: 429, body: { mensaje: MENSAJE_429 }, retryAfterSec: m.retryAfterSec }
  const d = porDia.hit(p.ip)
  if (!d.ok) return { status: 429, body: { mensaje: MENSAJE_429 }, retryAfterSec: d.retryAfterSec }

  const lista = p.host ? await leerVitrina(p.filesDir, p.host) : null
  const salon = lista?.pub.salones.find((s) => s.id === p.salon)
  if (!lista || !salon) return { status: 404, body: { mensaje: 'No encontrado' } }

  const hoy = instantToLocal(p.now ?? new Date(), lista.zona).date
  const tope = addLocalDays(hoy, DIAS_MAX)
  if (!p.fecha || !isValidLocalDate(p.fecha) || p.fecha < hoy || p.fecha > tope) {
    return {
      status: 400,
      body: { mensaje: `Elige una fecha entre hoy y el ${formatLongDate(tope)}` },
    }
  }
  // El calendario no tiene eventos: cualquier fecha del rango está libre.
  return { status: 200, body: { fecha: p.fecha, estado: 'disponible', sugerencias: [] } }
}
