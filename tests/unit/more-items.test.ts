import { describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { moreItems } from '@/components/shell/more-items'

const ctx = (role: 'OWNER' | 'ADMIN' | 'SELLER'): Ctx => ({
  actor: { kind: 'user', id: 'u', role, name: 'U' },
  venueIds: role === 'OWNER' ? 'ALL' : ['v1'],
})

const owner = ctx('OWNER')
const seller = ctx('SELLER')

describe('opciones de «Más»', () => {
  it('sigue el plan: Starter solo configuración, Plus suma citas, Max el resto', () => {
    expect(moreItems(owner, 'starter').map((i) => i.id)).toEqual(['configuracion'])
    expect(moreItems(owner, 'plus').map((i) => i.id)).toEqual(['citas', 'configuracion'])
    expect(moreItems(owner, 'max').map((i) => i.id)).toEqual([
      'citas',
      'reportes',
      'mensajes',
      'comisiones',
      'configuracion',
    ])
  })

  it('el vendedor de Max no ve Reportes', () => {
    expect(moreItems(seller, 'max').map((i) => i.id)).not.toContain('reportes')
  })

  it('el administrador de Max no ve Configuración', () => {
    expect(moreItems(ctx('ADMIN'), 'max').map((i) => i.id)).not.toContain('configuracion')
  })
})
