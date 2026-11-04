import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { createOwner } from '@/cli/commands/create-owner'
import { smoke } from '@/cli/commands/smoke'
import { check } from '@/cli/commands/check'
import { truncateAll } from '../helpers/db'
import { seedPaidReceipt } from '../helpers/documents-seed'
import { resetScheduling } from '../helpers/scheduling-seed'

describe('cli smoke y check', () => {
  beforeEach(truncateAll)
  it('smoke falla sin empresa y pasa con Propietario', async () => {
    expect((await smoke()).ok).toBe(false)
    await createOwner({
      email: 'p@test.local',
      name: 'P',
      password: 'ContraseñaLarga123',
      operator: 't',
    })
    expect(await smoke()).toEqual({ ok: true, problems: [] })
  })
  it('check cuenta documentos FAILED/MISSING', async () => {
    await resetScheduling()
    expect((await check()).ok).toBe(true)
    const { doc } = await seedPaidReceipt()
    await prisma.issuedDocument.update({ where: { id: doc.id }, data: { renderStatus: 'MISSING' } })
    const r = await check()
    expect(r.counts.documentsBad).toBe(1)
    expect(r.problems).toEqual(['1 documento en FAILED o MISSING'])
  })
})
