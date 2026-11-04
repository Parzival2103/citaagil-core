import { describe, expect, it } from 'vitest'
import { createDraftSchema, localDateSchema } from '@/modules/events/schemas'
import { adminBlockSchema, rescheduleEventSchema } from '@/modules/scheduling/schemas'

describe('esquemas de fecha (C-3)', () => {
  it('localDateSchema rechaza fechas inexistentes', () => {
    expect(localDateSchema.safeParse('2030-03-16').success).toBe(true)
    expect(localDateSchema.safeParse('2030-02-31').success).toBe(false)
  })
  it('captura, reprogramación y bloqueo heredan la validación', () => {
    const draft = createDraftSchema.safeParse({
      newCustomer: { name: 'Ana', phone: '6640000000' },
      interestDate: '2030-02-31',
    })
    expect(draft.success).toBe(false)
    const reschedule = rescheduleEventSchema.safeParse({
      idempotencyKey: '0b9f0c4e-2a54-4d37-9a51-2f8f5a7d3c11',
      venueId: 'v1',
      eventDate: '2030-02-31',
    })
    expect(reschedule.success).toBe(false)
    expect(reschedule.error?.issues[0]?.path).toEqual(['eventDate'])
    const block = adminBlockSchema.safeParse({
      venueId: 'v1',
      date: '2030-02-31',
      reason: 'Fumigación',
    })
    expect(block.success).toBe(false)
  })
})
