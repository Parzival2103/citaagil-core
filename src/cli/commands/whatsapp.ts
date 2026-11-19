import { randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import type { WhatsAppDescription, WhatsAppProvider } from '@/modules/notifications/providers'

/** Diseño §5. La consola del operador lee este objeto con `--json`; nunca incluye token ni QR. */
export type WhatsAppStatus = {
  v: 1
  provider: WhatsAppDescription['provider']
  instance: string | null
  state: WhatsAppDescription['connection']['state']
  detail: string | null
  /** Id del grupo de avisos (`WHATSAPP_GROUP_ID`, avisos-del-sistema §7); no es un secreto. */
  group: string | null
}

type Describe = () => Promise<WhatsAppDescription>

/** Texto fijo de la prueba del grupo de avisos (`cli whatsapp group-test`). */
export const GROUP_TEST_BODY = 'Avisos de Cita Ágil conectados'

export async function whatsappStatus(
  describe: Describe,
  group?: string | null,
): Promise<WhatsAppStatus> {
  const d = await describe()
  return {
    v: 1,
    provider: d.provider,
    instance: d.instance,
    state: d.connection.state,
    detail: d.connection.state === 'error' ? d.connection.detail : null,
    group: group ?? null,
  }
}

export function whatsappStatusText(s: WhatsAppStatus): string {
  const lineas = [
    `Proveedor: ${s.provider}${s.instance ? ` · instancia ${s.instance}` : ''} · estado: ${s.state}`,
  ]
  if (s.detail) lineas.push(`Detalle: ${s.detail}`)
  lineas.push(`Grupo: ${s.group ?? 'sin grupo'}`)
  return lineas.join('\n')
}

type GroupTestInput = {
  group: string | null | undefined
  provider: Pick<WhatsAppProvider, 'send'>
  timeoutMs: number
}

/**
 * Envío directo del operador al grupo de avisos: no pasa por la tabla ni por el trabajo. `code` 0 solo si
 * el proveedor lo aceptó. La línea nunca lleva token (los proveedores no lo incluyen en `detail`).
 */
export async function whatsappGroupTest(i: GroupTestInput): Promise<{ code: 0 | 1; line: string }> {
  if (!i.group) return { code: 1, line: 'Sin grupo configurado' }
  const r = await i.provider.send({
    to: i.group,
    body: GROUP_TEST_BODY,
    idempotencyKey: randomUUID(),
    timeoutMs: i.timeoutMs,
  })
  switch (r.kind) {
    case 'accepted':
      return { code: 0, line: 'accepted' }
    case 'rejected':
      return { code: 1, line: `rejected ${r.code}: ${r.detail}` }
    case 'throttled':
      return { code: 1, line: 'throttled' }
    case 'transient':
      return { code: 1, line: `transient: ${r.detail}` }
    case 'uncertain':
      return { code: 1, line: `uncertain: ${r.detail}` }
  }
}

type Entorno = {
  env: { WHATSAPP_GROUP_ID?: string | undefined; WHATSAPP_HTTP_TIMEOUT_MS: number }
  provider: () => Pick<WhatsAppProvider, 'send'>
}

/**
 * `cli whatsapp status [--json]` y `cli whatsapp group-test`. `status` sale 0 con cualquier estado; 1 solo
 * si falla la configuración. `group-test` sale 0 si el grupo aceptó el mensaje y 1 si no.
 */
export async function whatsappCommand(
  argv: string[],
  describe?: Describe,
  entorno?: Entorno,
): Promise<number> {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { json: { type: 'boolean', default: false } },
  })
  const sub = positionals[0]
  if (sub !== 'status' && sub !== 'group-test') {
    console.error('Uso: cli whatsapp <status [--json]|group-test>')
    return 1
  }
  // Importar al vuelo: `@/lib/config` lanza si el entorno es inválido, y ese mensaje no incluye secretos.
  const { env } = entorno ?? (await import('@/lib/config'))
  if (sub === 'group-test') {
    const provider = entorno
      ? entorno.provider()
      : (await import('@/modules/notifications/providers')).getWhatsAppProvider()
    const r = await whatsappGroupTest({
      group: env.WHATSAPP_GROUP_ID,
      provider,
      timeoutMs: env.WHATSAPP_HTTP_TIMEOUT_MS,
    })
    if (r.code === 0) console.log(r.line)
    else console.error(r.line)
    return r.code
  }
  const fn = describe ?? (await import('@/modules/notifications/providers')).describeWhatsApp
  const s = await whatsappStatus(fn, env.WHATSAPP_GROUP_ID)
  console.log(values.json ? JSON.stringify(s) : whatsappStatusText(s))
  return 0
}
