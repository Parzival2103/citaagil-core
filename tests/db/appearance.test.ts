import { access, readFile, rm } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { appearanceService, assertModule } from '@/modules/appearance/service'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

const incomingLogo = path.join(env.FILES_DIR, 'brand', '.incoming-logo.png')
const publishedLogo = path.join(env.FILES_DIR, 'brand', 'logo.png')

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v'] }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: ['v'] }

describe('appearance', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })
  it('admin y vendedor no mutan la marca', async () => {
    await expect(appearanceService.update(admin, { name: 'X' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      appearanceService.update(seller, { primaryColor: '#0B5FFF' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(appearanceService.setModules(admin, { commissions: false })).rejects.toMatchObject(
      { code: 'FORBIDDEN' },
    )
  })
  it('no guarda #F5F5F5', async () => {
    await expect(
      appearanceService.update(owner, { primaryColor: '#F5F5F5' }),
    ).rejects.toMatchObject({
      code: 'CONTRAST_UNSAFE',
    })
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).primaryColor).toBe(
      '#1F4D3A',
    )
  })
  it('guarda un azul legible y restablecer vuelve al sello', async () => {
    await appearanceService.update(owner, {
      name: 'Jardines del Valle',
      primaryColor: '#0B5FFF',
      menuScheme: 'DARK',
    })
    const row = await appearanceQueries.getAppearance()
    expect(row.name).toBe('Jardines del Valle')
    expect(row.primaryColor).toBe('#0B5FFF')
    expect(row.menuScheme).toBe('DARK')
    await appearanceService.reset(owner)
    const back = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(back.primaryColor).toBe('#1F4D3A')
    expect(back.menuScheme).toBe('LIGHT')
    expect(back.name).toBe('Jardines del Valle')
  })
  it('guarda marca y módulos en una sola confirmación', async () => {
    await rm(publishedLogo, { force: true })
    await rm(incomingLogo, { force: true })
    await appearanceService.save(
      owner,
      { name: 'Norte', primaryColor: '#0B5FFF', menuScheme: 'DARK' },
      { documents: false },
      { type: 'image/png', size: 4, bytes: Buffer.from('logo') },
    )
    const row = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(row.name).toBe('Norte')
    expect(row.primaryColor).toBe('#0B5FFF')
    expect(row.menuScheme).toBe('DARK')
    expect(row.logoPath).toBe('brand/logo.png')
    expect((await readFile(publishedLogo)).toString()).toBe('logo')
    await expect(access(incomingLogo)).rejects.toThrow()
    const mods = await appearanceQueries.getModules(owner)
    expect(mods.documents).toBe(false)
    expect(mods.commissions).toBe(true)
    await rm(publishedLogo, { force: true })
  })
  it('un color ilegible no cambia marca, módulos ni el archivo', async () => {
    await rm(publishedLogo, { force: true })
    await rm(incomingLogo, { force: true })
    await appearanceService.setModules(owner, { commissions: false })
    await expect(
      appearanceService.save(
        owner,
        { name: 'Otra', primaryColor: '#F5F5F5', menuScheme: 'LIGHT' },
        { documents: false },
        { type: 'image/png', size: 3, bytes: new Uint8Array([1, 2, 3]) },
      ),
    ).rejects.toMatchObject({ code: 'CONTRAST_UNSAFE' })
    const row = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(row.name).toBe('Mi empresa')
    expect(row.primaryColor).toBe('#1F4D3A')
    expect(row.logoPath).toBeNull()
    await expect(access(incomingLogo)).rejects.toThrow()
    await expect(access(publishedLogo)).rejects.toThrow()
    const mods = await appearanceQueries.getModules(owner)
    expect(mods.commissions).toBe(false)
    expect(mods.documents).toBe(true)
  })
  it('quien no es propietario no escribe el logo', async () => {
    await rm(incomingLogo, { force: true })
    await expect(
      appearanceService.save(
        admin,
        { name: 'X' },
        { documents: false },
        { type: 'image/png', size: 3, bytes: new Uint8Array([1, 2, 3]) },
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const row = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    expect(row.name).toBe('Mi empresa')
    expect(row.logoPath).toBeNull()
    await expect(access(incomingLogo)).rejects.toThrow()
    const mods = await appearanceQueries.getModules(owner)
    expect(mods.documents).toBe(true)
  })
  it('preview autoriza igual que las demás mutaciones: A/V reciben Forbidden', async () => {
    await expect(
      appearanceService.preview(admin, { primaryColor: '#0B5FFF', menuScheme: 'LIGHT' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      appearanceService.preview(seller, { primaryColor: '#0B5FFF', menuScheme: 'LIGHT' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      appearanceService.preview(owner, { primaryColor: '#0B5FFF', menuScheme: 'LIGHT' }),
    ).resolves.toBeUndefined()
  })
  it('preview rechaza un color ilegible sin tocar la base', async () => {
    await expect(
      appearanceService.preview(owner, { primaryColor: '#F5F5F5', menuScheme: 'LIGHT' }),
    ).rejects.toMatchObject({ code: 'CONTRAST_UNSAFE' })
  })
  it('apagar comisiones se lee y assertModule rechaza', async () => {
    await appearanceService.setModules(owner, { commissions: false })
    const mods = await appearanceQueries.getModules(seller)
    expect(mods.commissions).toBe(false)
    expect(mods.expenses).toBe(true)
    expect(() => assertModule(mods, 'commissions')).toThrow(/apagado/i)
  })
})
