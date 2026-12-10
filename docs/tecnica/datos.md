# Datos

El esquema vive en [`prisma/schema.prisma`](../../prisma/schema.prisma) y sus migraciones en `prisma/migrations/`. Esta página es el mapa: qué entidades hay y cómo se relacionan. Las columnas exactas se leen en el esquema; el modelo conceptual y las invariantes, en el [spec §5.1–§5.2](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#51-entidades).

Revisado: 2026-10-24 contra `4bf9087` (V6b). Tabla `system_notifications` (avisos del sistema, en construcción): 2026-11-19 contra `3ce67ce` (rama `feat/avisos-sistema`). `document_templates.data`: 2026-11-17 contra `fe9dd94` (1.2.0). Marcas del asistente de arranque y valores de fábrica: 2026-11-02 contra `be7246f` (V8, rama `v8-onboarding`).

## Diagrama

Solo relaciones, sin columnas. Las entidades sin relación con otras (`Company`, `Settings`, `Landing`, `Package`, `Service`, `Verification`, `IdempotencyRecord`, `AuditLog`, `WorkerHeartbeat`, `MessageTemplate`, `FakeWhatsAppMessage`, `SystemNotification`) se declaran sueltas.

```mermaid
erDiagram
    User ||--o{ Session : "inicia"
    User ||--o{ Account : "credenciales"
    User ||--o{ UserVenueAssignment : "alcance"
    Venue ||--o{ UserVenueAssignment : "asigna"
    Venue ||--o{ Occupancy : "ocupa"
    Venue ||--o{ Event : "en"
    Venue ||--o{ Appointment : "opcional"
    Customer ||--o{ Event : "contrata"
    Customer ||--o{ Appointment : "cita"
    User ||--o{ Event : "vendedor"
    User ||--o{ Appointment : "vendedor"
    User ||--o{ Appointment : "crea"
    Appointment ||--o{ OutboundMessage : "avisos"
    Event ||--o| Occupancy : "ocupa, a lo mas una"
    Event ||--o{ EventLine : "desglose"
    Event ||--o{ Payment : "cobros"
    User ||--o{ Payment : "registra"
    Payment ||--o| PaymentReversal : "anulacion"
    Payment ||--o| PaymentReview : "revision"
    Payment |o--o| PaymentProof : "comprobante"
    User ||--o{ PaymentReview : "revisa"
    User ||--o{ PaymentProof : "sube"
    User ||--o{ PaymentReversal : "anula"
    Payment ||--o{ Refund : "devoluciones"
    Event ||--o{ Refund : "devuelve"
    User ||--o{ Refund : "emite"
    Refund ||--o| RefundVoid : "anulacion"
    User ||--o{ RefundVoid : "anula"
    Event ||--o{ CommissionEntry : "comision"
    User ||--o{ CommissionEntry : "beneficiario"
    DocumentTemplate ||--o{ IssuedDocument : "version"
    Event ||--o{ IssuedDocument : "documentos"
    Payment |o--o{ IssuedDocument : "recibo"
    User ||--o{ IssuedDocument : "emite"
    IssuedDocument |o--o| IssuedDocument : "sustituye"
    Company
    Settings
    Package
    Service
    Verification
    IdempotencyRecord
    AuditLog
    WorkerHeartbeat
    MessageTemplate
    FakeWhatsAppMessage
    SystemNotification
    Landing
```

## Entidades

Todas son tablas de la única base de la instalación; ninguna lleva identificador de empresa.

### Acceso

- **`User`**: persona con acceso. Better Auth lo define y la aplicación le agrega rol (`OWNER`, `ADMIN`, `SELLER`), teléfono, comisión por defecto (en puntos base) y `archivedAt`. Tabla `user`.
- **`Session`, `Account`, `Verification`**: sesiones, credenciales y enlaces de recuperación de Better Auth. Se administran con la librería, no con código propio.
- **`UserVenueAssignment`**: qué salones ve cada administrador o vendedor. El propietario ve todos sin necesitar filas.

### Empresa y configuración

- **`Company`**: la empresa de la instalación (una sola fila, `id = 1`): datos fiscales y de contacto, logo, color (de fábrica `#366EDD`), esquema de menú, zona horaria y moneda, y la marca `onboardingConfirmedAt` del asistente (ver abajo).
- **`Settings`**: políticas de la instalación (una sola fila): horas de apartado, regla de anticipo, plazo de liquidación, tope de descuento del vendedor, contrato automático, la marca `policiesConfirmedAt` del asistente y la columna `enabledModules`. Valores de fábrica de una fila nueva: 48 horas, anticipo `PERCENT` de 2000 (20 %), 14 días y tope de 500 (5 %). Esa columna sigue en la fila y ya no autoriza: el plan del `.env` enciende las áreas (`src/lib/plan.ts`, D-24).
- **`Venue`**: un salón, con capacidad, modo de ocupación, montaje y limpieza, y regla de anticipo propia opcional. Se archiva, no se borra.

- **`Landing`**: la página pública de la instalación (D-31). Una sola fila (`id = 1`): `content` (JSON validado con las fotos por su identificador), `schemaVersion`, `publishedAt` (nulo = apagada) y `updatedAt`. Tabla `landing`, migración `20261112041056_landing`. La escribe solo `landingService`, con el actor `cli:landing`. Detalle: [Página pública (técnica)](pagina-publica.md#la-tabla-landing).

### Clientes, catálogo y eventos

- **`Customer`**: cliente compartido entre salones, con su etapa comercial (`PipelineStage`).
- **`Package`, `Service`**: catálogo mínimo (nombre y precio). Lo cotizado copia el precio, así que cambiar el catálogo no cambia eventos existentes. Cada uno lleva `isPublic` (falso por omisión; migración `20261123120000_catalogo_publico`): con `true` y sin archivar, su `id`, nombre y precio salen en la cotización de la página pública (D-31). Solo `catalogService.setPackagePublic` y `setServicePublic` lo cambian, con auditoría.
- **`Event`**: la reserva. Guarda cliente, salón, vendedor, tasa de comisión congelada, estado, fecha y horas locales, zona horaria congelada y los sellos de vencimiento, cancelación y realización.
- **`EventLine`**: renglones de precio del evento (`BASE`, `PACKAGE`, `SERVICE`, `DISCOUNT`) con importe propio; se marcan como quitados (`removedAt`), no se borran.
- **`EventComment`** (`event_comments`): comentario posterior de un evento realizado (texto de 1 a 2000 caracteres, autor y fecha). Es un hecho inmutable: un disparador impide editarlo o borrarlo (D-37).
- **`Occupancy`**: el tramo de tiempo ocupado en un salón (rango de instantes). Es de tipo `EVENT` (una por evento vivo) o `ADMIN_BLOCK`. Una restricción de exclusión de PostgreSQL impide dos ocupaciones traslapadas en el mismo salón.

### Dinero

- **`Payment`**: un abono (importe, método, fecha efectiva, quién lo registró, estado `PENDING_REVIEW`, `POSTED`, `REJECTED` o `REVERSED`). Importe, fecha y método no cambian después. El efectivo nace `POSTED`; la transferencia y el depósito (`OTHER`) nacen `PENDING_REVIEW`. Hay un índice `payments(status, recorded_at)` para la cola de revisión.
- **`PaymentReversal`**: la anulación de un abono, con motivo y quién la hizo. Una por abono.
- **`PaymentReview`** (`payment_reviews`): la decisión de revisión de un abono (aceptada o rechazada, con motivo obligatorio al rechazar, quién y cuándo). Es un hecho inmutable, único por abono.
- **`PaymentProof`** (`payment_proofs`): el comprobante de un abono (tipo imagen o PDF, ruta en `FILES_DIR/proofs`, hash SHA-256, tamaño, quién lo subió). En espera tiene `payment_id` nulo y se puede borrar; adjunto es histórico (I-10): un disparador impide borrarlo, editarlo o reasignarlo.
- **`Refund`**: devolución de dinero asignada a un abono, con estado `POSTED` o `VOIDED`.
- **`RefundVoid`**: la anulación de una devolución, con motivo. Una por devolución.
- **`CommissionEntry`**: asiento de comisión con signo (acumulación, reversa, ajuste por devolución, ajuste manual o pago), con beneficiario, tasa y base propios. Un asiento por fuente y tipo. Los asientos de pago de comisión pueden llevar `event_id` nulo.
- **`Expense`** (`expenses`): gasto con importe, categoría fija, método de pago, fecha efectiva (`spentAt`), fecha de captura, salón y evento opcionales, concepto, proveedor y nota opcionales, quién lo registró y estado `POSTED` o `VOIDED`.
- **`ExpenseVoid`** (`expense_voids`): anulación de un gasto, con motivo, quién y cuándo. Una por gasto.
- **`CommissionPayment`** (`commission_payments`): pago de comisión a un vendedor (importe, método, fecha efectiva, nota, quién lo registró, estado `POSTED` o `VOIDED`).
- **`CommissionPaymentVoid`** (`commission_payment_voids`): anulación de un pago de comisión, con motivo, quién y cuándo. Una por pago.

### Documentos

- **`DocumentTemplate`**: plantilla de contrato, recibo o estado de cuenta, con versión y versión de diseño. Una activa por tipo. La columna `data` (`JSONB`, nula) guarda el `datos.json` de las plantillas de diseño 2; las de diseño 1 la dejan en `NULL`. Publicar inserta `version = max + 1` con `layoutVersion = 2` y mueve `activeKind`; las versiones anteriores no se borran (I-05).
- **`IssuedDocument`**: documento emitido. Congela una foto de datos (`dataSnapshot`), la plantilla y su versión y un folio único; solo cambia su estado técnico de generación del PDF (`PENDING`, `READY`, `FAILED`, `MISSING`). Una versión nueva de contrato apunta al anterior con `supersedesId`.

### Citas y mensajes (V5)

- **`Appointment`**: cita comercial (visita o llamada). Guarda cliente, vendedor, salón opcional, instante de inicio, duración, estado (`SCHEDULED`, `DONE`, `NO_SHOW`, `CANCELLED`), versión de agenda (`scheduleVersion`), zona horaria congelada y motivos de encimado o cancelación. No ocupa el salón: no hay fila en `occupancies`. Tabla `appointments`.
- **`MessageTemplate`**: una de las cinco plantillas fijas de WhatsApp (`key` único: al registrar, 1 h antes, 30 min antes, al inicio, reprogramación), con texto, destinatarios (`STAFF`, `CUSTOMER`, `BOTH`) y si está habilitada. Tabla `message_templates`.
- **`OutboundMessage`**: aviso de salida ligado a una cita y a una plantilla. Guarda destinatario (rol), hora programada, clave de deduplicación, estado del envío, clave de idempotencia del proveedor, teléfono y cuerpo renderizados, intentos y motivos de cancelación o error. Tabla `outbound_messages`.
- **`FakeWhatsAppMessage`**: registro del proveedor simulado en desarrollo y pruebas (idempotencia, destinatario, cuerpo e id de proveedor). Tabla `fake_whatsapp_messages`. No se usa con un proveedor real (Lebytek o Green API).

### Avisos del sistema (en construcción)

- **`SystemNotification`**: aviso de sistema que se manda al grupo de WhatsApp de la instalación (`WHATSAPP_GROUP_ID`), distinto de `OutboundMessage`, que sigue siendo solo de citas. Tabla `system_notifications`, migración `20261120120000_system_notifications`. Tiene estas columnas:
  - `id` (UUID v7), `kind` (texto) y `event_id` (texto, nulo). `event_id` no es clave foránea: solo sirve para consultar, de modo que el aviso sobrevive a cualquier cambio del evento y un gasto sin evento lo deja nulo.
  - `payload` (JSONB): los datos del aviso congelados cuando ocurrió la acción (nombres, importes como cadena de centavos, fechas locales, antes y después, quién lo hizo). El texto se arma desde el `payload` en cada envío y se guarda en `rendered_body`; editar el evento después no cambia un aviso ya creado.
  - `dedupe_key` (texto, único): segunda guarda contra duplicados. `systemNotificationsService.insert` la usa con `ON CONFLICT DO NOTHING` y avisa si la fila ya existía (`created: false`).
  - `status` (`MessageStatus`, el mismo enum que `outbound_messages`, por omisión `PENDING`), `provider_idempotency_key` (se crea al insertar y solo cambia tras un `throttled`), `provider_message_id`, `rendered_body`.
  - `attempts` (entero, por omisión 0), `first_attempt_at`, `last_error_kind`, `last_error_detail` y `claimed_at` (la hora en que un trabajo reclamó el envío; la guarda de «en vuelo» de [trabajos](trabajos.md#avisos-del-sistema-al-grupo) la lee).
  - `accepted_at`, `sent_at`, `created_at` y `updated_at`.
- **No guarda el destino.** El grupo se lee de `WHATSAPP_GROUP_ID` cada vez que se envía; un aviso pendiente usa el grupo vigente en ese momento, no el que había al crearlo.
- Restricciones e índices (SQL de la migración): `CHECK` de `attempts >= 0`, `CHECK` de que `kind` sea uno de `event.created`, `payment.registered`, `expense.registered` o `event.changed`, índice único de `dedupe_key`, índice de `(status, created_at)` e índice de `event_id`.
- Sin borrado físico: el disparador `system_notifications_no_delete` reutiliza la función `forbid_history_delete()` que creó V5 para `outbound_messages` ([spec §5.2](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#52-invariantes)).
- Sus `lastErrorKind` los escriben el envío y la consulta de estado: `PLAN`, `NO_GROUP`, `REJECTED_<código>`, `TRANSIENT`, `THROTTLED`, `UNCERTAIN` y `PROVIDER_FAILED`. Ver [trabajos](trabajos.md#avisos-del-sistema-al-grupo).

### Transversales

- **`IdempotencyRecord`**: claves de idempotencia con el hash de la petición y la respuesta guardada. Se conservan 30 días.
- **`AuditLog`**: auditoría de cambios críticos (quién, qué, antes y después, motivo). No se borra.
- **`WorkerHeartbeat`**: último latido de cada tarea del worker; lo lee `/api/health`.

### Asistente de arranque (V8)

El avance no se guarda como estado: se deduce de los datos cada vez que se pide. Solo hay dos marcas, las dos `TIMESTAMP(3)` nulas como el resto de las fechas del repositorio (el diseño pedía `timestamptz`; se siguió la convención del esquema):

- **`Company.onboardingConfirmedAt`** (`onboarding_confirmed_at`): se pone al confirmar el paso Empresa, dentro de la misma transacción de `settingsService.updateCompany` que guarda la zona horaria. Solo se escribe si estaba nula.
- **`Settings.policiesConfirmedAt`** (`policies_confirmed_at`): se pone al confirmar el paso Políticas, en la misma transacción de `settingsService.updateSettings`. Solo se escribe si estaba nula.

La migración `20261029202404_v8_onboarding_marks` agrega las dos columnas y las llena con `NOW()` en las instalaciones que ya tenían un salón activo, para que no caigan en el asistente.

**Cuándo un paso cuenta como hecho** (`buildProgress` en `src/modules/onboarding/domain.ts`):

| Paso o hito           | Hecho cuando                                                     |
| --------------------- | ---------------------------------------------------------------- |
| Empresa               | `Company.onboardingConfirmedAt` no es nula                       |
| Salón                 | Hay al menos un salón activo (`archivedAt` nulo)                 |
| Políticas             | `Settings.policiesConfirmedAt` no es nula                        |
| Catálogo (Plus y Max) | Hay al menos un paquete o servicio activo                        |
| Equipo (Plus y Max)   | Hay al menos un usuario activo que no es Propietario             |
| Primer cliente        | Existe al menos un cliente                                       |
| Apartado              | Existe un evento en `HOLD`, `CONFIRMED`, `COMPLETED` o `EXPIRED` |
| Abono                 | Existe al menos un `Payment`, en cualquier estado                |

Para el desvío al asistente, lo obligatorio cuenta como hecho cuando están las dos marcas y existe o existió un salón (se cuenta también el archivado). El hito Abono queda bloqueado («Tras apartar») mientras no haya ningún apartado ni abono.

Dos migraciones más de V8 solo cambian valores por defecto de columnas, sin tocar filas existentes: `20261029230306_brand_default_blue` (`company.primary_color` a `#366EDD`) y `20261102190918_policy_defaults` (`deposit_rule_value` 2000, `settlement_days_before` 14, `seller_max_discount_bps` 500).

- **`DamageGuarantee`** (`damage_guarantees`), con `damage_guarantee_reviews`, `damage_guarantee_voids`, `damage_guarantee_settlements` y `damage_guarantee_settlement_voids`: la garantía de daños y sus hechos. Una sola viva por evento y una sola resolución vigente (índices únicos parciales; disparadores impiden editar o borrar). «Devuelta» y «Retenida» se derivan de la resolución. `payment_proofs` e `issued_documents` ganan `guarantee_id`. La vista `cash_movements` suma cuatro orígenes `GUARANTEE*`.

## Lo que el esquema de Prisma no muestra

Estas garantías están en SQL de las migraciones, no en `schema.prisma`:

- Extensión `btree_gist` y la exclusión de ocupaciones por salón y rango; revisiones del rango (no vacío, finito, inicio incluido y fin excluido) y de que `kind = 'EVENT'` si y solo si hay `event_id`.
- Una clave foránea compuesta `(event_id, venue_id)` de `occupancies` hacia `events`: el salón de la ocupación es el del evento.
- Restricciones de fila única en `company` y `settings` (`id = 1`).
- Importes positivos en `payments` y `refunds`, y disparadores (`triggers`) que impiden actualizar los campos inmutables o borrar pagos, anulaciones, devoluciones, asientos de comisión, plantillas y documentos emitidos.
- El disparador `payments_guard` solo deja pasar `PENDING_REVIEW → POSTED | REJECTED` y `POSTED → REVERSED` (I-03); `payment_reviews` no se edita ni se borra, y un rechazo exige motivo; `payment_proofs_guard` protege el comprobante adjunto (I-10).
- Una tabla de históricos más sin borrado: en `system_notifications` el disparador `system_notifications_no_delete` impide borrar filas, y las restricciones `CHECK` de `attempts` y de `kind` solo existen en SQL (el esquema de Prisma declara `kind` como texto libre).
- Tres secuencias de folio (contrato, recibo y estado de cuenta) que usa `documentsService.insertIssued`.
- Vista **`cash_movements`**: unión de abonos, anulaciones, devoluciones, gastos y pagos de comisión con signo y fechas; se crea en la migración de V6b y **no está declarada en `schema.prisma`**. La lee `src/modules/reports/` con `$queryRaw`. V7 no agrega tablas: los reportes leen las que ya existen y la vista `cash_movements`.

## Convenciones

- Los identificadores de las tablas de negocio son UUID versión 7; los nombres de tabla y columna van en minúsculas con guiones bajos (`@@map`, `@map`).
- Dinero: `BIGINT` en centavos. Porcentajes: entero en puntos base. Ver [arquitectura](arquitectura.md#dinero).
- Fechas locales del evento (`eventDate`, `startLocal`, `endLocal`) son texto; los instantes (`paidAt`, `Occupancy.period`, `recordedAt`) se guardan en UTC. Ver [arquitectura](arquitectura.md#tiempo).
- Una migración por tarea, solo hacia adelante; no se editan las ya aplicadas ([AGENTS.md](../../AGENTS.md#arquitectura-que-no-se-negocia-en-una-tarea)).
- Los datos del módulo de trabajos viven en el esquema `pgboss` de la misma base, creado por pg-boss; no está en `schema.prisma`. Ver [trabajos](trabajos.md).
