# V2 Ocupación y apartados — alcance y diseño

> **For agentic workers:** este documento fija alcance, módulos, modelo de datos y decisiones de diseño. El plan TDD ejecutable se escribe aparte (`writing-plans`) una vez aprobado este documento. REQUIRED SUB-SKILL al implementar: `superpowers:subagent-driven-development` o `superpowers:executing-plans`.

**Goal:** Dejar `Occupancy` real para eventos (apartado con vencimiento, confirmación sin anticipo, reprogramación en sitio, extensión, cancelación con cargo, completado automático/manual, bloqueo administrativo, re-apartado de vencidos), con concurrencia real por primera vez en el proyecto, cableado al Calendario y al Detalle de evento que V1 dejó mostrando solo "Interés".

**Architecture:** `src/modules/scheduling/{schemas,queries}.ts` es dueño de `Occupancy` (lectura: disponibilidad, bloqueos vigentes). `computePeriod` (la función pura `FULL_DAY`/`TIME_RANGE` + buffers) **ya existe desde V0** en `src/lib/time.ts`; `scheduling` solo añade el adaptador que arma su `PeriodInput` a partir del `Venue` (`occupancyMode`, buffers) y el `Event` (`eventDate`, `startLocal`, `endLocal`, `endsNextDay`, `timeZone`) — no se reimplementa. Los ocho casos de uso que coordinan `Event` (módulo `events`) y `Occupancy` (módulo `scheduling`) bajo una misma transacción viven en `src/usecases/`, uno por archivo — mismo patrón que `quick-capture.ts`/`quote-event-line.ts` de V1 para operaciones que tocan dos módulos. Dos colas nuevas en el worker pg-boss ya existente desde V0: `holds.expire` (cron por minuto) y `events.complete` (cron por hora).

**Tech Stack:** El mismo de V0–V1 (Next.js 16, Prisma 7.10.0, pg-boss 12.37.1 ya instalado desde V0, Zod, Vitest, Playwright). Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4) §3.1–3.2 (transiciones de `Event.status`), §3.4 (saldo — solo lo que no depende de `Payment`), §5.2 I-01/I-01b/I-02/I-02b (invariantes de ocupación), §5.3 D-23 (zona horaria se congela en la primera ocupación real), §5.4 (patrón de concurrencia: candado de fila + escritura condicional), §8.3 (trabajos pg-boss), CA-2, CA-3 (parcial, sin pagos), CA-5, CA-14, CA-23. Depende de V0 (worker pg-boss, exclusión `EXCLUDE USING gist` ya en la migración inicial, `lib/authz` con `event.hold`/`event.manage`/`venue.block` ya definidos) y V1 (`Event`/`EventLine` en `DRAFT`/`QUOTED`/`CANCELLED`, módulo `events`, shell y calendario reales).

## Decisiones de alcance (acordadas con el usuario en esta sesión de brainstorming)

- **Pantallas incluidas, no solo motor:** aunque el plan maestro solo le asigna a V2 `scheduling`, el Calendario y el Detalle de evento se cablean en esta misma entrega a los estados reales (Apartado/Confirmado/Realizado/Bloqueo) y a los botones correspondientes. Dejar el calendario mostrando solo "Interés" mientras el motor ya tiene ocupaciones reales se descartó por dejar una pantalla visiblemente desactualizada.
- **Cron real desde V2:** `holds.expire` y `events.complete` se agregan al worker (no quedan solo "en línea y manual"). Sin esto, un apartado vencido sin actividad nueva sobre esa fecha no se reflejaría hasta que alguien choque con él.
- **"Apartar" vive en el Detalle de evento, no en la captura rápida.** La hoja de captura rápida de V1 no cambia (sigue solo "Completar"); el botón "Apartar" aparece en el Detalle cuando el evento está en `DRAFT`/`QUOTED`/`EXPIRED`.
- **Las dos ideas de UX anotadas en `docs/status.md` el cierre de V1 entran en V2:** elegir un cliente entre los duplicados encontrados (en vez de solo "crear uno nuevo de todos modos") y crear un evento desde la ficha del cliente. Ninguna abre alcance nuevo de fusión de fichas (sigue diferida).
- **Bloqueo administrativo con pantalla mínima:** un formulario simple (rango/turno, motivo) accesible desde la hoja de día del Calendario, solo P/A, en vez de quedar verificado solo por pruebas sin forma de usarse de verdad.
- **`expireHoldIfDue` no comprueba pagos todavía:** la cláusula "y no existe ningún `Payment POSTED`" (D-14) es vacuamente cierta en V2 porque `Payment` no existe hasta V3. La función se escribe de forma que V3 solo necesite sumarle esa comprobación, no reescribirla.
- **Sin "Apartar y abonar"/"Extender y abonar"/"Re-apartar y abonar":** esas combinaciones (apartado + pago en una transacción) requieren `Payment` y quedan para V3. V2 solo tiene los pasos sin dinero: "Apartar", "Confirmar sin anticipo", "Extender", "Re-apartar".

## Modelo de datos

- **`Event`** gana `holdExpiresAt: DateTime?`, `expiredAt: DateTime?`, `cancellationChargeAmount: BigInt?`, `completedAt: DateTime?` (ya tiene `cancelledAt`/`cancelReason` desde V1) y `@@unique([id, venueId])` (destino de la FK compuesta de abajo).
- **`Occupancy`** gana la FK que falta desde V0: `FOREIGN KEY (event_id, venue_id) REFERENCES events(id, venue_id)` (SQL manual en la migración, como ya se hizo con la exclusión). `event_id` nulo (`ADMIN_BLOCK`) no activa la FK (`MATCH SIMPLE`, comportamiento por defecto de Postgres). La exclusión `EXCLUDE USING gist`, el `CHECK` de intervalos válidos y el `CHECK (kind='EVENT') = (event_id IS NOT NULL)` **ya existen desde V0**; no se tocan.
- **Trabajos pg-boss** nuevos: `holds.expire` (`boss.schedule('holds.expire', '* * * * *', {}, { missed: 'once' })`, recorre `events WHERE status='HOLD' AND hold_expires_at < now()` por índice parcial y llama `expireHoldIfDue` por evento bajo su propio candado) y `events.complete` (cron por hora, `events WHERE status='CONFIRMED'` con `upper(occupancy.period) < now()`, llama `completeEvent`).

Una migración nueva (expand), sin tocar `20261012213505_init`, `20261013203336_appearance_and_modules` ni `20261014194003_customers_events_catalog`.

## Casos de uso (`src/usecases/`, uno por archivo)

- **`holdEvent(ctx, eventId, input)`**: candado de fila de `events` → estado en `{DRAFT, QUOTED, EXPIRED}` (re-apartar desde `EXPIRED` es la misma transición, no un caso de uso aparte) → `inScope` → `scheduling.periodForEvent` arma `PeriodInput` (salón + evento + buffers congelados) y llama a `computePeriod` de `@/lib/time` → `INSERT Occupancy(kind=EVENT)`; si choca (`23P01`) contra un `HOLD` expirable, `expireHoldIfDue` en línea sobre ese evento y un solo reintento (CA-3); si el ocupante tiene pagos (no aplica en V2) o no es expirable, `ConflictError`. Éxito → `status=HOLD`, `holdExpiresAt = now + Settings.holdHours`. Auditoría.
- **`rescheduleEvent(ctx, eventId, input)`**: candado → alcance origen y destino → `UPDATE` en sitio de `period`/`venue_id` de la ocupación y de los campos locales del evento en una transacción; la exclusión fallida revierte todo (CA-5, sin autoconflicto contra su propio intervalo anterior). Solo `HOLD`/`CONFIRMED`.
- **`confirmWithoutDeposit(ctx, eventId, reason)`**: candado → `HOLD` → `CONFIRMED` condicional (`UPDATE … WHERE status='HOLD'`), `holdExpiresAt = null`; la fila de `Occupancy` no cambia. Auditoría con motivo.
- **`extendHold(ctx, eventId, reason)`**: candado → `HOLD` → `HOLD`, nuevo `holdExpiresAt = now + Settings.holdHours`. Auditoría con motivo.
- **`cancelEvent(ctx, eventId, reason, cancellationChargeAmount?)`**: candado → `{DRAFT,QUOTED,HOLD,CONFIRMED}` → `CANCELLED`; borra la fila `Occupancy` si existe; `cancellationChargeAmount` default `0`, tope = contratado (`Σ EventLine.amount`), rechaza fuera de ese rango. Auditoría con motivo.
- **`expireHoldIfDue(eventId)`** (actor sistema o en línea desde `holdEvent`): candado → si `status='HOLD'` y `now ≥ holdExpiresAt` → borra `Occupancy`, `status='EXPIRED'`, `expiredAt=now`. Idempotente si ya no es `HOLD` (no-op).
- **`completeEvent(eventId)`** (actor sistema o manual P/A): candado → si `status='CONFIRMED'` y `now ≥ upper(Occupancy.period)` → `status='COMPLETED'`, `completedAt=now`; conserva la fila `Occupancy` (I-02/D-17: un `HOLD` retroactivo solapado con un evento `COMPLETED` recibe `ConflictError`).
- **`adminBlock(ctx, input)` / `removeAdminBlock(ctx, occupancyId)`**: P/A — `INSERT`/`DELETE Occupancy(kind=ADMIN_BLOCK, eventId=null, reason, createdById)`; choca con un `HOLD`/`CONFIRMED` por la misma exclusión y viceversa (CA-2).

## Pantallas

- **Calendario:** el mapeo estado→color se amplía a un módulo real (`src/modules/scheduling/status-paint.ts` o equivalente — **no** se reutiliza `src/modules/prototypes/status.ts`, que es solo para `/prototipo/*` con fixtures) con 5 entradas: Interés (sin cambio, eventos `DRAFT`/`QUOTED` sin ocupación todavía), Apartado, Confirmado, Realizado, Bloqueo — mismos tokens que V0.5 aprobó visualmente. Hoja de día: lista eventos (interés + ocupación real) y, si hay un bloqueo administrativo vigente y el usuario es P/A, un botón "Quitar bloqueo"; en un día libre, P/A ve un segundo botón "Bloquear esta fecha" junto a "Nueva reserva" (abre un formulario mínimo: rango/turno del salón, motivo).
- **Detalle de evento:** pestaña Datos gana botones según estado — "Apartar" (`DRAFT`/`QUOTED`/`EXPIRED`, P/A/V), y en `HOLD`: "Confirmar sin anticipo", "Extender apartado", "Reprogramar" (P/A), con la fecha de vencimiento visible en la cabecera cuando aplica. El formulario de "Cancelar" (ya existe desde V1) gana el campo opcional de importe de cargo por cancelación (tope = contratado).
- **Clientes:** nuevo botón "Nueva reserva" en la ficha (`/clientes/[id]`) — mismo `quickCapture` con `customerId` fijo, solo pide salón (si aplica) y fecha de interés.
- **Captura rápida y alta de cliente:** cada coincidencia del aviso de duplicado gana, en captura rápida, un botón "Usar este cliente" (llama `quickCapture` con `customerId` en vez de `newCustomer`); en el alta standalone de Clientes (donde no hay nada que vincular), el aviso cambia a un enlace "Ver cliente existente" hacia su ficha.

## Permisos

Sin cambios a `src/lib/authz.ts`: `event.hold` (SELLER_PLUS) para apartar/re-apartar; `event.manage` (ADMIN_PLUS) para extender, confirmar sin anticipo, reprogramar, cancelar, completar manual; `venue.block` (ADMIN_PLUS) para bloqueo administrativo — ya coincide con la matriz del spec sin modificación.

## Pruebas y criterios de cierre

- **CA-2**: dos conexiones reales sincronizadas intentan `HOLD` sobre intervalos solapados; exactamente una commitea. Adyacentes `[a,b)`/`[b,c)` no chocan; con buffer sí si se solapan. Un `ADMIN_BLOCK` bloquea un `HOLD` y viceversa.
- **CA-3** (sin pagos en V2): apartar con `holdHours=48` fija `holdExpiresAt`; un nuevo apartado solapado después del vencimiento expira el anterior en línea y commitea; el cron posterior no hace nada; re-apartar desde `EXPIRED` conserva `expiredAt` en el historial. El tramo "con `Payment POSTED`" de CA-3 queda para V3.
- **CA-5**: los 4 casos de reprogramar `CONFIRMED` (solapar su propio intervalo, cambiar de salón libre, chocar con otra reserva, salón fuera de alcance) más reprogramación contra cancelación concurrente (`STATE_CHANGED`).
- **CA-14**: FK compuesta rechaza `venue_id` distinto del evento; índice único rechaza una segunda ocupación del mismo evento; `period` vacío/infinito falla por `CHECK`; `COMPLETED` conserva la fila y un `HOLD` retroactivo solapado recibe `ConflictError`.
- **CA-23**: el worker ejecuta `expireHoldIfDue`/`completeEvent` como actor de sistema sobre cualquier salón; intentar una acción fuera de su lista cerrada (p. ej. `holdEvent`) → `Forbidden`; `AuditLog` registra `actorLabel=worker:holds.expire`/`worker:events.complete`.
- **CA-25** (DoD de pantalla): Calendario (5 estados), Detalle (botones nuevos por estado), hoja de bloqueo administrativo, ficha de cliente con "Nueva reserva" — móvil (390×844) y escritorio (≥1280), carga/error/vacío/overflow.
- Pruebas de concurrencia con **dos conexiones PostgreSQL reales y sincronización explícita** (la transacción A adquiere el candado y señala; B intenta y queda bloqueada; A commitea; se comprueba el resultado de B) — `Promise.all` sin sincronización no cuenta como evidencia, igual que exige el spec.

## Qué no hace esta entrega

`Payment`/`Refund`/`registerPayment` y sus combinaciones con apartado ("Apartar y abonar", "Extender y abonar", "Re-apartar y abonar"); el indicador `apartadoVencidoConAbono` y el tramo de CA-3 que depende de pagos; comisiones, gastos, documentos, citas comerciales, mensajes WhatsApp, reportes, fusión de clientes duplicados, KPIs de Inicio; `cli change-timezone` (recálculo de ocupaciones tras cambiar de zona horaria, v1.1).
