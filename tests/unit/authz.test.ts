import { describe, expect, it } from 'vitest'
import { authorize, can, systemCtx, type Ctx } from '@/lib/authz'
import { ForbiddenError } from '@citaagil/platform/errors'

const owner: Ctx = {
  actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
  venueIds: 'ALL',
}
const seller: Ctx = {
  actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' },
  venueIds: ['v1'],
}

describe('demo authz', () => {
  it('OWNER puede demo.write; SELLER no', () => {
    expect(can(owner, 'demo.write')).toBe(true)
    expect(can(seller, 'demo.write')).toBe(false)
  })
  it('systemCtx puede demo.read', () => {
    expect(can(systemCtx('cli:demo'), 'demo.read')).toBe(true)
  })
  it('authorize lanza ForbiddenError', () => {
    expect(() => authorize(seller, 'demo.write')).toThrow(ForbiddenError)
  })
})
