import { redirect } from 'next/navigation'
import { describe, expect, it } from 'vitest'
import {
  CONNECTION_MESSAGE,
  MAINTENANCE_MESSAGE,
  submitFailureMessage,
  withSubmitFailure,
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

describe('withSubmitFailure', () => {
  const maintenance = async () => MAINTENANCE_MESSAGE

  it('devuelve el resultado de la acción cuando responde', async () => {
    const ok = { ok: true as const, data: 1 }
    const run = withSubmitFailure(async () => ok, maintenance)
    await expect(run(null, new FormData())).resolves.toBe(ok)
  })

  it('si el envío falla (503 de la ventana), devuelve el error en vez de lanzar', async () => {
    const run = withSubmitFailure(async () => {
      throw new Error('An unexpected response was received from the server.')
    }, maintenance)
    await expect(run(null, new FormData())).resolves.toEqual({
      ok: false,
      error: { code: 'SUBMIT_FAILED', message: MAINTENANCE_MESSAGE },
    })
  })

  it('deja pasar el redirect de una acción: la navegación no se convierte en error', async () => {
    let redirectError: unknown
    try {
      redirect('/clientes')
    } catch (e) {
      redirectError = e
    }
    const run = withSubmitFailure(async () => {
      throw redirectError
    }, maintenance)
    await expect(run(null, new FormData())).rejects.toBe(redirectError)
  })
})
