# Avisos del sistema al grupo de WhatsApp — diseño

**Estado:** borrador para revisión del usuario · 2026-11-19 · contrastado con `main` en `63af277`.
**Versión objetivo:** 1.2.0 (MINOR: una migración y una variable de entorno opcional).
**Relacionados:** `2026-11-16-whatsapp-conexion-design.md` (conexión y proveedores), `2026-10-12-cita-agil-single-tenant-design.md` §8 (avisos de citas; este diseño no lo reemplaza), `docs/funciones/mensajes-whatsapp.md`.

## 1. Problema y objetivo

Hoy WhatsApp solo avisa de **citas**, y a una persona (el vendedor). El dueño quiere enterarse, en un grupo, de lo que pasa en el negocio sin entrar a la aplicación: un evento nuevo, un abono, un gasto y los cambios importantes de un evento.

Objetivo: cuando alguien registra algo, un aviso corto llega a **un grupo de WhatsApp** que el operador configura desde la consola. Es una función aparte de los avisos de citas: no los toca.

## 2. Decisiones tomadas con el usuario (2026-11-19)

| # | Decisión |
|---|---|
| D-1 | El operador **pega el id del grupo** (`…@g.us`) en la consola. No hay lista de grupos ni creación de grupos. |
| D-2 | **Evento registrado:** avisa al crearse el borrador (captura rápida, nueva reserva, ficha del cliente). Sin avisos al apartar ni al confirmar por separado. |
| D-3 | **Abono registrado:** cada abono avisa. Si ese abono deja el evento en Confirmado, **el mismo aviso lo dice**; no hay un aviso de «confirmado» aparte. |
| D-4 | **Gasto registrado:** cada gasto avisa. |
| D-5 | **Cambio de detalles:** fecha, salón, paquete y precio, asistentes y cancelación, **con antes y después**. Las notas internas, el tipo y el contacto no avisan. |
| D-6 | **Texto fijo y sin interruptores.** El Propietario no edita ni apaga nada. Si el grupo está configurado y el plan incluye avisos, salen los cuatro tipos. |
| D-7 | **Enfoque B:** tabla propia `system_notifications` y un trabajo propio en el worker. No se toca `outbound_messages`. |
| D-8 | El grupo vive como variable de entorno opcional `WHATSAPP_GROUP_ID`, configurada en la consola con una acción nueva «Grupo de avisos». |

## 3. Alcance

**Entra:** los cuatro avisos; la tabla y el trabajo del worker; el adaptador de Green API para grupos; la acción «Grupo de avisos» y «Enviar prueba» en la consola; la sección «Avisos del grupo» en Mensajes (solo lectura); pruebas y documentación.

**No entra:** Lebytek (no hay confirmación de que acepte grupos); plantillas editables; interruptores por tipo; reintento manual; resúmenes diarios; avisos a teléfonos individuales; avisos por correo; cambios a los avisos de citas.

## 4. Arquitectura

### 4.1 Flujo

1. La acción del usuario (crear borrador, registrar abono, registrar gasto, cambiar un evento) corre en su transacción de siempre.
2. **En esa misma transacción**, si hay grupo y el plan lo permite, el caso de uso:
   - inserta una fila en `system_notifications` con los datos del aviso ya capturados (`payload`), y
   - encola el trabajo `notifications.system.send` con `enqueueInTx` (pg-boss, el mismo patrón que `reminders.send`).
   Si la transacción falla, no quedan ni fila ni trabajo.
3. El worker toma el trabajo, lee la fila, arma el texto desde el `payload`, lee el grupo vigente de la configuración y llama al proveedor **fuera de la transacción**.
4. El resultado actualiza la fila (estado, intentos, id del proveedor, error). Los reintentos y el límite de intentos siguen el patrón de `reminders` (`retryLimit` y cola de intentos agotados).

### 4.2 Cuándo NO se crea el aviso

- No hay `WHATSAPP_GROUP_ID`.
- El plan no incluye avisos de WhatsApp (`notificationsOn()` es falso; solo Max).
- El actor no es una persona: importaciones (D-30), siembras, el worker y cualquier actor de sistema no generan avisos.
- Con `APP_MODE=rehearsal` el proveedor es el simulado (regla vigente), así que nada sale a WhatsApp.

### 4.3 Tabla `system_notifications`

Una migración nueva (una por tarea; no se editan migraciones aplicadas).

| Columna | Tipo | Nota |
|---|---|---|
| `id` | texto (uuid v7) | PK |
| `kind` | texto | `event.created`, `payment.registered`, `expense.registered`, `event.changed`. Restricción `CHECK` con esos cuatro valores. |
| `event_id` | texto, nulo | Evento relacionado cuando lo hay (un gasto puede no tenerlo). Sin FK dura a `events`; solo para consultar. |
| `payload` | jsonb | Datos del aviso congelados al momento de la acción (nombres, importes como cadena de centavos, fechas locales, antes y después, quién lo hizo). El texto no cambia si el evento se edita después. |
| `dedupe_key` | texto, único | `event:<id>`, `payment:<id>`, `expense:<id>`, `event.changed:<eventId>:<idempotencia>`. Segunda guarda contra duplicados; la primera es la idempotencia de la acción. |
| `status` | `MessageStatus` | Mismo enum que `outbound_messages`. |
| `provider_idempotency_key` | texto | Clave estable por fila para el proveedor. |
| `provider_message_id` | texto, nulo | |
| `rendered_body` | texto, nulo | El texto realmente enviado (para la pantalla). |
| `attempts`, `first_attempt_at`, `last_error_kind`, `last_error_detail` | | Como en `outbound_messages`. |
| `accepted_at`, `sent_at`, `created_at`, `updated_at` | | |

- Sin borrado físico: trigger `forbid_history_delete`, igual que `outbound_messages`.
- **No guarda el destino.** El grupo se lee de la configuración al enviar; un aviso pendiente usa el grupo vigente, no el que había al crearse.

### 4.4 Módulo y reglas de capas

- Módulo nuevo `src/modules/system-notifications/` con `service.ts` (insertar, marcar), `queries.ts` (lista para la pantalla), `domain/` (textos, formato) y `schemas.ts`. Nunca escribe tablas ajenas.
- Los casos de uso (`src/usecases/*`) coordinan: arman el `payload` con lo que ya tienen a la mano, llaman `systemNotificationsService.enqueue(tx, …)` y encolan con `enqueueInTx`. Ningún módulo importa el `service.ts` de otro.
- El envío vive en `src/usecases/send-system-notification.ts`, invocado por `src/jobs/handlers/system-notifications.ts`.
- El formato de dinero usa `formatMoney`; el de fechas, `src/lib/calendar-format`; nada de `number` para importes.

## 5. Disparadores

| Aviso | Caso de uso | Cuándo |
|---|---|---|
| Evento registrado | `quick-capture` (captura rápida, nueva reserva, ficha del cliente) y la creación de borradores | Al crear el borrador. |
| Abono registrado | `register-payment` / `post-payment` / `accept-payment` | Cada abono contabilizado. Si `post-payment` mueve el evento a `CONFIRMED`, el payload lleva `confirmed: true`. |
| Gasto registrado | `register-expense` | Cada gasto. |
| Cambio de detalles | `reschedule-event` (fecha, horario, salón), el caso de uso que hoy llama a `eventsService.updateNonMonetary` (fecha de interés, horario, asistentes; el lote L-0005 de la bandeja lo mueve a `update-event-data`, así que el plan se escribe contra lo que haya en `main`), `quote-event-line` (paquete y precio) y `cancel-event` | Solo cuando el valor cambia de verdad. Un aviso por acción, con todos los campos que cambiaron en esa acción. |

Casos límite:
- **Pago en revisión o rechazado** (`reject-payment`, comprobantes): solo avisa el abono **contabilizado**; un comprobante pendiente no avisa hasta que se contabilice.
- **Anular un abono o un gasto** no genera aviso en esta versión (fuera de alcance).
- **Reintento de la acción** (idempotencia): no repite el aviso. El `dedupe_key` único es la segunda defensa.
- El «antes y después» se arma con los mismos datos que el caso de uso ya manda a `audit`.

## 6. Textos (fijos)

Mismo estilo que los avisos de citas: encabezado, línea en blanco y una línea con icono por dato. Los saltos de línea son `\n` reales. Variables de ejemplo:

```
🆕 Nuevo evento registrado

📌 Boda · Borrador
👤 María López · (664) 555-0101
🗓️ sábado 12 de diciembre
🗺️ Salón Jardín
✍️ Registró: Laura
```
```
💰 Nuevo abono registrado

👤 María López · sábado 12 de diciembre
💵 Abono: $5,000.00 (transferencia)
📊 Pagado $5,000.00 de $20,000.00 · Pendiente $15,000.00
✅ El evento quedó confirmado
✍️ Registró: Laura
```
```
🧾 Nuevo gasto registrado

📝 Renta de sillas
💵 $850.00
👤 Evento de María López · sábado 12 de diciembre
✍️ Registró: Laura
```
```
✏️ Cambio en el evento

👤 María López
🗓️ Fecha: sábado 12 de diciembre → sábado 19 de diciembre
🗺️ Salón: Salón Jardín → Salón Terraza
✍️ Cambió: Laura
```

Reglas del texto:
- La línea «El evento quedó confirmado» solo aparece cuando el abono lo confirma.
- Un gasto sin evento omite la línea del evento. Un cambio lista solo lo que cambió.
- Un evento sin tipo o sin teléfono omite esa parte; nunca se imprime «undefined» ni un respaldo inventado.
- Un evento cancelado usa el mismo aviso de cambio con la línea «🚫 Evento cancelado».
- Fechas sin año y horas en 12 h, igual que los avisos de citas; teléfono con la máscara de México.
- Los datos exactos de cada línea se fijan en el plan contra los campos reales: `Event` (`type`, `venueId`, `eventDate`, `status`), `Payment` (`amount`, `method`, `status`) y `Expense` (`amount`, `concept`, `category`, `eventId`).

## 7. El grupo: configuración y consola

- **Variable:** `WHATSAPP_GROUP_ID`, opcional. Formato válido: dígitos, opcionalmente un guion y más dígitos, y termina en `@g.us` (por ejemplo `120363430624584328@g.us`). Se valida en `src/lib/config.ts` y en la consola; un valor inválido hace fallar el arranque como el resto de `WHATSAPP_*`.
- **Consola:** acción nueva «Grupo de avisos» en la ficha de cada instalación, junto a «Configurar WhatsApp». Una caja para pegar el id y una opción para quitarlo.
  - Se implementa como un modo «solo grupo» de `scripts/ops/whatsapp-remote.sh`: reusa el candado `.ops.lock`, la copia del `.env`, la recreación de `web` y `worker`, la espera de salud y el rollback si no sana.
  - No pide ni toca el proveedor, la instancia ni el token; configurar el proveedor de nuevo no borra el grupo.
  - Rechaza guardar un grupo si `WHATSAPP_PROVIDER` es `lebytek`, con un mensaje claro («Los grupos solo funcionan con Green API»).
  - La ficha muestra el grupo configurado (no es un secreto).
  - **«Enviar prueba»:** manda «Avisos de Cita Ágil conectados» al grupo, solo cuando el operador lo pide. No sale al guardar.
- **Nueva variable opcional ⇒ la versión sigue siendo MINOR** (la regla MAJOR es para variables obligatorias nuevas).

## 8. Proveedores

- **Green API:** hoy `chatIdOf`/`candidatesOf` solo deja dígitos y agrega `@c.us`, así que un grupo se rompería. El adaptador reconoce un destino que termina en `@g.us` y lo manda tal cual, **sin** `checkWhatsapp` ni prefijo. El `providerMessageId` queda `<grupo>|<idMessage>` y `getStatus` consulta con ese `chatId`. *Supuesto a confirmar en staging:* `getMessage` responde para mensajes enviados a un grupo.
- **Lebytek:** sin soporte de grupos en esta versión; la consola lo rechaza (§7).
- **Simulado (`fake`):** registra el aviso como cualquier otro, para desarrollo y pruebas.

## 9. Pantalla: «Avisos del grupo»

- Sección nueva en Mensajes, de solo lectura, con los últimos 50: tipo, hora, estado (Pendiente, Enviado, Falló…) y el texto enviado. Mismo permiso que Mensajes.
- Sin reintento manual. Un aviso que falló se queda como Falló y la causa se ve en el detalle.
- Estados de pantalla (D-25): vacío («Todavía no hay avisos del grupo»), con grupo sin configurar («El operador aún no configuró el grupo»), error de carga y contenido extenso. Etiqueta además de color, táctil ≥ 44 px, 390 y 1280 px.

## 10. Permisos, plan y seguridad

- Solo plan Max (`notificationsOn()`), como los avisos de citas.
- Los importes del grupo los ve **cualquier miembro del grupo**, aunque su rol no vea Cobros en la aplicación (un Vendedor, por ejemplo). La aplicación no controla quién está en el grupo: lo decide el Propietario al armarlo. Se dice en el manual del Propietario.
- El id del grupo no es un secreto, pero tampoco se imprime en bitácoras fuera de la ficha.
- Ninguna llamada externa dentro de la transacción; el `payload` no lleva secretos.

## 11. Errores y casos límite

- **Grupo borrado o el número salió del grupo:** el proveedor rechaza el envío y el aviso queda Falló, visible en la pantalla; no afecta los avisos de citas ni la acción original.
- **Grupo cambiado con avisos pendientes:** se mandan al grupo nuevo.
- **Grupo quitado con avisos pendientes:** quedan Falló con la causa «sin grupo configurado».
- **Proveedor caído:** reintentos con espera creciente y límite, igual que `reminders`.
- **Respuesta incierta (Green API no es idempotente):** el aviso queda Incierto y no se reintenta solo, como en los avisos de citas (MSG-RN-26).
- **Mucho volumen:** una captura masiva (por ejemplo una importación) no genera avisos (§4.2).

## 12. Pruebas

Primero el riesgo, en rojo.
- **Unitarias:** los cuatro textos (con y sin evento, abono que confirma o no, un campo o varios en el cambio, sin tipo ni teléfono); el validador del id de grupo; el adaptador de Green API enviando a un grupo (sin `checkWhatsapp`, `chatId` conservado, estado consultado con él).
- **De base de datos:** si la transacción falla no queda aviso; la acción repetida no duplica; sin grupo o sin plan Max no se crea nada; actor de sistema no crea nada; el trabajo envía, reintenta y marca Falló con el proveedor simulado; el trigger impide borrar.
- **Por caso de uso:** borrador, abono (con y sin confirmación), gasto con y sin evento, reprogramar, cambiar datos, precio y paquete, y cancelar.
- **De la consola:** el modo «solo grupo» valida el formato, rechaza Lebytek, quita el grupo y recupera el `.env` si el health falla.
- **Pantalla:** revisión renderizada a 390 y 1280 px de todos los estados (§9).
- **En staging con Green API real:** un grupo de prueba; comprobar que llega cada aviso y que el estado del mensaje pasa a Enviado.

## 13. Versión y despliegue

- MINOR, en la **1.2.0** (todavía sin cortar): una migración y una variable opcional. No requiere paso manual del operador salvo configurar el grupo donde se quiera.
- Notas de versión y `CHANGELOG.md`: lo completa el coordinador al cortar.
- Migración aditiva: no recalcula nada y no afecta a instalaciones sin grupo.

## 14. Lotes de implementación

1. **Base:** migración y tabla, `system-notifications` (servicio, textos, consultas), trabajo del worker y adaptador de grupo de Green API.
2. **Disparadores:** los cuatro casos de uso con sus pruebas. Depende de 1.
3. **Consola:** modo «solo grupo», «Enviar prueba», ficha y docs de operación. Depende de 1 (la validación de la variable).
4. **Pantalla:** «Avisos del grupo» en Mensajes. Depende de 1.

Después de 1, los lotes 2, 3 y 4 pueden ir en paralelo salvo choque de archivos.

## 15. Documentación a actualizar

- `docs/funciones/mensajes-whatsapp.md`: reglas nuevas (MSG-RN) de los avisos del sistema, el grupo y qué pasa si falla.
- `docs/manual/propietario.md`: qué avisos llegan, qué ve quien está en el grupo y cómo pedir el grupo al operador. `docs/manual/administrador.md` si aplica.
- `docs/tecnica/operacion.md`: «Grupo de avisos» en la consola y el modo «solo grupo» de `whatsapp-remote.sh`; `docs/tecnica/modulos.md` y `datos.md` para el módulo y la tabla; `docs/tecnica/trabajos.md` para la cola.
- `docs/qa/casos/mensajes-whatsapp.md`: casos nuevos.
- `docs/glosario.md` y `docs/README.md` si hace falta.

## 16. Cambios que pedirían al spec contractual (sin editarlo aquí)

Requieren aprobación del usuario antes de editarse:
- **§8** (mensajería): añadir que existe un segundo tipo de aviso, de sistema y a un grupo, con su tabla `system_notifications` y su cola; aclarar que `outbound_messages` sigue siendo solo de citas.
- **§6.2** (variables de entorno): `WHATSAPP_GROUP_ID` opcional.
- **Lista de tablas / modelo de datos:** `system_notifications`.

## 17. Supuestos y puntos a confirmar en el plan

1. `getMessage` de Green API responde para mensajes de grupo (se confirma en staging; si no, el aviso se queda Aceptado y se concilia por el job diario).
2. Los nombres de cola y límites de reintento (`notifications.system.send`, valores) se definen en el plan junto a `queues.ts`.
3. El «antes y después» de precio y paquete sale de las líneas del evento; el plan fija si es «Total antes → después» o línea por línea (se recomienda el total y el paquete).
4. El permiso de la sección «Avisos del grupo» es el de Mensajes.
