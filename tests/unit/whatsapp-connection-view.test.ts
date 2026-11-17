import { describe, expect, it } from 'vitest'
import { connectionView } from '@/app/(app)/(v0)/configuracion/whatsapp/connection-view'
import type { WhatsAppDescription } from '@/modules/notifications/providers'

const real = (
  provider: 'lebytek' | 'greenapi',
  connection: WhatsAppDescription['connection'],
): WhatsAppDescription => ({ provider, instance: '1101', simulated: false, connection })

const QR = { image: 'data:image/png;base64,iVBORw0KGgo=', expiresAt: null }

describe('connectionView (Configuración → WhatsApp, diseño §4)', () => {
  it('conectado: «Conectado» en verde y el proveedor', () => {
    expect(connectionView(real('greenapi', { state: 'connected' }))).toEqual({
      kind: 'connected',
      badge: { label: 'Conectado', tone: 'success' },
      provider: 'Green API',
      message: 'Los avisos salen desde este número.',
      refresh: false,
    })
    expect(connectionView(real('lebytek', { state: 'connected' }))).toMatchObject({
      provider: 'Lebytek',
    })
  })

  it('esperando QR con código: título, pasos, QR y refresco', () => {
    const view = connectionView(real('lebytek', { state: 'waiting_qr', qr: QR }))
    expect(view).toEqual({
      kind: 'waiting_qr',
      badge: { label: 'Sin vincular', tone: 'warning' },
      provider: 'Lebytek',
      message: 'Escanea este código con tu teléfono',
      steps: [
        'Abre WhatsApp en tu teléfono.',
        'Entra a Dispositivos vinculados.',
        'Toca Vincular un dispositivo y apunta la cámara a este código.',
      ],
      qr: QR.image,
      refresh: true,
    })
  })

  it('esperando QR sin código: no hay imagen, sigue refrescando', () => {
    const view = connectionView(real('greenapi', { state: 'waiting_qr', qr: null }))
    expect(view).toMatchObject({
      kind: 'waiting_qr',
      qr: null,
      refresh: true,
      pending: 'El código todavía no está listo. Toca «Actualizar código» en unos segundos.',
    })
  })

  it('iniciando: «Preparando tu número…» y refresco', () => {
    expect(connectionView(real('greenapi', { state: 'starting' }))).toEqual({
      kind: 'starting',
      badge: { label: 'Iniciando', tone: 'info' },
      provider: 'Green API',
      message: 'Preparando tu número…',
      refresh: true,
    })
  })

  it('error: el motivo y «Avísale al equipo de Cita Ágil»', () => {
    expect(
      connectionView(real('lebytek', { state: 'error', detail: 'El número está bloqueado' })),
    ).toEqual({
      kind: 'error',
      badge: { label: 'Con problema', tone: 'danger' },
      provider: 'Lebytek',
      message: 'El número está bloqueado',
      help: 'Avísale al equipo de Cita Ágil.',
      refresh: false,
    })
  })

  it('sin configurar: pide el alta al equipo, sin QR ni proveedor', () => {
    expect(
      connectionView({
        provider: 'fake',
        instance: null,
        simulated: false,
        connection: { state: 'unconfigured' },
      }),
    ).toEqual({
      kind: 'unconfigured',
      badge: { label: 'Sin configurar', tone: 'neutral' },
      provider: null,
      message:
        'Tu número de WhatsApp todavía no está dado de alta. Pídeselo al equipo de Cita Ágil.',
      refresh: false,
    })
  })

  it('simulado: modo de prueba, nunca «Conectado»', () => {
    const view = connectionView({
      provider: 'fake',
      instance: null,
      simulated: true,
      connection: { state: 'connected' },
    })
    expect(view).toEqual({
      kind: 'simulated',
      badge: { label: 'Simulado', tone: 'info' },
      provider: null,
      message: 'Modo de prueba: los avisos no salen por WhatsApp.',
      refresh: false,
    })
  })
})
