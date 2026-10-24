# V6b Caja, gastos y comisiones — alcance y diseño

> **For agentic workers:** este documento fija alcance, modelo de datos y decisiones de diseño de V6b. El plan TDD ejecutable se escribe aparte (`writing-plans`) una vez aprobado este documento y aplicado el parche r7 al spec: **un solo plan**, una rama, una puerta y un merge, con dos pausas de revisión intermedias. REQUIRED SUB-SKILL al implementar: `superpowers:subagent-driven-development` o `superpowers:executing-plans`.

**Goal:** Cobros muestra la caja como vista de los hechos ya registrados (movimientos por fecha efectiva con signo, reporte por día y por método), el Propietario y el Administrador registran y anulan gastos de evento, de salón y generales, y las comisiones dejan de ser solo asientos internos: pantalla por rol, ajustes manuales con motivo, pago al vendedor por saldo y su anulación. El porcentaje de comisión por defecto pasa a 10 % y se edita en Equipo (H-34).

**Architecture:** La caja es la vista SQL `cash_movements` (`UNION ALL`, §8.5), creada en la migración y leída con `$queryRaw` desde un módulo nuevo `src/modules/reports/` con el filtro de alcance en el `WHERE`; no se declara en `schema.prisma`. Módulo nuevo `src/modules/expenses/` dueño de `Expense` y `ExpenseVoid`. `src/modules/commissions/` pasa a ser dueño de `CommissionPayment`, `CommissionPaymentVoid`, los ajustes manuales y el pago. Casos de uso nuevos en `src/usecases/` donde hay candado de otra tabla: gasto de evento (candado de `events`), ajuste de comisión (candado de `events`), pago y anulación de pago de comisión (candado de la fila del beneficiario en `users`). Gastos de salón y generales: Server Action → `expensesService`.

**Tech Stack:** El de V0–V6a. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r7, aplicado el 2026-10-24; ver «Cambios al spec») §1.3 (D-12, D-18, D-19, D-24, D-27), §2.1 (Comisiones, Gastos y caja), §3.4.1, §4.2, §4.3, §5.1, §5.2 (I-03, I-07, I-07b, I-07c, I-09, I-10, I-11), §5.4, §5.5, §5.6, §7.2 (Inicio, Cobros), §8.5, §9.2 (CA-1, CA-8, CA-12, CA-13, CA-16 g, CA-18, CA-25). Alcance previo: `docs/superpowers/plans/2026-10-23-v6a-comprobantes-revision-scope.md` (decisiones 8, 16 y el esquema de V6b). Hallazgos: H-34 y H-36 de `docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md`. Depende de V6a y sus ajustes (en `main` desde `8af25b8`).

## Decisiones de alcance (acordadas con el usuario el 2026-10-24)

Las marcadas **[spec]** precisan o se apartan del texto del spec; entran en el parche r7 (decisión 18), que el usuario aprueba antes de escribir el plan.

1. **Una sola entrega.** Caja y movimientos, gastos y comisiones van juntos en V6b. Por el tamaño, el plan lleva dos pausas de revisión: tras esquema, vista y servicios (antes de pantallas), y tras las pantallas de Cobros (antes de las de Comisiones).
2. **La caja es una vista SQL leída con `$queryRaw` [spec].** `cash_movements` se crea en la migración (SQL versionado) y no se declara en `schema.prisma` (sin la función preliminar `views` de Prisma). La lee solo `src/modules/reports/` con consultas tipadas, como ya hacen `scheduling` y los candados. No existe tabla de movimientos ni se escribe nada al registrar un hecho (CA-13).
3. **Qué entra en la vista [spec].** Las siete fuentes de §8.5 más `CommissionPaymentVoid` (decisión 9). Un `Payment` entra solo en `POSTED` o `REVERSED`, fechado por `paidAt`; `PENDING_REVIEW` y `REJECTED` no son movimientos (V6a, decisión 8). Cada fila: `source`, `sourceId`, `sign`, `amount` con signo, `effectiveAt`, `recordedAt`, `method`, `venueId`, `eventId`, `byId`, `label`.
4. **Salón de cada fila [spec].** Abono, anulación, devolución y su anulación: el salón del evento. Gasto y su anulación: el `venueId` del gasto (nulo si es general). Pago de comisión y su anulación: siempre nulo (global; §4.2 P-15).
5. **Quién ve la caja [spec; cierra H-36].** Acción nueva `cash.read` (P y A). El Propietario ve todo. El Administrador ve solo filas de sus salones: las filas con salón nulo (gastos generales, pagos de comisión) nunca le aparecen, ni en totales. **El Vendedor no ve Cobros** (sigue apagado en su navegación); ve el estado de sus abonos en cada evento y sus comisiones.
6. **Categorías de gasto fijas [spec].** Enum en código, igual para todas las instalaciones y sin pantalla de edición: `STAFF` (Personal), `EVENT_SUPPLIERS` (Proveedores del evento), `MAINTENANCE` (Mantenimiento), `UTILITIES` (Servicios: luz, agua, gas, internet), `SUPPLIES` (Compras e insumos), `RENT` (Renta), `ADVERTISING` (Publicidad), `OTHER` (Otro). El gasto lleva además `concept` obligatorio.
7. **Gasto de evento.** Solo en `HOLD`, `CONFIRMED`, `COMPLETED`, `CANCELLED` y `EXPIRED`; en `DRAFT` y `QUOTED` → `EXPENSE_NOT_ALLOWED_IN_STATE`. El salón se toma del evento bajo su candado, nunca del cliente. Se registra desde el detalle del evento; desde Cobros solo se registran gastos de salón o generales.
8. **Fecha efectiva de gastos y pagos de comisión [spec].** Igual que los abonos de P/A (§3.4.1): hoy o un día pasado, nunca futura; el instante queda a las 12:00 locales. Zona: la del evento si hay evento; si no, `Company.timeZone`.
9. **El pago de comisión se anula [spec].** `CommissionPaymentVoid` (solo P, motivo obligatorio): `CommissionPayment.status` pasa a `VOIDED`, la caja muestra un `+` con la fecha de la anulación y se escribe el asiento inverso del `PAYOUT`, de modo que el saldo del vendedor vuelve. Mismo patrón que `PaymentReversal` y `ExpenseVoid` (D-12).
10. **`PAYOUT` sin evento [spec].** `commission_entries.event_id` admite nulo solo para los asientos cuyo origen es un pago de comisión o su anulación (`CHECK`). El pago cruza salones y no pertenece a ningún evento. Los demás asientos siguen exigiendo evento.
11. **Ajuste manual [spec].** `MANUAL_ADJ` sobre un evento (P/A en su alcance, `commission.manage`): importe con signo distinto de 0, motivo obligatorio, `baseAmount = 0` (no consume base ni altera I-07c), `rateBps` = la tasa congelada del evento (informativa). Beneficiario: el vendedor actual del evento o alguien que ya tiene asientos en él. Permitido en cualquier estado del evento.
12. **Pago al vendedor [spec].** `payCommission` (solo P, `commission.pay`): importe > 0 y ≤ saldo del beneficiario, si no `INSUFFICIENT_BALANCE`; se permiten pagos parciales. Serializa por beneficiario con `SELECT … FOR UPDATE` de su fila en `users` (CA-16 g). Escribe `CommissionPayment` y un `PAYOUT` con `amount = −importe`, `baseAmount = 0`, `rateBps = 0`, sin evento. Saldo = Σ `amount` de todos los asientos del beneficiario; derivado, nunca almacenado (I-04).
13. **El Administrador no ve saldos de comisión [spec].** El saldo cruza salones. En Comisiones, el Administrador ve por vendedor la comisión generada en sus salones en el periodo y los asientos de esos salones; el Propietario ve saldos, asientos, pagos y paga; el Vendedor ve su propio saldo, sus asientos y los pagos que recibió.
14. **Comisión por defecto 10 % (H-34) [spec].** `users.default_commission_bps` cambia su default a 1000 y el alta de usuario lo manda en 1000. El Propietario edita el «% de comisión por defecto» de cada usuario en Configuración → Equipo (0–100 %). Solo afecta asignaciones posteriores (I-07). Los usuarios existentes y los asientos ya escritos en 0 no cambian (no hay datos reales; V6a decisión 4).
15. **Módulos apagados (D-24).** `expenses` apagado: se ocultan el botón y el filtro de gastos en Cobros y la sección de gastos del evento; registrar y anular gastos responden `Forbidden`; los gastos ya registrados **siguen en la caja**. `commissions` apagado: se oculta Comisiones y el ajuste del evento; ajustar, pagar y anular pagos responden `Forbidden`; los asientos automáticos se siguen escribiendo (§3.4.1).
16. **Inicio (P/A, en alcance).** Tarjetas «Cobros del mes» (abonos − anulaciones − devoluciones + anulaciones de devolución, por fecha efectiva) y «Flujo neto del mes» (Σ de todos los movimientos visibles). Pendientes «Eventos con comisión sobre la base (N)» y «Mensajes inciertos (N)» → Mensajes filtrado. Se retiran del backlog de V6.5.
17. **Scopes de idempotencia nuevos [spec]** (§5.5): `expense.register`, `expense.void`, `commission.adjust`, `commission.pay`, `commission.payment.void`.
18. **Parche r7 único.** Las decisiones [spec] de V6a (pendientes desde su cierre: el spec no menciona `PENDING_REVIEW` ni `payment.review`) y las de V6b se aplican juntas en r7, con aprobación del usuario, **antes de escribir el plan TDD**.
19. **Fuera de V6b.** Exportación CSV de movimientos (V7, con los demás reportes; CA-18 «en el CSV» se cumple en V7); cierre de caja, apertura, arqueo y bloqueo de periodos (v1.1, D-18); comprobante en gastos; edición de la tasa de comisión del evento (D-19); categorías de gasto editables; proveedores como entidad; gasto de evento desde Cobros.

## Modelo de datos

**Una migración** (en la tarea de esquema):

- **Enum `ExpenseCategory`:** los ocho valores de la decisión 6. **Enum `ExpenseStatus`:** `POSTED | VOIDED`. **Enum `CommissionPaymentStatus`:** `POSTED | VOIDED`.
- **`Expense`** (`expenses`): `id`, `amount BigInt` (`CHECK > 0`), `category`, `method PaymentMethod`, `spentAt timestamptz` (fecha efectiva), `recordedAt timestamptz @default(now())`, `venueId String?` (FK `venues`), `eventId String?`, `concept String`, `supplierName String?`, `note String?`, `byId` (FK `users`, `Restrict`), `status @default(POSTED)`. `CHECK (event_id IS NULL OR venue_id IS NOT NULL)`; FK compuesta `(event_id, venue_id) REFERENCES events(id, venue_id)` (mismo patrón que `occupancies`, I-02b).
- **`ExpenseVoid`** (`expense_voids`): `id`, `expenseId @unique` (FK), `reason`, `byId`, `at timestamptz @default(now())`.
- **`CommissionPayment`** (`commission_payments`): `id`, `beneficiaryUserId` (FK `users`), `amount BigInt` (`CHECK > 0`), `method PaymentMethod`, `paidAt timestamptz`, `recordedAt timestamptz @default(now())`, `note String?`, `byId`, `status @default(POSTED)`.
- **`CommissionPaymentVoid`** (`commission_payment_voids`): `id`, `commissionPaymentId @unique` (FK), `reason`, `byId`, `at timestamptz @default(now())`.
- **`CommissionSourceType`:** agrega `MANUAL`, `COMMISSION_PAYMENT` y `COMMISSION_PAYMENT_VOID`. **`commission_entries.event_id`** pasa a nulo con `CHECK ((event_id IS NULL) = (source_type IN ('COMMISSION_PAYMENT','COMMISSION_PAYMENT_VOID')))`. La reversa del `PAYOUT` es `kind = REVERSAL`, `sourceType = COMMISSION_PAYMENT_VOID`. El `UNIQUE (source_type, source_id, kind, beneficiary_user_id)` sigue (I-07b).
- **`users.default_commission_bps`:** `DEFAULT 1000`.
- **Triggers de I-03:** `expenses` y `commission_payments` solo permiten `POSTED → VOIDED` y rechazan cualquier otro `UPDATE` y el `DELETE`; `expense_voids` y `commission_payment_voids` son históricos (rechazan `UPDATE` y `DELETE`), como `payment_reversals` (I-10).
- **Vista `cash_movements`** (decisiones 2–4) y **índices por fecha efectiva** en cada fuente que no lo tenga (`payments(paid_at)`, `payment_reversals(at)`, `refunds(refunded_at)`, `refund_voids(at)`, `expenses(spent_at)`, `expense_voids(at)`, `commission_payments(paid_at)`, `commission_payment_voids(at)`).
- Las tablas nuevas entran en el respaldo sin cambios (es el dump completo).

## Reglas de dominio (puras, Vitest sin BD)

- **Signo y fecha por origen:** abono `+ paidAt`; anulación de abono `− at`; devolución `− refundedAt`; anulación de devolución `+ at`; gasto `− spentAt`; anulación de gasto `+ at`; pago de comisión `− paidAt`; anulación de pago de comisión `+ at`. El método es el del hecho original.
- **Totales:** entradas, salidas y neto por periodo y por método (`CASH`, `TRANSFER`, `OTHER` → «Depósito u otro»); «Cobros del mes» y «Flujo neto del mes» (decisión 16).
- **Saldo del vendedor:** Σ `amount` de sus asientos, incluidos `PAYOUT` y su reversa; puede ser negativo (CA-12).
- **Fecha efectiva:** hoy o pasado, nunca futura; 12:00 locales en la zona que corresponda (decisión 8).
- **Etiquetas:** categoría, método, tipo de movimiento y tipo de asiento («Devengo», «Anulación», «Ajuste por devolución», «Ajuste manual», «Pago», «Anulación de pago»).

## Casos de uso y servicios

- **`registerExpense(ctx, input)`** (`src/usecases/`): con `eventId`, candado del evento → re-comprobar `inScope` con el salón bloqueado → estado (decisión 7) → `authorize('expense.venue', venueId)` → idempotencia (`expense.register`) → `Expense` → auditoría. Sin `eventId`: Server Action → `expensesService.register` con `authorize('expense.general')` si no hay salón o `authorize('expense.venue', venueId)` si lo hay; misma idempotencia y auditoría.
- **`voidExpense(ctx, expenseId, input)`:** mismos permisos que registrar sobre el salón del gasto; con evento, candado del evento; `POSTED → VOIDED` + `ExpenseVoid(reason)`; idempotencia (`expense.void`); auditoría. Un gasto ya anulado → `STATE_CHANGED`.
- **`adjustCommission(ctx, eventId, input)`:** `authorize('commission.manage')` → candado del evento en alcance → beneficiario válido (decisión 11) → idempotencia (`commission.adjust`) → `MANUAL_ADJ` → auditoría con motivo.
- **`payCommission(ctx, input)`:** `authorize('commission.pay')` → `SELECT … FOR UPDATE` de la fila del beneficiario → idempotencia (`commission.pay`) → saldo ≥ importe → `CommissionPayment` + `PAYOUT` → auditoría.
- **`voidCommissionPayment(ctx, id, input)`:** `authorize('commission.pay')` → candado del beneficiario → idempotencia (`commission.payment.void`) → `VOIDED` + `CommissionPaymentVoid` + asiento `REVERSAL` → auditoría. Ya anulado → `STATE_CHANGED`.
- **`reportsQueries`** (`src/modules/reports/`): `movements(ctx, { from, to, method?, source? })`, `dailySummary(ctx, day)`, `monthTotals(ctx, month)`; todas con `authorize('cash.read')` y el filtro de alcance de la decisión 5 en SQL.
- **`commissionsQueries`:** saldo por vendedor (P), generado por vendedor en salones del alcance (A), asientos y pagos del propio usuario (V), eventos con comisión sobre la base en alcance (Inicio).
- **`auth-access`:** editar `defaultCommissionBps` (P) con auditoría; alta en 1000 por defecto.

## Pantallas

- **`/cobros` (P/A)** con tres pestañas y el selector de salón del shell; periodo mensual con `?mes=` y flechas.
  - **Movimientos:** totales del mes (Entradas, Salidas, Neto, desglose por método); lista agrupada por fecha efectiva con tipo («Abono», «Anulación de abono», «Devolución», «Anulación de devolución», «Gasto · <categoría>», «Anulación de gasto», «Pago de comisión · <vendedor>», «Anulación de pago de comisión»), cliente o concepto, método e importe con signo escrito (+/−) además del color; «Capturado el <fecha>» si la captura fue otro día (CA-18); filtros por tipo y por método. Detalle de la fila: quién, cuándo se capturó, motivo, enlace al evento; anular o devolver un abono con los **mismos formularios** de la pestaña Pagos (sin duplicar lógica); anular un gasto con motivo.
  - **Por día:** selector de día; tabla por método con Entró, Salió y Neto; el neto en efectivo es lo que debería haber en caja ese día (CA-13); debajo, los movimientos del día.
  - **Por revisar (N):** la cola de V6a, sin cambios.
  - **Registrar gasto** (`Sheet`): importe, categoría, método, fecha (hoy por defecto), concepto, proveedor, nota; destino salón de su alcance o «General» (solo P).
- **Detalle del evento (P/A):** pestaña Pagos con la sección «Gastos del evento» (lista y «Registrar gasto» con el evento ya puesto); pestaña Acciones con «Ajustar comisión» (beneficiario, importe con signo, motivo). El Vendedor no ve gastos ni ajustes.
- **`/comisiones`** (en «Más», si `commissions` está encendido): P lista vendedores con saldo y detalle (asientos por evento, pagos con «Anular», **Pagar** con el saldo como importe por defecto, método, fecha y nota); A ve por vendedor lo generado en sus salones en el mes y esos asientos; V ve «Mis comisiones» (saldo, asientos por evento, pagos recibidos).
- **Configuración → Equipo (P):** «% de comisión por defecto» al crear y editar usuario.
- **Inicio (P/A):** tarjetas y pendientes de la decisión 16.
- **Navegación:** «Cobros» habilitado con `cash.read` (P/A); «Comisiones» en «Más» para los tres roles con el módulo encendido.
- **Estados de borde:** esqueleto; error en lenguaje llano; vacío con acción («Sin movimientos en octubre», «Registrar gasto», «Aún no tienes comisiones»); concepto, proveedor y nota largos sin romper la retícula; táctil ≥ 44 px; éxito solo tras confirmación del servidor.

## Pruebas

- **Unitarias (sin BD):** reglas de dominio de arriba.
- **Con PostgreSQL real (dos conexiones y sincronización explícita donde hay carrera):**
  - **CA-8:** `Σ cash_movements` del periodo = la fórmula del spec más `CommissionPaymentVoid`, separada por método.
  - **CA-13:** el anticipo deja exactamente una fila por `Payment`; el esperado del día = Σ movimientos del día del salón.
  - **CA-18:** abono del 15-oct anulado el 3-nov: octubre igual, noviembre con `−amount` de origen anulación; abono retroactivo muestra `recordedAt`; el reporte separa efectivo de transferencias.
  - Abonos `PENDING_REVIEW` y `REJECTED` fuera de la vista; un aceptado aparece con su `paidAt`.
  - **CA-12 completo:** el escenario del spec hasta el final (`payCommission(S2, 24 000)` deja saldo 0; misma clave → misma respuesta; otra clave con saldo 0 → `INSUFFICIENT_BALANCE`; anular el pago 3 → saldo `−24 000` y el `CommissionPayment` sigue). Además: anular el pago de comisión devuelve el saldo y suma en la caja; un ajuste manual no consume base.
  - **CA-16 g:** dos `payCommission` del mismo beneficiario por el saldo total: uno commitea, el otro `INSUFFICIENT_BALANCE`. Gasto de evento contra cancelación del evento bajo el candado.
  - **CA-1:** Administrador de otro salón recibe `Forbidden` al registrar o anular gastos y al ajustar comisiones aunque manipule `venueId` o `eventId`; el Administrador no ve gastos generales ni pagos de comisión en la caja ni en los totales; el Vendedor recibe `Forbidden` en Cobros por URL directa y solo ve sus comisiones.
  - **Base de datos:** triggers de I-03 en las cuatro tablas nuevas; la FK compuesta rechaza un gasto de evento con otro salón; el `CHECK` rechaza un `PAYOUT` con evento y un devengo sin evento.
  - **Idempotencia** de los cinco scopes nuevos (misma clave → mismo resultado; solicitud distinta → `IDEMPOTENCY_MISMATCH`).
  - **Módulos apagados:** acciones de gastos y comisiones → `Forbidden`; gastos existentes siguen en la caja; los asientos automáticos se siguen escribiendo.
- **E2E (Playwright, 390 y 1280):** el Administrador registra un gasto de salón y uno de evento, los ve en Movimientos y en Por día y anula uno; el Propietario paga la comisión de un vendedor y la anula; el Vendedor ve «Mis comisiones» y no tiene Cobros.
- **Revisión renderizada** como P, A y V a 390 y 1280, claro y oscuro: carga, error, vacío y texto extenso en Cobros, Comisiones, gastos del evento e Inicio; sin esa evidencia la pantalla no se declara verificada (D-25, CA-25).
- **Puerta:** `check:versions`, `typecheck`, `lint`, `pnpm test`, `pnpm test:db`, `pnpm build`, `pnpm test:e2e`, `prisma migrate diff` sin diferencia y `pnpm docs:check`.

## Cambios al spec (r7), solo con aprobación del usuario

Se redacta como propuesta aparte y se aplica antes del plan (decisión 18).

- **De V6a** (su alcance, «Cambios al spec»): D-27 precisado; §3.4 y §5.1 con `PENDING_REVIEW`, `REJECTED`, `PaymentReview`, `PaymentProof`, `enRevision` e indicadores; §3.6 con confirmación y `ACCRUAL` al aceptar; §5.2 I-03 (transiciones); §5.5 `payment.accept` y `payment.reject`; §8.3 limpieza de comprobantes en espera; §4.3 `payment.review`; §7.2 Registrar abono y Cobros; §9.2 CA-27.
- **De V6b:** §5.1 `Expense` (con `concept` y categorías fijas), `CommissionPayment` con `status`, `CommissionPaymentVoid`, `PAYOUT` sin evento; §5.2 I-03 e I-10 con las tablas nuevas; §8.5 la vista con `CommissionPaymentVoid`, sin `PENDING_REVIEW`/`REJECTED` y con el salón de cada fila; §4.2 y §4.3 `cash.read`, Vendedor sin Cobros, Administrador sin saldo global de comisiones, anular pago de comisión (P); §5.5 los cinco scopes; §7.2 pestañas de Cobros, pantalla Comisiones, tarjetas y pendientes de Inicio; H-34 (10 %); CSV de movimientos en V7.
- **Plan maestro:** la fila «V6» pasa a «V6a» (hecha) y «V6b»; las tarjetas «Cobros del periodo» y «Flujo neto» salen de V6.5.

## Documentación de la entrega

`docs/funciones/` (`caja-gastos-cobros.md` y `comisiones.md` de Planeado a Disponible, con sus reglas; `acceso-y-equipo.md` por el % en Equipo; `panel-y-reportes.md` por las tarjetas y pendientes de Inicio), `docs/manual/` (propietario, administrador y vendedor), `docs/qa/` (casos nuevos, permisos y cierre de H-36), `docs/tecnica/` (datos, la vista, módulos `expenses` y `reports`), `docs/glosario.md` («Movimiento», «Fecha efectiva», «Fecha de captura», «Saldo de comisión») y `pnpm docs:check` en verde, según `docs/agent/playbook.md` → «Documentar una entrega».

## Riesgos y puntos abiertos

- **`migrate diff` con la vista.** Prisma no conoce `cash_movements` en el esquema. Se verifica en la tarea de esquema si `prisma migrate diff` la reporta; si lo hace, la puerta documenta la exclusión en vez de declarar la vista en el esquema. No es un supuesto.
- **Rendimiento de la vista.** El `UNION ALL` de ocho fuentes filtrado por fecha depende de los índices por fecha efectiva de la migración; se mide con datos de prueba de un año en la tarea de `reports`.
- **Aceptación tardía.** Aceptar en noviembre una transferencia de octubre cambia el octubre ya consultado (V6a, decisión 8). El detalle del movimiento muestra la fecha de captura y la de revisión.
- **Asientos en 0 ya escritos.** No se recalculan (son inmutables). Sin datos reales, solo afecta a bases de prueba; si estorban, se resiembran.
- **Anular desde Cobros.** Reutilizar los formularios de anular y devolver de la pestaña Pagos exige que acepten abrirse fuera del detalle del evento; el plan lo verifica antes de tocarlos.
- **Saldo negativo de un vendedor.** Tras anular un abono ya pagado en comisión, el saldo queda negativo y el siguiente devengo lo compensa; no hay cobro al vendedor ni aviso automático en v1.
