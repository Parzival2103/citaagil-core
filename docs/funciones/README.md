# Catálogo de funciones

Esta carpeta es la fuente legible de las reglas del producto: cada página explica, en lenguaje llano y con la fuente citada, qué hace un área de Cita Ágil. Las páginas de producto, manual, QA y técnica enlazan aquí en lugar de repetir las reglas. Si una página discrepa del [spec del producto](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md), manda el spec: se corrige la página o se registra un hallazgo.

Cada página abre con una línea de estado que usa una de tres etiquetas:

- **Disponible** (desde Vn): ya está en `main` y cerrada en `docs/status.md`. Se describe lo que hace el programa hoy.
- **En construcción** (Vn): tiene alcance o plan aprobado y se está programando. Lo escrito puede cambiar antes de entregarse.
- **Planeado** (Vn): solo existe en el spec o en el plan maestro. Puede cambiar.

Las reglas llevan un identificador estable que QA y el manual citan. Un identificador no se reutiliza.

## Páginas

| Área                                                          | Estado                                                                                  | Qué cubre                                                                                               |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [Acceso y equipo](acceso-y-equipo.md)                         | Disponible (V0)                                                                         | Inicio de sesión, recuperación de acceso, roles, salones asignados y alta de usuarios                   |
| [Configuración](configuracion.md)                             | Disponible en parte (V0, V0.5)                                                          | Empresa, salones, apariencia, módulos y catálogo. Onboarding: Planeado (V8)                             |
| [Clientes](clientes.md)                                       | Disponible (V1, V2)                                                                     | Alta, búsqueda, ficha, aviso de teléfono repetido, etapa comercial y archivo                            |
| [Eventos y cotizaciones](eventos-y-cotizaciones.md)           | Disponible (V1, V2, V3)                                                                 | Captura rápida, borrador, líneas de precio, descuento y cambio de vendedor                              |
| [Calendario y disponibilidad](calendario-y-disponibilidad.md) | Disponible (V1, V2, V3)                                                                 | Calendario, apartar, vencimiento, extender, confirmar, reprogramar, cancelar, bloqueo y Realizado       |
| [Pagos y saldo](pagos-y-saldo.md)                             | Disponible (V3)                                                                         | Abonos, «Apartar y abonar», anulación, devolución, saldo y sobrepago                                    |
| [Documentos](documentos.md)                                   | Disponible (V4)                                                                         | Recibo, contrato, estado de cuenta, folios, PDF y compartir por WhatsApp                                |
| [Citas](citas.md)                                             | En construcción (V5)                                                                    | Citas comerciales de visita o llamada, vendedor, salón opcional, aviso de solapamiento y cierre         |
| [Mensajes de WhatsApp](mensajes-whatsapp.md)                  | En construcción (V5)                                                                    | Cuatro avisos de cita y el de reprogramación, plantillas, estados, reintentos y conciliación            |
| [Comisiones](comisiones.md)                                   | Disponible en parte (V3: asientos internos) · Planeado (V6: pantallas, ajustes y pagos) | Tasa congelada, base limitada al contratado, asientos contrarios, ajustes manuales y pago de comisiones |
