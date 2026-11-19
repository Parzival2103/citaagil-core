import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import {
  MESSAGE_TEMPLATE_DEFAULTS,
  TEMPLATE_KEYS,
  type TemplateKey,
} from '@/modules/notifications/domain/templates'
import { resetScheduling } from '../helpers/scheduling-seed'

/** Textos de fábrica de V5 (los que siembra `v5_appointments_messages`). */
const V5_BODIES: Record<TemplateKey, string> = {
  'appointment.created':
    'Nueva cita: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}) el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}. Atiende {{vendedor.nombre}}.',
  'appointment.h1':
    'En 1 hora: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.',
  'appointment.m30':
    'En 30 minutos: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.',
  'appointment.start':
    'Es la hora: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}), {{salon.nombre}}.',
  'appointment.rescheduled':
    'Cita reprogramada: {{cita.tipo}} con {{cliente.nombre}}, ahora el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}.',
}

function migrationStatements(): string[] {
  const dir = fs
    .readdirSync(path.resolve('prisma/migrations'))
    .find((n) => n.endsWith('_avisos_formato'))
  if (!dir) throw new Error('falta la migración avisos_formato')
  const sql = fs.readFileSync(path.resolve('prisma/migrations', dir, 'migration.sql'), 'utf8')
  return sql.match(/UPDATE[\s\S]*?;/g) ?? []
}

async function runMigration() {
  for (const statement of migrationStatements()) await prisma.$executeRawUnsafe(statement)
}

const bodyOf = async (key: TemplateKey) =>
  (await prisma.messageTemplate.findUniqueOrThrow({ where: { key } })).body

describe('migración avisos_formato', () => {
  beforeEach(resetScheduling)

  it('trae un UPDATE por plantilla', () => {
    expect(migrationStatements()).toHaveLength(TEMPLATE_KEYS.length)
  })

  it('el cuerpo de fábrica de V5 pasa al formato nuevo', async () => {
    for (const key of TEMPLATE_KEYS) {
      await prisma.messageTemplate.update({ where: { key }, data: { body: V5_BODIES[key] } })
    }
    await runMigration()
    for (const key of TEMPLATE_KEYS) expect(await bodyOf(key)).toBe(MESSAGE_TEMPLATE_DEFAULTS[key])
  })

  it('un cuerpo editado se conserva, también su estado y destinatarios', async () => {
    for (const key of TEMPLATE_KEYS) {
      await prisma.messageTemplate.update({ where: { key }, data: { body: V5_BODIES[key] } })
    }
    await prisma.messageTemplate.update({
      where: { key: 'appointment.created' },
      data: { body: 'Hola, tienes una cita nueva.', enabled: false, recipients: 'BOTH' },
    })
    // Un texto casi igual al de fábrica (un punto de menos) también es una edición.
    await prisma.messageTemplate.update({
      where: { key: 'appointment.h1' },
      data: { body: V5_BODIES['appointment.h1'].slice(0, -1) },
    })
    await runMigration()
    expect(
      await prisma.messageTemplate.findUniqueOrThrow({ where: { key: 'appointment.created' } }),
    ).toMatchObject({ body: 'Hola, tienes una cita nueva.', enabled: false, recipients: 'BOTH' })
    expect(await bodyOf('appointment.h1')).toBe(V5_BODIES['appointment.h1'].slice(0, -1))
    for (const key of [
      'appointment.m30',
      'appointment.start',
      'appointment.rescheduled',
    ] as const) {
      expect(await bodyOf(key)).toBe(MESSAGE_TEMPLATE_DEFAULTS[key])
    }
  })

  it('sobre una base que ya trae el texto nuevo no cambia nada y repetirla es inocuo', async () => {
    await runMigration()
    await runMigration()
    for (const key of TEMPLATE_KEYS) expect(await bodyOf(key)).toBe(MESSAGE_TEMPLATE_DEFAULTS[key])
  })
})
