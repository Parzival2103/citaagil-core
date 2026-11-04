import { describe, expect, it } from 'vitest'
import { zoneOptions } from '@/app/(onboarding)/empezar/empresa/time-zones'

describe('zoneOptions', () => {
  it('incluye Tijuana y deja la actual aunque no esté en la lista', () => {
    expect(zoneOptions('America/Tijuana').some((z) => z.value === 'America/Tijuana')).toBe(true)
    const custom = zoneOptions('Europe/Madrid')
    expect(custom[0]?.value).toBe('Europe/Madrid')
    expect(custom.filter((z) => z.value === 'Europe/Madrid')).toHaveLength(1)
  })
})
