import { toQrDataUrl } from './qr'
import type {
  ConnectionState,
  ProviderStatus,
  SendInput,
  SendResult,
  WhatsAppProvider,
} from './types'

const STATUSES = new Set<ProviderStatus>(['queued', 'sent', 'failed'])

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await res.json()
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function publicIdOf(json: Record<string, unknown> | null): string | null {
  const direct = json?.publicId
  if (typeof direct === 'string' && direct) return direct
  const data = json?.data
  if (data && typeof data === 'object') {
    const nested = (data as Record<string, unknown>).publicId
    if (typeof nested === 'string' && nested) return nested
  }
  return null
}

function isTimeout(e: unknown): boolean {
  return e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
}

/**
 * Contrato Lebytek (`waapi-api-contract.md`): `POST /messages` → `202 { publicId }`; la misma
 * `Idempotency-Key` durante 24 h devuelve el mismo `publicId`. Un timeout es `uncertain`: el envío
 * pudo llegar, y solo se reintenta con la misma clave (§8.1 consecuencia c).
 */
export function lebytekProvider(cfg: {
  baseUrl: string
  token: string
  instanceId: string
  /** Tope de `connection()`; por omisión 15 s. */
  timeoutMs?: number
  fetchImpl?: typeof fetch
}): WhatsAppProvider {
  const doFetch = cfg.fetchImpl ?? fetch
  const base = cfg.baseUrl.replace(/\/+$/, '')
  const timeoutMs = cfg.timeoutMs ?? 15_000
  const authHeaders = { Authorization: `Bearer ${cfg.token}`, Accept: 'application/json' }
  const instanceUrl = `${base}/instances/${encodeURIComponent(cfg.instanceId)}`
  const noResponse: ConnectionState = { state: 'error', detail: 'Sin respuesta del proveedor' }

  async function fetchQr(): Promise<ConnectionState> {
    try {
      const res = await doFetch(`${instanceUrl}/qr`, {
        headers: authHeaders,
        signal: AbortSignal.timeout(timeoutMs),
      })
      // 409 «already authorized»: el número ya quedó vinculado.
      if (res.status === 409) return { state: 'connected' }
      if (res.status !== 200) return { state: 'waiting_qr', qr: null }
      const json = await readJson(res)
      if (typeof json?.qr !== 'string') return { state: 'waiting_qr', qr: null }
      const image = toQrDataUrl(json.qr)
      if (!image.ok) return { state: 'error', detail: 'El código QR del proveedor no es válido' }
      const expiresAt = typeof json.expiresAt === 'string' ? json.expiresAt : null
      return { state: 'waiting_qr', qr: { image: image.image, expiresAt } }
    } catch {
      return { state: 'waiting_qr', qr: null }
    }
  }

  return {
    idempotent: true,

    async connection(): Promise<ConnectionState> {
      try {
        const res = await doFetch(instanceUrl, {
          headers: authHeaders,
          signal: AbortSignal.timeout(timeoutMs),
        })
        if (res.status === 401 || res.status === 403)
          return { state: 'error', detail: 'Token inválido' }
        if (res.status !== 200)
          return { state: 'error', detail: `El proveedor respondió HTTP ${res.status}` }
        const status = (await readJson(res))?.status
        switch (status) {
          case 'authorized':
            return { state: 'connected' }
          case 'provisioning':
            return { state: 'starting' }
          case 'waiting_qr':
          case 'configuring':
            return await fetchQr()
          case 'failed':
            return { state: 'error', detail: 'La instancia falló en el proveedor' }
          case 'deleted':
            return { state: 'error', detail: 'La instancia fue borrada en el proveedor' }
          default:
            return { state: 'error', detail: 'Estado desconocido del proveedor' }
        }
      } catch {
        return noResponse
      }
    },

    async send(input: SendInput): Promise<SendResult> {
      let res: Response
      try {
        res = await doFetch(`${base}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.token}`,
            'Idempotency-Key': input.idempotencyKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            recipient: input.to,
            body: input.body,
            instancePublicId: cfg.instanceId,
          }),
          signal: AbortSignal.timeout(input.timeoutMs),
        })
      } catch (e) {
        if (isTimeout(e))
          return { kind: 'uncertain', detail: 'Sin respuesta del proveedor a tiempo' }
        return { kind: 'transient', detail: e instanceof Error ? e.message : 'Error de red' }
      }
      if (res.status >= 200 && res.status < 300) {
        const id = publicIdOf(await readJson(res))
        return id
          ? { kind: 'accepted', providerMessageId: id }
          : { kind: 'uncertain', detail: `Respuesta ${res.status} sin publicId` }
      }
      const detail = `HTTP ${res.status}`
      if (res.status === 401 || res.status === 403)
        return { kind: 'rejected', code: 'AUTH', detail }
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after'))
        return Number.isFinite(retryAfter) && retryAfter > 0
          ? { kind: 'throttled', retryAfterSec: retryAfter }
          : { kind: 'throttled' }
      }
      if (res.status >= 500) return { kind: 'transient', detail }
      return { kind: 'rejected', code: 'VALIDATION', detail }
    },

    async getStatus(providerMessageId: string): Promise<ProviderStatus> {
      try {
        const res = await doFetch(`${base}/messages/${encodeURIComponent(providerMessageId)}`, {
          headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(15_000),
        })
        if (res.status !== 200) return 'unknown'
        const status = (await readJson(res))?.status
        return typeof status === 'string' && STATUSES.has(status as ProviderStatus)
          ? (status as ProviderStatus)
          : 'unknown'
      } catch {
        return 'unknown'
      }
    },
  }
}
