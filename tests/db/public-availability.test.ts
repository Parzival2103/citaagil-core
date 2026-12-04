import { rm } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { GET as getDisponibilidad } from '@/app/api/disponibilidad/route'
import { GET as getFoto } from '@/app/api/publico/fotos/[nombre]/route'
import { systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { addLocalDays, instantToLocal, startOfLocalDay } from '@/lib/time'
import { LANDING_DIR, escribirFotos, prepararFoto } from '@/modules/landing/photos'
import { landingService } from '@/modules/landing/service'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { schedulingService } from '@/modules/scheduling/service'
import type { LandingContent } from '@/modules/landing/schemas'
import {
  CLAVES_PUBLICAS_DISPONIBILIDAD,
  publicAvailability,
  resetPublicAvailabilityLimits,
} from '@/usecases/public-availability'
import {
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  TZ,
} from '../helpers/scheduling-seed'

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
    vitrina: false,
    cotizacion: null,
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

  it('las respuestas 400, 404 y 429 llevan solo `mensaje`', async () => {
    const v = await seedVenue()
    const solo = (r: { body: object }) => expect(Object.keys(r.body)).toEqual(['mensaje'])
    const r404 = await publicAvailability({ salon: v.id, fecha: hoy(), ip: '2.2.2.2' })
    expect(r404.status).toBe(404)
    solo(r404)
    await publicar(v.id)
    const r400 = await publicAvailability({ salon: v.id, fecha: '2026-02-31', ip: '2.2.2.2' })
    expect(r400.status).toBe(400)
    solo(r400)
    for (let i = 0; i < 20; i += 1)
      await publicAvailability({ salon: v.id, fecha: hoy(), ip: '3.3.3.3' })
    const r429 = await publicAvailability({ salon: v.id, fecha: hoy(), ip: '3.3.3.3' })
    expect(r429.status).toBe(429)
    solo(r429)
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

describe('schedulingQueries.publicDayStates con filas reales (§3.1)', () => {
  const rango = (venueId: string, modo: 'FULL_DAY' | 'TIME_RANGE', desde: string, hasta: string) =>
    schedulingQueries.publicDayStates({ venueId, modo, desde, hasta, timeZone: TZ })
  const bloqueo = (venueId: string, desde: string, dias: number) =>
    withTx((tx) =>
      schedulingService.insertAdminBlock(tx, {
        venueId,
        period: {
          start: startOfLocalDay(desde, TZ),
          end: startOfLocalDay(addLocalDays(desde, dias), TZ),
        },
        reason: 'Mantenimiento',
        createdById: null,
        label: { venueName: 'S', date: desde },
      }),
    )
  beforeEach(async () => {
    await resetScheduling()
    await prisma.company.update({ where: { id: 1 }, data: { timeZone: TZ } })
  })

  it('un bloqueo de día completo ocupa los días que toca y no los vecinos', async () => {
    const v = await seedVenue()
    const d0 = addLocalDays(hoy(), 20)
    await bloqueo(v.id, addLocalDays(d0, 1), 2)
    const e = await rango(v.id, 'FULL_DAY', d0, addLocalDays(d0, 4))
    expect(e.get(d0) ?? 'disponible').toBe('disponible')
    expect(e.get(addLocalDays(d0, 1))).toBe('ocupado')
    expect(e.get(addLocalDays(d0, 2))).toBe('ocupado')
    expect(e.get(addLocalDays(d0, 3)) ?? 'disponible').toBe('disponible')
  })

  it('salón por horario: evento de unas horas es parcial; un bloqueo de día completo, ocupado', async () => {
    const v = await seedVenue({ occupancyMode: 'TIME_RANGE' })
    const d0 = addLocalDays(hoy(), 20)
    const ev = await seedEvent(v.id, { eventDate: d0, status: 'CONFIRMED' })
    await withTx((tx) =>
      schedulingService.insertEventOccupancy(tx, {
        eventId: ev.id,
        venueId: v.id,
        period: {
          start: new Date(startOfLocalDay(d0, TZ).getTime() + 18 * 3_600_000),
          end: new Date(startOfLocalDay(d0, TZ).getTime() + 22 * 3_600_000),
        },
        createdById: null,
        label: { venueName: v.name, date: d0 },
      }),
    )
    const d1 = addLocalDays(d0, 3)
    await bloqueo(v.id, d1, 1)
    const e = await rango(v.id, 'TIME_RANGE', d0, d1)
    expect(e.get(d0)).toBe('parcial')
    expect(e.get(addLocalDays(d0, 1)) ?? 'disponible').toBe('disponible')
    expect(e.get(d1)).toBe('ocupado')
  })

  it('CANCELLED y QUOTED no ocupan; COMPLETED sí', async () => {
    const v = await seedVenue()
    const d0 = addLocalDays(hoy(), 20)
    for (const [i, status] of (['CANCELLED', 'QUOTED', 'COMPLETED'] as const).entries())
      await seedEvent(v.id, { eventDate: addLocalDays(d0, i), status })
    const e = await rango(v.id, 'FULL_DAY', d0, addLocalDays(d0, 2))
    expect(e.get(d0) ?? 'disponible').toBe('disponible')
    expect(e.get(addLocalDays(d0, 1)) ?? 'disponible').toBe('disponible')
    expect(e.get(addLocalDays(d0, 2))).toBe('ocupado')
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

  it('GET /api/disponibilidad: 400, 404 y 429 llevan solo `mensaje`', async () => {
    const pide = (salon: string, fecha: string, ip: string) =>
      getDisponibilidad(
        new Request(`http://x/api/disponibilidad?salon=${salon}&fecha=${fecha}`, {
          headers: { 'x-real-ip': ip },
        }),
      )
    const v = await seedVenue()
    const r404 = await pide(v.id, hoy(), '6.6.6.6')
    expect(r404.status).toBe(404)
    expect(Object.keys(await r404.json())).toEqual(['mensaje'])
    await publicar(v.id)
    const r400 = await pide(v.id, 'no-es-fecha', '6.6.6.6')
    expect(r400.status).toBe(400)
    expect(Object.keys(await r400.json())).toEqual(['mensaje'])
    for (let i = 0; i < 20; i += 1) await pide(v.id, hoy(), '7.7.7.7')
    const r429 = await pide(v.id, hoy(), '7.7.7.7')
    expect(r429.status).toBe(429)
    expect(Object.keys(await r429.json())).toEqual(['mensaje'])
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
