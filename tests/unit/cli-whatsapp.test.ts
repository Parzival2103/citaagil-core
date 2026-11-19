import { describe, expect, it, vi } from 'vitest'
import {
  whatsappCommand,
  whatsappGroupTest,
  whatsappStatus,
  whatsappStatusText,
} from '@/cli/commands/whatsapp'
import { describeWhatsAppWith } from '@/modules/notifications/providers'
import type {
  ConnectionState,
  SendInput,
  SendResult,
  WhatsAppProvider,
} from '@/modules/notifications/providers'

function prov(connection: ConnectionState): WhatsAppProvider {
  return { connection: async () => connection } as unknown as WhatsAppProvider
}

describe('describeWhatsAppWith', () => {
  it('fake en producción: sin número configurado, no simulado', async () => {
    const r = await describeWhatsAppWith(
      { APP_MODE: 'production', WHATSAPP_PROVIDER: 'fake' },
      prov({ state: 'connected' }),
    )
    expect(r).toEqual({
      provider: 'fake',
      instance: null,
      simulated: false,
      connection: { state: 'unconfigured' },
    })
  })
  it.each(['rehearsal', 'dev'] as const)('fake en %s: simulado y conectado', async (APP_MODE) => {
    const r = await describeWhatsAppWith(
      { APP_MODE, WHATSAPP_PROVIDER: 'fake' },
      prov({ state: 'unconfigured' }),
    )
    expect(r).toEqual({
      provider: 'fake',
      instance: null,
      simulated: true,
      connection: { state: 'connected' },
    })
  })
  it('greenapi: instancia sin token y estado del proveedor', async () => {
    const r = await describeWhatsAppWith(
      {
        APP_MODE: 'production',
        WHATSAPP_PROVIDER: 'greenapi',
        GREENAPI_ID_INSTANCE: '1101',
        GREENAPI_API_TOKEN: 'tok-prueba',
      } as never,
      prov({ state: 'starting' }),
    )
    expect(r).toEqual({
      provider: 'greenapi',
      instance: '1101',
      simulated: false,
      connection: { state: 'starting' },
    })
    expect(JSON.stringify(r)).not.toContain('tok-prueba')
  })
  it('lebytek: instancia LEBYTEK_INSTANCE_ID', async () => {
    const r = await describeWhatsAppWith(
      { APP_MODE: 'production', WHATSAPP_PROVIDER: 'lebytek', LEBYTEK_INSTANCE_ID: 'abc' },
      prov({ state: 'connected' }),
    )
    expect(r).toMatchObject({
      provider: 'lebytek',
      instance: 'abc',
      simulated: false,
      connection: { state: 'connected' },
    })
  })
})

describe('whatsappStatus', () => {
  const base = { provider: 'greenapi' as const, instance: '1101', simulated: false }
  it('conectado: detail null', async () => {
    const r = await whatsappStatus(async () => ({ ...base, connection: { state: 'connected' } }))
    expect(r).toEqual({
      v: 1,
      provider: 'greenapi',
      instance: '1101',
      state: 'connected',
      detail: null,
      group: null,
    })
  })
  it('error: detail con el motivo', async () => {
    const r = await whatsappStatus(async () => ({
      ...base,
      connection: { state: 'error', detail: 'sin respuesta' },
    }))
    expect(r).toMatchObject({ state: 'error', detail: 'sin respuesta' })
  })
  it('waiting_qr: no incluye el QR', async () => {
    const r = await whatsappStatus(async () => ({
      ...base,
      connection: {
        state: 'waiting_qr',
        qr: { image: 'data:image/png;base64,AAAA', expiresAt: null },
      },
    }))
    expect(JSON.stringify(r)).not.toContain('AAAA')
    expect(r).toMatchObject({ state: 'waiting_qr', detail: null })
  })
  it('texto en español', () => {
    expect(
      whatsappStatusText({
        v: 1,
        provider: 'greenapi',
        instance: '1101',
        state: 'connected',
        detail: null,
        group: null,
      }),
    ).toBe('Proveedor: greenapi · instancia 1101 · estado: connected\nGrupo: sin grupo')
    expect(
      whatsappStatusText({
        v: 1,
        provider: 'fake',
        instance: null,
        state: 'error',
        detail: 'x',
        group: '120363430624584328@g.us',
      }),
    ).toBe('Proveedor: fake · estado: error\nDetalle: x\nGrupo: 120363430624584328@g.us')
  })
})

describe('whatsappStatus: grupo de avisos', () => {
  const desc = async () => ({
    provider: 'greenapi' as const,
    instance: '1101',
    simulated: false,
    connection: { state: 'connected' as const },
  })
  it('sin variable: group null', async () => {
    expect((await whatsappStatus(desc, undefined)).group).toBeNull()
    expect((await whatsappStatus(desc, null)).group).toBeNull()
  })
  it('con la variable: el id del grupo, y nunca un token', async () => {
    const r = await whatsappStatus(desc, '120363430624584328@g.us')
    expect(r.group).toBe('120363430624584328@g.us')
    expect(Object.keys(r).sort()).toEqual(['detail', 'group', 'instance', 'provider', 'state', 'v'])
    expect(JSON.stringify(r)).not.toMatch(/token/i)
  })
})

describe('whatsappGroupTest', () => {
  const GRUPO = '120363430624584328@g.us'
  function proveedor(result: SendResult) {
    const calls: SendInput[] = []
    const p = {
      send: async (i: SendInput) => {
        calls.push(i)
        return result
      },
    } as unknown as WhatsAppProvider
    return { p, calls }
  }
  it('sin grupo: sale 1 con «Sin grupo configurado» y no manda nada', async () => {
    const { p, calls } = proveedor({ kind: 'accepted', providerMessageId: 'x' })
    const r = await whatsappGroupTest({ group: null, provider: p, timeoutMs: 5000 })
    expect(r).toEqual({ code: 1, line: 'Sin grupo configurado' })
    expect(calls).toHaveLength(0)
  })
  it('con grupo: manda el texto fijo al grupo con su llave y sale 0', async () => {
    const { p, calls } = proveedor({ kind: 'accepted', providerMessageId: 'abc' })
    const r = await whatsappGroupTest({ group: GRUPO, provider: p, timeoutMs: 7000 })
    expect(r.code).toBe(0)
    expect(r.line).toBe('accepted')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      to: GRUPO,
      body: 'Avisos de Cita Ágil conectados',
      timeoutMs: 7000,
    })
    expect(calls[0]!.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })
  it('rechazado: sale 1 y dice el motivo sin secretos', async () => {
    const { p } = proveedor({ kind: 'rejected', code: 'INVALID_RECIPIENT', detail: 'no existe' })
    const r = await whatsappGroupTest({ group: GRUPO, provider: p, timeoutMs: 5000 })
    expect(r).toEqual({ code: 1, line: 'rejected INVALID_RECIPIENT: no existe' })
  })
  it.each([
    [{ kind: 'throttled' }, 'throttled'],
    [{ kind: 'transient', detail: 'sin red' }, 'transient: sin red'],
    [{ kind: 'uncertain', detail: 'timeout' }, 'uncertain: timeout'],
  ] as [SendResult, string][])('%j: sale 1', async (result, line) => {
    const { p } = proveedor(result)
    expect(await whatsappGroupTest({ group: GRUPO, provider: p, timeoutMs: 5000 })).toEqual({
      code: 1,
      line,
    })
  })
})

describe('whatsappCommand', () => {
  const desc = async () => ({
    provider: 'greenapi' as const,
    instance: '1101',
    simulated: false,
    connection: { state: 'connected' as const },
  })
  const hecho = (group: string | undefined) => ({
    env: { WHATSAPP_GROUP_ID: group, WHATSAPP_HTTP_TIMEOUT_MS: 4000 },
    provider: () =>
      ({
        send: async () => ({ kind: 'accepted', providerMessageId: 'm1' }),
      }) as unknown as WhatsAppProvider,
  })
  it('status --json incluye group', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const code = await whatsappCommand(['status', '--json'], desc, hecho('120363430624584328@g.us'))
    expect(code).toBe(0)
    expect(JSON.parse(String(log.mock.calls[0]![0]))).toMatchObject({
      group: '120363430624584328@g.us',
    })
    log.mockRestore()
  })
  it('status en texto trae la línea Grupo', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    await whatsappCommand(['status'], desc, hecho(undefined))
    expect(String(log.mock.calls[0]![0])).toContain('Grupo: sin grupo')
    log.mockRestore()
  })
  it('group-test con grupo: imprime accepted y sale 0', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const code = await whatsappCommand(['group-test'], desc, hecho('120363430624584328@g.us'))
    expect(code).toBe(0)
    expect(log).toHaveBeenCalledWith('accepted')
    log.mockRestore()
  })
  it('group-test sin grupo: «Sin grupo configurado» y sale 1', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const code = await whatsappCommand(['group-test'], desc, hecho(undefined))
    expect(code).toBe(1)
    expect(err).toHaveBeenCalledWith('Sin grupo configurado')
    err.mockRestore()
  })
})
