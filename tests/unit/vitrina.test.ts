import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  disponibilidadVitrina,
  hostDe,
  leerVitrina,
  publicarVitrina,
  resetVitrinaLimits,
} from '@/modules/landing/vitrina'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

function armar() {
  const raiz = mkdtempSync(path.join(tmpdir(), 'vitrina-'))
  const dir = path.join(raiz, 'contenido')
  const files = path.join(raiz, 'files')
  mkdirSync(path.join(dir, 'fotos'), { recursive: true })
  writeFileSync(path.join(dir, 'fotos', 'a.png'), PNG)
  writeFileSync(
    path.join(dir, 'contenido.json'),
    JSON.stringify({
      version: 1,
      titulo: 'Jardin de prueba',
      whatsapp: '81 3135 5213',
      carrusel: [{ archivo: 'fotos/a.png', alt: 'Jardin de dia' }],
      salones: [{ nombre: 'Jardin de Luna' }],
    }),
  )
  return { raiz, dir, files }
}

const base = {
  host: 'luna.citaagil.com',
  empresa: 'Jardín de Luna',
  capacidad: 80,
  zona: 'America/Monterrey',
}

describe('vitrina', () => {
  const borrar: string[] = []
  afterEach(() => {
    resetVitrinaLimits()
    for (const d of borrar) rmSync(d, { recursive: true, force: true })
    borrar.length = 0
  })

  it('acepta el host con puerto y rechaza una ruta', () => {
    expect(hostDe('Luna.CitaAgil.com:443')).toBe('luna.citaagil.com')
    expect(hostDe('../etc/passwd')).toBeNull()
    expect(hostDe('localhost')).toBeNull()
  })

  it('la simulación no escribe y publicar deja la página con el día libre', async () => {
    const { raiz, dir, files } = armar()
    borrar.push(raiz)
    const seco = await publicarVitrina({ ...base, dir, filesDir: files, modo: 'dry-run' })
    expect(seco.avisos).toEqual([])
    expect(seco.salones).toEqual([
      { nombre: 'Jardin de Luna', id: 'v-jardin-de-luna', capacidad: 80 },
    ])
    expect(seco.fotos).toBe(1)
    expect(readFileSync(path.join(dir, 'contenido.json'), 'utf8')).toContain('Jardin de prueba')
    await expect(leerVitrina(files, base.host)).resolves.toBeNull()

    const listo = await publicarVitrina({ ...base, dir, filesDir: files, modo: 'apply' })
    expect(listo.modo).toBe('apply')
    const leida = await leerVitrina(files, 'luna.citaagil.com:443')
    expect(leida?.pub.company.name).toBe('Jardín de Luna')
    expect(leida?.pub.salones[0]?.capacity).toBe(80)
    expect(leida?.pub.content.whatsapp).toBe('8131355213')
    const foto = path.join(
      files,
      'vitrina',
      base.host,
      'fotos',
      `${leida!.pub.content.carrusel[0]!.id}-800.webp`,
    )
    expect(readFileSync(foto).byteLength).toBeGreaterThan(10)

    const r = await disponibilidadVitrina({
      host: base.host,
      salon: 'v-jardin-de-luna',
      fecha: '2026-12-05',
      ip: '203.0.113.5',
      filesDir: files,
      now: new Date('2026-12-03T18:00:00Z'),
    })
    expect(r).toEqual({
      status: 200,
      body: { fecha: '2026-12-05', estado: 'disponible', sugerencias: [] },
    })
  })

  it('sin WhatsApp no publica', async () => {
    const { raiz, dir, files } = armar()
    borrar.push(raiz)
    const json = JSON.parse(readFileSync(path.join(dir, 'contenido.json'), 'utf8')) as {
      whatsapp?: string
    }
    delete json.whatsapp
    writeFileSync(path.join(dir, 'contenido.json'), JSON.stringify(json))
    await expect(
      publicarVitrina({ ...base, dir, filesDir: files, modo: 'dry-run' }),
    ).rejects.toThrow(/WhatsApp/)
  })

  it('con vitrina true el cotizador sale del JSON', async () => {
    const { raiz, dir, files } = armar()
    borrar.push(raiz)
    const json = JSON.parse(readFileSync(path.join(dir, 'contenido.json'), 'utf8')) as Record<
      string,
      unknown
    >
    json.vitrina = true
    json.cotizacion = {
      paquetes: [{ nombre: 'Renta por persona', precio: '250' }],
      servicios: [{ nombre: 'DJ', precio: '3500' }],
    }
    writeFileSync(path.join(dir, 'contenido.json'), JSON.stringify(json))
    await publicarVitrina({ ...base, dir, filesDir: files, modo: 'apply' })
    const leida = await leerVitrina(files, base.host)
    expect(leida?.pub.content.vitrina).toBe(true)
    expect(leida?.pub.content.cotizacion).toEqual({
      paquetes: [{ id: 'p-1', nombre: 'Renta por persona', precio: '25000' }],
      servicios: [{ id: 's-1', nombre: 'DJ', precio: '350000' }],
    })
  })
})
