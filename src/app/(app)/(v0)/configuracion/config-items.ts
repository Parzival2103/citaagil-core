import { areaOn, type PlanName } from '@/lib/plan'

export type ConfigItem = { href: string; label: string; hint: string }

const EMPRESA: ConfigItem = {
  href: '/configuracion/empresa',
  label: 'Empresa',
  hint: 'Datos del negocio y documentos',
}
const APARIENCIA: ConfigItem = {
  href: '/configuracion/apariencia',
  label: 'Apariencia',
  hint: 'Color, logo y esquema',
}
const POLITICAS: ConfigItem = {
  href: '/configuracion/politicas',
  label: 'Políticas',
  hint: 'Horas de apartado, anticipo, liquidación y descuento',
}
const SALONES: ConfigItem = {
  href: '/configuracion/salones',
  label: 'Salones',
  hint: 'Salones, capacidad y cómo se rentan',
}
const CATALOGO: ConfigItem = {
  href: '/configuracion/catalogo',
  label: 'Catálogo',
  hint: 'Paquetes y servicios',
}
const EQUIPO: ConfigItem = {
  href: '/configuracion/equipo',
  label: 'Equipo',
  hint: 'Usuarios, roles y teléfonos de aviso',
}
const PLANTILLAS: ConfigItem = {
  href: '/configuracion/plantillas-whatsapp',
  label: 'Plantillas de WhatsApp',
  hint: 'Texto y destinatarios de cada aviso',
}
const WHATSAPP: ConfigItem = {
  href: '/configuracion/whatsapp',
  label: 'WhatsApp',
  hint: 'Número que manda los avisos',
}

export function configItems(plan: PlanName): ConfigItem[] {
  const documents = areaOn(plan, 'documents')
  const catalog = areaOn(plan, 'catalog')
  return [
    {
      ...EMPRESA,
      hint: documents ? 'Datos del negocio y documentos' : 'Datos del negocio',
    },
    APARIENCIA,
    {
      ...POLITICAS,
      hint: catalog ? 'Horas de apartado, anticipo, liquidación y descuento' : 'Horas de apartado',
    },
    SALONES,
    ...(catalog ? [CATALOGO] : []),
    EQUIPO,
    ...(areaOn(plan, 'whatsapp') ? [PLANTILLAS, WHATSAPP] : []),
  ]
}

export const CONFIG_ITEMS: ConfigItem[] = configItems('max')
