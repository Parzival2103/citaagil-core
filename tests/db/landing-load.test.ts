import { cp, mkdtemp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { landingQueries } from '@/modules/landing/queries'
import { landingLoad } from '@/usecases/landing-load'
import { resetScheduling, seedVenue } from '../helpers/scheduling-seed'

const sys = systemCtx('cli:landing', 'ana')
async function carpeta(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'landing-in-'))
  await cp('tests/fixtures/landing/contenido.json', path.join(dir, 'contenido.json'))
  await mkdir(path.join(dir, 'fotos'))
  for (const [n, r] of [
    ['uno', 200],
    ['dos', 40],
    ['tres', 90],
  ] as const)
    await writeFile(
      path.join(dir, 'fotos', `${n}.jpg`),
      await sharp({
        create: { width: 1800, height: 1000, channels: 3, background: { r, g: 90, b: 120 } },
      })
        .jpeg()
        .toBuffer(),
    )
  return dir
}

describe('landingLoad', () => {
  let files: string
  beforeEach(async () => {
    await resetScheduling()
    await prisma.company.update({ where: { id: 1 }, data: { phone: '6641234567' } })
    await seedVenue({ name: 'Salón Jardín' })
    files = await mkdtemp(path.join(tmpdir(), 'files-'))
  })

  it('--dry-run reporta y no escribe nada', async () => {
    const r = await landingLoad(sys, { dir: await carpeta(), modo: 'dry-run', filesDir: files })
    expect(r).toMatchObject({ modo: 'dry-run', fotos: 3, paquetes: 2 })
    expect(r.salones[0]).toMatchObject({ nombre: 'Salón Jardín', anticipo: '20 %' })
    expect(await prisma.landing.count()).toBe(0)
    expect(await readdir(files)).toEqual([])
  })

  it('--apply publica, escribe 800/1600 y una segunda carga poda lo que no se usa', async () => {
    const dir = await carpeta()
    await landingLoad(sys, { dir, modo: 'apply', filesDir: files })
    expect(await landingQueries.getPublished()).not.toBeNull()
    expect((await readdir(path.join(files, 'landing'))).length).toBe(6)
    // Segunda carga sin galería: se borran las dos versiones de esa foto.
    const json = JSON.parse(await readFile(path.join(dir, 'contenido.json'), 'utf8'))
    await writeFile(path.join(dir, 'contenido.json'), JSON.stringify({ ...json, galeria: [] }))
    await landingLoad(sys, { dir, modo: 'apply', filesDir: files })
    expect((await readdir(path.join(files, 'landing'))).length).toBe(4)
    expect(await prisma.auditLog.count({ where: { action: 'landing.publish' } })).toBe(2)
  })

  it('el fixture, tal cual, no da aviso; un mensajeWhatsapp sin {fecha} sí', async () => {
    const dir = await carpeta()
    const sinAviso = async () =>
      (await landingLoad(sys, { dir, modo: 'dry-run', filesDir: files })).avisos.filter((a) =>
        a.includes('mensajeWhatsapp'),
      )
    expect(await sinAviso()).toEqual([])
    const json = JSON.parse(await readFile(path.join(dir, 'contenido.json'), 'utf8'))
    await writeFile(
      path.join(dir, 'contenido.json'),
      JSON.stringify({ ...json, mensajeWhatsapp: 'Hola, quiero cotizar un evento.' }),
    )
    expect(await sinAviso()).toEqual([expect.stringMatching(/mensajeWhatsapp sin \{fecha\}/)])
    const sinMensaje = { ...json }
    delete sinMensaje.mensajeWhatsapp
    // Sin plantilla se usa la de por defecto, que ya lleva la fecha.
    await writeFile(path.join(dir, 'contenido.json'), JSON.stringify(sinMensaje))
    expect(await sinAviso()).toEqual([])
  })

  it('salón inexistente, foto rota o sin WhatsApp: rechaza sin escribir', async () => {
    const dir = await carpeta()
    await writeFile(path.join(dir, 'fotos', 'uno.jpg'), 'no es imagen')
    await expect(landingLoad(sys, { dir, modo: 'apply', filesDir: files })).rejects.toThrow(
      /uno\.jpg/,
    )
    expect(await prisma.landing.count()).toBe(0)
    await prisma.company.update({ where: { id: 1 }, data: { phone: null } })
    const dir2 = await carpeta()
    await expect(landingLoad(sys, { dir: dir2, modo: 'apply', filesDir: files })).rejects.toThrow(
      /WhatsApp/i,
    )
    await prisma.venue.updateMany({ data: { archivedAt: new Date() } })
    await expect(landingLoad(sys, { dir: dir2, modo: 'dry-run', filesDir: files })).rejects.toThrow(
      /Salón Jardín/,
    )
  })
})
