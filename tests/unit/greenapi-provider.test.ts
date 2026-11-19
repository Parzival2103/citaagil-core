import { describe, expect, it } from 'vitest'
import { greenapiProvider } from '@/modules/notifications/providers/greenapi'

type Step = { status: number; body?: unknown; headers?: Record<string, string> } | Error
type Call = { url: string; method: string; body: unknown }

function withSteps(steps: Step[], timeoutMs?: number) {
  const calls: Call[] = []
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    })
    const step = steps.shift()
    if (!step) throw new Error('sin paso')
    if (step instanceof Error) throw step
    return new Response(step.body === undefined ? '' : JSON.stringify(step.body), {
      status: step.status,
      ...(step.headers ? { headers: step.headers } : {}),
    })
  }) as typeof fetch
  const p = greenapiProvider({
    baseUrl: 'http://x.test/',
    idInstance: '7103000001',
    token: 'tok-prueba',
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
    fetchImpl,
  })
  return { p, calls }
}

// Por omisión un número de EE. UU.: no se comprueba el prefijo y cada caso trae un solo paso.
const send = (p: ReturnType<typeof withSteps>['p'], to = '14155550101') =>
  p.send({ to, body: 'Hola', idempotencyKey: 'k', timeoutMs: 1_000 })

const exists = (found: boolean) => ({ status: 200, body: { existsWhatsapp: found } })
const methods = (calls: Call[]) => calls.map((c) => c.url.split('/').at(-2))

describe('GreenApiProvider.send: prefijo de México (se comprueba antes de enviar)', () => {
  it('10 dígitos: si WhatsApp conoce 52 + 10, manda a ese', async () => {
    const { p, calls } = withSteps([exists(true), { status: 200, body: { idMessage: 'A' } }])
    expect(await send(p, '664 555 0101')).toEqual({
      kind: 'accepted',
      providerMessageId: '526645550101@c.us|A',
    })
    expect(methods(calls)).toEqual(['checkWhatsapp', 'sendMessage'])
    expect(calls[0]!.body).toEqual({ phoneNumber: 526645550101 })
    expect(calls[1]!.body).toEqual({ chatId: '526645550101@c.us', message: 'Hola' })
  })

  it('10 dígitos: si 52 + 10 no existe pero 521 + 10 sí, manda a 521', async () => {
    const { p, calls } = withSteps([
      exists(false),
      exists(true),
      { status: 200, body: { idMessage: 'A' } },
    ])
    expect(await send(p, '6645550101')).toEqual({
      kind: 'accepted',
      providerMessageId: '5216645550101@c.us|A',
    })
    expect(calls.map((c) => c.body)).toEqual([
      { phoneNumber: 526645550101 },
      { phoneNumber: 5216645550101 },
      { chatId: '5216645550101@c.us', message: 'Hola' },
    ])
  })

  it('12 dígitos con 52 y 13 con 521 se comprueban igual, en su orden', async () => {
    const a = withSteps([exists(false), exists(true), { status: 200, body: { idMessage: 'A' } }])
    await send(a.p, '526645550101')
    expect(a.calls[2]!.body).toMatchObject({ chatId: '5216645550101@c.us' })
    const b = withSteps([exists(true), { status: 200, body: { idMessage: 'A' } }])
    await send(b.p, '5216645550101')
    expect(b.calls[0]!.body).toEqual({ phoneNumber: 5216645550101 })
    expect(b.calls[1]!.body).toMatchObject({ chatId: '5216645550101@c.us' })
  })

  it('si ninguno de los dos existe → rejected INVALID_RECIPIENT y no manda nada', async () => {
    const { p, calls } = withSteps([exists(false), exists(false)])
    expect(await send(p, '6645550101')).toEqual({
      kind: 'rejected',
      code: 'INVALID_RECIPIENT',
      detail: 'El número no tiene WhatsApp',
    })
    expect(methods(calls)).toEqual(['checkWhatsapp', 'checkWhatsapp'])
  })

  it('recuerda el número que existe: el segundo aviso no vuelve a comprobarlo', async () => {
    const { p, calls } = withSteps([
      exists(false),
      exists(true),
      { status: 200, body: { idMessage: 'A' } },
      { status: 200, body: { idMessage: 'B' } },
    ])
    await send(p, '6645550101')
    await send(p, '6645550101')
    expect(methods(calls)).toEqual(['checkWhatsapp', 'checkWhatsapp', 'sendMessage', 'sendMessage'])
  })

  it('no recuerda un número ausente: si se da de alta después, el siguiente aviso sale', async () => {
    const { p } = withSteps([
      exists(false),
      exists(false),
      exists(true),
      { status: 200, body: { idMessage: 'A' } },
    ])
    expect(await send(p, '6645550101')).toMatchObject({ kind: 'rejected' })
    expect(await send(p, '6645550101')).toMatchObject({ kind: 'accepted' })
  })

  it.each([
    [401, { kind: 'rejected', code: 'AUTH', detail: 'HTTP 401' }],
    [403, { kind: 'rejected', code: 'AUTH', detail: 'HTTP 403' }],
    [429, { kind: 'throttled' }],
    [466, { kind: 'throttled' }],
    [500, { kind: 'transient', detail: 'No se pudo comprobar el número (HTTP 500)' }],
  ])('la comprobación responde %i → no se manda nada', async (status, expected) => {
    const { p, calls } = withSteps([{ status }])
    expect(await send(p, '6645550101')).toEqual(expected)
    expect(methods(calls)).toEqual(['checkWhatsapp'])
  })

  it('una respuesta sin existsWhatsapp booleano → transient, no se adivina', async () => {
    const { p } = withSteps([{ status: 200, body: { existsWhatsapp: 'sí' } }])
    expect(await send(p, '6645550101')).toMatchObject({ kind: 'transient' })
  })

  it('un fallo de red o el tiempo agotado al comprobar → transient (aún no se mandó nada)', async () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' })
    for (const err of [new Error('ECONNRESET'), timeout]) {
      const { p, calls } = withSteps([err])
      expect(await send(p, '6645550101')).toEqual({
        kind: 'transient',
        detail: 'Sin respuesta del proveedor al comprobar el número',
      })
      expect(methods(calls)).toEqual(['checkWhatsapp'])
    }
  })
})

describe('GreenApiProvider.send (§2)', () => {
  it('declara idempotent: false', () => {
    expect(withSteps([]).p.idempotent).toBe(false)
  })

  it('POST sendMessage con chatId y mensaje; 200 con idMessage → accepted', async () => {
    const { p, calls } = withSteps([{ status: 200, body: { idMessage: 'ABC' } }])
    expect(await send(p)).toEqual({
      kind: 'accepted',
      providerMessageId: '14155550101@c.us|ABC',
    })
    expect(calls[0]).toEqual({
      url: 'http://x.test/waInstance7103000001/sendMessage/tok-prueba',
      method: 'POST',
      body: { chatId: '14155550101@c.us', message: 'Hola' },
    })
  })

  it('un número de otro país se manda tal cual, sin comprobarlo', async () => {
    const { p, calls } = withSteps([{ status: 200, body: { idMessage: 'A' } }])
    await send(p, '+1 415 555 0101')
    expect(calls.map((c) => c.url.split('/').at(-2))).toEqual(['sendMessage'])
  })

  it('200 sin idMessage → uncertain', async () => {
    const { p } = withSteps([{ status: 200, body: {} }])
    expect(await send(p)).toMatchObject({ kind: 'uncertain' })
  })

  it.each([
    [401, { kind: 'rejected', code: 'AUTH', detail: 'HTTP 401' }],
    [403, { kind: 'rejected', code: 'AUTH', detail: 'HTTP 403' }],
    [400, { kind: 'rejected', code: 'VALIDATION', detail: 'HTTP 400' }],
    [500, { kind: 'transient', detail: 'HTTP 500' }],
    [503, { kind: 'transient', detail: 'HTTP 503' }],
  ])('%i → %o', async (status, expected) => {
    const { p } = withSteps([{ status }])
    expect(await send(p)).toEqual(expected)
  })

  it.each([429, 466])('%i → throttled con retry-after si llega', async (status) => {
    expect(await send(withSteps([{ status, headers: { 'retry-after': '30' } }]).p)).toEqual({
      kind: 'throttled',
      retryAfterSec: 30,
    })
    expect(await send(withSteps([{ status }]).p)).toEqual({ kind: 'throttled' })
  })

  it('tiempo agotado → uncertain', async () => {
    const err = Object.assign(new Error('aborted'), { name: 'TimeoutError' })
    expect(await send(withSteps([err]).p)).toMatchObject({ kind: 'uncertain' })
  })

  it('error de red → transient sin el token', async () => {
    const { p } = withSteps([new Error('fallo en /sendMessage/tok-prueba')])
    const r = await send(p)
    expect(r).toMatchObject({ kind: 'transient' })
    expect(JSON.stringify(r)).not.toContain('tok-prueba')
  })
})

describe('GreenApiProvider.getStatus (§2)', () => {
  it.each([
    ['sent', 'sent'],
    ['delivered', 'sent'],
    ['read', 'sent'],
    ['failed', 'failed'],
    ['noAccount', 'failed'],
    ['pending', 'queued'],
    ['raro', 'unknown'],
  ])('statusMessage %s → %s', async (statusMessage, expected) => {
    const { p, calls } = withSteps([{ status: 200, body: { statusMessage } }])
    expect(await p.getStatus('526645550101@c.us|ABC')).toBe(expected)
    expect(calls[0]).toEqual({
      url: 'http://x.test/waInstance7103000001/getMessage/tok-prueba',
      method: 'POST',
      body: { chatId: '526645550101@c.us', idMessage: 'ABC' },
    })
  })

  it('id mal formado, HTTP distinto de 200 o red caída → unknown', async () => {
    expect(await withSteps([]).p.getStatus('sin-separador')).toBe('unknown')
    expect(await withSteps([{ status: 500 }]).p.getStatus('a@c.us|B')).toBe('unknown')
    expect(await withSteps([new Error('x')]).p.getStatus('a@c.us|B')).toBe('unknown')
  })
  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'statusMessage heredado de Object (%s) → unknown',
    async (statusMessage) => {
      const { p } = withSteps([{ status: 200, body: { statusMessage } }])
      expect(await p.getStatus('a@c.us|B')).toBe('unknown')
    },
  )
})

describe('GreenApiProvider.connection (§3)', () => {
  const state = (stateInstance: string) => ({ status: 200, body: { stateInstance } })

  it('authorized → connected', async () => {
    const { p, calls } = withSteps([state('authorized')])
    expect(await p.connection()).toEqual({ state: 'connected' })
    expect(calls[0]).toMatchObject({
      url: 'http://x.test/waInstance7103000001/getStateInstance/tok-prueba',
      method: 'GET',
    })
  })

  it('starting → starting', async () => {
    expect(await withSteps([state('starting')]).p.connection()).toEqual({ state: 'starting' })
  })

  it.each([
    ['blocked', 'El número está bloqueado por WhatsApp'],
    ['yellowCard', 'WhatsApp restringió el número temporalmente'],
    ['sleepMode', 'La instancia está dormida: abre WhatsApp en el teléfono'],
    ['raro', 'Estado desconocido del proveedor'],
    ['constructor', 'Estado desconocido del proveedor'],
    ['toString', 'Estado desconocido del proveedor'],
    ['__proto__', 'Estado desconocido del proveedor'],
  ])('%s → error', async (s, detail) => {
    expect(await withSteps([state(s)]).p.connection()).toEqual({ state: 'error', detail })
  })

  it('notAuthorized → pide el QR y lo envuelve', async () => {
    const { p, calls } = withSteps([
      state('notAuthorized'),
      { status: 200, body: { type: 'qrCode', message: 'AAAA' } },
    ])
    expect(await p.connection()).toEqual({
      state: 'waiting_qr',
      qr: { image: 'data:image/png;base64,AAAA', expiresAt: null },
    })
    expect(calls[1]!.url).toBe('http://x.test/waInstance7103000001/qr/tok-prueba')
  })

  it('qr alreadyLogged → connected', async () => {
    const { p } = withSteps([
      state('notAuthorized'),
      { status: 200, body: { type: 'alreadyLogged', message: 'x' } },
    ])
    expect(await p.connection()).toEqual({ state: 'connected' })
  })

  it('qr con type error → error en lenguaje llano', async () => {
    const { p } = withSteps([
      state('notAuthorized'),
      { status: 200, body: { type: 'error', message: 'boom' } },
    ])
    expect(await p.connection()).toMatchObject({ state: 'error' })
  })

  it('QR > 200 KB → error', async () => {
    const { p } = withSteps([
      state('notAuthorized'),
      { status: 200, body: { type: 'qrCode', message: 'A'.repeat(200 * 1024 + 1) } },
    ])
    expect(await p.connection()).toMatchObject({ state: 'error' })
  })

  it('fallo HTTP del QR → waiting_qr con qr null', async () => {
    const { p } = withSteps([state('notAuthorized'), { status: 500 }])
    expect(await p.connection()).toEqual({ state: 'waiting_qr', qr: null })
  })

  it.each([
    [401, 'Token inválido'],
    [403, 'Token inválido'],
    [500, 'El proveedor respondió HTTP 500'],
  ])('HTTP %i en el estado → %s', async (status, detail) => {
    expect(await withSteps([{ status }]).p.connection()).toEqual({ state: 'error', detail })
  })

  it('red o timeout → error sin token y sin lanzar', async () => {
    const r = await withSteps([new Error('fallo en /getStateInstance/tok-prueba')]).p.connection()
    expect(r).toEqual({ state: 'error', detail: 'Sin respuesta del proveedor' })
    expect(JSON.stringify(r)).not.toContain('tok-prueba')
  })
})

describe('GreenApiProvider.send: grupos', () => {
  const G = '120363430624584328@g.us'

  it('manda tal cual al grupo, sin comprobar el número', async () => {
    const { p, calls } = withSteps([{ status: 200, body: { idMessage: 'A' } }])
    expect(await send(p, G)).toEqual({ kind: 'accepted', providerMessageId: `${G}|A` })
    expect(methods(calls)).toEqual(['sendMessage'])
    expect(calls[0]!.body).toEqual({ chatId: G, message: 'Hola' })
  })

  it('un 5xx del grupo sigue siendo transient', async () => {
    const { p } = withSteps([{ status: 503 }])
    expect(await send(p, G)).toEqual({ kind: 'transient', detail: 'HTTP 503' })
  })

  it('el estado se consulta con el chatId del grupo', async () => {
    const { p, calls } = withSteps([{ status: 200, body: { statusMessage: 'delivered' } }])
    expect(await p.getStatus(`${G}|A`)).toBe('sent')
    expect(calls[0]!.body).toEqual({ chatId: G, idMessage: 'A' })
  })
})
