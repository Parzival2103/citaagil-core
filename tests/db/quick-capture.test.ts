import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { settingsService } from '@/modules/settings/service'
import { quickCapture } from '@/usecases/quick-capture'
import { truncateAll } from '../helpers/db'

describe('quickCapture', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('crea cliente nuevo + evento DRAFT con un solo salón (autocompletado)', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único salón' } })
    await prisma.user.create({
      data: {
        id: 's1',
        name: 'Vendedor',
        email: 's1@x.test',
        role: 'SELLER',
        defaultCommissionBps: 800,
      },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const result = await quickCapture(seller, {
      newCustomer: { name: 'Luis Ortega', phone: '6641112233' },
      interestDate: '2030-11-21',
    })
    expect(result).toMatchObject({ kind: 'created' })
    if (result.kind !== 'created') throw new Error('se esperaba created')
    const event = await prisma.event.findUniqueOrThrow({ where: { id: result.eventId } })
    expect(event.venueId).toBe(venue.id)
    expect(event.status).toBe('DRAFT')
    expect(event.commissionRateBps).toBe(800)
    expect(event.eventDate).toBe('2030-11-21')
  })

  it('guarda el teléfono en 10 dígitos y avisa del duplicado escrito con 01', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único salón' } })
    await prisma.user.create({
      data: {
        id: 's1',
        name: 'Vendedor',
        email: 's1@x.test',
        role: 'SELLER',
        defaultCommissionBps: 800,
      },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const first = await quickCapture(seller, {
      newCustomer: { name: 'Luis Ortega', phone: '+52 (664) 111-2233' },
      interestDate: '2030-11-21',
    })
    if (first.kind !== 'created') throw new Error('se esperaba created')
    const customer = await prisma.customer.findUniqueOrThrow({ where: { id: first.customerId } })
    expect(customer.phone).toBe('6641112233')
    const again = await quickCapture(seller, {
      newCustomer: { name: 'Luis O.', phone: '01 664 111 2233' },
      interestDate: '2030-11-22',
    })
    expect(again).toMatchObject({ kind: 'duplicate' })
  })

  it('con 2+ salones exige elegir uno', async () => {
    const v1 = await prisma.venue.create({ data: { name: 'A' } })
    await prisma.venue.create({ data: { name: 'B' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: 'ALL',
    }
    await expect(
      quickCapture(seller, {
        newCustomer: { name: 'XX', phone: '6640000001' },
        interestDate: '2030-11-21',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'venueId' })
    const ok = await quickCapture(seller, {
      newCustomer: { name: 'XX', phone: '6640000001' },
      venueId: v1.id,
      interestDate: '2030-11-21',
    })
    expect(ok).toMatchObject({ kind: 'created' })
  })

  it('teléfono duplicado avisa antes de crear cliente o evento', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quickCapture(seller, {
      newCustomer: { name: 'Primero', phone: '6645556677' },
      interestDate: '2030-11-21',
    })
    const warned = await quickCapture(seller, {
      newCustomer: { name: 'Segundo', phone: '6645556677' },
      interestDate: '2030-11-22',
    })
    expect(warned).toMatchObject({ kind: 'duplicate' })
    expect(await prisma.event.count()).toBe(1)

    const confirmed = await quickCapture(seller, {
      newCustomer: { name: 'Segundo', phone: '6645556677' },
      interestDate: '2030-11-22',
      confirmDuplicate: true,
    })
    expect(confirmed).toMatchObject({ kind: 'created' })
    expect(await prisma.customer.count()).toBe(2)
    expect(await prisma.event.count()).toBe(2)
  })

  it('enlaza un cliente existente sin crear uno nuevo', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const customer = await prisma.customer.create({
      data: { name: 'Existente', phone: '6649990000' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    const result = await quickCapture(seller, {
      customerId: customer.id,
      interestDate: '2030-12-01',
    })
    expect(result).toMatchObject({ kind: 'created', customerId: customer.id })
    expect(await prisma.customer.count()).toBe(1)
  })

  it('teléfono repetido: elegir un cliente de las coincidencias enlaza el evento sin crear otro (huecos 1 y 2)', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await quickCapture(seller, {
      newCustomer: { name: 'Ana Ruiz', phone: '6645551234' },
      interestDate: '2030-11-21',
    })
    const warned = await quickCapture(seller, {
      newCustomer: { name: 'Ana R.', phone: '6645551234' },
      interestDate: '2030-11-28',
    })
    if (warned.kind !== 'duplicate') throw new Error('se esperaba el aviso de duplicado')
    const chosen = warned.matches[0]!
    const result = await quickCapture(seller, { customerId: chosen.id, interestDate: '2030-11-28' })
    if (result.kind !== 'created') throw new Error('se esperaba created')
    expect(result.customerId).toBe(chosen.id)
    expect(await prisma.customer.count()).toBe(1)
    const event = await prisma.event.findUniqueOrThrow({ where: { id: result.eventId } })
    expect(event.customerId).toBe(chosen.id)
    expect(event.eventDate).toBe('2030-11-28')
  })

  it('un salón archivado o inexistente no recibe borradores', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Viejo', archivedAt: new Date() } })
    await prisma.venue.create({ data: { name: 'Activo' } })
    await prisma.user.create({ data: { id: 'o', name: 'Dueña', email: 'o@x.test', role: 'OWNER' } })
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'Dueña' },
      venueIds: 'ALL',
    }
    const input = {
      newCustomer: { name: 'Ana Ruiz', phone: '6649998877' },
      interestDate: '2030-05-10',
    }
    await expect(quickCapture(owner, { ...input, venueId: venue.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    await expect(quickCapture(owner, { ...input, venueId: 'no-existe' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    expect(await prisma.event.count()).toBe(0)
  })

  it('un día pasado se rechaza antes de crear nada; hoy sí se acepta (Hallazgo 22)', async () => {
    const venue = await prisma.venue.create({ data: { name: 'Único' } })
    await prisma.user.create({
      data: { id: 's1', name: 'Vendedor', email: 's1@x.test', role: 'SELLER' },
    })
    const seller: Ctx = {
      actor: { kind: 'user', id: 's1', role: 'SELLER', name: 'Vendedor' },
      venueIds: [venue.id],
    }
    await expect(
      quickCapture(seller, {
        newCustomer: { name: 'Ana Ruiz', phone: '6645551234' },
        interestDate: '2020-01-01',
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'date',
      message: 'Elige hoy o un día posterior',
    })
    expect(await prisma.event.count()).toBe(0)
    expect(await prisma.customer.count()).toBe(0)

    const today = instantToLocal(new Date(), 'America/Tijuana').date
    const ok = await quickCapture(seller, {
      newCustomer: { name: 'Ana Ruiz', phone: '6645551234' },
      interestDate: today,
    })
    expect(ok).toMatchObject({ kind: 'created' })
  })
})
