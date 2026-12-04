import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { ValidationError } from '@/lib/errors'
import { createSemaphore } from '@/lib/limits'
import type { LandingContent } from './schemas'

export const LANDING_DIR = 'landing'
export const FOTO_NOMBRE = /^([a-f0-9]{16})-(800|1600)\.webp$/
const MAX_BYTES = 10_000_000
const MAX_PIXELS = 50_000_000 // mismo tope que los comprobantes (revisión de seguridad M4)
const sem = createSemaphore(2)

export type FotoPreparada = {
  id: string
  v800: Uint8Array
  v1600: Uint8Array
  ancho: number
  alto: number
}

export async function prepararFoto(bytes: Uint8Array, nombre: string): Promise<FotoPreparada> {
  if (bytes.byteLength > MAX_BYTES) throw new ValidationError(`${nombre}: pasa de 10 MB`, 'foto')
  return sem.run(async () => {
    try {
      const base = sharp(bytes, { failOn: 'error', limitInputPixels: MAX_PIXELS })
      const meta = await base.metadata()
      if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '')) throw new Error('formato')
      const ancho = (w: number) =>
        base
          .clone()
          .rotate()
          .resize({ width: w, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer({ resolveWithObject: true })
      const [g, c] = await Promise.all([ancho(1600), ancho(800)])
      return {
        id: createHash('sha256').update(bytes).digest('hex').slice(0, 16),
        v1600: new Uint8Array(g.data),
        v800: new Uint8Array(c.data),
        ancho: g.info.width,
        alto: g.info.height,
      }
    } catch {
      throw new ValidationError(`${nombre}: no es una imagen JPEG, PNG o WebP legible`, 'foto')
    }
  })
}

function dir(root: string) {
  return path.join(root, LANDING_DIR)
}

async function escribirAtomico(destino: string, datos: Uint8Array) {
  const tmp = `${destino}.${randomUUID()}.tmp`
  const h = await open(tmp, 'w')
  try {
    await h.writeFile(datos)
    await h.sync()
  } finally {
    await h.close()
  }
  await rename(tmp, destino)
}

async function escribirEn(destino: string, fotos: FotoPreparada[]): Promise<void> {
  await mkdir(destino, { recursive: true })
  for (const f of fotos) {
    for (const [w, datos] of [
      [800, f.v800],
      [1600, f.v1600],
    ] as const) {
      const archivo = path.join(destino, `${f.id}-${w}.webp`)
      const existe = await stat(archivo).then(
        () => true,
        () => false,
      )
      if (!existe) await escribirAtomico(archivo, datos)
    }
  }
}

export async function escribirFotos(root: string, fotos: FotoPreparada[]): Promise<void> {
  await escribirEn(dir(root), fotos)
}

/** Fotos de una vitrina: la carpeta ya es la de ese subdominio, no `landing/`. */
export async function escribirFotosEn(destino: string, fotos: FotoPreparada[]): Promise<void> {
  await escribirEn(destino, fotos)
}

async function leerEn(destino: string, nombre: string): Promise<Uint8Array | null> {
  if (!FOTO_NOMBRE.test(nombre)) return null
  try {
    return new Uint8Array(await readFile(path.join(destino, nombre)))
  } catch {
    return null
  }
}

export async function leerFoto(root: string, nombre: string): Promise<Uint8Array | null> {
  return leerEn(dir(root), nombre)
}

export async function leerFotoEn(destino: string, nombre: string): Promise<Uint8Array | null> {
  return leerEn(destino, nombre)
}

/** Borra las fotos cuyo id no está en `usadas` (y temporales de una escritura cortada). Devuelve cuántas fotos quitó. */
async function podarEn(destino: string, usadas: ReadonlySet<string>): Promise<number> {
  const archivos = await readdir(destino).catch(() => [] as string[])
  const quitadas = new Set<string>()
  for (const a of archivos) {
    const m = FOTO_NOMBRE.exec(a)
    if (m && !usadas.has(m[1]!)) quitadas.add(m[1]!)
    if ((m && !usadas.has(m[1]!)) || a.endsWith('.tmp'))
      await rm(path.join(destino, a), { force: true })
  }
  return quitadas.size
}

export async function podarFotos(root: string, usadas: ReadonlySet<string>): Promise<number> {
  return podarEn(dir(root), usadas)
}

export async function podarFotosEn(destino: string, usadas: ReadonlySet<string>): Promise<number> {
  return podarEn(destino, usadas)
}

export function idsUsados(c: LandingContent): Set<string> {
  return new Set(
    [...c.carrusel, ...c.galeria, ...c.salones.flatMap((s) => (s.foto ? [s.foto] : []))].map(
      (f) => f.id,
    ),
  )
}
