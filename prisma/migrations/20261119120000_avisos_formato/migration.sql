-- Avisos de cita en líneas con iconos (teléfono con máscara, fecha sin año, hora en 12 h).
-- Solo cambia el cuerpo que sigue siendo exactamente el texto de fábrica de V5: un texto editado se conserva.
-- Sin cambios de esquema. Repetirla no hace nada: el cuerpo nuevo ya no coincide con el viejo.

UPDATE "message_templates"
SET body = 'Nueva cita:

📌 {{cita.tipo}} con {{cliente.nombre}}
📞 Tel: {{cliente.telefono}}
🗓️ {{cita.fecha}}
🕥 {{cita.hora}}
🗺️ {{salon.nombre}}
👤 Atiende: {{vendedor.nombre}}',
    updated_at = now()
WHERE key = 'appointment.created'
  AND body = 'Nueva cita: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}) el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}. Atiende {{vendedor.nombre}}.';

UPDATE "message_templates"
SET body = 'En 1 hora:

📌 {{cita.tipo}} con {{cliente.nombre}}
🕥 {{cita.hora}}
🗺️ {{salon.nombre}}',
    updated_at = now()
WHERE key = 'appointment.h1'
  AND body = 'En 1 hora: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.';

UPDATE "message_templates"
SET body = 'En 30 minutos:

📌 {{cita.tipo}} con {{cliente.nombre}}
🕥 {{cita.hora}}
🗺️ {{salon.nombre}}',
    updated_at = now()
WHERE key = 'appointment.m30'
  AND body = 'En 30 minutos: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.';

UPDATE "message_templates"
SET body = 'Es la hora:

📌 {{cita.tipo}} con {{cliente.nombre}}
📞 Tel: {{cliente.telefono}}
🗺️ {{salon.nombre}}',
    updated_at = now()
WHERE key = 'appointment.start'
  AND body = 'Es la hora: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}), {{salon.nombre}}.';

UPDATE "message_templates"
SET body = 'Cita reprogramada, ahora:

📌 {{cita.tipo}} con {{cliente.nombre}}
🗓️ {{cita.fecha}}
🕥 {{cita.hora}}
🗺️ {{salon.nombre}}',
    updated_at = now()
WHERE key = 'appointment.rescheduled'
  AND body = 'Cita reprogramada: {{cita.tipo}} con {{cliente.nombre}}, ahora el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}.';
