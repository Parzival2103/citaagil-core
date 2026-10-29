import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { authAccess } from '@/modules/auth-access/service'
import { updateMessageTemplate } from '@/usecases/update-message-template'
import { adminOf, owner, resetScheduling } from '../helpers/scheduling-seed'

const input = {
  key: 'appointment.h1' as const,
  body: 'Recordatorio: {{cliente.nombre}} a las {{cita.hora}}.',
  recipients: 'BOTH' as const,
  enabled: false,
}

describe('plantillas de WhatsApp y teléfono del usuario (solo P)', () => {
  beforeEach(resetScheduling)

  it('P edita texto, destinatarios y habilitada; queda auditado con antes y después', async () => {
    await updateMessageTemplate(owner, input)
    const row = await prisma.messageTemplate.findUniqueOrThrow({ where: { key: 'appointment.h1' } })
    expect(row).toMatchObject({ body: input.body, recipients: 'BOTH', enabled: false })
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { entity: 'MessageTemplate', entityId: row.id },
    })
    expect(log.action).toBe('template.update')
    expect(log.before).toMatchObject({ enabled: true, recipients: 'STAFF' })
    expect(log.after).toEqual({ body: input.body, recipients: 'BOTH', enabled: false })
  })

  it('A no edita; variable desconocida → VALIDATION en body', async () => {
    await expect(updateMessageTemplate(adminOf('v1'), input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(
      updateMessageTemplate(owner, { ...input, body: 'Hola {{cliente.rfc}}' }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'body',
      message: 'Variable desconocida: {{cliente.rfc}}',
    })
  })

  it('clave o destinatarios desconocidos → VALIDATION; no se edita otra plantilla', async () => {
    const before = await prisma.messageTemplate.findMany({ orderBy: { key: 'asc' } })
    await expect(
      updateMessageTemplate(owner, { ...input, key: 'appointment.x' as typeof input.key }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(
      updateMessageTemplate(owner, { ...input, recipients: 'ALL' as typeof input.recipients }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await prisma.messageTemplate.findMany({ orderBy: { key: 'asc' } })).toEqual(before)
  })

  it('marcador mal formado ({{cliente nombre}}, {{cita.hora}, {{}}) → VALIDATION en body y no se guarda', async () => {
    const seeded = await prisma.messageTemplate.findUniqueOrThrow({
      where: { key: 'appointment.h1' },
    })
    for (const body of ['Hola {{cliente nombre}}', 'A las {{cita.hora}', 'Hola {{}}', 'Hola }}']) {
      await expect(updateMessageTemplate(owner, { ...input, body })).rejects.toMatchObject({
        code: 'VALIDATION',
        field: 'body',
      })
    }
    const row = await prisma.messageTemplate.findUniqueOrThrow({ where: { key: 'appointment.h1' } })
    expect(row).toEqual(seeded)
    expect(await prisma.auditLog.count({ where: { action: 'template.update' } })).toBe(0)
  })

  it('P registra o borra el teléfono de un usuario; A no; formato a 10 dígitos', async () => {
    await authAccess.setPhone(owner, { userId: 'u-seller', phone: '6645550101' })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'u-seller' } })).phone).toBe(
      '6645550101',
    )
    await authAccess.setPhone(owner, { userId: 'u-seller', phone: '' })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'u-seller' } })).phone).toBeNull()
    await expect(
      authAccess.setPhone(adminOf('v1'), { userId: 'u-seller', phone: '6645550101' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await authAccess.setPhone(owner, { userId: 'u-seller', phone: '+52 (664) 555-0101' })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'u-seller' } })).phone).toBe(
      '6645550101',
    )
    await expect(
      authAccess.setPhone(owner, { userId: 'u-seller', phone: '+1 664 555 0101' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'phone' })
    await expect(
      authAccess.setPhone(owner, { userId: 'u-seller', phone: '123' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })
})
