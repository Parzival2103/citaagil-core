# Arquitectura

Cita Ágil es un monolito modular de Next.js (App Router) con un solo paquete, una base PostgreSQL y dos procesos de la misma imagen: `web` y `worker`. Una instalación atiende a una sola empresa. Esta página describe lo que hay en el código; el contrato está en el [spec del producto §6](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#6-arquitectura-módulos-stack-y-razones) y las reglas no negociables, en [AGENTS.md](../../AGENTS.md#arquitectura-que-no-se-negocia-en-una-tarea).

Revisado: 2026-10-23 contra `d02af66` (V6a).

## Las capas

```mermaid
flowchart LR
  subgraph WEB["Proceso web (Next.js)"]
    PAG["Página (Server Component)"] --> CTX1["requireCtx()"]
    CTX1 --> QRY["queries.ts del módulo"]
    FRM["Formulario (cliente)"] --> ACT["Server Action (actions.ts)"]
    ACT --> CTX2["requireCtx()"]
    CTX2 --> UC["src/usecases/*"]
    CTX2 -.->|"un solo módulo"| SVC
    UC --> SVC["service.ts de los módulos"]
    RH["Route Handlers: auth, documents, health, payment-proofs"]
  end
  subgraph WRK["Proceso worker (misma imagen)"]
    BOSS["pg-boss: colas y cron"] --> HND["src/jobs/handlers/*"]
  end
  CLI["pnpm cli (misma imagen)"]
  HND --> UC
  CLI --> UC
  QRY --> PRI["Prisma + adaptador pg"]
  SVC --> PRI
  RH --> PRI
  PRI --> PG[("PostgreSQL")]
  UC -->|"encola en la misma tx"| PG
  BOSS --> PG
```

Qué hace cada capa:

- **Páginas y lecturas.** Un Server Component llama a `requireCtx()` (`src/lib/authz/server.ts`), que lee la sesión de Better Auth en el servidor, carga al usuario y sus salones y devuelve el `Ctx`; sin sesión redirige a `/login`. Con ese `ctx` llama a las `queries.ts` de los módulos, que aplican `authorize` y el alcance por salón (`scopeFilter`, `inScope`). La interfaz nunca toca Prisma.
- **Mutaciones.** Un formulario del cliente llama a una Server Action (`actions.ts` de la ruta). La acción llama a `requireCtx()` y delega en un caso de uso (`src/usecases/*`) o, cuando la operación toca un solo módulo, en el `service.ts` de ese módulo. El caso de uso hace `authorize`, abre la transacción (`withTx`), bloquea, aplica idempotencia, llama a los servicios con la misma `tx` y escribe la auditoría. Devuelve un `Result<T>` que la acción pasa a la pantalla. Detalle de lo que difiere del contrato: [H-09 en los hallazgos](../superpowers/plans/2026-10-21-documentacion-hallazgos.md).
- **Route Handlers.** Solo hay cuatro: `/api/auth` (Better Auth), `/api/documents/[id]` (descarga de PDF con `authorize`), `/api/health` y `/api/payment-proofs` (`POST` sube un comprobante en espera; `GET /api/payment-proofs/[paymentId]` lo abre con el alcance del salón).
- **Worker y CLI.** Corren desde la misma imagen con otro comando (`pnpm worker`, `pnpm cli <comando>`). Llaman a los mismos casos de uso con un actor de sistema (`systemCtx`), no con una persona. Ver [trabajos](trabajos.md).
- **`src/proxy.ts`.** Redirige a `/login` las peticiones sin cookie de sesión en `/inicio`, `/configuracion` y `/prototipo`. Es una comodidad; la autorización real está en `requireCtx()` y `authorize`, y las demás rutas se protegen con `requireCtx()`.

## Recorrido real: registrar un abono

Este es el camino de una mutación monetaria, tal como está en el código. Cada paso nombra su archivo.

**Paso previo con comprobante (transferencia y depósito, Plus y Max).** Antes del formulario, el archivo sube solo, al elegirlo: `ProofField` (`src/app/(app)/eventos/[id]/proof-field.tsx`) llama a `POST /api/payment-proofs` (`src/app/api/payment-proofs/route.ts`), que usa el caso de uso `stage-payment-proof`: valida el tipo por los bytes, compacta la imagen y deja un comprobante en espera (`payment_proofs` con `payment_id` nulo). El formulario envía después solo el `proofId`; `registerPayment` lo adjunta en la misma transacción. Un comprobante que nadie adjunta lo borra `maintenance.cleanup` al día siguiente. En Starter no hay este paso: ningún método pide comprobante y el abono no lleva `proofId`.

1. **Formulario.** `src/app/(app)/eventos/[id]/payments-tab.tsx` define `RegisterPaymentForm`. Usa el hook `useSubmit(…, { idempotent: true })` de `src/app/(app)/eventos/[id]/scheduling-actions.tsx`, que genera una clave con `crypto.randomUUID()` al primer envío, la conserva si el envío falla (un reintento no duplica el cobro) y la renueva tras un éxito. Los campos se leen con `readPaymentFields` de `src/app/(app)/payment-form.ts`.
2. **Server Action.** `registerPaymentAction` en `src/app/(app)/eventos/[id]/actions.ts`: `requireCtx()` → `registerPayment(ctx, eventId, { idempotencyKey, …campos })` → `revalidateEvent` → `ok(result)`. Cualquier error pasa por `formError` (`src/app/(app)/form-error.ts`), que lo vuelve un `Result` con mensaje en español.
3. **Caso de uso.** `registerPayment` en `src/usecases/register-payment.ts`: `authorize(ctx, 'payment.register')`, validación con Zod (`registerPaymentSchema` de `src/modules/payments/schemas.ts`, vía `parseInput` de `src/modules/scheduling/schemas`) y `toPaymentDraft`, que convierte el importe de texto a centavos. Abre la transacción con `withTx` (`src/lib/db.ts`).
4. **Candado del evento.** `lockEventInScope` en `src/modules/events/lock.ts`: `SELECT … FOR UPDATE` sobre la fila de `events` y comprobación de que el salón está en el alcance de la persona. Desde aquí nadie más muta ese evento hasta el `commit`.
5. **Idempotencia.** `withIdempotency` en `src/lib/idempotency.ts`, con el ámbito `payment.register`: inserta el registro `(scope, key)` o, si ya existía, compara el hash de la petición y devuelve la respuesta guardada (o falla con `IDEMPOTENCY_MISMATCH`).
6. **Regla común de abono.** `postPaymentInTx` en `src/usecases/post-payment.ts`, reutilizada por «Apartar y abonar» y «Extender apartado». Vuelve a autorizar, lee el evento, calcula el saldo (`src/modules/payments/domain/balance.ts`), aplica `assertCanRegisterPayment` y `resolveEffectiveDate` (`src/modules/payments/domain/movements.ts`) e inserta el pago con `paymentsService.insert` (`src/modules/payments/service.ts`).
7. **Confirmación por anticipo (Plus y Max).** Si el abono queda `POSTED` y el evento está apartado y el cobrado alcanza el mínimo (`minDeposit`), pasa a confirmado con un `UPDATE … WHERE status = 'HOLD'` condicional; si no afecta exactamente una fila, falla con `STATE_CHANGED` (`stateChanged` en `src/modules/events/lock.ts`). Se audita como `event.confirm`. `settlePaymentInTx` recibe `confirmable: plan !== 'starter'`. En Starter el abono queda `POSTED` al guardarse y no confirma solo.
8. **Comisión.** `accrualFor` (`src/modules/commissions/domain/entries.ts`) calcula el asiento y `commissionsService.insert` (`src/modules/commissions/service.ts`) lo guarda en todos los planes, en la misma operación que deja el abono `POSTED`. Fuera de Max se ocultan las pantallas y se rechazan pagar, ajustar y anular un pago.

   **Bifurcación (D-27), Plus y Max.** El efectivo queda `POSTED` y escribe su comisión en el acto, como en los pasos 7 a 10. La transferencia y el depósito quedan `PENDING_REVIEW`: no confirman ni escriben comisión, y su recibo sale «Pendiente». Siguen así hasta que `acceptPayment` o `rejectPayment` (`src/usecases/`) los revisan, con el mismo candado del evento y con idempotencia. Aceptar repite los pasos 7 a 10 con la misma regla común (`settlePaymentInTx` de `post-payment`) y re-emite el recibo «Aceptado»; rechazar solo guarda la revisión y re-emite el recibo «Rechazado».

   **Starter.** `postPaymentInTx` publica cualquier método como `POSTED` al guardarse (`status = plan === 'starter' ? 'POSTED' : initialStatus(draft.method)`): efectivo, transferencia y depósito, sin comprobante. El asiento de comisión se escribe en ese momento. No confirma solo. No emite recibo ni contrato, porque el área de documentos está apagada.

9. **Recibo (Plus y Max).** Si `areaOn(plan, 'documents')`, `issueReceiptInTx` en `src/usecases/issue-document.ts` crea el documento en estado pendiente y `enqueueRender` encola el trabajo `documents.render` con `enqueueInTx` (`src/jobs/boss.ts`), que usa `fromPrisma(tx)`: si la transacción se revierte, el trabajo también. En Starter no se llama.
10. **Contrato automático (Plus y Max).** Si el evento acaba de confirmarse y el área de documentos está encendida, `autoIssueContractInTx` (mismo archivo) emite el contrato cuando la configuración lo pide. En Starter no se llama.
11. **Auditoría y respuesta.** `audit.record` (`src/modules/audit/service.ts`) escribe `payment.register` en la misma transacción; `withIdempotency` guarda la respuesta y se hace el `commit`.
12. **Fuera de la transacción.** El worker toma `documents.render` y genera el PDF: `runDocumentsRender` (`src/jobs/handlers/documents-render.ts`) → `renderDocument` (`src/usecases/render-document.ts`). Las llamadas lentas o externas nunca ocurren dentro de una transacción.

Qué lo hace seguro: el candado del evento va antes de las escrituras de negocio; la idempotencia reclama la clave insertando su fila y solo entonces corre el abono (pago, saldo, confirmación, comisión, recibo, trabajo y auditoría) en la misma transacción (o todo o nada); y la repetición con la misma clave devuelve el resultado anterior sin repetir efectos. Contrato: [spec §3.6](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#36-pago-anulación-y-devolución-caso-de-uso-registerpayment-64) y [§5.4](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#54-concurrencia-y-fronteras-transaccionales-p-06).

La garantía de daños que llega junto con un abono se escribe en la misma transacción (`postPaymentInTx`) y se revisa con él. Devolver, retener y anular usan el permiso `guarantee.manage` y no exigen el área del plan.

## Permisos

`src/lib/authz.ts` define tres roles (`OWNER`, `ADMIN`, `SELLER`), la lista cerrada de acciones (`Action`) y la matriz de qué rol puede cuál. Los grupos son acumulativos: lo del vendedor lo puede el administrador, y lo del administrador, el propietario. Las acciones `system.*` solo las tiene el actor de sistema (worker y CLI).

```ts
authorize(ctx, 'payment.register') // lanza ForbiddenError si el rol no la tiene
authorize(ctx, 'event.manage', venueId) // además exige que el salón esté en el alcance
```

- `Ctx` es `{ actor, venueIds }`. `venueIds` es `'ALL'` para el propietario y la lista de salones asignados para los demás; se arma en el servidor (`buildUserCtx`) y nunca viene del cliente.
- `inScope` y `scopeFilter` aplican el alcance en lecturas y escrituras. Un salón fuera del alcance responde «Este salón está fuera de tu alcance».
- La autorización vive en el caso de uso o en el servicio, no en la acción, y las reglas compartidas como `postPaymentInTx` vuelven a autorizar. Las lecturas autorizan en `queries.ts` y la descarga de PDF, en `openDocument`.

Contrato: [spec §4](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#4-matriz-de-permisos-y-alcance-por-salón) (matriz en [§4.3](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#43-matriz-acción--estado--rol)).

## Dinero

`src/lib/money.ts`. Los importes son `bigint` en centavos y los porcentajes, enteros en puntos base (`bps`, de 0 a 10 000). Nunca hay `number` para importes.

```ts
parseMoney('12,500.50') // 1250050n; rechaza más de 2 decimales y negativos si no se permiten
applyBps(1250050n, 1000) // 125005n; redondeo half-up simétrico
formatMoney(1250050n) // '$12,500.50'
```

En JSON y entre cliente y servidor el importe viaja como cadena de centavos (`centsToJson` / `centsFromJson`). `assertSafeInteger` solo se usa para formatear o graficar. Las columnas son `BIGINT`. Contrato: [spec §5.6](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#56-representación-monetaria-p-08).

## Tiempo

`src/lib/time.ts` es el único lugar donde se convierte entre hora local e instante. Las fechas locales son cadenas `AAAA-MM-DD` y las horas, `HH:mm`.

```ts
localToInstant('2026-11-01', '19:00', 'America/Tijuana') // Date (instante UTC)
instantToLocal(paidAt, event.timeZone) // { date, time } en la zona del evento
```

Cada evento congela su zona (`Event.timeZone`, copiada de la empresa al crear o reprogramar). Una hora que no existe por el cambio de horario pasa al primer instante válido; una ambigua toma la primera ocurrencia. Está prohibido `new Date(y, m, d)` y los desfases fijos. La ocupación se guarda como un rango de instantes (`Occupancy.period`) calculado por `src/modules/scheduling/period.ts`. Contrato: [spec §5.3](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#53-tiempo-p-16).

## Errores y `Result`

`src/lib/errors.ts` define `AppError` (con `code`, mensaje, estado HTTP y campo opcional) y sus subclases: `ValidationError` (422), `ForbiddenError` (403), `NotFoundError` (404), `ConflictError` (409) e `IdempotencyMismatchError`. `src/lib/result.ts` define `Result<T>`, que es `{ ok: true, data }` o `{ ok: false, error: { code, message, field? } }`; `toResult` convierte un `AppError` en `Result` y cualquier otro error en `INTERNAL`.

```ts
const result = await registerPaymentAction(eventId, formData)
if (!result.ok) mostrar(result.error.message) // nunca se muestra éxito antes de confirmar
```

Los conflictos de negocio de la base se traducen: la exclusión de ocupación (`23P01`) se vuelve un `ConflictError` legible en `src/modules/scheduling/service.ts`, y el cambio de estado concurrente, `STATE_CHANGED`. `src/lib/pg-error.ts` lee el código SQLSTATE del error; solo `40P01` (bloqueo mutuo) y `40001` (fallo de serialización) se reintentan, dos veces como máximo, en `withTx`. Contrato: [spec §6.4](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#64-vía-única-por-tipo-de-operación).

## Idempotencia

Toda mutación que cobra, devuelve o emite un documento lleva una clave generada por el cliente (UUID) y un ámbito (`payment.register`, `payment.reverse`, `refund.register`, `refund.void`, `document.issue`, `event.hold` y los de las demás operaciones). `withIdempotency` guarda `(scope, key, requestHash, response)`; con la misma clave y los mismos datos devuelve la respuesta guardada, con datos distintos falla con `IDEMPOTENCY_MISMATCH` (409). El worker y el CLI derivan la clave de forma determinista, por ejemplo `hold-expire:<id del evento>:<vencimiento>` en `src/usecases/expire-hold.ts`. Los registros se limpian a los 30 días (`maintenance.cleanup`). Contrato: [spec §5.5](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#55-idempotencia-p-07).

## Plan de la instalación

`src/lib/plan.ts` lee el plan ya validado por `parseEnv` (`src/lib/config.ts`) y responde si un área está encendida (`areaOn`, `assertArea`) y cuál es el tope (`currentPlan`). La navegación, los casos de uso y el worker preguntan ahí. No leen `Settings.enabledModules` para permitir o negar. Un área fuera del plan lanza `ForbiddenError` con «Tu plan no incluye …» (documentos, citas, Cobros, comisiones, gastos, reportes o avisos de WhatsApp).

Las variables son `PLAN` (`starter`, `plus` o `max`), `MAX_VENUES` y `MAX_USERS`. Web y worker leen el mismo archivo. Si faltan o no cuadran, el proceso no arranca.

| Plan                     | Salones | Usuarios |
| ------------------------ | ------: | -------: |
| `starter`                |       1 |        3 |
| `plus`                   |       3 |        8 |
| `max`                    |       5 |       20 |
| `max` con n pasos, n ≥ 1 |   5 + n |  20 + 6n |

Llegar al tope rechaza el alta con «Tu plan permite N salón/salones. Archiva uno para crear otro.» o el mismo texto con usuarios. Quien ya existía por encima del tope sigue operando. La columna `enabled_modules` sigue en `settings` y ya no autoriza.

## Dónde seguir

- Qué módulo es dueño de cada tabla y qué casos de uso existen: [módulos](modulos.md).
- El esquema: [datos](datos.md).
- Lo que corre fuera de la web: [trabajos](trabajos.md).
