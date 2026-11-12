import { describe, expect, it } from 'vitest'
import { createSemaphore, createUserRateLimit, ipKey } from '@/lib/limits'

function diferido() {
  let resolve!: () => void
  let reject!: (e: Error) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}
const tic = () => new Promise((r) => setTimeout(r, 0))

describe('createSemaphore', () => {
  it('con n = 2, la tercera tarea no empieza hasta que termina una', async () => {
    const sem = createSemaphore(2)
    const empezadas: number[] = []
    const d = [diferido(), diferido(), diferido()]
    const corridas = d.map((x, i) =>
      sem.run(async () => {
        empezadas.push(i)
        await x.promise
        return i
      }),
    )
    await tic()
    expect(empezadas).toEqual([0, 1])
    d[1]!.resolve()
    expect(await corridas[1]).toBe(1)
    await tic()
    expect(empezadas).toEqual([0, 1, 2])
    d[0]!.resolve()
    d[2]!.resolve()
    expect(await Promise.all(corridas)).toEqual([0, 1, 2])
  })

  it('los que esperan entran en orden', async () => {
    const sem = createSemaphore(1)
    const orden: number[] = []
    await Promise.all(
      [0, 1, 2, 3].map((i) =>
        sem.run(async () => {
          orden.push(i)
          await tic()
        }),
      ),
    )
    expect(orden).toEqual([0, 1, 2, 3])
  })

  it('un error en una tarea libera el lugar', async () => {
    const sem = createSemaphore(1)
    await expect(
      sem.run(async () => {
        throw new Error('falla')
      }),
    ).rejects.toThrow('falla')
    expect(await sem.run(async () => 'sigue')).toBe('sigue')
  })
})

describe('createUserRateLimit', () => {
  function reloj() {
    let t = 5_000_000
    return { now: () => t, avanza: (ms: number) => void (t += ms) }
  }

  it('permite 20 en 10 min, rechaza la 21.ª con retryAfterSec y vuelve a permitir al vencer', () => {
    const r = reloj()
    const lim = createUserRateLimit({ max: 20, windowMs: 10 * 60_000, now: r.now })
    for (let i = 0; i < 20; i++) {
      expect(lim.hit('u1')).toEqual({ ok: true })
      r.avanza(1_000)
    }
    const no = lim.hit('u1')
    expect(no.ok).toBe(false)
    // Ventana deslizante: la primera subida vence a los 10 min de hecha (580 s después de ahora).
    expect(no).toEqual({ ok: false, retryAfterSec: 580 })
    r.avanza(580_000)
    expect(lim.hit('u1')).toEqual({ ok: true })
    // Solo venció la primera: la siguiente vuelve a esperar.
    expect(lim.hit('u1').ok).toBe(false)
  })

  it('un rechazo no cuenta como subida', () => {
    const r = reloj()
    const lim = createUserRateLimit({ max: 2, windowMs: 60_000, now: r.now })
    lim.hit('u1')
    lim.hit('u1')
    for (let i = 0; i < 5; i++) expect(lim.hit('u1').ok).toBe(false)
    r.avanza(60_000)
    expect(lim.hit('u1').ok).toBe(true)
  })

  it('usuarios distintos no se afectan', () => {
    const lim = createUserRateLimit({ max: 1, windowMs: 60_000, now: reloj().now })
    expect(lim.hit('u1').ok).toBe(true)
    expect(lim.hit('u1').ok).toBe(false)
    expect(lim.hit('u2').ok).toBe(true)
  })

  it('poda claves vencidas y no pasa de 10 000 claves', () => {
    const r = reloj()
    const lim = createUserRateLimit({ max: 1, windowMs: 60_000, now: r.now })
    for (let i = 0; i <= 10_000; i++) lim.hit(`u${i}`)
    expect(lim.size()).toBe(10_000)
    r.avanza(60_000)
    lim.hit('nuevo')
    expect(lim.size()).toBe(1)
  })
})

describe('ipKey', () => {
  it('usa x-real-ip y, sin ella, local', () => {
    expect(ipKey(new Headers({ 'x-real-ip': '1.2.3.4' }))).toBe('1.2.3.4')
    expect(ipKey(new Headers())).toBe('local')
  })
})
