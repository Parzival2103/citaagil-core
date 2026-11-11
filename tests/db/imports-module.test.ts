import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { importsQueries } from '@/modules/imports/queries'
import { importsService } from '@/modules/imports/service'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'
import { withPgClient } from '../helpers/db'

const rec = (sourceKey: string, targetId: string, entity: 'event' | 'customer' = 'event') => ({
  sourceSystem: 'prueba',
  entity,
  sourceKey,
  targetId,
  runId: 'run-1',
  contentHash: 'h1',
})

describe('módulo imports', () => {
  beforeEach(resetScheduling)

  it('guarda y lee claves por sistema', async () => {
    await withTx((tx) => importsService.record(tx, rec('E1', 'id-1')))
    const prev = await importsQueries.previous(prisma, 'prueba')
    expect(prev.get('event|E1')).toEqual({ targetId: 'id-1', contentHash: 'h1' })
    expect((await importsQueries.previous(prisma, 'otro')).size).toBe(0)
  })

  it('cuenta lo importado por sistema', async () => {
    await withTx(async (tx) => {
      await importsService.record(tx, rec('E1', 'id-1'))
      await importsService.record(tx, rec('C1', 'id-2', 'customer'))
      await importsService.record(tx, { ...rec('E1', 'id-3'), sourceSystem: 'otro' })
    })
    expect(await importsQueries.countBySystem(prisma, 'prueba')).toBe(2)
    expect(await importsQueries.countBySystem(prisma, 'otro')).toBe(1)
    expect(await importsQueries.countBySystem(prisma, 'nadie')).toBe(0)
  })

  it('una clave repetida del mismo sistema y entidad choca', async () => {
    await withTx((tx) => importsService.record(tx, rec('E1', 'id-1')))
    await expect(withTx((tx) => importsService.record(tx, rec('E1', 'id-2')))).rejects.toThrow()
  })

  it('cuenta como capturado a mano lo que no está en import_records', async () => {
    const venue = await seedVenue()
    const manual = await seedEvent(venue.id)
    const importado = await seedEvent(venue.id)
    await withTx((tx) => importsService.record(tx, rec('E9', importado.id)))
    expect(await importsQueries.countManual(prisma)).toEqual({
      events: 1,
      payments: 0,
      expenses: 0,
    })
    expect(manual.id).not.toBe(importado.id)
  })

  it('import_records no se borra ni se edita', async () => {
    await withTx((tx) => importsService.record(tx, rec('E1', 'id-1')))
    await withPgClient(async (c) => {
      await expect(c.query(`DELETE FROM import_records`)).rejects.toThrow(/import_records/)
      await expect(c.query(`UPDATE import_records SET target_id = 'x'`)).rejects.toThrow(
        /import_records/,
      )
    })
  })
})
