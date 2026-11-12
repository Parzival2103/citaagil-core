import { rm } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { GET as getDisponibilidad } from '@/app/api/disponibilidad/route'
import { GET as getFoto } from '@/app/api/publico/fotos/[nombre]/route'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { addLocalDays, instantToLocal } from '@/lib/time'
import { LANDING_DIR, escribirFotos, prepararFoto } from '@/modules/landing/photos'
import { landingService } from '@/modules/landing/service'
import type { LandingContent } from '@/modules/landing/schemas'
import {
  CLAVES_PUBLICAS_DISPONIBILIDAD,
  publicAvailability,
  resetPublicAvailabilityLimits,
} from '@/usecases/public-availability'
import { resetScheduling, seedHeldEvent, seedVenue, TZ } from '../helpers/scheduling-seed'

// Las fotos de la prueba van a una carpeta temporal: `./files` es la de desarrollo y no se toca.
const tmp = vi.hoisted(() => ({ dir: '' }))
vi.mock('@/lib/config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/config')>()
  tmp.dir = await (
    await import('node:fs/promises')
  ).mkdtemp((await import('node:path')).join((await import('node:os')).tmpdir(), 'landing-fotos-'))
  return { ...actual, env: { ...actual.env, FILES_DIR: tmp.dir } }
})

const sys = systemCtx('cli:landing', 'ana')
const hoy = () => instantToLocal(new Date(), TZ).date
const publicar = (venueId: string, carruselId = 'a'.repeat(16)) =>
  landingService.publish(sys, {
    version: 1,
    titulo: 'X',
    subtitulo: null,
    etiqueta: null,
    whatsapp: '6641234567',
    mensajeWhatsapp: null,
    carrusel: [{ id: carruselId, alt: 'Foto', ancho: 1600, alto: 900 }],
    salones: [{ venueId, descripcion: null, foto: null }],
    disponibilidad: {
      dias: ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'],
      sugerencias: 3,
      semanas: 1,
    },
    paquetes: { nota: null, extras: null, items: [] },
    amenidades: { items: [], nota: null },
    reservas: [],
    galeria: [],
    ubicacion: null,
    cierre: null,
    descripcion: null,
  } satisfies LandingContent)

const futuro = () => new Date(Date.now() + 86_400_000 * 30)

describe('publicAvailability (CA-29)', () => {
  beforeEach(async () => {
    await resetScheduling()
    await prisma.company.update({ where: { id: 1 }, data: { timeZone: TZ } })
    resetPublicAvailabilityLimits()
  })

  it('sin publicar o con salón oculto: 404', async () => {
    const v = await seedVenue({ bufferAfterMin: 180 })
    expect((await publicAvailability({ salon: v.id, fecha: hoy(), ip: '1.1.1.1' })).status).toBe(
      404,
    )
    await publicar(v.id)
    const otro = await seedVenue({ name: 'Oculto' })
    expect((await publicAvailability({ salon: otro.id, fecha: hoy(), ip: '1.1.1.1' })).status).toBe(
      404,
    )
  })

  it('fecha pasada o a más de 18 meses: 400', async () => {
    const v = await seedVenue()
    await publicar(v.id)
    expect(
      (await publicAvailability({ salon: v.id, fecha: addLocalDays(hoy(), -1), ip: 'x' })).status,
    ).toBe(400)
    expect(
      (await publicAvailability({ salon: v.id, fecha: addLocalDays(hoy(), 600), ip: 'x' })).status,
    ).toBe(400)
    expect((await publicAvailability({ salon: v.id, fecha: '2026-02-31', ip: 'x' })).status).toBe(
      400,
    )
  })

  it('evento confirmado: ocupado con sugerencias; el día siguiente (limpieza) disponible; solo claves permitidas', async () => {
    const v = await seedVenue({ bufferAfterMin: 180 })
    await publicar(v.id)
    const dia = addLocalDays(hoy(), 10)
    const ev = await seedHeldEvent(v.id, { eventDate: dia, holdExpiresAt: futuro() })
    await prisma.event.update({
      where: { id: ev.id },
      data: { status: 'CONFIRMED', holdExpiresAt: null },
    })
    const r = await publicAvailability({ salon: v.id, fecha: dia, ip: 'x' })
    expect(r).toMatchObject({ status: 200, body: { fecha: dia, estado: 'ocupado' } })
    if (r.status !== 200) throw new Error()
    expect(r.body.sugerencias).toEqual([
      addLocalDays(dia, -1),
      addLocalDays(dia, 1),
      addLocalDays(dia, -2),
    ])
    expect(Object.keys(r.body).sort()).toEqual([...CLAVES_PUBLICAS_DISPONIBILIDAD].sort())
    const siguiente = await publicAvailability({
      salon: v.id,
      fecha: addLocalDays(dia, 1),
      ip: 'x',
    })
    expect(siguiente).toMatchObject({
      status: 200,
      body: { estado: 'disponible', sugerencias: [] },
    })
  })

  it('una cotización no ocupa', async () => {
    const v = await seedVenue()
    await publicar(v.id)
    const dia = addLocalDays(hoy(), 5)
    const ev = await seedHeldEvent(v.id, { eventDate: dia, holdExpiresAt: futuro() })
    await prisma.$executeRaw`DELETE FROM occupancies WHERE event_id = ${ev.id}`
    await prisma.event.update({
      where: { id: ev.id },
      data: { status: 'QUOTED', holdExpiresAt: null },
    })
    expect(await publicAvailability({ salon: v.id, fecha: dia, ip: 'x' })).toMatchObject({
      body: { estado: 'disponible' },
    })
  })

  it('la consulta 21 en un minuto desde la misma IP: 429', async () => {
    const v = await seedVenue()
    await publicar(v.id)
    for (let i = 0; i < 20; i += 1)
      expect((await publicAvailability({ salon: v.id, fecha: hoy(), ip: '9.9.9.9' })).status).toBe(
        200,
      )
    const r = await publicAvailability({ salon: v.id, fecha: hoy(), ip: '9.9.9.9' })
    expect(r.status).toBe(429)
    expect((await publicAvailability({ salon: v.id, fecha: hoy(), ip: '8.8.8.8' })).status).toBe(
      200,
    )
  })
})

describe('rutas públicas', () => {
  const idFoto = 'b'.repeat(16)
  const nombreFoto = `${idFoto}-800.webp`
  beforeEach(async () => {
    await resetScheduling()
    await prisma.company.update({ where: { id: 1 }, data: { timeZone: TZ } })
    resetPublicAvailabilityLimits()
    await rm(path.join(tmp.dir, LANDING_DIR), { recursive: true, force: true })
  })
  afterAll(async () => {
    await rm(tmp.dir, { recursive: true, force: true })
  })

  it('GET /api/disponibilidad: 200 con no-store', async () => {
    const v = await seedVenue()
    await publicar(v.id)
    const res = await getDisponibilidad(
      new Request(`http://x/api/disponibilidad?salon=${v.id}&fecha=${hoy()}`, {
        headers: { 'x-real-ip': '5.5.5.5' },
      }),
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(Object.keys(await res.json()).sort()).toEqual([...CLAVES_PUBLICAS_DISPONIBILIDAD].sort())
  })

  it('GET /api/publico/fotos: 404 sin publicar y con nombre malicioso; 200 con foto publicada', async () => {
    const params = (nombre: string) => ({ params: Promise.resolve({ nombre }) })
    const req = new Request('http://x/api/publico/fotos/x')
    expect((await getFoto(req, params(nombreFoto))).status).toBe(404)
    const v = await seedVenue()
    const png = await sharp({
      create: { width: 1600, height: 900, channels: 3, background: '#888' },
    })
      .png()
      .toBuffer()
    const prep = await prepararFoto(png, 'f.png')
    await escribirFotos(tmp.dir, [prep])
    await publicar(v.id, prep.id)
    expect((await getFoto(req, params('..%2Fsecreto'))).status).toBe(404)
    expect((await getFoto(req, params('../../.env'))).status).toBe(404)
    const ok = await getFoto(req, params(`${prep.id}-800.webp`))
    expect(ok.status).toBe(200)
    expect(ok.headers.get('Content-Type')).toBe('image/webp')
    expect((await getFoto(req, params(`${'c'.repeat(16)}-800.webp`))).status).toBe(404)
  })
})
