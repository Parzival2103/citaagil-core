import type { WhatsAppDescription } from '@/modules/notifications/providers'

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'
type Base = {
  badge: { label: string; tone: Tone }
  /** Nombre del proveedor real; `null` con el simulado. */
  provider: 'Lebytek' | 'Green API' | null
  message: string
  /** La página se vuelve a pedir sola cada 15 s mientras espera (diseño §4). */
  refresh: boolean
}

export type ConnectionView =
  | (Base & { kind: 'connected' })
  | (Base & { kind: 'waiting_qr'; steps: string[]; qr: string; pending?: undefined })
  | (Base & { kind: 'waiting_qr'; steps: string[]; qr: null; pending: string })
  | (Base & { kind: 'starting' })
  | (Base & { kind: 'error'; help: string })
  | (Base & { kind: 'unconfigured' })
  | (Base & { kind: 'simulated' })

const PROVIDER_LABEL = { lebytek: 'Lebytek', greenapi: 'Green API' } as const

const STEPS = [
  'Abre WhatsApp en tu teléfono.',
  'Entra a Dispositivos vinculados.',
  'Toca Vincular un dispositivo y apunta la cámara a este código.',
]

/** Textos y tono de Configuración → WhatsApp para cada estado (diseño §4). Solo datos, sin JSX. */
export function connectionView(d: WhatsAppDescription): ConnectionView {
  if (d.simulated) {
    return {
      kind: 'simulated',
      badge: { label: 'Simulado', tone: 'info' },
      provider: null,
      message: 'Modo de prueba: los avisos no salen por WhatsApp.',
      refresh: false,
    }
  }
  const c = d.connection
  if (c.state === 'unconfigured' || d.provider === 'fake') {
    return {
      kind: 'unconfigured',
      badge: { label: 'Sin configurar', tone: 'neutral' },
      provider: null,
      message:
        'Tu número de WhatsApp todavía no está dado de alta. Pídeselo al equipo de Cita Ágil.',
      refresh: false,
    }
  }
  const provider = PROVIDER_LABEL[d.provider]
  switch (c.state) {
    case 'connected':
      return {
        kind: 'connected',
        badge: { label: 'Conectado', tone: 'success' },
        provider,
        message: 'Los avisos salen desde este número.',
        refresh: false,
      }
    case 'waiting_qr': {
      const base = {
        kind: 'waiting_qr',
        badge: { label: 'Sin vincular', tone: 'warning' },
        provider,
        message: 'Escanea este código con tu teléfono',
        refresh: true,
      } as const
      return c.qr
        ? { ...base, steps: [...STEPS], qr: c.qr.image }
        : {
            ...base,
            steps: [...STEPS],
            qr: null,
            pending: 'El código todavía no está listo. Toca «Actualizar código» en unos segundos.',
          }
    }
    case 'starting':
      return {
        kind: 'starting',
        badge: { label: 'Iniciando', tone: 'info' },
        provider,
        message: 'Preparando tu número…',
        refresh: true,
      }
    case 'error':
      return {
        kind: 'error',
        badge: { label: 'Con problema', tone: 'danger' },
        provider,
        message: c.detail,
        help: 'Avísale al equipo de Cita Ágil.',
        refresh: false,
      }
  }
}
