export type SendInput = { to: string; body: string; idempotencyKey: string; timeoutMs: number }

export type SendResult =
  | { kind: 'accepted'; providerMessageId: string }
  | { kind: 'rejected'; code: 'INVALID_RECIPIENT' | 'AUTH' | 'VALIDATION'; detail: string }
  | { kind: 'throttled'; retryAfterSec?: number }
  | { kind: 'transient'; detail: string }
  | { kind: 'uncertain'; detail: string }

export type ProviderStatus = 'queued' | 'sent' | 'failed' | 'unknown'

/** Estado de conexión del número (diseño §3). El QR llega como data URL. */
export type ConnectionState =
  | { state: 'connected' }
  | { state: 'waiting_qr'; qr: { image: string; expiresAt: string | null } | null }
  | { state: 'starting' }
  | { state: 'error'; detail: string }
  | { state: 'unconfigured' }

/** §8.1. Solo servidor. */
export interface WhatsAppProvider {
  send(input: SendInput): Promise<SendResult>
  getStatus(providerMessageId: string): Promise<ProviderStatus>
  /** `true` si el proveedor deduplica por `idempotencyKey`; si no, un `uncertain` no se reintenta solo. */
  readonly idempotent: boolean
  /** Nunca lanza: cualquier fallo es `{ state: 'error', detail }` sin el token. */
  connection(): Promise<ConnectionState>
}
