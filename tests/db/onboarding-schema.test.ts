import fs from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { settingsService } from '@/modules/settings/service'
import { truncateAll } from '../helpers/db'

function backfillStatements(): string[] {
  const dir = fs
    .readdirSync(path.resolve('prisma/migrations'))
    .find((n) => n.endsWith('_v8_onboarding_marks'))
  if (!dir) throw new Error('falta la migración v8_onboarding_marks')
  const sql = fs.readFileSync(path.resolve('prisma/migrations', dir, 'migration.sql'), 'utf8')
  return sql.match(/UPDATE[\s\S]*?;/g) ?? []
}

async function runBackfill() {
  for (const statement of backfillStatements()) await prisma.$executeRawUnsafe(statement)
}

describe('marcas de onboarding', () => {
  beforeEach(async () => {
    await truncateAll()
    await settingsService.ensureDefaults()
  })

  it('nacen nulas', async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: 1 } })
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(company.onboardingConfirmedAt).toBeNull()
    expect(settings.policiesConfirmedAt).toBeNull()
  })

  it('el relleno marca las dos donde hay un salón activo', async () => {
    await prisma.venue.create({ data: { name: 'Salón en uso' } })
    await runBackfill()
    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).onboardingConfirmedAt,
    ).not.toBeNull()
    expect(
      (await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).policiesConfirmedAt,
    ).not.toBeNull()
  })

  it('el relleno no marca sin salón ni con solo salones archivados', async () => {
    await runBackfill()
    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).onboardingConfirmedAt,
    ).toBeNull()
    await prisma.venue.create({ data: { name: 'Archivado', archivedAt: new Date() } })
    await runBackfill()
    expect(
      (await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).onboardingConfirmedAt,
    ).toBeNull()
    expect(
      (await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })).policiesConfirmedAt,
    ).toBeNull()
  })
})
