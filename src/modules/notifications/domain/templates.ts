import { formatLongDate } from '@/lib/calendar-format'
import { instantToLocal } from '@/lib/time'

/** §8.1: las cinco plantillas de aviso de cita. */
export const TEMPLATE_KEYS = [
  'appointment.created',
  'appointment.h1',
  'appointment.m30',
  'appointment.start',
  'appointment.rescheduled',
] as const
export type TemplateKey = (typeof TEMPLATE_KEYS)[number]

/** Mismo texto que siembra la migración de V5 (decisión 13 del alcance). */
export const MESSAGE_TEMPLATE_DEFAULTS: Record<TemplateKey, string> = {
  'appointment.created':
    'Nueva cita: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}) el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}. Atiende {{vendedor.nombre}}.',
  'appointment.h1':
    'En 1 hora: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.',
  'appointment.m30':
    'En 30 minutos: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.',
  'appointment.start':
    'Es la hora: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}), {{salon.nombre}}.',
  'appointment.rescheduled':
    'Cita reprogramada: {{cita.tipo}} con {{cliente.nombre}}, ahora el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}.',
}

/** §8.1: variables cerradas. */
export const TEMPLATE_VARIABLES = [
  'cliente.nombre',
  'cliente.telefono',
  'cita.fecha',
  'cita.hora',
  'cita.tipo',
  'salon.nombre',
  'vendedor.nombre',
  'evento.fechaInteres',
] as const
export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number]

/** Nombre que se lee en el selector. Al insertar, el texto guarda el marcador `{{…}}`. */
export const VARIABLE_LABEL: Record<TemplateVariable, string> = {
  'cliente.nombre': 'Nombre de cliente',
  'cliente.telefono': 'Teléfono del cliente',
  'cita.fecha': 'Fecha de la cita',
  'cita.hora': 'Hora de la cita',
  'cita.tipo': 'Tipo de cita',
  'salon.nombre': 'Nombre del salón',
  'vendedor.nombre': 'Nombre del vendedor',
  'evento.fechaInteres': 'Fecha de interés',
}
export type TemplateValues = Record<TemplateVariable, string>

const MARKER = /\{\{\s*([^{}\s]+)\s*\}\}/g
const KNOWN = new Set<string>(TEMPLATE_VARIABLES)

export function unknownVariables(body: string): string[] {
  const found = [...body.matchAll(MARKER)].map((m) => m[1] ?? '')
  return [...new Set(found.filter((v) => !KNOWN.has(v)))]
}

export function renderTemplate(body: string, values: TemplateValues): string {
  return body.replace(MARKER, (_, name: string) =>
    KNOWN.has(name) ? values[name as TemplateVariable] : '',
  )
}

/** Decisión 13: cada variable produce texto; lo que falta usa su respaldo. */
export function templateValues(p: {
  customerName: string
  customerPhone: string
  startsAt: Date
  timeZone: string
  kind: 'VISIT' | 'CALL'
  venueName: string | null
  sellerName: string
  interestDate: string | null
}): TemplateValues {
  const local = instantToLocal(p.startsAt, p.timeZone)
  return {
    'cliente.nombre': p.customerName,
    'cliente.telefono': p.customerPhone,
    'cita.fecha': formatLongDate(local.date),
    'cita.hora': local.time,
    'cita.tipo': p.kind === 'CALL' ? 'Llamada' : 'Visita',
    'salon.nombre': p.venueName ?? 'sin salón',
    'vendedor.nombre': p.sellerName,
    'evento.fechaInteres': p.interestDate ? formatLongDate(p.interestDate) : 'sin fecha',
  }
}

/** Vista previa del editor (Configuración → Plantillas de WhatsApp). */
export const SAMPLE_VALUES: TemplateValues = {
  'cliente.nombre': 'María Fernanda López',
  'cliente.telefono': '6645550101',
  'cita.fecha': 'jueves 22 de octubre de 2026',
  'cita.hora': '17:30',
  'cita.tipo': 'Visita',
  'salon.nombre': 'Salón Jardín',
  'vendedor.nombre': 'Laura',
  'evento.fechaInteres': 'sábado 12 de diciembre de 2026',
}

export const TEMPLATE_LABEL: Record<TemplateKey, string> = {
  'appointment.created': 'Al registrar',
  'appointment.h1': '1 hora antes',
  'appointment.m30': '30 minutos antes',
  'appointment.start': 'Al inicio',
  'appointment.rescheduled': 'Reprogramación',
}

export const RECIPIENTS_LABEL = { STAFF: 'Vendedor', CUSTOMER: 'Cliente', BOTH: 'Ambos' } as const

export const MESSAGE_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pendiente',
  SENDING: 'Enviando',
  ACCEPTED: 'Aceptado por el proveedor',
  SENT: 'Enviado',
  FAILED_PROVIDER: 'El proveedor no lo entregó',
  FAILED: 'Falló',
  CANCELLED: 'Cancelado',
  UNCERTAIN: 'Incierto',
}

export const CANCEL_REASON_LABEL: Record<string, string> = {
  TOO_LATE: 'Ya era tarde al agendar',
  LATE: 'Llegó tarde al envío',
  RESCHEDULED: 'Cita reprogramada',
  APPOINTMENT_CANCELLED: 'Cita cancelada',
  APPOINTMENT_CLOSED: 'Cita cerrada',
  TEMPLATE_DISABLED: 'Plantilla deshabilitada',
  MODULE_DISABLED: 'Mensajes apagados',
  PLAN: 'Tu plan no incluye avisos de WhatsApp',
  DUPLICATE_PHONE: 'Mismo teléfono que el vendedor',
}
