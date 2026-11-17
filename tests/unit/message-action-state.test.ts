import { describe, expect, it } from 'vitest'
import { messageActionState, RETRY_WINDOW_MS } from '@/modules/notifications/domain/actions'

const T0 = Date.UTC(2026, 9, 21, 12)
const NOW = new Date(T0)
const base = {
  status: 'FAILED',
  firstAttemptAt: null as Date | null,
  scheduleVersion: 1,
  appointment: { status: 'SCHEDULED', scheduleVersion: 1 },
}

describe('acciones ofrecidas en un aviso (mismas reglas que el servidor)', () => {
  it('un fallido vigente se reintenta; no se reenvía como nuevo', () => {
    expect(messageActionState(base, NOW, true)).toEqual({ retry: true, resend: false, hint: null })
    expect(messageActionState({ ...base, status: 'FAILED_PROVIDER' }, NOW, true).retry).toBe(true)
  })

  it('un incierto dentro de 24 h se reintenta y se reenvía; pasadas 24 h solo se reenvía, con pista', () => {
    const fresh = new Date(T0 - 2 * 3_600_000)
    expect(
      messageActionState({ ...base, status: 'UNCERTAIN', firstAttemptAt: fresh }, NOW, true),
    ).toEqual({
      retry: true,
      resend: true,
      hint: null,
    })
    const old = new Date(T0 - RETRY_WINDOW_MS)
    const s = messageActionState({ ...base, status: 'UNCERTAIN', firstAttemptAt: old }, NOW, true)
    expect(s.retry).toBe(false)
    expect(s.resend).toBe(true)
    expect(s.hint).toContain('Reenviar como nuevo')
    expect(messageActionState({ ...base, status: 'UNCERTAIN' }, NOW, true).retry).toBe(false)
  })

  it('cita no programada o de otra versión: ni reintentar ni reenviar, con el motivo', () => {
    for (const status of ['FAILED', 'UNCERTAIN']) {
      const fresh = new Date(T0 - 3_600_000)
      const cancelled = messageActionState(
        {
          ...base,
          status,
          firstAttemptAt: fresh,
          appointment: { status: 'CANCELLED', scheduleVersion: 1 },
        },
        NOW,
        true,
      )
      expect(cancelled).toMatchObject({ retry: false, resend: false })
      expect(cancelled.hint).toContain('ya no está programada')
      const moved = messageActionState(
        {
          ...base,
          status,
          firstAttemptAt: fresh,
          appointment: { status: 'SCHEDULED', scheduleVersion: 2 },
        },
        NOW,
        true,
      )
      expect(moved).toMatchObject({ retry: false, resend: false })
      expect(moved.hint).toContain('cambió')
    }
  })

  it('otros estados no ofrecen nada', () => {
    expect(messageActionState({ ...base, status: 'SENT' }, NOW, true)).toEqual({
      retry: false,
      resend: false,
      hint: null,
    })
  })

  it('un incierto con proveedor sin idempotencia no se reintenta: solo se reenvía como nuevo', () => {
    const fresh = new Date(T0 - 2 * 3_600_000)
    expect(
      messageActionState({ ...base, status: 'UNCERTAIN', firstAttemptAt: fresh }, NOW, false),
    ).toEqual({ retry: false, resend: true, hint: null })
    expect(messageActionState(base, NOW, false).retry).toBe(true)
  })
})
