import { env } from '@/lib/config'
import { fakeProvider } from './fake'
import { greenapiProvider } from './greenapi'
import { lebytekProvider } from './lebytek'
import type { WhatsAppProvider } from './types'

let lebytek: WhatsAppProvider | null = null
let greenapi: WhatsAppProvider | null = null

/** `WHATSAPP_PROVIDER=fake|lebytek|greenapi` (§8.1); `parseEnv` ya exige las variables del proveedor elegido. */
export function getWhatsAppProvider(): WhatsAppProvider {
  if (env.WHATSAPP_PROVIDER === 'fake') return fakeProvider
  if (env.WHATSAPP_PROVIDER === 'greenapi') {
    greenapi ??= greenapiProvider({
      baseUrl: env.GREENAPI_API_URL!,
      idInstance: env.GREENAPI_ID_INSTANCE!,
      token: env.GREENAPI_API_TOKEN!,
      timeoutMs: env.WHATSAPP_HTTP_TIMEOUT_MS,
    })
    return greenapi
  }
  lebytek ??= lebytekProvider({
    baseUrl: env.LEBYTEK_API_URL!,
    token: env.LEBYTEK_API_TOKEN!,
    instanceId: env.LEBYTEK_INSTANCE_ID!,
    timeoutMs: env.WHATSAPP_HTTP_TIMEOUT_MS,
  })
  return lebytek
}

export type {
  ConnectionState,
  ProviderStatus,
  SendInput,
  SendResult,
  WhatsAppProvider,
} from './types'
