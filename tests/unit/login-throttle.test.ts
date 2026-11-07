import { describe, expect, it } from 'vitest'
import { minutosParaVolver } from '@/lib/limits'
import { createLoginThrottle } from '@/lib/login-throttle'

function reloj(inicio = 1_000_000) {
  let t = inicio
  return {
    now: () => t,
    avanza: (ms: number) => {
      t += ms
    },
  }
}

describe('createLoginThrottle', () => {
  it('9 fallos dejan pasar y el 10.º bloquea', () => {
    const r = reloj()
    const th = createLoginThrottle({ now: r.now })
    for (let i = 0; i < 9; i++) th.fail('ana@test.local')
    expect(th.blockedFor('ana@test.local')).toBe(0)
    th.fail('ana@test.local')
    expect(th.blockedFor('ana@test.local')).toBeGreaterThan(0)
  })

  it('da el tiempo restante y vuelve a 0 al vencer la ventana', () => {
    const r = reloj()
    const th = createLoginThrottle({ now: r.now })
    for (let i = 0; i < 10; i++) th.fail('ana@test.local')
    expect(th.blockedFor('ana@test.local')).toBe(15 * 60_000)
    r.avanza(5 * 60_000)
    expect(th.blockedFor('ana@test.local')).toBe(10 * 60_000)
    r.avanza(10 * 60_000)
    expect(th.blockedFor('ana@test.local')).toBe(0)
  })

  it('la ventana cuenta desde el primer fallo: los fallos viejos vencen', () => {
    const r = reloj()
    const th = createLoginThrottle({ now: r.now })
    for (let i = 0; i < 9; i++) th.fail('ana@test.local')
    r.avanza(15 * 60_000)
    th.fail('ana@test.local')
    expect(th.blockedFor('ana@test.local')).toBe(0)
  })

  it('succeed borra el conteo', () => {
    const r = reloj()
    const th = createLoginThrottle({ now: r.now })
    for (let i = 0; i < 9; i++) th.fail('ana@test.local')
    th.succeed('ana@test.local')
    th.fail('ana@test.local')
    expect(th.blockedFor('ana@test.local')).toBe(0)
  })

  it('normaliza el correo: recortado y en minúsculas', () => {
    const r = reloj()
    const th = createLoginThrottle({ now: r.now })
    for (let i = 0; i < 5; i++) th.fail('A@x.com')
    for (let i = 0; i < 5; i++) th.fail(' a@x.com ')
    expect(th.blockedFor('a@X.COM')).toBeGreaterThan(0)
  })

  it('correos distintos no se afectan', () => {
    const th = createLoginThrottle({ now: reloj().now })
    for (let i = 0; i < 10; i++) th.fail('ana@test.local')
    expect(th.blockedFor('beto@test.local')).toBe(0)
  })

  it('con 10 001 correos distintos el mapa no pasa de 10 000', () => {
    const r = reloj()
    const th = createLoginThrottle({ now: r.now })
    for (let i = 0; i <= 10_000; i++) {
      th.fail(`u${i}@test.local`)
      r.avanza(1)
    }
    expect(th.size()).toBe(10_000)
    // Se borró el más viejo; el más nuevo sigue.
    for (let i = 0; i < 9; i++) th.fail('u10000@test.local')
    expect(th.blockedFor('u10000@test.local')).toBeGreaterThan(0)
  })

  it('poda las entradas vencidas en cada fallo', () => {
    const r = reloj()
    const th = createLoginThrottle({ now: r.now })
    th.fail('viejo@test.local')
    r.avanza(15 * 60_000)
    th.fail('nuevo@test.local')
    expect(th.size()).toBe(1)
  })
})

describe('minutosParaVolver', () => {
  it('redondea hacia arriba y dice minuto en singular', () => {
    expect(minutosParaVolver(1)).toBe('1 minuto')
    expect(minutosParaVolver(60_000)).toBe('1 minuto')
    expect(minutosParaVolver(60_001)).toBe('2 minutos')
    expect(minutosParaVolver(15 * 60_000)).toBe('15 minutos')
  })
})
