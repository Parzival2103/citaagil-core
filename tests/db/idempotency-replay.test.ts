import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { cancelEvent } from '@/usecases/cancel-event'
import { holdEvent } from '@/usecases/hold-event'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

describe('repetir una clave vuelve a comprobar el alcance (§5.5)', () => {
  beforeEach(resetScheduling)

  it('apartar: V de otro salón no obtiene la respuesta guardada', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await seedEvent(a.id)
    const input = { idempotencyKey: randomUUID() }
    await holdEvent(owner, event.id, input)
    await expect(holdEvent(sellerOf(b.id), event.id, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('cancelar: A de otro salón no obtiene la respuesta guardada', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const event = await seedEvent(a.id)
    const input = { idempotencyKey: randomUUID(), reason: 'El cliente desistió' }
    await cancelEvent(owner, event.id, input)
    await expect(cancelEvent(adminOf(b.id), event.id, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('la repetición del mismo actor sigue devolviendo la misma respuesta', async () => {
    const a = await seedVenue({ name: 'A' })
    const event = await seedEvent(a.id)
    const input = { idempotencyKey: randomUUID() }
    const first = await holdEvent(owner, event.id, input)
    expect(await holdEvent(owner, event.id, input)).toEqual(first)
  })
})
