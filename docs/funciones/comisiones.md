# Comisiones

> Estado: Disponible (V3: asientos internos; V6a: devengo al aceptar; V6b: pantallas, ajustes y pagos; r31: pago desde el día del evento) · Revisado: 2026-12-07 contra `b1a97eb` · Fuente: spec §2.1 (fila Comisiones), §3.6, §4.2, §4.3, §5.2, §5.6, D-19, D-27, D-36, r34, CA-12, alcance de V6a y V6b

## Qué resuelve

Cada vez que se cobra un evento, el sistema anota cuánto le toca de comisión al vendedor responsable, con la tasa que tenía el evento y sin recalcular nada después. Si un abono se anula o se devuelve, se anota el movimiento contrario, y lo cobrado de más sobre el contratado no genera comisión. Con V6b hay pantalla por rol: el Propietario ve saldos, paga y anula pagos; el Administrador ve lo generado en sus salones; el Vendedor ve «Mis comisiones». El Propietario y el Administrador pueden registrar ajustes manuales con motivo cuando el contratado baja de lo ya comisionado.

## Quién puede hacerlo

| Acción                                                                                    | Propietario                     | Administrador                   | Vendedor                        |
| ----------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------- | ------------------------------- |
| Ver el aviso «Comisión sobre la base…» en el evento (Disponible, V3)                      | Sí                              | Sí, en sus salones              | No                              |
| Cambiar la tasa de comisión de un evento                                                  | No existe en la primera versión | No existe en la primera versión | No existe en la primera versión |
| Ver sus propias comisiones (Disponible, V6b)                                              | Sí                              | Sí                              | Sí                              |
| Ver y ajustar los asientos de los salones, con motivo (Disponible, V6b)                   | Sí                              | Sí, en sus salones              | No                              |
| Pagar comisiones al vendedor, por saldo, y anular un pago (Disponible, V6b)               | Sí                              | No                              | No                              |
| Definir el porcentaje de comisión por defecto de cada usuario en Equipo (Disponible, V6b) | Sí                              | No                              | No                              |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

Un asiento de comisión no tiene estados: una vez escrito no cambia ni se borra. Lo que cambia es el saldo, que se obtiene sumando los asientos. Cada movimiento de dinero produce, cuando corresponde, un asiento de este tipo.

| Movimiento                    | Asiento que deja                        | Disponibilidad   | Quién lo dispara                       |
| ----------------------------- | --------------------------------------- | ---------------- | -------------------------------------- |
| Registrar un abono            | Comisión generada (suma comisión)       | Disponible (V3)  | El sistema, al registrar el abono      |
| Anular un abono               | Anulación (el contrario exacto)         | Disponible (V3)  | El sistema, al anular el abono         |
| Devolver dinero de un abono   | Ajuste por devolución (resta, con tope) | Disponible (V3)  | El sistema, al registrar la devolución |
| Anular una devolución         | El contrario exacto del ajuste          | Disponible (V3)  | El sistema, al anular la devolución    |
| Corregir a mano con un motivo | Ajuste manual                           | Disponible (V6b) | Propietario o Administrador            |
| Pagar al vendedor su saldo    | Pago de comisión (resta el saldo)       | Disponible (V6b) | Propietario                            |

## Reglas

- **COM-RN-01** Disponible (V3; V6a para transferencias y depósitos). Al registrar un abono en efectivo, el sistema escribe siempre un asiento de devengo para el vendedor del evento, en todos los planes, aunque la tasa sea 0 o aunque no quede base por comisionar (en ese caso el asiento sale en cero). En Plus y Max, con una transferencia o un depósito el asiento se escribe cuando el abono se acepta (PAG-RN-33), no al registrarlo, y un abono rechazado nunca genera asiento. En Starter no hay revisión: el asiento se escribe al guardar el abono, en efectivo, transferencia o depósito. Se escribe en la misma operación que deja el abono cobrado: o quedan los dos o ninguno. Fuente: spec §3.4.1, §3.6, §5.6, D-19, D-24, D-27; alcance de V3 (decisión 1) y de V6a (decisión 6). Ver PAG-RN-27 y H-35.
- **COM-RN-02** Disponible (V3). La tasa de comisión se congela en el evento cuando se le asigna vendedor: al crear el borrador, con la tasa por defecto de quien lo crea, y al cambiar de vendedor, con la del vendedor nuevo. No hay pantalla ni acción para editarla a mano. Cambiar después el porcentaje por defecto de un usuario no altera sus eventos ya creados. Fuente: spec §5.2 (I-07), §4.3, D-19, CA-12. Ver EVT-RN-04 y EVT-RN-21.
- **COM-RN-03** Disponible (V3). La base de un devengo se limita a lo contratado: es el menor entre el importe del abono y lo que todavía le queda por comisionar al contratado vigente. Lo que se cobra de más sobre lo contratado no genera comisión. El importe del asiento es la base por la tasa, redondeado por movimiento hacia arriba desde el medio centavo. Fuente: spec §5.6, §5.2 (I-07c), D-19, CA-12.
- **COM-RN-04** Disponible (V3). El beneficiario del devengo es el vendedor del evento en el momento del abono. Si el evento cambia de vendedor, los asientos anteriores conservan a su beneficiario y los abonos siguientes comisionan para el vendedor nuevo con su tasa. Fuente: spec §5.6, §5.2 (I-07), CA-12.
- **COM-RN-05** Disponible (V3). Anular un abono deja un asiento contrario exacto del devengo de ese abono, con el mismo beneficiario, la misma tasa y la misma base, aunque el evento ya tenga otro vendedor. La base que liberaba vuelve a estar disponible para los siguientes abonos. Fuente: spec §3.6, §5.6, CA-12.
- **COM-RN-06** Disponible (V3). Devolver dinero de un abono deja un ajuste que resta comisión con la tasa y el beneficiario del devengo original. Las devoluciones de un abono liberan primero la base que ese abono había comisionado; lo que supere esa base (el exceso cobrado, que nunca comisionó) no deja ningún asiento. Fuente: spec §5.6, CA-12, CA-17.
- **COM-RN-07** Disponible (V3). Anular una devolución deja el contrario exacto del ajuste que esa devolución había producido (mismo tipo, beneficiario y tasa). Si la devolución no había dejado ajuste, no deja nada. Fuente: spec §3.6, §5.6.
- **COM-RN-08** Disponible (V3). Un asiento no se edita ni se borra; la base de datos lo rechaza. Cada hecho produce a lo más un asiento por tipo, y repetir la misma operación no duplica asientos. Una corrección es siempre un asiento nuevo. Fuente: spec §5.2 (I-03, I-07b).
- **COM-RN-09** Disponible (V3). Si el precio del evento baja por debajo de lo ya comisionado, no se toca ningún asiento. Cuando el plan es Max, el Propietario y el Administrador de ese salón ven en la cabecera del evento: «Comisión sobre la base: el contratado bajó de lo ya comisionado. Se ajusta con un asiento manual (comisiones, V6).». El Vendedor no ve el aviso. Fuera de Max el aviso no se muestra (COM-RN-10). Si el contratado vuelve a subir, los abonos siguientes recuperan base disponible. Fuente: spec §5.6, §4.3, CA-12.
- **COM-RN-10** Disponible (V3; V6b para pantallas). Los asientos se escriben en todos los planes. Fuera de Max se ocultan Comisiones y el ajuste del evento, y se rechazan pagar, ajustar y anular un pago de comisión. Las filas ya guardadas siguen y vuelven a verse en Max. Fuente: spec §3.4.1, D-24. Ver CFG-RN-20, CFG-RN-21 y PAG-RN-27.
- **COM-RN-11** Disponible (V6b). Un Propietario o un Administrador registra un ajuste manual de comisión, con motivo, sobre los asientos de sus salones; es la vía para atender el aviso de COM-RN-09. En un evento Cancelado solo se admite un ajuste que reste: lo que se sumara ahí nunca se podría pagar (COM-RN-17). Fuente: spec §4.3, §4.2, §5.6, D-36.
- **COM-RN-12** Disponible (V6b). La cuenta de cada vendedor, con todos sus salones, se muestra en dos cifras: **Disponible** (lo de eventos ya liberados según COM-RN-17, menos lo que ya se le pagó) y **Por liberar** (lo de eventos que aún no se liberan). Un disponible negativo, por ejemplo por anular un abono o cancelar un evento después de haber pagado, queda visible y se compensa con las siguientes comisiones o con un ajuste manual. Fuente: spec §5.6, §4.2, D-36, CA-12.
- **COM-RN-13** Disponible (V6b). Solo el Propietario paga comisiones y no puede pagar más que lo disponible del vendedor. Repetir el mismo pago con la misma clave devuelve la respuesta original sin duplicarlo, y un pago sin disponible se rechaza. El Propietario puede anular un pago de comisión con motivo: lo disponible vuelve y la caja muestra el movimiento contrario. Anular después un abono ya pagado no borra el pago: deja el disponible en negativo. Fuente: spec §4.2, §4.3, §5.6, CA-12.
- **COM-RN-14** Disponible (V6b). Cada persona ve sus propias comisiones en «Mis comisiones». El Propietario ve disponible, por liberar, asientos y pagos de todos los vendedores y puede pagar. El Administrador ve por vendedor lo generado en sus salones (sin contar cancelados) y esos asientos, sin saldo global ni pagos. Fuente: spec §4.3, §4.2.
- **COM-RN-15** Disponible (V6b). El Propietario define el porcentaje de comisión por defecto de cada usuario en Configuración → Equipo (0–100 %). Un usuario nuevo nace al 10 %; el valor solo afecta eventos que se le asignen después (I-07). Fuente: spec §4.3, §2.1 (fila Configuración y onboarding), D-19; alcance V6b (H-34).
- **COM-RN-16** Disponible (V6a). Como el devengo de un abono con comprobante se escribe al aceptarlo, el orden de los asientos y la base por comisionar siguen el orden de aceptación, no el de registro: si dos abonos juntos pasan de lo contratado, el que se acepta primero se lleva la base y el otro recibe la que quede. Fuente: spec §5.6 (comisión por movimiento); alcance de V6a (decisión 6).
- **COM-RN-17** Disponible (r31). La comisión se anota al cobrar, pero **se paga desde el día del evento**. Un evento se libera cuando está Confirmado o Realizado y su fecha ya llegó en la zona del evento. Antes de eso su comisión está «Por liberar»; un evento Apartado con fecha pasada sigue así hasta que se confirme. Un evento Cancelado no suma comisión, aunque se retenga el anticipo, y sus asientos siguen a la vista como «Cancelado · no se paga». Reprogramar mueve la liberación con la fecha. Nada de esto edita asientos: se calcula al consultar. Fuente: spec §5.6, D-36, CA-12.

## Límites actuales

- **Sin tasa por evento editable**: es decisión de producto (D-19), no un pendiente.
- **El Administrador no ve el saldo global** de un vendedor ni los pagos de comisión (cruzan salones).
- **Asientos ya escritos no se recalculan** al cambiar el porcentaje por defecto de un usuario.

## Dónde se ve

- Comisiones (`/comisiones`, en la barra del teléfono para el Vendedor y en «Más» para el Propietario y el Administrador, cuando el plan es Max): lista por rol (ver COM-RN-14).
- Detalle del evento (`/eventos/[id]`): aviso de COM-RN-09 en la cabecera y «Ajustar comisión» (Propietario y Administrador), en Max.
- Configuración → Equipo: «% de comisión por defecto» al crear o editar usuario (Propietario). El porcentaje se guarda en todos los planes; las pantallas de comisión son de Max (COM-RN-10).

## Referencias

- Spec del producto §2.1, §3.6, §4.2, §4.3, §5.2, §5.6; decisiones D-19 (en [docs/decisions.md](../decisions.md)); criterio CA-12.
- Alcance: [V3 pagos y saldo](../superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md) (decisión 1). V6b: [Caja, gastos y comisiones](../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md). Plan: [V6b implementación](../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-implementation.md).
- Páginas relacionadas: [Pagos y saldo](pagos-y-saldo.md), [Eventos y cotizaciones](eventos-y-cotizaciones.md), [Configuración](configuracion.md).
- Pruebas por regla:
  - COM-RN-01, COM-RN-03, COM-RN-04 y COM-RN-05: `tests/db/ca12-commissions.test.ts`, `tests/unit/commission-entries.test.ts`, `tests/db/register-payment.test.ts`, `tests/db/hold-and-pay.test.ts`, `tests/db/reverse-payment.test.ts`.
  - COM-RN-01 (transferencias y depósitos) y COM-RN-16: `tests/db/accept-payment.test.ts`, `tests/db/register-payment-review.test.ts`.
  - COM-RN-02: `tests/db/ca12-commissions.test.ts`, `tests/db/events-service.test.ts`.
  - COM-RN-06: `tests/db/ca12-commissions.test.ts`, `tests/unit/commission-entries.test.ts`, `tests/db/register-refund.test.ts`.
  - COM-RN-07: `tests/db/void-refund.test.ts`, `tests/unit/commission-entries.test.ts`.
  - COM-RN-08: `tests/db/payments-schema.test.ts`.
  - COM-RN-09: `tests/db/ca12-commissions.test.ts` (cálculo de la base). El texto del aviso en pantalla no tiene prueba propia; QA lo cubrirá.
  - COM-RN-10: sin prueba automática propia; QA la cubrirá.
  - COM-RN-11 a COM-RN-15: `tests/db/adjust-commission.test.ts`, `tests/unit/commission-release.test.ts`, `tests/db/pay-commission.test.ts`, `tests/db/commission-queries.test.ts`, `tests/db/default-commission.test.ts`, `tests/e2e/v6b-caja-comisiones.spec.ts`.
  - COM-RN-17: `tests/unit/commission-release.test.ts`, `tests/db/pay-commission.test.ts`, `tests/db/commission-queries.test.ts`, `tests/db/reports-lens.test.ts`.
