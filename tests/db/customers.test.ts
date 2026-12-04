import { beforeEach, describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { customersQueries } from '@/modules/customers/queries'
import { customersService } from '@/modules/customers/service'
import { truncateAll } from '../helpers/db'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const seller: Ctx = { actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' }, venueIds: [] }

describe('customers', () => {
  beforeEach(truncateAll)

  it('P/A/V crean; teléfono duplicado avisa sin crear hasta confirmar', async () => {
    const first = await customersService.create(seller, { name: 'Juan Pérez', phone: '6641234567' })
    expect(first).toMatchObject({ kind: 'created' })

    const warned = await customersService.create(seller, { name: 'Juan P.', phone: '6641234567' })
    expect(warned).toMatchObject({ kind: 'duplicate' })
    if (warned.kind !== 'duplicate') throw new Error('se esperaba duplicate')
    expect(warned.matches).toHaveLength(1)
    expect(await customersQueries.search(owner, '664')).toHaveLength(1)

    const confirmed = await customersService.create(
      seller,
      { name: 'Juan P.', phone: '6641234567' },
      { confirmDuplicate: true },
    )
    expect(confirmed).toMatchObject({ kind: 'created' })
    expect(await customersQueries.search(owner, '664')).toHaveLength(2)
  })

  it('el teléfono se guarda en 10 dígitos desde +52, 01, 521 o la máscara; +1 se rechaza', async () => {
    const written = ['+52 664 123 4567', '(664) 123-4568', '01 664 123 4569', '5216641234560']
    for (const [i, raw] of written.entries()) {
      const r = await customersService.create(owner, { name: `Cliente ${i}`, phone: raw })
      expect(r).toMatchObject({ kind: 'created' })
    }
    const stored = (await customersQueries.search(owner, '664123')).map((c) => c.phone).sort()
    expect(stored).toEqual(['6641234560', '6641234567', '6641234568', '6641234569'])

    // El mismo número escrito de otra forma se detecta como duplicado.
    const dup = await customersService.create(owner, { name: 'Otra', phone: '+52 (664) 123 4567' })
    expect(dup).toMatchObject({ kind: 'duplicate' })

    await expect(
      customersService.create(owner, { name: 'Gringo', phone: '+1 664 123 4567' }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'phone',
      message: 'Teléfono a 10 dígitos',
    })
  })

  it('buscar por nombre o teléfono; archivar solo P/A', async () => {
    await customersService.create(owner, { name: 'María López', phone: '6645551234' })
    expect(await customersQueries.search(owner, 'maría')).toHaveLength(1)
    expect(await customersQueries.search(owner, '5551234')).toHaveLength(1)
    expect(await customersQueries.search(owner, 'nadie')).toHaveLength(0)

    const created = await customersService.create(owner, {
      name: 'Pedro Ruiz',
      phone: '6640001111',
    })
    if (created.kind !== 'created') throw new Error('se esperaba created')
    await expect(customersService.archive(seller, created.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await customersService.archive(owner, created.id)
    expect(await customersQueries.search(owner, 'Pedro')).toHaveLength(0)
  })

  it('el vendedor no edita los datos ni la etapa', async () => {
    const created = await customersService.create(seller, { name: 'Ana Ruiz', phone: '6649998888' })
    if (created.kind !== 'created') throw new Error('se esperaba created')
    await expect(
      customersService.update(seller, created.id, {
        name: 'Otro nombre',
        phone: '6649998888',
        pipelineStage: 'GANADO',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const { customer } = await customersQueries.getWithEventsInScope(owner, created.id)
    expect(customer.name).toBe('Ana Ruiz')
    expect(customer.pipelineStage).toBe('CONTACTADO')
  })

  it('editar actualiza etapa comercial manualmente', async () => {
    const created = await customersService.create(owner, { name: 'Ana Ruiz', phone: '6649998888' })
    if (created.kind !== 'created') throw new Error('se esperaba created')
    const result = await customersService.update(owner, created.id, {
      name: 'Ana Ruiz',
      phone: '6649998888',
      pipelineStage: 'GANADO',
    })
    expect(result).toMatchObject({ kind: 'updated' })
    const { customer } = await customersQueries.getWithEventsInScope(owner, created.id)
    expect(customer.pipelineStage).toBe('GANADO')
  })

  it('editar el teléfono a uno ajeno avisa; no avisa si es el mismo propio', async () => {
    const a = await customersService.create(owner, { name: 'Cliente A', phone: '6641111111' })
    const b = await customersService.create(owner, { name: 'Cliente B', phone: '6642222222' })
    if (a.kind !== 'created' || b.kind !== 'created') throw new Error('se esperaba created')

    // Guardar sin cambiar el teléfono no debe avisar duplicado contra sí mismo.
    const same = await customersService.update(owner, a.id, {
      name: 'Cliente A editado',
      phone: '6641111111',
      pipelineStage: 'CONTACTADO',
    })
    expect(same).toMatchObject({ kind: 'updated' })

    // Cambiar el teléfono de A al de B sí avisa, y no se aplica hasta confirmar.
    const warned = await customersService.update(owner, a.id, {
      name: 'Cliente A editado',
      phone: '6642222222',
      pipelineStage: 'CONTACTADO',
    })
    expect(warned).toMatchObject({ kind: 'duplicate' })
    expect((await customersQueries.getWithEventsInScope(owner, a.id)).customer.phone).toBe(
      '6641111111',
    )

    const confirmed = await customersService.update(
      owner,
      a.id,
      { name: 'Cliente A editado', phone: '6642222222', pipelineStage: 'CONTACTADO' },
      { confirmDuplicate: true },
    )
    expect(confirmed).toMatchObject({ kind: 'updated' })
    expect((await customersQueries.getWithEventsInScope(owner, a.id)).customer.phone).toBe(
      '6642222222',
    )
  })

  it('rechaza teléfono con formato inválido', async () => {
    await expect(customersService.create(owner, { name: 'X', phone: '123' })).rejects.toMatchObject(
      { code: 'VALIDATION', field: 'phone' },
    )
  })
})
