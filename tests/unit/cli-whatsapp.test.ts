import { describe, expect, it } from 'vitest'
import { whatsappStatus, whatsappStatusText } from '@/cli/commands/whatsapp'
import { describeWhatsAppWith } from '@/modules/notifications/providers'
import type { ConnectionState, WhatsAppProvider } from '@/modules/notifications/providers'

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
      }),
    ).toBe('Proveedor: greenapi · instancia 1101 · estado: connected')
    expect(
      whatsappStatusText({ v: 1, provider: 'fake', instance: null, state: 'error', detail: 'x' }),
    ).toBe('Proveedor: fake · estado: error\nDetalle: x')
  })
})
