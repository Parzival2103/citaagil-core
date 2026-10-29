import { areaOn, type PlanName } from '@/lib/plan'

const MAS_ITEMS = ['Citas', 'Reportes', 'Mensajes', 'Configuración', 'Perfil'] as const

/** «Más» del prototipo. Mensajes sigue el área de WhatsApp; el resto es la propuesta fija. */
export function prototypeMasItems(plan: PlanName): string[] {
  return MAS_ITEMS.filter((item) => item !== 'Mensajes' || areaOn(plan, 'whatsapp'))
}
