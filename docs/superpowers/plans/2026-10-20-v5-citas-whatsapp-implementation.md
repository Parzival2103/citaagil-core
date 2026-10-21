# V5 Citas y WhatsApp — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Citas comerciales con aviso de solapamiento por vendedor, los cuatro recordatorios por WhatsApp y el aviso de reprogramación, enviados por el worker con reintentos y conciliación, con proveedor simulado y adaptador Lebytek; pantallas Citas y Mensajes, citas en la ficha del cliente, "Próximas citas" en Inicio, editor de plantillas y teléfono del usuario en Equipo.

**Architecture:** `src/modules/appointments/` es dueño de `Appointment`; `src/modules/notifications/` es dueño de `MessageTemplate`, `OutboundMessage`, `FakeWhatsAppMessage` y de los proveedores. Los casos de uso de `src/usecases/` toman el advisory lock del vendedor, el candado de la cita, la idempotencia, escriben cita y mensajes y encolan `reminders.send` con `fromPrisma(tx)` en la misma transacción. El worker procesa un trabajo por mensaje: comprueba, reclama con `UPDATE` condicional, llama al proveedor fuera de transacción y guarda el resultado.

**Tech Stack:** El de V0–V4 (Next.js 16.4, Prisma 7.10.0, pg-boss 12.37.1, Zod, Vitest, Playwright). Sin paquetes nuevos: `fetch` nativo de Node 24 con `AbortSignal.timeout`.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4) §1.3 (D-02, D-06, D-07, D-21, D-24), §3.5, §3.7, §4.2, §4.3, §5.4, §5.5, §7.2, §8.1, §8.3, §9.2 (CA-1, CA-7, CA-15, CA-19, CA-23, CA-25). **Alcance aprobado:** `docs/superpowers/plans/2026-10-20-v5-citas-whatsapp-scope.md` (decisiones 1–19). Contrato Lebytek: `../WhatsApiLebytek/docs/integration/waapi-api-contract.md` (`POST /messages` → `202 { publicId, status }` sin envoltura `data`; `GET /messages/{publicId}` → `{ publicId, status: queued|sent|failed, … }`).

## Global Constraints

- **Predecesor:** V4 fusionado en `main` (`0754e92`). Rama de trabajo: `v5-citas-whatsapp`. Ver Task 0.
- Una instalación = una empresa; sin `tenant_id`. Server Action = `parse(Zod) → requireCtx() → usecase(ctx, input)` → `Result<T>`. Lecturas: Server Component → `requireCtx()` → `queries.ts`.
- `src/modules/<m>` no importa `service.ts` de otro módulo ni escribe tablas ajenas; solo `src/usecases/*` coordinan varios servicios con la misma `tx`.
- `ctx` solo desde sesión en servidor; `authorize(ctx, action, venueId?)` en cada vía; nunca confiar en ids de alcance del cliente.
- Tiempo: solo `src/lib/time` y `src/lib/calendar-format`. Prohibido `new Date(y, m, d)` y offsets fijos. La cita congela `timeZone` al crearse (decisión 16).
- Concurrencia: `READ COMMITTED`; advisory lock por vendedor (`pg_advisory_xact_lock(hashtext('appointment-seller:' || sellerId))`, varios en orden ascendente de id) **antes** de `SELECT … FOR UPDATE` de la cita y antes de la idempotencia; reintento solo `40P01`/`40001` (ya en `withTx`).
- Llamadas externas (proveedor de WhatsApp) **fuera** de transacción. Encolado atómico con `enqueueInTx` (`fromPrisma(tx)`).
- Idempotencia (decisión 15): scopes `appointment.schedule`, `appointment.update`, `appointment.reschedule`, `appointment.cancel`, `appointment.changeSeller`, `appointment.close`, `message.retry`, `message.reconcile`. El `request` no incluye la clave.
- Permisos (decisión 14): `appointment.write` (V+) citas propias; `appointment.manage` (A+) citas de otros, cambiar vendedor, anular solapamiento; `message.manage` (A+); `template.manage` (P); `user.manage` (P); worker con `system.sendMessage` / `system.pollMessage`.
- Módulo `notifications` apagado (decisión 3): Citas siguen; no nacen mensajes; Mensajes y Plantillas `Forbidden` y ocultas; `reminders.send` deja `CANCELLED(MODULE_DISABLED)`.
- Destinatario (decisión 4): 10 dígitos → `52` + número; 12–13 dígitos que empiezan con `52` → igual; otro → inválido.
- **Una sola migración** (Task 1). No editar migraciones aplicadas. Prisma 7.10.0 exacto. No instalar paquetes.
- UI: español, tokens semánticos (sin hex de marca), `min-h-11`, estado en texto además de color, confirmación con resumen en acciones irreversibles, nunca éxito antes de la respuesta del servidor; formularios del producto con `useSubmit` (`{ idempotent: true }`); Configuración con `useActionState`. Este Next.js tiene cambios incompatibles con lo que conoces: antes de escribir en `src/app`, lee la guía relevante en `node_modules/next/dist/docs/01-app/` y sigue los archivos vecinos.
- Antes de cualquier comando: `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"`; `pnpm db:up` si Postgres no corre. No correr `pnpm test:db` y `pnpm test:e2e` a la vez. En un worktree nuevo: `cp ../../.env .env && pnpm install --frozen-lockfile && pnpm prisma generate`.
- Cierre de cada tarea: prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` si toca `src/app`. Commits `feat|fix|test|chore|docs(scope): …` terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. El ejecutor **no** edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, `docs/agent/*`, el spec, el alcance ni el plan maestro.

---

## File Structure

**Nuevos**

| Archivo | Responsabilidad |
|---|---|
| `prisma/migrations/<ts>_v5_appointments_messages/migration.sql` | tablas, enums, `CHECK`, triggers de no borrado, siembra de plantillas |
| `src/modules/appointments/schemas.ts` | Zod de los casos de uso de citas |
| `src/modules/appointments/domain/overlap.ts` | `appointmentEnd`, `findOverlap` |
| `src/modules/appointments/domain/labels.ts` | `KIND_LABEL`, `STATUS_LABEL` |
| `src/modules/appointments/lock.ts` | `lockSellers`, `lockAppointment` |
| `src/modules/appointments/access.ts` | `appointmentScopeWhere`, `sellerSharesScope`, `assertAppointmentAccess`, `assertAppointmentScope` |
| `src/modules/appointments/service.ts` | escritura de `appointments` con `tx` |
| `src/modules/appointments/queries.ts` | listas y detalle con alcance |
| `src/modules/notifications/domain/templates.ts` | claves, variables, textos por defecto, `renderTemplate`, `unknownVariables`, `templateValues`, etiquetas |
| `src/modules/notifications/domain/schedule.ts` | `planMessages` |
| `src/modules/notifications/domain/phone.ts` | `normalizeWhatsAppRecipient` |
| `src/modules/notifications/providers/types.ts` | `WhatsAppProvider` y tipos de resultado |
| `src/modules/notifications/providers/fake.ts` | `FakeProvider` con guion para pruebas |
| `src/modules/notifications/providers/lebytek.ts` | adaptador HTTP de Lebytek |
| `src/modules/notifications/providers/index.ts` | `getWhatsAppProvider` |
| `src/modules/notifications/schemas.ts` | Zod de mensajes y plantillas |
| `src/modules/notifications/service.ts` | escritura de `outbound_messages` y `message_templates` |
| `src/modules/notifications/queries.ts` | Mensajes, avisos de una cita, plantillas |
| `src/usecases/notifications-module.ts` | `notificationsOn(tx)`, `assertNotificationsOn()` |
| `src/usecases/appointment-messages.ts` | `queueMessagesInTx` |
| `src/usecases/schedule-appointment.ts` | `scheduleAppointment` |
| `src/usecases/update-appointment.ts` | `updateAppointment` |
| `src/usecases/reschedule-appointment.ts` | `rescheduleAppointment` |
| `src/usecases/cancel-appointment.ts` | `cancelAppointment` |
| `src/usecases/change-appointment-seller.ts` | `changeAppointmentSeller` |
| `src/usecases/close-appointment.ts` | `closeAppointment` |
| `src/usecases/send-reminder.ts` | `sendReminder` |
| `src/usecases/poll-reminder.ts` | `pollReminder`, `reconcileReminders` |
| `src/usecases/retry-message.ts` | `retryMessage`, `reconcileMessage` |
| `src/usecases/update-message-template.ts` | `updateMessageTemplate` |
| `src/jobs/handlers/reminders.ts` | handlers de `reminders.*` |
| `src/app/(app)/mas/page.tsx` | menú "Más" |
| `src/app/(app)/citas/{page.tsx,actions.ts,appointment-form.tsx}` | lista y alta |
| `src/app/(app)/citas/nueva/page.tsx` | página de alta |
| `src/app/(app)/citas/[id]/{page.tsx,appointment-actions.tsx}` | detalle y acciones |
| `src/app/(app)/mensajes/{page.tsx,actions.ts,message-actions.tsx}` | pantalla Mensajes |
| `src/app/(app)/(v0)/configuracion/plantillas-whatsapp/{page.tsx,actions.ts,template-form.tsx}` | editor de plantillas |
| `src/app/(app)/(v0)/configuracion/equipo/user-phone-form.tsx` | teléfono del usuario |
| `tests/helpers/appointments-seed.ts` | ayudantes de citas y mensajes |
| `tests/unit/appointments-domain.test.ts`, `tests/unit/notifications-domain.test.ts`, `tests/unit/lebytek-provider.test.ts` | dominio y adaptador |
| `tests/db/appointments-schema.test.ts`, `tests/db/schedule-appointment.test.ts`, `tests/db/appointment-lifecycle.test.ts`, `tests/db/reminders-send.test.ts`, `tests/db/reminders-stale.test.ts`, `tests/db/appointments-queries.test.ts`, `tests/db/message-templates.test.ts` | BD |
| `tests/e2e/v5-citas.spec.ts` | recorrido |

**Modificados:** `prisma/schema.prisma`, `src/lib/authz.ts`, `src/lib/config.ts`, `.env.example`, `src/jobs/{queues.ts,boss.ts,worker.ts}`, `src/modules/auth-access/{schemas.ts,service.ts}`, `src/components/shell/app-shell.tsx`, `src/app/(app)/(v0)/layout.tsx`, `src/app/(app)/(v0)/inicio/page.tsx`, `src/app/(app)/(v0)/configuracion/equipo/{page.tsx,actions.ts}`, `src/app/(app)/clientes/[id]/page.tsx`, `tests/helpers/db.ts`, `tests/unit/authz.test.ts`, `tests/unit/config.test.ts` (si existe).

---

### Task 0: Comprobar que V4 está en `main` como dice su cierre

**Req/CA:** predecesor integrado (AGENTS.md). Sin código.

- [ ] **Step 1: Predecesor y última migración**

Run:

```bash
git log --oneline main | grep -c "Merge branch 'v4b-documentos'"
ls prisma/migrations | tail -2
grep -n "reminderLateToleranceMin\|appointmentDefaultDurationMin\|notifications" prisma/schema.prisma
grep -n "'message.manage'\|'template.manage'\|'system.sendMessage'\|'system.pollMessage'" src/lib/authz.ts
grep -n "WHATSAPP_PROVIDER\|LEBYTEK_" src/lib/config.ts
grep -n "export async function enqueueInTx\|export function enqueueInTx" src/jobs/boss.ts
grep -n "export function usePhoneMatches" "src/app/(app)/use-phone-matches.ts"
grep -n "export function DuplicateMatches" "src/app/(app)/duplicate-matches.tsx"
grep -n "async createInTx" src/modules/customers/service.ts
grep -n "Disponible en una próxima entrega" "src/app/(app)/clientes/[id]/page.tsx"
```

Expected: `1`; la penúltima carpeta termina en `_v4a_documents`; cada `grep` imprime al menos una línea. Si alguno no imprime nada, **detente** y entrega la lista al coordinador.

- [ ] **Step 2: Suites en verde antes de empezar**

Run: `pnpm test && pnpm vitest run --project db tests/db/settings.test.ts tests/db/auth-access.test.ts tests/db/pgboss.test.ts`
Expected: PASS. Si algo falla, detente.

---

### Task 1: Esquema de citas, plantillas y mensajes

**Req/CA:** §5.1, §5.2 (históricos no se borran), §8.1 (`OutboundMessage`, `MessageTemplate`), decisiones 9, 10, 13 del alcance.

**Files:**
- Modify: `prisma/schema.prisma`, `tests/helpers/db.ts`
- Create: migración `*_v5_appointments_messages`, `src/modules/notifications/domain/templates.ts` (solo `TEMPLATE_KEYS`, `MESSAGE_TEMPLATE_DEFAULTS` en esta tarea; la Task 2 lo completa)
- Test: `tests/db/appointments-schema.test.ts`

**Interfaces:**
- Produces: modelos Prisma `Appointment`, `MessageTemplate`, `OutboundMessage`, `FakeWhatsAppMessage`; enums `AppointmentKind`, `AppointmentStatus`, `MessageRecipients`, `RecipientRole`, `MessageStatus`; `TEMPLATE_KEYS`, `type TemplateKey`, `MESSAGE_TEMPLATE_DEFAULTS: Record<TemplateKey, string>`; `truncateAll()` restaura las cinco plantillas.

- [ ] **Step 1: Textos por defecto (fuente única para la migración y las pruebas)**

Crea `src/modules/notifications/domain/templates.ts`:

```ts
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
```

- [ ] **Step 2: Escribir la prueba que falla**

Crea `tests/db/appointments-schema.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { MESSAGE_TEMPLATE_DEFAULTS, TEMPLATE_KEYS } from '@/modules/notifications/domain/templates'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedVenue } from '../helpers/scheduling-seed'

async function seedAppointment() {
  const venue = await seedVenue()
  const customer = await prisma.customer.create({ data: { name: 'Ana', phone: '6645550900' } })
  return prisma.appointment.create({
    data: {
      customerId: customer.id,
      venueId: venue.id,
      sellerId: 'u-seller',
      startsAt: new Date('2030-01-10T18:00:00Z'),
      durationMin: 60,
      kind: 'VISIT',
      timeZone: 'America/Tijuana',
      createdById: 'u-seller',
    },
  })
}

describe('esquema de V5', () => {
  beforeEach(resetScheduling)

  it('siembra las cinco plantillas habilitadas, a STAFF, con los textos por defecto', async () => {
    const rows = await prisma.messageTemplate.findMany({ orderBy: { key: 'asc' } })
    expect(rows.map((r) => r.key).sort()).toEqual([...TEMPLATE_KEYS].sort())
    for (const r of rows) {
      expect(r).toMatchObject({ recipients: 'STAFF', enabled: true })
      expect(r.body).toBe(MESSAGE_TEMPLATE_DEFAULTS[r.key as keyof typeof MESSAGE_TEMPLATE_DEFAULTS])
    }
  })

  it('truncateAll restaura las plantillas editadas', async () => {
    await prisma.messageTemplate.update({
      where: { key: 'appointment.h1' },
      data: { body: 'otro', enabled: false, recipients: 'BOTH' },
    })
    await resetScheduling()
    const h1 = await prisma.messageTemplate.findUniqueOrThrow({ where: { key: 'appointment.h1' } })
    expect(h1).toMatchObject({
      body: MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'],
      enabled: true,
      recipients: 'STAFF',
    })
  })

  it('una clave de plantilla desconocida no entra', async () => {
    await expect(
      prisma.messageTemplate.create({ data: { key: 'appointment.otro', body: 'x' } }),
    ).rejects.toThrow()
  })

  it('cita y mensaje son históricos: no se borran', async () => {
    const appt = await seedAppointment()
    const msg = await prisma.outboundMessage.create({
      data: {
        appointmentId: appt.id,
        templateKey: 'appointment.created',
        recipientRole: 'STAFF',
        scheduleVersion: 1,
        scheduledFor: new Date(),
        dedupeKey: `${appt.id}:appointment.created:STAFF:1`,
        providerIdempotencyKey: crypto.randomUUID(),
      },
    })
    await expect(
      withPgClient((c) => c.query('DELETE FROM outbound_messages WHERE id = $1', [msg.id])),
    ).rejects.toThrow(/no se borra/)
    await expect(
      withPgClient((c) => c.query('DELETE FROM appointments WHERE id = $1', [appt.id])),
    ).rejects.toThrow(/no se borra/)
  })

  it('dedupeKey es única y cancelReason solo admite los motivos de §8.1', async () => {
    const appt = await seedAppointment()
    const base = {
      appointmentId: appt.id,
      templateKey: 'appointment.h1',
      recipientRole: 'STAFF' as const,
      scheduleVersion: 1,
      scheduledFor: new Date(),
      dedupeKey: `${appt.id}:appointment.h1:STAFF:1`,
    }
    await prisma.outboundMessage.create({ data: { ...base, providerIdempotencyKey: crypto.randomUUID() } })
    await expect(
      prisma.outboundMessage.create({ data: { ...base, providerIdempotencyKey: crypto.randomUUID() } }),
    ).rejects.toThrow()
    await expect(
      prisma.outboundMessage.create({
        data: {
          ...base,
          dedupeKey: `${appt.id}:appointment.h1:STAFF:2`,
          scheduleVersion: 2,
          providerIdempotencyKey: crypto.randomUUID(),
          status: 'CANCELLED',
          cancelReason: 'POR_GUSTO',
        },
      }),
    ).rejects.toThrow()
  })
})
```

- [ ] **Step 3: Modelos Prisma**

En `prisma/schema.prisma`:

1. En `model User` agrega: `appointmentsAsSeller Appointment[] @relation("AppointmentSeller")` y `appointmentsCreated Appointment[] @relation("AppointmentCreatedBy")`.
2. En `model Customer` agrega: `appointments Appointment[]`.
3. En `model Venue` agrega: `appointments Appointment[]`.
4. Al final del archivo agrega:

```prisma
enum AppointmentKind {
  VISIT
  CALL
}

enum AppointmentStatus {
  SCHEDULED
  DONE
  NO_SHOW
  CANCELLED
}

enum MessageRecipients {
  STAFF
  CUSTOMER
  BOTH
}

enum RecipientRole {
  STAFF
  CUSTOMER
}

enum MessageStatus {
  PENDING
  SENDING
  ACCEPTED
  SENT
  FAILED_PROVIDER
  FAILED
  CANCELLED
  UNCERTAIN
}

model Appointment {
  id                    String            @id @default(uuid(7))
  customerId            String            @map("customer_id")
  venueId               String?           @map("venue_id")
  sellerId              String            @map("seller_id")
  startsAt              DateTime          @map("starts_at")
  durationMin           Int               @map("duration_min")
  kind                  AppointmentKind
  interestDate          String?           @map("interest_date")
  notes                 String?
  status                AppointmentStatus @default(SCHEDULED)
  scheduleVersion       Int               @default(1) @map("schedule_version")
  overlapOverrideReason String?           @map("overlap_override_reason")
  cancelReason          String?           @map("cancel_reason")
  closedAt              DateTime?         @map("closed_at")
  timeZone              String            @map("time_zone")
  createdById           String            @map("created_by_id")
  createdAt             DateTime          @default(now()) @map("created_at")
  updatedAt             DateTime          @updatedAt @map("updated_at")
  customer              Customer          @relation(fields: [customerId], references: [id])
  venue                 Venue?            @relation(fields: [venueId], references: [id])
  seller                User              @relation("AppointmentSeller", fields: [sellerId], references: [id])
  createdBy             User              @relation("AppointmentCreatedBy", fields: [createdById], references: [id])
  messages              OutboundMessage[]

  @@index([sellerId, startsAt])
  @@index([customerId, startsAt])
  @@index([venueId, startsAt])
  @@map("appointments")
}

model MessageTemplate {
  id         String            @id @default(uuid(7))
  key        String            @unique
  body       String
  recipients MessageRecipients @default(STAFF)
  enabled    Boolean           @default(true)
  updatedAt  DateTime          @updatedAt @map("updated_at")

  @@map("message_templates")
}

model OutboundMessage {
  id                     String        @id @default(uuid(7))
  appointmentId          String        @map("appointment_id")
  templateKey            String        @map("template_key")
  recipientRole          RecipientRole @map("recipient_role")
  scheduleVersion        Int           @map("schedule_version")
  scheduledFor           DateTime      @map("scheduled_for")
  dedupeKey              String        @unique @map("dedupe_key")
  status                 MessageStatus @default(PENDING)
  providerIdempotencyKey String        @map("provider_idempotency_key")
  providerMessageId      String?       @map("provider_message_id")
  recipientPhone         String?       @map("recipient_phone")
  renderedBody           String?       @map("rendered_body")
  attempts               Int           @default(0)
  firstAttemptAt         DateTime?     @map("first_attempt_at")
  lastErrorKind          String?       @map("last_error_kind")
  lastErrorDetail        String?       @map("last_error_detail")
  cancelReason           String?       @map("cancel_reason")
  claimedAt              DateTime?     @map("claimed_at")
  acceptedAt             DateTime?     @map("accepted_at")
  sentAt                 DateTime?     @map("sent_at")
  staleAt                DateTime?     @map("stale_at")
  staleReason            String?       @map("stale_reason")
  reconcileNote          String?       @map("reconcile_note")
  createdAt              DateTime      @default(now()) @map("created_at")
  updatedAt              DateTime      @updatedAt @map("updated_at")
  appointment            Appointment   @relation(fields: [appointmentId], references: [id])

  @@index([status, scheduledFor])
  @@index([appointmentId])
  @@map("outbound_messages")
}

model FakeWhatsAppMessage {
  id                String   @id @default(uuid(7))
  idempotencyKey    String   @unique @map("idempotency_key")
  recipient         String
  body              String
  providerMessageId String   @map("provider_message_id")
  createdAt         DateTime @default(now()) @map("created_at")

  @@map("fake_whatsapp_messages")
}
```

- [ ] **Step 4: Generar la migración y añadir el SQL manual**

Run: `pnpm db:up && pnpm prisma migrate dev --create-only --name v5_appointments_messages`
Expected: una carpeta nueva `prisma/migrations/<timestamp>_v5_appointments_messages/` con `CREATE TYPE`, `CREATE TABLE` de las cuatro tablas, índices y FK. Si además aparece una carpeta vacía, bórrala (no se commitea).

Añade al **final** de ese `migration.sql`:

```sql
-- §8.1: claves cerradas de plantilla y motivos de cancelación (SQL manual; Prisma no modela CHECK).
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_key_known"
  CHECK (key IN ('appointment.created', 'appointment.h1', 'appointment.m30',
                 'appointment.start', 'appointment.rescheduled'));
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_template_key_known"
  CHECK (template_key IN ('appointment.created', 'appointment.h1', 'appointment.m30',
                          'appointment.start', 'appointment.rescheduled'));
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_cancel_reason_known"
  CHECK (cancel_reason IS NULL OR cancel_reason IN ('TOO_LATE', 'LATE', 'RESCHEDULED',
    'APPOINTMENT_CANCELLED', 'APPOINTMENT_CLOSED', 'TEMPLATE_DISABLED', 'MODULE_DISABLED',
    'DUPLICATE_PHONE'));
ALTER TABLE "outbound_messages" ADD CONSTRAINT "outbound_messages_attempts_nonneg"
  CHECK (attempts >= 0);
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_duration_range"
  CHECK (duration_min BETWEEN 15 AND 480);

-- §5.2: citas y mensajes son históricos; nunca se borran.
CREATE FUNCTION forbid_history_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Histórico: una cita o un mensaje no se borra' USING ERRCODE = 'P0001';
END $$;
CREATE TRIGGER appointments_no_delete BEFORE DELETE ON "appointments"
  FOR EACH ROW EXECUTE FUNCTION forbid_history_delete();
CREATE TRIGGER outbound_messages_no_delete BEFORE DELETE ON "outbound_messages"
  FOR EACH ROW EXECUTE FUNCTION forbid_history_delete();

-- Plantillas por defecto (D-06, D-21): las cinco habilitadas y dirigidas al personal.
INSERT INTO "message_templates" (id, key, body, recipients, enabled, updated_at) VALUES
(gen_random_uuid()::text, 'appointment.created',
 'Nueva cita: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}) el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}. Atiende {{vendedor.nombre}}.',
 'STAFF', true, now()),
(gen_random_uuid()::text, 'appointment.h1',
 'En 1 hora: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.',
 'STAFF', true, now()),
(gen_random_uuid()::text, 'appointment.m30',
 'En 30 minutos: {{cita.tipo}} con {{cliente.nombre}} a las {{cita.hora}}, {{salon.nombre}}.',
 'STAFF', true, now()),
(gen_random_uuid()::text, 'appointment.start',
 'Es la hora: {{cita.tipo}} con {{cliente.nombre}} ({{cliente.telefono}}), {{salon.nombre}}.',
 'STAFF', true, now()),
(gen_random_uuid()::text, 'appointment.rescheduled',
 'Cita reprogramada: {{cita.tipo}} con {{cliente.nombre}}, ahora el {{cita.fecha}} a las {{cita.hora}}, {{salon.nombre}}.',
 'STAFF', true, now());
```

Nota: `TRUNCATE` no dispara triggers `BEFORE DELETE`, así que `truncateAll()` sigue funcionando.

- [ ] **Step 5: `truncateAll` conserva y restaura las plantillas**

En `tests/helpers/db.ts`:

1. Importa `import { MESSAGE_TEMPLATE_DEFAULTS } from '@/modules/notifications/domain/templates'`.
2. Cambia la lista de exclusión a `NOT IN ('_prisma_migrations', 'document_templates', 'message_templates')` y su comentario a "`document_templates` y `message_templates` son datos de referencia sembrados por la migración".
3. Después del `TRUNCATE`, dentro del mismo `withPgClient`, añade:

```ts
    // Las pruebas editan plantillas de WhatsApp: cada base limpia vuelve a los textos sembrados.
    for (const [key, body] of Object.entries(MESSAGE_TEMPLATE_DEFAULTS)) {
      await c.query(
        `UPDATE message_templates SET body = $2, recipients = 'STAFF', enabled = true, updated_at = now() WHERE key = $1`,
        [key, body],
      )
    }
```

(Muévelo antes del `return` temprano de `rows.length === 0`, o deja el `UPDATE` fuera de esa condición: debe correr siempre.)

- [ ] **Step 6: Aplicar, generar y ejecutar**

Run: `pnpm prisma migrate dev && pnpm prisma generate && pnpm vitest run --project db tests/db/appointments-schema.test.ts`
Expected: PASS 5/5.

- [ ] **Step 7: Sin deriva y sin regresiones de esquema**

Run: `pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma && pnpm vitest run --project db tests/db/health.test.ts tests/db/cli.test.ts tests/db/documents-schema.test.ts tests/db/settings.test.ts`
Expected: `No difference detected.` y todo en verde.

- [ ] **Step 8: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add prisma src/modules/notifications/domain/templates.ts tests/helpers/db.ts tests/db/appointments-schema.test.ts
git commit -m "feat(appointments): esquema de citas, plantillas y mensajes de WhatsApp

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Dominio puro — solapamiento, horas de los avisos, teléfono y plantillas

**Req/CA:** D-07 (solapamiento por vendedor), §8.1 (horas, variables, destinatario), CA-7 (`TOO_LATE`), decisiones 4 y 13.

**Files:**
- Create: `src/modules/appointments/domain/overlap.ts`, `src/modules/appointments/domain/labels.ts`, `src/modules/notifications/domain/schedule.ts`, `src/modules/notifications/domain/phone.ts`
- Modify: `src/modules/notifications/domain/templates.ts`
- Test: `tests/unit/appointments-domain.test.ts`, `tests/unit/notifications-domain.test.ts`

**Interfaces:**
- Consumes: `TEMPLATE_KEYS`, `TemplateKey`, `MESSAGE_TEMPLATE_DEFAULTS` (Task 1); `instantToLocal`, `localToInstant` (`src/lib/time`); `formatLongDate` (`src/lib/calendar-format`).
- Produces:
  - `type Slot = { startsAt: Date; durationMin: number }`; `appointmentEnd(s: Slot): Date`; `findOverlap<T extends Slot & { id: string }>(candidate: Slot & { id?: string }, others: readonly T[]): T | null`.
  - `KIND_LABEL: Record<'VISIT' | 'CALL', string>`; `STATUS_LABEL: Record<'SCHEDULED' | 'DONE' | 'NO_SHOW' | 'CANCELLED', string>`.
  - `REMINDER_KEYS`, `RESCHEDULE_KEYS` (`readonly TemplateKey[]`); `type PlannedMessage = { templateKey: TemplateKey; recipientRole: 'STAFF' | 'CUSTOMER'; scheduledFor: Date; tooLate: boolean }`; `planMessages(p: { keys: readonly TemplateKey[]; templates: readonly { key: string; recipients: 'STAFF' | 'CUSTOMER' | 'BOTH'; enabled: boolean }[]; startsAt: Date; now: Date }): PlannedMessage[]`.
  - `normalizeWhatsAppRecipient(raw: string | null | undefined): string | null`.
  - `TEMPLATE_VARIABLES`, `type TemplateVariable`, `type TemplateValues = Record<TemplateVariable, string>`; `unknownVariables(body: string): string[]`; `renderTemplate(body: string, values: TemplateValues): string`; `templateValues(p: { customerName: string; customerPhone: string; startsAt: Date; timeZone: string; kind: 'VISIT' | 'CALL'; venueName: string | null; sellerName: string; interestDate: string | null }): TemplateValues`; `SAMPLE_VALUES: TemplateValues`; `TEMPLATE_LABEL: Record<TemplateKey, string>`; `CANCEL_REASON_LABEL: Record<string, string>`; `MESSAGE_STATUS_LABEL: Record<string, string>`; `RECIPIENTS_LABEL: Record<'STAFF' | 'CUSTOMER' | 'BOTH', string>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Crea `tests/unit/appointments-domain.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { appointmentEnd, findOverlap } from '@/modules/appointments/domain/overlap'

const at = (iso: string) => new Date(iso)

describe('solapamiento por vendedor (D-07)', () => {
  const base = { id: 'a', startsAt: at('2030-01-10T18:00:00Z'), durationMin: 60 }

  it('el fin es inicio + duración', () => {
    expect(appointmentEnd(base).toISOString()).toBe('2030-01-10T19:00:00.000Z')
  })

  it('choca si se enciman; adyacentes no chocan', () => {
    expect(findOverlap({ startsAt: at('2030-01-10T18:30:00Z'), durationMin: 60 }, [base])).toBe(base)
    expect(findOverlap({ startsAt: at('2030-01-10T17:30:00Z'), durationMin: 31 }, [base])).toBe(base)
    expect(findOverlap({ startsAt: at('2030-01-10T19:00:00Z'), durationMin: 30 }, [base])).toBeNull()
    expect(findOverlap({ startsAt: at('2030-01-10T17:00:00Z'), durationMin: 60 }, [base])).toBeNull()
  })

  it('no choca consigo misma al reprogramar', () => {
    expect(findOverlap({ id: 'a', startsAt: at('2030-01-10T18:15:00Z'), durationMin: 60 }, [base])).toBeNull()
  })
})
```

Crea `tests/unit/notifications-domain.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { localToInstant } from '@/lib/time'
import { normalizeWhatsAppRecipient } from '@/modules/notifications/domain/phone'
import { planMessages, REMINDER_KEYS, RESCHEDULE_KEYS } from '@/modules/notifications/domain/schedule'
import {
  MESSAGE_TEMPLATE_DEFAULTS,
  renderTemplate,
  SAMPLE_VALUES,
  TEMPLATE_KEYS,
  templateValues,
  unknownVariables,
} from '@/modules/notifications/domain/templates'

const TZ = 'America/Tijuana'
const enabled = (recipients: 'STAFF' | 'CUSTOMER' | 'BOTH' = 'STAFF') =>
  TEMPLATE_KEYS.map((key) => ({ key, recipients, enabled: true }))

describe('horas de los avisos (§8.1, CA-7)', () => {
  const now = new Date('2030-01-10T15:00:00Z')

  it('cita a 3 h: created ahora, h1 −60, m30 −30, start al inicio; ninguno tarde', () => {
    const startsAt = new Date('2030-01-10T18:00:00Z')
    const planned = planMessages({ keys: REMINDER_KEYS, templates: enabled(), startsAt, now })
    expect(planned.map((p) => [p.templateKey, p.recipientRole, p.scheduledFor.toISOString(), p.tooLate])).toEqual([
      ['appointment.created', 'STAFF', '2030-01-10T15:00:00.000Z', false],
      ['appointment.h1', 'STAFF', '2030-01-10T17:00:00.000Z', false],
      ['appointment.m30', 'STAFF', '2030-01-10T17:30:00.000Z', false],
      ['appointment.start', 'STAFF', '2030-01-10T18:00:00.000Z', false],
    ])
  })

  it('cita a 20 min: h1 y m30 nacen tarde; created y start no', () => {
    const startsAt = new Date('2030-01-10T15:20:00Z')
    const late = planMessages({ keys: REMINDER_KEYS, templates: enabled(), startsAt, now })
      .filter((p) => p.tooLate)
      .map((p) => p.templateKey)
    expect(late).toEqual(['appointment.h1', 'appointment.m30'])
  })

  it('BOTH crea STAFF y CUSTOMER; deshabilitada no crea nada', () => {
    const startsAt = new Date('2030-01-10T18:00:00Z')
    const templates = TEMPLATE_KEYS.map((key) => ({
      key,
      recipients: 'BOTH' as const,
      enabled: key !== 'appointment.m30',
    }))
    const planned = planMessages({ keys: REMINDER_KEYS, templates, startsAt, now })
    expect(planned).toHaveLength(6)
    expect(planned.some((p) => p.templateKey === 'appointment.m30')).toBe(false)
  })

  it('reprogramar crea h1, m30, start y rescheduled inmediato; no repite created (D-21)', () => {
    expect(RESCHEDULE_KEYS).toEqual([
      'appointment.h1',
      'appointment.m30',
      'appointment.start',
      'appointment.rescheduled',
    ])
    const startsAt = new Date('2030-01-10T18:00:00Z')
    const r = planMessages({ keys: RESCHEDULE_KEYS, templates: enabled(), startsAt, now })
    expect(r.find((p) => p.templateKey === 'appointment.rescheduled')?.scheduledFor).toEqual(now)
  })
})

describe('destinatario de WhatsApp (decisión 4)', () => {
  it.each([
    ['6645550101', '526645550101'],
    ['664 555 0101', '526645550101'],
    ['(664) 555-0101', '526645550101'],
    ['+52 664 555 0101', '526645550101'],
    ['5216645550101', '5216645550101'],
  ])('%s → %s', (raw, expected) => {
    expect(normalizeWhatsAppRecipient(raw)).toBe(expected)
  })

  it.each([[null], [''], ['12345'], ['14155550101'], ['abcdefghij']])('%s es inválido', (raw) => {
    expect(normalizeWhatsAppRecipient(raw)).toBeNull()
  })
})

describe('plantillas (decisión 13)', () => {
  it('los textos por defecto solo usan variables conocidas', () => {
    for (const body of Object.values(MESSAGE_TEMPLATE_DEFAULTS)) expect(unknownVariables(body)).toEqual([])
  })

  it('detecta variables desconocidas', () => {
    expect(unknownVariables('Hola {{cliente.nombre}} {{cliente.rfc}} {{ evento.total }}')).toEqual([
      'cliente.rfc',
      'evento.total',
    ])
  })

  it('renderiza con textos de respaldo y en la zona de la cita', () => {
    // 2030-01-10 18:00 UTC = jueves 10 de enero, 10:00 en Tijuana.
    const values = templateValues({
      customerName: 'Ana López',
      customerPhone: '6645550900',
      startsAt: new Date('2030-01-10T18:00:00Z'),
      timeZone: TZ,
      kind: 'CALL',
      venueName: null,
      sellerName: 'Vendedora',
      interestDate: null,
    })
    expect(renderTemplate(MESSAGE_TEMPLATE_DEFAULTS['appointment.created'], values)).toBe(
      'Nueva cita: Llamada con Ana López (6645550900) el jueves 10 de enero de 2030 a las 10:00, sin salón. Atiende Vendedora.',
    )
    expect(values['evento.fechaInteres']).toBe('sin fecha')
  })

  it('la hora respeta el cambio de horario de Tijuana', () => {
    // 8 de marzo de 2026: Tijuana pasa a UTC−7 a las 02:00.
    const startsAt = localToInstant('2026-03-08', '10:00', TZ)
    const values = templateValues({ ...SAMPLE_INPUT, startsAt })
    expect(values['cita.hora']).toBe('10:00')
    expect(values['cita.fecha']).toBe('domingo 8 de marzo de 2026')
  })

  it('SAMPLE_VALUES tiene todas las variables', () => {
    expect(renderTemplate('{{cliente.nombre}}|{{salon.nombre}}', SAMPLE_VALUES)).not.toContain('{{')
  })
})

const SAMPLE_INPUT = {
  customerName: 'Ana',
  customerPhone: '6645550900',
  startsAt: new Date(),
  timeZone: TZ,
  kind: 'VISIT' as const,
  venueName: 'Salón Jardín',
  sellerName: 'Vendedora',
  interestDate: '2030-05-01',
}
```

- [ ] **Step 2: Ejecutar y comprobar que fallan**

Run: `pnpm vitest run --project unit tests/unit/appointments-domain.test.ts tests/unit/notifications-domain.test.ts`
Expected: FAIL — no existen los módulos.

- [ ] **Step 3: Implementar el solapamiento y las etiquetas de cita**

Crea `src/modules/appointments/domain/overlap.ts`:

```ts
const MINUTE = 60_000

export type Slot = { startsAt: Date; durationMin: number }

export function appointmentEnd(s: Slot): Date {
  return new Date(s.startsAt.getTime() + s.durationMin * MINUTE)
}

/**
 * D-07: `[inicio, fin)` contra las citas del mismo vendedor. Adyacentes no chocan; la cita que se
 * reprograma no choca consigo misma.
 */
export function findOverlap<T extends Slot & { id: string }>(
  candidate: Slot & { id?: string },
  others: readonly T[],
): T | null {
  const start = candidate.startsAt.getTime()
  const end = appointmentEnd(candidate).getTime()
  for (const o of others) {
    if (o.id === candidate.id) continue
    if (o.startsAt.getTime() < end && appointmentEnd(o).getTime() > start) return o
  }
  return null
}
```

Crea `src/modules/appointments/domain/labels.ts`:

```ts
export const KIND_LABEL = { VISIT: 'Visita', CALL: 'Llamada' } as const

export const STATUS_LABEL = {
  SCHEDULED: 'Programada',
  DONE: 'Realizada',
  NO_SHOW: 'No asistió',
  CANCELLED: 'Cancelada',
} as const
```

- [ ] **Step 4: Implementar el teléfono y el calendario de avisos**

Crea `src/modules/notifications/domain/phone.ts`:

```ts
/**
 * Decisión 4 de V5: E.164 sin "+" para Lebytek. 10 dígitos → `52` + número; 12 o 13 dígitos que
 * empiezan con `52` se dejan igual; cualquier otro valor es inválido.
 */
export function normalizeWhatsAppRecipient(raw: string | null | undefined): string | null {
  if (!raw) return null
  const digits = raw.replace(/[\s\-()+.]/g, '')
  if (!/^\d+$/.test(digits)) return null
  if (digits.length === 10) return `52${digits}`
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('52')) return digits
  return null
}
```

Crea `src/modules/notifications/domain/schedule.ts`:

```ts
import type { TemplateKey } from './templates'

const MINUTE = 60_000

export const REMINDER_KEYS = [
  'appointment.created',
  'appointment.h1',
  'appointment.m30',
  'appointment.start',
] as const satisfies readonly TemplateKey[]

/** D-21: al reprogramar no se repite `created`; `rescheduled` sale de inmediato. */
export const RESCHEDULE_KEYS = [
  'appointment.h1',
  'appointment.m30',
  'appointment.start',
  'appointment.rescheduled',
] as const satisfies readonly TemplateKey[]

const OFFSET_MIN: Partial<Record<TemplateKey, number>> = {
  'appointment.h1': -60,
  'appointment.m30': -30,
  'appointment.start': 0,
}

export type PlannedMessage = {
  templateKey: TemplateKey
  recipientRole: 'STAFF' | 'CUSTOMER'
  scheduledFor: Date
  tooLate: boolean
}

/**
 * §8.1: un mensaje por plantilla habilitada y por rol que pida su `recipients`. `created` y
 * `rescheduled` salen ahora; los demás, relativos al inicio. Si la hora ya pasó, nacen tarde
 * (`CANCELLED(TOO_LATE)` al guardarse).
 */
export function planMessages(p: {
  keys: readonly TemplateKey[]
  templates: readonly { key: string; recipients: 'STAFF' | 'CUSTOMER' | 'BOTH'; enabled: boolean }[]
  startsAt: Date
  now: Date
}): PlannedMessage[] {
  const out: PlannedMessage[] = []
  for (const key of p.keys) {
    const template = p.templates.find((t) => t.key === key)
    if (!template?.enabled) continue
    const offset = OFFSET_MIN[key]
    const scheduledFor =
      offset === undefined ? p.now : new Date(p.startsAt.getTime() + offset * MINUTE)
    const tooLate = offset !== undefined && scheduledFor.getTime() < p.now.getTime()
    const roles: ('STAFF' | 'CUSTOMER')[] =
      template.recipients === 'BOTH' ? ['STAFF', 'CUSTOMER'] : [template.recipients]
    for (const recipientRole of roles) out.push({ templateKey: key, recipientRole, scheduledFor, tooLate })
  }
  return out
}
```

- [ ] **Step 5: Completar las plantillas**

Añade al final de `src/modules/notifications/domain/templates.ts`:

```ts
import { formatLongDate } from '@/lib/calendar-format'
import { instantToLocal } from '@/lib/time'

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
  DUPLICATE_PHONE: 'Mismo teléfono que el vendedor',
}
```

Mueve los dos `import` al principio del archivo (antes de `TEMPLATE_KEYS`). El archivo no importa nada de servidor: el editor lo usa en el cliente.

- [ ] **Step 6: Ejecutar y comprobar**

Run: `pnpm vitest run --project unit tests/unit/appointments-domain.test.ts tests/unit/notifications-domain.test.ts`
Expected: PASS. Si `formatLongDate` no produce `jueves 10 de enero de 2030` (por ejemplo, otra capitalización), **no** cambies la función: ajusta solo las cadenas esperadas a lo que devuelve y anótalo en el informe.

- [ ] **Step 7: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/appointments/domain src/modules/notifications/domain tests/unit/appointments-domain.test.ts tests/unit/notifications-domain.test.ts
git commit -m "feat(notifications): solapamiento, horas de los avisos, destinatario y plantillas (dominio)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Proveedores de WhatsApp — simulado y Lebytek

**Req/CA:** §8.1 (`WhatsAppProvider`, contrato Lebytek, `FakeProvider`), decisiones 10 y 11.

**Files:**
- Create: `src/modules/notifications/providers/{types.ts,fake.ts,lebytek.ts,index.ts}`
- Modify: `src/lib/config.ts`, `.env.example`
- Test: `tests/unit/lebytek-provider.test.ts`

**Interfaces:**
- Consumes: `env` (`src/lib/config.ts`), `prisma` (solo `fake.ts`).
- Produces:
  - `type SendInput = { to: string; body: string; idempotencyKey: string; timeoutMs: number }`; `type SendResult = { kind: 'accepted'; providerMessageId: string } | { kind: 'rejected'; code: 'INVALID_RECIPIENT' | 'AUTH' | 'VALIDATION'; detail: string } | { kind: 'throttled'; retryAfterSec?: number } | { kind: 'transient'; detail: string } | { kind: 'uncertain'; detail: string }`; `type ProviderStatus = 'queued' | 'sent' | 'failed' | 'unknown'`; `interface WhatsAppProvider { send(i: SendInput): Promise<SendResult>; getStatus(id: string): Promise<ProviderStatus> }`.
  - `fakeProvider: WhatsAppProvider`; `scriptFakeSends(results: SendResult[])`, `scriptFakeStatuses(statuses: ProviderStatus[])`, `fakeCalls(): SendInput[]`, `resetFakeProvider()`.
  - `lebytekProvider(cfg: { baseUrl: string; token: string; instanceId: string; fetchImpl?: typeof fetch }): WhatsAppProvider`.
  - `getWhatsAppProvider(): WhatsAppProvider`; `env.WHATSAPP_HTTP_TIMEOUT_MS: number` (default 30 000).

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/unit/lebytek-provider.test.ts`:

```ts
import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { lebytekProvider } from '@/modules/notifications/providers/lebytek'

type Reply = { status: number; body?: unknown; headers?: Record<string, string>; delayMs?: number }
let next: Reply = { status: 202 }
let seen: { method?: string; url?: string; headers: IncomingMessage['headers']; body: string }[] = []
let server: Server
let baseUrl = ''

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, headers: req.headers, body })
      const reply = next
      setTimeout(() => {
        res.writeHead(reply.status, { 'content-type': 'application/json', ...reply.headers })
        res.end(reply.body === undefined ? '' : JSON.stringify(reply.body))
      }, reply.delayMs ?? 0)
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`
})
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())))
beforeEach(() => {
  seen = []
  next = { status: 202 }
})

const provider = () => lebytekProvider({ baseUrl, token: 'tok-123', instanceId: 'inst-1' })
const send = (timeoutMs = 2_000) =>
  provider().send({ to: '526645550101', body: 'Hola', idempotencyKey: 'key-1', timeoutMs })

describe('LebytekProvider (§8.1)', () => {
  it('POST /messages con token, clave y cuerpo del contrato; 202 → accepted', async () => {
    next = { status: 202, body: { publicId: 'msg-9', status: 'queued' } }
    expect(await send()).toEqual({ kind: 'accepted', providerMessageId: 'msg-9' })
    expect(seen[0]).toMatchObject({ method: 'POST', url: '/api/v1/messages' })
    expect(seen[0]?.headers.authorization).toBe('Bearer tok-123')
    expect(seen[0]?.headers['idempotency-key']).toBe('key-1')
    expect(JSON.parse(seen[0]!.body)).toEqual({ recipient: '526645550101', body: 'Hola', instancePublicId: 'inst-1' })
  })

  it.each([
    [422, { kind: 'rejected', code: 'VALIDATION' }],
    [400, { kind: 'rejected', code: 'VALIDATION' }],
    [401, { kind: 'rejected', code: 'AUTH' }],
    [403, { kind: 'rejected', code: 'AUTH' }],
    [500, { kind: 'transient' }],
    [503, { kind: 'transient' }],
  ])('%i → %o', async (status, expected) => {
    next = { status, body: { message: 'x' } }
    expect(await send()).toMatchObject(expected)
  })

  it('429 → throttled con Retry-After si llega', async () => {
    next = { status: 429, headers: { 'retry-after': '30' } }
    expect(await send()).toEqual({ kind: 'throttled', retryAfterSec: 30 })
    next = { status: 429 }
    expect(await send()).toEqual({ kind: 'throttled' })
  })

  it('202 sin publicId → uncertain; timeout → uncertain', async () => {
    next = { status: 202, body: {} }
    expect(await send()).toMatchObject({ kind: 'uncertain' })
    next = { status: 202, body: { publicId: 'tarde' }, delayMs: 300 }
    expect(await send(50)).toMatchObject({ kind: 'uncertain' })
  })

  it('red caída → transient', async () => {
    const down = lebytekProvider({ baseUrl: 'http://127.0.0.1:1/api/v1', token: 't', instanceId: 'i' })
    expect(await down.send({ to: '52', body: 'x', idempotencyKey: 'k', timeoutMs: 1_000 })).toMatchObject({
      kind: 'transient',
    })
  })

  it('GET /messages/{id} → estado; 404 u otro → unknown', async () => {
    next = { status: 200, body: { publicId: 'msg-9', status: 'sent' } }
    expect(await provider().getStatus('msg-9')).toBe('sent')
    expect(seen.at(-1)).toMatchObject({ method: 'GET', url: '/api/v1/messages/msg-9' })
    next = { status: 200, body: { status: 'failed' } }
    expect(await provider().getStatus('msg-9')).toBe('failed')
    next = { status: 404 }
    expect(await provider().getStatus('msg-9')).toBe('unknown')
    next = { status: 200, body: { status: 'raro' } }
    expect(await provider().getStatus('msg-9')).toBe('unknown')
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/lebytek-provider.test.ts`
Expected: FAIL — no existe el adaptador.

- [ ] **Step 3: Tipos y adaptador Lebytek**

Crea `src/modules/notifications/providers/types.ts`:

```ts
export type SendInput = { to: string; body: string; idempotencyKey: string; timeoutMs: number }

export type SendResult =
  | { kind: 'accepted'; providerMessageId: string }
  | { kind: 'rejected'; code: 'INVALID_RECIPIENT' | 'AUTH' | 'VALIDATION'; detail: string }
  | { kind: 'throttled'; retryAfterSec?: number }
  | { kind: 'transient'; detail: string }
  | { kind: 'uncertain'; detail: string }

export type ProviderStatus = 'queued' | 'sent' | 'failed' | 'unknown'

/** §8.1. Solo servidor. */
export interface WhatsAppProvider {
  send(input: SendInput): Promise<SendResult>
  getStatus(providerMessageId: string): Promise<ProviderStatus>
}
```

Crea `src/modules/notifications/providers/lebytek.ts`:

```ts
import type { ProviderStatus, SendInput, SendResult, WhatsAppProvider } from './types'

const STATUSES = new Set<ProviderStatus>(['queued', 'sent', 'failed'])

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await res.json()
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function publicIdOf(json: Record<string, unknown> | null): string | null {
  const direct = json?.publicId
  if (typeof direct === 'string' && direct) return direct
  const data = json?.data
  if (data && typeof data === 'object') {
    const nested = (data as Record<string, unknown>).publicId
    if (typeof nested === 'string' && nested) return nested
  }
  return null
}

function isTimeout(e: unknown): boolean {
  return e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
}

/**
 * Contrato Lebytek (`waapi-api-contract.md`): `POST /messages` → `202 { publicId }`; la misma
 * `Idempotency-Key` durante 24 h devuelve el mismo `publicId`. Un timeout es `uncertain`: el envío
 * pudo llegar, y solo se reintenta con la misma clave (§8.1 consecuencia c).
 */
export function lebytekProvider(cfg: {
  baseUrl: string
  token: string
  instanceId: string
  fetchImpl?: typeof fetch
}): WhatsAppProvider {
  const doFetch = cfg.fetchImpl ?? fetch
  const base = cfg.baseUrl.replace(/\/+$/, '')
  return {
    async send(input: SendInput): Promise<SendResult> {
      let res: Response
      try {
        res = await doFetch(`${base}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.token}`,
            'Idempotency-Key': input.idempotencyKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            recipient: input.to,
            body: input.body,
            instancePublicId: cfg.instanceId,
          }),
          signal: AbortSignal.timeout(input.timeoutMs),
        })
      } catch (e) {
        if (isTimeout(e)) return { kind: 'uncertain', detail: 'Sin respuesta del proveedor a tiempo' }
        return { kind: 'transient', detail: e instanceof Error ? e.message : 'Error de red' }
      }
      if (res.status >= 200 && res.status < 300) {
        const id = publicIdOf(await readJson(res))
        return id
          ? { kind: 'accepted', providerMessageId: id }
          : { kind: 'uncertain', detail: `Respuesta ${res.status} sin publicId` }
      }
      const detail = `HTTP ${res.status}`
      if (res.status === 401 || res.status === 403) return { kind: 'rejected', code: 'AUTH', detail }
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after'))
        return Number.isFinite(retryAfter) && retryAfter > 0
          ? { kind: 'throttled', retryAfterSec: retryAfter }
          : { kind: 'throttled' }
      }
      if (res.status >= 500) return { kind: 'transient', detail }
      return { kind: 'rejected', code: 'VALIDATION', detail }
    },

    async getStatus(providerMessageId: string): Promise<ProviderStatus> {
      try {
        const res = await doFetch(`${base}/messages/${encodeURIComponent(providerMessageId)}`, {
          headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(15_000),
        })
        if (res.status !== 200) return 'unknown'
        const status = (await readJson(res))?.status
        return typeof status === 'string' && STATUSES.has(status as ProviderStatus)
          ? (status as ProviderStatus)
          : 'unknown'
      } catch {
        return 'unknown'
      }
    },
  }
}
```

- [ ] **Step 4: Proveedor simulado y selector**

Crea `src/modules/notifications/providers/fake.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { prisma } from '@/lib/db'
import type { ProviderStatus, SendInput, SendResult, WhatsAppProvider } from './types'

/** Guion para pruebas (§8.1 `FakeProvider`): sin guion, acepta y reporta `sent`. */
let sendScript: SendResult[] = []
let statusScript: ProviderStatus[] = []
let calls: SendInput[] = []

export function scriptFakeSends(results: SendResult[]): void {
  sendScript = [...results]
}
export function scriptFakeStatuses(statuses: ProviderStatus[]): void {
  statusScript = [...statuses]
}
export function fakeCalls(): SendInput[] {
  return [...calls]
}
export function resetFakeProvider(): void {
  sendScript = []
  statusScript = []
  calls = []
}

export const fakeProvider: WhatsAppProvider = {
  async send(input) {
    calls.push(input)
    const scripted = sendScript.shift()
    if (scripted && scripted.kind !== 'accepted') return scripted
    // Misma clave → mismo id, como la idempotencia de 24 h del proveedor real.
    const row = await prisma.fakeWhatsAppMessage.upsert({
      where: { idempotencyKey: input.idempotencyKey },
      create: {
        idempotencyKey: input.idempotencyKey,
        recipient: input.to,
        body: input.body,
        providerMessageId: scripted?.kind === 'accepted' ? scripted.providerMessageId : `fake-${randomUUID()}`,
      },
      update: {},
    })
    return { kind: 'accepted', providerMessageId: row.providerMessageId }
  },
  async getStatus() {
    return statusScript.shift() ?? 'sent'
  },
}
```

Crea `src/modules/notifications/providers/index.ts`:

```ts
import { env } from '@/lib/config'
import { fakeProvider } from './fake'
import { lebytekProvider } from './lebytek'
import type { WhatsAppProvider } from './types'

let lebytek: WhatsAppProvider | null = null

/** `WHATSAPP_PROVIDER=fake|lebytek` (§8.1); `parseEnv` ya exige las variables de Lebytek. */
export function getWhatsAppProvider(): WhatsAppProvider {
  if (env.WHATSAPP_PROVIDER === 'fake') return fakeProvider
  lebytek ??= lebytekProvider({
    baseUrl: env.LEBYTEK_API_URL!,
    token: env.LEBYTEK_API_TOKEN!,
    instanceId: env.LEBYTEK_INSTANCE_ID!,
  })
  return lebytek
}

export type { ProviderStatus, SendInput, SendResult, WhatsAppProvider } from './types'
```

- [ ] **Step 5: Tiempo límite configurable**

En `src/lib/config.ts`, dentro de `schema`, después de `LEBYTEK_INSTANCE_ID` añade:

```ts
  WHATSAPP_HTTP_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(120_000).default(30_000),
```

En `.env.example`, debajo de `WHATSAPP_PROVIDER=fake`, añade la línea `# WHATSAPP_HTTP_TIMEOUT_MS=30000` y, si no existen ya, `# LEBYTEK_API_URL=https://api.lebytek.com/api/v1`, `# LEBYTEK_API_TOKEN=`, `# LEBYTEK_INSTANCE_ID=` (comentadas; nunca valores reales).

- [ ] **Step 6: Ejecutar y comprobar**

Run: `pnpm vitest run --project unit tests/unit/lebytek-provider.test.ts tests/unit/config.test.ts tests/unit/logger.test.ts`
Expected: PASS. (Si `tests/unit/config.test.ts` o `logger.test.ts` no existen con ese nombre, busca con `ls tests/unit | grep -i "config\|logger"` y ejecuta los que haya.)

- [ ] **Step 7: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/notifications/providers src/lib/config.ts .env.example tests/unit/lebytek-provider.test.ts
git commit -m "feat(notifications): proveedor simulado y adaptador Lebytek de WhatsApp

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Permisos, colas y agendar una cita (CA-15)

**Req/CA:** D-07, §4.2, §4.3 (filas de citas), §5.4 (`scheduleAppointment`, advisory lock), §5.5, §8.3 (`reminders.send`), CA-15, CA-23, decisiones 3, 14, 15 y 16.

**Files:**
- Modify: `src/lib/authz.ts`, `tests/unit/authz.test.ts`, `src/jobs/queues.ts`, `src/jobs/boss.ts`
- Create: `src/modules/appointments/{schemas.ts,lock.ts,access.ts,service.ts}`, `src/modules/notifications/service.ts`, `src/usecases/{notifications-module.ts,appointment-messages.ts,appointment-checks.ts,schedule-appointment.ts}`, `tests/helpers/appointments-seed.ts`
- Test: `tests/db/schedule-appointment.test.ts`

**Interfaces:**
- Consumes: `findOverlap`, `appointmentEnd` (Task 2); `planMessages`, `REMINDER_KEYS` (Task 2); `parseInput`, `idempotencyKeySchema`, `reasonSchema` (`@/modules/scheduling/schemas`); `localDateSchema` (`@/modules/events/schemas`); `withIdempotency`; `enqueueInTx`, `QUEUES`; `customersService.createInTx`; `venuesQueries.getInScope`; `settingsQueries.getCompany`/`getSettings`; `parseEnabledModules` (`@/modules/appearance/schemas`), `assertModule` (`@/modules/appearance/service`); `audit.record`.
- Produces:
  - Acciones `appointment.write` (SELLER_PLUS) y `appointment.manage` (ADMIN_PLUS).
  - `QUEUES.remindersSend = 'reminders.send'`, `QUEUES.remindersStatus = 'reminders.status'`, `QUEUES.remindersReconcile = 'reminders.reconcile'`, `QUEUES.remindersDlq = 'reminders.dlq'`; `REMINDERS_SEND_RETRY_LIMIT = 4`, `REMINDERS_STATUS_RETRY_LIMIT = 4` (exportados de `src/jobs/queues.ts`).
  - Esquemas: `scheduleAppointmentSchema`, `updateAppointmentSchema`, `rescheduleAppointmentSchema`, `cancelAppointmentSchema`, `changeAppointmentSellerSchema`, `closeAppointmentSchema` y sus tipos `*Input` (`z.input`).
  - `lockSellers(tx, sellerIds: readonly string[]): Promise<void>`; `lockAppointment(tx, id): Promise<Appointment>` (fila Prisma); `appointmentChanged(): ConflictError`.
  - `sellerSharesScope(db, ctx, sellerId): Promise<boolean>`; `assertAppointmentScope(db, ctx, { venueId, sellerId })`; `assertAppointmentAccess(db, ctx, { venueId, sellerId })`; `appointmentScopeWhere(ctx): Prisma.AppointmentWhereInput`.
  - `appointmentsService.{create, update, sellerSchedule}`.
  - `notificationsService.{templates, createPlanned}` (Task 5 y 6 añaden métodos).
  - `notificationsOn(tx): Promise<boolean>`; `assertNotificationsOn(): Promise<void>`.
  - `queueMessagesInTx(tx, appt: { id: string; scheduleVersion: number; startsAt: Date }, keys: readonly TemplateKey[], now: Date): Promise<void>`; `enqueueReminder(tx, m: { id: string; scheduledFor: Date; dedupeKey: string }, opts?: { manual?: boolean }): Promise<void>`.
  - `assertEligibleSeller(tx, ctx, sellerId, venueId: string | null)`; `overlapFor(tx, slot: { id?: string; sellerId: string; startsAt: Date; durationMin: number }): Promise<Appointment | null>`; `overlapError(hit): ConflictError` (`APPOINTMENT_OVERLAP`, 409).
  - `scheduleAppointment(ctx, raw: ScheduleAppointmentInput): Promise<{ appointmentId: string }>`. Errores: `APPOINTMENT_OVERLAP`, `CUSTOMER_PHONE_EXISTS` (409).

- [ ] **Step 1: Permisos — prueba que falla**

En `tests/unit/authz.test.ts`, dentro de `describe('authz', …)`, añade:

```ts
  it('citas: V las propias, A+ las de otros; solo P edita plantillas (V5)', () => {
    expect(can(seller, 'appointment.write')).toBe(true)
    expect(can(seller, 'appointment.manage')).toBe(false)
    expect(can(admin, 'appointment.manage')).toBe(true)
    expect(can(seller, 'message.manage')).toBe(false)
    expect(can(admin, 'template.manage')).toBe(false)
    expect(can(owner, 'template.manage')).toBe(true)
    expect(can(systemCtx('worker:reminders'), 'appointment.write')).toBe(false)
  })
```

Run: `pnpm vitest run --project unit tests/unit/authz.test.ts`
Expected: FAIL de tipos o de valor (`appointment.write` no existe).

- [ ] **Step 2: Permisos — implementar**

En `src/lib/authz.ts`: agrega `| 'appointment.write'` y `| 'appointment.manage'` a `Action` (junto a `customer.archive`); `'appointment.manage'` a `ADMIN_PLUS` y `'appointment.write'` a `SELLER_PLUS`.

Run: `pnpm vitest run --project unit tests/unit/authz.test.ts`
Expected: PASS.

- [ ] **Step 3: Colas de recordatorios**

En `src/jobs/queues.ts`, agrega a `QUEUES`:

```ts
  remindersSend: 'reminders.send',
  remindersStatus: 'reminders.status',
  remindersReconcile: 'reminders.reconcile',
  remindersDlq: 'reminders.dlq',
```

y al final del archivo:

```ts
/** §8.3: `retryLimit 4` ⇒ 5 intentos totales; el handler sabe cuál es el último por `retryCount`. */
export const REMINDERS_SEND_RETRY_LIMIT = 4
/** §8.3: hasta 5 consultas de estado. */
export const REMINDERS_STATUS_RETRY_LIMIT = 4
```

En `src/jobs/boss.ts`, importa `REMINDERS_SEND_RETRY_LIMIT, REMINDERS_STATUS_RETRY_LIMIT` de `./queues` y añade al final de `ensureQueues` (la DLQ primero: `deadLetter` debe existir):

```ts
  // §8.3: la DLQ guarda los avisos que agotaron sus intentos, para inspección.
  await boss.createQueue(QUEUES.remindersDlq, { retryLimit: 0 })
  await boss.createQueue(QUEUES.remindersSend, {
    retryLimit: REMINDERS_SEND_RETRY_LIMIT,
    retryBackoff: true,
    retryDelay: 30,
    retryDelayMax: 600,
    expireInSeconds: 120,
    deadLetter: QUEUES.remindersDlq,
  })
  await boss.createQueue(QUEUES.remindersStatus, {
    retryLimit: REMINDERS_STATUS_RETRY_LIMIT,
    retryBackoff: true,
    retryDelay: 60,
    expireInSeconds: 60,
  })
  await boss.createQueue(QUEUES.remindersReconcile, { retryLimit: 0, expireInSeconds: 600 })
```

Si `pnpm typecheck` rechaza `retryDelayMax` en `createQueue`, revisa `QueueOptions` en `node_modules/.pnpm/pg-boss@12.37.1*/node_modules/pg-boss/dist/types.d.ts` y usa el nombre que exponga; anótalo en el informe.

- [ ] **Step 4: Esquemas de citas**

Crea `src/modules/appointments/schemas.ts`:

```ts
import { z } from 'zod'
import { localDateSchema } from '@/modules/events/schemas'
import { idempotencyKeySchema, reasonSchema } from '@/modules/scheduling/schemas'

const timeSchema = z.string().regex(/^\d{2}:\d{2}$/, 'Hora inválida (HH:mm)')
const durationSchema = z
  .number()
  .int('La duración es en minutos enteros')
  .min(15, 'La duración mínima es de 15 minutos')
  .max(480, 'La duración máxima es de 8 horas')
const kindSchema = z.enum(['VISIT', 'CALL'])
const notesSchema = z.string().trim().max(2000, 'Las notas no pueden pasar de 2000 caracteres')

/** §7.2 Citas: cliente existente o alta rápida (nombre y teléfono a 10 dígitos). */
export const scheduleAppointmentSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    customerId: z.string().min(1).optional(),
    newCustomer: z
      .object({
        name: z.string().trim().min(2, 'Escribe el nombre del cliente').max(120),
        phone: z.string().trim().regex(/^\d{10}$/, 'Teléfono a 10 dígitos'),
      })
      .optional(),
    sellerId: z.string().min(1).optional(),
    venueId: z.string().min(1).optional(),
    kind: kindSchema,
    date: localDateSchema,
    time: timeSchema,
    durationMin: durationSchema.optional(),
    interestDate: localDateSchema.optional(),
    notes: notesSchema.optional(),
    overlapOverrideReason: reasonSchema.optional(),
  })
  .refine((v) => Boolean(v.customerId) !== Boolean(v.newCustomer), {
    message: 'Elige un cliente o captura uno nuevo',
    path: ['customerId'],
  })
export type ScheduleAppointmentInput = z.input<typeof scheduleAppointmentSchema>

/** Decisión 18: datos sin reprogramar. Reemplaza los cuatro campos. */
export const updateAppointmentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  kind: kindSchema,
  venueId: z.string().min(1).nullable(),
  interestDate: localDateSchema.nullable(),
  notes: notesSchema.nullable(),
})
export type UpdateAppointmentInput = z.input<typeof updateAppointmentSchema>

export const rescheduleAppointmentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  date: localDateSchema,
  time: timeSchema,
  durationMin: durationSchema.optional(),
  overlapOverrideReason: reasonSchema.optional(),
})
export type RescheduleAppointmentInput = z.input<typeof rescheduleAppointmentSchema>

export const cancelAppointmentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type CancelAppointmentInput = z.input<typeof cancelAppointmentSchema>

export const changeAppointmentSellerSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  sellerId: z.string().min(1, 'Elige un vendedor'),
  reason: reasonSchema,
  overlapOverrideReason: reasonSchema.optional(),
})
export type ChangeAppointmentSellerInput = z.input<typeof changeAppointmentSellerSchema>

export const closeAppointmentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  outcome: z.enum(['DONE', 'NO_SHOW']),
})
export type CloseAppointmentInput = z.input<typeof closeAppointmentSchema>
```

- [ ] **Step 5: Candados, alcance y servicio de citas**

Crea `src/modules/appointments/lock.ts`:

```ts
import type { Appointment } from '@/generated/prisma/client'
import type { Tx } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'

/**
 * §5.4: las citas se serializan por vendedor con advisory lock de transacción. Varios vendedores,
 * en orden ascendente de id (no hay interbloqueo entre dos cambios de vendedor cruzados).
 */
export async function lockSellers(tx: Tx, sellerIds: readonly string[]): Promise<void> {
  for (const id of [...new Set(sellerIds)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`appointment-seller:${id}`}::text))`
  }
}

/** Candado de la fila, después del advisory lock del vendedor. */
export async function lockAppointment(tx: Tx, id: string): Promise<Appointment> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM appointments WHERE id = ${id} FOR UPDATE`
  if (rows.length === 0) throw new NotFoundError('Cita')
  return tx.appointment.findUniqueOrThrow({ where: { id } })
}

export function appointmentChanged(): ConflictError {
  return new ConflictError(
    'APPOINTMENT_CHANGED',
    'La cita cambió mientras la editabas. Recarga la página e inténtalo de nuevo.',
  )
}
```

Crea `src/modules/appointments/access.ts`:

```ts
import type { Prisma } from '@/generated/prisma/client'
import { authorize, can, inScope, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'

type Db = Pick<Tx, 'user'>
type Owned = { venueId: string | null; sellerId: string }

/** §4.2: una cita sin salón pertenece a los salones de su vendedor (P: todos). */
export async function sellerSharesScope(db: Db, ctx: Ctx, sellerId: string): Promise<boolean> {
  if (ctx.venueIds === 'ALL') return true
  if (ctx.venueIds.length === 0) return false
  const seller = await db.user.findUnique({
    where: { id: sellerId },
    select: { role: true, venueAssignments: { select: { venueId: true } } },
  })
  if (!seller) return false
  if (seller.role === 'OWNER') return true
  const mine = new Set(ctx.venueIds)
  return seller.venueAssignments.some((a) => mine.has(a.venueId))
}

export async function assertAppointmentScope(db: Db, ctx: Ctx, appt: Owned): Promise<void> {
  const ok = appt.venueId
    ? inScope(ctx, appt.venueId)
    : await sellerSharesScope(db, ctx, appt.sellerId)
  if (!ok) throw new ForbiddenError('Esta cita está fuera de tu alcance')
}

/** §4.3: citas propias (V+) o de otros vendedores (A+), siempre dentro del alcance. */
export async function assertAppointmentAccess(db: Db, ctx: Ctx, appt: Owned): Promise<void> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, appt.sellerId === ctx.actor.id ? 'appointment.write' : 'appointment.manage')
  await assertAppointmentScope(db, ctx, appt)
}

/** Filtro de listas: V solo las suyas; A las de sus salones y las sin salón de vendedores afines. */
export function appointmentScopeWhere(ctx: Ctx): Prisma.AppointmentWhereInput {
  if (ctx.actor.kind !== 'user') return { id: { in: [] } }
  const own: Prisma.AppointmentWhereInput = can(ctx, 'appointment.manage')
    ? {}
    : { sellerId: ctx.actor.id }
  if (ctx.venueIds === 'ALL') return own
  const ids = ctx.venueIds
  if (ids.length === 0) return { id: { in: [] } }
  return {
    AND: [
      own,
      {
        OR: [
          { venueId: { in: ids } },
          {
            venueId: null,
            seller: {
              OR: [{ role: 'OWNER' }, { venueAssignments: { some: { venueId: { in: ids } } } }],
            },
          },
        ],
      },
    ],
  }
}
```

Crea `src/modules/appointments/service.ts`:

```ts
import type { Prisma } from '@/generated/prisma/client'
import type { Tx } from '@/lib/db'
import { appointmentEnd } from './domain/overlap'

const MAX_DURATION_MS = 480 * 60_000

export const appointmentsService = {
  create(tx: Tx, data: Prisma.AppointmentUncheckedCreateInput) {
    return tx.appointment.create({ data })
  },
  update(tx: Tx, id: string, data: Prisma.AppointmentUncheckedUpdateInput) {
    return tx.appointment.update({ where: { id }, data })
  },
  /** Citas programadas del vendedor que podrían encimarse con `slot` (ventana acotada por 8 h). */
  sellerSchedule(tx: Tx, sellerId: string, slot: { startsAt: Date; durationMin: number }) {
    return tx.appointment.findMany({
      where: {
        sellerId,
        status: 'SCHEDULED',
        startsAt: {
          gt: new Date(slot.startsAt.getTime() - MAX_DURATION_MS),
          lt: appointmentEnd(slot),
        },
      },
      orderBy: { startsAt: 'asc' },
    })
  },
}
```

- [ ] **Step 6: Servicio de mensajes, módulo y encolado**

Crea `src/modules/notifications/service.ts`:

```ts
import { randomUUID } from 'node:crypto'
import type { Tx } from '@/lib/db'
import type { PlannedMessage } from './domain/schedule'

export type CreatedMessage = { id: string; status: string; scheduledFor: Date; dedupeKey: string }

export const notificationsService = {
  templates(tx: Tx) {
    return tx.messageTemplate.findMany({ select: { key: true, recipients: true, enabled: true } })
  },

  /** §8.1: `dedupeKey = appointmentId:templateKey:recipientRole:scheduleVersion`; clave fija por mensaje. */
  async createPlanned(
    tx: Tx,
    p: { appointmentId: string; scheduleVersion: number },
    planned: readonly PlannedMessage[],
  ): Promise<CreatedMessage[]> {
    const out: CreatedMessage[] = []
    for (const m of planned) {
      out.push(
        await tx.outboundMessage.create({
          data: {
            appointmentId: p.appointmentId,
            templateKey: m.templateKey,
            recipientRole: m.recipientRole,
            scheduleVersion: p.scheduleVersion,
            scheduledFor: m.scheduledFor,
            dedupeKey: `${p.appointmentId}:${m.templateKey}:${m.recipientRole}:${p.scheduleVersion}`,
            providerIdempotencyKey: randomUUID(),
            ...(m.tooLate ? { status: 'CANCELLED' as const, cancelReason: 'TOO_LATE' } : {}),
          },
          select: { id: true, status: true, scheduledFor: true, dedupeKey: true },
        }),
      )
    }
    return out
  },
}
```

Crea `src/usecases/notifications-module.ts`:

```ts
import { prisma, type Tx } from '@/lib/db'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { assertModule } from '@/modules/appearance/service'

/** Decisión 3 de V5: con `notifications` apagado no nacen mensajes; las citas siguen. */
export async function notificationsOn(tx: Tx): Promise<boolean> {
  const row = await tx.settings.findUniqueOrThrow({ where: { id: 1 }, select: { enabledModules: true } })
  return parseEnabledModules(row.enabledModules).notifications
}

/** Mensajes y plantillas reciben `Forbidden` con el módulo apagado (D-24). */
export async function assertNotificationsOn(): Promise<void> {
  const row = await prisma.settings.findUniqueOrThrow({
    where: { id: 1 },
    select: { enabledModules: true },
  })
  assertModule(parseEnabledModules(row.enabledModules), 'notifications')
}
```

Crea `src/usecases/appointment-messages.ts`:

```ts
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import type { Tx } from '@/lib/db'
import { planMessages } from '@/modules/notifications/domain/schedule'
import type { TemplateKey } from '@/modules/notifications/domain/templates'
import { notificationsService } from '@/modules/notifications/service'

/** §8.3: un trabajo por mensaje, en la misma transacción (`fromPrisma`), con `singletonKey = dedupeKey`. */
export async function enqueueReminder(
  tx: Tx,
  m: { id: string; scheduledFor: Date; dedupeKey: string },
  opts: { manual?: boolean } = {},
): Promise<void> {
  await enqueueInTx(
    tx,
    QUEUES.remindersSend,
    opts.manual ? { messageId: m.id, manual: true } : { messageId: m.id },
    { startAfter: opts.manual ? new Date() : m.scheduledFor, singletonKey: m.dedupeKey },
  )
}

/** Crea los mensajes de `keys` para la versión vigente de la cita y encola los `PENDING`. */
export async function queueMessagesInTx(
  tx: Tx,
  appt: { id: string; scheduleVersion: number; startsAt: Date },
  keys: readonly TemplateKey[],
  now: Date,
): Promise<void> {
  const planned = planMessages({
    keys,
    templates: await notificationsService.templates(tx),
    startsAt: appt.startsAt,
    now,
  })
  const rows = await notificationsService.createPlanned(
    tx,
    { appointmentId: appt.id, scheduleVersion: appt.scheduleVersion },
    planned,
  )
  for (const row of rows) if (row.status === 'PENDING') await enqueueReminder(tx, row)
}
```

- [ ] **Step 7: Reglas compartidas de agenda**

Crea `src/usecases/appointment-checks.ts`:

```ts
import type { Appointment } from '@/generated/prisma/client'
import type { Ctx } from '@/lib/authz'
import { formatLongDate } from '@/lib/calendar-format'
import type { Tx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { sellerSharesScope } from '@/modules/appointments/access'
import { findOverlap } from '@/modules/appointments/domain/overlap'
import { appointmentsService } from '@/modules/appointments/service'

/** P/A asignan a un usuario activo que atiende el salón (o comparte alcance si no hay salón). */
export async function assertEligibleSeller(
  tx: Tx,
  ctx: Ctx,
  sellerId: string,
  venueId: string | null,
): Promise<void> {
  const seller = await tx.user.findUnique({
    where: { id: sellerId },
    select: { archivedAt: true, role: true, venueAssignments: { select: { venueId: true } } },
  })
  if (!seller || seller.archivedAt) throw new NotFoundError('Vendedor')
  if (venueId) {
    if (seller.role !== 'OWNER' && !seller.venueAssignments.some((a) => a.venueId === venueId)) {
      throw new ValidationError('Ese vendedor no atiende este salón', 'sellerId')
    }
    return
  }
  if (!(await sellerSharesScope(tx, ctx, sellerId))) {
    throw new ForbiddenError('Ese vendedor está fuera de tu alcance')
  }
}

/** D-07: la primera cita programada del vendedor que se encima con `slot`, o `null`. */
export async function overlapFor(
  tx: Tx,
  slot: { id?: string; sellerId: string; startsAt: Date; durationMin: number },
): Promise<Appointment | null> {
  const others = await appointmentsService.sellerSchedule(tx, slot.sellerId, slot)
  return findOverlap(slot, others)
}

export function overlapError(hit: Pick<Appointment, 'startsAt' | 'timeZone'>): ConflictError {
  const local = instantToLocal(hit.startsAt, hit.timeZone)
  return new ConflictError(
    'APPOINTMENT_OVERLAP',
    `Se encima con otra cita del mismo vendedor el ${formatLongDate(local.date)} a las ${local.time}.`,
  )
}
```

- [ ] **Step 8: Ayudantes de prueba**

Crea `tests/helpers/appointments-seed.ts`:

```ts
import { randomUUID } from 'node:crypto'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { instantToLocal } from '@/lib/time'
import { scheduleAppointment } from '@/usecases/schedule-appointment'
import { withPgClient } from './db'
import { TZ } from './scheduling-seed'

export const key = () => randomUUID()

/** Fecha y hora locales de la empresa a `minutes` de ahora (truncadas al minuto). */
export function localIn(minutes: number): { date: string; time: string } {
  return instantToLocal(new Date(Date.now() + minutes * 60_000), TZ)
}

export function seedCustomer(phone = '6645550900', name = 'Cliente Cita') {
  return prisma.customer.create({ data: { name, phone } })
}

export async function setPhone(userId: string, phone: string | null): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { phone } })
}

export async function assign(userId: string, venueId: string): Promise<void> {
  await prisma.userVenueAssignment.create({ data: { userId, venueId } })
}

export async function setNotifications(on: boolean): Promise<void> {
  await prisma.settings.update({
    where: { id: 1 },
    data: { enabledModules: { commissions: true, expenses: true, notifications: on, documents: true } },
  })
}

/** Cita a `minutes` de ahora con los valores por defecto del formulario. */
export function scheduleIn(
  ctx: Ctx,
  p: {
    customerId: string
    minutes: number
    venueId?: string
    sellerId?: string
    durationMin?: number
    overlapOverrideReason?: string
  },
) {
  const { date, time } = localIn(p.minutes)
  return scheduleAppointment(ctx, {
    idempotencyKey: key(),
    customerId: p.customerId,
    kind: 'VISIT',
    date,
    time,
    ...(p.venueId ? { venueId: p.venueId } : {}),
    ...(p.sellerId ? { sellerId: p.sellerId } : {}),
    ...(p.durationMin ? { durationMin: p.durationMin } : {}),
    ...(p.overlapOverrideReason ? { overlapOverrideReason: p.overlapOverrideReason } : {}),
  })
}

export function messagesOf(appointmentId: string) {
  return prisma.outboundMessage.findMany({
    where: { appointmentId },
    orderBy: [{ scheduleVersion: 'asc' }, { scheduledFor: 'asc' }, { templateKey: 'asc' }],
  })
}

/** Trabajos de una cola de pg-boss (todos, o los de un `singletonKey`). */
export function jobsOf(queue: string, singletonKey?: string): Promise<number> {
  return withPgClient(async (c) => {
    const r = singletonKey
      ? await c.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1 AND singleton_key = $2',
          [queue, singletonKey],
        )
      : await c.query<{ n: number }>('SELECT count(*)::int AS n FROM pgboss.job WHERE name = $1', [queue])
    return r.rows[0]?.n ?? 0
  })
}
```

- [ ] **Step 9: Escribir la prueba que falla**

Crea `tests/db/schedule-appointment.test.ts`:

```ts
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { localToInstant } from '@/lib/time'
import { scheduleAppointment } from '@/usecases/schedule-appointment'
import {
  assign,
  jobsOf,
  key,
  localIn,
  messagesOf,
  scheduleIn,
  seedCustomer,
  setNotifications,
} from '../helpers/appointments-seed'
import { testDatabaseUrl } from '../helpers/db'
import { adminOf, owner, resetScheduling, seedVenue, sellerOf, TZ } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

async function setup() {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  await assign('u-admin', venue.id)
  const customer = await seedCustomer()
  return { venue, customer }
}

describe('agendar una cita (§5.4, D-07)', () => {
  beforeEach(resetScheduling)

  it('V agenda la propia: zona congelada, duración por defecto, 4 avisos y un trabajo por aviso', async () => {
    const { venue, customer } = await setup()
    const { date, time } = localIn(180)
    const { appointmentId } = await scheduleAppointment(sellerOf(venue.id), {
      idempotencyKey: key(),
      customerId: customer.id,
      venueId: venue.id,
      kind: 'VISIT',
      date,
      time,
    })
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt).toMatchObject({
      sellerId: 'u-seller',
      createdById: 'u-seller',
      durationMin: 60,
      timeZone: TZ,
      status: 'SCHEDULED',
      scheduleVersion: 1,
      overlapOverrideReason: null,
    })
    expect(appt.startsAt).toEqual(localToInstant(date, time, TZ))
    const msgs = await messagesOf(appointmentId)
    expect(msgs.map((m) => [m.templateKey, m.recipientRole, m.status])).toEqual([
      ['appointment.created', 'STAFF', 'PENDING'],
      ['appointment.h1', 'STAFF', 'PENDING'],
      ['appointment.m30', 'STAFF', 'PENDING'],
      ['appointment.start', 'STAFF', 'PENDING'],
    ])
    for (const m of msgs) expect(await jobsOf('reminders.send', m.dedupeKey)).toBe(1)
    const log = await prisma.auditLog.findFirst({ where: { entity: 'Appointment', entityId: appointmentId } })
    expect(log?.action).toBe('appointment.schedule')
  })

  it('misma clave → misma cita; misma clave con otros datos → IDEMPOTENCY_MISMATCH', async () => {
    const { venue, customer } = await setup()
    const input = { idempotencyKey: key(), customerId: customer.id, kind: 'CALL' as const, ...localIn(240) }
    const first = await scheduleAppointment(sellerOf(venue.id), input)
    expect(await scheduleAppointment(sellerOf(venue.id), input)).toEqual(first)
    expect(await prisma.appointment.count()).toBe(1)
    await expect(
      scheduleAppointment(sellerOf(venue.id), { ...input, kind: 'VISIT' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })

  it('CA-15: dos altas simultáneas del mismo vendedor → la segunda espera el candado y choca', async () => {
    const { venue, customer } = await setup()
    const slot = localIn(24 * 60)
    const input = () => ({
      idempotencyKey: key(),
      customerId: customer.id,
      venueId: venue.id,
      kind: 'VISIT' as const,
      ...slot,
    })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    let results: PromiseSettledResult<{ appointmentId: string }>[] = []
    try {
      await holder.query('BEGIN')
      await holder.query("SELECT pg_advisory_xact_lock(hashtext('appointment-seller:u-seller'))")
      const a = scheduleAppointment(sellerOf(venue.id), input())
      await waitForLockWait(observer, 1)
      const b = scheduleAppointment(sellerOf(venue.id), input())
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      results = await Promise.allSettled([a, b])
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toMatchObject({ code: 'APPOINTMENT_OVERLAP' })
    expect(await prisma.appointment.count()).toBe(1)
  })

  it('CA-15: A anula el solapamiento con motivo (auditado); V no puede', async () => {
    const { venue, customer } = await setup()
    await scheduleIn(sellerOf(venue.id), { customerId: customer.id, minutes: 600, venueId: venue.id })
    await expect(
      scheduleIn(sellerOf(venue.id), {
        customerId: customer.id,
        minutes: 620,
        venueId: venue.id,
        overlapOverrideReason: 'El cliente llega antes',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const { appointmentId } = await scheduleIn(adminOf(venue.id), {
      customerId: customer.id,
      minutes: 620,
      venueId: venue.id,
      sellerId: 'u-seller',
      overlapOverrideReason: 'El cliente llega antes',
    })
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt.overlapOverrideReason).toBe('El cliente llega antes')
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: appointmentId } })
    expect(log.reason).toBe('El cliente llega antes')
  })

  it('CA-15: dos vendedores a la misma hora en el mismo salón → ambas se crean', async () => {
    const { venue, customer } = await setup()
    await scheduleIn(sellerOf(venue.id), { customerId: customer.id, minutes: 900, venueId: venue.id })
    await scheduleIn(adminOf(venue.id), { customerId: customer.id, minutes: 900, venueId: venue.id })
    expect(await prisma.appointment.count()).toBe(2)
  })

  it('V no agenda para otro vendedor; un vendedor ajeno al salón no se asigna', async () => {
    const { venue, customer } = await setup()
    await expect(
      scheduleIn(sellerOf(venue.id), { customerId: customer.id, minutes: 300, sellerId: 'u-admin' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const other = await seedVenue({ name: 'Salón Terraza' })
    await expect(
      scheduleIn(owner, { customerId: customer.id, minutes: 300, venueId: other.id, sellerId: 'u-seller' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'sellerId' })
  })

  it('fuera de alcance y actor de sistema → Forbidden (CA-1, CA-23)', async () => {
    const { customer } = await setup()
    const other = await seedVenue({ name: 'Salón B' })
    const mine = await seedVenue({ name: 'Salón A' })
    await expect(
      scheduleIn(sellerOf(mine.id), { customerId: customer.id, minutes: 300, venueId: other.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      scheduleIn(systemCtx('worker:prueba'), { customerId: customer.id, minutes: 300 }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('alta rápida crea el cliente; un teléfono existente se rechaza', async () => {
    const { venue } = await setup()
    const { appointmentId } = await scheduleAppointment(sellerOf(venue.id), {
      idempotencyKey: key(),
      newCustomer: { name: 'Nueva Clienta', phone: '6645550777' },
      kind: 'CALL',
      ...localIn(300),
    })
    const appt = await prisma.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      include: { customer: true },
    })
    expect(appt.customer).toMatchObject({ name: 'Nueva Clienta', phone: '6645550777' })
    await expect(
      scheduleAppointment(sellerOf(venue.id), {
        idempotencyKey: key(),
        newCustomer: { name: 'Otra', phone: '6645550777' },
        kind: 'CALL',
        ...localIn(400),
      }),
    ).rejects.toMatchObject({ code: 'CUSTOMER_PHONE_EXISTS' })
  })

  it('decisión 3: con notifications apagado la cita se crea sin mensajes ni trabajos', async () => {
    const { venue, customer } = await setup()
    await setNotifications(false)
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    expect(await messagesOf(appointmentId)).toHaveLength(0)
    expect(await jobsOf('reminders.send')).toBe(0)
  })
})
```

Run: `pnpm vitest run --project db tests/db/schedule-appointment.test.ts`
Expected: FAIL — no existe `@/usecases/schedule-appointment`.

- [ ] **Step 10: Implementar `scheduleAppointment`**

Crea `src/usecases/schedule-appointment.ts`:

```ts
import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { localToInstant } from '@/lib/time'
import { audit } from '@/modules/audit/service'
import { lockSellers } from '@/modules/appointments/lock'
import {
  scheduleAppointmentSchema,
  type ScheduleAppointmentInput,
} from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { customersService } from '@/modules/customers/service'
import { REMINDER_KEYS } from '@/modules/notifications/domain/schedule'
import { parseInput } from '@/modules/scheduling/schemas'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { assertEligibleSeller, overlapError, overlapFor } from './appointment-checks'
import { queueMessagesInTx } from './appointment-messages'
import { notificationsOn } from './notifications-module'

async function resolveCustomer(
  tx: Tx,
  ctx: Ctx,
  input: { customerId?: string | undefined; newCustomer?: { name: string; phone: string } | undefined },
): Promise<string> {
  if (input.customerId) {
    const found = await tx.customer.findUnique({ where: { id: input.customerId } })
    if (!found || found.archivedAt) throw new NotFoundError('Cliente')
    return found.id
  }
  const { name, phone } = input.newCustomer!
  const taken = await tx.customer.findFirst({ where: { phone, archivedAt: null }, select: { id: true } })
  if (taken) {
    throw new ConflictError(
      'CUSTOMER_PHONE_EXISTS',
      'Ya existe un cliente con ese teléfono. Elígelo en la lista.',
    )
  }
  return (await customersService.createInTx(tx, ctx, { name, phone })).id
}

/** §5.4 `scheduleAppointment`: advisory lock → idempotencia → solapamiento → cita → avisos → auditoría. */
export async function scheduleAppointment(
  ctx: Ctx,
  raw: ScheduleAppointmentInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.write')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const input = parseInput(scheduleAppointmentSchema, raw)
  const sellerId = input.sellerId ?? actor.id
  if (sellerId !== actor.id || input.overlapOverrideReason) authorize(ctx, 'appointment.manage')
  if (input.venueId) await venuesQueries.getInScope(ctx, input.venueId)
  const [company, settings] = await Promise.all([
    settingsQueries.getCompany(),
    settingsQueries.getSettings(ctx),
  ])
  // Decisión 16: la zona de la empresa se congela en la cita.
  const timeZone = company.timeZone
  const startsAt = localToInstant(input.date, input.time, timeZone)
  const durationMin = input.durationMin ?? settings.appointmentDefaultDurationMin
  const { idempotencyKey, ...request } = input

  return withTx(async (tx) => {
    await lockSellers(tx, [sellerId])
    const { data } = await withIdempotency(
      tx,
      { scope: 'appointment.schedule', key: idempotencyKey, actorId: actor.id, request },
      async () => {
        if (sellerId !== actor.id) await assertEligibleSeller(tx, ctx, sellerId, input.venueId ?? null)
        const customerId = await resolveCustomer(tx, ctx, input)
        const hit = await overlapFor(tx, { sellerId, startsAt, durationMin })
        if (hit && !input.overlapOverrideReason) throw overlapError(hit)
        const overrideReason = hit ? (input.overlapOverrideReason ?? null) : null
        const appt = await appointmentsService.create(tx, {
          customerId,
          venueId: input.venueId ?? null,
          sellerId,
          startsAt,
          durationMin,
          kind: input.kind,
          interestDate: input.interestDate ?? null,
          notes: input.notes ?? null,
          overlapOverrideReason: overrideReason,
          timeZone,
          createdById: actor.id,
        })
        if (await notificationsOn(tx)) await queueMessagesInTx(tx, appt, REMINDER_KEYS, new Date())
        await audit.record(tx, {
          actorId: actor.id,
          actorLabel: actorLabel(ctx),
          action: 'appointment.schedule',
          entity: 'Appointment',
          entityId: appt.id,
          after: {
            customerId,
            venueId: appt.venueId,
            sellerId,
            startsAt,
            durationMin,
            kind: appt.kind,
          },
          ...(overrideReason ? { reason: overrideReason } : {}),
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
```

- [ ] **Step 11: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/schedule-appointment.test.ts tests/db/pgboss.test.ts && pnpm vitest run --project unit tests/unit/authz.test.ts`
Expected: PASS (9 pruebas nuevas). Si la de CA-15 se queda esperando en `waitForLockWait`, comprueba que `lockSellers` usa exactamente `hashtext('appointment-seller:' || id)` (la prueba toma el mismo candado).

- [ ] **Step 12: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/lib/authz.ts tests/unit/authz.test.ts src/jobs src/modules/appointments src/modules/notifications/service.ts src/usecases tests/helpers/appointments-seed.ts tests/db/schedule-appointment.test.ts
git commit -m "feat(appointments): agendar cita con candado por vendedor, solapamiento y avisos (CA-15)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Editar, reprogramar, cancelar, cambiar vendedor y cerrar (CA-7)

**Req/CA:** §3.5, §5.4 (`rescheduleAppointment` / `cancelAppointment`), §8.1 (reprogramar/cancelar), D-21, CA-7, CA-19 (stale y cambio de vendedor), decisiones 6, 14, 15 y 18.

**Files:**
- Modify: `src/modules/notifications/service.ts`
- Create: `src/usecases/{update-appointment.ts,reschedule-appointment.ts,cancel-appointment.ts,change-appointment-seller.ts,close-appointment.ts}`
- Test: `tests/db/appointment-lifecycle.test.ts`

**Interfaces:**
- Consumes: Task 4 completo; `RESCHEDULE_KEYS` (Task 2).
- Produces:
  - `notificationsService.supersede(tx, appointmentId, reason: 'RESCHEDULED' | 'APPOINTMENT_CANCELLED' | 'APPOINTMENT_CLOSED', now: Date): Promise<void>`.
  - `updateAppointment(ctx, id, raw): Promise<{ appointmentId: string }>`; `rescheduleAppointment(ctx, id, raw): Promise<{ appointmentId: string; scheduleVersion: number }>`; `cancelAppointment(ctx, id, raw): Promise<{ appointmentId: string }>`; `changeAppointmentSeller(ctx, id, raw): Promise<{ appointmentId: string }>`; `closeAppointment(ctx, id, raw): Promise<{ appointmentId: string }>`.
  - Errores: `APPOINTMENT_NOT_SCHEDULED`, `APPOINTMENT_NOT_STARTED`, `APPOINTMENT_CHANGED` (409).

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/appointment-lifecycle.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { cancelAppointment } from '@/usecases/cancel-appointment'
import { changeAppointmentSeller } from '@/usecases/change-appointment-seller'
import { closeAppointment } from '@/usecases/close-appointment'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'
import { updateAppointment } from '@/usecases/update-appointment'
import {
  assign,
  jobsOf,
  key,
  localIn,
  messagesOf,
  scheduleIn,
  seedCustomer,
} from '../helpers/appointments-seed'
import { adminOf, owner, resetScheduling, seedVenue, sellerOf } from '../helpers/scheduling-seed'

async function setup() {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  await assign('u-admin', venue.id)
  const customer = await seedCustomer()
  return { venue, customer }
}

describe('ciclo de la cita y sus avisos (CA-7)', () => {
  beforeEach(resetScheduling)

  it('cita a 20 min: h1 y m30 nacen CANCELLED(TOO_LATE); created y start PENDING con su trabajo', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 20,
      venueId: venue.id,
    })
    const msgs = await messagesOf(appointmentId)
    expect(
      Object.fromEntries(msgs.map((m) => [m.templateKey, [m.status, m.cancelReason]])),
    ).toEqual({
      'appointment.created': ['PENDING', null],
      'appointment.h1': ['CANCELLED', 'TOO_LATE'],
      'appointment.m30': ['CANCELLED', 'TOO_LATE'],
      'appointment.start': ['PENDING', null],
    })
    expect(await jobsOf('reminders.send')).toBe(2)
  })

  it('reprogramar antes de cualquier envío: los 4 CANCELLED(RESCHEDULED) y 4 nuevos con versión 2', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const result = await rescheduleAppointment(sellerOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      ...localIn(300),
    })
    expect(result.scheduleVersion).toBe(2)
    const msgs = await messagesOf(appointmentId)
    const v1 = msgs.filter((m) => m.scheduleVersion === 1)
    const v2 = msgs.filter((m) => m.scheduleVersion === 2)
    expect(v1.map((m) => [m.status, m.cancelReason])).toEqual(Array(4).fill(['CANCELLED', 'RESCHEDULED']))
    expect(v2.map((m) => m.templateKey).sort()).toEqual([
      'appointment.h1',
      'appointment.m30',
      'appointment.rescheduled',
      'appointment.start',
    ])
    expect(v2.every((m) => m.status === 'PENDING')).toBe(true)
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    const h1 = v2.find((m) => m.templateKey === 'appointment.h1')!
    expect(h1.scheduledFor.getTime()).toBe(appt.startsAt.getTime() - 60 * 60_000)
    expect(await jobsOf('reminders.send')).toBe(8)
  })

  it('cancelar deja CANCELLED(APPOINTMENT_CANCELLED) solo los PENDING; el enviado queda stale', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const created = (await messagesOf(appointmentId))[0]!
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { status: 'SENT', sentAt: new Date(), providerMessageId: 'p-1' },
    })
    await cancelAppointment(sellerOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      reason: 'El cliente ya no vendrá',
    })
    const msgs = await messagesOf(appointmentId)
    expect(msgs.map((m) => [m.templateKey, m.status, m.cancelReason, m.staleReason])).toEqual([
      ['appointment.created', 'SENT', null, 'APPOINTMENT_CANCELLED'],
      ['appointment.h1', 'CANCELLED', 'APPOINTMENT_CANCELLED', null],
      ['appointment.m30', 'CANCELLED', 'APPOINTMENT_CANCELLED', null],
      ['appointment.start', 'CANCELLED', 'APPOINTMENT_CANCELLED', null],
    ])
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt).toMatchObject({ status: 'CANCELLED', cancelReason: 'El cliente ya no vendrá' })
    await expect(
      rescheduleAppointment(sellerOf(venue.id), appointmentId, { idempotencyKey: key(), ...localIn(400) }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_NOT_SCHEDULED' })
  })

  it('reprogramar revisa solapamiento sin chocar consigo misma; misma clave → mismo resultado', async () => {
    const { venue, customer } = await setup()
    const a = await scheduleIn(sellerOf(venue.id), { customerId: customer.id, minutes: 600, venueId: venue.id })
    const b = await scheduleIn(sellerOf(venue.id), { customerId: customer.id, minutes: 800, venueId: venue.id })
    const input = { idempotencyKey: key(), ...localIn(610) }
    const moved = await rescheduleAppointment(sellerOf(venue.id), a.appointmentId, input)
    expect(await rescheduleAppointment(sellerOf(venue.id), a.appointmentId, input)).toEqual(moved)
    await expect(
      rescheduleAppointment(sellerOf(venue.id), b.appointmentId, { idempotencyKey: key(), ...localIn(620) }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_OVERLAP' })
  })

  it('cambiar vendedor (A, motivo) no crea mensajes; revisa el solapamiento del nuevo; V no puede', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const input = { idempotencyKey: key(), sellerId: 'u-admin', reason: 'Vacaciones de la vendedora' }
    await expect(changeAppointmentSeller(sellerOf(venue.id), appointmentId, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await changeAppointmentSeller(adminOf(venue.id), appointmentId, input)
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt.sellerId).toBe('u-admin')
    expect(await messagesOf(appointmentId)).toHaveLength(4)
    const busy = await scheduleIn(sellerOf(venue.id), { customerId: customer.id, minutes: 185, venueId: venue.id })
    await expect(
      changeAppointmentSeller(adminOf(venue.id), busy.appointmentId, {
        idempotencyKey: key(),
        sellerId: 'u-admin',
        reason: 'Reparto de citas',
      }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_OVERLAP' })
  })

  it('editar datos no sube versión ni toca mensajes; V no edita citas ajenas', async () => {
    const { venue, customer } = await setup()
    const { appointmentId } = await scheduleIn(adminOf(venue.id), {
      customerId: customer.id,
      minutes: 180,
      venueId: venue.id,
    })
    const input = { idempotencyKey: key(), kind: 'CALL' as const, venueId: null, interestDate: '2030-05-01', notes: 'Llamar antes' }
    await expect(updateAppointment(sellerOf(venue.id), appointmentId, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await updateAppointment(adminOf(venue.id), appointmentId, input)
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId } })
    expect(appt).toMatchObject({ kind: 'CALL', venueId: null, interestDate: '2030-05-01', notes: 'Llamar antes', scheduleVersion: 1 })
    expect((await messagesOf(appointmentId)).every((m) => m.status === 'PENDING')).toBe(true)
  })

  it('cerrar solo desde la hora de inicio; los PENDING restantes → CANCELLED(APPOINTMENT_CLOSED)', async () => {
    const { venue, customer } = await setup()
    const future = await scheduleIn(sellerOf(venue.id), { customerId: customer.id, minutes: 180, venueId: venue.id })
    await expect(
      closeAppointment(sellerOf(venue.id), future.appointmentId, { idempotencyKey: key(), outcome: 'DONE' }),
    ).rejects.toMatchObject({ code: 'APPOINTMENT_NOT_STARTED' })
    await prisma.appointment.update({
      where: { id: future.appointmentId },
      data: { startsAt: new Date(Date.now() - 5 * 60_000) },
    })
    await closeAppointment(owner, future.appointmentId, { idempotencyKey: key(), outcome: 'NO_SHOW' })
    const appt = await prisma.appointment.findUniqueOrThrow({ where: { id: future.appointmentId } })
    expect(appt.status).toBe('NO_SHOW')
    expect(appt.closedAt).not.toBeNull()
    const msgs = await messagesOf(future.appointmentId)
    expect(msgs.every((m) => m.status === 'CANCELLED' && m.cancelReason === 'APPOINTMENT_CLOSED')).toBe(true)
  })
})
```

Run: `pnpm vitest run --project db tests/db/appointment-lifecycle.test.ts`
Expected: FAIL — no existen los casos de uso.

- [ ] **Step 2: `supersede` en el servicio de mensajes**

Añade a `notificationsService` en `src/modules/notifications/service.ts`:

```ts
  /**
   * §8.1: reprogramar, cancelar o cerrar cancela solo los `PENDING`; los que ya se reclamaron,
   * aceptaron o enviaron no se retiran (no hay API) y quedan marcados como desactualizados.
   */
  async supersede(
    tx: Tx,
    appointmentId: string,
    reason: 'RESCHEDULED' | 'APPOINTMENT_CANCELLED' | 'APPOINTMENT_CLOSED',
    now: Date,
  ): Promise<void> {
    await tx.outboundMessage.updateMany({
      where: { appointmentId, status: 'PENDING' },
      data: { status: 'CANCELLED', cancelReason: reason },
    })
    await tx.outboundMessage.updateMany({
      where: { appointmentId, status: { in: ['SENDING', 'ACCEPTED', 'SENT'] }, staleAt: null },
      data: { staleAt: now, staleReason: reason },
    })
  },
```

- [ ] **Step 3: Reprogramar, cancelar y cerrar**

Crea `src/usecases/reschedule-appointment.ts`:

```ts
import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { localToInstant } from '@/lib/time'
import { audit } from '@/modules/audit/service'
import { assertAppointmentAccess } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import {
  rescheduleAppointmentSchema,
  type RescheduleAppointmentInput,
} from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { RESCHEDULE_KEYS } from '@/modules/notifications/domain/schedule'
import { notificationsService } from '@/modules/notifications/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { overlapError, overlapFor } from './appointment-checks'
import { queueMessagesInTx } from './appointment-messages'
import { notificationsOn } from './notifications-module'

export function notScheduled(): ConflictError {
  return new ConflictError('APPOINTMENT_NOT_SCHEDULED', 'La cita ya no está programada.')
}

/** §5.4 / §8.1: sube `scheduleVersion`, sustituye avisos y avisa la reprogramación (D-21). */
export async function rescheduleAppointment(
  ctx: Ctx,
  appointmentId: string,
  raw: RescheduleAppointmentInput,
): Promise<{ appointmentId: string; scheduleVersion: number }> {
  authorize(ctx, 'appointment.write')
  const input = parseInput(rescheduleAppointmentSchema, raw)
  if (input.overlapOverrideReason) authorize(ctx, 'appointment.manage')
  const seen = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: { sellerId: true },
  })
  if (!seen) throw new NotFoundError('Cita')
  const { idempotencyKey, ...request } = input

  return withTx(async (tx) => {
    await lockSellers(tx, [seen.sellerId])
    const appt = await lockAppointment(tx, appointmentId)
    if (appt.sellerId !== seen.sellerId) throw appointmentChanged()
    await assertAppointmentAccess(tx, ctx, appt)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'appointment.reschedule',
        key: idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { appointmentId, ...request },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        const startsAt = localToInstant(input.date, input.time, appt.timeZone)
        const durationMin = input.durationMin ?? appt.durationMin
        const hit = await overlapFor(tx, { id: appt.id, sellerId: appt.sellerId, startsAt, durationMin })
        if (hit && !input.overlapOverrideReason) throw overlapError(hit)
        const now = new Date()
        const scheduleVersion = appt.scheduleVersion + 1
        await appointmentsService.update(tx, appt.id, {
          startsAt,
          durationMin,
          scheduleVersion,
          ...(hit ? { overlapOverrideReason: input.overlapOverrideReason ?? null } : {}),
        })
        await notificationsService.supersede(tx, appt.id, 'RESCHEDULED', now)
        if (await notificationsOn(tx)) {
          await queueMessagesInTx(tx, { id: appt.id, scheduleVersion, startsAt }, RESCHEDULE_KEYS, now)
        }
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.reschedule',
          entity: 'Appointment',
          entityId: appt.id,
          before: { startsAt: appt.startsAt, durationMin: appt.durationMin, scheduleVersion: appt.scheduleVersion },
          after: { startsAt, durationMin, scheduleVersion },
          ...(hit && input.overlapOverrideReason ? { reason: input.overlapOverrideReason } : {}),
        })
        return { appointmentId: appt.id, scheduleVersion }
      },
    )
    return data
  })
}
```

Crea `src/usecases/cancel-appointment.ts`:

```ts
import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertAppointmentAccess } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import { cancelAppointmentSchema, type CancelAppointmentInput } from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { notificationsService } from '@/modules/notifications/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { notScheduled } from './reschedule-appointment'

/** §3.5 / CA-7: cancela la cita y sus `PENDING`; lo ya enviado queda desactualizado. */
export async function cancelAppointment(
  ctx: Ctx,
  appointmentId: string,
  raw: CancelAppointmentInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.write')
  const input = parseInput(cancelAppointmentSchema, raw)
  const seen = await prisma.appointment.findUnique({ where: { id: appointmentId }, select: { sellerId: true } })
  if (!seen) throw new NotFoundError('Cita')
  return withTx(async (tx) => {
    await lockSellers(tx, [seen.sellerId])
    const appt = await lockAppointment(tx, appointmentId)
    if (appt.sellerId !== seen.sellerId) throw appointmentChanged()
    await assertAppointmentAccess(tx, ctx, appt)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'appointment.cancel',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { appointmentId, reason: input.reason },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        await appointmentsService.update(tx, appt.id, { status: 'CANCELLED', cancelReason: input.reason })
        await notificationsService.supersede(tx, appt.id, 'APPOINTMENT_CANCELLED', new Date())
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.cancel',
          entity: 'Appointment',
          entityId: appt.id,
          before: { status: appt.status },
          after: { status: 'CANCELLED' },
          reason: input.reason,
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
```

Crea `src/usecases/close-appointment.ts`:

```ts
import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertAppointmentAccess } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import { closeAppointmentSchema, type CloseAppointmentInput } from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { notificationsService } from '@/modules/notifications/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { notScheduled } from './reschedule-appointment'

/** Decisión 6 de V5: `DONE` / `NO_SHOW` desde la hora de inicio; motivo `APPOINTMENT_CLOSED`. */
export async function closeAppointment(
  ctx: Ctx,
  appointmentId: string,
  raw: CloseAppointmentInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.write')
  const input = parseInput(closeAppointmentSchema, raw)
  const seen = await prisma.appointment.findUnique({ where: { id: appointmentId }, select: { sellerId: true } })
  if (!seen) throw new NotFoundError('Cita')
  return withTx(async (tx) => {
    await lockSellers(tx, [seen.sellerId])
    const appt = await lockAppointment(tx, appointmentId)
    if (appt.sellerId !== seen.sellerId) throw appointmentChanged()
    await assertAppointmentAccess(tx, ctx, appt)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'appointment.close',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { appointmentId, outcome: input.outcome },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        const now = new Date()
        if (now.getTime() < appt.startsAt.getTime()) {
          throw new ConflictError('APPOINTMENT_NOT_STARTED', 'Podrás cerrarla cuando empiece la cita.')
        }
        await appointmentsService.update(tx, appt.id, { status: input.outcome, closedAt: now })
        await notificationsService.supersede(tx, appt.id, 'APPOINTMENT_CLOSED', now)
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.close',
          entity: 'Appointment',
          entityId: appt.id,
          before: { status: appt.status },
          after: { status: input.outcome },
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
```

- [ ] **Step 4: Cambiar vendedor y editar datos**

Crea `src/usecases/change-appointment-seller.ts`:

```ts
import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertAppointmentScope } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import {
  changeAppointmentSellerSchema,
  type ChangeAppointmentSellerInput,
} from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { assertEligibleSeller, overlapError, overlapFor } from './appointment-checks'
import { notScheduled } from './reschedule-appointment'

/**
 * §4.3: P/A con motivo. No crea mensajes: el aviso STAFF se resuelve al teléfono del vendedor
 * vigente en el momento de enviar (CA-19). Candados de ambos vendedores en orden de id.
 */
export async function changeAppointmentSeller(
  ctx: Ctx,
  appointmentId: string,
  raw: ChangeAppointmentSellerInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.manage')
  const input = parseInput(changeAppointmentSellerSchema, raw)
  const seen = await prisma.appointment.findUnique({ where: { id: appointmentId }, select: { sellerId: true } })
  if (!seen) throw new NotFoundError('Cita')
  return withTx(async (tx) => {
    await lockSellers(tx, [seen.sellerId, input.sellerId])
    const appt = await lockAppointment(tx, appointmentId)
    if (appt.sellerId !== seen.sellerId) throw appointmentChanged()
    await assertAppointmentScope(tx, ctx, appt)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'appointment.changeSeller',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: {
          appointmentId,
          sellerId: input.sellerId,
          reason: input.reason,
          overlapOverrideReason: input.overlapOverrideReason ?? null,
        },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        if (input.sellerId === appt.sellerId) return { appointmentId: appt.id }
        await assertEligibleSeller(tx, ctx, input.sellerId, appt.venueId)
        const hit = await overlapFor(tx, {
          id: appt.id,
          sellerId: input.sellerId,
          startsAt: appt.startsAt,
          durationMin: appt.durationMin,
        })
        if (hit && !input.overlapOverrideReason) throw overlapError(hit)
        await appointmentsService.update(tx, appt.id, {
          sellerId: input.sellerId,
          ...(hit ? { overlapOverrideReason: input.overlapOverrideReason ?? null } : {}),
        })
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.changeSeller',
          entity: 'Appointment',
          entityId: appt.id,
          before: { sellerId: appt.sellerId },
          after: { sellerId: input.sellerId },
          reason: input.reason,
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
```

Crea `src/usecases/update-appointment.ts`:

```ts
import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertAppointmentAccess } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import { updateAppointmentSchema, type UpdateAppointmentInput } from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { venuesQueries } from '@/modules/venues/queries'
import { assertEligibleSeller } from './appointment-checks'
import { notScheduled } from './reschedule-appointment'

/** Decisión 18 de V5: tipo, salón, fecha de interés y notas, sin tocar versión ni avisos. */
export async function updateAppointment(
  ctx: Ctx,
  appointmentId: string,
  raw: UpdateAppointmentInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.write')
  const input = parseInput(updateAppointmentSchema, raw)
  if (input.venueId) await venuesQueries.getInScope(ctx, input.venueId)
  const seen = await prisma.appointment.findUnique({ where: { id: appointmentId }, select: { sellerId: true } })
  if (!seen) throw new NotFoundError('Cita')
  const { idempotencyKey, ...request } = input
  return withTx(async (tx) => {
    await lockSellers(tx, [seen.sellerId])
    const appt = await lockAppointment(tx, appointmentId)
    if (appt.sellerId !== seen.sellerId) throw appointmentChanged()
    await assertAppointmentAccess(tx, ctx, appt)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'appointment.update',
        key: idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { appointmentId, ...request },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        if (input.venueId && input.venueId !== appt.venueId) {
          await assertEligibleSeller(tx, ctx, appt.sellerId, input.venueId)
        }
        await appointmentsService.update(tx, appt.id, {
          kind: input.kind,
          venueId: input.venueId,
          interestDate: input.interestDate,
          notes: input.notes,
        })
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.update',
          entity: 'Appointment',
          entityId: appt.id,
          before: { kind: appt.kind, venueId: appt.venueId, interestDate: appt.interestDate, notes: appt.notes },
          after: request,
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
```

- [ ] **Step 5: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/appointment-lifecycle.test.ts tests/db/schedule-appointment.test.ts`
Expected: PASS.

- [ ] **Step 6: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/notifications/service.ts src/usecases tests/db/appointment-lifecycle.test.ts
git commit -m "feat(appointments): editar, reprogramar, cancelar, cambiar vendedor y cerrar citas (CA-7)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Enviar un aviso — `reminders.send` con reintentos y DLQ (CA-7)

**Req/CA:** §8.1 (comprobaciones antes de enviar, reclamación, clasificación de resultados, 24 h), §8.3 (`reminders.send`, `reminders.dlq`), CA-7 (reintentos), decisiones 3, 4, 5 y 8.

**Files:**
- Modify: `src/modules/notifications/service.ts`, `src/modules/notifications/providers/fake.ts`, `src/jobs/worker.ts`
- Create: `src/usecases/send-reminder.ts`, `src/jobs/handlers/reminders.ts`
- Test: `tests/db/reminders-send.test.ts`

**Interfaces:**
- Consumes: Tasks 3–5; `env.WHATSAPP_HTTP_TIMEOUT_MS`; `getWhatsAppProvider`; `normalizeWhatsAppRecipient`; `renderTemplate`, `templateValues`; `REMINDERS_SEND_RETRY_LIMIT`.
- Produces:
  - `type SendOutcome = 'skipped' | 'cancelled' | 'failed' | 'accepted' | 'retry' | 'exhausted'`; `sendReminder(ctx, messageId: string, opts: { finalAttempt: boolean; manual?: boolean }): Promise<SendOutcome>`; `REMINDER_ACTOR = 'worker:reminders'`.
  - `runRemindersSend(jobs: readonly { data: { messageId: string; manual?: boolean }; retryCount: number }[]): Promise<void>` (lanza en `retry` y `exhausted`).
  - `onNextFakeSend(fn: () => Promise<void>)` en `fake.ts` (prueba de cambio durante la llamada).
  - `notificationsService.{cancel, fail}(tx, id, …)`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/reminders-send.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { getBoss, QUEUES } from '@/jobs/boss'
import { runRemindersSend } from '@/jobs/handlers/reminders'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import {
  fakeCalls,
  onNextFakeSend,
  resetFakeProvider,
  scriptFakeSends,
} from '@/modules/notifications/providers/fake'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import {
  assign,
  jobsOf,
  key,
  localIn,
  messagesOf,
  scheduleIn,
  seedCustomer,
  setNotifications,
  setPhone,
} from '../helpers/appointments-seed'
import { resetScheduling, seedVenue, sellerOf } from '../helpers/scheduling-seed'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'

const sys = systemCtx(REMINDER_ACTOR)
const transient = { kind: 'transient' as const, detail: 'HTTP 503' }

async function scheduled(minutes = 180) {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  await setPhone('u-seller', '6645550101')
  const customer = await seedCustomer('6645550900')
  const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
    customerId: customer.id,
    minutes,
    venueId: venue.id,
  })
  const created = (await messagesOf(appointmentId))[0]!
  return { venue, customer, appointmentId, created }
}

const row = (id: string) => prisma.outboundMessage.findUniqueOrThrow({ where: { id } })

describe('reminders.send (§8.1, CA-7)', () => {
  beforeEach(async () => {
    await resetScheduling()
    resetFakeProvider()
  })

  it('envía al vendedor con 52 + 10 dígitos y el cuerpo renderizado; encola la consulta de estado', async () => {
    const { created } = await scheduled()
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    const m = await row(created.id)
    expect(m).toMatchObject({ status: 'ACCEPTED', attempts: 1, recipientPhone: '526645550101' })
    expect(m.providerMessageId).toMatch(/^fake-/)
    expect(m.renderedBody).toContain('Nueva cita: Visita con Cliente Cita (6645550900)')
    expect(fakeCalls()[0]).toMatchObject({ to: '526645550101', idempotencyKey: m.providerIdempotencyKey })
    expect(await jobsOf('reminders.status', m.providerMessageId!)).toBe(1)
    const fake = await prisma.fakeWhatsAppMessage.findUniqueOrThrow({
      where: { idempotencyKey: m.providerIdempotencyKey },
    })
    expect(fake.body).toBe(m.renderedBody)
  })

  it('CA-7: transient ×2 y luego accepted → attempts 3, ACCEPTED, misma clave en los tres intentos', async () => {
    const { created } = await scheduled()
    scriptFakeSends([transient, transient])
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await row(created.id)).toMatchObject({ status: 'SENDING', lastErrorKind: 'TRANSIENT', lastErrorDetail: 'HTTP 503' })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(await row(created.id)).toMatchObject({ status: 'ACCEPTED', attempts: 3 })
    expect(new Set(fakeCalls().map((c) => c.idempotencyKey)).size).toBe(1)
  })

  it('CA-7: cinco transient → FAILED con el detalle; el handler lanza para que pg-boss lo mande a la DLQ', async () => {
    const { created } = await scheduled()
    scriptFakeSends(Array(5).fill(transient))
    for (let retryCount = 0; retryCount < 4; retryCount += 1) {
      await expect(runRemindersSend([{ data: { messageId: created.id }, retryCount }])).rejects.toThrow()
    }
    await expect(runRemindersSend([{ data: { messageId: created.id }, retryCount: 4 }])).rejects.toThrow()
    expect(await row(created.id)).toMatchObject({ status: 'FAILED', attempts: 5, lastErrorDetail: 'HTTP 503' })
    const boss = await getBoss()
    expect((await boss.getQueue(QUEUES.remindersSend))?.deadLetter).toBe(QUEUES.remindersDlq)
  })

  it('rejected → FAILED sin reintento', async () => {
    const { created } = await scheduled()
    scriptFakeSends([{ kind: 'rejected', code: 'VALIDATION', detail: 'HTTP 422' }])
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('failed')
    expect(await row(created.id)).toMatchObject({ status: 'FAILED', lastErrorKind: 'REJECTED_VALIDATION' })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
  })

  it('teléfono inválido → FAILED(INVALID_PHONE) sin llamar al proveedor', async () => {
    const { created } = await scheduled()
    await setPhone('u-seller', null)
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('failed')
    expect(await row(created.id)).toMatchObject({ status: 'FAILED', lastErrorKind: 'INVALID_PHONE' })
    expect(fakeCalls()).toHaveLength(0)
  })

  it('tarde más que la tolerancia → CANCELLED(LATE); en reintento manual se envía igual', async () => {
    const { created } = await scheduled()
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { scheduledFor: new Date(Date.now() - 20 * 60_000) },
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false, manual: true })).toBe('accepted')
    const { created: other } = await scheduled()
    await prisma.outboundMessage.update({
      where: { id: other.id },
      data: { scheduledFor: new Date(Date.now() - 20 * 60_000) },
    })
    expect(await sendReminder(sys, other.id, { finalAttempt: false })).toBe('cancelled')
    expect(await row(other.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'LATE' })
  })

  it('plantilla deshabilitada o módulo apagado al enviar → CANCELLED con su motivo (decisiones 3 y 5)', async () => {
    const { created, appointmentId } = await scheduled()
    await prisma.messageTemplate.update({ where: { key: 'appointment.created' }, data: { enabled: false } })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('cancelled')
    expect(await row(created.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'TEMPLATE_DISABLED' })
    const h1 = (await messagesOf(appointmentId)).find((m) => m.templateKey === 'appointment.h1')!
    await prisma.outboundMessage.update({ where: { id: h1.id }, data: { scheduledFor: new Date() } })
    await setNotifications(false)
    expect(await sendReminder(sys, h1.id, { finalAttempt: false })).toBe('cancelled')
    expect(await row(h1.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'MODULE_DISABLED' })
  })

  it('STAFF y CUSTOMER al mismo teléfono → solo STAFF; el de CUSTOMER queda CANCELLED(DUPLICATE_PHONE)', async () => {
    const venue = await seedVenue()
    await assign('u-seller', venue.id)
    await setPhone('u-seller', '6645550101')
    await prisma.messageTemplate.update({ where: { key: 'appointment.created' }, data: { recipients: 'BOTH' } })
    const customer = await seedCustomer('6645550101')
    const { appointmentId } = await scheduleIn(sellerOf(venue.id), { customerId: customer.id, minutes: 180, venueId: venue.id })
    const both = (await messagesOf(appointmentId)).filter((m) => m.templateKey === 'appointment.created')
    const customerMsg = both.find((m) => m.recipientRole === 'CUSTOMER')!
    expect(await sendReminder(sys, customerMsg.id, { finalAttempt: false })).toBe('cancelled')
    expect(await row(customerMsg.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'DUPLICATE_PHONE' })
  })

  it('versión vieja (cita reprogramada) → no envía', async () => {
    const { created, appointmentId, venue } = await scheduled()
    await rescheduleAppointment(sellerOf(venue.id), appointmentId, { idempotencyKey: key(), ...localIn(400) })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('skipped')
    expect(fakeCalls()).toHaveLength(0)
  })

  it('si la cita cambia durante la llamada: ACCEPTED + stale RESCHEDULED', async () => {
    const { created, appointmentId, venue } = await scheduled()
    onNextFakeSend(async () => {
      await rescheduleAppointment(sellerOf(venue.id), appointmentId, { idempotencyKey: key(), ...localIn(500) })
    })
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(await row(created.id)).toMatchObject({ status: 'ACCEPTED', staleReason: 'RESCHEDULED' })
  })

  it('uncertain pasadas 24 h desde el primer intento → UNCERTAIN sin más reintentos', async () => {
    const { created } = await scheduled()
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { status: 'SENDING', attempts: 2, firstAttemptAt: new Date(Date.now() - 25 * 3_600_000) },
    })
    scriptFakeSends([{ kind: 'uncertain', detail: 'timeout' }])
    expect(await sendReminder(sys, created.id, { finalAttempt: false, manual: true })).toBe('failed')
    expect(await row(created.id)).toMatchObject({ status: 'UNCERTAIN', lastErrorKind: 'UNCERTAIN' })
  })
})
```

Run: `pnpm vitest run --project db tests/db/reminders-send.test.ts`
Expected: FAIL — no existen `send-reminder` ni el handler.

- [ ] **Step 2: Gancho de prueba en el proveedor simulado**

En `src/modules/notifications/providers/fake.ts`: añade `let nextHook: (() => Promise<void>) | null = null`, exporta

```ts
/** Corre `fn` dentro del siguiente `send`, antes de responder (simula un cambio durante la llamada). */
export function onNextFakeSend(fn: () => Promise<void>): void {
  nextHook = fn
}
```

pon `nextHook = null` en `resetFakeProvider`, y al principio de `send` (después de `calls.push(input)`):

```ts
    const hook = nextHook
    nextHook = null
    if (hook) await hook()
```

- [ ] **Step 3: Métodos de resultado en el servicio de mensajes**

Añade a `notificationsService`:

```ts
  cancel(tx: Tx, id: string, reason: string) {
    return tx.outboundMessage.update({ where: { id }, data: { status: 'CANCELLED', cancelReason: reason } })
  },
  fail(tx: Tx, id: string, kind: string, detail: string | null) {
    return tx.outboundMessage.update({
      where: { id },
      data: { status: 'FAILED', lastErrorKind: kind, lastErrorDetail: detail },
    })
  },
```

- [ ] **Step 4: Implementar `sendReminder`**

Crea `src/usecases/send-reminder.ts`:

```ts
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { withTx } from '@/lib/db'
import { normalizeWhatsAppRecipient } from '@/modules/notifications/domain/phone'
import { renderTemplate, templateValues } from '@/modules/notifications/domain/templates'
import { getWhatsAppProvider } from '@/modules/notifications/providers'
import { notificationsService } from '@/modules/notifications/service'
import { notificationsOn } from './notifications-module'

export const REMINDER_ACTOR = 'worker:reminders'
const DAY_MS = 24 * 3_600_000
const MINUTE = 60_000

export type SendOutcome = 'skipped' | 'cancelled' | 'failed' | 'accepted' | 'retry' | 'exhausted'

type Claim = {
  to: string
  body: string
  idempotencyKey: string
  firstAttemptAt: Date
  scheduleVersion: number
  appointmentId: string
}

/**
 * §8.1 handler de `reminders.send`. Fase 1 (transacción corta): comprobaciones y reclamación
 * condicional. Fase 2: llamada al proveedor sin transacción. Fase 3: resultado. Un `retry` o un
 * `exhausted` lo convierte el handler en excepción para que pg-boss reintente o mande a la DLQ.
 */
export async function sendReminder(
  ctx: Ctx,
  messageId: string,
  opts: { finalAttempt: boolean; manual?: boolean },
): Promise<SendOutcome> {
  authorize(ctx, 'system.sendMessage')
  const now = new Date()

  const phase1 = await withTx(async (tx): Promise<Claim | SendOutcome> => {
    const msg = await tx.outboundMessage.findUnique({
      where: { id: messageId },
      include: { appointment: { include: { customer: true, seller: true, venue: true } } },
    })
    if (!msg || (msg.status !== 'PENDING' && msg.status !== 'SENDING')) return 'skipped'
    if (!(await notificationsOn(tx))) {
      await notificationsService.cancel(tx, msg.id, 'MODULE_DISABLED')
      return 'cancelled'
    }
    const appt = msg.appointment
    if (appt.status !== 'SCHEDULED' || appt.scheduleVersion !== msg.scheduleVersion) return 'skipped'
    const template = await tx.messageTemplate.findUniqueOrThrow({ where: { key: msg.templateKey } })
    if (!template.enabled) {
      await notificationsService.cancel(tx, msg.id, 'TEMPLATE_DISABLED')
      return 'cancelled'
    }
    const settings = await tx.settings.findUniqueOrThrow({
      where: { id: 1 },
      select: { reminderLateToleranceMin: true },
    })
    if (!opts.manual && now.getTime() - msg.scheduledFor.getTime() > settings.reminderLateToleranceMin * MINUTE) {
      await notificationsService.cancel(tx, msg.id, 'LATE')
      return 'cancelled'
    }
    // Destinatario resuelto en este momento: vendedor vigente o cliente vigente (CA-19).
    const to = normalizeWhatsAppRecipient(
      msg.recipientRole === 'STAFF' ? appt.seller.phone : appt.customer.phone,
    )
    if (!to) {
      await notificationsService.fail(tx, msg.id, 'INVALID_PHONE', 'Teléfono ausente o inválido')
      return 'failed'
    }
    if (msg.recipientRole === 'CUSTOMER' && normalizeWhatsAppRecipient(appt.seller.phone) === to) {
      const staffTwin = await tx.outboundMessage.findUnique({
        where: { dedupeKey: `${appt.id}:${msg.templateKey}:STAFF:${msg.scheduleVersion}` },
        select: { id: true },
      })
      if (staffTwin) {
        await notificationsService.cancel(tx, msg.id, 'DUPLICATE_PHONE')
        return 'cancelled'
      }
    }
    const body = renderTemplate(
      template.body,
      templateValues({
        customerName: appt.customer.name,
        customerPhone: appt.customer.phone,
        startsAt: appt.startsAt,
        timeZone: appt.timeZone,
        kind: appt.kind,
        venueName: appt.venue?.name ?? null,
        sellerName: appt.seller.name,
        interestDate: appt.interestDate,
      }),
    )
    const firstAttemptAt = msg.firstAttemptAt ?? now
    const claimed = await tx.outboundMessage.updateMany({
      where: { id: msg.id, status: { in: ['PENDING', 'SENDING'] }, scheduleVersion: appt.scheduleVersion },
      data: {
        status: 'SENDING',
        claimedAt: now,
        attempts: { increment: 1 },
        firstAttemptAt,
        recipientPhone: to,
        renderedBody: body,
      },
    })
    if (claimed.count !== 1) return 'skipped'
    return {
      to,
      body,
      idempotencyKey: msg.providerIdempotencyKey,
      firstAttemptAt,
      scheduleVersion: msg.scheduleVersion,
      appointmentId: appt.id,
    }
  })
  if (typeof phase1 === 'string') return phase1
  const claim = phase1

  const result = await getWhatsAppProvider().send({
    to: claim.to,
    body: claim.body,
    idempotencyKey: claim.idempotencyKey,
    timeoutMs: env.WHATSAPP_HTTP_TIMEOUT_MS,
  })

  return withTx(async (tx): Promise<SendOutcome> => {
    if (result.kind === 'accepted') {
      const appt = await tx.appointment.findUniqueOrThrow({
        where: { id: claim.appointmentId },
        select: { status: true, scheduleVersion: true },
      })
      const changed = appt.status !== 'SCHEDULED' || appt.scheduleVersion !== claim.scheduleVersion
      await tx.outboundMessage.update({
        where: { id: messageId },
        data: {
          status: 'ACCEPTED',
          providerMessageId: result.providerMessageId,
          acceptedAt: new Date(),
          lastErrorKind: null,
          lastErrorDetail: null,
          ...(changed
            ? { staleAt: new Date(), staleReason: appt.status === 'SCHEDULED' ? 'RESCHEDULED' : appt.status === 'CANCELLED' ? 'APPOINTMENT_CANCELLED' : 'APPOINTMENT_CLOSED' }
            : {}),
        },
      })
      await enqueueInTx(
        tx,
        QUEUES.remindersStatus,
        { messageId },
        { startAfter: new Date(Date.now() + 60_000), singletonKey: result.providerMessageId },
      )
      return 'accepted'
    }
    if (result.kind === 'rejected') {
      await notificationsService.fail(tx, messageId, `REJECTED_${result.code}`, result.detail)
      return 'failed'
    }
    const kind = result.kind.toUpperCase()
    const detail =
      result.kind === 'throttled'
        ? `Límite del proveedor${result.retryAfterSec ? `; reintentar en ${result.retryAfterSec} s` : ''}`
        : result.detail
    const windowClosed = Date.now() - claim.firstAttemptAt.getTime() >= DAY_MS
    if (result.kind === 'uncertain' && windowClosed) {
      // §8.1 (b): pasadas 24 h nunca se reenvía solo; queda para conciliación.
      await tx.outboundMessage.update({
        where: { id: messageId },
        data: { status: 'UNCERTAIN', lastErrorKind: kind, lastErrorDetail: detail },
      })
      return 'failed'
    }
    if (opts.finalAttempt) {
      await tx.outboundMessage.update({
        where: { id: messageId },
        data: {
          status: result.kind === 'uncertain' ? 'UNCERTAIN' : 'FAILED',
          lastErrorKind: kind,
          lastErrorDetail: detail,
        },
      })
      return 'exhausted'
    }
    await tx.outboundMessage.update({
      where: { id: messageId },
      data: { lastErrorKind: kind, lastErrorDetail: detail },
    })
    return 'retry'
  })
}
```

- [ ] **Step 5: Handler y worker**

Crea `src/jobs/handlers/reminders.ts`:

```ts
import { systemCtx } from '@/lib/authz'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import { REMINDERS_SEND_RETRY_LIMIT } from '../queues'

/**
 * §8.3: `retry` y `exhausted` lanzan; pg-boss reintenta con backoff y, al agotar, copia el trabajo a
 * `reminders.dlq`. `attempts` del mensaje cuenta intentos reales.
 */
export async function runRemindersSend(
  jobs: readonly { data: { messageId: string; manual?: boolean }; retryCount: number }[],
): Promise<void> {
  const ctx = systemCtx(REMINDER_ACTOR)
  for (const job of jobs) {
    const outcome = await sendReminder(ctx, job.data.messageId, {
      finalAttempt: job.retryCount >= REMINDERS_SEND_RETRY_LIMIT,
      manual: job.data.manual === true,
    })
    if (outcome === 'retry' || outcome === 'exhausted') {
      throw new Error(`reminders.send ${job.data.messageId}: ${outcome}`)
    }
  }
}
```

En `src/jobs/worker.ts`, importa `runRemindersSend` de `./handlers/reminders` y, junto al `work` de `documentsRender`, añade:

```ts
  await boss.work<{ messageId: string; manual?: boolean }>(QUEUES.remindersSend, async (jobs) => {
    await runRemindersSend(jobs)
  })
```

- [ ] **Step 6: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/reminders-send.test.ts tests/db/appointment-lifecycle.test.ts tests/db/worker-schedules.test.ts`
Expected: PASS. Si `boss.getQueue` no existe con ese nombre en pg-boss 12.37.1, busca en `node_modules/.pnpm/pg-boss@12.37.1*/node_modules/pg-boss/dist/index.d.ts` el método que devuelve la configuración de una cola y úsalo en la prueba; anótalo en el informe.

- [ ] **Step 7: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/notifications src/usecases/send-reminder.ts src/jobs tests/db/reminders-send.test.ts
git commit -m "feat(notifications): envío de avisos con reclamación, reintentos y DLQ (CA-7)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Estado del proveedor, conciliación y acciones manuales (CA-19)

**Req/CA:** §8.1 (stale, cambio de vendedor, `uncertain`, reintento y conciliación manual), §8.3 (`reminders.status`, `reminders.reconcile`), CA-19, decisión 8.

**Files:**
- Modify: `src/jobs/handlers/reminders.ts`, `src/jobs/worker.ts`
- Create: `src/modules/notifications/schemas.ts`, `src/usecases/poll-reminder.ts`, `src/usecases/retry-message.ts`
- Test: `tests/db/reminders-stale.test.ts`

**Interfaces:**
- Consumes: Tasks 4–6; `scriptFakeStatuses`; `assertAppointmentScope`; `assertNotificationsOn`; `enqueueReminder`.
- Produces:
  - `retryMessageSchema`, `reconcileMessageSchema`, `updateMessageTemplateSchema`, `updateUserPhoneSchema` (en `src/modules/notifications/schemas.ts`, salvo el de teléfono, que va en `auth-access` en la Task 12) y sus tipos.
  - `pollReminder(ctx, messageId, opts: { finalAttempt: boolean }): Promise<'sent' | 'failed' | 'retry' | 'skipped' | 'done'>`; `reconcileReminders(ctx, now?: Date): Promise<{ checked: number }>`.
  - `retryMessage(ctx, messageId, raw): Promise<{ messageId: string }>`; `reconcileMessage(ctx, messageId, raw): Promise<{ messageId: string }>`. Error: `MESSAGE_NOT_RETRYABLE` (409).
  - `runRemindersStatus(jobs)`, `runRemindersReconcile()`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/reminders-stale.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import {
  fakeCalls,
  resetFakeProvider,
  scriptFakeSends,
  scriptFakeStatuses,
} from '@/modules/notifications/providers/fake'
import { changeAppointmentSeller } from '@/usecases/change-appointment-seller'
import { pollReminder, reconcileReminders } from '@/usecases/poll-reminder'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'
import { reconcileMessage, retryMessage } from '@/usecases/retry-message'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import {
  assign,
  jobsOf,
  key,
  localIn,
  messagesOf,
  scheduleIn,
  seedCustomer,
  setPhone,
} from '../helpers/appointments-seed'
import { adminOf, resetScheduling, seedVenue, sellerOf } from '../helpers/scheduling-seed'

const sys = systemCtx(REMINDER_ACTOR)
const row = (id: string) => prisma.outboundMessage.findUniqueOrThrow({ where: { id } })

async function setup() {
  const venue = await seedVenue()
  await assign('u-seller', venue.id)
  await assign('u-admin', venue.id)
  await setPhone('u-seller', '6645550101')
  await setPhone('u-admin', '6645550202')
  const customer = await seedCustomer()
  const { appointmentId } = await scheduleIn(sellerOf(venue.id), {
    customerId: customer.id,
    minutes: 180,
    venueId: venue.id,
  })
  const byKey = async (k: string, version = 1) =>
    (await messagesOf(appointmentId)).find((m) => m.templateKey === k && m.scheduleVersion === version)!
  return { venue, appointmentId, byKey }
}

describe('CA-19: avisos ya enviados, cambio de vendedor e inciertos', () => {
  beforeEach(async () => {
    await resetScheduling()
    resetFakeProvider()
  })

  it('reprogramar con created SENT y h1 ACCEPTED: conservan estado con stale; m30 y start se cancelan; nace rescheduled', async () => {
    const { venue, appointmentId, byKey } = await setup()
    const created = await byKey('appointment.created')
    const h1 = await byKey('appointment.h1')
    await prisma.outboundMessage.update({ where: { id: created.id }, data: { status: 'SENT', providerMessageId: 'p-1', sentAt: new Date() } })
    await prisma.outboundMessage.update({ where: { id: h1.id }, data: { status: 'ACCEPTED', providerMessageId: 'p-2', acceptedAt: new Date() } })
    await rescheduleAppointment(sellerOf(venue.id), appointmentId, { idempotencyKey: key(), ...localIn(300) })
    expect(await row(created.id)).toMatchObject({ status: 'SENT', staleReason: 'RESCHEDULED' })
    expect(await row(h1.id)).toMatchObject({ status: 'ACCEPTED', staleReason: 'RESCHEDULED' })
    expect(await byKey('appointment.m30')).toMatchObject({ status: 'CANCELLED', cancelReason: 'RESCHEDULED' })
    expect(await byKey('appointment.start')).toMatchObject({ status: 'CANCELLED', cancelReason: 'RESCHEDULED' })
    const v2 = (await messagesOf(appointmentId)).filter((m) => m.scheduleVersion === 2)
    expect(v2.map((m) => m.templateKey).sort()).toEqual([
      'appointment.h1',
      'appointment.m30',
      'appointment.rescheduled',
      'appointment.start',
    ])
    const rescheduled = v2.find((m) => m.templateKey === 'appointment.rescheduled')!
    expect(Math.abs(rescheduled.scheduledFor.getTime() - Date.now())).toBeLessThan(10_000)
  })

  it('con appointment.rescheduled deshabilitada no se crea', async () => {
    const { venue, appointmentId } = await setup()
    await prisma.messageTemplate.update({ where: { key: 'appointment.rescheduled' }, data: { enabled: false } })
    await rescheduleAppointment(sellerOf(venue.id), appointmentId, { idempotencyKey: key(), ...localIn(300) })
    const v2 = (await messagesOf(appointmentId)).filter((m) => m.scheduleVersion === 2)
    expect(v2.map((m) => m.templateKey)).not.toContain('appointment.rescheduled')
    expect(v2).toHaveLength(3)
  })

  it('cambiar el vendedor antes del envío: el STAFF va al teléfono nuevo, sin mensaje nuevo', async () => {
    const { venue, appointmentId, byKey } = await setup()
    await changeAppointmentSeller(adminOf(venue.id), appointmentId, {
      idempotencyKey: key(),
      sellerId: 'u-admin',
      reason: 'Reparto de citas',
    })
    const created = await byKey('appointment.created')
    expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('accepted')
    expect(fakeCalls()[0]?.to).toBe('526645550202')
    expect(await messagesOf(appointmentId)).toHaveLength(4)
  })

  it('uncertain ×5 sin providerMessageId: misma clave cada vez → UNCERTAIN; conciliar "enviado" audita', async () => {
    const { venue, byKey } = await setup()
    const created = await byKey('appointment.created')
    scriptFakeSends(Array(5).fill({ kind: 'uncertain', detail: 'Sin respuesta del proveedor a tiempo' }))
    for (let i = 0; i < 4; i += 1) {
      expect(await sendReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    }
    expect(await sendReminder(sys, created.id, { finalAttempt: true })).toBe('exhausted')
    expect(await row(created.id)).toMatchObject({ status: 'UNCERTAIN', attempts: 5, providerMessageId: null })
    expect(new Set(fakeCalls().map((c) => c.idempotencyKey))).toEqual(new Set([created.providerIdempotencyKey]))

    await expect(
      reconcileMessage(sellerOf(venue.id), created.id, { idempotencyKey: key(), action: 'confirmSent', note: 'Lo vio' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await reconcileMessage(adminOf(venue.id), created.id, {
      idempotencyKey: key(),
      action: 'confirmSent',
      note: 'La vendedora confirmó que le llegó',
    })
    expect(await row(created.id)).toMatchObject({ status: 'SENT', reconcileNote: 'La vendedora confirmó que le llegó' })
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entity: 'OutboundMessage', entityId: created.id } })
    expect(log.action).toBe('message.reconcile')
  })

  it('"reenviar como nuevo" usa clave nueva y encola; reintentar un FAILED también', async () => {
    const { venue, byKey } = await setup()
    const created = await byKey('appointment.created')
    await prisma.outboundMessage.update({ where: { id: created.id }, data: { status: 'UNCERTAIN', attempts: 5 } })
    await reconcileMessage(adminOf(venue.id), created.id, { idempotencyKey: key(), action: 'resendAsNew' })
    const resent = await row(created.id)
    expect(resent).toMatchObject({ status: 'PENDING', attempts: 0 })
    expect(resent.providerIdempotencyKey).not.toBe(created.providerIdempotencyKey)

    const h1 = await byKey('appointment.h1')
    await prisma.outboundMessage.update({ where: { id: h1.id }, data: { status: 'FAILED', attempts: 5, lastErrorKind: 'TRANSIENT' } })
    const input = { idempotencyKey: key() }
    await retryMessage(adminOf(venue.id), h1.id, input)
    await retryMessage(adminOf(venue.id), h1.id, input)
    const retried = await row(h1.id)
    expect(retried).toMatchObject({ status: 'PENDING', attempts: 0, lastErrorKind: null })
    expect(retried.providerIdempotencyKey).not.toBe(h1.providerIdempotencyKey)
    expect(await jobsOf('reminders.send', h1.dedupeKey)).toBe(2)
    await expect(retryMessage(adminOf(venue.id), (await byKey('appointment.m30')).id, { idempotencyKey: key() })).rejects.toMatchObject({
      code: 'MESSAGE_NOT_RETRYABLE',
    })
  })

  it('reminders.status: sent → SENT; failed → FAILED_PROVIDER; queued → reintenta', async () => {
    const { byKey } = await setup()
    const created = await byKey('appointment.created')
    await sendReminder(sys, created.id, { finalAttempt: false })
    scriptFakeStatuses(['queued', 'sent'])
    expect(await pollReminder(sys, created.id, { finalAttempt: false })).toBe('retry')
    expect(await pollReminder(sys, created.id, { finalAttempt: false })).toBe('sent')
    expect((await row(created.id)).sentAt).not.toBeNull()
    const h1 = await byKey('appointment.h1')
    await prisma.outboundMessage.update({ where: { id: h1.id }, data: { status: 'ACCEPTED', providerMessageId: 'p-9' } })
    scriptFakeStatuses(['failed'])
    expect(await pollReminder(sys, h1.id, { finalAttempt: false })).toBe('failed')
    expect(await row(h1.id)).toMatchObject({ status: 'FAILED_PROVIDER' })
  })

  it('reminders.reconcile: ACCEPTED de más de 24 h se vuelve a consultar', async () => {
    const { byKey } = await setup()
    const created = await byKey('appointment.created')
    await prisma.outboundMessage.update({
      where: { id: created.id },
      data: { status: 'ACCEPTED', providerMessageId: 'p-old', acceptedAt: new Date(Date.now() - 30 * 3_600_000) },
    })
    scriptFakeStatuses(['sent'])
    expect(await reconcileReminders(sys)).toEqual({ checked: 1 })
    expect(await row(created.id)).toMatchObject({ status: 'SENT' })
  })
})
```

Run: `pnpm vitest run --project db tests/db/reminders-stale.test.ts`
Expected: FAIL — no existen `poll-reminder` ni `retry-message`.

- [ ] **Step 2: Esquemas de mensajes y plantillas**

Crea `src/modules/notifications/schemas.ts`:

```ts
import { z } from 'zod'
import { idempotencyKeySchema } from '@/modules/scheduling/schemas'
import { TEMPLATE_KEYS } from './domain/templates'

export const retryMessageSchema = z.object({ idempotencyKey: idempotencyKeySchema })
export type RetryMessageInput = z.input<typeof retryMessageSchema>

/** §8.1: conciliar un incierto. "Confirmar enviado" pide una nota como evidencia. */
export const reconcileMessageSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    action: z.enum(['confirmSent', 'resendAsNew']),
    note: z.string().trim().max(500, 'La nota no puede pasar de 500 caracteres').optional(),
  })
  .refine((v) => v.action !== 'confirmSent' || (v.note?.length ?? 0) >= 3, {
    message: 'Escribe cómo confirmaste el envío (mínimo 3 caracteres)',
    path: ['note'],
  })
export type ReconcileMessageInput = z.input<typeof reconcileMessageSchema>

export const updateMessageTemplateSchema = z.object({
  key: z.enum(TEMPLATE_KEYS),
  body: z.string().trim().min(1, 'Escribe el texto del aviso').max(1000, 'El aviso no puede pasar de 1000 caracteres'),
  recipients: z.enum(['STAFF', 'CUSTOMER', 'BOTH']),
  enabled: z.boolean(),
})
export type UpdateMessageTemplateInput = z.input<typeof updateMessageTemplateSchema>
```

- [ ] **Step 3: Estado y conciliación diaria**

Crea `src/usecases/poll-reminder.ts`:

```ts
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { getWhatsAppProvider } from '@/modules/notifications/providers'

const DAY_MS = 24 * 3_600_000

/** §8.3 `reminders.status`: `sent` → SENT; `failed` → FAILED_PROVIDER; otro → reintenta hasta agotar. */
export async function pollReminder(
  ctx: Ctx,
  messageId: string,
  opts: { finalAttempt: boolean },
): Promise<'sent' | 'failed' | 'retry' | 'skipped' | 'done'> {
  authorize(ctx, 'system.pollMessage')
  const msg = await prisma.outboundMessage.findUnique({
    where: { id: messageId },
    select: { status: true, providerMessageId: true },
  })
  if (!msg || msg.status !== 'ACCEPTED' || !msg.providerMessageId) return 'skipped'
  const status = await getWhatsAppProvider().getStatus(msg.providerMessageId)
  if (status === 'sent') {
    await prisma.outboundMessage.updateMany({
      where: { id: messageId, status: 'ACCEPTED' },
      data: { status: 'SENT', sentAt: new Date() },
    })
    return 'sent'
  }
  if (status === 'failed') {
    await prisma.outboundMessage.updateMany({
      where: { id: messageId, status: 'ACCEPTED' },
      data: { status: 'FAILED_PROVIDER', lastErrorKind: 'PROVIDER_FAILED' },
    })
    return 'failed'
  }
  // Al agotar las consultas queda el último estado (ACCEPTED); el cron diario lo vuelve a mirar.
  return opts.finalAttempt ? 'done' : 'retry'
}

/** §8.3 `reminders.reconcile` (cron diario): `ACCEPTED` de más de 24 h. Con el módulo apagado no hace nada. */
export async function reconcileReminders(ctx: Ctx, now = new Date()): Promise<{ checked: number }> {
  authorize(ctx, 'system.pollMessage')
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 }, select: { enabledModules: true } })
  if (!parseEnabledModules(settings.enabledModules).notifications) return { checked: 0 }
  const stale = await prisma.outboundMessage.findMany({
    where: { status: 'ACCEPTED', acceptedAt: { lt: new Date(now.getTime() - DAY_MS) } },
    select: { id: true },
    take: 500,
  })
  for (const m of stale) await pollReminder(ctx, m.id, { finalAttempt: true })
  return { checked: stale.length }
}
```

- [ ] **Step 4: Reintento y conciliación manual**

Crea `src/usecases/retry-message.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertAppointmentScope } from '@/modules/appointments/access'
import {
  reconcileMessageSchema,
  retryMessageSchema,
  type ReconcileMessageInput,
  type RetryMessageInput,
} from '@/modules/notifications/schemas'
import { parseInput } from '@/modules/scheduling/schemas'
import { enqueueReminder } from './appointment-messages'
import { assertNotificationsOn } from './notifications-module'

const DAY_MS = 24 * 3_600_000

function notRetryable(): ConflictError {
  return new ConflictError('MESSAGE_NOT_RETRYABLE', 'Este aviso no se puede reintentar.')
}

async function lockMessage(tx: Tx, ctx: Ctx, messageId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM outbound_messages WHERE id = ${messageId} FOR UPDATE`
  if (rows.length === 0) throw new NotFoundError('Aviso')
  const msg = await tx.outboundMessage.findUniqueOrThrow({
    where: { id: messageId },
    include: { appointment: { select: { id: true, venueId: true, sellerId: true, status: true, scheduleVersion: true } } },
  })
  await assertAppointmentScope(tx, ctx, msg.appointment)
  return msg
}

/** Solo tiene sentido reenviar el aviso de una cita vigente y de su versión actual. */
function assertStillRelevant(msg: { scheduleVersion: number; appointment: { status: string; scheduleVersion: number } }) {
  if (msg.appointment.status !== 'SCHEDULED' || msg.appointment.scheduleVersion !== msg.scheduleVersion) {
    throw notRetryable()
  }
}

/** §8.1: FAILED/FAILED_PROVIDER → clave nueva; UNCERTAIN dentro de 24 h → misma clave. P/A, auditado. */
export async function retryMessage(
  ctx: Ctx,
  messageId: string,
  raw: RetryMessageInput,
): Promise<{ messageId: string }> {
  authorize(ctx, 'message.manage')
  const input = parseInput(retryMessageSchema, raw)
  await assertNotificationsOn()
  return withTx(async (tx) => {
    const msg = await lockMessage(tx, ctx, messageId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'message.retry',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { messageId },
      },
      async () => {
        assertStillRelevant(msg)
        const failed = msg.status === 'FAILED' || msg.status === 'FAILED_PROVIDER'
        const uncertainInWindow =
          msg.status === 'UNCERTAIN' &&
          msg.firstAttemptAt !== null &&
          Date.now() - msg.firstAttemptAt.getTime() < DAY_MS
        if (!failed && !uncertainInWindow) throw notRetryable()
        const updated = await tx.outboundMessage.update({
          where: { id: msg.id },
          data: failed
            ? {
                status: 'PENDING',
                providerIdempotencyKey: randomUUID(),
                attempts: 0,
                firstAttemptAt: null,
                lastErrorKind: null,
                lastErrorDetail: null,
                providerMessageId: null,
              }
            : { status: 'PENDING' },
        })
        await enqueueReminder(tx, updated, { manual: true })
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'message.retry',
          entity: 'OutboundMessage',
          entityId: msg.id,
          before: { status: msg.status },
          after: { status: 'PENDING', newKey: failed },
        })
        return { messageId: msg.id }
      },
    )
    return data
  })
}

/** §8.1: conciliar un `UNCERTAIN` — "confirmar enviado" (con nota) o "reenviar como nuevo". */
export async function reconcileMessage(
  ctx: Ctx,
  messageId: string,
  raw: ReconcileMessageInput,
): Promise<{ messageId: string }> {
  authorize(ctx, 'message.manage')
  const input = parseInput(reconcileMessageSchema, raw)
  await assertNotificationsOn()
  return withTx(async (tx) => {
    const msg = await lockMessage(tx, ctx, messageId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'message.reconcile',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { messageId, action: input.action, note: input.note ?? null },
      },
      async () => {
        if (msg.status !== 'UNCERTAIN') throw notRetryable()
        if (input.action === 'confirmSent') {
          await tx.outboundMessage.update({
            where: { id: msg.id },
            data: { status: 'SENT', sentAt: new Date(), reconcileNote: input.note ?? null },
          })
        } else {
          assertStillRelevant(msg)
          const updated = await tx.outboundMessage.update({
            where: { id: msg.id },
            data: {
              status: 'PENDING',
              providerIdempotencyKey: randomUUID(),
              attempts: 0,
              firstAttemptAt: null,
              lastErrorKind: null,
              lastErrorDetail: null,
            },
          })
          await enqueueReminder(tx, updated, { manual: true })
        }
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'message.reconcile',
          entity: 'OutboundMessage',
          entityId: msg.id,
          before: { status: 'UNCERTAIN' },
          after: { action: input.action },
          ...(input.note ? { reason: input.note } : {}),
        })
        return { messageId: msg.id }
      },
    )
    return data
  })
}
```

- [ ] **Step 5: Handlers de estado y conciliación**

Añade a `src/jobs/handlers/reminders.ts` (importa `pollReminder`, `reconcileReminders` de `@/usecases/poll-reminder` y `REMINDERS_STATUS_RETRY_LIMIT` de `../queues`):

```ts
export async function runRemindersStatus(
  jobs: readonly { data: { messageId: string }; retryCount: number }[],
): Promise<void> {
  const ctx = systemCtx(REMINDER_ACTOR)
  for (const job of jobs) {
    const outcome = await pollReminder(ctx, job.data.messageId, {
      finalAttempt: job.retryCount >= REMINDERS_STATUS_RETRY_LIMIT,
    })
    if (outcome === 'retry') throw new Error(`reminders.status ${job.data.messageId}: retry`)
  }
}

export async function runRemindersReconcile(): Promise<void> {
  await reconcileReminders(systemCtx(REMINDER_ACTOR))
}
```

En `src/jobs/worker.ts`, importa los dos y añade junto al `work` de `remindersSend`:

```ts
  await boss.work<{ messageId: string }>(QUEUES.remindersStatus, async (jobs) => {
    await runRemindersStatus(jobs)
  })
  // 09:30 UTC: madrugada en México todo el año.
  await boss.schedule(QUEUES.remindersReconcile, '30 9 * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.remindersReconcile, async () => {
    await runRemindersReconcile()
  })
```

Si `tests/db/worker-schedules.test.ts` compara la lista exacta de crons programados, añade `reminders.reconcile` a lo esperado y anótalo en el informe.

- [ ] **Step 6: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/reminders-stale.test.ts tests/db/reminders-send.test.ts tests/db/worker-schedules.test.ts`
Expected: PASS.

- [ ] **Step 7: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/notifications/schemas.ts src/usecases src/jobs tests/db/reminders-stale.test.ts
git commit -m "feat(notifications): estado del proveedor, conciliación diaria y acciones manuales (CA-19)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Consultas con alcance de citas y mensajes (CA-1)

**Req/CA:** §4.2 (citas sin salón), §4.3, D-20 (fuera de alcance no se revela nada), CA-1, decisión 3.

**Files:**
- Create: `src/modules/appointments/queries.ts`, `src/modules/notifications/queries.ts`
- Test: `tests/db/appointments-queries.test.ts`

**Interfaces:**
- Consumes: `appointmentScopeWhere`, `assertAppointmentAccess`, `assertAppointmentScope` (Task 4).
- Produces:
  - `type AppointmentListRow = { id: string; startsAt: Date; durationMin: number; timeZone: string; kind: 'VISIT' | 'CALL'; status: AppointmentStatus; customer: { id: string; name: string; phone: string }; venue: { id: string; name: string } | null; seller: { id: string; name: string; phone: string | null } }`.
  - `appointmentsQueries.listRange(ctx, p: { from: Date; to: Date; sellerId?: string; venueId?: string }): Promise<AppointmentListRow[]>`; `upcoming(ctx, now: Date, take?: number)`; `forCustomer(ctx, customerId)`; `getForView(ctx, id)` (fila con `customer`, `venue`, `seller`, más `notes`, `interestDate`, `scheduleVersion`, `overlapOverrideReason`, `cancelReason`); `sellerOptions(ctx, venueId: string | null): Promise<{ id: string; name: string; hasPhone: boolean }[]>`.
  - `type MessageTab = 'pendientes' | 'aceptados' | 'enviados' | 'fallidos' | 'inciertos' | 'cancelados'`; `MESSAGE_TABS`; `notificationsQueries.list(ctx, tab: MessageTab)`; `forAppointment(ctx, appointmentId)`; `templates(ctx)`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/appointments-queries.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { notificationsQueries } from '@/modules/notifications/queries'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'
import { assign, key, localIn, scheduleIn, seedCustomer, setNotifications } from '../helpers/appointments-seed'
import { adminOf, owner, resetScheduling, seedVenue, sellerOf } from '../helpers/scheduling-seed'

const window = () => ({ from: new Date(Date.now() - 3_600_000), to: new Date(Date.now() + 7 * 86_400_000) })

async function setup() {
  const a = await seedVenue({ name: 'Salón A' })
  const b = await seedVenue({ name: 'Salón B' })
  await assign('u-seller', a.id)
  await assign('u-admin', a.id)
  const customer = await seedCustomer()
  const sellerA = await scheduleIn(sellerOf(a.id), { customerId: customer.id, minutes: 120, venueId: a.id })
  const adminA = await scheduleIn(adminOf(a.id), { customerId: customer.id, minutes: 240, venueId: a.id })
  const noVenue = await scheduleIn(sellerOf(a.id), { customerId: customer.id, minutes: 360 })
  const inB = await scheduleIn(owner, { customerId: customer.id, minutes: 480, venueId: b.id })
  return { a, b, customer, sellerA, adminA, noVenue, inB }
}

describe('alcance de citas y mensajes (§4.2, CA-1)', () => {
  beforeEach(resetScheduling)

  it('V ve solo las suyas; A las de su salón y las sin salón de vendedores afines; P todas', async () => {
    const s = await setup()
    const ids = async (ctx: Parameters<typeof appointmentsQueries.listRange>[0]) =>
      (await appointmentsQueries.listRange(ctx, window())).map((r) => r.id).sort()
    expect(await ids(sellerOf(s.a.id))).toEqual([s.sellerA.appointmentId, s.noVenue.appointmentId].sort())
    expect(await ids(adminOf(s.a.id))).toEqual(
      [s.sellerA.appointmentId, s.adminA.appointmentId, s.noVenue.appointmentId].sort(),
    )
    expect(await ids(adminOf(s.b.id))).toEqual([s.inB.appointmentId])
    expect(await ids(owner)).toHaveLength(4)
  })

  it('detalle: V no abre la de otro; A de otro salón no abre la sin salón', async () => {
    const s = await setup()
    await expect(appointmentsQueries.getForView(sellerOf(s.a.id), s.adminA.appointmentId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(appointmentsQueries.getForView(adminOf(s.b.id), s.noVenue.appointmentId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    const view = await appointmentsQueries.getForView(adminOf(s.a.id), s.noVenue.appointmentId)
    expect(view.customer.id).toBe(s.customer.id)
  })

  it('próximas citas y citas del cliente respetan el mismo alcance', async () => {
    const s = await setup()
    expect((await appointmentsQueries.upcoming(sellerOf(s.a.id), new Date())).map((r) => r.id)).toEqual([
      s.sellerA.appointmentId,
      s.noVenue.appointmentId,
    ])
    expect(await appointmentsQueries.forCustomer(adminOf(s.b.id), s.customer.id)).toHaveLength(1)
  })

  it('mensajes: solo P/A, con el alcance de la cita; pestañas por estado', async () => {
    const s = await setup()
    await rescheduleAppointment(sellerOf(s.a.id), s.sellerA.appointmentId, { idempotencyKey: key(), ...localIn(130) })
    await expect(notificationsQueries.list(sellerOf(s.a.id), 'pendientes')).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const cancelled = await notificationsQueries.list(adminOf(s.a.id), 'cancelados')
    expect(cancelled.every((m) => m.appointment.id === s.sellerA.appointmentId)).toBe(true)
    expect(cancelled.length).toBe(4)
    const pendingB = await notificationsQueries.list(adminOf(s.b.id), 'pendientes')
    expect(pendingB.every((m) => m.appointment.id === s.inB.appointmentId)).toBe(true)
    await setNotifications(false)
    await expect(notificationsQueries.list(owner, 'pendientes')).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('opciones de vendedor: P/A, del salón o afines si no hay salón, con aviso de teléfono', async () => {
    const s = await setup()
    await expect(appointmentsQueries.sellerOptions(sellerOf(s.a.id), s.a.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const options = await appointmentsQueries.sellerOptions(adminOf(s.a.id), s.a.id)
    expect(options.map((o) => o.id).sort()).toEqual(['u-admin', 'u-owner', 'u-seller'])
    expect(options.every((o) => o.hasPhone === false)).toBe(true)
  })
})
```

Run: `pnpm vitest run --project db tests/db/appointments-queries.test.ts`
Expected: FAIL — no existen las consultas.

- [ ] **Step 2: Consultas de citas**

Crea `src/modules/appointments/queries.ts`:

```ts
import { authorize, can, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { appointmentScopeWhere, assertAppointmentAccess } from './access'

const listSelect = {
  id: true,
  startsAt: true,
  durationMin: true,
  timeZone: true,
  kind: true,
  status: true,
  customer: { select: { id: true, name: true, phone: true } },
  venue: { select: { id: true, name: true } },
  seller: { select: { id: true, name: true, phone: true } },
} as const

export const appointmentsQueries = {
  /** §7.2 Citas: lista de día o semana en el alcance (§4.2). */
  listRange(ctx: Ctx, p: { from: Date; to: Date; sellerId?: string; venueId?: string }) {
    authorize(ctx, 'appointment.write')
    return prisma.appointment.findMany({
      where: {
        AND: [
          appointmentScopeWhere(ctx),
          { startsAt: { gte: p.from, lt: p.to } },
          p.sellerId ? { sellerId: p.sellerId } : {},
          p.venueId ? { venueId: p.venueId } : {},
        ],
      },
      orderBy: { startsAt: 'asc' },
      select: listSelect,
    })
  },

  /** Inicio: las 5 siguientes programadas. */
  upcoming(ctx: Ctx, now: Date, take = 5) {
    authorize(ctx, 'appointment.write')
    return prisma.appointment.findMany({
      where: { AND: [appointmentScopeWhere(ctx), { status: 'SCHEDULED', startsAt: { gte: now } }] },
      orderBy: { startsAt: 'asc' },
      take,
      select: listSelect,
    })
  },

  /** Ficha de cliente: sus citas en alcance, la más reciente primero. */
  forCustomer(ctx: Ctx, customerId: string) {
    authorize(ctx, 'appointment.write')
    return prisma.appointment.findMany({
      where: { AND: [appointmentScopeWhere(ctx), { customerId }] },
      orderBy: { startsAt: 'desc' },
      take: 50,
      select: listSelect,
    })
  },

  async getForView(ctx: Ctx, id: string) {
    const appt = await prisma.appointment.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        venue: { select: { id: true, name: true } },
        seller: { select: { id: true, name: true, phone: true } },
      },
    })
    if (!appt) throw new NotFoundError('Cita')
    await assertAppointmentAccess(prisma, ctx, appt)
    return appt
  },

  /** P/A: quién puede atender la cita (del salón, o afín al actor si no hay salón). */
  async sellerOptions(ctx: Ctx, venueId: string | null) {
    authorize(ctx, 'appointment.manage', venueId ?? undefined)
    if (ctx.venueIds !== 'ALL' && ctx.venueIds.length === 0) throw new ForbiddenError()
    const venueFilter = venueId
      ? { venueAssignments: { some: { venueId } } }
      : ctx.venueIds === 'ALL'
        ? {}
        : { venueAssignments: { some: { venueId: { in: ctx.venueIds } } } }
    const users = await prisma.user.findMany({
      where: { archivedAt: null, OR: [{ role: 'OWNER' }, venueFilter] },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
    })
    return users.map((u) => ({ id: u.id, name: u.name, hasPhone: Boolean(u.phone) }))
  },

  /** El actor puede gestionar citas de otros (para mostrar filtros y acciones). */
  canManage(ctx: Ctx): boolean {
    return can(ctx, 'appointment.manage')
  },
}

export type AppointmentListRow = Awaited<ReturnType<typeof appointmentsQueries.listRange>>[number]
```

Si `appointmentsQueries.sellerOptions` con `venueFilter = {}` y P devuelve usuarios sin asignación, está bien: P ve a todo el equipo.

- [ ] **Step 3: Consultas de mensajes**

Crea `src/modules/notifications/queries.ts`:

```ts
import type { Prisma } from '@/generated/prisma/client'
import type { MessageStatus } from '@/generated/prisma/enums'
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { appointmentScopeWhere, assertAppointmentScope } from '@/modules/appointments/access'
import { parseEnabledModules } from '@/modules/appearance/schemas'

export const MESSAGE_TABS = ['pendientes', 'aceptados', 'enviados', 'fallidos', 'inciertos', 'cancelados'] as const
export type MessageTab = (typeof MESSAGE_TABS)[number]

const TAB_STATUSES: Record<MessageTab, MessageStatus[]> = {
  pendientes: ['PENDING', 'SENDING'],
  aceptados: ['ACCEPTED'],
  enviados: ['SENT'],
  fallidos: ['FAILED', 'FAILED_PROVIDER'],
  inciertos: ['UNCERTAIN'],
  cancelados: ['CANCELLED'],
}

const messageSelect = {
  id: true,
  templateKey: true,
  recipientRole: true,
  scheduleVersion: true,
  scheduledFor: true,
  status: true,
  recipientPhone: true,
  renderedBody: true,
  attempts: true,
  firstAttemptAt: true,
  lastErrorKind: true,
  lastErrorDetail: true,
  cancelReason: true,
  staleAt: true,
  staleReason: true,
  sentAt: true,
  reconcileNote: true,
  appointment: {
    select: {
      id: true,
      startsAt: true,
      timeZone: true,
      status: true,
      scheduleVersion: true,
      customer: { select: { name: true, phone: true } },
      seller: { select: { name: true, phone: true } },
    },
  },
} as const

/** D-24: con el módulo apagado la pantalla no existe. Sin importar `appearance/service` (frontera de módulo). */
async function assertOn(): Promise<void> {
  const row = await prisma.settings.findUniqueOrThrow({ where: { id: 1 }, select: { enabledModules: true } })
  if (!parseEnabledModules(row.enabledModules).notifications) throw new ForbiddenError('Módulo apagado')
}

export const notificationsQueries = {
  /** §7.2 Mensajes (P/A, módulo encendido), con el alcance de la cita. */
  async list(ctx: Ctx, tab: MessageTab) {
    authorize(ctx, 'message.manage')
    await assertOn()
    const where: Prisma.OutboundMessageWhereInput = {
      status: { in: TAB_STATUSES[tab] },
      appointment: appointmentScopeWhere(ctx),
    }
    return prisma.outboundMessage.findMany({
      where,
      orderBy: { scheduledFor: tab === 'pendientes' ? 'asc' : 'desc' },
      take: 200,
      select: messageSelect,
    })
  },

  async forAppointment(ctx: Ctx, appointmentId: string) {
    authorize(ctx, 'message.manage')
    await assertOn()
    const appt = await prisma.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      select: { venueId: true, sellerId: true },
    })
    await assertAppointmentScope(prisma, ctx, appt)
    return prisma.outboundMessage.findMany({
      where: { appointmentId },
      orderBy: [{ scheduleVersion: 'desc' }, { scheduledFor: 'asc' }],
      select: messageSelect,
    })
  },

  async templates(ctx: Ctx) {
    authorize(ctx, 'template.manage')
    await assertOn()
    return prisma.messageTemplate.findMany({ orderBy: { key: 'asc' } })
  },
}

export type MessageRow = Awaited<ReturnType<typeof notificationsQueries.list>>[number]
```

`appointmentScopeWhere(ctx)` para P/A devuelve el filtro sin restricción de vendedor (tienen `appointment.manage`), que es lo que pide la pantalla.

- [ ] **Step 4: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/appointments-queries.test.ts`
Expected: PASS.

- [ ] **Step 5: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/appointments/queries.ts src/modules/notifications/queries.ts tests/db/appointments-queries.test.ts
git commit -m "feat(appointments): consultas con alcance de citas y mensajes (CA-1)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: "Más", lista de Citas y alta de cita

**Req/CA:** §7.2 (navegación "Más", Citas, alta con aviso de solapamiento), D-07, D-24, D-25, decisiones 12 y 17.

**Files:**
- Modify: `src/components/shell/app-shell.tsx`, `src/modules/appointments/queries.ts`
- Create: `src/app/(app)/mas/page.tsx`, `src/app/(app)/citas/{page.tsx,actions.ts,appointment-form.tsx}`, `src/app/(app)/citas/nueva/page.tsx`
- Test: `tests/unit/app-shell.test.ts` (sin cambios de comportamiento) y `pnpm build`; el recorrido lo cubre la Task 13.

**Interfaces:**
- Consumes: `scheduleAppointment` (Task 4); `appointmentsQueries.{listRange, sellerOptions, canManage}` (Task 8); `KIND_LABEL`, `STATUS_LABEL` (Task 2); `useSubmit`, `FormError` (`@/app/(app)/eventos/[id]/scheduling-actions`); `fieldClass`, `primaryButton` (`@/app/(app)/eventos/[id]/form-styles`); `usePhoneMatches` (`@/app/(app)/use-phone-matches`); `DuplicateMatches` (`@/app/(app)/duplicate-matches`); `formError` (`@/app/(app)/form-error`).
- Produces:
  - `appointmentsQueries.actorHasPhone(ctx): Promise<boolean>`.
  - `scheduleAppointmentAction(fd: FormData): Promise<Result<{ appointmentId: string }>>` y `revalidateAppointments(appointmentId?: string)` en `src/app/(app)/citas/actions.ts`.
  - `AppointmentForm` con campos etiquetados `Nombre`, `Teléfono`, `Tipo`, `Fecha`, `Hora`, `Duración (minutos)`, `Salón`, `Vendedor`, `Fecha de interés`, `Notas`, `Motivo para encimar`; botones `Agendar cita` / `Agendar de todos modos` (la Task 13 usa estos textos).

- [ ] **Step 1: Leer la guía de Next.js**

Lee en `node_modules/next/dist/docs/01-app/` las guías de Server Actions/formularios, `searchParams` en páginas y `useRouter` del cliente. Sigue los archivos vecinos (`src/app/(app)/clientes/page.tsx`, `src/app/(app)/eventos/[id]/actions.ts`).

- [ ] **Step 2: Habilitar "Más"**

En `src/components/shell/app-shell.tsx`, cambia el elemento `mas` de `NAV` a `{ id: 'mas', href: '/mas', label: 'Más', icon: Menu, disabled: false }` y el comentario de arriba a: `// Cobros llega en V6: deshabilitado. "Más" (V5) agrupa Citas, Mensajes y Configuración.`

Crea `src/app/(app)/mas/page.tsx`:

```tsx
import Link from 'next/link'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'

export const instant = false

export default async function MasPage() {
  const ctx = await requireCtx()
  const [company, venueList, modules] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    appearanceQueries.getModules(ctx),
  ])
  const links = [
    { href: '/citas', label: 'Citas', hint: 'Visitas y llamadas con clientes' },
    ...(modules.notifications && can(ctx, 'message.manage')
      ? [{ href: '/mensajes', label: 'Mensajes', hint: 'Avisos de WhatsApp: pendientes, enviados y fallidos' }]
      : []),
    ...(can(ctx, 'settings.manage')
      ? [{ href: '/configuracion/empresa', label: 'Configuración', hint: 'Empresa, apariencia, salones, equipo y plantillas' }]
      : []),
  ]
  return (
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="mas"
      venueSelectAction="/mas"
    >
      <h1 className="mb-4 text-xl font-semibold">Más</h1>
      <ul>
        {links.map((l) => (
          <li key={l.href} className="border-t border-border">
            <Link href={l.href} className="block min-h-11 py-3">
              <span className="block font-semibold">{l.label}</span>
              <span className="block text-sm text-muted-foreground">{l.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </AppShell>
  )
}
```

- [ ] **Step 3: Teléfono propio en las consultas**

Añade a `appointmentsQueries` en `src/modules/appointments/queries.ts` (importa `ForbiddenError` si no está):

```ts
  /** Aviso del alta: "No recibirá avisos por WhatsApp" si el vendedor no tiene teléfono. */
  async actorHasPhone(ctx: Ctx): Promise<boolean> {
    authorize(ctx, 'appointment.write')
    if (ctx.actor.kind !== 'user') throw new ForbiddenError()
    const me = await prisma.user.findUnique({ where: { id: ctx.actor.id }, select: { phone: true } })
    return Boolean(me?.phone)
  },
```

- [ ] **Step 4: Acción de alta**

Crea `src/app/(app)/citas/actions.ts`:

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { scheduleAppointment } from '@/usecases/schedule-appointment'
import { formError } from '../form-error'

/** Texto recortado o `undefined` si el campo viene vacío. */
export async function optional(fd: FormData, name: string): Promise<string | undefined> {
  const v = String(fd.get(name) ?? '').trim()
  return v ? v : undefined
}

export async function revalidateAppointments(appointmentId?: string): Promise<void> {
  revalidatePath('/citas')
  revalidatePath('/inicio')
  revalidatePath('/mensajes')
  revalidatePath('/clientes/[id]', 'page')
  if (appointmentId) revalidatePath(`/citas/${appointmentId}`)
}

export async function scheduleAppointmentAction(
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const customerId = await optional(fd, 'customerId')
    const sellerId = await optional(fd, 'sellerId')
    const venueId = await optional(fd, 'venueId')
    const duration = await optional(fd, 'durationMin')
    const interestDate = await optional(fd, 'interestDate')
    const notes = await optional(fd, 'notes')
    const overlapOverrideReason = await optional(fd, 'overlapOverrideReason')
    const result = await scheduleAppointment(ctx, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      ...(customerId
        ? { customerId }
        : {
            newCustomer: {
              name: String(fd.get('customerName') ?? ''),
              phone: String(fd.get('customerPhone') ?? ''),
            },
          }),
      kind: fd.get('kind') === 'CALL' ? 'CALL' : 'VISIT',
      date: String(fd.get('date') ?? ''),
      time: String(fd.get('time') ?? ''),
      ...(sellerId ? { sellerId } : {}),
      ...(venueId ? { venueId } : {}),
      ...(duration ? { durationMin: Number(duration) } : {}),
      ...(interestDate ? { interestDate } : {}),
      ...(notes ? { notes } : {}),
      ...(overlapOverrideReason ? { overlapOverrideReason } : {}),
    })
    await revalidateAppointments(result.appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

(En un archivo `'use server'` todas las exportaciones deben ser funciones `async`; por eso `optional` y `revalidateAppointments` lo son.)

- [ ] **Step 5: Formulario de alta**

Crea `src/app/(app)/citas/appointment-form.tsx`:

```tsx
'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { DuplicateMatches } from '../duplicate-matches'
import { fieldClass, primaryButton } from '../eventos/[id]/form-styles'
import { FormError, useSubmit } from '../eventos/[id]/scheduling-actions'
import { usePhoneMatches } from '../use-phone-matches'
import { scheduleAppointmentAction } from './actions'

type Option = { id: string; name: string }

export function AppointmentForm(props: {
  customer: { id: string; name: string; phone: string } | null
  venues: Option[]
  sellers: (Option & { hasPhone: boolean })[] | null
  selfId: string
  selfHasPhone: boolean
  defaultDate: string
  defaultDurationMin: number
}) {
  const router = useRouter()
  const canManage = props.sellers !== null
  const [customer, setCustomer] = useState(props.customer)
  const [phone, setPhone] = useState('')
  const [sellerId, setSellerId] = useState(props.selfId)
  const [overlap, setOverlap] = useState(false)
  const { matches } = usePhoneMatches(customer ? '' : phone)
  const { onSubmit, pending, error } = useSubmit(
    async (fd) => {
      const r = await scheduleAppointmentAction(fd)
      if (r.ok) router.push(`/citas/${r.data.appointmentId}`)
      else setOverlap(r.error.code === 'APPOINTMENT_OVERLAP')
      return r
    },
    { idempotent: true },
  )
  const sellerHasPhone = canManage
    ? (props.sellers!.find((s) => s.id === sellerId)?.hasPhone ?? false)
    : props.selfHasPhone

  return (
    <form onSubmit={onSubmit} className="grid max-w-xl gap-3">
      {customer ? (
        <div className="grid gap-1">
          <input type="hidden" name="customerId" value={customer.id} />
          <p className="font-semibold" style={{ overflowWrap: 'anywhere' }}>
            Cliente: {customer.name}
          </p>
          <p className="text-sm text-muted-foreground">{customer.phone}</p>
          {props.customer ? null : (
            <button type="button" className="min-h-11 w-fit px-2 underline" onClick={() => setCustomer(null)}>
              Elegir otro cliente
            </button>
          )}
        </div>
      ) : (
        <fieldset className="grid gap-2">
          <legend className="font-semibold">Cliente</legend>
          <label className="grid gap-1">
            <span>Nombre</span>
            <input name="customerName" required minLength={2} maxLength={120} className={fieldClass} />
          </label>
          <label className="grid gap-1">
            <span>Teléfono</span>
            <input
              name="customerPhone"
              required
              inputMode="numeric"
              pattern="\d{10}"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className={fieldClass}
            />
          </label>
          {matches.length > 0 ? (
            <DuplicateMatches
              matches={matches}
              live
              renderAction={(m) => (
                <button
                  type="button"
                  className="min-h-11 border border-border px-3"
                  onClick={() => setCustomer({ id: m.id, name: m.name, phone: m.phone })}
                >
                  Usar este cliente
                </button>
              )}
            />
          ) : null}
        </fieldset>
      )}

      <label className="grid gap-1">
        <span>Tipo</span>
        <select name="kind" defaultValue="VISIT" className={fieldClass}>
          <option value="VISIT">Visita</option>
          <option value="CALL">Llamada</option>
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span>Fecha</span>
          <input type="date" name="date" required defaultValue={props.defaultDate} className={fieldClass} />
        </label>
        <label className="grid gap-1">
          <span>Hora</span>
          <input type="time" name="time" required className={fieldClass} />
        </label>
        <label className="grid gap-1">
          <span>Duración (minutos)</span>
          <input
            type="number"
            name="durationMin"
            min={15}
            max={480}
            step={5}
            defaultValue={props.defaultDurationMin}
            className={fieldClass}
          />
        </label>
      </div>
      <label className="grid gap-1">
        <span>Salón</span>
        <select name="venueId" defaultValue="" className={fieldClass}>
          <option value="">Sin salón</option>
          {props.venues.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </label>
      {canManage ? (
        <label className="grid gap-1">
          <span>Vendedor</span>
          <select
            name="sellerId"
            value={sellerId}
            onChange={(e) => setSellerId(e.target.value)}
            className={fieldClass}
          >
            {props.sellers!.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {sellerHasPhone ? null : (
        <p className="text-sm" role="status">
          No recibirá avisos por WhatsApp: el vendedor no tiene teléfono registrado.
        </p>
      )}
      <label className="grid gap-1">
        <span>Fecha de interés</span>
        <input type="date" name="interestDate" className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Notas</span>
        <textarea name="notes" maxLength={2000} rows={3} className={`${fieldClass} py-2`} />
      </label>

      <FormError message={error} />
      {overlap && canManage ? (
        <label className="grid gap-1">
          <span>Motivo para encimar</span>
          <input name="overlapOverrideReason" required minLength={3} maxLength={500} className={fieldClass} />
        </label>
      ) : null}
      {overlap && !canManage ? (
        <p className="text-sm">Elige otra hora: el vendedor ya tiene una cita en ese horario.</p>
      ) : null}
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Agendando…' : overlap && canManage ? 'Agendar de todos modos' : 'Agendar cita'}
      </button>
    </form>
  )
}
```

- [ ] **Step 6: Páginas de lista y alta**

Crea `src/app/(app)/citas/page.tsx`:

```tsx
import Link from 'next/link'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { formatLongDate, mondayOffset } from '@/lib/calendar-format'
import { addLocalDays, instantToLocal, isValidLocalDate, startOfLocalDay, type LocalDate } from '@/lib/time'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { fieldClass, primaryButton } from '../eventos/[id]/form-styles'

export const instant = false

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

export default async function CitasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const q = await searchParams
  const ctx = await requireCtx()
  const [company, venueList] = await Promise.all([settingsQueries.getCompany(), venuesQueries.listForCtx(ctx)])
  const tz = company.timeZone
  const today = instantToLocal(new Date(), tz).date
  const fecha = isValidLocalDate(one(q.fecha)) ? (one(q.fecha) as LocalDate) : today
  const vista = one(q.vista) === 'dia' ? 'dia' : 'semana'
  const start = vista === 'dia' ? fecha : addLocalDays(fecha, -mondayOffset(fecha))
  const days = vista === 'dia' ? 1 : 7
  const salon = venueList.some((v) => v.id === one(q.salon)) ? one(q.salon) : ''
  const manage = appointmentsQueries.canManage(ctx)
  const vendedor = manage ? one(q.vendedor) : ''
  const [rows, sellers] = await Promise.all([
    appointmentsQueries.listRange(ctx, {
      from: startOfLocalDay(start, tz),
      to: startOfLocalDay(addLocalDays(start, days), tz),
      ...(vendedor ? { sellerId: vendedor } : {}),
      ...(salon ? { venueId: salon } : {}),
    }),
    manage ? appointmentsQueries.sellerOptions(ctx, null) : Promise.resolve([]),
  ])
  const dayList = Array.from({ length: days }, (_, i) => addLocalDays(start, i))
  const href = (p: Record<string, string>) => {
    const params = new URLSearchParams({ vista, fecha, ...(salon ? { salon } : {}), ...(vendedor ? { vendedor } : {}), ...p })
    return `/citas?${params.toString()}`
  }

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue={salon || 'todos'}
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="mas"
      venueSelectAction="/citas"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Citas</h1>
        <Link href="/citas/nueva" className={primaryButton}>
          Nueva cita
        </Link>
      </div>
      <nav aria-label="Periodo" className="mb-4 flex flex-wrap gap-2">
        <Link href={href({ vista: 'dia' })} aria-current={vista === 'dia' ? 'page' : undefined} className="inline-flex min-h-11 items-center border border-border px-3">
          Día
        </Link>
        <Link href={href({ vista: 'semana' })} aria-current={vista === 'semana' ? 'page' : undefined} className="inline-flex min-h-11 items-center border border-border px-3">
          Semana
        </Link>
        <Link href={href({ fecha: addLocalDays(start, -days) })} className="inline-flex min-h-11 items-center border border-border px-3">
          Anterior
        </Link>
        <Link href={href({ fecha: today })} className="inline-flex min-h-11 items-center border border-border px-3">
          Hoy
        </Link>
        <Link href={href({ fecha: addLocalDays(start, days) })} className="inline-flex min-h-11 items-center border border-border px-3">
          Siguiente
        </Link>
      </nav>
      {manage ? (
        <form action="/citas" method="get" className="mb-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="vista" value={vista} />
          <input type="hidden" name="fecha" value={fecha} />
          {salon ? <input type="hidden" name="salon" value={salon} /> : null}
          <label className="grid gap-1">
            <span>Vendedor</span>
            <select name="vendedor" defaultValue={vendedor} className={fieldClass}>
              <option value="">Todos</option>
              {sellers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="min-h-11 border border-border px-3">
            Filtrar
          </button>
        </form>
      ) : null}
      {rows.length === 0 ? (
        <p className="text-muted-foreground">
          Sin citas en estos días. <Link href="/citas/nueva" className="font-semibold underline">Agenda una</Link>.
        </p>
      ) : (
        dayList.map((day) => {
          const ofDay = rows.filter((r) => instantToLocal(r.startsAt, r.timeZone).date === day)
          if (ofDay.length === 0) return null
          return (
            <section key={day} className="mb-4" aria-labelledby={`dia-${day}`}>
              <h2 id={`dia-${day}`} className="text-sm font-semibold">
                {formatLongDate(day)}
              </h2>
              <ul>
                {ofDay.map((r) => (
                  <li key={r.id} className="border-t border-border">
                    <Link href={`/citas/${r.id}`} className="block min-h-11 py-3">
                      <span className="block font-semibold" style={{ overflowWrap: 'anywhere' }}>
                        {instantToLocal(r.startsAt, r.timeZone).time} · {r.customer.name}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {KIND_LABEL[r.kind]} · {r.venue?.name ?? 'Sin salón'} · {STATUS_LABEL[r.status]}
                        {manage ? ` · ${r.seller.name}` : ''}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })
      )}
    </AppShell>
  )
}
```

Crea `src/app/(app)/citas/nueva/page.tsx`:

```tsx
import Link from 'next/link'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { isAppError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { customersQueries } from '@/modules/customers/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { AppointmentForm } from '../appointment-form'

export const instant = false

export default async function NuevaCitaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const q = await searchParams
  const ctx = await requireCtx()
  const clienteId = typeof q.cliente === 'string' ? q.cliente : ''
  const manage = appointmentsQueries.canManage(ctx)
  const [company, settings, venueList, sellers, selfHasPhone, found] = await Promise.all([
    settingsQueries.getCompany(),
    settingsQueries.getSettings(ctx),
    venuesQueries.listForCtx(ctx),
    manage ? appointmentsQueries.sellerOptions(ctx, null) : Promise.resolve(null),
    appointmentsQueries.actorHasPhone(ctx),
    clienteId
      ? customersQueries.getWithEventsInScope(ctx, clienteId).catch((e: unknown) => {
          if (isAppError(e) && e.code === 'NOT_FOUND') return null
          throw e
        })
      : Promise.resolve(null),
  ])
  const customer = found ? { id: found.customer.id, name: found.customer.name, phone: found.customer.phone } : null
  return (
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="mas"
      venueSelectAction="/citas"
    >
      <Link href="/citas" className="mb-2 inline-flex min-h-11 items-center font-semibold text-primary-on-page">
        Volver
      </Link>
      <h1 className="mb-4 text-xl font-semibold">Nueva cita</h1>
      <AppointmentForm
        customer={customer}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        sellers={sellers}
        selfId={ctx.actor.kind === 'user' ? ctx.actor.id : ''}
        selfHasPhone={selfHasPhone}
        defaultDate={instantToLocal(new Date(), company.timeZone).date}
        defaultDurationMin={settings.appointmentDefaultDurationMin}
      />
    </AppShell>
  )
}
```

Nota para V: `sellerOptions` es solo P/A, así que V recibe `sellers = null` y el formulario no manda `sellerId` (el caso de uso usa al actor).

- [ ] **Step 7: Typecheck, lint, build y unitarias**

Run: `pnpm typecheck && pnpm lint && pnpm build && pnpm vitest run --project unit tests/unit/app-shell.test.ts tests/unit/no-brand-hex.test.ts`
Expected: exit 0 y PASS. Si `app-shell.test.ts` comprobaba que "Más" estaba deshabilitado, actualiza esa expectativa a habilitado y anótalo en el informe.

- [ ] **Step 8: Commit**

```bash
git add src/components/shell/app-shell.tsx src/modules/appointments/queries.ts "src/app/(app)/mas" "src/app/(app)/citas" tests/unit
git commit -m "feat(citas): menú Más, lista de citas y alta con aviso de solapamiento

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Detalle de cita, ficha de cliente e Inicio

**Req/CA:** §7.2 (Citas, Clientes → Citas, Inicio "próximas 5 citas"), §4.3, D-25, decisión 1.

**Files:**
- Modify: `src/app/(app)/citas/actions.ts`, `src/app/(app)/clientes/[id]/page.tsx`, `src/app/(app)/(v0)/inicio/page.tsx`
- Create: `src/app/(app)/citas/[id]/{page.tsx,appointment-actions.tsx}`, `src/app/(app)/mensajes/message-line.tsx`

**Interfaces:**
- Consumes: casos de uso de la Task 5; `appointmentsQueries.{getForView, forCustomer, upcoming, sellerOptions}` y `notificationsQueries.forAppointment` (Task 8); etiquetas de la Task 2.
- Produces:
  - Acciones: `updateAppointmentAction(id, fd)`, `rescheduleAppointmentAction(id, fd)`, `cancelAppointmentAction(id, fd)`, `changeAppointmentSellerAction(id, fd)`, `closeAppointmentAction(id, outcome: 'DONE' | 'NO_SHOW', fd)`, todas `Promise<Result<{ appointmentId: string }>>`.
  - `MessageLine({ message: MessageRow })` (componente de servidor reutilizable en Mensajes).
  - Textos que usa la Task 13: botones `Reprogramar`, `Guardar nueva hora`, `Cancelar cita`, `Sí, cancelar la cita`; etiquetas `Nueva fecha`, `Nueva hora`, `Motivo de la cancelación`; línea `Estado: <estado>`; `Encimada con permiso: <motivo>`; sección "Próximas citas" en Inicio.

- [ ] **Step 1: Acciones del detalle**

Añade a `src/app/(app)/citas/actions.ts` (importa los cinco casos de uso):

```ts
export async function updateAppointmentAction(
  appointmentId: string,
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await updateAppointment(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      kind: fd.get('kind') === 'CALL' ? 'CALL' : 'VISIT',
      venueId: (await optional(fd, 'venueId')) ?? null,
      interestDate: (await optional(fd, 'interestDate')) ?? null,
      notes: (await optional(fd, 'notes')) ?? null,
    })
    await revalidateAppointments(appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function rescheduleAppointmentAction(
  appointmentId: string,
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const duration = await optional(fd, 'durationMin')
    const override = await optional(fd, 'overlapOverrideReason')
    const result = await rescheduleAppointment(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      date: String(fd.get('date') ?? ''),
      time: String(fd.get('time') ?? ''),
      ...(duration ? { durationMin: Number(duration) } : {}),
      ...(override ? { overlapOverrideReason: override } : {}),
    })
    await revalidateAppointments(appointmentId)
    return ok({ appointmentId: result.appointmentId })
  } catch (e) {
    return formError(e)
  }
}

export async function cancelAppointmentAction(
  appointmentId: string,
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await cancelAppointment(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    await revalidateAppointments(appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function changeAppointmentSellerAction(
  appointmentId: string,
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const override = await optional(fd, 'overlapOverrideReason')
    const result = await changeAppointmentSeller(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      sellerId: String(fd.get('sellerId') ?? ''),
      reason: String(fd.get('reason') ?? ''),
      ...(override ? { overlapOverrideReason: override } : {}),
    })
    await revalidateAppointments(appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function closeAppointmentAction(
  appointmentId: string,
  outcome: 'DONE' | 'NO_SHOW',
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await closeAppointment(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      outcome,
    })
    await revalidateAppointments(appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 2: Línea de aviso reutilizable**

Crea `src/app/(app)/mensajes/message-line.tsx`:

```tsx
import { formatLongDate } from '@/lib/calendar-format'
import { instantToLocal } from '@/lib/time'
import {
  CANCEL_REASON_LABEL,
  MESSAGE_STATUS_LABEL,
  TEMPLATE_LABEL,
  type TemplateKey,
} from '@/modules/notifications/domain/templates'
import type { MessageRow } from '@/modules/notifications/queries'

/** §7.2 Mensajes: aviso, destinatario, cita, estado en texto, motivo o error, intentos y marca stale. */
export function MessageLine({ message: m }: { message: MessageRow }) {
  const at = instantToLocal(m.appointment.startsAt, m.appointment.timeZone)
  const who = m.recipientRole === 'STAFF' ? `Vendedor: ${m.appointment.seller.name}` : `Cliente: ${m.appointment.customer.name}`
  return (
    <div className="grid gap-0.5">
      <p className="font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {TEMPLATE_LABEL[m.templateKey as TemplateKey]} · {MESSAGE_STATUS_LABEL[m.status] ?? m.status}
      </p>
      <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
        {who}
        {m.recipientPhone ? ` (${m.recipientPhone})` : ''}
      </p>
      <p className="text-sm text-muted-foreground" style={{ overflowWrap: 'anywhere' }}>
        Cita de {m.appointment.customer.name} el {formatLongDate(at.date)} a las {at.time}
      </p>
      {m.cancelReason ? <p className="text-sm">Motivo: {CANCEL_REASON_LABEL[m.cancelReason] ?? m.cancelReason}</p> : null}
      {m.lastErrorDetail && m.status !== 'SENT' ? (
        <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
          Último error: {m.lastErrorDetail}
        </p>
      ) : null}
      {m.attempts > 0 ? <p className="text-sm text-muted-foreground">Intentos: {m.attempts}</p> : null}
      {m.staleAt ? <p className="text-sm font-semibold">La cita cambió después del envío</p> : null}
      {m.reconcileNote ? (
        <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
          Nota de conciliación: {m.reconcileNote}
        </p>
      ) : null}
    </div>
  )
}
```

- [ ] **Step 3: Acciones del detalle (cliente)**

Crea `src/app/(app)/citas/[id]/appointment-actions.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { fieldClass, primaryButton } from '../../eventos/[id]/form-styles'
import { FormError, useSubmit } from '../../eventos/[id]/scheduling-actions'
import {
  cancelAppointmentAction,
  changeAppointmentSellerAction,
  closeAppointmentAction,
  rescheduleAppointmentAction,
  updateAppointmentAction,
} from '../actions'

type Option = { id: string; name: string }
const secondary = 'inline-flex min-h-11 w-fit items-center border border-border px-3.5'
const danger = 'inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive'

export function AppointmentActions(props: {
  appointmentId: string
  summary: string
  date: string
  time: string
  durationMin: number
  kind: 'VISIT' | 'CALL'
  venueId: string | null
  interestDate: string | null
  notes: string | null
  venues: Option[]
  sellers: Option[] | null
  sellerId: string
  started: boolean
}) {
  const [open, setOpen] = useState<null | 'reschedule' | 'edit' | 'seller' | 'cancel'>(null)
  const [overlap, setOverlap] = useState(false)
  const canManage = props.sellers !== null
  const close = () => {
    setOpen(null)
    setOverlap(false)
  }
  const reschedule = useSubmit(
    async (fd) => {
      const r = await rescheduleAppointmentAction(props.appointmentId, fd)
      if (!r.ok) setOverlap(r.error.code === 'APPOINTMENT_OVERLAP')
      return r
    },
    { idempotent: true, onSuccess: close },
  )
  const edit = useSubmit((fd) => updateAppointmentAction(props.appointmentId, fd), { idempotent: true, onSuccess: close })
  const seller = useSubmit(
    async (fd) => {
      const r = await changeAppointmentSellerAction(props.appointmentId, fd)
      if (!r.ok) setOverlap(r.error.code === 'APPOINTMENT_OVERLAP')
      return r
    },
    { idempotent: true, onSuccess: close },
  )
  const cancel = useSubmit((fd) => cancelAppointmentAction(props.appointmentId, fd), { idempotent: true, onSuccess: close })
  const done = useSubmit((fd) => closeAppointmentAction(props.appointmentId, 'DONE', fd), { idempotent: true })
  const noShow = useSubmit((fd) => closeAppointmentAction(props.appointmentId, 'NO_SHOW', fd), { idempotent: true })

  const overrideField =
    overlap && canManage ? (
      <label className="grid gap-1">
        <span>Motivo para encimar</span>
        <input name="overlapOverrideReason" required minLength={3} maxLength={500} className={fieldClass} />
      </label>
    ) : null

  return (
    <div className="mt-4 grid gap-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondary} onClick={() => setOpen('reschedule')}>
          Reprogramar
        </button>
        <button type="button" className={secondary} onClick={() => setOpen('edit')}>
          Editar datos
        </button>
        {canManage ? (
          <button type="button" className={secondary} onClick={() => setOpen('seller')}>
            Cambiar vendedor
          </button>
        ) : null}
        <button type="button" className={danger} onClick={() => setOpen('cancel')}>
          Cancelar cita
        </button>
      </div>

      {props.started ? (
        <div className="flex flex-wrap gap-2">
          <form onSubmit={done.onSubmit}>
            <button type="submit" className={primaryButton} disabled={done.pending}>
              {done.pending ? 'Guardando…' : 'Marcar realizada'}
            </button>
          </form>
          <form onSubmit={noShow.onSubmit}>
            <button type="submit" className={secondary} disabled={noShow.pending}>
              {noShow.pending ? 'Guardando…' : 'No asistió'}
            </button>
          </form>
          <FormError message={done.error ?? noShow.error} />
        </div>
      ) : null}

      {open === 'reschedule' ? (
        <form onSubmit={reschedule.onSubmit} className="grid max-w-md gap-2 border border-border p-3">
          <p className="font-semibold">Reprogramar</p>
          <p className="text-sm">Los avisos pendientes se cancelan y se programan para la nueva hora.</p>
          <label className="grid gap-1">
            <span>Nueva fecha</span>
            <input type="date" name="date" required defaultValue={props.date} className={fieldClass} />
          </label>
          <label className="grid gap-1">
            <span>Nueva hora</span>
            <input type="time" name="time" required defaultValue={props.time} className={fieldClass} />
          </label>
          <label className="grid gap-1">
            <span>Duración (minutos)</span>
            <input type="number" name="durationMin" min={15} max={480} step={5} defaultValue={props.durationMin} className={fieldClass} />
          </label>
          {overrideField}
          {overlap && !canManage ? <p className="text-sm">Elige otra hora: el vendedor ya tiene una cita en ese horario.</p> : null}
          <FormError message={reschedule.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={reschedule.pending}>
              {reschedule.pending ? 'Guardando…' : 'Guardar nueva hora'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={close}>
              No cambiar
            </button>
          </div>
        </form>
      ) : null}

      {open === 'edit' ? (
        <form onSubmit={edit.onSubmit} className="grid max-w-md gap-2 border border-border p-3">
          <p className="font-semibold">Editar datos</p>
          <label className="grid gap-1">
            <span>Tipo</span>
            <select name="kind" defaultValue={props.kind} className={fieldClass}>
              <option value="VISIT">Visita</option>
              <option value="CALL">Llamada</option>
            </select>
          </label>
          <label className="grid gap-1">
            <span>Salón</span>
            <select name="venueId" defaultValue={props.venueId ?? ''} className={fieldClass}>
              <option value="">Sin salón</option>
              {props.venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span>Fecha de interés</span>
            <input type="date" name="interestDate" defaultValue={props.interestDate ?? ''} className={fieldClass} />
          </label>
          <label className="grid gap-1">
            <span>Notas</span>
            <textarea name="notes" maxLength={2000} rows={3} defaultValue={props.notes ?? ''} className={`${fieldClass} py-2`} />
          </label>
          <FormError message={edit.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={edit.pending}>
              {edit.pending ? 'Guardando…' : 'Guardar datos'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={close}>
              No cambiar
            </button>
          </div>
        </form>
      ) : null}

      {open === 'seller' && props.sellers ? (
        <form onSubmit={seller.onSubmit} className="grid max-w-md gap-2 border border-border p-3">
          <p className="font-semibold">Cambiar vendedor</p>
          <label className="grid gap-1">
            <span>Vendedor</span>
            <select name="sellerId" defaultValue={props.sellerId} className={fieldClass}>
              {props.sellers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span>Motivo del cambio</span>
            <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
          </label>
          {overrideField}
          <FormError message={seller.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={seller.pending}>
              {seller.pending ? 'Guardando…' : 'Cambiar vendedor'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={close}>
              No cambiar
            </button>
          </div>
        </form>
      ) : null}

      {open === 'cancel' ? (
        <form onSubmit={cancel.onSubmit} className="grid max-w-md gap-2 border border-destructive p-3">
          <p className="font-semibold">Cancelar la cita</p>
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Se cancela {props.summary}. Los avisos pendientes no se enviarán.
          </p>
          <label className="grid gap-1">
            <span>Motivo de la cancelación</span>
            <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
          </label>
          <FormError message={cancel.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={danger} disabled={cancel.pending}>
              {cancel.pending ? 'Cancelando…' : 'Sí, cancelar la cita'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={close}>
              No cancelar
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
```

- [ ] **Step 4: Página del detalle**

Crea `src/app/(app)/citas/[id]/page.tsx`:

```tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { formatLongDate } from '@/lib/calendar-format'
import { isAppError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { appearanceQueries } from '@/modules/appearance/queries'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { notificationsQueries } from '@/modules/notifications/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { MessageLine } from '../../mensajes/message-line'
import { AppointmentActions } from './appointment-actions'

export const instant = false

export default async function CitaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await requireCtx()
  const appt = await appointmentsQueries.getForView(ctx, id).catch((e: unknown) => {
    if (isAppError(e) && e.code === 'NOT_FOUND') return null
    throw e
  })
  if (!appt) notFound()
  const manage = can(ctx, 'appointment.manage')
  const [company, venueList, modules] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    appearanceQueries.getModules(ctx),
  ])
  const showMessages = modules.notifications && can(ctx, 'message.manage')
  const [sellers, messages] = await Promise.all([
    manage ? appointmentsQueries.sellerOptions(ctx, appt.venueId) : Promise.resolve(null),
    showMessages ? notificationsQueries.forAppointment(ctx, appt.id) : Promise.resolve([]),
  ])
  const local = instantToLocal(appt.startsAt, appt.timeZone)
  const summary = `la cita de ${appt.customer.name} del ${formatLongDate(local.date)} a las ${local.time}`

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="mas"
      venueSelectAction="/citas"
    >
      <Link href="/citas" className="mb-2 inline-flex min-h-11 items-center font-semibold text-primary-on-page">
        Volver
      </Link>
      <h1 className="text-xl font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {appt.customer.name}
      </h1>
      <div className="mt-2 grid gap-1">
        <p>
          {formatLongDate(local.date)} · {local.time} · {appt.durationMin} min
        </p>
        <p>
          {KIND_LABEL[appt.kind]} · {appt.venue?.name ?? 'Sin salón'}
        </p>
        <p>Atiende: {appt.seller.name}</p>
        <p className="font-semibold">Estado: {STATUS_LABEL[appt.status]}</p>
        <p className="text-sm text-muted-foreground">
          <Link href={`/clientes/${appt.customer.id}`} className="underline">
            Ver ficha del cliente
          </Link>{' '}
          · {appt.customer.phone}
        </p>
        {appt.interestDate ? <p className="text-sm">Fecha de interés: {formatLongDate(appt.interestDate)}</p> : null}
        {appt.notes ? (
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Notas: {appt.notes}
          </p>
        ) : null}
        {appt.overlapOverrideReason ? (
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Encimada con permiso: {appt.overlapOverrideReason}
          </p>
        ) : null}
        {appt.cancelReason ? (
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Motivo de la cancelación: {appt.cancelReason}
          </p>
        ) : null}
      </div>

      {appt.status === 'SCHEDULED' ? (
        <AppointmentActions
          appointmentId={appt.id}
          summary={summary}
          date={local.date}
          time={local.time}
          durationMin={appt.durationMin}
          kind={appt.kind}
          venueId={appt.venueId}
          interestDate={appt.interestDate}
          notes={appt.notes}
          venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
          sellers={sellers?.map((s) => ({ id: s.id, name: s.name })) ?? null}
          sellerId={appt.sellerId}
          started={Date.now() >= appt.startsAt.getTime()}
        />
      ) : null}

      {showMessages ? (
        <section className="mt-6" aria-labelledby="avisos">
          <h2 id="avisos" className="text-sm font-semibold">
            Avisos por WhatsApp
          </h2>
          {messages.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">Sin avisos para esta cita.</p>
          ) : (
            <ul>
              {messages.map((m) => (
                <li key={m.id} className="border-t border-border py-3">
                  <MessageLine message={m} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </AppShell>
  )
}
```

- [ ] **Step 5: Ficha de cliente**

En `src/app/(app)/clientes/[id]/page.tsx`:

1. Importa `{ appointmentsQueries } from '@/modules/appointments/queries'` y `{ KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'`.
2. Cambia `const payments = await paymentsQueries.listForCustomer(ctx, customer.id)` por:

```ts
  const [payments, appointments] = await Promise.all([
    paymentsQueries.listForCustomer(ctx, customer.id),
    appointmentsQueries.forCustomer(ctx, customer.id),
  ])
```

3. Reemplaza el bloque `<h2 …>Citas</h2>` + `<p …>Disponible en una próxima entrega.</p>` por:

```tsx
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Citas</h2>
        <Link
          href={`/citas/nueva?cliente=${customer.id}`}
          className="inline-flex min-h-11 items-center border border-border px-3.5"
        >
          Nueva cita
        </Link>
      </div>
      {appointments.length === 0 ? (
        <p className="text-muted-foreground">Sin citas en tus salones.</p>
      ) : (
        <ul>
          {appointments.map((a) => {
            const at = instantToLocal(a.startsAt, a.timeZone)
            return (
              <li key={a.id} className="border-t border-border">
                <Link href={`/citas/${a.id}`} className="block min-h-11 py-3">
                  <span className="block font-semibold">
                    {formatLongDate(at.date as LocalDate)} · {at.time}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {KIND_LABEL[a.kind]} · {a.venue?.name ?? 'Sin salón'} · {STATUS_LABEL[a.status]}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
```

- [ ] **Step 6: Inicio**

En `src/app/(app)/(v0)/inicio/page.tsx`, dentro de `Home` (importa `Link`, `formatLongDate`, `instantToLocal`, `KIND_LABEL`, `appointmentsQueries`):

```tsx
  const [venues, upcoming] = await Promise.all([
    venuesQueries.listForCtx(ctx),
    appointmentsQueries.upcoming(ctx, new Date()),
  ])
```

(reemplaza la lectura de `venues`) y, después del párrafo de salones, añade:

```tsx
      <section aria-labelledby="proximas-citas" className="grid gap-2">
        <h2 id="proximas-citas" className="font-semibold">
          Próximas citas
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-muted-foreground">Sin citas próximas.</p>
        ) : (
          <ul>
            {upcoming.map((a) => {
              const at = instantToLocal(a.startsAt, a.timeZone)
              return (
                <li key={a.id} className="border-t border-border">
                  <Link href={`/citas/${a.id}`} className="block min-h-11 py-3">
                    <span className="block font-semibold" style={{ overflowWrap: 'anywhere' }}>
                      {a.customer.name}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {formatLongDate(at.date)} · {at.time} · {KIND_LABEL[a.kind]}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
        <Link href="/citas" className="inline-flex min-h-11 w-fit items-center font-semibold text-primary-on-page">
          Ver citas
        </Link>
      </section>
```

- [ ] **Step 7: Typecheck, lint, build y unitarias**

Run: `pnpm typecheck && pnpm lint && pnpm build && pnpm test`
Expected: exit 0 y PASS.

- [ ] **Step 8: Commit**

```bash
git add "src/app/(app)/citas" "src/app/(app)/mensajes/message-line.tsx" "src/app/(app)/clientes/[id]/page.tsx" "src/app/(app)/(v0)/inicio/page.tsx"
git commit -m "feat(citas): detalle con acciones, citas en la ficha del cliente y próximas citas en Inicio

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Pantalla Mensajes

**Req/CA:** §7.2 Mensajes (P/A: pendientes/aceptados/enviados/fallidos/inciertos; reintentar; conciliar; ver error), §4.3, D-24, D-25.

**Files:**
- Create: `src/app/(app)/mensajes/{page.tsx,actions.ts,message-actions.tsx}`

**Interfaces:**
- Consumes: `notificationsQueries.list`, `MESSAGE_TABS`, `MessageRow` (Task 8); `retryMessage`, `reconcileMessage` (Task 7); `MessageLine` (Task 10).
- Produces: `retryMessageAction(messageId, fd)`, `reconcileMessageAction(messageId, action, fd)` → `Promise<Result<{ messageId: string }>>`; pestañas con textos `Pendientes`, `Aceptados`, `Enviados`, `Fallidos`, `Inciertos`, `Cancelados`.

- [ ] **Step 1: Acciones**

Crea `src/app/(app)/mensajes/actions.ts`:

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { reconcileMessage, retryMessage } from '@/usecases/retry-message'
import { formError } from '../form-error'

export async function retryMessageAction(messageId: string, fd: FormData): Promise<Result<{ messageId: string }>> {
  try {
    const ctx = await requireCtx()
    const r = await retryMessage(ctx, messageId, { idempotencyKey: String(fd.get('idempotencyKey') ?? '') })
    revalidatePath('/mensajes')
    revalidatePath('/citas/[id]', 'page')
    return ok(r)
  } catch (e) {
    return formError(e)
  }
}

export async function reconcileMessageAction(
  messageId: string,
  action: 'confirmSent' | 'resendAsNew',
  fd: FormData,
): Promise<Result<{ messageId: string }>> {
  try {
    const ctx = await requireCtx()
    const note = String(fd.get('note') ?? '').trim()
    const r = await reconcileMessage(ctx, messageId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      action,
      ...(note ? { note } : {}),
    })
    revalidatePath('/mensajes')
    revalidatePath('/citas/[id]', 'page')
    return ok(r)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 2: Acciones por aviso (cliente, con confirmación)**

Crea `src/app/(app)/mensajes/message-actions.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { fieldClass, primaryButton } from '../eventos/[id]/form-styles'
import { FormError, useSubmit } from '../eventos/[id]/scheduling-actions'
import { reconcileMessageAction, retryMessageAction } from './actions'

const secondary = 'inline-flex min-h-11 w-fit items-center border border-border px-3.5'

/** Acciones irreversibles con resumen: nunca éxito antes de la respuesta del servidor (D-25). */
export function MessageActions({
  messageId,
  status,
  summary,
}: {
  messageId: string
  status: string
  summary: string
}) {
  const [step, setStep] = useState<null | 'retry' | 'confirm' | 'resend'>(null)
  const done = () => setStep(null)
  const retry = useSubmit((fd) => retryMessageAction(messageId, fd), { idempotent: true, onSuccess: done })
  const confirm = useSubmit((fd) => reconcileMessageAction(messageId, 'confirmSent', fd), { idempotent: true, onSuccess: done })
  const resend = useSubmit((fd) => reconcileMessageAction(messageId, 'resendAsNew', fd), { idempotent: true, onSuccess: done })
  const failed = status === 'FAILED' || status === 'FAILED_PROVIDER'
  const uncertain = status === 'UNCERTAIN'
  if (!failed && !uncertain) return null

  return (
    <div className="mt-2 grid gap-2">
      {step === null ? (
        <div className="flex flex-wrap gap-2">
          {failed || uncertain ? (
            <button type="button" className={secondary} onClick={() => setStep('retry')}>
              Reintentar
            </button>
          ) : null}
          {uncertain ? (
            <>
              <button type="button" className={secondary} onClick={() => setStep('confirm')}>
                Confirmar enviado
              </button>
              <button type="button" className={secondary} onClick={() => setStep('resend')}>
                Reenviar como nuevo
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {step === 'retry' ? (
        <form onSubmit={retry.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Se vuelve a intentar {summary}.
          </p>
          <FormError message={retry.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={retry.pending}>
              {retry.pending ? 'Reintentando…' : 'Sí, reintentar'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={done}>
              No reintentar
            </button>
          </div>
        </form>
      ) : null}

      {step === 'confirm' ? (
        <form onSubmit={confirm.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Se marca como enviado {summary}. Escribe cómo lo confirmaste.
          </p>
          <label className="grid gap-1">
            <span>Cómo lo confirmaste</span>
            <input name="note" required minLength={3} maxLength={500} className={fieldClass} />
          </label>
          <FormError message={confirm.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={confirm.pending}>
              {confirm.pending ? 'Guardando…' : 'Sí, marcar enviado'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={done}>
              No marcar
            </button>
          </div>
        </form>
      ) : null}

      {step === 'resend' ? (
        <form onSubmit={resend.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Se envía otra vez {summary} como un mensaje nuevo. Si el primero sí llegó, el destinatario lo recibirá dos veces.
          </p>
          <FormError message={resend.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={resend.pending}>
              {resend.pending ? 'Enviando…' : 'Sí, reenviar'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={done}>
              No reenviar
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
```

- [ ] **Step 3: Página**

Crea `src/app/(app)/mensajes/page.tsx`:

```tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { appearanceQueries } from '@/modules/appearance/queries'
import { TEMPLATE_LABEL, type TemplateKey } from '@/modules/notifications/domain/templates'
import { MESSAGE_TABS, notificationsQueries, type MessageTab } from '@/modules/notifications/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { MessageActions } from './message-actions'
import { MessageLine } from './message-line'

export const instant = false

const TAB_LABEL: Record<MessageTab, string> = {
  pendientes: 'Pendientes',
  aceptados: 'Aceptados',
  enviados: 'Enviados',
  fallidos: 'Fallidos',
  inciertos: 'Inciertos',
  cancelados: 'Cancelados',
}

export default async function MensajesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const q = await searchParams
  const ctx = await requireCtx()
  const [company, venueList, modules] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    appearanceQueries.getModules(ctx),
  ])
  // D-24 y §4.3: sin módulo o sin permiso, la pantalla no existe.
  if (!modules.notifications || !can(ctx, 'message.manage')) notFound()
  const tab = (MESSAGE_TABS as readonly string[]).includes(String(q.estado)) ? (q.estado as MessageTab) : 'pendientes'
  const rows = await notificationsQueries.list(ctx, tab)

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[{ id: 'todos', name: 'Todos' }, ...venueList.map((v) => ({ id: v.id, name: v.name }))]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="mas"
      venueSelectAction="/mensajes"
    >
      <h1 className="mb-4 text-xl font-semibold">Mensajes</h1>
      <nav aria-label="Estado de los avisos" className="mb-4 flex flex-wrap gap-2">
        {MESSAGE_TABS.map((t) => (
          <Link
            key={t}
            href={`/mensajes?estado=${t}`}
            aria-current={t === tab ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center border px-3 ${t === tab ? 'border-primary-on-page font-semibold text-primary-on-page' : 'border-border'}`}
          >
            {TAB_LABEL[t]}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin avisos en esta pestaña.</p>
      ) : (
        <ul>
          {rows.map((m) => (
            <li key={m.id} className="border-t border-border py-3">
              <MessageLine message={m} />
              <MessageActions
                messageId={m.id}
                status={m.status}
                summary={`el aviso «${TEMPLATE_LABEL[m.templateKey as TemplateKey]}» de la cita de ${m.appointment.customer.name}`}
              />
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  )
}
```

- [ ] **Step 4: Typecheck, lint, build**

Run: `pnpm typecheck && pnpm lint && pnpm build`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/mensajes"
git commit -m "feat(mensajes): pantalla de avisos con reintento y conciliación de inciertos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Editor de plantillas de WhatsApp y teléfono en Equipo

**Req/CA:** §7.2 Configuración (plantillas de WhatsApp, usuarios), §4.3 (configurar plantillas: solo P), §8.1 (variables cerradas), D-24, decisiones 9, 12 y 13.

**Files:**
- Create: `src/usecases/update-message-template.ts`, `src/app/(app)/(v0)/configuracion/plantillas-whatsapp/{page.tsx,actions.ts,template-form.tsx}`, `src/app/(app)/(v0)/configuracion/equipo/user-phone-form.tsx`
- Modify: `src/modules/auth-access/{schemas.ts,service.ts}`, `src/app/(app)/(v0)/configuracion/equipo/{page.tsx,actions.ts}`, `src/app/(app)/(v0)/layout.tsx`
- Test: `tests/db/message-templates.test.ts`

**Interfaces:**
- Consumes: `updateMessageTemplateSchema` (Task 7); `unknownVariables`, `renderTemplate`, `SAMPLE_VALUES`, `TEMPLATE_VARIABLES`, `TEMPLATE_LABEL`, `RECIPIENTS_LABEL` (Task 2); `notificationsQueries.templates` (Task 8); `assertNotificationsOn` (Task 4).
- Produces: `updateMessageTemplate(ctx, raw): Promise<{ key: string }>`; `setPhoneSchema`; `authAccess.setPhone(ctx, raw: { userId: string; phone: string }): Promise<void>`; `updateMessageTemplateAction(prev, fd)`, `updateUserPhoneAction(prev, fd)`. Textos que usa la Task 13: región por plantilla con nombre = `TEMPLATE_LABEL`, etiqueta `Texto de "<etiqueta>"`, casilla `Habilitada`, botón `Guardar`, error `Variable desconocida: {{…}}`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/message-templates.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { authAccess } from '@/modules/auth-access/service'
import { updateMessageTemplate } from '@/usecases/update-message-template'
import { setNotifications } from '../helpers/appointments-seed'
import { adminOf, owner, resetScheduling } from '../helpers/scheduling-seed'

const input = {
  key: 'appointment.h1' as const,
  body: 'Recordatorio: {{cliente.nombre}} a las {{cita.hora}}.',
  recipients: 'BOTH' as const,
  enabled: false,
}

describe('plantillas de WhatsApp y teléfono del usuario (solo P)', () => {
  beforeEach(resetScheduling)

  it('P edita texto, destinatarios y habilitada; queda auditado con antes y después', async () => {
    await updateMessageTemplate(owner, input)
    const row = await prisma.messageTemplate.findUniqueOrThrow({ where: { key: 'appointment.h1' } })
    expect(row).toMatchObject({ body: input.body, recipients: 'BOTH', enabled: false })
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entity: 'MessageTemplate', entityId: row.id } })
    expect(log.action).toBe('template.update')
    expect(log.before).toMatchObject({ enabled: true, recipients: 'STAFF' })
  })

  it('A no edita; variable desconocida → VALIDATION en body; módulo apagado → Forbidden', async () => {
    await expect(updateMessageTemplate(adminOf('v1'), input)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      updateMessageTemplate(owner, { ...input, body: 'Hola {{cliente.rfc}}' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'body', message: 'Variable desconocida: {{cliente.rfc}}' })
    await setNotifications(false)
    await expect(updateMessageTemplate(owner, input)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('P registra o borra el teléfono de un usuario; A no; formato a 10 dígitos', async () => {
    await authAccess.setPhone(owner, { userId: 'u-seller', phone: '6645550101' })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'u-seller' } })).phone).toBe('6645550101')
    await authAccess.setPhone(owner, { userId: 'u-seller', phone: '' })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: 'u-seller' } })).phone).toBeNull()
    await expect(authAccess.setPhone(adminOf('v1'), { userId: 'u-seller', phone: '6645550101' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(authAccess.setPhone(owner, { userId: 'u-seller', phone: '123' })).rejects.toMatchObject({
      code: 'VALIDATION',
    })
  })
})
```

Run: `pnpm vitest run --project db tests/db/message-templates.test.ts`
Expected: FAIL — no existen el caso de uso ni `setPhone`.

- [ ] **Step 2: Caso de uso de plantillas**

Crea `src/usecases/update-message-template.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { unknownVariables } from '@/modules/notifications/domain/templates'
import {
  updateMessageTemplateSchema,
  type UpdateMessageTemplateInput,
} from '@/modules/notifications/schemas'
import { parseInput } from '@/modules/scheduling/schemas'
import { assertNotificationsOn } from './notifications-module'

/** Decisión 9 de V5: edición en sitio, auditada; el historial vive en `renderedBody` de cada mensaje. */
export async function updateMessageTemplate(
  ctx: Ctx,
  raw: UpdateMessageTemplateInput,
): Promise<{ key: string }> {
  authorize(ctx, 'template.manage')
  const input = parseInput(updateMessageTemplateSchema, raw)
  const unknown = unknownVariables(input.body)
  if (unknown.length > 0) {
    throw new ValidationError(`Variable desconocida: ${unknown.map((v) => `{{${v}}}`).join(', ')}`, 'body')
  }
  await assertNotificationsOn()
  return withTx(async (tx) => {
    const before = await tx.messageTemplate.findUniqueOrThrow({ where: { key: input.key } })
    await tx.messageTemplate.update({
      where: { key: input.key },
      data: { body: input.body, recipients: input.recipients, enabled: input.enabled },
    })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'template.update',
      entity: 'MessageTemplate',
      entityId: before.id,
      before: { body: before.body, recipients: before.recipients, enabled: before.enabled },
      after: { body: input.body, recipients: input.recipients, enabled: input.enabled },
    })
    return { key: input.key }
  })
}
```

- [ ] **Step 3: Teléfono del usuario**

En `src/modules/auth-access/schemas.ts` añade:

```ts
/** Decisión 12 de V5: el teléfono del personal recibe los avisos; vacío lo borra. */
export const setPhoneSchema = z.object({
  userId: z.string().min(1),
  phone: z.union([z.literal(''), z.string().trim().regex(/^\d{10}$/, 'Teléfono a 10 dígitos')]),
})
```

En `src/modules/auth-access/service.ts`, importa `setPhoneSchema` y `ValidationError` si falta, y añade a `authAccess` (sigue el patrón de `setRole`):

```ts
  async setPhone(ctx: Ctx, raw: { userId: string; phone: string }): Promise<void> {
    authorize(ctx, 'user.manage')
    const parsed = setPhoneSchema.safeParse(raw)
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 'phone')
    }
    const phone = parsed.data.phone === '' ? null : parsed.data.phone
    await withTx(async (tx) => {
      const u = await tx.user.findUnique({ where: { id: parsed.data.userId } })
      if (!u) throw new NotFoundError('Usuario')
      await tx.user.update({ where: { id: u.id }, data: { phone } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'user.phone',
        entity: 'User',
        entityId: u.id,
        before: u.phone,
        after: phone,
      })
    })
  },
```

Run: `pnpm vitest run --project db tests/db/message-templates.test.ts tests/db/auth-access.test.ts`
Expected: PASS.

- [ ] **Step 4: Acciones de Configuración**

Crea `src/app/(app)/(v0)/configuracion/plantillas-whatsapp/actions.ts`:

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { TEMPLATE_KEYS } from '@/modules/notifications/domain/templates'
import { updateMessageTemplate } from '@/usecases/update-message-template'
import { formError } from '../../../form-error'

export async function updateMessageTemplateAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    const key = String(fd.get('key') ?? '')
    const recipients = String(fd.get('recipients') ?? 'STAFF')
    await updateMessageTemplate(ctx, {
      key: (TEMPLATE_KEYS as readonly string[]).includes(key) ? (key as (typeof TEMPLATE_KEYS)[number]) : 'appointment.created',
      body: String(fd.get('body') ?? ''),
      recipients: recipients === 'CUSTOMER' || recipients === 'BOTH' ? recipients : 'STAFF',
      enabled: fd.get('enabled') === 'on',
    })
    revalidatePath('/configuracion/plantillas-whatsapp')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
```

En `src/app/(app)/(v0)/configuracion/equipo/actions.ts` añade:

```ts
export async function updateUserPhoneAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await authAccess.setPhone(ctx, {
      userId: String(fd.get('userId') ?? ''),
      phone: String(fd.get('phone') ?? '').replace(/\D/g, ''),
    })
    revalidatePath('/configuracion/equipo')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 5: Formularios**

Crea `src/app/(app)/(v0)/configuracion/plantillas-whatsapp/template-form.tsx`:

```tsx
'use client'

import { useActionState, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/form-message'
import {
  RECIPIENTS_LABEL,
  renderTemplate,
  SAMPLE_VALUES,
  TEMPLATE_LABEL,
  TEMPLATE_VARIABLES,
  type TemplateKey,
} from '@/modules/notifications/domain/templates'
import { updateMessageTemplateAction } from './actions'

export function TemplateForm(props: {
  templateKey: TemplateKey
  body: string
  recipients: 'STAFF' | 'CUSTOMER' | 'BOTH'
  enabled: boolean
}) {
  const [state, action, pending] = useActionState(updateMessageTemplateAction, null)
  const [body, setBody] = useState(props.body)
  const area = useRef<HTMLTextAreaElement>(null)
  const label = TEMPLATE_LABEL[props.templateKey]
  const headingId = `plantilla-${props.templateKey.replace('.', '-')}`

  function insert(variable: string) {
    const el = area.current
    const marker = `{{${variable}}}`
    const start = el?.selectionStart ?? body.length
    const end = el?.selectionEnd ?? body.length
    setBody(`${body.slice(0, start)}${marker}${body.slice(end)}`)
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-3 border-t border-border py-4">
      <h2 id={headingId} className="text-lg font-semibold">
        {label}
      </h2>
      <form action={action} className="grid gap-3">
        <input type="hidden" name="key" value={props.templateKey} />
        <label className="grid gap-1">
          <span>Texto de &quot;{label}&quot;</span>
          <textarea
            ref={area}
            name="body"
            required
            maxLength={1000}
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="min-h-11 w-full border border-border bg-card px-2.5 py-2 text-base"
          />
        </label>
        <div className="flex flex-wrap gap-2" aria-label="Variables">
          {TEMPLATE_VARIABLES.map((v) => (
            <button key={v} type="button" className="min-h-11 border border-border px-2 text-sm" onClick={() => insert(v)}>
              {`{{${v}}}`}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Vista previa con datos de ejemplo:</p>
        <p className="border border-border bg-card p-2 text-sm" style={{ overflowWrap: 'anywhere' }}>
          {renderTemplate(body, SAMPLE_VALUES)}
        </p>
        <label className="grid gap-1">
          <span>Destinatarios</span>
          <select name="recipients" defaultValue={props.recipients} className="min-h-11 border border-border bg-card px-2.5">
            {(['STAFF', 'CUSTOMER', 'BOTH'] as const).map((r) => (
              <option key={r} value={r}>
                {RECIPIENTS_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="enabled" defaultChecked={props.enabled} className="size-6" />
          <span>Habilitada</span>
        </label>
        <FormMessage state={state} />
        <Button type="submit" disabled={pending} className="h-11 w-fit">
          {pending ? 'Guardando…' : 'Guardar'}
        </Button>
      </form>
    </section>
  )
}
```

Crea `src/app/(app)/(v0)/configuracion/plantillas-whatsapp/page.tsx`:

```tsx
import { Suspense } from 'react'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import type { TemplateKey } from '@/modules/notifications/domain/templates'
import { notificationsQueries } from '@/modules/notifications/queries'
import { TemplateForm } from './template-form'

export default async function WhatsAppTemplatesPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'template.manage')
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <Templates ctx={ctx} />
    </Suspense>
  )
}

async function Templates({ ctx }: { ctx: Ctx }) {
  const modules = await appearanceQueries.getModules(ctx)
  if (!modules.notifications) {
    return (
      <section className="grid max-w-xl gap-2">
        <h1 className="text-xl font-semibold">Plantillas de WhatsApp</h1>
        <p className="text-muted-foreground">Los mensajes están apagados. Enciéndelos en Apariencia → Módulos.</p>
      </section>
    )
  }
  const rows = await notificationsQueries.templates(ctx)
  return (
    <section className="grid max-w-xl gap-2">
      <h1 className="text-xl font-semibold">Plantillas de WhatsApp</h1>
      <p className="text-sm text-muted-foreground">
        Cada aviso se envía con el texto vigente al momento del envío. Las variables se llenan con los datos de la cita.
      </p>
      {rows.map((t) => (
        <TemplateForm
          key={t.key}
          templateKey={t.key as TemplateKey}
          body={t.body}
          recipients={t.recipients}
          enabled={t.enabled}
        />
      ))}
    </section>
  )
}
```

Crea `src/app/(app)/(v0)/configuracion/equipo/user-phone-form.tsx`:

```tsx
'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/form-message'
import { updateUserPhoneAction } from './actions'

export function UserPhoneForm({ userId, name, phone }: { userId: string; name: string; phone: string | null }) {
  const [state, action, pending] = useActionState(updateUserPhoneAction, null)
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="userId" value={userId} />
      <label className="grid gap-1">
        <span className="text-sm">Teléfono de {name}</span>
        <input
          name="phone"
          inputMode="numeric"
          defaultValue={phone ?? ''}
          placeholder="10 dígitos"
          className="min-h-11 border border-border bg-card px-2.5 text-base"
        />
      </label>
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Guardando…' : 'Guardar teléfono'}
      </Button>
      <FormMessage state={state} />
      {phone ? null : <p className="w-full text-sm">Sin teléfono: no recibirá avisos de citas por WhatsApp.</p>}
    </form>
  )
}
```

En `src/app/(app)/(v0)/configuracion/equipo/page.tsx`, importa `UserPhoneForm` y, dentro de cada `<li>` de la lista de usuarios, después del `<div>` de salones, añade `<UserPhoneForm userId={u.id} name={u.name} phone={u.phone} />`.

- [ ] **Step 6: Enlace en la navegación de Configuración**

En `src/app/(app)/(v0)/layout.tsx`:

1. Añade `{ href: '/configuracion/plantillas-whatsapp', label: 'Plantillas WhatsApp' }` al final de `NAV`.
2. Lee los módulos en el layout: importa `appearanceQueries`, cambia a `const [ctx] = …` según convenga y pasa `notifications` a `AppNav`:

```tsx
export default async function V0AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  const modules = await appearanceQueries.getModules(ctx)
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Suspense fallback={null}>
        <CompanyHeader />
      </Suspense>
      <AppNav ctx={ctx} notifications={modules.notifications} />
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  )
}
```

3. En `AppNav({ ctx, notifications }: { ctx: Ctx; notifications: boolean })`, dentro del `filter`, antes de `return isOwner`, añade `if (item.href === '/configuracion/plantillas-whatsapp') return isOwner && notifications`.

- [ ] **Step 7: Typecheck, lint, build y pruebas**

Run: `pnpm typecheck && pnpm lint && pnpm build && pnpm vitest run --project db tests/db/message-templates.test.ts`
Expected: exit 0 y PASS.

- [ ] **Step 8: Commit**

```bash
git add src/usecases/update-message-template.ts src/modules/auth-access "src/app/(app)/(v0)" tests/db/message-templates.test.ts
git commit -m "feat(configuracion): editor de plantillas de WhatsApp y teléfono del usuario

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: E2E del recorrido de citas y mensajes

**Req/CA:** §7.2 (Citas, ficha, Inicio, Mensajes, plantillas), CA-7 y CA-15 en pantalla, D-25 (390×844 por `devices['iPhone 13']`), decisión 11 (sin envío en e2e).

**Files:**
- Create: `tests/e2e/v5-citas.spec.ts`

**Interfaces:**
- Consumes: `login`, `createDraftAndOpen`, `test` (`tests/e2e/helpers.ts`); textos de las Tasks 9–12.

- [ ] **Step 1: Escribir el e2e**

Crea `tests/e2e/v5-citas.spec.ts`:

```ts
import { expect, type Page } from '@playwright/test'
import { MESSAGE_TEMPLATE_DEFAULTS } from '@/modules/notifications/domain/templates'
import { createDraftAndOpen, login, test } from './helpers'

/** Fecha local de la empresa (America/Tijuana, la zona por defecto) a `days` de hoy. */
function localDate(days: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + days * 86_400_000))
}

/** Teléfonos 66455506xx: no los usa ningún otro e2e. Los borradores no ocupan fecha. */
async function appointmentFromCustomer(
  page: Page,
  p: { name: string; phone: string; date: string; time: string },
): Promise<string> {
  await createDraftAndOpen(page, { name: p.name, phone: p.phone, date: '2027-03-15' })
  await page.goto(`/clientes?q=${p.phone}`)
  await page.getByRole('link', { name: new RegExp(p.name) }).click()
  await page.getByRole('link', { name: 'Nueva cita' }).click()
  await expect(page.getByText(`Cliente: ${p.name}`)).toBeVisible()
  await page.getByLabel('Fecha', { exact: true }).fill(p.date)
  await page.getByLabel('Hora', { exact: true }).fill(p.time)
  await page.getByRole('button', { name: 'Agendar cita' }).click()
  await expect(page.getByRole('heading', { name: p.name })).toBeVisible()
  return page.url()
}

test('desde la ficha: nueva cita → aparece en Citas y en Próximas citas de Inicio', async ({ page }) => {
  await login(page)
  const date = localDate(2)
  await appointmentFromCustomer(page, { name: 'Cliente Cita Uno', phone: '6645550601', date, time: '17:00' })
  await expect(page.getByText('Estado: Programada')).toBeVisible()
  await page.goto(`/citas?vista=semana&fecha=${date}`)
  await expect(page.getByRole('link', { name: /17:00 · Cliente Cita Uno/ })).toBeVisible()
  await page.goto('/inicio')
  await expect(page.getByRole('region', { name: 'Próximas citas' }).getByText('Cliente Cita Uno')).toBeVisible()
})

test('reprogramar y cancelar: Mensajes muestra cancelados y el aviso de reprogramación', async ({ page }) => {
  await login(page)
  const url = await appointmentFromCustomer(page, {
    name: 'Cliente Cita Dos',
    phone: '6645550602',
    date: localDate(3),
    time: '11:00',
  })
  await page.getByRole('button', { name: 'Reprogramar' }).click()
  await page.getByLabel('Nueva fecha').fill(localDate(4))
  await page.getByLabel('Nueva hora').fill('12:00')
  await page.getByRole('button', { name: 'Guardar nueva hora' }).click()
  await expect(page.getByText(/· 12:00 · 60 min/)).toBeVisible()

  const mine = (p: Page) => p.getByRole('listitem').filter({ hasText: 'Cita de Cliente Cita Dos' })
  await page.goto('/mensajes?estado=cancelados')
  await expect(mine(page).filter({ hasText: 'Motivo: Cita reprogramada' })).toHaveCount(4)
  await page.goto('/mensajes?estado=pendientes')
  await expect(mine(page).filter({ hasText: 'Reprogramación' })).toHaveCount(1)

  await page.goto(url)
  await page.getByRole('button', { name: 'Cancelar cita' }).click()
  await expect(page.getByText(/Los avisos pendientes no se enviarán/)).toBeVisible()
  await page.getByLabel('Motivo de la cancelación').fill('El cliente pospuso su visita')
  await page.getByRole('button', { name: 'Sí, cancelar la cita' }).click()
  await expect(page.getByText('Estado: Cancelada')).toBeVisible()
  await page.goto('/mensajes?estado=cancelados')
  await expect(mine(page).filter({ hasText: 'Motivo: Cita cancelada' })).toHaveCount(4)
})

test('CA-15 en pantalla: una cita encimada pide motivo y se agenda con permiso', async ({ page }) => {
  await login(page)
  const date = localDate(5)
  await appointmentFromCustomer(page, { name: 'Cliente Cita Tres', phone: '6645550603', date, time: '10:00' })
  await page.goto('/citas/nueva')
  await page.getByLabel('Nombre').fill('Cliente Cita Cuatro')
  await page.getByLabel('Teléfono').fill('6645550604')
  await page.getByLabel('Fecha', { exact: true }).fill(date)
  await page.getByLabel('Hora', { exact: true }).fill('10:30')
  await page.getByRole('button', { name: 'Agendar cita' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Se encima con otra cita' })).toBeVisible()
  await page.getByLabel('Motivo para encimar').fill('El cliente llega temprano')
  await page.getByRole('button', { name: 'Agendar de todos modos' }).click()
  await expect(page.getByRole('heading', { name: 'Cliente Cita Cuatro' })).toBeVisible()
  await expect(page.getByText('Encimada con permiso: El cliente llega temprano')).toBeVisible()
})

test('plantillas: P edita y apaga un aviso; una variable desconocida se rechaza', async ({ page }) => {
  await login(page)
  await page.goto('/configuracion/plantillas-whatsapp')
  const h1 = page.getByRole('region', { name: '1 hora antes' })
  const text = h1.getByLabel('Texto de "1 hora antes"')
  try {
    await text.fill('Hola {{cliente.rfc}}')
    await h1.getByRole('button', { name: 'Guardar' }).click()
    await expect(h1.getByRole('alert')).toHaveText('Variable desconocida: {{cliente.rfc}}')

    await text.fill('Recordatorio: {{cliente.nombre}} en una hora.')
    await expect(h1.getByText('Recordatorio: María Fernanda López en una hora.')).toBeVisible()
    await h1.getByLabel('Habilitada').uncheck()
    await h1.getByRole('button', { name: 'Guardar' }).click()
    await expect(h1.getByRole('status')).toHaveText('Guardado')
    await page.reload()
    await expect(page.getByRole('region', { name: '1 hora antes' }).getByLabel('Habilitada')).not.toBeChecked()
  } finally {
    await page.goto('/configuracion/plantillas-whatsapp')
    const restore = page.getByRole('region', { name: '1 hora antes' })
    await restore.getByLabel('Texto de "1 hora antes"').fill(MESSAGE_TEMPLATE_DEFAULTS['appointment.h1'])
    await restore.getByLabel('Habilitada').check()
    await restore.getByRole('button', { name: 'Guardar' }).click()
    await expect(restore.getByRole('status')).toHaveText('Guardado')
  }
})
```

Si el import `@/modules/notifications/domain/templates` no resuelve en Playwright, cópialo como constante local en el spec (el texto de `appointment.h1`) y anótalo en el informe.

- [ ] **Step 2: Ejecutar el e2e completo**

Run: `pnpm test:e2e`
Expected: todo en verde, incluidas las specs de V2–V4b. Si una spec anterior falla por "Más" habilitado o por texto duplicado, **no** la cambies: avisa al coordinador con la salida.

- [ ] **Step 3: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add tests/e2e/v5-citas.spec.ts
git commit -m "test(e2e): citas desde la ficha, reprogramar, cancelar, encimar con permiso y plantillas

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Puerta de V5 y revisión renderizada con los tres roles (CA-25)

**Req/CA:** puerta del alcance, CA-1, CA-7, CA-15, CA-19, CA-23, CA-25.

**Files:** ninguno de código. El ejecutor **no** edita `docs/status.md`: entrega el informe al coordinador.

- [ ] **Step 1: Verificación automática completa**

Run, en este orden y sin correr e2e y db a la vez:

```bash
pnpm check:versions
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
pnpm test:e2e
pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma
```

Expected: todo exit 0 (warnings previos: `prettier.config.mjs` y `jsx-a11y/alt-text` en los layouts de react-pdf); `migrate diff` → `No difference detected.` Anota los conteos exactos de cada suite.

- [ ] **Step 2: Comprobaciones de alcance**

Run:

```bash
git diff --stat main..HEAD -- prisma/migrations
grep -rn "WHATSAPP_PROVIDER\|LEBYTEK_API_TOKEN" src/app || echo "sin secretos en src/app"
git diff --stat main..HEAD -- AGENTS.md docs/status.md docs/decisions.md docs/agent docs/superpowers/specs docs/superpowers/plans
```

Expected: una sola carpeta nueva `*_v5_appointments_messages`; ninguna referencia a variables del proveedor en `src/app`; el último `diff --stat` vacío.

- [ ] **Step 3: Datos para el recorrido**

Con `pnpm dev` (si el puerto 3000 está ocupado por otro worktree, usa otro puerto con `BETTER_AUTH_URL`/`APP_URL` iguales a esa URL) y `pnpm worker` con `WHATSAPP_PROVIDER=fake`, con propietario, una administradora y una vendedora asignadas al mismo salón (acceso con `pnpm cli reset-access --email <correo>`; teléfono de la vendedora en Equipo), prepara:

1. Citas de la vendedora en dos días de la semana (una sin salón), una de la administradora y una con cliente de nombre largo ("María Fernanda de la Garza Villarreal y Familia").
2. Una cita a 20 min (avisos `TOO_LATE`), una reprogramada con avisos ya enviados (stale) y una cancelada.
3. Un aviso `FAILED` y uno `UNCERTAIN` (SQL sobre `outbound_messages`, o con el FakeProvider guionado desde una prueba), para Reintentar y conciliar.
4. 30 o más avisos en una pestaña de Mensajes (contenido extenso).
5. Una plantilla deshabilitada y otra dirigida a Ambos.
6. El módulo `notifications` apagado y luego encendido otra vez (Apariencia → Módulos).

- [ ] **Step 4: Recorrido renderizado**

En Chromium, a 390×844 y a 1280×900, con cada rol, guardando capturas y la salida de cada script:

- **Más:** Citas para los tres; Mensajes solo P/A y con el módulo encendido; Configuración solo P.
- **Citas:** día/semana, anterior/siguiente/hoy; V ve solo las suyas; P/A filtran por vendedor; vacío con "Agenda una"; nombre largo sin desborde.
- **Nueva cita:** desde la ficha con el cliente puesto; alta rápida con coincidencias por teléfono y "Usar este cliente"; aviso "No recibirá avisos" con vendedor sin teléfono; solapamiento: V ve "Elige otra hora", P/A ven "Motivo para encimar" y "Agendar de todos modos"; error del servidor visible y botón rehabilitado; nada de éxito antes de la respuesta.
- **Detalle:** Reprogramar, Editar datos, Cambiar vendedor (solo P/A), Cancelar con resumen, "Marcar realizada"/"No asistió" solo desde la hora de inicio; avisos con estado, motivo y "La cita cambió después del envío" (solo P/A).
- **Ficha de cliente:** sección Citas con lista y "Nueva cita"; vacío "Sin citas en tus salones".
- **Inicio:** "Próximas citas" con 5 o menos; vacío "Sin citas próximas".
- **Mensajes:** las seis pestañas; Reintentar en Fallidos; "Confirmar enviado" con nota y "Reenviar como nuevo" en Inciertos, con resumen; con el worker en marcha, un aviso pasa de Pendientes a Aceptados y a Enviados; 30+ avisos sin desborde.
- **Plantillas de WhatsApp (P):** variables que se insertan, vista previa, destinatarios, habilitada, error de variable desconocida; con el módulo apagado, el aviso "Los mensajes están apagados".
- **Equipo (P):** teléfono por usuario, guardar y borrar.
- **Módulo apagado:** Mensajes y Plantillas desaparecen de la navegación; `/mensajes` responde 404; las citas siguen funcionando y no nacen avisos.
- **Desbordes y tamaño:** nada se desborda a 390 px (comprueba el contenedor `main`, que es el que hace scroll); botones de al menos 44 px; estados en texto además de color.

- [ ] **Step 5: Informe al coordinador**

Entrega:
- Los commits (`git log --oneline main..HEAD`) y los resultados exactos del Step 1.
- La salida del Step 2.
- Las observaciones del Step 4 por rol y tamaño, con rutas de capturas y logs; las combinaciones que no cubriste, dichas explícitamente.
- Las desviaciones respecto al plan y cualquier prueba anterior que hubo que tocar, y por qué.

No marques V5 como terminada: la cierra el coordinador. Quedan para su cierre:
- Anotar en el spec las decisiones `[spec]` del alcance (3, 5, 6, 7, 8, 9, 10, 15).
- Anotar las acciones `appointment.write` / `appointment.manage` y los scopes nuevos de §5.5.
