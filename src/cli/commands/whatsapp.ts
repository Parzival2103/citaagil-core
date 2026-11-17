import { parseArgs } from 'node:util'
import type { WhatsAppDescription } from '@/modules/notifications/providers'

/** Diseño §5. La consola del operador lee este objeto con `--json`; nunca incluye token ni QR. */
export type WhatsAppStatus = {
  v: 1
  provider: WhatsAppDescription['provider']
  instance: string | null
  state: WhatsAppDescription['connection']['state']
  detail: string | null
}

type Describe = () => Promise<WhatsAppDescription>

export async function whatsappStatus(describe: Describe): Promise<WhatsAppStatus> {
  const d = await describe()
  return {
    v: 1,
    provider: d.provider,
    instance: d.instance,
    state: d.connection.state,
    detail: d.connection.state === 'error' ? d.connection.detail : null,
  }
}

export function whatsappStatusText(s: WhatsAppStatus): string {
  const lineas = [
    `Proveedor: ${s.provider}${s.instance ? ` · instancia ${s.instance}` : ''} · estado: ${s.state}`,
  ]
  if (s.detail) lineas.push(`Detalle: ${s.detail}`)
  return lineas.join('\n')
}

/** `cli whatsapp status [--json]`. Sale 0 con cualquier estado; 1 solo si falla la configuración. */
export async function whatsappCommand(argv: string[], describe?: Describe): Promise<number> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { json: { type: 'boolean', default: false } },
  })
  if (positionals[0] !== 'status') {
    console.error('Uso: cli whatsapp status [--json]')
    return 1
  }
  // Importar al vuelo: `@/lib/config` lanza si el entorno es inválido, y ese mensaje no incluye secretos.
  const fn = describe ?? (await import('@/modules/notifications/providers')).describeWhatsApp
  const s = await whatsappStatus(fn)
  console.log(values.json ? JSON.stringify(s) : whatsappStatusText(s))
  return 0
}
