import { env } from '@/lib/config'
import { fakeProvider } from './fake'
import { greenapiProvider } from './greenapi'
import { lebytekProvider } from './lebytek'
import type { ConnectionState, WhatsAppProvider } from './types'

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

export type WhatsAppDescription = {
  provider: 'fake' | 'lebytek' | 'greenapi'
  /** Identificador de la instancia en el proveedor (no secreto); nunca token ni URL. */
  instance: string | null
  simulated: boolean
  connection: ConnectionState
}

type DescribeEnv = Pick<
  typeof env,
  'APP_MODE' | 'WHATSAPP_PROVIDER' | 'LEBYTEK_INSTANCE_ID' | 'GREENAPI_ID_INSTANCE'
>

/** Variante testeable de `describeWhatsApp`: recibe el subconjunto de entorno y el proveedor. */
export async function describeWhatsAppWith(
  e: Partial<DescribeEnv> & Pick<DescribeEnv, 'APP_MODE' | 'WHATSAPP_PROVIDER'>,
  provider: WhatsAppProvider,
): Promise<WhatsAppDescription> {
  if (e.WHATSAPP_PROVIDER === 'fake') {
    // En producción el proveedor simulado significa que aún no hay número configurado.
    return e.APP_MODE === 'production'
      ? {
          provider: 'fake',
          instance: null,
          simulated: false,
          connection: { state: 'unconfigured' },
        }
      : { provider: 'fake', instance: null, simulated: true, connection: { state: 'connected' } }
  }
  const instance =
    e.WHATSAPP_PROVIDER === 'greenapi'
      ? (e.GREENAPI_ID_INSTANCE ?? null)
      : (e.LEBYTEK_INSTANCE_ID ?? null)
  return {
    provider: e.WHATSAPP_PROVIDER,
    instance,
    simulated: false,
    connection: await provider.connection(),
  }
}

/** Proveedor, instancia y estado de conexión de esta instalación (CLI y Configuración → WhatsApp). */
export function describeWhatsApp(): Promise<WhatsAppDescription> {
  return describeWhatsAppWith(env, getWhatsAppProvider())
}
