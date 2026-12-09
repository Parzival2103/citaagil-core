import { describe, expect, it } from 'vitest'
import { commentAccess } from '@/modules/events/domain/comments'

const OTHER_STATUSES = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED', 'CANCELLED', 'EXPIRED'] as const

describe('comentarios posteriores (D-37)', () => {
  it('en un evento realizado, Propietario y Administrador ven y escriben', () => {
    expect(commentAccess('OWNER', 'COMPLETED')).toEqual({ visible: true, canWrite: true })
    expect(commentAccess('ADMIN', 'COMPLETED')).toEqual({ visible: true, canWrite: true })
  })

  it('el vendedor ve y no escribe', () => {
    expect(commentAccess('SELLER', 'COMPLETED')).toEqual({ visible: true, canWrite: false })
  })

  it.each(OTHER_STATUSES)('en %s no hay sección ni escritura', (status) => {
    expect(commentAccess('OWNER', status)).toEqual({ visible: false, canWrite: false })
  })
})
