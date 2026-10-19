# V3 Pagos y saldo — alcance y diseño

> **For agentic workers:** este documento fija alcance, módulos, modelo de datos y decisiones de diseño. Los planes TDD ejecutables se escriben aparte (`writing-plans`) una vez aprobado este documento: **dos planes en secuencia, V3a y V3b**, cada uno con su rama, su puerta y su merge antes de empezar el siguiente. REQUIRED SUB-SKILL al implementar: `superpowers:subagent-driven-development` o `superpowers:executing-plans`.

**Goal:** Registrar el dinero de cada evento —abonos, anulaciones y devoluciones— con idempotencia, saldo derivado y confirmación automática por anticipo, generando en la misma transacción los asientos de comisión (D-19), y abrir el cambio de líneas con pagos que la matriz §4.3 permite.

**Architecture:** Dos módulos nuevos. `src/modules/payments/` es dueño de `Payment`, `PaymentReversal`, `Refund` y `RefundVoid`; su `domain/` tiene el saldo (`balance.ts`) y la regla de qué movimiento admite cada estado (`movements.ts`). `src/modules/commissions/` es dueño de `CommissionEntry`; su `domain/entries.ts` tiene la aritmética de §5.6. Dirección permitida de imports de dominio: `commissions → payments → events → scheduling` (§6.3). Los casos de uso en `src/usecases/` abren la transacción, toman el candado del evento, aplican idempotencia (orden §5.5 del cierre 2) y coordinan los servicios. Nada se encola en V3 (los recibos son V4).

**Tech Stack:** El mismo de V0–V2. Sin paquetes nuevos.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4) §3.2, §3.4, §3.6, §4.3, §5.1, §5.2 (I-03, I-04, I-07, I-07b, I-07c, I-08, I-11), §5.4, §5.5, §5.6, §7.2 (Detalle, Registrar abono), §9.2 (CA-1, CA-3, CA-4, CA-9, CA-12, CA-16, CA-17, CA-23, CA-25). Depende de V2 y de los dos cierres de correcciones (en `main` desde `e33ef7b`): candado antes de la idempotencia, `withTx` con reintento, líneas anuladas con `removedAt`, contratado ≥ 0, vendedor con el salón del evento.

## Decisiones de alcance (acordadas con el usuario el 2026-10-16)

Las marcadas **[spec]** precisan o se apartan del texto del spec; el coordinador las anota en el spec con aprobación del usuario antes de cerrar V3a.

1. **Asientos de comisión en V3, siempre [spec].** `registerPayment`, `reversePayment`, `registerRefund` y `voidRefund` escriben `ACCRUAL`/`REVERSAL`/`REFUND_ADJ` en la misma transacción **aunque `enabledModules.commissions` esté apagado**. Apagado solo oculta pantallas de comisiones y el pago de comisiones (V6). Motivo: §5.6 prohíbe recalcular después; un pago sin asiento no se podría reparar al encender el módulo.
2. **D-14 se evalúa con `cobrado > 0` [spec].** Un `HOLD` vencido no expira si el dinero neto recibido es mayor que cero. Con todos sus pagos anulados o devueltos (cobrado = 0) vuelve a expirar solo. El mismo criterio alimenta `apartadoVencidoConAbono`. Sustituye a "existe un `Payment POSTED`" de §3.2.
3. **Cargo de un cancelado [spec].** En `CANCELLED`, solo P/A registran abonos y con tope = pendiente (`cancellationChargeAmount − cobrado`). No confirma nada.
4. **Cambio de líneas según §4.3, con D-26:** `HOLD` sin pagos, el vendedor agrega y quita dentro de catálogo y tope de descuento; el propietario y el administrador pueden todo. Con cobrado > 0, el vendedor solo agrega paquete o servicio del catálogo, sin motivo y sin quitar; quitar, el importe libre y el descuento quedan para el propietario o el administrador, con motivo. Un confirmado sin abono sigue cerrado para el vendedor. Realizado, cancelado y vencido: nadie.
5. **Anticipo mínimo vigente [spec].** Regla del salón si existe, si no la de `Settings`. `PERCENT` → `applyBps(contratado, bps)`; `FIXED` → `min(fijo, contratado)`. Con contratado = 0 no hay anticipo: **ningún abono confirma automáticamente** (hay que cotizar o que P/A confirmen sin anticipo). Siempre con el contratado vigente.
6. **Fecha efectiva [spec].** Se captura un día local (default hoy, zona del evento). V solo hoy; P/A hoy o un día pasado; nadie un día futuro. Hoy → la hora real; día pasado → las 12:00 locales de ese día (conversión solo en `src/lib/time`). `recordedAt` siempre es la hora real. Lo mismo para `refundedAt`.
7. **Liquidación [spec].** `Settings.settlementDaysBefore` solo produce el aviso "Liquidar antes del <eventDate − N días>" y el indicador derivado `liquidacionVencida` (pasada esa fecha con pendiente > 0). No bloquea ni cambia estado.
8. **"Apartar y abonar", "Re-apartar y abonar" y "Extender y abonar" solo en el Detalle [spec].** Los formularios de Apartar/Re-apartar/Extender ganan "Registrar abono ahora". La captura rápida no cambia (§7.2 la menciona; se anota la desviación).
9. **Pantallas:** pestaña Pagos del Detalle y pestaña Pagos de la ficha del cliente. **Cobros** sigue deshabilitado (V6) y los pendientes de P/A esperan a Inicio (V7).
10. **`anticipoInsuficiente` se marca también** en un confirmado sin anticipo por excepción; el Detalle lo explica como "Confirmado sin anticipo completo".
11. **Etapa Cotizado automática [spec].** Decisión del cierre 2: se queda (solo avanza de Contactado a Cotizado). Anotarla en §3.3.
12. **Tarea 0 de V3a:** `/clientes/<id>` inexistente responde 404 (hoy HTTP 500) y se corrige el desborde horizontal de 2 px a 390 px que encontró la revisión del cierre 2.

## Modelo de datos

**Migración de V3a** (una, en la tarea de esquema):

- **`Payment`** (`payments`): `id`, `eventId`, `amount BigInt` con `CHECK (amount > 0)`, `method` (`PaymentMethod`: `CASH | TRANSFER | OTHER`), `paidAt`, `recordedAt` (default `now()`), `reference?`, `note?`, `registeredById`, `status` (`PaymentStatus`: `POSTED | REVERSED`, default `POSTED`). Índice `(eventId)`.
- **`PaymentReversal`** (`payment_reversals`): `id`, `paymentId @unique`, `reason`, `byId`, `at` (default `now()`).
- **`CommissionEntry`** (`commission_entries`): `id`, `eventId`, `beneficiaryUserId`, `rateBps Int`, `kind` (`CommissionEntryKind`: `ACCRUAL | REVERSAL | REFUND_ADJ | MANUAL_ADJ | PAYOUT`; V3 solo produce los tres primeros, los otros se definen ya para no hacer `ALTER TYPE` en V6), `amount BigInt` y `baseAmount BigInt` con signo, `sourceType` (`PAYMENT | REVERSAL | REFUND | REFUND_VOID`), `sourceId`, `reason?`, `createdAt`. `@@unique([sourceType, sourceId, kind, beneficiaryUserId])` (I-07b); índices `(eventId)` y `(beneficiaryUserId)`.
- **Trigger I-03 en `payments`** (SQL manual en la migración): `BEFORE UPDATE` rechaza cambios de `amount`, `method`, `paid_at`, `recorded_at`, `event_id` y `registered_by_id`, y cualquier cambio de `status` que no sea `POSTED → REVERSED`.

**Migración de V3b**: **`Refund`** (`refunds`: `id`, `paymentId`, `eventId`, `amount > 0`, `method`, `refundedAt`, `recordedAt`, `reason`, `byId`, `status` `POSTED | VOIDED`; índices `(paymentId)`, `(eventId)`) y **`RefundVoid`** (`refund_voids`: `refundId @unique`, `reason`, `byId`, `at`), con el mismo trigger de inmutabilidad (`status` solo `POSTED → VOIDED`).

Columnas de fecha como el resto del proyecto (`DateTime`, UTC). Sin columnas de saldo ni de indicadores (I-04). No se tocan migraciones aplicadas.

## Reglas de dominio (puras, Vitest sin BD)

- **`src/modules/payments/domain/balance.ts`**
  - `contracted(lines)`: Σ de líneas vigentes (`removedAt: null`).
  - `collected(payments, refunds)`: Σ `Payment POSTED` − Σ `Refund POSTED`; nunca negativo.
  - `exigible(event, contracted)`: contratado; en `CANCELLED`, `cancellationChargeAmount ?? 0`.
  - `pending = max(exigible − cobrado, 0)`, `credit = max(cobrado − exigible, 0)`.
  - `minDeposit(rule, contracted): Cents | null` (decisión 5).
  - `indicators(...)`: `sinPagos`, `conAnticipo`, `anticipoInsuficiente`, `apartadoVencidoConAbono`, `liquidado`, `conSaldoAFavor`, `liquidacionVencida`, `settleBy: LocalDate`.
  - `isExpirable(status, holdExpiresAt, collected, now)`: `HOLD`, vencido y cobrado = 0 (decisión 2). Fuente única para `expireHoldIfDue`, `listDueHoldIds` y `findExpirableHoldsOverlapping`.
- **`src/modules/payments/domain/movements.ts`**
  - `assertCanRegisterPayment(role, status, holdExpired, amount, pending)`: `HOLD` vigente, `CONFIRMED`, `COMPLETED` → todos; `HOLD` vencido → `HOLD_EXPIRED_ADMIN_REQUIRED` (V) o `HOLD_EXPIRED_USE_EXTEND` (P/A, que deben usar "Extender y abonar"); `CANCELLED` → solo P/A y `amount ≤ pending` (`AMOUNT_EXCEEDS_PENDING`); `DRAFT`/`QUOTED`/`EXPIRED` → `PAYMENT_NOT_ALLOWED_IN_STATE` con el mensaje "Aparta la fecha y registra el abono en el mismo paso".
  - `resolveEffectiveDate(role, localDate, today, timeZone, now)`: decisión 6; `PAID_AT_INVALID`.
  - `assertCanRefund(status)`: `HOLD`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, `EXPIRED` (V3b).
- **`src/modules/commissions/domain/entries.ts`** (§5.6 al pie de la letra)
  - `accrualFor({ paymentAmount, contracted, consumedBase, rateBps })` → `{ baseAmount, amount }` con `baseAmount = min(pago, max(contratado − baseConsumida, 0))`.
  - `reversalOf(accrual)` → negativo exacto.
  - `refundAdjFor({ refundAmount, accrual, priorRefundAdjBase })` → base liberada primero, sin ajuste si ya estaba liberada.
  - `consumedBase(entries)`, `isOverBase(contracted, consumedBase)` (`comisionSobreBase`).
  - Prueba unitaria con el escenario completo de CA-12 en centavos.

## Casos de uso (`src/usecases/`)

Orden en todos: `authorize(acción)` → `withTx` → `lockEventInScope` → `withIdempotency` (si aplica) → reglas → efectos → `audit.record`. Respuestas con importes como cadena decimal entera (la repetición idempotente devuelve exactamente lo mismo).

**V3a**
- **`registerPayment(ctx, eventId, input)`** — `payment.register`, scope `payment.register`. `movements.assertCanRegisterPayment` → `Payment` → saldo bajo el candado → si `HOLD` vigente y `minDeposit ≠ null` y `cobrado ≥ minDeposit`: `UPDATE … WHERE status = 'HOLD'` a `CONFIRMED`, `holdExpiresAt = null`, auditoría `event.confirm` → `ACCRUAL` (beneficiario = vendedor actual, tasa = `Event.commissionRateBps`) → auditoría `payment.register`. Devuelve `{ paymentId, confirmed, balance }`. Actor de sistema → `Forbidden` (CA-23). Toda la lógica de abono vive en un ayudante interno `postPaymentInTx(tx, ctx, locked, input)` que reutilizan las combinaciones.
- **`holdEvent` con `payment?`** ("Apartar y abonar"; desde `EXPIRED` es "Re-apartar y abonar", solo P/A con motivo). Una clave (scope `event.hold`) cuyo `request` incluye el pago.
- **`extendHold` con `payment?`** ("Extender y abonar", P/A con motivo, también sobre `HOLD` vencido). Con pago gana idempotencia: scope `event.extend` (nuevo en §5.5; anotarlo).
- **`reversePayment(ctx, paymentId, { reason, idempotencyKey })`** — `payment.reverse` (P/A), scope `payment.reverse`. Candado del evento del pago → `PAYMENT_REVERSED` si ya lo está → `PaymentReversal`, `status = REVERSED` condicional → `REVERSAL` exacto del `ACCRUAL` → auditoría con motivo. Nunca cambia el estado del evento (D-14).
- **`expireHoldIfDue`**: bajo el candado, `cobrado > 0` → `{ expired: false }` **sin** registro idempotente (cierre 2). `listDueHoldIds` y `findExpirableHoldsOverlapping` excluyen los de cobrado > 0.

**V3b**
- **`registerRefund(ctx, paymentId, input)`** — `refund.manage`, scope `refund.register`. Pago `POSTED` (si no, `PAYMENT_REVERSED`) → disponible = pago − Σ devoluciones `POSTED` (`REFUND_EXCEEDS_AVAILABLE`) → `Refund` → `REFUND_ADJ` con beneficiario y tasa del `ACCRUAL` origen → auditoría.
- **`voidRefund(ctx, refundId, input)`** — `refund.manage`, scope `refund.void`. `RefundVoid`, `status = VOIDED` condicional, inverso exacto del `REFUND_ADJ` (si lo hubo).
- **`reversePayment`** gana `PAYMENT_HAS_REFUNDS`.
- **`quoteEventLine` / `removeEventLine`** amplían estados según la decisión 4; con `CONFIRMED` o cobrado > 0 exigen `reason` (`LINE_CHANGE_REASON_REQUIRED`) y lo auditan. Los asientos no se tocan.
- **`updateNonMonetary`**: en `HOLD` todos; en `CONFIRMED` P/A todo, V solo asistentes/tipo/notas. Fecha y horario **no** cambian con ocupación viva (solo Reprogramar, I-02b).

## Pantallas

- **Cabecera del Detalle:** contratado, cobrado, pendiente y saldo a favor desde el servidor (se retira el cálculo del cliente y el "$0.00" fijo). Indicadores con texto: "Confirmado sin anticipo completo", "Apartado vencido con abono: decide un administrador", "Liquidar antes del <fecha>" / "Liquidación vencida", "Comisión sobre la base" (P/A, V3b).
- **Pestaña Pagos:** lista (fecha efectiva, método, importe, quién registró, "registrado el …" si es retroactivo; anulado tachado con fecha y motivo; en V3b devoluciones anidadas con "Anular devolución"). "Registrar abono" según el prototipo aprobado de V0.5: importe decimal, método, fecha efectiva (oculta para V), referencia, nota, "Saldo después de este abono" y "Con este abono el evento queda confirmado"; botón bloqueado hasta la respuesta; clave conservada en el reintento (patrón C-8/C-9). Oculto con explicación donde el rol o el estado no permiten abonar. Acciones P/A "Anular pago" y "Devolver" (V3b) con confirmación que resume importe, motivo y efecto. Sin recibos (V4).
- **Apartar / Re-apartar / Extender:** casilla "Registrar abono ahora" con los mismos campos; Re-apartar y Extender con abono solo P/A, con motivo.
- **Precio en `HOLD`/`CONFIRMED`:** agregar/quitar según rol y estado; campo "Motivo del cambio" para P/A cuando hay pagos o está confirmado.
- **Ficha del cliente → Pagos:** abonos de sus eventos en alcance, con enlace al Detalle; sin conteos fuera de alcance (D-20).

## Permisos

Sin acciones nuevas en `src/lib/authz.ts`: `payment.register` (V+), `payment.reverse` (A+), `refund.manage` (A+), `event.hold` (V+), `event.manage` (A+) para extender, re-apartar con abono y cambiar líneas con motivo, `event.price.catalog` / `event.price.free`. El estado y el rol finos los decide `movements.ts` dentro del caso de uso.

## Pruebas y criterios de cierre

Concurrencia siempre con dos conexiones PostgreSQL reales y `waitForLockWait` o barreras.

**V3a**
- **CA-3** (con pagos): `HOLD` vencido con cobrado > 0 no expira por cron ni en línea; un apartado solapado recibe `ConflictError`; V recibe `HOLD_EXPIRED_ADMIN_REQUIRED`; "Extender y abonar" de A deja vencimiento nuevo, pago y auditoría con motivo en una transacción; con el pago anulado vuelve a expirar.
- **CA-4**: misma clave y payload → un `Payment`, un `ACCRUAL`, respuesta idéntica; importe distinto → `IDEMPOTENCY_MISMATCH` sin efectos; anular → `REVERSED`, cobrado baja, `REVERSAL` exacto, auditoría con motivo.
- **CA-12** (pagos y anulación): S1/S2, tasa congelada, base limitada al contratado, beneficiario y tasa de origen en el `REVERSAL`.
- **CA-16** (a) dos abonos sobre un `HOLD`: una sola confirmación y dos `ACCRUAL`; (d) expiración contra pago confirmatorio: nunca ambas.
- **CA-1** (abonar/anular fuera de alcance, también por repetición de clave), **CA-9** (aritmética), **CA-23** (sistema no abona).
- Unitarias de `balance.ts`, `movements.ts`, `entries.ts`.
- **E2E** (390×844): ficha → nueva reserva → cotizar → apartar y abonar el anticipo → "Confirmado" (tramo de CA-11).
- **CA-25** de las pantallas de V3a con P, A y V; tarea 0 incluida.

**V3b**
- **CA-17** completo; **CA-16** (b) dos devoluciones contra el disponible, (e) anulación contra devolución.
- **CA-12** completo salvo `payCommission` (V6): `REFUND_ADJ` en el orden declarado, reducir el contratado con pagos sin tocar asientos y `comisionSobreBase`.
- Cambio de líneas por rol y estado con motivo; datos no monetarios en `HOLD`/`CONFIRMED` sin mover la fecha.
- **E2E**: devolver y anular la devolución desde la pestaña Pagos.
- **CA-25** de las pantallas de V3b con P, A y V.

## Qué no hace esta entrega

Recibos, contratos, estado de cuenta y `autoIssueContract` (V4); vista `cash_movements`, pantalla Cobros, gastos y `payCommission`/`PAYOUT`/`MANUAL_ADJ` (V6); Inicio con pendientes de P/A y KPIs (V7); sugerir la etapa Ganado al confirmar (D-C); descuento capturado como porcentaje y líneas `PER_PERSON`; citas y WhatsApp (V5); fusión de clientes.
