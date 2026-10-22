export type SendInput = { to: string; body: string; idempotencyKey: string; timeoutMs: number }

export type SendResult =
  | { kind: 'accepted'; providerMessageId: string }
  | { kind: 'rejected'; code: 'INVALID_RECIPIENT' | 'AUTH' | 'VALIDATION'; detail: string }
  | { kind: 'throttled'; retryAfterSec?: number }
  | { kind: 'transient'; detail: string }
  | { kind: 'uncertain'; detail: string }

export type ProviderStatus = 'queued' | 'sent' | 'failed' | 'unknown'

/** §8.1. Solo servidor. */
export interface WhatsAppProvider {
  send(input: SendInput): Promise<SendResult>
  getStatus(providerMessageId: string): Promise<ProviderStatus>
}
