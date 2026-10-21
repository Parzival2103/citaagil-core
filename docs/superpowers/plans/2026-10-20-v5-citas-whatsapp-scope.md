# V5 Citas y WhatsApp — alcance y diseño

> **For agentic workers:** este documento fija alcance, módulos, modelo de datos y decisiones de diseño de V5. El plan TDD ejecutable se escribe aparte (`writing-plans`) una vez aprobado este documento: **un solo plan**, una rama, una puerta y un merge. REQUIRED SUB-SKILL al implementar: `superpowers:subagent-driven-development` o `superpowers:executing-plans`.

**Goal:** Citas comerciales (visita o llamada) con vendedor, salón opcional y aviso de solapamiento por vendedor; los cuatro recordatorios por WhatsApp y el aviso de reprogramación, con plantillas editables, envío por un worker con reintentos y conciliación de inciertos, proveedor simulado y adaptador Lebytek; pantallas Citas y Mensajes, citas en la ficha del cliente y "Próximas citas" en Inicio.

**Architecture:** Dos módulos nuevos. `src/modules/appointments/` es dueño de `Appointment` (esquemas, dominio puro, servicio, consultas con alcance). `src/modules/notifications/` es dueño de `MessageTemplate`, `OutboundMessage` y `FakeWhatsAppMessage`, del render de plantillas y de la interfaz `WhatsAppProvider` con sus dos implementaciones. Los casos de uso de `src/usecases/` coordinan cita y mensajes en la misma `tx` (advisory lock por vendedor → solapamiento → cita → mensajes → encolado `fromPrisma(tx)` → auditoría). El worker envía cada mensaje en su propio trabajo `reminders.send` (un trabajo por mensaje, §8.3), llama al proveedor fuera de transacción y guarda el resultado con reclamación condicional.

**Tech Stack:** El de V0–V4. Sin paquetes nuevos: el adaptador Lebytek usa `fetch` nativo de Node 24 con `AbortSignal.timeout`.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4) §1.3 (D-02, D-06, D-07, D-21, D-24), §2.1 (Citas comerciales, Notificaciones WhatsApp), §3.5, §3.7, §4.2 (citas sin salón), §4.3 (filas de citas y mensajes), §4.4, §5.1, §5.2, §5.3, §5.4 (`scheduleAppointment` / `rescheduleAppointment` / `cancelAppointment`, advisory lock), §5.5, §7.2 (navegación, Inicio, Clientes, Citas, Mensajes, Configuración), §8.1, §8.3 (`reminders.send`, `reminders.status`, `reminders.reconcile`, `reminders.dlq`), §9.2 (CA-1, CA-7, CA-15, CA-19, CA-23, CA-25). Contrato Lebytek: `../WhatsApiLebytek/docs/integration/waapi-api-contract.md` (`POST /messages`, `GET /messages/{publicId}`). Depende de V4 (en `main` desde `0754e92`).

## Decisiones de alcance (acordadas con el usuario el 2026-10-20)

Las marcadas **[spec]** precisan o se apartan del texto del spec; el coordinador las anota en el spec con aprobación del usuario antes de cerrar V5.

1. **Todo el lanzamiento de citas y WhatsApp en una entrega.** Entran: adaptador Lebytek real, editor de plantillas de WhatsApp, citas en la ficha del cliente y "Próximas citas" en Inicio. Un solo alcance y un solo plan.
2. **Un trabajo de pg-boss por mensaje (§8.3).** El caso de uso crea cada `OutboundMessage PENDING` y encola `reminders.send` en la misma transacción con `startAfter = scheduledFor` y `singletonKey = dedupeKey`. Reprogramar o cancelar no toca la cola: solo cambia el estado del mensaje, y el trabajo viejo, al despertar, ve otro estado u otra versión y termina sin enviar.
3. **Las citas son núcleo; `notifications` solo apaga los avisos [spec].** D-24 lista los módulos conmutables y no incluye las citas (§2.1 las pone en "Citas comerciales"). Con `notifications` apagado: la pantalla Citas sigue igual; no nacen mensajes; Mensajes y Plantillas de WhatsApp desaparecen de la navegación y sus acciones reciben `Forbidden`; los crons de `reminders.*` siguen programados pero no hacen nada; un `reminders.send` que despierta con el módulo apagado deja el mensaje `CANCELLED(MODULE_DISABLED)`.
4. **Destinatario: `52` + 10 dígitos.** `normalizeWhatsAppRecipient` quita espacios, guiones, paréntesis y `+`; 10 dígitos → `52` + número; 12 o 13 dígitos que empiezan con `52` se dejan igual; cualquier otro valor es inválido y el mensaje queda `FAILED` con `lastErrorKind = INVALID_PHONE`.
5. **Plantilla deshabilitada al enviar → `CANCELLED(TEMPLATE_DISABLED)` [spec].** La tabla de §8.1 la pone en `FAILED` y a la vez define `CANCELLED(TEMPLATE_DISABLED)`; se elige `CANCELLED`, porque es decisión del propietario y no un error.
6. **Motivo `APPOINTMENT_CLOSED` [spec].** Marcar la cita `DONE` o `NO_SHOW` deja sus `PENDING` en `CANCELLED(APPOINTMENT_CLOSED)` y marca los demás con `staleAt/staleReason = APPOINTMENT_CLOSED`. Cerrar solo se permite desde `startsAt`.
7. **Motivo `MODULE_DISABLED` [spec].** Ver decisión 3.
8. **El reintento manual no aplica `reminderLateToleranceMin` [spec].** Lo decide una persona (P/A) viendo el mensaje.
9. **Plantillas editables en sitio, sin versiones [spec].** `MessageTemplate` se actualiza en su fila con auditoría (`before`/`after`). Cada `OutboundMessage` guarda el `renderedBody` exacto que se envió, así que el historial no depende de la plantilla. No se archivan plantillas en V5: son cinco fijas por `key`.
10. **`FakeWhatsAppMessage` sin panel aparte [spec].** El proveedor simulado persiste lo que "envía" en su tabla; las pruebas la consultan y la pantalla Mensajes ya muestra cuerpo y estado. No hay panel de inspección de desarrollo.
11. **Puerta solo simulada.** Pruebas con `FakeProvider` y con un servidor HTTP local que imita a Lebytek. El envío real lo hace el usuario en staging con sus variables `LEBYTEK_*`.
12. **Teléfono del usuario editable en Configuración → Equipo (P).** Hoy solo se captura al crear el usuario; sin él, los avisos al personal salen `FAILED(INVALID_PHONE)`.
13. **Variables con texto de respaldo.** Las variables cerradas de §8.1 siempre producen texto: sin salón → `sin salón`; sin fecha de interés → `sin fecha`; `cita.tipo` → `Visita` / `Llamada`; `cita.fecha` → fecha larga con día de la semana; `cita.hora` → `HH:mm`. El marcador es `{{grupo.campo}}`, como en documentos. Una variable desconocida es error de validación al guardar la plantilla.
14. **Acciones nuevas en `authz`.** `appointment.write` (V+): crear, editar, reprogramar, cancelar y cerrar **citas propias**. `appointment.manage` (A+): lo mismo sobre citas de otros vendedores, cambiar vendedor y anular el aviso de solapamiento con motivo. Se reutilizan `message.manage` (A+), `template.manage` (P), `user.manage` (P), `system.sendMessage` y `system.pollMessage`.
15. **Scopes de idempotencia nuevos [spec]** (§5.5): `appointment.schedule`, `appointment.update`, `appointment.reschedule`, `appointment.cancel`, `appointment.changeSeller`, `appointment.close`, `message.retry`, `message.reconcile`.
16. **Zona congelada en la cita.** `Appointment.timeZone` copia `Company.timeZone` al crear, igual que `Event.timeZone`. Crear una cita no bloquea la zona de la empresa (D-23 la bloquea la primera ocupación).
17. **La cita no aparece en Calendario.** No ocupa salón (§3.5); su lista vive en Citas.
18. **Editar datos sin reprogramar.** `updateAppointment` cambia tipo, salón (dentro del alcance), fecha de interés y notas sin subir `scheduleVersion` ni tocar mensajes: los avisos se renderizan con los datos de ese momento. Cambiar fecha, hora o duración es `rescheduleAppointment`.
19. **Fuera de V5:** convertir una cita en evento (no está en el spec).

## Modelo de datos

**Una migración** (en la tarea de esquema):

- **Enums:** `AppointmentKind` (`VISIT | CALL`), `AppointmentStatus` (`SCHEDULED | DONE | NO_SHOW | CANCELLED`), `MessageRecipients` (`STAFF | CUSTOMER | BOTH`), `RecipientRole` (`STAFF | CUSTOMER`), `MessageStatus` (`PENDING | SENDING | ACCEPTED | SENT | FAILED_PROVIDER | FAILED | CANCELLED | UNCERTAIN`).
- **`Appointment`** (`appointments`): `id`, `customerId` (FK), `venueId?` (FK), `sellerId` (FK `users`), `startsAt timestamptz`, `durationMin Int`, `kind`, `interestDate String?` (fecha local `YYYY-MM-DD`, como `Event.eventDate`), `notes Text?`, `status` (default `SCHEDULED`), `scheduleVersion Int @default(1)`, `overlapOverrideReason?`, `cancelReason?`, `closedAt?`, `timeZone`, `createdById` (FK `users`), `createdAt`, `updatedAt`. Índices: `(sellerId, startsAt)`, `(customerId, startsAt)`, `(venueId, startsAt)`. Histórica: trigger que rechaza `DELETE`.
- **`MessageTemplate`** (`message_templates`): `id`, `key String @unique` (`appointment.created | appointment.h1 | appointment.m30 | appointment.start | appointment.rescheduled`; `CHECK`), `body Text`, `recipients` (default `STAFF`), `enabled` (default `true`), `updatedAt`. Siembra de las cinco:
  - `appointment.created`: `Nueva cita: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}) el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}. Atiende {{vendedor.nombre}}.`
  - `appointment.h1`: `En 1 hora: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.`
  - `appointment.m30`: `En 30 minutos: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.`
  - `appointment.start`: `Es la hora: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}), {{salon.nombre}}.`
  - `appointment.rescheduled`: `Cita reprogramada: {{cita.tipo}} con {{cliente.nombre}}, ahora el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}.`
- **`OutboundMessage`** (`outbound_messages`), campos de §8.1: `id`, `appointmentId` (FK), `templateKey`, `recipientRole`, `scheduleVersion`, `scheduledFor timestamptz`, `dedupeKey @unique` (`appointmentId:templateKey:recipientRole:scheduleVersion`), `status` (default `PENDING`), `providerIdempotencyKey` (UUID), `providerMessageId?`, `recipientPhone?`, `renderedBody?`, `attempts Int @default(0)`, `firstAttemptAt?`, `lastErrorKind?`, `lastErrorDetail?`, `cancelReason?`, `claimedAt?`, `acceptedAt?`, `sentAt?`, `staleAt?`, `staleReason?`, `reconcileNote?`, `createdAt`, `updatedAt`. `cancelReason` acepta `TOO_LATE | LATE | RESCHEDULED | APPOINTMENT_CANCELLED | APPOINTMENT_CLOSED | TEMPLATE_DISABLED | MODULE_DISABLED | DUPLICATE_PHONE` (`CHECK`). Índices: `(status, scheduledFor)`, `(appointmentId)`. Histórica: trigger que rechaza `DELETE`.
- **`FakeWhatsAppMessage`** (`fake_whatsapp_messages`): `id`, `idempotencyKey @unique`, `recipient`, `body`, `providerMessageId`, `createdAt`.

Ya existen y se reutilizan: `Settings.reminderLateToleranceMin` (15), `Settings.appointmentDefaultDurationMin` (60), `Settings.enabledModules.notifications`, `User.phone`, `Customer.phone`.

## Reglas de dominio (puras, Vitest sin BD)

- **Solapamiento:** `[startsAt, startsAt + durationMin)` contra las citas `SCHEDULED` del mismo vendedor (sin contar la propia al reprogramar). Adyacentes no chocan.
- **Horas de los avisos:** `created` = ahora; `h1` = `startsAt − 60 min`; `m30` = `startsAt − 30 min`; `start` = `startsAt`; `rescheduled` = ahora. Un `h1`/`m30`/`start` cuya hora ya pasó nace `CANCELLED(TOO_LATE)`. Cálculo en instantes (sin offsets fijos); la zona solo se usa para mostrar.
- **Mensajes a crear:** por cada plantilla habilitada y cada rol que pida su `recipients` (`BOTH` = STAFF y CUSTOMER).
- **`normalizeWhatsAppRecipient`** (decisión 4).
- **Render de plantillas** (decisión 13) y validación de variables.

## Casos de uso

Todos: `parse(Zod) → authorize → withTx(advisory lock por vendedor → withIdempotency → reglas → escritura → mensajes → encolado → auditoría)`. El advisory lock es `pg_advisory_xact_lock(hashtext('appointment-seller:' || sellerId))` (§5.4); al cambiar de vendedor se toman los dos en orden de id.

- **`scheduleAppointment`**: valida cliente, salón en alcance, vendedor (V solo a sí mismo; P/A a un usuario con alcance en el salón, o en alguno de sus salones si no hay salón). Solapamiento → `APPOINTMENT_OVERLAP` (409) con la cita en conflicto; P/A pueden repetir con `overlapOverrideReason`. Crea mensajes `created`, `h1`, `m30`, `start` y encola los `PENDING`.
- **`updateAppointment`** (decisión 18).
- **`rescheduleAppointment`**: solo `SCHEDULED`. Vuelve a revisar solapamiento, sube `scheduleVersion`, `PENDING` de la versión anterior → `CANCELLED(RESCHEDULED)`, `SENDING`/`ACCEPTED`/`SENT` → `staleAt/staleReason = RESCHEDULED`; crea `h1`, `m30`, `start` nuevos y `rescheduled` inmediato si está habilitada (D-21). `created` no se repite.
- **`cancelAppointment`** (motivo): solo `SCHEDULED`. `PENDING` → `CANCELLED(APPOINTMENT_CANCELLED)`; los demás, stale.
- **`changeAppointmentSeller`** (P/A, motivo): solapamiento del nuevo vendedor; no crea mensajes (el STAFF se resuelve al enviar).
- **`closeAppointment`** (`DONE | NO_SHOW`): desde `startsAt` (decisión 6).
- **`retryMessage`** (P/A): `FAILED` / `FAILED_PROVIDER` → `PENDING` con `providerIdempotencyKey` nueva, `attempts` y `firstAttemptAt` en cero, encolado inmediato; `UNCERTAIN` dentro de 24 h desde `firstAttemptAt` → `PENDING` con la **misma** clave. Auditado.
- **`reconcileMessage`** (P/A, solo `UNCERTAIN`): `confirmSent` (nota obligatoria → `SENT`, `reconcileNote`) o `resendAsNew` (clave nueva, `PENDING`, encolado). Auditado.
- **`updateMessageTemplate`** (P): texto, destinatarios, habilitada. Auditado.
- **`updateUserPhone`** (P), en `auth-access`. Auditado.

Con `notifications` apagado, los casos de uso de citas no crean mensajes ni encolan; los de mensajes y plantillas reciben `Forbidden`.

## Worker

Colas nuevas en `QUEUES` con la política de §8.3:

- **`reminders.send`** (`retryLimit 4`, `retryBackoff`, `retryDelay 30`, `retryDelayMax 600`, `expireInSeconds 120`, `deadLetter 'reminders.dlq'`). Handler:
  1. Lee el mensaje y la cita. Si el mensaje no está `PENDING`/`SENDING` → termina.
  2. Módulo apagado → `CANCELLED(MODULE_DISABLED)`. Cita no `SCHEDULED` o versión distinta → termina (el caso de uso ya lo marcó). Plantilla deshabilitada → `CANCELLED(TEMPLATE_DISABLED)`. `now − scheduledFor > reminderLateToleranceMin` (salvo reintento manual) → `CANCELLED(LATE)`.
  3. Resuelve el teléfono en ese momento (vendedor actual → `User.phone`; cliente → `Customer.phone`) y lo normaliza; inválido → `FAILED(INVALID_PHONE)`. Si STAFF y CUSTOMER del mismo `(appointment, templateKey, version)` dan el mismo teléfono, el de CUSTOMER → `CANCELLED(DUPLICATE_PHONE)`.
  4. Reclama: `UPDATE … SET status='SENDING', claimedAt=now(), attempts=attempts+1, firstAttemptAt=coalesce(firstAttemptAt, now()) WHERE id AND status IN ('PENDING','SENDING') AND scheduleVersion = $v`; 0 filas → termina. Renderiza y guarda `recipientPhone` y `renderedBody`.
  5. Llama al proveedor fuera de transacción (`WHATSAPP_HTTP_TIMEOUT_MS`, 30 000).
  6. `accepted` → `ACCEPTED` + `providerMessageId` + `acceptedAt`; si la cita cambió durante la llamada, además stale; encola `reminders.status` a +60 s con `singletonKey = providerMessageId`. `rejected` → `FAILED`, sin reintento. `throttled`/`transient` → guarda `lastErrorKind/Detail` y relanza (pg-boss reintenta). `uncertain` → igual, con la misma clave, mientras `now − firstAttemptAt < 24 h`. En el último intento (`retryCount ≥ retryLimit`) o pasadas 24 h: `UNCERTAIN` si lo último fue `uncertain`, `FAILED` si no; el trabajo va a `reminders.dlq`.
- **`reminders.status`**: hasta 5 consultas con backoff. `sent` → `SENT` + `sentAt`; `failed` → `FAILED_PROVIDER`; `queued`/`unknown` → reintenta; al agotarse queda `ACCEPTED`.
- **`reminders.reconcile`** (cron diario `30 9 * * *`): consulta `getStatus` de los `ACCEPTED` con más de 24 h; los que siguen sin resolverse y los `UNCERTAIN` quedan visibles en Mensajes.
- **`reminders.dlq`**: sin handler propio; se inspecciona con la cola y con `lastErrorDetail` del mensaje.

## Proveedores

```ts
interface WhatsAppProvider {
  send(input: { to: string; body: string; idempotencyKey: string; timeoutMs: number }): Promise<
    | { kind: 'accepted'; providerMessageId: string }
    | { kind: 'rejected'; code: 'INVALID_RECIPIENT' | 'AUTH' | 'VALIDATION'; detail: string }
    | { kind: 'throttled'; retryAfterSec?: number }
    | { kind: 'transient'; detail: string }
    | { kind: 'uncertain'; detail: string }
  >
  getStatus(providerMessageId: string): Promise<'queued' | 'sent' | 'failed' | 'unknown'>
}
```

- **`FakeProvider`** (`WHATSAPP_PROVIDER=fake`, default en desarrollo, CI y e2e): persiste en `fake_whatsapp_messages` (misma clave → mismo `providerMessageId`), responde `accepted` y `getStatus = 'sent'`. En pruebas se le puede dar una secuencia de resultados (`transient`, `uncertain`, `rejected`, `throttled`).
- **`LebytekProvider`** (`WHATSAPP_PROVIDER=lebytek`): `POST {LEBYTEK_API_URL}/messages` con `Authorization: Bearer {LEBYTEK_API_TOKEN}`, `Idempotency-Key` y body `{ recipient, body, instancePublicId: LEBYTEK_INSTANCE_ID }`. 202 → `accepted` con `publicId`; 422 → `rejected(VALIDATION)`; 401/403 → `rejected(AUTH)`; 429 → `throttled` (lee `Retry-After` si llega); 5xx o error de red → `transient`; timeout → `uncertain`. `GET /messages/{publicId}` → `queued | sent | failed`; 404 u otra respuesta → `unknown`. Solo servidor; el token nunca se registra en logs (redacción del logger).
- `parseEnv` valida las variables: con `lebytek`, `LEBYTEK_API_URL`, `LEBYTEK_API_TOKEN` y `LEBYTEK_INSTANCE_ID` son obligatorias.

## Pantallas

Español, tokens semánticos, ≥ 44 px, estado en texto además de color, éxito solo tras la respuesta del servidor, horas en la zona de la cita.

- **Navegación:** se habilita "Más" (barra inferior en móvil, lateral en escritorio) con Citas, Mensajes (P/A y módulo encendido) y Configuración. Cobros sigue deshabilitado (V6).
- **Citas (`/citas`, P/A/V):** lista de día o semana con selector; fila con hora, cliente, "Visita"/"Llamada", salón o "Sin salón", estado en texto y, para P/A, vendedor. V ve las suyas; P/A las de su alcance con filtros de vendedor y salón. Vacío con "Nueva cita".
- **Nueva cita:** cliente (búsqueda por teléfono existente o alta rápida con nombre y teléfono), tipo, fecha, hora, duración (default de Configuración), salón opcional en alcance, fecha de interés opcional, notas; vendedor elegible para P/A, fijo para V. Solapamiento: muestra la cita con la que choca; P/A ven "Agendar de todos modos" con motivo; V solo cambia la hora. Vendedor sin teléfono: aviso "No recibirá avisos por WhatsApp".
- **Detalle de cita (`/citas/[id]`):** datos; acciones por permiso y estado: Editar, Reprogramar, Cambiar vendedor (P/A), Cancelar (motivo y confirmación con resumen), "Marcar realizada" y "No asistió" desde la hora de inicio. P/A ven los avisos de la cita con estado, motivo y "La cita cambió después del envío" si están stale.
- **Ficha de cliente:** la sección "Citas" lista sus citas en alcance y trae "Nueva cita" con el cliente puesto (reemplaza "Disponible en una próxima entrega").
- **Inicio:** tarjeta "Próximas citas" con las 5 siguientes `SCHEDULED` (V: propias; P/A: de su alcance). Vacío: "Sin citas próximas".
- **Mensajes (`/mensajes`, P/A, módulo encendido):** pestañas Pendientes, Aceptados, Enviados, Fallidos (`FAILED` y `FAILED_PROVIDER`), Inciertos, Cancelados. Fila: aviso ("Al registrar", "1 hora antes", "30 minutos antes", "Al inicio", "Reprogramación"), destinatario (Vendedor/Cliente y teléfono), cita (cliente y fecha), estado en texto, motivo o error, intentos, marca stale. Acciones con confirmación y resumen: Reintentar (fallidos); "Confirmar enviado" con nota y "Reenviar como nuevo" (inciertos).
- **Configuración → Plantillas de WhatsApp (P, módulo encendido):** las cinco plantillas con texto, lista de variables (un toque las inserta), destinatarios (Vendedor / Cliente / Ambos), "Habilitada" y vista previa con datos de ejemplo. Patrón `useActionState`.
- **Configuración → Equipo (P):** editar el teléfono de cada usuario.

## Permisos

- Citas propias (V+): `appointment.write`; además se comprueba `appointment.sellerId === actor.id` o `appointment.manage`.
- Citas de otros, cambiar vendedor, anular solapamiento (A+): `appointment.manage`.
- Alcance (§4.2): con salón, `inScope(ctx, venueId)`; sin salón, el vendedor comparte al menos un salón con el actor, o el actor es P. Fuera de alcance no se revela nada (`Forbidden` en acciones; las listas no lo incluyen).
- Mensajes: `message.manage` (A+) con el alcance de la cita. Plantillas: `template.manage` (P). Teléfono de usuario: `user.manage` (P).
- El worker usa `systemCtx` con `system.sendMessage` / `system.pollMessage`; el sistema no crea citas (CA-23).

## Pruebas y criterios de cierre

Contra PostgreSQL real; carreras con dos conexiones y observación de `pg_locks` (advisory) o barreras.

- **Unitarias:** horas de los avisos (incluido el cambio de horario de `America/Tijuana`) y `TOO_LATE`; solapamiento; `normalizeWhatsAppRecipient`; render y validación de plantillas; `LebytekProvider` contra un servidor HTTP local (cada código → su resultado; envía `Idempotency-Key` y `Authorization`; timeout → `uncertain`); `FakeProvider` con secuencias.
- **CA-7:** cita a 3 h → cuatro `PENDING` al vendedor con `scheduledFor` correctos; reprogramar antes de cualquier envío → los cuatro `CANCELLED(RESCHEDULED)` y cuatro nuevos con versión + 1 (`h1`, `m30`, `start` y `rescheduled`; `created` no se repite, D-21); cancelar → solo los `PENDING` quedan `CANCELLED(APPOINTMENT_CANCELLED)`; cita a 20 min → `h1` y `m30` `CANCELLED(TOO_LATE)`. FakeProvider `transient`×2 y luego `accepted` → `attempts = 3`, `ACCEPTED` → `SENT` tras `reminders.status`; cinco `transient` → `FAILED`, trabajo en `reminders.dlq`, `lastErrorDetail` visible, reintento manual con clave nueva.
- **CA-15:** dos altas simultáneas del mismo vendedor con horarios solapados → la segunda espera el advisory lock y recibe `APPOINTMENT_OVERLAP`; con override de A se crea con `overlapOverrideReason` y `AuditLog`; dos vendedores a la misma hora en el mismo salón → ambas se crean.
- **CA-19:** `created` `SENT` y `h1` `ACCEPTED`; reprogramar → conservan estado con `staleReason = RESCHEDULED`; `m30` y `start` → `CANCELLED(RESCHEDULED)`; nuevos `h1`, `m30`, `start` y `rescheduled` inmediato; con `rescheduled` deshabilitada no se crea. Cambiar vendedor antes del envío → el STAFF va al teléfono nuevo sin mensaje nuevo. FakeProvider `uncertain` sin `providerMessageId` → misma clave en cada intento; tras 5 → `UNCERTAIN`; conciliar "enviado" → `SENT` y auditoría.
- **CA-1:** V no ve ni actúa sobre citas de otro vendedor ni de otro salón; A ve las de sus salones y las sin salón de vendedores con los que comparte salón; mensajes con el mismo alcance.
- **CA-23:** el actor de sistema no crea citas ni edita plantillas.
- **Módulo apagado:** no nacen mensajes; `reminders.send` deja `CANCELLED(MODULE_DISABLED)`; Mensajes y plantillas `Forbidden` y ocultas; Citas sigue.
- **Idempotencia:** replay y `IDEMPOTENCY_MISMATCH` en cada caso de uso.
- **E2E (390×844):** desde la ficha de cliente, "Nueva cita" → aparece en Citas y en "Próximas citas"; reprogramar y cancelar → Mensajes muestra cancelados y pendientes nuevos; A agenda una cita encimada con motivo; P edita y apaga una plantilla. El envío no corre en e2e (sin worker).
- **CA-25:** Citas (lista, alta con solapamiento, detalle), ficha de cliente, Inicio, Mensajes, Plantillas y Equipo con P, A y V a 390×844 y 1280×900: carga, error, vacío y contenido extenso.

**Puerta del plan:** `check:versions`, typecheck, lint, `pnpm test`, `pnpm test:db`, build, `pnpm test:e2e`, `migrate diff` sin diferencia y el recorrido renderizado anotado en `docs/status.md`.

## Qué no hace esta entrega

Convertir una cita en evento (decisión 19); envío real a Lebytek en la puerta (decisión 11); panel de inspección del FakeProvider (decisión 10); versiones o archivo de plantillas de WhatsApp (decisión 9); recordatorios de cobro y avisos de evento por WhatsApp al cliente, y envío de PDF por la API (§2.2); alertas por webhook y el pendiente "mensajes inciertos" de Inicio para P/A (V7/V9); citas en el Calendario (decisión 17); provisión de instancias de Lebytek (§8.1).
