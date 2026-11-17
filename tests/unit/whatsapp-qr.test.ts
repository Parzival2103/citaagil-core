import { describe, expect, it } from 'vitest'
import { toQrDataUrl } from '@/modules/notifications/providers/qr'

describe('toQrDataUrl', () => {
  it('envuelve base64 crudo como PNG', () => {
    expect(toQrDataUrl('AAAA')).toEqual({ ok: true, image: 'data:image/png;base64,AAAA' })
  })
  it('respeta un data URL de imagen', () => {
    expect(toQrDataUrl('data:image/svg+xml;base64,AAAA')).toEqual({
      ok: true,
      image: 'data:image/svg+xml;base64,AAAA',
    })
  })
  it('rechaza vacío y > 200 KB', () => {
    expect(toQrDataUrl('').ok).toBe(false)
    expect(toQrDataUrl('A'.repeat(200 * 1024 + 1)).ok).toBe(false)
    expect(toQrDataUrl('A'.repeat(1024)).ok).toBe(true)
  })
})
