# V1 Clientes y calendario (lectura) — alcance y diseño

> **For agentic workers:** este documento fija alcance, módulos, modelo de datos y decisiones de diseño. El plan TDD ejecutable se escribe aparte (`writing-plans`) una vez aprobado este documento. REQUIRED SUB-SKILL al implementar: `superpowers:subagent-driven-development` o `superpowers:executing-plans`.

**Goal:** Dejar `customers` y `events` (solo `DRAFT`/`QUOTED`, sin ocupación real), captura rápida, calendario de solo lectura con marcador de interés, ficha de cliente y detalle de evento (con pestañas futuras visibles pero inertes), todo cableado a datos reales y reutilizando el shell y el sistema visual ya aprobados en V0.5.

**Architecture:** Dos módulos nuevos — `src/modules/customers/` (entidad compartida, sin `venueId`) y `src/modules/events/` (Event/EventLine, acotado a `DRAFT`/`QUOTED`, dimensionado por `venueId`) — más un módulo de catálogo deliberadamente mínimo, `src/modules/catalog/` (Package/Service, solo P edita). El calendario de lectura es una consulta compuesta en `events/queries.ts` (`listByMonth`, `listAgenda`); no existe módulo `scheduling` todavía porque no hay `Occupancy` hasta V2. El shell de navegación se promueve desde `src/components/prototype/*` (V0.5, solo fixtures) a `src/components/shell/*` y se cablea a `ctx`/datos reales.

**Tech Stack:** El mismo de V0/V0.5. Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4) §2.1, §3.1–3.3, §4, §5.1, §7.2, CA-1, CA-25. Depende de V0 (auth/permisos/dinero/tiempo) y V0.5 (tokens, shell visual, apariencia — puerta ya cerrada, aprobación anotada en `docs/status.md` el 2026-10-14).

## Decisiones de alcance (acordadas con el usuario en esta sesión de brainstorming)

- **Calendario sin `Occupancy`:** los días con `DRAFT`/`QUOTED` muestran un marcador distinto, **"Interés"**, separado de la leyenda Apartado/Confirmado/Realizado/Bloqueo (que no existe hasta V2). No se reutiliza esa leyenda para evitar implicar un estado de ocupación que todavía no existe.
- **Shell reutilizado:** V1 no reconstruye la navegación; adapta los componentes de prototipo de V0.5 (barra inferior/lateral, selector de salón, 5 ítems) a datos reales.
- **Clientes — solo aviso, sin fusión:** se avisa (no bloqueante) si el teléfono ya existe al crear un cliente nuevo. La fusión de duplicados existentes queda diferida a una entrega posterior (operación más delicada: reasigna eventos/citas/pagos).
- **`Customer` compartido, sin `venueId`** (D-02, §4.2, confirmado explícitamente con el usuario): no se dimensiona por salón aunque un mismo cliente pueda visitar ambos. La ficha (nombre/teléfono/notas/etapa) es visible a todo usuario activo; solo su pestaña de Eventos se filtra por `venueIds` del usuario. Dimensionar `Customer` por salón reabriría exactamente el problema de duplicación que D-02 evita.
- **Detalle de evento — 5 pestañas desde ahora:** Datos y Precio funcionan; Pagos y Documentos muestran "Disponible en una próxima entrega" (no se ocultan, para no repintar la navegación en V2–V4); Historial muestra `AuditLog` real (ya existe desde V0).
- **Catálogo mínimo, marcado como incompleto:** V1 agrega `Package`/`Service` (nombre, precio, solo P edita) — lo mínimo para que V cotice a precio de catálogo sin importes libres (D-20). **Este catálogo se registra en `docs/status.md` como "mínimo, pendiente de ampliar"** (sin categorías, variantes, ni imágenes) para que una entrega futura que lo expanda no lo trate como una pieza ya cerrada/terminada.
- **Inicio queda fuera de alcance:** el plan maestro asigna "Inicio con pendientes de P/A" a V7 (depende de pagos/comisiones/gastos que no existen aún). V1 no toca la pantalla de Inicio más allá de lo que dejó V0.
- **Cambiar vendedor y Cancelar sí entran en V1** (mínimos): son `UPDATE` + `AuditLog` con motivo, sin complejidad de concurrencia (no hay `Occupancy` que proteger todavía). `cancellationChargeAmount` no aplica aún (depende de pagos/ocupación de V2-V3); cancelar un `DRAFT`/`QUOTED` en V1 no tiene nada que cobrar.

## Modelo de datos

- **`Customer`**: `id, name, phone, email?, origin?, notes?, pipelineStage` (enum `CONTACTADO|COTIZADO|SEGUIMIENTO|GANADO|PERDIDO`, default `CONTACTADO`), `archivedAt?, createdAt, updatedAt`. Sin `venueId`.
- **`Package` / `Service`** (catálogo mínimo): `id, name, price: Cents (bigint), archivedAt?`. Solo P crea/edita (D-20); A/V solo leen para cotizar.
- **`Event`**: `id, customerId, venueId, sellerId, commissionRateBps, status` (enum completo `DRAFT|QUOTED|HOLD|CONFIRMED|EXPIRED|CANCELLED|COMPLETED` definido desde ahora en Prisma — V1 solo produce `DRAFT`/`QUOTED`/`CANCELLED`, el resto se reserva para no reabrir un `ALTER TYPE` fuera de transacción en V2), `eventDate, startLocal?, endLocal?, endsNextDay?, timeZone, attendees?, type, notes, cancelledAt?, cancelReason?, createdAt, updatedAt`. `venueId` obligatorio (autocompletado si solo hay un salón). `commissionRateBps` se congela desde `User.defaultCommissionBps` del vendedor al crear (D-19), aunque no haya comisiones reales hasta V6.
- **`EventLine`**: `id, eventId, kind` (`BASE|PACKAGE|SERVICE|DISCOUNT` — sin `PER_PERSON` todavía, depende de un flujo de asistentes que no es parte de este recorrido mínimo), `description, quantity: Int, unitAmount: Cents, amount: Cents, sourceId?` (referencia a `Package`/`Service` si vino del catálogo).

Una migración nueva (expand), sin tocar `20261012213505_init` ni la migración de apariencia de V0.5.

## Casos de uso

- `customers.create(ctx, input)` — valida duplicado por teléfono (aviso, no bloqueo), crea o devuelve el existente si el llamador confirma usarlo.
- `customers.archive(ctx, id)` — P/A.
- `events.createDraft(ctx, { customerId | newCustomer, venueId?, interestDate })` — crea `Customer` si hace falta y `Event DRAFT` sin ocupación, en una transacción.
- `events.addLine(ctx, eventId, line)` — agrega línea (catálogo o importe libre según rol); si es la primera línea válida, transiciona `DRAFT → QUOTED`.
- `events.updateNonMonetary(ctx, eventId, patch)` — asistentes, tipo, notas, fecha de interés.
- `events.changeSeller(ctx, eventId, { sellerId, reason })` — P/A, audita.
- `events.cancel(ctx, eventId, { reason })` — P/A, `DRAFT`/`QUOTED` → `CANCELLED`.
- `catalog.upsertPackage` / `catalog.upsertService` — solo P.

Todos siguen el patrón `parse(Zod) → requireCtx() → service(ctx, input)` → `Result`; el ejecutor (Server Action) nunca autoriza por su cuenta.

## Pantallas

- **Calendario** (`/calendario`): mes con marcador "Interés" + agenda 60 días; filtros salón/estado (solo "Interés" por ahora); tocar día → hoja con eventos + "Nueva reserva" (abre captura rápida).
- **Captura rápida**: hoja de 3 campos (+ salón si aplica); mensaje "Guardado como borrador; la fecha no está apartada"; único botón de acción: "Completar" (abre el detalle para cotizar). Sin "Apartar ahora"/"Apartar y abonar" (V2).
- **Detalle de evento** (`/eventos/:id`): cabecera con `eventDate`, salón, estado (`DRAFT`/`QUOTED`/`CANCELLED`, texto+color), contratado real y cobrado/pendiente en `$0.00` (honesto, sin `Payment` todavía); pestañas Datos·Precio (funcionan), Pagos·Documentos ("Disponible en una próxima entrega"), Historial (`AuditLog` real).
- **Clientes** (`/clientes`): búsqueda nombre/teléfono; ficha con Datos·Eventos (filtrado por `venueIds`)·Citas (vacío, V5)·Pagos (aviso, V3); aviso de duplicados al crear.
- **Shell**: barra inferior (móvil) / lateral (escritorio), selector de salón solo si el usuario tiene más de uno, ítems Inicio·Calendario·Clientes·Cobros(deshabilitado, V3)·Más.

## Permisos (recorte de §4.3 para lo que existe en V1)

Aislamiento por salón para `Event` (CA-1: P todos los salones; A/V por `UserVenueAssignment`; `Forbidden` si se manipula `venueId` del cliente). `Customer` visible a todo usuario activo; su pestaña Eventos se filtra por `venueIds`. Catálogo: solo P edita; A/V solo leen. Cambiar vendedor/Cancelar: solo P/A.

## Pruebas y criterios de cierre

- **CA-1** (aislamiento por salón): Server Component (URL directa), Server Action y Route Handler, incluyendo intento de `venueId` manipulado desde el cliente — todos ignoran el payload y usan `ctx` de servidor.
- **CA-25** (DoD de pantalla): Calendario, Captura rápida, Clientes, Detalle — revisión renderizada móvil (390×844) y escritorio (≥1280), estados carga/error/vacío/overflow, anotada en `docs/status.md`.
- Unitarias: transición `DRAFT→QUOTED` al agregar línea; sugerencia de `pipelineStage` (`COTIZADO` al cotizar, sin forzar); cálculo de `contratado = Σ EventLine.amount`.
- Integración (DB real): `scopeFilter` para A/V sobre `Event`; aviso de duplicado de `Customer` por teléfono; `catalog` solo-P.
- Sin pruebas de concurrencia (CA-2, CA-3, CA-5, etc.): no hay `Occupancy` todavía, llegan con V2.
- **CA-11 (parcial, como marca el plan maestro):** V1 aporta el primer tramo del recorrido Playwright móvil — onboarding (ya cubierto desde V0/V0.5) → cliente → captura rápida. No cierra CA-11 completo: apartar, abono, confirmación y contrato PDF llegan en V2–V4. La prueba E2E de V1 cubre solo ese tramo; el test completo de CA-11 se ensambla cuando exista el resto.

## Qué no hace esta entrega

Apartados reales (`HOLD`+`Occupancy`), pagos, documentos, comisiones, gastos, citas comerciales, mensajes WhatsApp, reportes, fusión de clientes duplicados, pantalla de Inicio con KPIs, edición de la tasa de comisión del evento, `PER_PERSON` en líneas, ampliación del catálogo (categorías/variantes/imágenes).
