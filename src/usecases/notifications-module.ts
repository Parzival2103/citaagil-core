import type { Tx } from '@/lib/db'
import { areaOn, assertArea, currentPlan } from '@/lib/plan'

/** Con el área de WhatsApp apagada no nacen mensajes. */
export async function notificationsOn(_tx: Tx): Promise<boolean> {
  return areaOn(currentPlan().name, 'whatsapp')
}

/** Mensajes y plantillas reciben Forbidden si el plan no incluye avisos de WhatsApp. */
export async function assertNotificationsOn(): Promise<void> {
  assertArea(currentPlan().name, 'whatsapp')
}
