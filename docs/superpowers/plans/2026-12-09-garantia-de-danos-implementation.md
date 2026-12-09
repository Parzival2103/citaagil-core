# Garantía de daños de un evento — plan de implementación

> Estado: **aprobado por el usuario el 2026-12-09**, con las cuatro decisiones de «Decisiones de este plan». Sin ejecutar.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Registrar, revisar, devolver o retener la garantía de daños de un evento sin que cuente como cobrado, con caja, reportes y recibos que cuadren.

**Architecture:** Concepto propio (enfoque A del diseño): módulo `src/modules/guarantees` con cinco tablas históricas; los casos de uso coordinan garantía, abono, comprobante y recibo en la misma transacción bajo el candado del evento. El saldo del evento no se toca; la caja suma cuatro orígenes a `cash_movements` y el resultado suma «Garantías retenidas» aparte.

**Tech Stack:** Next.js (App Router, Server Actions), Prisma 7.10.0, PostgreSQL, Zod, `@react-pdf/renderer`, Vitest, pg-boss.

**Spec:** `docs/superpowers/specs/2026-12-09-deposito-garantia-design.md` (aprobado). Contrato general: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`.

## Requisito, criterio y numeración

El PR #89 (integrado en `42d6166`) tomó r33, D-37, R-19, CA-30 y la migración `20261209120000_event_comments`. Esta entrega usa **r34, D-38, R-20 y CA-31**. Si al ejecutar entró otra revisión, tomar los siguientes libres y anotarlo.

| Id | Texto para el spec principal |
|---|---|
| D-38 | La garantía de daños es dinero del cliente en custodia: no es cobrado, no confirma, no genera comisión. Lo retenido es ingreso del salón sin comisión. |
| R-20 | Garantía de daños registrada, revisada, devuelta o retenida fuera del saldo del evento, con caja por fecha efectiva y recibo (D-38). |
| CA-31 | Los ocho incisos de abajo. |

CA-31, incisos (cada tarea cita los suyos):

- **(a) No contamina:** con garantía en custodia, cobrado, pendiente, anticipo, estado del evento, comisión, estado de cuenta, pendiente a 7/30 y cobrado del mes quedan iguales.
- **(b) Conjunto atómico:** si falla uno de los dos, no queda abono, garantía ni recibo. Repetir no duplica; misma clave con otro importe de garantía → `IDEMPOTENCY_MISMATCH`.
- **(c) Revisión conjunta:** aceptar y rechazar mueven ambos; de dos revisores, uno recibe «Ya fue revisado».
- **(d) Concurrencia:** dos recepciones → una; dos resoluciones → una salida de caja; recepción contra vencimiento → una cosa o la otra.
- **(e) Caja y resultado:** recibir, devolver en parte y anular cuadran por fecha y método; anular después no reescribe meses pasados; lo retenido aparece una vez en el resultado y no genera comisión.
- **(f) Permisos:** el Vendedor no resuelve ni anula; fuera de alcance, «no encontrado»; Starter no recibe.
- **(g) Documentos:** un recibo emitido antes se genera idéntico; el conjunto muestra los dos renglones con plantilla genérica y propia.
- **(h) Pantallas:** revisión renderizada en móvil y escritorio (D-25).

## Global Constraints

- **Predecesor:** PR #89 integrado y este worktree sobre ese `origin/main` antes de la tarea 1. #89 toca `eventos/[id]/` (`actions.ts`, `page.tsx`, `event-detail-view.tsx`, `event-types.ts`, `event-history-tab.tsx`) y `prisma/schema.prisma`.
- En pantalla y documentos: **«Garantía de daños»**. En código: `guarantee`, nunca `deposit`.
- Dinero `bigint` en centavos (`parseMoney`, `formatMoney`); tiempo solo con `src/lib/time`.
- Hechos inmutables (I-03, I-10): ningún `UPDATE` salvo transiciones de estado; ningún `DELETE`.
- Candado del evento antes de escribir; idempotencia (I-11); auditoría en la misma `tx` con `entity: 'Event'` (I-09).
- Los recibos ya emitidos se generan idénticos (I-05). No cambiar lo que dibujan `receipt.v1`, `receipt.v2` ni `document.v2` cuando la foto no trae garantía.
- Un módulo no importa el `service.ts` de otro ni escribe sus tablas; coordinan `src/usecases/*`.
- Migraciones: dos, con nombre posterior a `20261209120000`; no editar migraciones aplicadas.
- UI: tokens semánticos, táctil ≥ 44 px, etiqueta además de color, nunca éxito antes de confirmar en servidor.
- Leer la guía correspondiente en `node_modules/next/dist/docs/` antes de escribir código de Next.
- Cerrar cada tarea con `pnpm typecheck` y `pnpm lint` en verde. **Commit solo si el usuario lo pidió**; el mensaje sugerido va en cada tarea.

## Lo que el diseño dejó a criterio (§13), ya decidido

1. **Módulo propio** `src/modules/guarantees` (`domain.ts`, `schemas.ts`, `service.ts`, `queries.ts`). El comprobante sigue siendo de `payments` (`payment_proofs`).
2. **Recibo conjunto: bloque condicional, sin versión nueva.** La foto gana `guarantee` opcional. `receipt.v1` agrega un renglón solo si existe; `receipt.v2` lo pasa por la ranura `notice` que `DocumentV2` ya tiene (así sale con cualquier plantilla publicada y `document.v2.tsx` no se toca).
3. **Recibo de garantía sola: layout fijo** `guarantee-receipt.v1.tsx`. No usa el texto de la plantilla del salón, que habla de un abono. Es `kind = RECEIPT` (folio `R-`), con `guarantee_id`.
4. **Base:** índices únicos parciales y disparadores (tarea 1). Una migración de tablas y otra de la vista de caja.
5. **Pantallas:** bloque debajo de la lista de abonos en Pagos; sin pantalla nueva.

## Decisiones de este plan

- **Vencimiento:** manda la regla 21 (solo en revisión o en custodia impiden vencer). El §11 dice «garantía viva», que incluye las resueltas; en el spec principal se escribirá como la regla 21.
- **Retención y estado:** lo retenido cuenta en el resultado aunque el evento después se cancele o venza; el dinero ya es del salón.
- **Aviso de Inicio:** un solo renglón «Garantías por devolver (n)» que abre el evento de la más antigua (no hay lista de garantías).
- **Starter tras bajar de plan:** además de devolver y retener, se permiten las dos anulaciones.

## Review Focus

1. Re-apartar y abonar un evento Vencido cuya garantía ya se resolvió, con la casilla marcada → falla todo con «Este evento ya tiene una garantía»; la pantalla no ofrece la casilla (tareas 4 y 9).
2. Anular el abono de un envío conjunto → la garantía sigue en custodia y la confirmación lo avisa (tareas 4 y 9).
3. Garantía recibida hoy a las 15:00 y devolución fechada hoy o el día de recepción → la salida no queda antes de la entrada (tarea 3).
4. Retener todo (importe `1,000` escrito con coma) enviando también un método → se acepta, método nulo, sin movimiento de caja (tareas 3 y 7).
5. Retención en un apartado que luego vence → «Garantías retenidas» la sigue contando una vez (tarea 7).

---

### Task 1: Datos, dominio y permiso (R-20 · CA-31 d, f)

**Files:**
- Create: `prisma/migrations/20261210120000_damage_guarantees/migration.sql`, `src/modules/guarantees/{domain,service}.ts`, `tests/db/guarantee-schema.test.ts`, `tests/unit/guarantee-domain.test.ts`
- Modify: `prisma/schema.prisma`, `src/lib/authz.ts`, `tests/unit/authz.test.ts`, `src/modules/payments/service.ts` (`attachProof`), `src/jobs/handlers/maintenance-cleanup.ts`, `tests/db/maintenance-cleanup.test.ts`

**Interfaces — Produces:**

Tablas (Prisma `DamageGuarantee`, `DamageGuaranteeReview`, `DamageGuaranteeVoid`, `DamageGuaranteeSettlement`, `DamageGuaranteeSettlementVoid`; ids `uuid(7)`, columnas en `snake_case`, FK `Restrict`):

| Tabla | Columnas |
|---|---|
| `damage_guarantees` | `event_id`, `amount`, `method` (PaymentMethod), `received_at`, `recorded_at`, `reference?`, `note?`, `registered_by_id`, `payment_id?` (único), `status` (`GuaranteeStatus`: PENDING_REVIEW, HELD, REJECTED, VOIDED) |
| `damage_guarantee_reviews` | `guarantee_id` (único), `decision` (ReviewDecision), `reason?`, `by_id`, `at` |
| `damage_guarantee_voids` | `guarantee_id` (único), `reason`, `by_id`, `at` |
| `damage_guarantee_settlements` | `guarantee_id`, `retained_amount`, `method?`, `reason?`, `settled_at`, `recorded_at`, `by_id`, `status` (`SettlementStatus`: POSTED, VOIDED) |
| `damage_guarantee_settlement_voids` | `settlement_id` (único), `reason`, `by_id`, `at` |

Además `payment_proofs.guarantee_id?` (único) e `issued_documents.guarantee_id?`.

Código:

```ts
// domain.ts
guaranteeAvailability(p: { status: EventStatus; holdExpired: boolean }): PaymentAvailability
guaranteeState(g: { status: GuaranteeStatus; amount: Cents; settlement: { retained: Cents } | null }):
  { state: 'IN_REVIEW' | 'HELD' | 'RETURNED' | 'RETAINED' | 'REJECTED' | 'VOIDED'; retained: Cents; returned: Cents }
assertSettlement(p: { amount: Cents; retained: Cents; method: PaymentMethodName | null; reason: string | null; eventStatus: EventStatus }): void
// service.ts — único escritor de las cinco tablas
guaranteesService.insert(tx, { eventId, amount, method, receivedAt, reference, note, registeredById, status, paymentId }): Promise<{ id: string }>
guaranteesService.review(tx, { guaranteeId, decision, reason, byId }): Promise<{ reviewId: string }>
guaranteesService.void(tx, { guaranteeId, reason, byId }): Promise<{ voidId: string }>
guaranteesService.settle(tx, { guaranteeId, retained, method, reason, settledAt, byId }): Promise<{ settlementId: string }>
guaranteesService.voidSettlement(tx, { settlementId, reason, byId }): Promise<{ voidId: string }>
guaranteesService.linkedTo(tx, paymentId): Promise<{ id: string; amount: Cents; status: GuaranteeStatus } | null>
guaranteesService.inPlayFor(tx, eventId): Promise<boolean> // PENDING_REVIEW, o HELD sin resolución POSTED
// payments/service.ts
paymentsService.attachProof(tx, p: { proofId: string; uploadedById: string } & ({ paymentId: string } | { guaranteeId: string }))
```

`authz.ts`: acción `guarantee.manage` en `ADMIN_PLUS`.

Errores del servicio (`ConflictError`): `GUARANTEE_EXISTS` «Este evento ya tiene una garantía»; `GUARANTEE_ALREADY_REVIEWED` «Ya fue revisado por {nombre}»; `GUARANTEE_NOT_HELD` «La garantía ya no está en custodia»; `GUARANTEE_SETTLED` «Esta garantía ya se devolvió o retuvo»; `SETTLEMENT_VOIDED` «Esta resolución ya está anulada».

`guaranteeAvailability`: permite HOLD no vencido, CONFIRMED y COMPLETED; todo lo demás `GUARANTEE_NOT_ALLOWED_IN_STATE` (409). Cancelado no, para ningún rol.

`assertSettlement` (`ValidationError`): `0 ≤ retained ≤ amount`; `retained > 0` exige motivo de 3 a 500 (`reasonSchema`); `retained < amount` exige método; CANCELLED o EXPIRED exigen `retained === 0n`.

Restricciones SQL (a mano, al final de la migración):
- Único parcial `damage_guarantees(event_id) WHERE status IN ('PENDING_REVIEW','HELD')`; único parcial `damage_guarantee_settlements(guarantee_id) WHERE status = 'POSTED'`.
- `amount > 0`; `retained_amount >= 0`; rechazo exige motivo (copiar la forma de `payment_reviews_reason_required`).
- Disparador de garantía: columnas congeladas; solo `PENDING_REVIEW → HELD|REJECTED` y `HELD → VOIDED`; `VOIDED` prohibido con resolución `POSTED`.
- Disparador de resolución: al insertar, la garantía está `HELD`, `retained_amount <= amount`, `method IS NULL` ⇔ `retained_amount = amount`, motivo no nulo si `retained_amount > 0`; después solo `POSTED → VOIDED`.
- `forbid_fact_change()` en reviews, voids y settlement_voids; sin `DELETE` en garantías y resoluciones.
- `payment_proofs`: `CHECK (num_nonnulls(payment_id, guarantee_id) <= 1)`; `CREATE OR REPLACE FUNCTION payment_proofs_guard()` que trata `guarantee_id` igual que `payment_id` (adjunto = no se borra ni se reasigna).
- `issued_documents`: sustituir `issued_documents_receipt_has_payment` por «`num_nonnulls(payment_id, guarantee_id) <= 1` y `(kind = 'RECEIPT') = (num_nonnulls(...) = 1)`»; en `issued_documents_original_of_matches` el recibo es `'RECEIPT:' || COALESCE(payment_id, guarantee_id)`; `CREATE OR REPLACE` de `issued_documents_guard()` incluyendo `guarantee_id`.

- [ ] **Step 1: Pruebas que fallan.** `guarantee-schema.test.ts` (SQL directo, como `payment-review-schema.test.ts`):
  - dos garantías `HELD` del mismo evento → violación única; `REJECTED` + `HELD` → pasa.
  - resolución con `retained_amount = amount + 1` → error; segunda `POSTED` → violación única.
  - `UPDATE amount` → `I-03`; `HELD → PENDING_REVIEW` → `I-03`; `DELETE` → error.
  - comprobante con `payment_id` y `guarantee_id` → violación; recibo con `guarantee_id` y sin `payment_id` → pasa.
- [ ] **Step 2:** `guarantee-domain.test.ts`: tabla de estados × `holdExpired` para `guaranteeAvailability`; `guaranteeState` con retenido 0 → `RETURNED`, 30000 de 100000 → `RETAINED` con `returned 70000n`; cada rechazo de `assertSettlement`, incluido CANCELLED con retenido 1. `authz.test.ts`: `guarantee.manage` sí OWNER y ADMIN, no SELLER.
- [ ] **Step 3:** `maintenance-cleanup.test.ts`: un comprobante de más de 24 h con `guarantee_id` no se borra.
- [ ] **Step 4:** `pnpm test:db tests/db/guarantee-schema.test.ts` y `pnpm test tests/unit/guarantee-domain.test.ts` → FAIL.
- [ ] **Step 5:** Implementar esquema, migración (`pnpm db:migrate`), dominio, servicio y permiso. `attachProof` y la limpieza exigen `paymentId: null, guaranteeId: null`.
- [ ] **Step 6:** Pruebas y `tests/db/schema.test.ts`, `payment-proofs.test.ts` en verde; `prisma migrate diff` sin diferencias nuevas.
- [ ] **Step 7:** `feat(garantias): tablas, reglas y permiso de la garantía de daños`

---

### Task 2: Recibir y revisar una garantía sola (CA-31 a, d, f)

**Files:**
- Create: `src/modules/guarantees/schemas.ts`, `src/usecases/{guarantee-access,receive-guarantee,review-guarantee}.ts`, `tests/db/receive-guarantee.test.ts`

**Interfaces:**
- Consumes: tarea 1; `toPaymentDraft`, `resolveEffectiveDate`, `initialStatus`, `holdExpiredForReview` (no aplica: sola no confirma).
- Produces:

```ts
lockGuaranteeEvent(tx: Tx, ctx: Ctx, eventId: string): Promise<LockedEvent> // fuera de alcance → NotFoundError (D-20)
receiveGuarantee(ctx, eventId, raw: ReceiveGuaranteeInput): Promise<{ guaranteeId: string; pendingReview?: true }>
acceptGuarantee(ctx, guaranteeId, raw: { idempotencyKey }): Promise<{ guaranteeId: string; eventId: string }>
rejectGuarantee(ctx, guaranteeId, raw: { idempotencyKey; reason }): Promise<{ guaranteeId: string; eventId: string }>
```

`ReceiveGuaranteeInput` = campos del abono (`amount`, `method`, `paidOn?`, `reference?`, `note?`, `proofId?`) + `idempotencyKey`.

Reglas: `payment.register` + `assertArea(plan, 'cobros')`; candado → idempotencia `guarantee.register`; `guaranteeAvailability` con el rol leído dentro de la `tx`; `resolveEffectiveDate` (el mensaje para el Vendedor con fecha pasada habla de «garantías»: agregarle un parámetro opcional de mensaje); efectivo nace `HELD`, el resto `PENDING_REVIEW` con comprobante. **No** llama a `markCustomerWonInTx`, `notifyPaymentPostedInTx` ni comisiones. Aceptar y rechazar: `payment.review` + área `cobros`; claves `guarantee.accept` / `guarantee.reject`; si la garantía tiene `payment_id` → `ValidationError` «Esta garantía se revisa junto con su abono». Aceptar sola se permite en cualquier estado del evento, Cancelado incluido.

Auditoría: `guarantee.register`, `guarantee.accept`, `guarantee.reject`.

- [ ] **Step 1: Pruebas que fallan** (`receive-guarantee.test.ts`, con `seedHeldEvent`, `stageTestProof`):
  - efectivo en Apartado con anticipo 30 %: queda `HELD`; `collectedFor = 0n`, evento sigue `HOLD`, cero `CommissionEntry`, etapa del cliente igual, cero avisos del sistema.
  - transferencia sin comprobante → error en `proofId`; con él → `PENDING_REVIEW`, comprobante adjunto por `guarantee_id`.
  - misma clave dos veces → una fila; misma clave, otro importe → `IDEMPOTENCY_MISMATCH`.
  - dos recepciones concurrentes (`waitForLockWait`) → una gana, la otra `GUARANTEE_EXISTS`.
  - DRAFT, QUOTED, EXPIRED, CANCELLED y HOLD vencido → `GUARANTEE_NOT_ALLOWED_IN_STATE`.
  - Vendedor con fecha de ayer → `PAID_AT_INVALID`; vendedor no asignado → `NotFoundError`; plan Starter → error de área.
  - rechazada y luego otra recepción → pasa; aceptar en evento cancelado → `HELD`; dos aceptaciones → «Ya fue revisado por …».
- [ ] **Step 2:** correr → FAIL. **Step 3:** implementar. **Step 4:** correr → PASS.
- [ ] **Step 5:** `feat(garantias): recibir y revisar una garantía sola`

---

### Task 3: Devolver, retener y anular (CA-31 d, f)

**Files:**
- Create: `src/usecases/{settle-guarantee,void-guarantee,void-guarantee-settlement}.ts`, `tests/db/settle-guarantee.test.ts`
- Modify: `src/modules/guarantees/schemas.ts`, `src/modules/guarantees/domain.ts`

**Interfaces — Produces:**

```ts
settleGuarantee(ctx, guaranteeId, raw: { idempotencyKey; retained: string; method?: PaymentMethodName; reason?: string; settledOn?: LocalDate }): Promise<{ settlementId: string; eventId: string }>
voidGuarantee(ctx, guaranteeId, raw: { idempotencyKey; reason }): Promise<{ guaranteeId: string; eventId: string }>
voidGuaranteeSettlement(ctx, settlementId, raw: { idempotencyKey; reason }): Promise<{ settlementId: string; eventId: string }>
settlementInstant(p: { date: LocalDate | null; receivedAt: Date; timeZone: string; now: Date }): Date // domain.ts
```

Reglas: `guarantee.manage`, **sin** `assertArea` (§10: no dejar dinero atrapado); `lockGuaranteeEvent`; claves `guarantee.settle`, `guarantee.void`, `guarantee.settlement.void`. `retained` se lee con `parseMoney` («0» vale). Si `retained === amount`, el método se guarda nulo aunque llegue. `settlementInstant`: fecha futura o local anterior a la de recepción → error en `settledOn`; hoy → `now`; día pasado → 12:00 locales, y nunca antes de `receivedAt` (se usa el mayor). La auditoría guarda retenido, devuelto, método y motivo.

- [ ] **Step 1: Pruebas que fallan:**
  - retener `"300"` de $1,000 con motivo → resolución con `retained_amount = 30000n`; evento, cobrado y comisión sin cambios.
  - retener `"1,000"` mandando `method: 'CASH'` → pasa, `method` nulo.
  - retener sin motivo, retener más del total, devolver sin método → `ValidationError` en el campo.
  - CANCELLED con retenido > 0 → rechazo; retenido 0 → pasa.
  - recibida hoy, `settledOn` hoy o el día de recepción → `settled_at >= received_at`; día anterior → error.
  - en `PENDING_REVIEW`: resolver y anular → `GUARANTEE_NOT_HELD`.
  - dos resoluciones concurrentes → una; la otra `GUARANTEE_SETTLED`.
  - anular resuelta → error; anular la resolución → vuelve a custodia y se resuelve otra vez; anular la garantía → admite una nueva.
  - Vendedor → `ForbiddenError` en las tres; Administrador de otro salón → `NotFoundError`; Starter resuelve.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS.
- [ ] **Step 5:** `feat(garantias): devolver, retener y anular`

---

### Task 4: Envío conjunto con el abono y revisión conjunta (CA-31 a, b, c, d)

**Files:**
- Modify: `src/modules/payments/schemas.ts`, `src/usecases/{post-payment,accept-payment,reject-payment}.ts`, `tests/unit/payment-input-schema.test.ts`, `tests/unit/idempotency-hash.test.ts`
- Create: `tests/db/joint-guarantee.test.ts`

**Interfaces:**
- Consumes: `guaranteesService.insert|linkedTo|review`, `guaranteeAvailability`, `paymentsService.attachProof`.
- Produces: `paymentInputSchema.guaranteeAmount?: string`; `PaymentDraft.guaranteeAmount?: Cents`; `PostedPayment.guaranteeId?: string`.

`toPaymentDraft`: vacío = ausente y **la propiedad no se agrega** (ni como `null`), para no cambiar el hash de lo ya registrado. Con valor: `> 0` o error «El importe de la garantía debe ser mayor que cero» en `guaranteeAmount`. Así `registerPayment`, `holdEvent` y `extendHold` la comparan sin tocarlos.

`postPaymentInTx`: con `guaranteeAmount` → `assertArea(plan, 'cobros')`, `guaranteeAvailability({ status: event.status, holdExpired })` e `insert` con `paymentId`, mismo método, fecha, referencia, nota y estado (`POSTED` → `HELD`), antes de emitir el recibo. El comprobante queda solo en el abono.

`acceptPayment` / `rejectPayment`: después de `paymentsService.review`, si `linkedTo(paymentId)` está `PENDING_REVIEW`, `guaranteesService.review` con la misma decisión y motivo. Va antes de reemitir el recibo. Si el abono no se puede aceptar, la excepción deja ambos pendientes. La anulación del abono (`reverse-payment`) no se toca.

- [ ] **Step 1: Pruebas que fallan.** Unitarias: `toPaymentDraft` sin garantía no tiene la clave (`'guaranteeAmount' in draft === false`) y el hash de un `payment.register` sin garantía es el mismo literal que hoy. En `joint-guarantee.test.ts`:
  - efectivo $5,000 + garantía $1,000: `collectedFor = 500000n`; la confirmación usa solo 500000n (con anticipo mínimo 550000n sigue `HOLD`); asiento de comisión con base 500000n.
  - atomicidad: con una garantía viva previa, el envío falla con `GUARANTEE_EXISTS` y no queda abono, recibo ni comprobante adjunto.
  - repetir clave → un abono y una garantía; misma clave, otra garantía → `IDEMPOTENCY_MISMATCH`.
  - «Apartar y abonar», «Extender y abonar» y «Re-apartar y abonar» crean las dos filas; re-apartar un Vencido con garantía ya resuelta falla entero y sigue `EXPIRED`.
  - Cancelado con cargo pendiente: abono + garantía → rechazado.
  - aceptar → `POSTED` + `HELD`; rechazar → ambos `REJECTED` con el mismo motivo; dos revisores → uno recibe «Ya fue revisado por …».
  - cancelado después de registrar, con abono mayor al cargo pendiente: aceptar falla y ambos siguen pendientes.
  - anular el abono deja la garantía `HELD`.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS, junto con `register-payment`, `accept-payment`, `reject-payment`, `hold-and-pay` e `idempotency-replay`.
- [ ] **Step 5:** `feat(garantias): recibirla junto con el abono`

---

### Task 5: Un apartado con garantía no vence (CA-31 d)

**Files:**
- Create: `src/modules/guarantees/queries.ts`, `tests/db/expire-guarantee.test.ts`
- Modify: `src/modules/payments/domain/balance.ts` (`isExpirable`), `src/usecases/{expire-hold,expirable-holds}.ts`, `tests/unit/balance.test.ts`

**Interfaces — Produces:** `isExpirable(p: {…; guaranteeInPlay: boolean})` (obligatorio); `guaranteesQueries.eventsInPlay(eventIds: string[]): Promise<Set<string>>`.

- [ ] **Step 1: Pruebas que fallan:** vencido con garantía en revisión o en custodia → `expireHoldIfDue` devuelve `{ expired: false }` y `holds.expire` no lo toma; rechazada, anulada o resuelta (cobrado 0) → expira. Apartar la misma fecha sobre ese apartado → `OccupancyOverlapError`. Recepción concurrente con el vencimiento (hold que vence entre ambas) → o `EXPIRED` sin garantía, o garantía y `HOLD`.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS junto con `expire-hold`, `expire-pending-review`, `hold-payments-expiry`.
- [ ] **Step 5:** `feat(garantias): el apartado con garantía no vence`

---

### Task 6: Recibos (CA-31 a, b, g)

**Files:**
- Create: `src/modules/documents/layouts/guarantee-receipt.v1.tsx`
- Modify: `src/modules/documents/domain/snapshot.ts`, `layouts/{index,receipt.v1,receipt.v2}.tsx`, `src/modules/documents/{service,queries}.ts`, `src/usecases/{document-snapshot,issue-document,receive-guarantee,review-guarantee}.ts`
- Test: `tests/unit/documents-layouts.test.ts`, `tests/unit/documents-layouts-v2.test.ts`, `tests/db/guarantee-receipt.test.ts`

**Interfaces — Produces:**

```ts
// receiptSnapshotSchema
receipt.paymentId: string | null
guarantee?: { amount: Money; standalone: boolean; totalDelivered: Money | null }
// issue-document.ts
issueGuaranteeReceiptInTx(tx, ctx, { eventId, guaranteeId, reviewStatus }): Promise<IssuedRef | null>
reissueGuaranteeReceiptInTx(tx, ctx, { eventId, guaranteeId, reviewStatus: 'ACCEPTED' | 'REJECTED' }): Promise<IssuedRef | null>
```

- `buildReceiptSnapshot` agrega `guarantee` solo si el abono tiene garantía (`standalone: false`, `totalDelivered` = abono + garantía). `receipt.amount`, `amountInWords`, `balance` y `payments` no cambian.
- Sola: `receipt` lleva los datos de la garantía, `paymentId: null`, `standalone: true`. `documentElement` elige `GuaranteeReceiptV1` **antes** de mirar `layoutVersion`.
- `IssueRow` y `documentsService.insertIssued` ganan `guaranteeId`; `originalOf` usa `paymentId ?? guaranteeId`. `receiptsForEvent` indexa por `paymentId ?? guaranteeId`; la fila de la lista de documentos expone `guaranteeId`.
- Textos exactos del conjunto (v1 como renglón tras la cuadrícula; v2 como `notice`): `Garantía de daños (reembolsable, no es abono): $1,000.00` y `Total entregado: $6,000.00`.
- Sola: título «Recibo de garantía de daños»; importe y su letra; texto «Importe recibido en garantía por posibles daños. No es un abono al precio del evento.»; Cliente, Evento, Método (con referencia), Fecha de recepción, Registró; «Revisión: {Pendiente|Aceptado|Rechazado}». Sin saldo.

- [ ] **Step 1: Prueba de no regresión primero.** Antes de tocar los layouts, en las dos pruebas de layouts: renderizar la foto de recibo existente (v1 y v2, con `issuedAt` fijo), calcular `sha256` y escribir ambos literales en la prueba. Correr → PASS. Si CI da otro hash que la máquina local, comparar en su lugar el texto y el número de páginas extraídos antes del cambio.
- [ ] **Step 2: Pruebas que fallan:** foto con `guarantee` → el texto del PDF contiene los dos renglones en v1, en v2 genérica y en v2 con una plantilla sin `{{#abono}}`; v1 sigue en 1 página; la sola muestra «Recibo de garantía de daños» y no «Saldo». DB: envío conjunto emite un recibo con `guarantee`; sola emite uno con folio `R-` y `guarantee_id`; aceptar o rechazar emite otro que sustituye al anterior; rechazo conjunto igual.
- [ ] **Step 3:** FAIL → **Step 4:** implementar → **Step 5:** PASS, incluidos los hashes del Step 1 sin cambiar y el estado de cuenta (`documents-statement`, `contract-statement`) sin renglón de garantía.
- [ ] **Step 6:** `feat(garantias): recibo con la garantía y recibo propio`

---

### Task 7: Caja y reportes (CA-31 a, e)

**Files:**
- Create: `prisma/migrations/20261210130000_cash_movements_guarantees/migration.sql`, `tests/db/guarantee-cash.test.ts`
- Modify: `src/modules/reports/{queries,lens,export}.ts`, `src/modules/reports/domain/{cash,lens,sales}.ts`, `src/app/(app)/cobros/{movement-card,movement-detail,movements-filter,month-summary,movements}.tsx`, `src/app/(app)/(v0)/inicio/page.tsx`, `src/app/(app)/reportes/{page,report-blocks}.tsx`, `tests/unit/{cash-movements,reports-lens,reports-domain,movements-filter}.test.ts`

**Interfaces — Produces:**

- `CashSource` + `'GUARANTEE' | 'GUARANTEE_VOID' | 'GUARANTEE_REFUND' | 'GUARANTEE_REFUND_VOID'`, signos `+1, −1, −1, +1`; etiquetas «Garantía de daños recibida», «Anulación de garantía de daños», «Devolución de garantía de daños», «Anulación de devolución de garantía de daños».
- `MonthLens.retained: Cents`; `buildMonthLens({ totals, commission, retained, withCosts })`; `operatingResult({ collected, retained, expenses, commission })` = `collected + retained − expenses − commission`; `OperatingRow.retained`; `hasLensActivity` la considera.
- `movements-filter`: grupo nuevo «Garantías» con los cuatro orígenes.

Vista: `CREATE OR REPLACE VIEW cash_movements` copiando la definición de `20261024201802_v6b_…` y agregando cuatro `UNION ALL`, mismas columnas:

| source | de | filtro | importe | fecha | método |
|---|---|---|---|---|---|
| GUARANTEE | `damage_guarantees` | `status IN ('HELD','VOIDED')` | `amount` | `received_at` | garantía |
| GUARANTEE_VOID | `damage_guarantee_voids` | — | `amount` | `at` | garantía |
| GUARANTEE_REFUND | `damage_guarantee_settlements` | `amount − retained_amount > 0` | la resta | `settled_at` | resolución |
| GUARANTEE_REFUND_VOID | `damage_guarantee_settlement_voids` | la resta > 0 | la resta | `at` | resolución |

Retenido: Σ `retained_amount` de resoluciones `POSTED` de eventos con `event_date` en el rango y en el alcance, **sin filtro de estado**. `fetchOperatingResults` incluye además los eventos con retención aunque estén `EXPIRED`. Se muestra como renglón «Garantías retenidas» solo si es distinto de cero (Plus: cobrado y ese renglón; Max: también el resultado). `COLLECTION_SOURCE_LIST` y `collectedInPeriod` **no** cambian. El CSV `resultado-operativo` gana la columna `garantías retenidas` después de `cobrado`.

- [ ] **Step 1: Pruebas que fallan** (`guarantee-cash.test.ts`):
  - recibir $1,000 efectivo en octubre, devolver $700 por transferencia en noviembre: movimientos `+100000n CASH` en octubre y `−70000n TRANSFER` en noviembre; `monthTotals` por método cuadra.
  - anular la resolución en diciembre agrega `+70000n` en diciembre; octubre y noviembre sin cambios. Anular la garantía agrega `−amount` con la fecha de anulación.
  - en revisión y rechazada: cero movimientos. Retener todo: solo la entrada.
  - `lensQueries.month` del mes del evento: `collected` igual que sin garantía, `retained = 30000n`, `result` = cobrado + 30000n − gastos − comisión, `otherMonths` sin cambios; comisión sin asiento nuevo.
  - evento con solo retención aparece en `operatingResults` con la misma cifra; apartado que luego vence sigue contando una vez.
  - `pendingCollection` y venta contratada iguales con y sin garantía.
- [ ] **Step 2:** actualizar unitarias (`operatingResult`, etiquetas, filtro) → FAIL.
- [ ] **Step 3:** implementar; `pnpm db:migrate` → **Step 4:** PASS con `cash-movements-query`, `reports-lens`, `reports-export`.
- [ ] **Step 5:** `feat(reportes): la garantía en caja y las retenciones en el resultado`

---

### Task 8: Cola de revisión, comprobante y avisos de Inicio (CA-31 c, d, f)

**Files:**
- Create: `src/usecases/open-guarantee-proof.ts`, `src/app/api/guarantee-proofs/[guaranteeId]/route.ts`
- Modify: `src/modules/payments/review-queries.ts`, `src/modules/guarantees/queries.ts`, `src/app/(app)/cobros/{page,review-card,review-actions,actions,effect-text}.ts(x)`, `src/app/(app)/(v0)/inicio/pending.ts`
- Test: `tests/db/{review-queries,home-pending}.test.ts`, `tests/unit/cobros-effect.test.ts`, `tests/db/payment-proofs-route.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`

**Interfaces — Produces:**

- `ReviewItem` gana `kind: 'payment' | 'guarantee'` y `guaranteeAmount: Cents | null`. Sola: `id` = garantía, `amount` = garantía, sin efecto contable (`effect.confirms = false`, `blockedMessage` solo si ya no se puede). Conjunto: un elemento, `amount` = abono; el efecto usa solo el abono.
- `queue` mezcla ambos por `recordedAt, id`; `count` = abonos pendientes + garantías pendientes sin `payment_id`.
- `openGuaranteeProof(ctx, guaranteeId): Promise<ProofDownload>`: mismas reglas y errores que `openPaymentProof`; si la garantía tiene `payment_id`, sirve el del abono.
- `guaranteesQueries.pendingReturn(ctx, venueId?, now?): Promise<{ eventId; customerName; eventDate }[]>`: `guarantee.manage`; `HELD` sin resolución `POSTED`, con fecha del evento anterior a hoy (zona del evento) o evento CANCELLED/EXPIRED; ordenada por fecha. Sin filtro de plan.
- `guaranteesQueries.expiredHoldsWithOnlyGuarantee(ctx, venueId?, now?): Promise<{ eventId; customerName; eventDate }[]>`: `guarantee.manage`; evento `HOLD` con el plazo cumplido, garantía `PENDING_REVIEW` (o `HELD` sin resolución `POSTED`), sin cobrado y sin abono en revisión; ordenada por fecha del evento. Sin filtro de plan. `pending.ts` pinta un renglón por evento: «Apartado vencido con garantía», detalle `{cliente} · {fecha}`, enlace `/eventos/{id}?tab=pagos`, tono `danger`.

Textos: tarjeta conjunta «Total $…» y «Abono $… + Garantía $…»; sola «Garantía de daños» y como efecto «Queda en custodia. No cuenta como cobrado.». Inicio: «Por revisar (n)» (antes «Abonos por revisar»), «Garantías por devolver (n)» con detalle «La más antigua: {cliente} · {fecha}» y enlace `/eventos/{id}?tab=pagos`. Cobros: «Movimientos de caja y dinero por revisar», «No hay nada por revisar. Ya terminaste las revisiones pendientes.».

- [ ] **Step 1: Pruebas que fallan:** cola con un conjunto y una sola → 2 elementos, `count = 2`, `pendingAfter` sin la garantía; Administrador de otro salón no ve ninguno; `pendingReturn` incluye evento de ayer y cancelado futuro, excluye hoy, en revisión y resuelta; `expiredHoldsWithOnlyGuarantee` incluye el apartado vencido con garantía en revisión y en custodia, y excluye el vigente, el que tiene abono (aceptado o en revisión), la garantía rechazada, anulada o resuelta, y el salón fuera de alcance; comprobante de garantía sola → 200 en alcance, 404 fuera; `describeEffect` de una garantía. Actualizar los textos esperados en `home-pending` y el e2e.
- [ ] **Step 2:** FAIL → **Step 3:** implementar (`review-actions` llama a las acciones de garantía cuando `kind === 'guarantee'`) → **Step 4:** PASS.
- [ ] **Step 5:** `feat(cobros): garantías en la cola de revisión y aviso en Inicio`

---

### Task 9: Detalle del evento, pestaña Pagos (CA-31 a, f, h)

**Files:**
- Create: `src/app/(app)/eventos/[id]/{guarantee-actions.ts,guarantee-block.tsx,guarantee-forms.tsx}`, `tests/unit/guarantee-block.test.ts`
- Modify: `eventos/[id]/{page,payments-tab,payment-fields,register-payment-form,scheduling-actions,reverse-payment-form,documents-tab,event-history-tab}.tsx`, `src/app/(app)/payment-form.ts`, `src/modules/guarantees/queries.ts`, `tests/unit/payment-form.test.ts`

**Interfaces — Produces:**

```ts
guaranteesQueries.forEvent(ctx, eventId): Promise<{ guarantees: GuaranteeRow[]; live: boolean; canReceive: boolean; canManage: boolean }>
```
Mismas reglas de acceso que `paymentsQueries.forEvent` (D-34). `GuaranteeRow`: id, importe, `state/retained/returned`, método, fecha, quién, `paymentId`, motivo de rechazo o anulación, resolución vigente con su motivo, recibo y comprobante. `canReceive` = plan con `cobros`, `payment.register`, sin viva y `guaranteeAvailability` permite. Importes como cadena hacia el cliente.

Server Actions (`requireCtx()` → caso de uso → `Result`): `receiveGuaranteeAction`, `settleGuaranteeAction`, `voidGuaranteeAction`, `voidSettlementAction`.

Pantalla:
- `PaymentFields` gana `allowGuarantee`: casilla «Incluye garantía de daños», campo «Importe de la garantía» (obligatorio con la casilla) y «Total que entrega: $…». `readPaymentFields` lee `guaranteeAmount` / `payGuaranteeAmount`. `allowGuarantee` es falso en Starter, evento Cancelado o con garantía viva. «Saldo después de este abono» y «queda confirmado» no la suman.
- Bloque «Garantía de daños»: `$1,000.00 · En custodia · Efectivo · 12 dic · Ana` y botones «Devolver completa», «Retener una parte», «Anular» (solo `canManage`); «Anular resolución» en las resueltas; «Recibir garantía» si `canReceive`. Estados: En revisión, En custodia, Devuelta, Retenida $… (devuelto $…), Rechazada, Anulada; rechazadas y anuladas quedan con motivo. Sin garantías y sin `canReceive`, el bloque no aparece.
- Confirmaciones: «Sale de caja $… · Se queda el salón $…». En evento Cancelado o Vencido no se ofrece «Retener una parte».
- Anular un abono con garantía enlazada, o la garantía enlazada a un abono: «El abono y la garantía se anulan por separado; el otro no cambia.».
- Documentos: «Recibo de garantía de daños». Historial: «Garantía de daños recibida / aceptada / rechazada / anulada / devuelta o retenida» y «Resolución de garantía anulada».

- [ ] **Step 1: Pruebas que fallan:** `payment-form` lee la garantía solo cuando viene; `guarantee-block`: Vendedor sin botones de resolver, Cancelado sin «Retener una parte», nada que pintar sin filas ni `canReceive`.
- [ ] **Step 2:** FAIL → **Step 3:** implementar → **Step 4:** PASS, `pnpm build`.
- [ ] **Step 5: Revisión renderizada** (`pnpm dev`) en 375 px y escritorio: carga, error de servidor, sin garantía, conjunto en revisión, retenida con motivo de 500 caracteres, Vendedor; además la tarjeta de «Por revisar» y los renglones de Cobros, Inicio y Reportes, y el aviso «Apartado vencido con garantía». Anotar qué se vio.
- [ ] **Step 6:** `feat(eventos): garantía de daños en Pagos`

---

### Task 10: Documentación y cierre (coordinador)

**Files:** spec principal, `docs/decisions.md`, `docs/status.md`, `CHANGELOG.md`, `docs/funciones/{pagos-y-saldo,caja-gastos-cobros,documentos,panel-y-reportes,eventos-y-cotizaciones}.md`, los mismos nombres en `docs/qa/casos/`, `docs/qa/permisos.md`, `docs/manual/{propietario,administrador,vendedor}.md`, `docs/producto/{modulos,lo-que-no-hace}.md`, `docs/tecnica/{datos,modulos,arquitectura}.md`

- [ ] **Step 1: Pedir el OK del usuario** antes de editar el spec principal. Aplicar r34 con la tabla del diseño §11 (con D-38, R-20, CA-31 y §3.4 redactado como la regla 21). El índice maestro solo se toca si el usuario lo pide.
- [ ] **Step 2:** Actualizar la documentación del área (playbook → «Documentar una entrega»), incluida en `lo-que-no-hace.md` la lista de no objetivos del diseño §2. La guía de producto la aprueba el usuario.
- [ ] **Step 3:** `pnpm typecheck`, `pnpm lint`, `pnpm test:all`, `pnpm build`, `pnpm test:e2e`, `pnpm docs:check`, `pnpm check:versions`. Registrar en `docs/status.md` solo lo ejecutado, separando implementado de verificado.
- [ ] **Step 4:** `docs(garantias): spec r34 y documentación de la entrega`
