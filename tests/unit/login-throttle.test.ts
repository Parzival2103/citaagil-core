import { describe, expect, it } from 'vitest'
import { createLoginThrottle } from '@citaagil/platform/login-throttle'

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
  it('bloquea tras demasiados fallos', () => {
    const clock = reloj()
    const throttle = createLoginThrottle({
      max: 3,
      windowMs: 60_000,
      now: clock.now,
    })
    expect(throttle.blockedFor('a@b.c')).toBe(0)
    throttle.fail('a@b.c')
    throttle.fail('a@b.c')
    throttle.fail('a@b.c')
    expect(throttle.blockedFor('a@b.c')).toBeGreaterThan(0)
  })
})
