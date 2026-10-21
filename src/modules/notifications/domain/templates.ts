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
