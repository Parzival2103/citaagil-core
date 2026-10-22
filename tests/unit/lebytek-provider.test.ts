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
