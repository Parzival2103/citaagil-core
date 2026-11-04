import { afterEach, describe, expect, it, vi } from 'vitest'
import { uploadProof } from '@/app/(app)/eventos/[id]/upload-proof'

/** XMLHttpRequest mínimo para probar cómo se resuelve cada desenlace de la subida. */
class FakeXhr {
  static last: FakeXhr
  status = 0
  response: unknown = null
  responseType = ''
  timeout = 0
  upload: { onprogress: ((e: unknown) => void) | null } = { onprogress: null }
  onerror: (() => void) | null = null
  ontimeout: (() => void) | null = null
  onabort: (() => void) | null = null
  onload: (() => void) | null = null
  aborted = false
  constructor() {
    FakeXhr.last = this
  }
  open() {}
  send() {}
  abort() {
    this.aborted = true
    this.onabort?.()
  }
  answer(status: number, response: unknown) {
    this.status = status
    this.response = response
    this.onload?.()
  }
}

const file = new Blob(['x'], { type: 'image/png' }) as File

function start(signal?: AbortSignal) {
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  const result = uploadProof(file, () => {}, signal)
  return { xhr: FakeXhr.last, result }
}

afterEach(() => vi.unstubAllGlobals())

describe('subida del comprobante: todo fallo dice que no se guardó nada', () => {
  it('éxito con 201', async () => {
    const { xhr, result } = start()
    xhr.answer(201, { proofId: 'abc', kind: 'IMAGE', bytes: 1 })
    expect(await result).toEqual({ ok: true, proofId: 'abc' })
  })

  it('mensaje del servidor: se le añade «No se guardó nada.» sin puntuación doble', async () => {
    for (const message of [
      'El archivo no es una imagen válida',
      'El archivo no es una imagen válida.',
    ]) {
      const { xhr, result } = start()
      xhr.answer(400, { error: 'BAD', message })
      expect(await result).toEqual({
        ok: false,
        message: 'El archivo no es una imagen válida. No se guardó nada.',
      })
    }
  })

  it('no repite la frase si el servidor ya la dice', async () => {
    const { xhr, result } = start()
    xhr.answer(413, { message: 'Demasiado grande. No se guardó nada.' })
    expect(await result).toEqual({ ok: false, message: 'Demasiado grande. No se guardó nada.' })
  })

  it('cuerpo que no es JSON o sin mensaje', async () => {
    for (const body of [null, 'oops', {}, { message: 42 }]) {
      const { xhr, result } = start()
      xhr.answer(500, body)
      expect(await result).toEqual({
        ok: false,
        message: 'No se pudo subir el comprobante. No se guardó nada.',
      })
    }
  })

  it('error de red y tiempo agotado', async () => {
    const net = start()
    net.xhr.onerror?.()
    expect(await net.result).toEqual({
      ok: false,
      message: 'No se pudo subir el comprobante. Revisa tu conexión. No se guardó nada.',
    })
    const slow = start()
    slow.xhr.ontimeout?.()
    expect(await slow.result).toEqual({
      ok: false,
      message: 'La subida tardó demasiado. Inténtalo de nuevo. No se guardó nada.',
    })
  })

  it('abortar cancela la petición y resuelve con fallo', async () => {
    const controller = new AbortController()
    const { xhr, result } = start(controller.signal)
    controller.abort()
    expect(xhr.aborted).toBe(true)
    expect(await result).toEqual({ ok: false, message: 'Subida cancelada. No se guardó nada.' })
  })
})
