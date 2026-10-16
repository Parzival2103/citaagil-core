import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { lockEvent } from '@/modules/events/lock'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'
import { createBarrier } from '../helpers/sync'

describe('withTx (§5.4)', () => {
  beforeEach(resetScheduling)

  it('la conexión de la app trae statement_timeout 15 s e idle_in_transaction 10 s', async () => {
    const [st] = await prisma.$queryRaw<{ statement_timeout: string }[]>`SHOW statement_timeout`
    const [idle] = await prisma.$queryRaw<{ idle_in_transaction_session_timeout: string }[]>`
      SHOW idle_in_transaction_session_timeout`
    expect(st?.statement_timeout).toBe('15s')
    expect(idle?.idle_in_transaction_session_timeout).toBe('10s')
  })

  it('un deadlock real (40P01) se reintenta y las dos transacciones terminan', async () => {
    const venue = await seedVenue()
    const a = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    const b = await seedEvent(venue.id, { eventDate: '2030-03-17' })
    const aLocked = createBarrier()
    const bLocked = createBarrier()
    let runs1 = 0
    let runs2 = 0
    // Cada una toma su primera fila y espera a que la otra tome la suya; después piden la ajena.
    // PostgreSQL aborta a una con 40P01 (deadlock_timeout = 1 s); su reintento ya no espera barrera.
    const t1 = withTx(async (tx) => {
      runs1 += 1
      await lockEvent(tx, a.id)
      if (runs1 === 1) {
        aLocked.release()
        await bLocked.arrive()
      }
      await lockEvent(tx, b.id)
      await tx.event.update({ where: { id: a.id }, data: { notes: 't1' } })
    })
    const t2 = withTx(async (tx) => {
      runs2 += 1
      await lockEvent(tx, b.id)
      if (runs2 === 1) {
        bLocked.release()
        await aLocked.arrive()
      }
      await lockEvent(tx, a.id)
      await tx.event.update({ where: { id: b.id }, data: { notes: 't2' } })
    })
    await Promise.all([t1, t2])
    expect(runs1 + runs2).toBe(3)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: a.id } })).notes).toBe('t1')
    expect((await prisma.event.findUniqueOrThrow({ where: { id: b.id } })).notes).toBe('t2')
  })

  it('un conflicto de negocio no se reintenta', async () => {
    let runs = 0
    await expect(
      withTx(async () => {
        runs += 1
        throw Object.assign(new Error('choque'), { code: '23P01' })
      }),
    ).rejects.toThrow('choque')
    expect(runs).toBe(1)
  })

  it('agota 2 reintentos y propaga el último error', async () => {
    let runs = 0
    await expect(
      withTx(async () => {
        runs += 1
        throw Object.assign(new Error('deadlock'), { code: '40P01' })
      }),
    ).rejects.toThrow('deadlock')
    expect(runs).toBe(3)
  })
})
