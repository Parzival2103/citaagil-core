# Propuesta de parche al spec del producto (r7)

Origen: decisiones marcadas `[spec]` en los alcances de V6a (`2026-10-23-v6a-comprobantes-revision-scope.md`, ya integrado en `main`) y de V6b (`2026-10-24-v6b-caja-gastos-comisiones-scope.md`, decisión 18). El r7 de V6a no se aplicó al cerrar esa entrega: hoy el spec (r6) no menciona `PENDING_REVIEW`, `REJECTED` ni `payment.review`.

**Estado: aprobada por el usuario y aplicada el 2026-10-24 como r7 del spec.** Se aplica antes de escribir el plan TDD de V6b. Cada punto dice dónde entra, qué dice hoy el spec y qué texto se propone. Lo del grupo A ya es el comportamiento del código en `main`; lo del grupo B es lo aprobado en el alcance de V6b.

Cómo decidir: aprobar todo el parche, aprobar por grupo, o devolver puntos concretos. Un punto del grupo B que se rechace vuelve al alcance de V6b para decidirlo de nuevo antes del plan.

## A. Comprobantes y revisión de abonos (V6a, ya en `main`)

| Punto | Dónde entra en el spec | Hoy dice | Texto propuesto |
|---|---|---|---|
| A-1 | D-27 | Transferencia y depósito llevan comprobante y nacen Pendiente hasta que un administrador acepta, rechaza o salta | Igual, y precisa: piden comprobante `TRANSFER` y `OTHER` (etiqueta «Depósito u otro»; el depósito es el bancario); `CASH` cuenta al momento. Revisan P y A (A en sus salones), también quien registró. El abono Pendiente no cuenta, no confirma, no genera comisión ni vence el apartado. La caja lo fecha por `paidAt`, no por el día en que se acepta. La comisión sigue el orden de aceptación (V6a, decisiones 2, 3, 5, 6, 8 y 10) |
| A-2 | §3.4 (saldo) | `cobrado` suma `POSTED`; indicadores de D-14 | Sin cambio en la fórmula. Agrega `enRevision = Σ amount` de `PENDING_REVIEW`, informativo, que nunca reduce `pendiente`; indicador `apartadoVencidoEnRevision` (`HOLD`, vencido, con algún `PENDING_REVIEW`, cobrado 0) para los pendientes de P/A. Un `HOLD` con abono Pendiente no expira; aceptar trata como vigente el apartado si el abono se registró antes del vencimiento (V6a, decisiones 5 y 6 bis) |
| A-3 | §5.1 (entidades) | `Payment.status: POSTED|REVERSED` | `Payment.status: PENDING_REVIEW | POSTED | REJECTED | REVERSED`; `PaymentReview` (`paymentId unique, decision ACCEPTED|REJECTED, reason?, byId, at`; histórica); `PaymentProof` (`paymentId? unique, kind IMAGE|PDF, path, contentHash, bytes, uploadedById, createdAt, attachedAt?`; adjunto = histórico, en espera = operativo eliminable) |
| A-4 | §3.6 (diagrama del abono) | `Payment POSTED` → confirmación, `ACCRUAL` y recibo | Dos ramas: efectivo nace `POSTED` y sigue igual; transferencia o depósito nace `PENDING_REVIEW` con recibo «Pendiente», sin confirmación ni `ACCRUAL`. Aceptar (bajo candado e idempotencia) pasa a `POSTED`, confirma si alcanza el anticipo, escribe el `ACCRUAL` con la base de ese momento y re-emite el recibo «Aceptado». Rechazar pasa a `REJECTED` con motivo, sin efecto contable, y re-emite «Rechazado» (V6a, decisiones 6, 7 y 15) |
| A-5 | §5.2 I-03 | Solo cambia `status` | Transiciones permitidas de `Payment`: `PENDING_REVIEW → POSTED`, `PENDING_REVIEW → REJECTED`, `POSTED → REVERSED`; ninguna otra (V6a, modelo de datos) |
| A-6 | §5.5 (idempotencia) | Scopes de V3–V5 | Agrega `payment.accept` y `payment.reject`; la solicitud de `payment.register` incluye `proofId` (V6a, decisión 17) |
| A-7 | §8.3 (`maintenance.cleanup`) | Temporales de render, idempotencia, latidos | Agrega: comprobantes en espera de más de 24 h (V6a, decisión 11) |
| A-8 | §4.3 (matriz) | Sin fila de revisión | Fila «Revisar abonos con comprobante (aceptar, rechazar)»: P ✔, A ✔ en sus salones, V —. Acción `payment.review` (V6a, decisión 10). «Ver el comprobante»: quien ve los pagos del evento (V6a, decisión 14) |
| A-9 | §7.2 (Registrar abono y Cobros) | «En V6, transferencia y depósito piden el comprobante»; Cobros describe la cola | Tipos JPEG, PNG, WebP y PDF decididos por contenido; 10 MB de entrada, PDF hasta 5 MB; la imagen se recodifica sin metadatos; HEIC fuera. Subida en dos pasos: si no termina, no se guarda nada. La cola «Por revisar» va del más antiguo al más nuevo; Saltar no deja rastro (V6a, decisiones 9, 11 y 12) |
| A-10 | §9.2 | Hasta CA-26 | **CA-27** (texto del alcance de V6a, «Pruebas»): una transferencia con comprobante nace Pendiente y no cuenta, no confirma ni genera comisión; aceptar la cuenta, confirma y genera la comisión con la base de ese momento; rechazar no tiene efecto contable; el apartado con abono Pendiente no vence solo; un abono Pendiente no se anula ni se devuelve; el comprobante y la cola respetan el alcance por salón |

## B. Caja, gastos y comisiones (V6b, alcance aprobado el 2026-10-24)

| Punto | Dónde entra en el spec | Hoy dice | Texto propuesto |
|---|---|---|---|
| B-1 | §5.1 (`Expense`) | `amount, category, method, spentAt, recordedAt, venueId?, eventId?, supplierName?, note, byId, status` | Agrega `concept` obligatorio; `note` opcional; `category` es una lista fija: Personal, Proveedores del evento, Mantenimiento, Servicios, Compras e insumos, Renta, Publicidad, Otro. Un gasto con evento lleva el salón del evento (FK compuesta). Se admite en evento `HOLD`, `CONFIRMED`, `COMPLETED`, `CANCELLED` o `EXPIRED` (V6b, decisiones 6 y 7) |
| B-2 | §5.1 (`CommissionPayment`) | `beneficiaryUserId, amount, method, paidAt, note, byId` | Agrega `recordedAt` y `status: POSTED | VOIDED`; nueva `CommissionPaymentVoid` (`commissionPaymentId unique, reason, byId, at`). Anular un pago (solo P, motivo) escribe la reversa del `PAYOUT` y devuelve el saldo (V6b, decisión 9) |
| B-3 | §5.1 (`CommissionEntry`) | `eventId` siempre | `eventId` nulo solo en asientos de pago de comisión y su anulación. `MANUAL_ADJ`: sobre un evento, con signo, motivo, base 0. `PAYOUT`: `−importe`, base 0, sin evento (V6b, decisiones 10, 11 y 12) |
| B-4 | §5.2 I-03 e I-10 | Lista de hechos inmutables e históricos | `CommissionPaymentVoid` se agrega a los históricos; `Expense` y `CommissionPayment` solo admiten `POSTED → VOIDED` |
| B-5 | §8.5 (vista `cash_movements`) | Siete fuentes; `Payment (POSTED o REVERSED)` | Ocho fuentes: agrega `CommissionPaymentVoid` (+, `void.at`, método del pago). `PENDING_REVIEW` y `REJECTED` no son movimientos. Salón de cada fila: el del evento para abonos y devoluciones; el del gasto (nulo si general); nulo para pagos de comisión y su anulación. La vista se crea en una migración y la lee el módulo `reports` con SQL; no se declara en el esquema de Prisma (V6b, decisiones 2, 3 y 4) |
| B-6 | §4.2 y §4.3 | Cobros sin acción propia; «Comisiones: ver propias» | Acción `cash.read` (P y A). A no ve filas con salón nulo (gastos generales, pagos de comisión), ni en totales. V no ve Cobros. A ve lo generado por vendedor en sus salones, no el saldo global. Fila nueva «Comisiones: anular pago (motivo)»: P ✔ (V6b, decisiones 5, 9 y 13) |
| B-7 | §3.4.1 / §5.1 | Fecha efectiva solo para abonos | Gastos y pagos de comisión: hoy o un día pasado, nunca futura, a las 12:00 locales en la zona del evento o, sin evento, de la empresa (V6b, decisión 8) |
| B-8 | §5.5 (idempotencia) | — | Agrega `expense.register`, `expense.void`, `commission.adjust`, `commission.pay`, `commission.payment.void` (V6b, decisión 17) |
| B-9 | §7.2 (Inicio, Cobros, Más) | Cobros: movimientos, anular/devolver, gastos; Inicio con tarjetas y pendientes | Cobros con pestañas Movimientos, Por día y Por revisar; registrar gasto de salón o general desde Cobros, de evento desde el detalle del evento. Pantalla Comisiones en «Más» por rol. Inicio de P/A: «Cobros del mes», «Flujo neto del mes», «Eventos con comisión sobre la base» y «Mensajes inciertos» (V6b, decisiones 7, 13 y 16) |
| B-10 | §4.3 y §5.1 (`User.defaultCommissionBps`) | El Propietario configura el % de comisión por defecto | El valor por defecto de un usuario nuevo es 1000 (10 %); el Propietario lo edita en Configuración → Equipo; no altera eventos ya asignados (H-34; V6b, decisión 14) |
| B-11 | §8.4 / §9.2 CA-18 | «`recordedAt` … en el detalle y en el CSV» | Sin cambio de texto; se anota que el CSV de movimientos llega en V7 con los demás reportes (V6b, decisión 19) |
| B-12 | Historial de revisión y cabecera | r6 | r7 con el resumen de los grupos A y B; estado: V0 a V6a integradas en `main` |

## Plan maestro (no es el spec; lo ajusta el coordinador en el mismo cambio)

- La fila «V6 Comisiones, gastos y caja» se divide en «V6a Comprobantes y revisión» (ejecutado y en `main`) y «V6b Caja, gastos y comisiones» (alcance escrito).
- Las tarjetas «cobros del periodo» y los pendientes de comisión e inciertos salen de V6.5; queda en V6.5 «pendiente 7/30».

## Qué NO cambia

Ningún CA existente cambia de texto. No cambia el código de `main`: el grupo A describe lo que ya está; el grupo B se programa en V6b.
