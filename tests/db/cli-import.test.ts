import { beforeEach, describe, expect, it } from 'vitest'
import { importCommand } from '@/cli/commands/import'
import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { fixtureImport } from '../helpers/import-fixture'
import { resetScheduling, seedVenue, TZ } from '../helpers/scheduling-seed'

describe('cli import', () => {
  beforeEach(async () => {
    await resetScheduling()
    await prisma.company.update({
      where: { id: 1 },
      data: { onboardingConfirmedAt: new Date(), timeZone: TZ },
    })
    await seedVenue({ name: 'Salón Jardín' })
  })

  it('check no toca la base y devuelve 3 por los rechazos internos', async () => {
    const dir = await fixtureImport(instantToLocal(new Date(), TZ).date)
    const out: string[] = []
    const code = await importCommand(['check', '--dir', dir, '--json'], (s) => out.push(s))
    expect(code).toBe(3)
    const r = JSON.parse(out[0]!)
    expect(r.modo).toBe('check')
    expect(r.incidencias.some((i: { clave: string }) => i.clave === 'A-HUERF')).toBe(true)
    expect(await prisma.auditLog.count()).toBe(0)
  })

  it('run exige --operator y uno de --dry-run / --apply', async () => {
    const dir = await fixtureImport(instantToLocal(new Date(), TZ).date)
    expect(await importCommand(['run', '--dir', dir, '--apply'], () => {})).toBe(1)
    expect(await importCommand(['run', '--dir', dir, '--operator', 'ana'], () => {})).toBe(1)
    expect(
      await importCommand(
        ['run', '--dir', dir, '--operator', 'ana', '--dry-run', '--apply'],
        () => {},
      ),
    ).toBe(1)
  })

  it('run --apply carga y --dry-run después dice ya importado', async () => {
    const dir = await fixtureImport(instantToLocal(new Date(), TZ).date)
    expect(
      await importCommand(['run', '--dir', dir, '--operator', 'ana', '--apply'], () => {}),
    ).toBe(3)
    const out: string[] = []
    await importCommand(['run', '--dir', dir, '--operator', 'ana', '--dry-run', '--json'], (s) =>
      out.push(s),
    )
    expect(JSON.parse(out[0]!).conteos.eventos.yaImportadas).toBe(5)
  })

  it('un encabezado desconocido sale con 1 y el motivo', async () => {
    const dir = await fixtureImport(instantToLocal(new Date(), TZ).date)
    const { writeFile } = await import('node:fs/promises')
    await writeFile(`${dir}/gastos.csv`, 'clave,importe,categoria,fecha,concepto,color\n')
    const out: string[] = []
    expect(await importCommand(['check', '--dir', dir], (s) => out.push(s))).toBe(1)
    expect(out.join('\n')).toContain('color')
  })
})
