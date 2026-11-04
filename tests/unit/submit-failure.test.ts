import { describe, expect, it } from 'vitest'
import {
  CONNECTION_MESSAGE,
  MAINTENANCE_MESSAGE,
  submitFailureMessage,
} from '@/app/(app)/submit-failure'

const fakeFetch = (body: unknown, ok = true) =>
  (async () => ({ ok, json: async () => body })) as unknown as typeof fetch

describe('submitFailureMessage', () => {
  it('en mantenimiento avisa que se está actualizando', async () => {
    expect(await submitFailureMessage(fakeFetch({ maintenance: true }))).toBe(MAINTENANCE_MESSAGE)
  })
  it('sin mantenimiento o sin red, el mensaje de conexión', async () => {
    expect(await submitFailureMessage(fakeFetch({ maintenance: false }))).toBe(CONNECTION_MESSAGE)
    const broken = (async () => {
      throw new Error('red')
    }) as unknown as typeof fetch
    expect(await submitFailureMessage(broken)).toBe(CONNECTION_MESSAGE)
  })
})
