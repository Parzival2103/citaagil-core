import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'
import type { ProviderStatus, SendInput, SendResult, WhatsAppProvider } from './types'

/** Guion para pruebas (§8.1 `FakeProvider`): sin guion, acepta y reporta `sent`. */
let sendScript: SendResult[] = []
let statusScript: ProviderStatus[] = []
let calls: SendInput[] = []
let nextHook: (() => Promise<void>) | null = null

export function scriptFakeSends(results: SendResult[]): void {
  sendScript = [...results]
}
export function scriptFakeStatuses(statuses: ProviderStatus[]): void {
  statusScript = [...statuses]
}
export function fakeCalls(): SendInput[] {
  return [...calls]
}
/** Corre `fn` dentro del siguiente `send`, antes de responder (simula un cambio durante la llamada). */
export function onNextFakeSend(fn: () => Promise<void>): void {
  nextHook = fn
}
export function resetFakeProvider(): void {
  nextHook = null
  sendScript = []
  statusScript = []
  calls = []
}

export const fakeProvider: WhatsAppProvider = {
  idempotent: true,
  async connection() {
    return { state: 'connected' }
  },
  async send(input) {
    calls.push(input)
    const hook = nextHook
    nextHook = null
    if (hook) await hook()
    const scripted = sendScript.shift()
    if (scripted && scripted.kind !== 'accepted') return scripted
    // Misma clave → mismo id, como la idempotencia de 24 h del proveedor real.
    const row = await prisma.fakeWhatsAppMessage.upsert({
      where: { idempotencyKey: input.idempotencyKey },
      create: {
        idempotencyKey: input.idempotencyKey,
        recipient: input.to,
        body: input.body,
        providerMessageId:
          scripted?.kind === 'accepted' ? scripted.providerMessageId : `fake-${randomUUID()}`,
      },
      update: {},
    })
    return { kind: 'accepted', providerMessageId: row.providerMessageId }
  },
  async getStatus() {
    return statusScript.shift() ?? 'sent'
  },
}
