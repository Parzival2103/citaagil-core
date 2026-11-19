import { isGroupChatId } from '../domain/group-id'
import { isTimeout, readJson } from './http'
import { toQrDataUrl } from './qr'
import type {
  ConnectionState,
  ProviderStatus,
  SendInput,
  SendResult,
  WhatsAppProvider,
} from './types'

const MESSAGE_STATUS: Record<string, ProviderStatus> = {
  sent: 'sent',
  delivered: 'sent',
  read: 'sent',
  failed: 'failed',
  noAccount: 'failed',
  pending: 'queued',
}

const INSTANCE_ERRORS: Record<string, string> = {
  blocked: 'El número está bloqueado por WhatsApp',
  yellowCard: 'WhatsApp restringió el número temporalmente',
  sleepMode: 'La instancia está dormida: abre WhatsApp en el teléfono',
}

/**
 * Prefijos a probar para un número de México: el formulario guarda 10 dígitos (o `52` + 10) y WhatsApp
 * conoce a veces `52` + 10 y a veces `521` + 10. Green API no lo adivina: `checkWhatsapp` dice cuál
 * existe, y solo a ese se le manda. Cualquier otro formato (otro país) va tal cual, sin comprobar.
 */
function candidatesOf(to: string): string[] {
  const digits = to.replace(/\D/g, '')
  const local =
    digits.length === 10
      ? digits
      : digits.length === 12 && digits.startsWith('52')
        ? digits.slice(2)
        : digits.length === 13 && digits.startsWith('521')
          ? digits.slice(3)
          : null
  if (local === null) return [digits]
  return digits.length === 13 ? [`521${local}`, `52${local}`] : [`52${local}`, `521${local}`]
}

/** Resultado de comprobar un número en WhatsApp: existe, no existe, o un fallo ya traducido. */
type Lookup = { kind: 'found' } | { kind: 'absent' } | { kind: 'failed'; result: SendResult }

/**
 * Green API (diseño §2). Sin `Idempotency-Key`: reintentar un `uncertain` puede duplicar el aviso,
 * por eso `idempotent: false`. `getStatus` solo recibe el id, así que `providerMessageId` se
 * guarda como `<chatId>|<idMessage>`.
 */
export function greenapiProvider(cfg: {
  baseUrl: string
  idInstance: string
  token: string
  /** Tope de `connection()` y `getStatus`; por omisión 15 s. */
  timeoutMs?: number
  fetchImpl?: typeof fetch
}): WhatsAppProvider {
  const doFetch = cfg.fetchImpl ?? fetch
  const timeoutMs = cfg.timeoutMs ?? 15_000
  const root = `${cfg.baseUrl.replace(/\/+$/, '')}/waInstance${encodeURIComponent(cfg.idInstance)}`
  const url = (method: string) => `${root}/${method}/${encodeURIComponent(cfg.token)}`
  const jsonPost = (body: unknown, ms: number): RequestInit => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  })

  // Prefijo ya resuelto por número (≤ 500). Solo se recuerda el que existe: un número ausente puede
  // darse de alta después y el siguiente aviso debe volver a comprobarlo.
  const resolved = new Map<string, string>()

  async function lookup(number: string, ms: number): Promise<Lookup> {
    let res: Response
    try {
      res = await doFetch(url('checkWhatsapp'), jsonPost({ phoneNumber: Number(number) }, ms))
    } catch {
      // Todavía no se mandó nada: reintentar es seguro, también si se acabó el tiempo.
      return {
        kind: 'failed',
        result: { kind: 'transient', detail: 'Sin respuesta del proveedor al comprobar el número' },
      }
    }
    if (res.status === 401 || res.status === 403)
      return {
        kind: 'failed',
        result: { kind: 'rejected', code: 'AUTH', detail: `HTTP ${res.status}` },
      }
    if (res.status === 429 || res.status === 466) {
      const retryAfter = Number(res.headers.get('retry-after'))
      return {
        kind: 'failed',
        result:
          Number.isFinite(retryAfter) && retryAfter > 0
            ? { kind: 'throttled', retryAfterSec: retryAfter }
            : { kind: 'throttled' },
      }
    }
    const exists = res.status === 200 ? (await readJson(res))?.existsWhatsapp : undefined
    if (typeof exists !== 'boolean')
      return {
        kind: 'failed',
        result: {
          kind: 'transient',
          detail: `No se pudo comprobar el número (HTTP ${res.status})`,
        },
      }
    return exists ? { kind: 'found' } : { kind: 'absent' }
  }

  async function fetchQr(): Promise<ConnectionState> {
    try {
      const res = await doFetch(url('qr'), { signal: AbortSignal.timeout(timeoutMs) })
      if (res.status !== 200) return { state: 'waiting_qr', qr: null }
      const json = await readJson(res)
      if (json?.type === 'alreadyLogged') return { state: 'connected' }
      if (json?.type !== 'qrCode' || typeof json.message !== 'string')
        return { state: 'error', detail: 'El proveedor no pudo generar el código QR' }
      const image = toQrDataUrl(json.message)
      if (!image.ok) return { state: 'error', detail: 'El código QR del proveedor no es válido' }
      return { state: 'waiting_qr', qr: { image: image.image, expiresAt: null } }
    } catch {
      return { state: 'waiting_qr', qr: null }
    }
  }

  return {
    idempotent: false,

    async connection(): Promise<ConnectionState> {
      try {
        const res = await doFetch(url('getStateInstance'), {
          signal: AbortSignal.timeout(timeoutMs),
        })
        if (res.status === 401 || res.status === 403)
          return { state: 'error', detail: 'Token inválido' }
        if (res.status !== 200)
          return { state: 'error', detail: `El proveedor respondió HTTP ${res.status}` }
        const state = (await readJson(res))?.stateInstance
        if (state === 'authorized') return { state: 'connected' }
        if (state === 'notAuthorized') return await fetchQr()
        if (state === 'starting') return { state: 'starting' }
        const detail =
          typeof state === 'string' && Object.hasOwn(INSTANCE_ERRORS, state)
            ? INSTANCE_ERRORS[state]
            : undefined
        return { state: 'error', detail: detail ?? 'Estado desconocido del proveedor' }
      } catch {
        return { state: 'error', detail: 'Sin respuesta del proveedor' }
      }
    },

    async send(input: SendInput): Promise<SendResult> {
      let chatId: string
      if (isGroupChatId(input.to)) {
        chatId = input.to
      } else {
        const candidates = candidatesOf(input.to)
        const memo = candidates.join(',')
        let target: string | null = resolved.get(memo) ?? null
        if (target === null && candidates.length === 1) {
          target = candidates[0]!
        } else if (target === null) {
          for (const candidate of candidates) {
            const found = await lookup(candidate, input.timeoutMs)
            if (found.kind === 'failed') return found.result
            if (found.kind === 'found') {
              target = candidate
              if (resolved.size >= 500) resolved.clear()
              resolved.set(memo, candidate)
              break
            }
          }
          if (target === null)
            return {
              kind: 'rejected',
              code: 'INVALID_RECIPIENT',
              detail: 'El número no tiene WhatsApp',
            }
        }
        chatId = `${target}@c.us`
      }
      let res: Response
      try {
        res = await doFetch(
          url('sendMessage'),
          jsonPost({ chatId, message: input.body }, input.timeoutMs),
        )
      } catch (e) {
        if (isTimeout(e))
          return { kind: 'uncertain', detail: 'Sin respuesta del proveedor a tiempo' }
        // No se reenvía `e.message`: la URL de Green API lleva el token.
        return { kind: 'transient', detail: 'Error de red con el proveedor' }
      }
      if (res.status === 200) {
        const id = (await readJson(res))?.idMessage
        return typeof id === 'string' && id
          ? { kind: 'accepted', providerMessageId: `${chatId}|${id}` }
          : { kind: 'uncertain', detail: 'Respuesta 200 sin idMessage' }
      }
      const detail = `HTTP ${res.status}`
      if (res.status === 401 || res.status === 403)
        return { kind: 'rejected', code: 'AUTH', detail }
      if (res.status === 429 || res.status === 466) {
        const retryAfter = Number(res.headers.get('retry-after'))
        return Number.isFinite(retryAfter) && retryAfter > 0
          ? { kind: 'throttled', retryAfterSec: retryAfter }
          : { kind: 'throttled' }
      }
      if (res.status >= 500) return { kind: 'transient', detail }
      return { kind: 'rejected', code: 'VALIDATION', detail }
    },

    async getStatus(providerMessageId: string): Promise<ProviderStatus> {
      const cut = providerMessageId.indexOf('|')
      if (cut <= 0 || cut === providerMessageId.length - 1) return 'unknown'
      const chatId = providerMessageId.slice(0, cut)
      const idMessage = providerMessageId.slice(cut + 1)
      try {
        const res = await doFetch(url('getMessage'), jsonPost({ chatId, idMessage }, timeoutMs))
        if (res.status !== 200) return 'unknown'
        const status = (await readJson(res))?.statusMessage
        // `Object.hasOwn`: un `statusMessage` como `constructor` no debe leer lo heredado de Object.
        return typeof status === 'string' && Object.hasOwn(MESSAGE_STATUS, status)
          ? MESSAGE_STATUS[status]!
          : 'unknown'
      } catch {
        return 'unknown'
      }
    },
  }
}
