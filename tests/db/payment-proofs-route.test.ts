import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as postProof } from '@/app/api/payment-proofs/route'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { pngBytes, removeTestProofFiles } from '../helpers/proofs-seed'
import { adminOf, owner, resetScheduling } from '../helpers/scheduling-seed'

// Límites de la subida de comprobantes (spec §10 «Seguridad»; revisión de seguridad M4).
const session = vi.hoisted(() => ({ ctx: null as Ctx | null }))
vi.mock('@/lib/authz/server', () => ({
  requireCtx: async () => session.ctx,
  getCtx: async () => session.ctx,
}))

/** POST multipart como el del navegador; `leido` dice si la ruta llegó a leer el cuerpo. */
async function subida(bytes: Uint8Array, name = 'proof.png') {
  const form = new FormData()
  form.set('file', new File([Uint8Array.from(bytes)], name, { type: 'image/png' }))
  const draft = new Request('http://local/api/payment-proofs', { method: 'POST', body: form })
  const buf = new Uint8Array(await draft.arrayBuffer())
  const estado = { leido: false }
  // highWaterMark 0: el stream no pide datos hasta que alguien lee.
  const body = new ReadableStream<Uint8Array>(
    {
      pull(c) {
        estado.leido = true
        c.enqueue(buf)
        c.close()
      },
    },
    { highWaterMark: 0 },
  )
  const request = new Request('http://local/api/payment-proofs', {
    method: 'POST',
    headers: {
      'content-type': draft.headers.get('content-type') ?? '',
      'content-length': String(buf.byteLength),
    },
    body,
    duplex: 'half',
  } as RequestInit)
  return { request, estado }
}

describe('subida de comprobantes: frecuencia y píxeles', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('la subida 21.ª de un mismo usuario en 10 min da 429 sin leer el cuerpo; otro usuario sube', async () => {
    const png = await pngBytes()
    session.ctx = owner
    for (let i = 0; i < 20; i++) {
      const { request, estado } = await subida(png)
      expect((await postProof(request)).status).toBe(201)
      expect(estado.leido).toBe(true) // la marca sí detecta una lectura
    }
    const { request, estado } = await subida(png)
    const res = await postProof(request)
    expect(res.status).toBe(429)
    expect(estado.leido).toBe(false)
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0)
    const cuerpo = (await res.json()) as { error: string; message: string }
    expect(cuerpo.error).toBe('TOO_MANY_REQUESTS')
    expect(cuerpo.message).toMatch(
      /^Subiste muchos comprobantes seguidos\. Vuelve a intentar en \d+ minutos?\.$/,
    )
    expect(await prisma.paymentProof.count()).toBe(20)

    session.ctx = adminOf('v')
    const otro = await subida(png)
    expect((await postProof(otro.request)).status).toBe(201)
  })

  it('una imagen de más de 50 MP da el error de validación de siempre', async () => {
    session.ctx = adminOf('v')
    // 8000 × 6400 = 51.2 MP; de un solo color, el PNG pesa poco.
    const grande = new Uint8Array(
      await sharp({ create: { width: 8000, height: 6400, channels: 3, background: '#336699' } })
        .png()
        .toBuffer(),
    )
    const { request } = await subida(grande)
    const res = await postProof(request)
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({
      error: 'VALIDATION',
      message: 'No se pudo leer la imagen. Prueba con otra foto o con un PDF',
    })
    expect(await prisma.paymentProof.count()).toBe(0)
  })
})
