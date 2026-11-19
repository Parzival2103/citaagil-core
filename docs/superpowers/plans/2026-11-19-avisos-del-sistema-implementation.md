# Avisos del sistema al grupo de WhatsApp — plan de implementación

> **Para agentes ejecutores:** usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans`. Los pasos usan casillas (`- [ ]`). Lee `AGENTS.md` y el spec antes de empezar. No reescribas este plan: si algo no cuadra con el código, repórtalo.

**Objetivo:** cuando alguien registra un evento, un abono, un gasto o cambia los detalles de un evento, llega un aviso de WhatsApp a un grupo que el operador configura desde la consola.

**Arquitectura:** tabla propia `system_notifications` + cola pg-boss propia (`notifications.system.*`). El caso de uso inserta el aviso y encola el trabajo **en su misma transacción** (`enqueueInTx`); el worker lo envía fuera de la transacción por el proveedor activo. El grupo vive en `WHATSAPP_GROUP_ID` (env opcional), que la consola escribe con un modo «solo grupo» de `whatsapp-remote.sh`. No se toca `outbound_messages` ni los avisos de citas.

**Stack:** Next.js 16, Prisma 7.10.0 exacto, PostgreSQL, pg-boss, Vitest (`--project unit|db`), Playwright, scripts bash y la consola Node (`scripts/ops/consola/*.mjs`).

**Spec:** `docs/superpowers/specs/2026-11-19-avisos-del-sistema-design.md` (decisiones D-1 a D-8, textos §6, grupo §7, proveedores §8, pantalla §9).

## Prerrequisitos (verifica antes de empezar el Lote 1)

1. **Debe estar en `main` el PR de `fix/mensajes-formato`** (formato de los avisos de citas). Trae `formatDayMonthDate` y `formatTime12h` en `src/lib/calendar-format.ts`, que este plan usa. Comprueba: `git grep -n "export function formatDayMonthDate" src/lib/calendar-format.ts`. Si no está, **detente** y avisa al coordinador (no copies las ayudas aquí).
2. **Lote L-0005 de la bandeja** (bloqueo de fecha en Datos) puede crear `src/usecases/update-event-data.ts`. Antes de la Tarea 2.5 mira `ls src/usecases/update-event-data.ts`; la tarea dice qué hacer en cada caso.
3. Entorno: `export PATH="$HOME/.local/node/bin:$PWD/node_modules/.bin:$PATH"`; si `pnpm` no responde usa `npx -y pnpm@12.11.2`. Pruebas de BD con PostgreSQL real (`pnpm db:up`). El puerto 3100 y la base `citaagil_test` son compartidos: no corras E2E de dos lotes a la vez.

## Restricciones globales (valen para todas las tareas)

- Una instalación = una empresa. Sin `tenant_id` ni feature flags. Los avisos del sistema solo existen con el plan Max (`notificationsOn()`).
- Dinero: `bigint` en centavos; en JSON y en `payload` va **como cadena**; formato con `formatMoney`. Prohibido `number` para importes.
- Tiempo: solo `src/lib/time` y `src/lib/calendar-format`. Nada de `new Date(y, m, d)`.
- Capas: Server Action → `requireCtx()` → caso de uso → `Result`. `src/modules/<m>` no importa el `service.ts` de otro módulo ni escribe tablas ajenas; solo `src/usecases/*` coordinan varios módulos con la misma `tx`.
- Llamadas externas (proveedor) **fuera** de la transacción. Idempotencia en mutaciones monetarias (ya la dan `withIdempotency` y `dedupe_key`).
- Prisma 7.10.0 exacto (`prisma`, `@prisma/client`, `@prisma/adapter-pg`). Una migración por tarea; no se edita una migración aplicada.
- UI: tokens semánticos, español, táctil ≥ 44 px, etiqueta además de color, nunca éxito antes de confirmar en servidor (D-25). Pantalla de negocio = revisión renderizada a 390 y 1280 px.
- Sin borrado físico de históricos (`system_notifications` lleva el trigger `forbid_history_delete`).
- Cada tarea cita su `D-x` del spec. Cada lote cierra con: prueba del riesgo en verde, `pnpm typecheck`, lint de los archivos tocados, `prettier --check`, `pnpm docs:check`, `pnpm build` y un commit por tarea (`feat|fix|test|docs(avisos): …`) en la rama del lote. **Sin PR, sin merge, sin deploy.** No edites `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni el spec `2026-10-12-…` (anota lo que haya que cambiar en tu reporte).

## Mapa de archivos

**Crear**
- `src/modules/notifications/domain/group-id.ts` — validador del id de grupo.
- `prisma/migrations/20261120120000_system_notifications/migration.sql` — tabla, restricciones, trigger.
- `src/modules/system-notifications/domain/payload.ts` — tipos del `payload` por aviso.
- `src/modules/system-notifications/domain/render.ts` — texto fijo de los cuatro avisos (puro).
- `src/modules/system-notifications/service.ts` — insertar con dedupe.
- `src/modules/system-notifications/queries.ts` — lista para la pantalla.
- `src/usecases/send-system-notification.ts` — envío al grupo (fases 1-3 como `send-reminder`).
- `src/usecases/poll-system-notification.ts` — consulta de estado y conciliación diaria.
- `src/usecases/system-notify.ts` — ayudas que llaman los casos de uso (`notify…InTx`).
- `src/jobs/handlers/system-notifications.ts` — handlers de la cola.
- `src/app/(app)/mensajes/avisos-del-grupo/page.tsx` (+ componentes) — pantalla de solo lectura.
- Pruebas: `tests/unit/group-id.test.ts`, `tests/unit/system-notifications-render.test.ts`, `tests/db/system-notifications-*.test.ts`, `scripts/ops/tests/` (casos nuevos).

**Modificar**
- `prisma/schema.prisma`, `src/lib/config.ts`, `.env.example`, `src/modules/notifications/providers/greenapi.ts`, `src/jobs/queues.ts`, `src/jobs/boss.ts`, `src/jobs/worker.ts`, `src/jobs/handlers/reminders.ts` (conciliación), `src/modules/events/service.ts` (gancho opcional), los casos de uso disparadores, `src/cli/commands/whatsapp.ts`, `scripts/ops/whatsapp-remote.sh`, `scripts/ops/consola/{acciones,paginas,fichas}.mjs`, `src/app/(app)/mensajes/page.tsx`, y los docs de §15 del spec.

## Orden y paralelismo

`Lote 1` primero. Después `Lote 2`, `Lote 3` y `Lote 4` pueden ir en paralelo salvo choque de archivos (el 2 toca casos de uso; el 3, scripts y consola; el 4, solo `src/app/(app)/mensajes` y consultas). Un lote por rama: `cursor/avisos-base`, `cursor/avisos-disparadores`, `cursor/avisos-consola`, `cursor/avisos-pantalla`.

---

# LOTE 1 — Base

## Tarea 1.1: Variable `WHATSAPP_GROUP_ID` y su validador (D-1, D-8)

**Files:**
- Create: `src/modules/notifications/domain/group-id.ts`, `tests/unit/group-id.test.ts`
- Modify: `src/lib/config.ts`, `.env.example`, `tests/unit/config.test.ts`
- Revisar dónde aparecen `WHATSAPP_PROVIDER`/`GREENAPI_*` fuera del código (`git grep -n "GREENAPI_API_URL" -- ':!src' ':!tests' ':!docs'`: `Dockerfile`, plantilla de `.env` del instalador, `docker-compose`) y agregar `WHATSAPP_GROUP_ID` solo donde esas variables ya estén listadas, siempre opcional/comentada.

**Interfaces — Produces:**
- `GROUP_CHAT_ID: RegExp` y `isGroupChatId(value: string): boolean` en `group-id.ts`.
- `env.WHATSAPP_GROUP_ID: string | undefined`.

- [ ] **Paso 1: prueba que falla**

```ts
// tests/unit/group-id.test.ts
import { describe, expect, it } from 'vitest'
import { isGroupChatId } from '@/modules/notifications/domain/group-id'

describe('isGroupChatId', () => {
  it.each(['120363430624584328@g.us', '5216641234567-1612345678@g.us'])('acepta %s', (v) => {
    expect(isGroupChatId(v)).toBe(true)
  })
  it.each([
    '',
    '120363430624584328',
    '120363430624584328@c.us',
    '@g.us',
    'abc@g.us',
    '1203634306 24584328@g.us',
    '120363430624584328@g.us ',
    "120363430624584328@g.us'",
  ])('rechaza %j', (v) => {
    expect(isGroupChatId(v)).toBe(false)
  })
})
```

- [ ] **Paso 2: verlo fallar** — `pnpm exec vitest run --project unit tests/unit/group-id.test.ts` → FAIL (módulo inexistente).

- [ ] **Paso 3: implementar**

```ts
// src/modules/notifications/domain/group-id.ts
/** Id de grupo de WhatsApp: dígitos, opcionalmente `-` y más dígitos, y `@g.us` (spec §7). */
export const GROUP_CHAT_ID = /^\d{8,}(-\d+)?@g\.us$/

export function isGroupChatId(value: string): boolean {
  return GROUP_CHAT_ID.test(value)
}
```

- [ ] **Paso 4: la configuración.** En `src/lib/config.ts`, junto a `WHATSAPP_HTTP_TIMEOUT_MS`, agrega al esquema `WHATSAPP_GROUP_ID: z.string().regex(GROUP_CHAT_ID, 'WHATSAPP_GROUP_ID debe terminar en @g.us').optional()` (importa `GROUP_CHAT_ID`). En `parseEnv`, **después** del bloque `rehearsal` y junto a las comprobaciones de proveedor, rechaza el grupo con Lebytek:

```ts
  if (e.WHATSAPP_GROUP_ID && e.WHATSAPP_PROVIDER === 'lebytek') {
    throw new Error(
      'Configuración inválida: WHATSAPP_GROUP_ID solo funciona con WHATSAPP_PROVIDER=greenapi o fake',
    )
  }
```
En `.env.example`: `# WHATSAPP_GROUP_ID=120363430624584328@g.us` junto a las demás de WhatsApp.

- [ ] **Paso 5: pruebas de configuración** en `tests/unit/config.test.ts` (sigue el estilo de las pruebas vecinas de `parseEnv`): (a) sin la variable el valor es `undefined`; (b) con `greenapi` y un grupo válido pasa; (c) con un valor inválido lanza «WHATSAPP_GROUP_ID debe terminar en @g.us»; (d) con `lebytek` y grupo lanza el error de arriba; (e) con `fake` y grupo pasa.

- [ ] **Paso 6: verde** — `pnpm exec vitest run --project unit tests/unit/group-id.test.ts tests/unit/config.test.ts`.

- [ ] **Paso 7: commit** — `git add -A && git commit -m "feat(avisos): variable WHATSAPP_GROUP_ID y su validador"`.

## Tarea 1.2: Green API manda a un grupo (D-1, spec §8)

**Files:**
- Modify: `src/modules/notifications/providers/greenapi.ts` (función `send`), `tests/unit/greenapi-provider.test.ts`
- Revisar: `src/modules/notifications/providers/fake.ts` (debe aceptar un `to` de grupo; si valida teléfono, relajarlo solo para `isGroupChatId`).

**Interfaces — Consumes:** `isGroupChatId` (1.1).

- [ ] **Paso 1: pruebas que fallan** en `tests/unit/greenapi-provider.test.ts` (usa los asistentes `withSteps`, `send`, `methods` y `exists` del archivo):

```ts
describe('GreenApiProvider.send: grupos', () => {
  const G = '120363430624584328@g.us'

  it('manda tal cual al grupo, sin comprobar el número', async () => {
    const { p, calls } = withSteps([{ status: 200, body: { idMessage: 'A' } }])
    expect(await send(p, G)).toEqual({ kind: 'accepted', providerMessageId: `${G}|A` })
    expect(methods(calls)).toEqual(['sendMessage'])
    expect(calls[0]!.body).toEqual({ chatId: G, message: 'Hola' })
  })

  it('un 5xx del grupo sigue siendo transient', async () => {
    const { p } = withSteps([{ status: 503 }])
    expect(await send(p, G)).toEqual({ kind: 'transient', detail: 'HTTP 503' })
  })

  it('el estado se consulta con el chatId del grupo', async () => {
    const { p, calls } = withSteps([{ status: 200, body: { statusMessage: 'delivered' } }])
    expect(await p.getStatus(`${G}|A`)).toBe('sent')
    expect(calls[0]!.body).toEqual({ chatId: G, idMessage: 'A' })
  })
})
```

- [ ] **Paso 2: fallan** — `pnpm exec vitest run --project unit tests/unit/greenapi-provider.test.ts` (hoy el grupo pasa por `candidatesOf` y se rompe).

- [ ] **Paso 3: implementar.** En `send`, antes de resolver candidatos, desvía los grupos. Sustituye el bloque que calcula `candidates`/`target`/`chatId` por:

```ts
    async send(input: SendInput): Promise<SendResult> {
      let chatId: string
      if (isGroupChatId(input.to)) {
        chatId = input.to
      } else {
        const candidates = candidatesOf(input.to)
        const memo = candidates.join(',')
        let target: string | null = resolved.get(memo) ?? null
        if (target === null && candidates.length === 1) {
          target = candidates[0]!
        } else if (target === null) {
          for (const candidate of candidates) {
            const found = await lookup(candidate, input.timeoutMs)
            if (found.kind === 'failed') return found.result
            if (found.kind === 'found') {
              target = candidate
              if (resolved.size >= 500) resolved.clear()
              resolved.set(memo, candidate)
              break
            }
          }
          if (target === null)
            return {
              kind: 'rejected',
              code: 'INVALID_RECIPIENT',
              detail: 'El número no tiene WhatsApp',
            }
        }
        chatId = `${target}@c.us`
      }
      let res: Response
```
(el resto de `send`, desde `let res: Response`, queda igual). Importa `isGroupChatId` de `../domain/group-id`.

- [ ] **Paso 4: verde** — la misma orden; además `pnpm exec vitest run --project unit tests/unit/cli-whatsapp.test.ts`.

- [ ] **Paso 5: fake.** `git grep -n "to" src/modules/notifications/providers/fake.ts` y confirma que registrar un `to` con `@g.us` no lanza; si lanza, agrega la excepción mínima y una prueba en `tests/unit/` (o en la prueba de fake que ya exista).

- [ ] **Paso 6: commit** — `git commit -am "feat(avisos): Green API envía a un grupo sin comprobar prefijo"`.

## Tarea 1.3: Tabla `system_notifications` y modelo Prisma (D-7, spec §4.3)

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261120120000_system_notifications/migration.sql`, `tests/db/system-notifications-table.test.ts`

> Un solo integrador toca schema y migraciones. La marca de tiempo debe ser posterior a la última migración de `main` (`ls prisma/migrations | tail -3`); si ya hay una más nueva, usa un valor mayor.

- [ ] **Paso 1: prueba que falla** (`tests/db/system-notifications-table.test.ts`). Usa `prisma` y el patrón de `tests/db/appointments-schema.test.ts` para limpiar:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'

const base = {
  kind: 'event.created',
  payload: { kind: 'event.created' },
  dedupeKey: 'event:e1',
  providerIdempotencyKey: 'k1',
}

describe('system_notifications', () => {
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('ALTER TABLE system_notifications DISABLE TRIGGER USER')
    await prisma.$executeRawUnsafe('DELETE FROM system_notifications')
    await prisma.$executeRawUnsafe('ALTER TABLE system_notifications ENABLE TRIGGER USER')
  })

  it('acepta los cuatro tipos y empieza PENDING', async () => {
    for (const kind of ['event.created', 'payment.registered', 'expense.registered', 'event.changed']) {
      const row = await prisma.systemNotification.create({
        data: { ...base, kind, dedupeKey: `d:${kind}`, providerIdempotencyKey: `k:${kind}` },
      })
      expect(row.status).toBe('PENDING')
      expect(row.attempts).toBe(0)
    }
  })

  it('rechaza un tipo desconocido', async () => {
    await expect(
      prisma.systemNotification.create({ data: { ...base, kind: 'otro' } }),
    ).rejects.toThrow()
  })

  it('dedupe_key es único', async () => {
    await prisma.systemNotification.create({ data: base })
    await expect(prisma.systemNotification.create({ data: base })).rejects.toThrow()
  })

  it('no se puede borrar (histórico)', async () => {
    const row = await prisma.systemNotification.create({ data: base })
    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM system_notifications WHERE id = '${row.id}'`),
    ).rejects.toThrow(/Histórico/)
  })
})
```

- [ ] **Paso 2:** `pnpm exec vitest run --project db tests/db/system-notifications-table.test.ts` → FAIL (la tabla no existe).

- [ ] **Paso 3: modelo en `prisma/schema.prisma`** (junto a `OutboundMessage`):

```prisma
model SystemNotification {
  id                     String        @id @default(uuid(7))
  kind                   String
  eventId                String?       @map("event_id")
  payload                Json
  dedupeKey              String        @unique @map("dedupe_key")
  status                 MessageStatus @default(PENDING)
  providerIdempotencyKey String        @map("provider_idempotency_key")
  providerMessageId      String?       @map("provider_message_id")
  renderedBody           String?       @map("rendered_body")
  attempts               Int           @default(0)
  firstAttemptAt         DateTime?     @map("first_attempt_at")
  lastErrorKind          String?       @map("last_error_kind")
  lastErrorDetail        String?       @map("last_error_detail")
  claimedAt              DateTime?     @map("claimed_at")
  acceptedAt             DateTime?     @map("accepted_at")
  sentAt                 DateTime?     @map("sent_at")
  createdAt              DateTime      @default(now()) @map("created_at")
  updatedAt              DateTime      @updatedAt @map("updated_at")

  @@index([status, createdAt])
  @@index([eventId])
  @@map("system_notifications")
}
```

- [ ] **Paso 4: migración** (a mano, sin cambios en otras tablas). Genera el esqueleto con `pnpm exec prisma migrate dev --create-only --name system_notifications`, revisa que solo cree esta tabla, y deja el SQL así (ajusta el nombre de carpeta si Prisma lo generó distinto):

```sql
-- Avisos del sistema al grupo de WhatsApp (diseño avisos-del-sistema §4.3).
CREATE TABLE "system_notifications" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "event_id" TEXT,
  "payload" JSONB NOT NULL,
  "dedupe_key" TEXT NOT NULL,
  "status" "MessageStatus" NOT NULL DEFAULT 'PENDING',
  "provider_idempotency_key" TEXT NOT NULL,
  "provider_message_id" TEXT,
  "rendered_body" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "first_attempt_at" TIMESTAMP(3),
  "last_error_kind" TEXT,
  "last_error_detail" TEXT,
  "claimed_at" TIMESTAMP(3),
  "accepted_at" TIMESTAMP(3),
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "system_notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "system_notifications_attempts_nonneg" CHECK ("attempts" >= 0),
  CONSTRAINT "system_notifications_kind_known" CHECK (
    "kind" IN ('event.created', 'payment.registered', 'expense.registered', 'event.changed')
  )
);
CREATE UNIQUE INDEX "system_notifications_dedupe_key_key" ON "system_notifications"("dedupe_key");
CREATE INDEX "system_notifications_status_created_at_idx" ON "system_notifications"("status", "created_at");
CREATE INDEX "system_notifications_event_id_idx" ON "system_notifications"("event_id");

-- §5.2: los avisos son históricos; nunca se borran (la función ya existe desde V5).
CREATE TRIGGER system_notifications_no_delete BEFORE DELETE ON "system_notifications"
  FOR EACH ROW EXECUTE FUNCTION forbid_history_delete();
```

- [ ] **Paso 5:** `pnpm exec prisma generate`; `pnpm exec vitest run --project db tests/db/system-notifications-table.test.ts` → PASS. Corre también `tests/db/health.test.ts` y `tests/db/appointments-schema.test.ts` (no deben cambiar).

- [ ] **Paso 6: commit** — `git add -A && git commit -m "feat(avisos): tabla system_notifications"`.

## Tarea 1.4: Tipos del `payload` y textos fijos (D-2 a D-5, spec §6)

**Files:**
- Create: `src/modules/system-notifications/domain/payload.ts`, `src/modules/system-notifications/domain/render.ts`, `tests/unit/system-notifications-render.test.ts`

**Interfaces — Produces:**

```ts
// payload.ts
export type EventRef = {
  customerName: string
  customerPhone: string | null // 10 dígitos o null
  eventDate: string // YYYY-MM-DD local
  venueName: string
  eventType: string | null
  status: 'DRAFT' | 'QUOTED' | 'HOLD' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED' | 'COMPLETED'
}
export type EventChange =
  | { field: 'date'; before: string; after: string } // ISO local
  | { field: 'total'; before: string; after: string } // centavos, cadena
  | { field: 'time' | 'venue' | 'attendees' | 'line'; before: string | null; after: string | null } // texto legible
  | { field: 'cancelled' }
export type SystemNotificationPayload =
  | { kind: 'event.created'; actor: string; event: EventRef }
  | {
      kind: 'payment.registered'
      actor: string
      event: EventRef
      amount: string
      method: 'CASH' | 'TRANSFER' | 'OTHER'
      collected: string
      contracted: string
      pending: string
      confirmed: boolean
    }
  | { kind: 'expense.registered'; actor: string; concept: string; amount: string; event: EventRef | null }
  | { kind: 'event.changed'; actor: string; event: EventRef; changes: EventChange[] }
export type SystemNotificationKind = SystemNotificationPayload['kind']
export const SYSTEM_NOTIFICATION_KINDS: readonly SystemNotificationKind[] = [
  'event.created', 'payment.registered', 'expense.registered', 'event.changed',
]
// render.ts
export function renderSystemNotification(p: SystemNotificationPayload): string
export const SYSTEM_NOTIFICATION_LABEL: Record<SystemNotificationKind, string>
```

- [ ] **Paso 1: pruebas que fallan** (`tests/unit/system-notifications-render.test.ts`). Fija los textos exactos:

```ts
import { describe, expect, it } from 'vitest'
import { renderSystemNotification } from '@/modules/system-notifications/domain/render'
import type { EventRef } from '@/modules/system-notifications/domain/payload'

const event: EventRef = {
  customerName: 'María López',
  customerPhone: '6645550101',
  eventDate: '2026-12-12',
  venueName: 'Salón Jardín',
  eventType: 'Boda',
  status: 'DRAFT',
}

describe('renderSystemNotification', () => {
  it('evento registrado', () => {
    expect(renderSystemNotification({ kind: 'event.created', actor: 'Laura', event })).toBe(
      [
        '🆕 Nuevo evento registrado',
        '',
        '📌 Boda · Borrador',
        '👤 María López · (664) 555-0101',
        '🗓️ sábado 12 de diciembre',
        '🗺️ Salón Jardín',
        '✍️ Registró: Laura',
      ].join('\n'),
    )
  })

  it('evento sin tipo ni teléfono omite esas partes', () => {
    const text = renderSystemNotification({
      kind: 'event.created',
      actor: 'Laura',
      event: { ...event, eventType: null, customerPhone: null },
    })
    expect(text).toContain('📌 Borrador')
    expect(text).toContain('👤 María López\n')
    expect(text).not.toMatch(/undefined|null/)
  })

  it('abono que confirma el evento', () => {
    expect(
      renderSystemNotification({
        kind: 'payment.registered',
        actor: 'Laura',
        event,
        amount: '500000',
        method: 'TRANSFER',
        collected: '500000',
        contracted: '2000000',
        pending: '1500000',
        confirmed: true,
      }),
    ).toBe(
      [
        '💰 Nuevo abono registrado',
        '',
        '👤 María López · sábado 12 de diciembre',
        '💵 Abono: $5,000.00 (Transferencia)',
        '📊 Pagado $5,000.00 de $20,000.00 · Pendiente $15,000.00',
        '✅ El evento quedó confirmado',
        '✍️ Registró: Laura',
      ].join('\n'),
    )
  })

  it('abono que no confirma no dice "confirmado"', () => {
    const text = renderSystemNotification({
      kind: 'payment.registered', actor: 'Laura', event, amount: '100000', method: 'CASH',
      collected: '100000', contracted: '2000000', pending: '1900000', confirmed: false,
    })
    expect(text).not.toContain('confirmado')
  })

  it('gasto con y sin evento', () => {
    const con = renderSystemNotification({
      kind: 'expense.registered', actor: 'Laura', concept: 'Renta de sillas', amount: '85000', event,
    })
    expect(con).toBe(
      ['🧾 Nuevo gasto registrado', '', '📝 Renta de sillas', '💵 $850.00',
       '👤 Evento de María López · sábado 12 de diciembre', '✍️ Registró: Laura'].join('\n'),
    )
    const sin = renderSystemNotification({
      kind: 'expense.registered', actor: 'Laura', concept: 'Luz', amount: '85000', event: null,
    })
    expect(sin).not.toContain('Evento de')
  })

  it('cambio lista solo lo que cambió, con antes y después', () => {
    expect(
      renderSystemNotification({
        kind: 'event.changed', actor: 'Laura', event,
        changes: [
          { field: 'date', before: '2026-12-12', after: '2026-12-19' },
          { field: 'venue', before: 'Salón Jardín', after: 'Salón Terraza' },
        ],
      }),
    ).toBe(
      ['✏️ Cambio en el evento', '', '👤 María López',
       '🗓️ Fecha: sábado 12 de diciembre → sábado 19 de diciembre',
       '🗺️ Salón: Salón Jardín → Salón Terraza', '✍️ Cambió: Laura'].join('\n'),
    )
  })

  it('cambio de total y cancelación', () => {
    const text = renderSystemNotification({
      kind: 'event.changed', actor: 'Laura', event,
      changes: [{ field: 'total', before: '2000000', after: '2500000' }, { field: 'cancelled' }],
    })
    expect(text).toContain('💲 Total: $20,000.00 → $25,000.00')
    expect(text).toContain('🚫 Evento cancelado')
  })
})
```

- [ ] **Paso 2:** `pnpm exec vitest run --project unit tests/unit/system-notifications-render.test.ts` → FAIL.

- [ ] **Paso 3: implementar** `payload.ts` (los tipos de arriba, sin lógica) y `render.ts`. Reglas: encabezado; línea en blanco; una línea por dato; saltos `\n`; fechas con `formatDayMonthDate` (`src/lib/calendar-format`); teléfono con `formatMxPhone` solo si son 10 dígitos; dinero con `formatMoney(BigInt(valor))`; método con `PAYMENT_METHOD_LABEL` de `@/modules/payments/domain/labels` (verifica que `TRANSFER` dé «Transferencia»; si el rótulo existente es otro, **ajusta la prueba al rótulo real**, no el rótulo); estado del evento con `EVENT_STATUS_PAINT[status].label` de `@/modules/scheduling/status-paint` (`DRAFT` → «Borrador»). Nunca imprimas `null`/`undefined`: arma las líneas con una lista y `filter(Boolean)`. `SYSTEM_NOTIFICATION_LABEL` = `{ 'event.created': 'Evento registrado', 'payment.registered': 'Abono registrado', 'expense.registered': 'Gasto registrado', 'event.changed': 'Cambio de detalles' }`.

```ts
// src/modules/system-notifications/domain/render.ts
import { formatDayMonthDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { formatMxPhone } from '@/lib/phone-mx'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import type {
  EventChange,
  EventRef,
  SystemNotificationKind,
  SystemNotificationPayload,
} from './payload'

export const SYSTEM_NOTIFICATION_LABEL: Record<SystemNotificationKind, string> = {
  'event.created': 'Evento registrado',
  'payment.registered': 'Abono registrado',
  'expense.registered': 'Gasto registrado',
  'event.changed': 'Cambio de detalles',
}

const money = (cents: string) => formatMoney(BigInt(cents))
const line = (icon: string, text: string | null | undefined) => (text ? `${icon} ${text}` : null)
const join = (head: string, rows: (string | null)[]) =>
  [head, '', ...rows.filter((r): r is string => r !== null)].join('\n')

function customerLine(e: EventRef): string {
  return e.customerPhone
    ? `${e.customerName} · ${formatMxPhone(e.customerPhone)}`
    : e.customerName
}

function changeLine(c: EventChange): string {
  switch (c.field) {
    case 'date':
      return `🗓️ Fecha: ${formatDayMonthDate(c.before)} → ${formatDayMonthDate(c.after)}`
    case 'total':
      return `💲 Total: ${money(c.before)} → ${money(c.after)}`
    case 'time':
      return `🕐 Horario: ${c.before ?? '—'} → ${c.after ?? '—'}`
    case 'venue':
      return `🗺️ Salón: ${c.before ?? '—'} → ${c.after ?? '—'}`
    case 'attendees':
      return `👥 Asistentes: ${c.before ?? '—'} → ${c.after ?? '—'}`
    case 'line':
      return `🧩 ${c.after ?? c.before ?? ''}`.trimEnd()
    case 'cancelled':
      return '🚫 Evento cancelado'
  }
}

export function renderSystemNotification(p: SystemNotificationPayload): string {
  switch (p.kind) {
    case 'event.created':
      return join('🆕 Nuevo evento registrado', [
        line('📌', [p.event.eventType, EVENT_STATUS_PAINT[p.event.status].label].filter(Boolean).join(' · ')),
        line('👤', customerLine(p.event)),
        line('🗓️', formatDayMonthDate(p.event.eventDate)),
        line('🗺️', p.event.venueName),
        line('✍️', `Registró: ${p.actor}`),
      ])
    case 'payment.registered':
      return join('💰 Nuevo abono registrado', [
        line('👤', `${p.event.customerName} · ${formatDayMonthDate(p.event.eventDate)}`),
        line('💵', `Abono: ${money(p.amount)} (${PAYMENT_METHOD_LABEL[p.method]})`),
        line('📊', `Pagado ${money(p.collected)} de ${money(p.contracted)} · Pendiente ${money(p.pending)}`),
        p.confirmed ? '✅ El evento quedó confirmado' : null,
        line('✍️', `Registró: ${p.actor}`),
      ])
    case 'expense.registered':
      return join('🧾 Nuevo gasto registrado', [
        line('📝', p.concept),
        line('💵', money(p.amount)),
        p.event
          ? line('👤', `Evento de ${p.event.customerName} · ${formatDayMonthDate(p.event.eventDate)}`)
          : null,
        line('✍️', `Registró: ${p.actor}`),
      ])
    case 'event.changed':
      return join('✏️ Cambio en el evento', [
        line('👤', p.event.customerName),
        ...p.changes.map(changeLine),
        line('✍️', `Cambió: ${p.actor}`),
      ])
  }
}
```

- [ ] **Paso 4: verde** y `pnpm typecheck`. **Paso 5: commit** — `git add -A && git commit -m "feat(avisos): tipos del payload y textos fijos de los cuatro avisos"`.

## Tarea 1.5: Servicio, cola y envío al grupo (D-6, D-7, spec §4.1, §11)

**Files:**
- Create: `src/modules/system-notifications/service.ts`, `src/usecases/send-system-notification.ts`, `src/usecases/poll-system-notification.ts`, `src/jobs/handlers/system-notifications.ts`, `tests/db/system-notifications-send.test.ts`
- Modify: `src/jobs/queues.ts`, `src/jobs/boss.ts` (`ensureQueues`), `src/jobs/worker.ts`, `src/jobs/handlers/reminders.ts` (conciliación diaria)

**Interfaces — Consumes:** `renderSystemNotification`, `SystemNotificationPayload` (1.4); `env.WHATSAPP_GROUP_ID` (1.1); modelo Prisma (1.3); `getWhatsAppProvider`, `notificationsOn`, `enqueueInTx`.

**Interfaces — Produces:**
- `QUEUES.systemNotificationsSend = 'notifications.system.send'`, `QUEUES.systemNotificationsStatus = 'notifications.system.status'`, `QUEUES.systemNotificationsDlq = 'notifications.system.dlq'`, y `SYSTEM_SEND_RETRY_LIMIT = 4`, `SYSTEM_STATUS_RETRY_LIMIT = 4`.
- `systemNotificationsService.insert(tx, input: { kind: SystemNotificationKind; eventId: string | null; payload: SystemNotificationPayload; dedupeKey: string }): Promise<{ id: string; created: boolean }>`
- `sendSystemNotification(ctx, id, opts: { finalAttempt: boolean }): Promise<SendOutcome>` (`SendOutcome` es el de `send-reminder`).
- `pollSystemNotification(ctx, id, opts)` y `reconcileSystemNotifications(ctx, now?)`.
- `SYSTEM_NOTIFICATIONS_ACTOR = 'worker:system-notifications'`.

- [ ] **Paso 1: servicio.** `src/modules/system-notifications/service.ts`. El insert usa `createMany({ skipDuplicates: true })` (genera `ON CONFLICT DO NOTHING`; **un `create` con violación única abortaría la transacción de Postgres**):

```ts
import { randomUUID } from 'node:crypto'
import type { Prisma, Tx } from '@/lib/db'
import type { SystemNotificationKind, SystemNotificationPayload } from './domain/payload'

export type InsertSystemNotification = {
  kind: SystemNotificationKind
  eventId: string | null
  payload: SystemNotificationPayload
  dedupeKey: string
}

export const systemNotificationsService = {
  /** `created: false` si el aviso ya existía (misma `dedupeKey`): el llamador no encola otro trabajo. */
  async insert(tx: Tx, input: InsertSystemNotification): Promise<{ id: string; created: boolean }> {
    const made = await tx.systemNotification.createMany({
      data: [
        {
          kind: input.kind,
          eventId: input.eventId,
          payload: input.payload as unknown as Prisma.InputJsonValue,
          dedupeKey: input.dedupeKey,
          providerIdempotencyKey: randomUUID(),
        },
      ],
      skipDuplicates: true,
    })
    const row = await tx.systemNotification.findUniqueOrThrow({
      where: { dedupeKey: input.dedupeKey },
      select: { id: true },
    })
    return { id: row.id, created: made.count === 1 }
  },
}
```

- [ ] **Paso 2: colas.** En `queues.ts` agrega a `QUEUES` los tres nombres y exporta `SYSTEM_SEND_RETRY_LIMIT = 4`, `SYSTEM_STATUS_RETRY_LIMIT = 4`. En `ensureQueues` (mismo patrón que `reminders*`):

```ts
  await boss.createQueue(QUEUES.systemNotificationsDlq, { retryLimit: 0 })
  await boss.createQueue(QUEUES.systemNotificationsSend, {
    retryLimit: SYSTEM_SEND_RETRY_LIMIT,
    retryBackoff: true,
    retryDelay: 30,
    retryDelayMax: 600,
    expireInSeconds: 120,
    deadLetter: QUEUES.systemNotificationsDlq,
  })
  await boss.createQueue(QUEUES.systemNotificationsStatus, {
    retryLimit: SYSTEM_STATUS_RETRY_LIMIT,
    retryBackoff: true,
    retryDelay: 60,
    expireInSeconds: 60,
  })
```

- [ ] **Paso 3: pruebas de BD del envío que fallan** (`tests/db/system-notifications-send.test.ts`). Modela el arranque en `tests/db/reminders-send.test.ts` (`resetFakeProvider`, `fakeCalls`, `scriptFakeSends`, `systemCtx`). Cada caso inserta con `systemNotificationsService.insert` dentro de `withTx` y llama a `sendSystemNotification`. Casos (cada uno con su aserción concreta):
  1. **Envía al grupo:** con `env.WHATSAPP_GROUP_ID` = `120363430624584328@g.us` (usa el mecanismo de las pruebas de `config`/`vi.stubEnv` que ya use el repo para `env`; si `env` se importa congelado, reimporta con `vi.resetModules()` como hacen las pruebas de plan) el resultado es `accepted`, la fila queda `ACCEPTED` con `renderedBody` igual a `renderSystemNotification(payload)` y `fakeCalls()` trae un envío con `to === grupo`.
  2. **Sin grupo configurado:** resultado `failed`, fila `FAILED`, `lastErrorKind = 'NO_GROUP'`, `lastErrorDetail = 'Sin grupo configurado'`, y el proveedor no recibe nada.
  3. **Plan sin avisos:** (`PLAN=plus`) resultado `cancelled`, fila `CANCELLED`, sin envío.
  4. **Transitorio con intentos:** `scriptFakeSends([transient, accepted])`: el primero devuelve `retry` y la fila queda `SENDING` con `attempts = 1`; el segundo `accepted`.
  5. **Último intento fallido:** con `finalAttempt: true` y `transient` → `exhausted`, fila `FAILED`.
  6. **Rechazo definitivo:** `{ kind: 'rejected', code: 'INVALID_RECIPIENT', detail: 'x' }` → `failed`, fila `FAILED`, `lastErrorKind = 'REJECTED_INVALID_RECIPIENT'`.
  7. **Incierto sin idempotencia:** proveedor con `idempotent: false` y `uncertain` → fila `UNCERTAIN`, no se reintenta solo (otra llamada devuelve `skipped`).
  8. **Doble ejecución concurrente:** dos llamadas a la vez producen un solo envío (la reclamación condicional).
  9. **Estado:** `pollSystemNotification` con `sent` → `SENT`; con `failed` → `FAILED_PROVIDER`; con `unknown` → `retry`/`done`.

- [ ] **Paso 4:** `pnpm exec vitest run --project db tests/db/system-notifications-send.test.ts` → FAIL.

- [ ] **Paso 5: caso de uso de envío.** `src/usecases/send-system-notification.ts`. Mismas tres fases que `send-reminder.ts` (léelo completo antes) **sin** cita, plantilla, tolerancia ni destinatario:

```ts
import { randomUUID } from 'node:crypto'
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { Prisma, withTx, type Tx } from '@/lib/db'
import { getWhatsAppProvider } from '@/modules/notifications/providers'
import type { SystemNotificationPayload } from '@/modules/system-notifications/domain/payload'
import { renderSystemNotification } from '@/modules/system-notifications/domain/render'
import { notificationsOn } from './notifications-module'
import type { SendOutcome } from './send-reminder'

export const SYSTEM_NOTIFICATIONS_ACTOR = 'worker:system-notifications'
const DAY_MS = 24 * 3_600_000
const NO_RETRY_DETAIL = 'El proveedor no permite reintentar sin duplicar; revisa el grupo'

type Claim = { to: string; body: string; idempotencyKey: string; firstAttemptAt: Date; lastErrorKind: string | null }

export async function sendSystemNotification(
  ctx: Ctx,
  id: string,
  opts: { finalAttempt: boolean },
): Promise<SendOutcome> {
  authorize(ctx, 'system.sendMessage')
  const now = new Date()
  const provider = getWhatsAppProvider()

  const phase1 = await withTx(async (tx): Promise<Claim | SendOutcome> => {
    const row = await tx.systemNotification.findUnique({ where: { id } })
    if (!row || (row.status !== 'PENDING' && row.status !== 'SENDING')) return 'skipped'
    const closed = (data: Prisma.SystemNotificationUpdateManyMutationInput) =>
      tx.systemNotification.updateMany({
        where: { id, status: { in: ['PENDING', 'SENDING'] } },
        data,
      })
    if (!(await notificationsOn())) {
      await closed({ status: 'CANCELLED', lastErrorKind: 'PLAN', lastErrorDetail: 'Tu plan no incluye avisos de WhatsApp' })
      return 'cancelled'
    }
    const group = env.WHATSAPP_GROUP_ID
    if (!group) {
      await closed({ status: 'FAILED', lastErrorKind: 'NO_GROUP', lastErrorDetail: 'Sin grupo configurado' })
      return 'failed'
    }
    if (row.lastErrorKind === 'UNCERTAIN' && row.firstAttemptAt && now.getTime() - row.firstAttemptAt.getTime() >= DAY_MS) {
      await closed({ status: 'UNCERTAIN', lastErrorDetail: 'Pasaron 24 h desde el primer intento: revisa el grupo' })
      return 'skipped'
    }
    // Sin Idempotency-Key (Green API) un intento previo de resultado desconocido nunca se repite solo.
    if (
      !provider.idempotent &&
      (row.lastErrorKind === 'UNCERTAIN' || (row.status === 'SENDING' && row.attempts >= 1 && row.lastErrorKind === null))
    ) {
      await closed({ status: 'UNCERTAIN', lastErrorDetail: NO_RETRY_DETAIL })
      return 'skipped'
    }
    const body = renderSystemNotification(row.payload as unknown as SystemNotificationPayload)
    const firstAttemptAt = row.firstAttemptAt ?? now
    const claimed = await tx.systemNotification.updateMany({
      where: { id, status: { in: ['PENDING', 'SENDING'] } },
      data: {
        status: 'SENDING',
        claimedAt: now,
        attempts: { increment: 1 },
        firstAttemptAt,
        renderedBody: body,
        ...(provider.idempotent ? {} : { lastErrorKind: null, lastErrorDetail: null }),
      },
    })
    if (claimed.count !== 1) return 'skipped'
    return { to: group, body, idempotencyKey: row.providerIdempotencyKey, firstAttemptAt, lastErrorKind: row.lastErrorKind }
  })
  if (typeof phase1 === 'string') return phase1
  const claim = phase1

  const result = await provider.send({
    to: claim.to, body: claim.body, idempotencyKey: claim.idempotencyKey, timeoutMs: env.WHATSAPP_HTTP_TIMEOUT_MS,
  })

  const guarded = (tx: Tx, data: Prisma.SystemNotificationUpdateManyMutationInput) =>
    tx.systemNotification.updateMany({ where: { id, status: 'SENDING' }, data })

  return withTx(async (tx): Promise<SendOutcome> => {
    if (result.kind === 'accepted') {
      const written = await guarded(tx, {
        status: 'ACCEPTED', providerMessageId: result.providerMessageId, acceptedAt: new Date(),
        lastErrorKind: null, lastErrorDetail: null,
      })
      if (written.count !== 1) return 'skipped'
      await enqueueInTx(tx, QUEUES.systemNotificationsStatus, { notificationId: id }, {
        startAfter: new Date(Date.now() + 60_000), singletonKey: result.providerMessageId,
      })
      return 'accepted'
    }
    if (result.kind === 'rejected') {
      const written = await guarded(tx, { status: 'FAILED', lastErrorKind: `REJECTED_${result.code}`, lastErrorDetail: result.detail })
      return written.count === 1 ? 'failed' : 'skipped'
    }
    const wasUncertain = claim.lastErrorKind === 'UNCERTAIN'
    const uncertain = result.kind === 'uncertain' || wasUncertain
    const baseDetail = result.kind === 'throttled'
      ? `Límite del proveedor${result.retryAfterSec ? `; reintentar en ${result.retryAfterSec} s` : ''}`
      : result.detail
    const kind = uncertain ? 'UNCERTAIN' : result.kind.toUpperCase()
    const detail = wasUncertain && result.kind !== 'uncertain' ? `${baseDetail} (tras un intento incierto)` : baseDetail
    if (uncertain && (Date.now() - claim.firstAttemptAt.getTime() >= DAY_MS || !provider.idempotent)) {
      const written = await guarded(tx, { status: 'UNCERTAIN', lastErrorKind: kind, lastErrorDetail: provider.idempotent ? detail : NO_RETRY_DETAIL })
      return written.count === 1 ? 'failed' : 'skipped'
    }
    if (opts.finalAttempt) {
      const written = await guarded(tx, { status: uncertain ? 'UNCERTAIN' : 'FAILED', lastErrorKind: kind, lastErrorDetail: detail })
      return written.count === 1 ? 'exhausted' : 'skipped'
    }
    const written = await guarded(tx, {
      lastErrorKind: kind, lastErrorDetail: detail,
      ...(result.kind === 'throttled' && !uncertain ? { providerIdempotencyKey: randomUUID() } : {}),
    })
    return written.count === 1 ? 'retry' : 'skipped'
  })
}
```

- [ ] **Paso 6: estado y conciliación** (`poll-system-notification.ts`), espejo de `poll-reminder.ts` contra `tx/prisma.systemNotification` (`ACCEPTED` → `SENT` / `FAILED_PROVIDER`; `unknown` → `retry` o `done`; `reconcileSystemNotifications` revisa los `ACCEPTED` de más de 24 h, `take: 500`, y no hace nada sin plan Max). Usa `authorize(ctx, 'system.pollMessage')`.

- [ ] **Paso 7: handlers y worker.** `src/jobs/handlers/system-notifications.ts` con `runSystemNotificationsSend(jobs)` y `runSystemNotificationsStatus(jobs)` idénticos a `runRemindersSend`/`runRemindersStatus` (reemplaza `messageId` por `notificationId`, el actor por `SYSTEM_NOTIFICATIONS_ACTOR` y los límites por `SYSTEM_SEND_RETRY_LIMIT`/`SYSTEM_STATUS_RETRY_LIMIT`; lanza `Error` en `retry`/`exhausted`). En `worker.ts`:

```ts
  await boss.work<{ notificationId: string }>(QUEUES.systemNotificationsSend, async (jobs) => {
    await runSystemNotificationsSend(jobs)
  })
  await boss.work<{ notificationId: string }>(QUEUES.systemNotificationsStatus, async (jobs) => {
    await runSystemNotificationsStatus(jobs)
  })
```
y en `runRemindersReconcile` llama también a `reconcileSystemNotifications(ctx)` (mismo cron diario, sin cola nueva).

- [ ] **Paso 8: verde** — `pnpm exec vitest run --project db tests/db/system-notifications-send.test.ts`; `pnpm typecheck`.

- [ ] **Paso 9: commit** — `git add -A && git commit -m "feat(avisos): servicio, colas y envío de avisos al grupo"`.

## Tarea 1.6: Verificación y docs técnicas del Lote 1

- [ ] `docs/tecnica/datos.md` (tabla), `docs/tecnica/modulos.md` (módulo `system-notifications`), `docs/tecnica/trabajos.md` (las dos colas y la conciliación), `docs/glosario.md` («Aviso del sistema»), y cabeceras de estado al día. `node scripts/docs/check.mjs` en verde.
- [ ] `pnpm typecheck`, lint y `prettier --check` de los archivos tocados, `pnpm test`, `pnpm exec vitest run --project db` de los archivos del lote y de `tests/db/appointments-schema.test.ts`, `pnpm build`.
- [ ] Commit `docs(avisos): documentación técnica de la base`. Reporte: rama, archivos, comandos con resultado real, supuestos.

---

# LOTE 2 — Disparadores (depende del Lote 1)

## Tarea 2.1: Ayudas de aviso para los casos de uso (D-6, spec §4.1-4.2)

**Files:** Create `src/usecases/system-notify.ts`, `tests/db/system-notify.test.ts`.

**Interfaces — Consumes:** 1.4, 1.5. **Produces:**

```ts
export async function shouldNotify(ctx: Ctx): Promise<boolean>
export async function eventRefInTx(tx: Tx, eventId: string): Promise<EventRef>
export async function notifyEventCreatedInTx(tx: Tx, ctx: Ctx, eventId: string): Promise<void>
export async function notifyPaymentPostedInTx(
  tx: Tx, ctx: Ctx, p: { eventId: string; paymentId: string; confirmed: boolean },
): Promise<void>
export async function notifyExpenseInTx(tx: Tx, ctx: Ctx, expenseId: string): Promise<void>
export async function notifyEventChangedInTx(
  tx: Tx, ctx: Ctx, eventId: string, changes: EventChange[],
): Promise<void>
```

- [ ] **Paso 1: pruebas que fallan** (`tests/db/system-notify.test.ts`), con el proveedor simulado y `WHATSAPP_GROUP_ID` configurado (como en 1.5): (a) con grupo, plan Max y actor usuario se inserta una fila y se encola el trabajo (`jobsOf`/consulta a la cola como en `tests/db/reminders-send.test.ts`); (b) **sin grupo** no hay fila; (c) **plan Plus** no hay fila; (d) **actor de sistema** (`systemCtx('importador')`) no hay fila; (e) la misma `dedupeKey` dos veces → una fila y un solo trabajo; (f) un `rollback` de la transacción (lanza un error tras `notifyEventCreatedInTx`) → ni fila ni trabajo; (g) `notifyEventChangedInTx` con `changes: []` no inserta nada.

- [ ] **Paso 2:** `pnpm exec vitest run --project db tests/db/system-notify.test.ts` → FAIL.

- [ ] **Paso 3: implementar.** Verifica los nombres de relación en `prisma/schema.prisma` (`grep -n "^model Event " -A30`): este plan asume `customer`, `venue`, `lines`, `eventDate`, `type`, `status`.

```ts
import { randomUUID } from 'node:crypto'
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { actorLabel, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import type { Tx } from '@/lib/db'
import { balanceOf, contracted } from '@/modules/payments/domain/balance'
import { paymentsService } from '@/modules/payments/service'
import type { EventChange, EventRef, SystemNotificationPayload } from '@/modules/system-notifications/domain/payload'
import { systemNotificationsService } from '@/modules/system-notifications/service'
import { notificationsOn } from './notifications-module'

/** §4.2: solo personas, con grupo configurado y plan que incluye avisos. */
export async function shouldNotify(ctx: Ctx): Promise<boolean> {
  return ctx.actor.kind === 'user' && Boolean(env.WHATSAPP_GROUP_ID) && (await notificationsOn())
}

export async function eventRefInTx(tx: Tx, eventId: string): Promise<EventRef> {
  const e = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      eventDate: true, type: true, status: true,
      customer: { select: { name: true, phone: true } },
      venue: { select: { name: true } },
    },
  })
  return {
    customerName: e.customer.name,
    customerPhone: /^\d{10}$/.test(e.customer.phone ?? '') ? e.customer.phone : null,
    eventDate: e.eventDate,
    venueName: e.venue.name,
    eventType: e.type,
    status: e.status,
  }
}

async function enqueue(
  tx: Tx, kind: SystemNotificationPayload['kind'], eventId: string | null,
  payload: SystemNotificationPayload, dedupeKey: string,
): Promise<void> {
  const { id, created } = await systemNotificationsService.insert(tx, { kind, eventId, payload, dedupeKey })
  if (created) await enqueueInTx(tx, QUEUES.systemNotificationsSend, { notificationId: id })
}

export async function notifyEventCreatedInTx(tx: Tx, ctx: Ctx, eventId: string): Promise<void> {
  if (!(await shouldNotify(ctx))) return
  await enqueue(tx, 'event.created', eventId,
    { kind: 'event.created', actor: actorLabel(ctx), event: await eventRefInTx(tx, eventId) },
    `event:${eventId}`)
}
```
```ts
export async function notifyPaymentPostedInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string; confirmed: boolean },
): Promise<void> {
  if (!(await shouldNotify(ctx))) return
  const payment = await tx.payment.findUniqueOrThrow({
    where: { id: p.paymentId },
    select: { amount: true, method: true },
  })
  const ev = await tx.event.findUniqueOrThrow({
    where: { id: p.eventId },
    select: { status: true, cancellationChargeAmount: true, lines: { where: { removedAt: null }, select: { amount: true } } },
  })
  const contractedNow = contracted(ev.lines)
  const collected = await paymentsService.collectedFor(tx, p.eventId)
  const bal = balanceOf({
    status: ev.status,
    cancellationChargeAmount: ev.cancellationChargeAmount,
    contracted: contractedNow,
    collected,
  })
  await enqueue(
    tx,
    'payment.registered',
    p.eventId,
    {
      kind: 'payment.registered',
      actor: actorLabel(ctx),
      event: await eventRefInTx(tx, p.eventId),
      amount: payment.amount.toString(),
      method: payment.method,
      collected: collected.toString(),
      contracted: contractedNow.toString(),
      pending: bal.pending.toString(),
      confirmed: p.confirmed,
    },
    `payment:${p.paymentId}`,
  )
}

export async function notifyExpenseInTx(tx: Tx, ctx: Ctx, expenseId: string): Promise<void> {
  if (!(await shouldNotify(ctx))) return
  const x = await tx.expense.findUniqueOrThrow({
    where: { id: expenseId },
    select: { amount: true, concept: true, eventId: true },
  })
  await enqueue(
    tx,
    'expense.registered',
    x.eventId,
    {
      kind: 'expense.registered',
      actor: actorLabel(ctx),
      concept: x.concept,
      amount: x.amount.toString(),
      event: x.eventId ? await eventRefInTx(tx, x.eventId) : null,
    },
    `expense:${expenseId}`,
  )
}

export async function notifyEventChangedInTx(
  tx: Tx,
  ctx: Ctx,
  eventId: string,
  changes: EventChange[],
): Promise<void> {
  if (changes.length === 0 || !(await shouldNotify(ctx))) return
  // La idempotencia de la acción evita repeticiones; el UUID solo distingue cambios distintos.
  await enqueue(
    tx,
    'event.changed',
    eventId,
    {
      kind: 'event.changed',
      actor: actorLabel(ctx),
      event: await eventRefInTx(tx, eventId),
      changes,
    },
    `event.changed:${eventId}:${randomUUID()}`,
  )
}
```
Los importes salen como `toString()`.

- [ ] **Paso 4: verde** — la prueba de BD y `pnpm typecheck`. **Paso 5: commit** — `feat(avisos): ayudas notify…InTx para los casos de uso`.

## Tarea 2.2: Evento registrado al crear el borrador (D-2)

**Files:** Modify `src/usecases/quick-capture.ts` (tras `audit.record` de `event.createDraft`, antes del `return`); Test `tests/db/quick-capture.test.ts` (o `tests/db/system-notify-triggers.test.ts` si prefieres un archivo nuevo).

- [ ] **Paso 1: prueba que falla** — con grupo y plan Max, `quickCapture(ctx, {...})` crea el borrador **y** una fila `event.created` con `payload.event.customerName` del cliente y `payload.actor` igual al nombre del usuario; sin grupo, ninguna fila. Un rechazo por teléfono repetido (`duplicate`) **no** crea fila.
- [ ] **Paso 2:** fallar. **Paso 3:** en la transacción de `quickCapture`, justo después del `audit.record`:

```ts
    await notifyEventCreatedInTx(tx, ctx, event.id)
    return { kind: 'created' as const, eventId: event.id, customerId }
```
- [ ] **Paso 4:** si existen otros caminos que creen borradores con usuario (`git grep -n "status: 'DRAFT'" src/usecases src/modules`), aplica el mismo gancho solo si los llama una persona. Las siembras e importaciones (`src/seed`, `importInTx`) **no** avisan (actor de sistema, §4.2): déjalo documentado en el código con un comentario de una línea.
- [ ] **Paso 5:** verde y commit `feat(avisos): aviso al crear el borrador`.

## Tarea 2.3: Abono registrado, con confirmación (D-3)

**Files:** Modify `src/usecases/post-payment.ts` (en `postPaymentInTx`, dentro del `if (status === 'POSTED')`), `src/usecases/accept-payment.ts` (tras `settlePaymentInTx`); Test `tests/db/system-notify-triggers.test.ts`.

**Regla (spec §5):** avisa el abono **contabilizado** (POSTED). Un abono `PENDING_REVIEW` (transferencia o depósito con comprobante) avisa cuando se acepta, no al registrarlo.

- [ ] **Paso 1: pruebas que fallan:** (a) abono en efectivo que no alcanza el anticipo → fila `payment.registered` con `confirmed: false`, `amount` y `pending` correctos; (b) abono que alcanza el anticipo (evento en HOLD) → `confirmed: true`; (c) abono por transferencia (`PENDING_REVIEW`) → **sin** fila; (d) `acceptPayment` de ese abono → fila con `confirmed` según corresponda; (e) un abono repetido con la misma idempotencia → una sola fila.
- [ ] **Paso 2:** fallar. **Paso 3:** en `postPaymentInTx`, tras `confirmed = await settlePaymentInTx(...)`:

```ts
    await notifyPaymentPostedInTx(tx, ctx, { eventId, paymentId: payment.id, confirmed })
```
y en `acceptPayment`, tras `const confirmed = await settlePaymentInTx(...)`:
```ts
        await notifyPaymentPostedInTx(tx, ctx, { eventId, paymentId, confirmed })
```
- [ ] **Paso 4:** verde y commit `feat(avisos): aviso al contabilizar un abono`.

## Tarea 2.4: Gasto registrado (D-4)

**Files:** Modify `src/usecases/register-expense.ts` (los **dos** caminos: el que lleva evento, tras el `audit.record` de ~línea 103, y el otro, tras el de ~línea 179); Test en `tests/db/system-notify-triggers.test.ts`.

- [ ] **Pasos:** prueba que falla (gasto con evento → fila con `event` rellenado; gasto sin evento → `event: null`; la idempotencia no duplica) → implementar `await notifyExpenseInTx(tx, ctx, expenseId)` en ambos caminos, antes del `return { expenseId }` → verde → commit `feat(avisos): aviso al registrar un gasto`.

## Tarea 2.5: Cambio de detalles del evento (D-5)

**Files:**
- Modify: `src/usecases/reschedule-event.ts`, `src/usecases/quote-event-line.ts` (agregar y quitar línea), `src/usecases/cancel-event.ts`, `src/modules/events/service.ts` (gancho opcional de `updateNonMonetary`), y el caso de uso que llame a `updateNonMonetary` (ver el Paso 4).
- Create: `src/usecases/event-changes.ts` (ayudas puras de diferencias), `tests/unit/event-changes.test.ts`.
- Test: `tests/db/system-notify-triggers.test.ts`.

**Interfaces — Produces** (`event-changes.ts`):
```ts
export function dateChange(before: string, after: string): EventChange | null // null si son iguales
export function textChange(
  field: 'time' | 'venue' | 'attendees' | 'line', before: string | null, after: string | null,
): EventChange | null
export function totalChange(before: bigint, after: bigint): EventChange | null
export function compact(changes: (EventChange | null)[]): EventChange[]
```

- [ ] **Paso 1: pruebas unitarias que fallan** (`tests/unit/event-changes.test.ts`): `dateChange('2026-12-12', '2026-12-12')` es `null`; con fechas distintas devuelve `{ field: 'date', before, after }`; `textChange('venue', 'A', 'A')` es `null`; `totalChange(10n, 20n)` devuelve cadenas `'10'`/`'20'`; `compact([null, x, null])` es `[x]`. **Paso 2:** fallar. **Paso 3:** implementar (funciones de una línea cada una).
- [ ] **Paso 4: gancho en `updateNonMonetary`.** Hoy abre su propia transacción, así que un caso de uso no puede encolar en ella. Añade un cuarto parámetro opcional:

```ts
  async updateNonMonetary(
    ctx: Ctx,
    id: string,
    raw: UpdateNonMonetaryInput,
    hooks: { afterUpdate?: (tx: Tx, before: Event, after: Event) => Promise<void> } = {},
  ): Promise<void> {
```
y, tras el `tx.event.update(...)` (guarda su resultado en `after`) y el `audit.record`, `await hooks.afterUpdate?.(tx, before, after)`. Prueba de módulo: el gancho se llama dentro de la misma transacción (si lanza, el cambio no persiste).
  - **Si `src/usecases/update-event-data.ts` existe (lote L-0005 en `main`):** pasa ahí `hooks.afterUpdate` y arma los cambios con `dateChange(before.eventDate, after.eventDate)`, `textChange('time', fmt(before), fmt(after))` (horario legible con `formatTime12h` de `startLocal`/`endLocal`; ver `docs/funciones` para cómo se muestra) y `textChange('attendees', String(before.attendees ?? '—'), String(after.attendees ?? '—'))`; llama `notifyEventChangedInTx(tx, ctx, id, compact([...]))`.
  - **Si no existe:** crea `src/usecases/update-event-data.ts` con `updateEventData(ctx: Ctx, id: string, raw: UpdateNonMonetaryInput)` que llama a `eventsService.updateNonMonetary(ctx, id, raw, { afterUpdate })` con el mismo `afterUpdate`, y cambia la Server Action de `src/app/(app)/eventos/[id]/actions.ts` para llamar al caso de uso en vez del servicio. Avísalo en el reporte: L-0005 tocará el mismo archivo.
- [ ] **Paso 5: pruebas de BD que fallan:** (a) cambiar fecha de interés de un borrador → fila `event.changed` con `changes: [{ field: 'date', ... }]`; (b) guardar sin cambios reales → **sin** fila; (c) cambiar solo notas → sin fila; (d) cambiar asistentes → `attendees` con antes y después; (e) `rescheduleEvent` con otro salón y fecha → fecha, horario y salón; (f) agregar una línea (paquete) → `line` y `total`; (g) quitar una línea → `total` baja; (h) `cancelEvent` → `{ field: 'cancelled' }`; (i) rollback → sin fila.
- [ ] **Paso 6: implementar los ganchos**, siempre dentro de la transacción del caso de uso y después de su `audit.record`:
  - `reschedule-event.ts`: lee el evento y el nombre del salón **antes** de mover (`tx.event.findUniqueOrThrow`, `tx.venue.findUnique`), compara con el resultado y llama `notifyEventChangedInTx(tx, ctx, eventId, compact([dateChange(...), textChange('time', ...), textChange('venue', beforeVenueName, afterVenueName)]))`.
  - `quote-event-line.ts` (`quoteEventLine` y `removeEventLine`): calcula `contracted(lines)` antes y después; `compact([textChange('line', null, 'Se agregó: <nombre>'), totalChange(antes, después)])` (o `'Se quitó: <nombre>'`).
  - `cancel-event.ts`: `notifyEventChangedInTx(tx, ctx, eventId, [{ field: 'cancelled' }])`.
- [ ] **Paso 7:** verde (`pnpm exec vitest run --project unit tests/unit/event-changes.test.ts`; `--project db` de los archivos tocados y de las pruebas existentes de esos casos de uso: no deben romperse) y commit `feat(avisos): aviso al cambiar los detalles de un evento`.

## Tarea 2.6: Verificación y documentación del Lote 2

- [ ] Docs: `docs/funciones/mensajes-whatsapp.md` (reglas MSG-RN nuevas: qué dispara cada aviso, abono pendiente de revisión avisa al aceptarse, sin avisos por importación o siembra), `docs/manual/propietario.md` (qué avisos llegan y que los importes los ve quien esté en el grupo), `docs/qa/casos/mensajes-whatsapp.md` (casos de los cuatro avisos con datos preparados), cabeceras de estado y `node scripts/docs/check.mjs`.
- [ ] Verificación: `pnpm typecheck`, lint y `prettier --check` de lo tocado, `pnpm test`, `pnpm exec vitest run --project db` de los archivos de los casos de uso tocados (`quick-capture`, abonos, gastos, reprogramar, cotizar, cancelar), `pnpm build`.
- [ ] Commit `docs(avisos): reglas, manual y QA de los avisos del sistema`. Reporte.

---

# LOTE 3 — Consola (depende del Lote 1 para `WHATSAPP_GROUP_ID`)

## Tarea 3.1: Modo «solo grupo» de `whatsapp-remote.sh` (D-1, D-8, spec §7)

**Files:** Modify `scripts/ops/whatsapp-remote.sh`; Test `scripts/ops/tests/whatsapp-remote.test.sh` (lee el archivo completo antes: usa dobles de `docker` y `curl` y un `.env` en un directorio temporal).

**Contrato nuevo.** La entrada estándar puede traer **solo** `WHATSAPP_GROUP_ID=<id>` (guardar) o `WHATSAPP_GROUP_ID=-` (quitar). En ese modo no hay `WHATSAPP_PROVIDER`, no se tocan las variables del proveedor y se rechaza si el `.env` actual tiene `WHATSAPP_PROVIDER=lebytek`. Salidas: igual que hoy (0, 2, 3, 4).

- [ ] **Paso 1: pruebas que fallan** (agrega casos al final de `whatsapp-remote.test.sh`, con el mismo estilo `fresca`/`corre`/aserciones que ya use el archivo): (1) con grupo válido y proveedor `greenapi` en el `.env`: sale 0, el `.env` queda con `WHATSAPP_GROUP_ID=…` y con el proveedor, la instancia y el token **intactos**, y `docker compose … up -d --force-recreate web worker` se invocó; (2) con `WHATSAPP_GROUP_ID=-`: la línea desaparece del `.env`; (3) formato inválido (`123@c.us`, `abc`, con espacios o comillas) → sale 2 y el `.env` no cambia; (4) proveedor `lebytek` → sale 2 con «los grupos solo funcionan con Green API»; (5) mezclar `WHATSAPP_GROUP_ID` con `WHATSAPP_PROVIDER` en la misma entrada → sale 2 («el grupo se guarda solo»); (6) si no sana, vuelve al `.env` anterior y sale 4; (7) la bitácora imprime el id del grupo y nunca un token.
- [ ] **Paso 2:** `bash scripts/ops/tests/whatsapp-remote.test.sh` → los casos nuevos fallan.
- [ ] **Paso 3: implementar** en el script, con estos cambios mínimos:
  - Permitir la clave: en la validación de entrada, aceptar `WHATSAPP_GROUP_ID` además de `WHATSAPP_PROVIDER` y `TODAS`. **No** agregarla a `TODAS` (esa lista se borra al cambiar de proveedor y el grupo no debe borrarse).
  - Después de leer la entrada, decidir el modo:

```bash
SOLO_GRUPO=0
if [[ -n "${V[WHATSAPP_GROUP_ID]+x}" ]]; then
  (( ${#V[@]} == 1 )) || invalido "el grupo se guarda solo (sin proveedor ni otras claves)"
  SOLO_GRUPO=1
  g="${V[WHATSAPP_GROUP_ID]}"
  [[ "$g" == - || "$g" =~ ^[0-9]{8,}(-[0-9]+)?@g\.us$ ]] || invalido "WHATSAPP_GROUP_ID debe terminar en @g.us"
fi
```
  y envolver la validación del proveedor (`PROV=…` hasta el bucle de `PROPIAS`) con `if (( ! SOLO_GRUPO )); then … fi`.
  - Tras entrar al directorio de la instalación y tomar el candado: si `SOLO_GRUPO` y `"$g" != -` y `"$(envget WHATSAPP_PROVIDER)" == lebytek` → `invalido "los grupos solo funcionan con Green API"`.
  - En el paso 1/3 (`.env`): si `SOLO_GRUPO`, **no** borrar variables del proveedor; si `"$g" == -`, `sed -i.tmp "/^WHATSAPP_GROUP_ID=/d" .env && rm -f .env.tmp`; si no, `envset WHATSAPP_GROUP_ID "$g"` y comprobar con `envget`.
  - El paso 3/3 (`cli_web whatsapp status --json`) se mantiene; en solo grupo, `RESULTADO: grupo <id|quitado> · whatsapp <estado>`.
  - La comprobación `[[ "$(envget WHATSAPP_PROVIDER)" != "$PROV" ]]` solo aplica fuera de `SOLO_GRUPO`.
- [ ] **Paso 4:** `bash scripts/ops/tests/whatsapp-remote.test.sh` y `shellcheck scripts/ops/whatsapp-remote.sh` (si está instalado) en verde. Commit `feat(avisos): modo solo grupo en whatsapp-remote.sh`.

## Tarea 3.2: Acción «Grupo de avisos» y «Enviar prueba» en la consola (D-1, spec §7)

**Files:**
- Modify: `scripts/ops/consola/acciones.mjs` (función de validación, `armar`, tabla de códigos de salida), `scripts/ops/consola/paginas.mjs` (formulario en la ficha, junto al de WhatsApp), `scripts/ops/consola/fichas.mjs` (mostrar el grupo), `src/cli/commands/whatsapp.ts` (campo `group` en `status` y comando `group-test`), `tests/unit/cli-whatsapp.test.ts`, `scripts/ops/consola-acciones.test.mjs`, `scripts/ops/consola-fichas.test.mjs`
- Create: `scripts/ops/grupo-prueba-remote.sh`, `scripts/ops/tests/grupo-prueba-remote.test.sh`

- [ ] **Paso 1: CLI — pruebas que fallan** (`tests/unit/cli-whatsapp.test.ts`, mismo estilo que sus pruebas de `status`): `status --json` incluye `group` (`null` sin variable, el id con ella) y **nunca** un token; `group-test` sale 1 con «Sin grupo configurado» si no hay grupo, y con grupo y proveedor simulado manda «Avisos de Cita Ágil conectados» al grupo y sale 0.
- [ ] **Paso 2: implementar el CLI.** En `src/cli/commands/whatsapp.ts`: agrega `group: env.WHATSAPP_GROUP_ID ?? null` al objeto de `status` (con `{ v: 1, provider, instance, state, detail, group }` y una línea legible `Grupo: <id>|sin grupo` en el modo texto) y el subcomando `group-test` que usa `getWhatsAppProvider().send({ to: group, body: 'Avisos de Cita Ágil conectados', idempotencyKey: randomUUID(), timeoutMs: env.WHATSAPP_HTTP_TIMEOUT_MS })` e imprime el resultado sin secretos (`accepted`/`rejected …`). Es un envío directo del operador, no pasa por la tabla.
- [ ] **Paso 3: script de la prueba** `scripts/ops/grupo-prueba-remote.sh <cliente>`: mismo arranque que `whatsapp-remote.sh` (`validar_cliente`, salvo `staging`; `dir_de`; candado `.ops.lock`; **sin** recrear contenedores), y corre `cli_web whatsapp group-test`; última línea `RESULTADO: …`; salidas 0 (aceptado), 1 (rechazado), 2 (uso), 3 (no existe u ocupada). Su prueba de shell modela la de `whatsapp-remote.test.sh` con el doble de `docker`.
- [ ] **Paso 4: consola — pruebas que fallan** (`consola-acciones.test.mjs`): `armar('grupo', { cliente: 'salonpedro', grupo: '120363430624584328@g.us' }, ctx)` devuelve un paso con `script: …/whatsapp-remote.sh`, `args: ['salonpedro']`, `entrada: 'WHATSAPP_GROUP_ID=120363430624584328@g.us\n'`, `largo: true`; con `quitar: '1'` la entrada es `WHATSAPP_GROUP_ID=-\n`; un id inválido (`'123@c.us'`, vacío sin `quitar`, con espacios) devuelve `{ ok: false }`; `armar('grupo-prueba', { cliente }, ctx)` arma `grupo-prueba-remote.sh`. Agrega los códigos de salida de ambos scripts a la tabla de `acciones.mjs` (como `'whatsapp-remote.sh'`).
- [ ] **Paso 5: implementar en `acciones.mjs`:**

```js
// Grupo de avisos (diseño avisos-del-sistema §7). El script vuelve a validar.
const GRUPO = /^\d{8,}(-\d+)?@g\.us$/

function validarGrupo(campos) {
  if (campo(campos, 'quitar') === '1')
    return { ok: true, v: { grupo: '' }, entrada: 'WHATSAPP_GROUP_ID=-\n' }
  const grupo = campo(campos, 'grupo')
  if (!GRUPO.test(grupo))
    return mal(`grupo inválido: «${grupo}» (dígitos y termina en @g.us)`)
  return { ok: true, v: { grupo }, entrada: `WHATSAPP_GROUP_ID=${grupo}\n` }
}
```
y en `armar`, junto a `if (accion === 'whatsapp')`, un bloque `if (accion === 'grupo')` idéntico en forma (misma validación de cliente y `dirDe`, `pasos: [{ script: s('whatsapp-remote.sh'), args: [cliente], largo: true, secreto: false, entrada: g.entrada }]`) y otro `if (accion === 'grupo-prueba')` con `script: s('grupo-prueba-remote.sh')`, `largo: false`. Registra los nombres de acción donde la consola los enumera (busca `'whatsapp'` en `servidor.mjs`/`trabajos.mjs`/`paginas.mjs` y replica cada aparición).
- [ ] **Paso 6: ficha y formulario.** En `fichas.mjs`, junto a «Proveedor, instancia y estado de WhatsApp», muestra «Grupo de avisos» con el `group` que ya devuelve `cli_web whatsapp status --json` («sin grupo» si es `null`). En `paginas.mjs`, junto al formulario de «Configurar WhatsApp» (mismo componente de tarjeta/acción), agrega el formulario «Grupo de avisos» con una caja `grupo`, los botones «Guardar grupo» y «Quitar grupo» (`quitar=1`) y «Enviar prueba» (acción `grupo-prueba`). Pruebas en `consola-fichas.test.mjs` y de página donde existan para el formulario.
- [ ] **Paso 7: verde** — `node --test scripts/ops/consola-acciones.test.mjs scripts/ops/consola-fichas.test.mjs scripts/ops/consola-servidor.test.mjs`, `bash scripts/ops/tests/*.sh` de whatsapp y grupo-prueba, `pnpm exec vitest run --project unit tests/unit/cli-whatsapp.test.ts`, `pnpm typecheck`. Commit `feat(avisos): acción Grupo de avisos y Enviar prueba en la consola`.

## Tarea 3.3: Documentación de operación

- [ ] `docs/tecnica/operacion.md` (tabla de scripts: `grupo-prueba-remote.sh`; sección «WhatsApp de una instalación»: la variable `WHATSAPP_GROUP_ID`, el modo solo grupo, cómo copiar el id desde el panel de Green API y que Lebytek no lo admite), `docs/qa/casos/operacion.md` (casos de «Grupo de avisos» y «Enviar prueba»), `docs/tecnica/trabajos.md` (comandos del CLI `whatsapp group-test` y el campo `group`). `node scripts/docs/check.mjs` en verde. Commit `docs(avisos): operación del grupo de avisos`. Reporte del lote.

---

# LOTE 4 — Pantalla «Avisos del grupo» (depende del Lote 1)

## Tarea 4.1: Consulta y pantalla de solo lectura (spec §9)

**Files:**
- Create: `src/modules/system-notifications/queries.ts`, `src/app/(app)/mensajes/avisos-del-grupo/page.tsx` (+ `group-notice-line.tsx` si hace falta), `tests/db/system-notifications-queries.test.ts`, `tests/e2e/avisos-del-grupo.spec.ts`
- Modify: `src/app/(app)/mensajes/page.tsx` (enlace «Avisos del grupo» en el encabezado)

**Interfaces — Produces:** `systemNotificationsQueries.recent(ctx: Ctx, limit?: number): Promise<SystemNotificationRow[]>` (por omisión 50, más reciente primero) donde `SystemNotificationRow = { id; kind; status; createdAt; renderedBody: string | null; lastErrorDetail: string | null }`.

- [ ] **Paso 1: prueba de BD que falla:** con tres avisos insertados, `recent(ctx)` los devuelve del más nuevo al más viejo; con 60 devuelve 50; un contexto sin `message.manage` lanza `ForbiddenError`; con el plan sin WhatsApp lanza (igual que `notificationsQueries`, mira su `assertOn`).
- [ ] **Paso 2:** fallar. **Paso 3: implementar** `queries.ts` (`authorize(ctx, 'message.manage')`, `assertNotificationsOn()`, `prisma.systemNotification.findMany({ orderBy: { createdAt: 'desc' }, take: limit, select: {...} })`).
- [ ] **Paso 4: la página.** Server Component con el mismo guardia que `mensajes/page.tsx` (`areaOn(currentPlan().name, 'whatsapp')` y `can(ctx, 'message.manage')`, si no `notFound()`). `PageHeader title="Avisos del grupo" description="Avisos del sistema que se mandan al grupo de WhatsApp"`. Estados:
  - **Sin grupo** (`!env.WHATSAPP_GROUP_ID`): `Callout` informativo «El operador aún no configuró el grupo de avisos.»
  - **Vacío** (con grupo, sin filas): `IllustratedEmpty` «Todavía no hay avisos del grupo».
  - **Contenido:** una tarjeta por aviso: tipo (`SYSTEM_NOTIFICATION_LABEL[kind]`), hora local con `formatLongDate`/`formatTime12h` de la zona de la empresa (como en `mensajes/message-line.tsx`), insignia de estado con `MESSAGE_STATUS_LABEL[status]` y tono (`SENT` éxito, `FAILED`/`FAILED_PROVIDER` peligro, `UNCERTAIN` aviso, `PENDING`/`SENDING`/`ACCEPTED` neutral/info) y el texto enviado en un bloque con `whitespace-pre-line`; si falló, `lastErrorDetail` en una línea de error.
  - **Carga/error:** `Suspense` con `PageSkeleton` y el patrón de error de las páginas vecinas.
  - Etiqueta además de color, táctil ≥ 44 px en el enlace de regreso, `[overflow-wrap:anywhere]` para textos largos.
- [ ] **Paso 5: enlace** desde `mensajes/page.tsx` («Avisos del grupo» como `Link` con `buttonVariants({ variant: 'outline' })`, solo si `can(ctx, 'message.manage')`, que ya es la condición de la página).
- [ ] **Paso 6: E2E** (`tests/e2e/avisos-del-grupo.spec.ts`, modelado en los specs de Mensajes de `v5.5-front.spec.ts`, con `PLAN=max` como ya configura Playwright): sin grupo muestra el aviso; con avisos sembrados (inserta filas con `withPgClient` como hacen los specs vecinos) los lista del más nuevo al más viejo y muestra «Falló» con su causa; sin scroll horizontal a 390 y 1280. Corre con `--project=app` y `E2E_REUSE_BUILD=1` si ya compilaste.
- [ ] **Paso 7: revisión renderizada obligatoria (D-25).** Levanta la app en dev (`APP_MODE=dev`, `PLAN=max`, `WHATSAPP_PROVIDER=fake`, `WHATSAPP_GROUP_ID=120363430624584328@g.us`), siembra filas en los estados Pendiente, Enviado, Falló e Incierto y toma capturas a 390 y 1280 px (claro y oscuro: la app usa el esquema de menú con la clase `dark`). Reporta lo que viste, no lo que debería verse; si no puedes, dilo.
- [ ] **Paso 8:** docs (`docs/funciones/mensajes-whatsapp.md`: regla de la pantalla; `docs/manual/propietario.md` y `administrador.md`: cómo leerla; `docs/qa/casos/mensajes-whatsapp.md`: casos de pantalla; `docs/tecnica/interfaz.md` si lista pantallas) y `node scripts/docs/check.mjs`. Verificación: `pnpm typecheck`, lint y prettier de lo tocado, `pnpm test`, `--project db` de la consulta, `pnpm build`. Commit `feat(avisos): pantalla Avisos del grupo`. Reporte.

---

# Cierre de la entrega (lo hace el coordinador, no el ejecutor)

- [ ] Prueba real en **staging** con un grupo de Green API: configurar el grupo desde la consola (`Grupo de avisos`), «Enviar prueba», y luego crear un borrador, un abono (en efectivo, que confirme), un gasto y un cambio de fecha; comprobar que llegan los cuatro, que quedan en «Avisos del grupo» y que el estado pasa a **Enviado** (esto confirma el supuesto 1 del spec §17: que `getMessage` responde para mensajes de grupo; si no, el aviso se queda en Aceptado y se concilia por el cron diario).
- [ ] Editar el spec contractual con la aprobación del usuario (§8 y §6.2 del spec de `2026-10-12`, lista de tablas) y el índice maestro; completar `CHANGELOG.md` y `docs/versiones/1.2.0.md` con esta entrega; registrar el cierre en `docs/status.md`.
- [ ] No se activa en producción ningún grupo hasta que el usuario lo pida.

## Autorrevisión del plan contra el spec

| Spec | Tarea |
|---|---|
| D-1 id pegado, §7 variable y validación | 1.1, 3.1, 3.2 |
| D-2 evento al crear el borrador | 2.2 |
| D-3 abono con confirmación | 2.3 (+ 1.4 texto) |
| D-4 gasto | 2.4 |
| D-5 cambios con antes y después | 2.5 |
| D-6 texto fijo y sin interruptores | 1.4 (no hay UI de edición ni interruptores) |
| D-7 tabla y trabajo propios | 1.3, 1.5 |
| D-8 variable y acción de consola | 1.1, 3.1, 3.2 |
| §4.2 cuándo no se crea | 2.1 |
| §8 proveedores (Green API grupos, Lebytek rechazado, fake) | 1.2, 1.1, 3.1 |
| §9 pantalla y estados | 4.1 |
| §11 errores (grupo borrado, sin grupo, incierto) | 1.5 (casos 2, 7) |
| §12 pruebas | cada tarea |
| §15 documentación | 1.6, 2.6, 3.3, 4.1 |
