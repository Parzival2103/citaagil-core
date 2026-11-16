import { env } from '@/lib/config'
import { fakeProvider } from './fake'
import { lebytekProvider } from './lebytek'
import type { WhatsAppProvider } from './types'

let lebytek: WhatsAppProvider | null = null

/** `WHATSAPP_PROVIDER=fake|lebytek` (§8.1); `parseEnv` ya exige las variables de Lebytek. */
export function getWhatsAppProvider(): WhatsAppProvider {
  if (env.WHATSAPP_PROVIDER === 'fake') return fakeProvider
  if (env.WHATSAPP_PROVIDER === 'greenapi') {
    throw new Error('WHATSAPP_PROVIDER=greenapi aún no tiene adaptador')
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
