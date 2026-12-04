import { mkdtemp, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import {
  escribirFotos,
  idsUsados,
  leerFoto,
  podarFotos,
  prepararFoto,
} from '@/modules/landing/photos'
import { landingQueries } from '@/modules/landing/queries'
import { landingService } from '@/modules/landing/service'
import type { LandingContent } from '@/modules/landing/schemas'
import { owner, resetScheduling, seedVenue } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:landing', 'ana')
const jpegConExif = () =>
  sharp({
    create: { width: 2400, height: 1200, channels: 3, background: { r: 30, g: 120, b: 60 } },
  })
    .jpeg()
    .withExif({ IFD0: { Copyright: 'secreto' } })
    .toBuffer()

const contenido = (venueId: string, fotoId: string): LandingContent => ({
  version: 1,
  titulo: 'Tu evento',
  subtitulo: null,
  etiqueta: null,
  whatsapp: '6641234567',
  mensajeWhatsapp: null,
  carrusel: [{ id: fotoId, alt: 'Jardín', ancho: 1600, alto: 800 }],
  salones: [{ venueId, descripcion: 'Con alberca', foto: null }],
  disponibilidad: { dias: ['vie', 'sab', 'dom'], sugerencias: 5, semanas: 4 },
  paquetes: { nota: null, extras: null, items: [] },
  amenidades: { items: [], nota: null },
  reservas: [],
  galeria: [],
  ubicacion: null,
  cierre: null,
  descripcion: null,
  vitrina: false,
  cotizacion: null,
})

describe('fotos del landing', () => {
  it('recodifica a WebP 800/1600 sin metadatos y nombra por hash', async () => {
    const f = await prepararFoto(new Uint8Array(await jpegConExif()), 'jardin.jpg')
    expect(f.id).toMatch(/^[a-f0-9]{16}$/)
    expect([f.ancho, f.alto]).toEqual([1600, 800])
    const meta = await sharp(f.v800).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.width).toBe(800)
    expect(meta.exif).toBeUndefined()
  })
  it('rechaza lo que no es imagen, con el nombre', async () => {
    await expect(prepararFoto(new TextEncoder().encode('hola'), 'malo.jpg')).rejects.toThrow(
      /malo\.jpg/,
    )
  })
  it('escribe, lee por nombre válido y poda lo que no se usa', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'landing-'))
    const a = await prepararFoto(new Uint8Array(await jpegConExif()), 'a.jpg')
    await escribirFotos(root, [a])
    expect(await leerFoto(root, `${a.id}-800.webp`)).not.toBeNull()
    expect(await leerFoto(root, '../secreto')).toBeNull()
    expect(await leerFoto(root, `${a.id}-800.png`)).toBeNull()
    expect(await podarFotos(root, new Set())).toBe(1)
    expect(await readdir(path.join(root, 'landing'))).toEqual([])
  })
})

describe('módulo landing', () => {
  beforeEach(resetScheduling)

  it('sin fila o sin publicar: null', async () => {
    expect(await landingQueries.getPublished()).toBeNull()
  })

  it('publica con auditoría, lee lo publicado y despublica', async () => {
    const venue = await seedVenue({ name: 'Jardín' })
    await landingService.publish(sys, contenido(venue.id, 'a'.repeat(16)))
    const pub = await landingQueries.getPublished()
    expect(pub?.salones.map((s) => [s.name, s.descripcion])).toEqual([['Jardín', 'Con alberca']])
    expect(idsUsados(pub!.content)).toEqual(new Set(['a'.repeat(16)]))
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'landing.publish' } })
    expect(log).toMatchObject({ actorId: null, actorLabel: 'cli:landing (ana)' })
    await landingService.unpublish(sys)
    expect(await landingQueries.getPublished()).toBeNull()
  })

  it('un salón archivado desaparece; sin salones visibles, null', async () => {
    const venue = await seedVenue({ name: 'Jardín' })
    await landingService.publish(sys, contenido(venue.id, 'a'.repeat(16)))
    await prisma.venue.update({ where: { id: venue.id }, data: { archivedAt: new Date() } })
    expect(await landingQueries.getPublished()).toBeNull()
  })

  it('un usuario no publica', async () => {
    const venue = await seedVenue()
    await expect(
      landingService.publish(owner, contenido(venue.id, 'a'.repeat(16))),
    ).rejects.toThrow()
  })
})
