import { describe, expect, it } from 'vitest'
import { accessFromForm } from '@/app/(app)/(v0)/configuracion/equipo/access-input'

describe('accessFromForm', () => {
  it('un propietario no manda salones aunque el formulario los traiga', () => {
    const fd = new FormData()
    fd.set('userId', 'u1')
    fd.set('role', 'OWNER')
    fd.append('venueId', 'v1')
    expect(accessFromForm(fd)).toEqual({ userId: 'u1', role: 'OWNER', venueIds: [] })
  })

  it('un vendedor manda las casillas marcadas', () => {
    const fd = new FormData()
    fd.set('userId', 'u2')
    fd.set('role', 'SELLER')
    fd.append('venueId', 'v1')
    fd.append('venueId', 'v2')
    expect(accessFromForm(fd).venueIds).toEqual(['v1', 'v2'])
  })
})
