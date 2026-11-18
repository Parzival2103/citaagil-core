import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { lebytekProvider } from '@/modules/notifications/providers/lebytek'

type Reply = { status: number; body?: unknown; headers?: Record<string, string>; delayMs?: number }
let next: Reply = { status: 202 }
let seen: {
  method: string | undefined
  url: string | undefined
  headers: IncomingMessage['headers']
  body: string
}[] = []
let server: Server
let baseUrl = ''

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, headers: req.headers, body })
      const reply = next
      setTimeout(() => {
        res.writeHead(reply.status, { 'content-type': 'application/json', ...reply.headers })
        res.end(reply.body === undefined ? '' : JSON.stringify(reply.body))
      }, reply.delayMs ?? 0)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`
})
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())))
beforeEach(() => {
  seen = []
  next = { status: 202 }
})

const provider = () => lebytekProvider({ baseUrl, token: 'tok-123', instanceId: 'inst-1' })
const send = (timeoutMs = 2_000) =>
  provider().send({ to: '526645550101', body: 'Hola', idempotencyKey: 'key-1', timeoutMs })

describe('LebytekProvider (§8.1)', () => {
  it('POST /messages con token, clave y cuerpo del contrato; 202 → accepted', async () => {
    next = { status: 202, body: { publicId: 'msg-9', status: 'queued' } }
    expect(await send()).toEqual({ kind: 'accepted', providerMessageId: 'msg-9' })
    expect(seen[0]).toMatchObject({ method: 'POST', url: '/api/v1/messages' })
    expect(seen[0]?.headers.authorization).toBe('Bearer tok-123')
    expect(seen[0]?.headers['idempotency-key']).toBe('key-1')
    expect(JSON.parse(seen[0]!.body)).toEqual({
      recipient: '526645550101',
      body: 'Hola',
      instancePublicId: 'inst-1',
    })
  })

  it.each([
    [422, { kind: 'rejected', code: 'VALIDATION' }],
    [400, { kind: 'rejected', code: 'VALIDATION' }],
    [401, { kind: 'rejected', code: 'AUTH' }],
    [403, { kind: 'rejected', code: 'AUTH' }],
    [500, { kind: 'transient' }],
    [503, { kind: 'transient' }],
  ])('%i → %o', async (status, expected) => {
    next = { status, body: { message: 'x' } }
    expect(await send()).toMatchObject(expected)
  })

  it('429 → throttled con Retry-After si llega', async () => {
    next = { status: 429, headers: { 'retry-after': '30' } }
    expect(await send()).toEqual({ kind: 'throttled', retryAfterSec: 30 })
    next = { status: 429 }
    expect(await send()).toEqual({ kind: 'throttled' })
  })

  it('202 sin publicId → uncertain; timeout → uncertain', async () => {
    next = { status: 202, body: {} }
    expect(await send()).toMatchObject({ kind: 'uncertain' })
    next = { status: 202, body: { publicId: 'tarde' }, delayMs: 300 }
    expect(await send(50)).toMatchObject({ kind: 'uncertain' })
  })

  it('red caída → transient', async () => {
    const down = lebytekProvider({
      baseUrl: 'http://127.0.0.1:1/api/v1',
      token: 't',
      instanceId: 'i',
    })
    expect(
      await down.send({ to: '52', body: 'x', idempotencyKey: 'k', timeoutMs: 1_000 }),
    ).toMatchObject({
      kind: 'transient',
    })
  })

  it('GET /messages/{id} → estado; 404 u otro → unknown', async () => {
    next = { status: 200, body: { publicId: 'msg-9', status: 'sent' } }
    expect(await provider().getStatus('msg-9')).toBe('sent')
    expect(seen.at(-1)).toMatchObject({ method: 'GET', url: '/api/v1/messages/msg-9' })
    next = { status: 200, body: { status: 'failed' } }
    expect(await provider().getStatus('msg-9')).toBe('failed')
    next = { status: 404 }
    expect(await provider().getStatus('msg-9')).toBe('unknown')
    next = { status: 200, body: { status: 'raro' } }
    expect(await provider().getStatus('msg-9')).toBe('unknown')
  })
})

describe('LebytekProvider.connection (§3)', () => {
  type Step = { status: number; body?: unknown } | Error
  function withSteps(steps: Step[]) {
    const urls: string[] = []
    const auth: (string | null)[] = []
    const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
      urls.push(String(url))
      auth.push(new Headers(init?.headers).get('authorization'))
      const step = steps.shift()
      if (!step) throw new Error('sin paso')
      if (step instanceof Error) throw step
      return new Response(step.body === undefined ? '' : JSON.stringify(step.body), {
        status: step.status,
      })
    }) as typeof fetch
    const p = lebytekProvider({
      baseUrl: 'http://x/api/v1/',
      token: 'tok-prueba',
      instanceId: 'inst-1',
      fetchImpl,
    })
    return { p, urls, auth }
  }

  it('declara idempotent: true', () => {
    expect(withSteps([]).p.idempotent).toBe(true)
  })

  it.each([
    ['authorized', { state: 'connected' }],
    ['provisioning', { state: 'starting' }],
    ['failed', { state: 'error', detail: 'La instancia falló en el proveedor' }],
    ['deleted', { state: 'error', detail: 'La instancia fue borrada en el proveedor' }],
  ])('estado %s → %o', async (status, expected) => {
    const { p, urls, auth } = withSteps([{ status: 200, body: { status } }])
    expect(await p.connection()).toEqual(expected)
    expect(urls).toEqual(['http://x/api/v1/instances/inst-1'])
    expect(auth[0]).toBe('Bearer tok-prueba')
  })

  it('estado desconocido → error genérico', async () => {
    const { p } = withSteps([{ status: 200, body: { status: 'raro' } }])
    expect(await p.connection()).toEqual({
      state: 'error',
      detail: 'Estado desconocido del proveedor',
    })
  })

  it.each(['waiting_qr', 'configuring'])('%s → waiting_qr con QR envuelto', async (status) => {
    const { p, urls } = withSteps([
      { status: 200, body: { status } },
      { status: 200, body: { qr: 'AAAA', expiresAt: '2026-11-16T10:00:20Z' } },
    ])
    expect(await p.connection()).toEqual({
      state: 'waiting_qr',
      qr: { image: 'data:image/png;base64,AAAA', expiresAt: '2026-11-16T10:00:20Z' },
    })
    expect(urls[1]).toBe('http://x/api/v1/instances/inst-1/qr')
  })

  it('QR con data URL se conserva; sin expiresAt → null', async () => {
    const { p } = withSteps([
      { status: 200, body: { status: 'waiting_qr' } },
      { status: 200, body: { qr: 'data:image/png;base64,BBBB' } },
    ])
    expect(await p.connection()).toEqual({
      state: 'waiting_qr',
      qr: { image: 'data:image/png;base64,BBBB', expiresAt: null },
    })
  })

  it('QR > 200 KB → error', async () => {
    const { p } = withSteps([
      { status: 200, body: { status: 'waiting_qr' } },
      { status: 200, body: { qr: 'A'.repeat(200 * 1024 + 1) } },
    ])
    expect(await p.connection()).toMatchObject({ state: 'error' })
  })

  it('409 al pedir el QR → connected', async () => {
    const { p } = withSteps([
      { status: 200, body: { status: 'waiting_qr' } },
      { status: 409, body: { message: 'Instance already authorized' } },
    ])
    expect(await p.connection()).toEqual({ state: 'connected' })
  })

  it('fallo del QR (no 409) → waiting_qr con qr null', async () => {
    const { p } = withSteps([{ status: 200, body: { status: 'waiting_qr' } }, { status: 500 }])
    expect(await p.connection()).toEqual({ state: 'waiting_qr', qr: null })
  })

  it.each([401, 403])('%i → Token inválido', async (status) => {
    const { p } = withSteps([{ status }])
    expect(await p.connection()).toEqual({ state: 'error', detail: 'Token inválido' })
  })

  it('otros HTTP de error → error sin token', async () => {
    const { p } = withSteps([{ status: 500 }])
    const r = await p.connection()
    expect(r.state).toBe('error')
    expect(JSON.stringify(r)).not.toContain('tok-prueba')
  })

  it('red o tiempo agotado → Sin respuesta del proveedor', async () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' })
    for (const err of [timeout, new Error('ECONNREFUSED tok-prueba')]) {
      const { p } = withSteps([err])
      expect(await p.connection()).toEqual({
        state: 'error',
        detail: 'Sin respuesta del proveedor',
      })
    }
  })
})
