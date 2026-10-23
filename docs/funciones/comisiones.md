# Comisiones

> Estado: Disponible en parte (V3: asientos internos; V6a: el asiento de transferencias y depósitos al aceptarlos) · Planeado (V6: pantallas, ajustes y pagos) · Revisado: 2026-10-23 contra `d02af66` · Fuente: spec §2.1 (fila Comisiones), §3.6, §4.2, §4.3, §5.2, §5.6, D-19, D-27, CA-12, alcance de V6a

## Qué resuelve

Cada vez que se cobra un evento, el sistema anota cuánto le toca de comisión al vendedor responsable, con la tasa que tenía el evento y sin recalcular nada después. Si un abono se anula o se devuelve, se anota el movimiento contrario, y lo cobrado de más sobre el contratado no genera comisión. Hoy esas anotaciones se hacen solas pero no se ven: no hay pantalla de comisiones, ni ajustes, ni pago al vendedor.

Una parte de esta función ya está disponible y otra aún no. Lo que sigue marca cada regla con su etiqueta. Lo marcado como Planeado aún no está disponible, describe lo aprobado y puede cambiar.

## Quién puede hacerlo

Hoy ninguna persona hace nada con las comisiones: los asientos los escribe el sistema dentro del abono, la anulación o la devolución. Lo único visible es un aviso en el evento (COM-RN-09).

| Acción                                                                                | Propietario                     | Administrador                   | Vendedor                        |
| ------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------- | ------------------------------- |
| Ver el aviso «Comisión sobre la base…» en el evento (Disponible, V3)                  | Sí                              | Sí, en sus salones              | No                              |
| Cambiar la tasa de comisión de un evento                                              | No existe en la primera versión | No existe en la primera versión | No existe en la primera versión |
| Ver sus propias comisiones (Planeado, V6)                                             | Sí                              | Sí                              | Sí                              |
| Ver y ajustar los asientos de los salones, con motivo (Planeado, V6)                  | Sí                              | Sí, en sus salones              | No                              |
| Pagar comisiones al vendedor, por saldo (Planeado, V6)                                | Sí                              | No                              | No                              |
| Definir el porcentaje de comisión por defecto de cada usuario (Planeado, sin entrega) | Sí                              | No                              | No                              |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

Un asiento de comisión no tiene estados: una vez escrito no cambia ni se borra. Lo que cambia es el saldo, que se obtiene sumando los asientos. Cada movimiento de dinero produce, cuando corresponde, un asiento de este tipo.

| Movimiento                    | Asiento que deja                        | Disponibilidad  | Quién lo dispara                       |
| ----------------------------- | --------------------------------------- | --------------- | -------------------------------------- |
| Registrar un abono            | Devengo (suma comisión)                 | Disponible (V3) | El sistema, al registrar el abono      |
| Anular un abono               | Anulación (el contrario exacto)         | Disponible (V3) | El sistema, al anular el abono         |
| Devolver dinero de un abono   | Ajuste por devolución (resta, con tope) | Disponible (V3) | El sistema, al registrar la devolución |
| Anular una devolución         | El contrario exacto del ajuste          | Disponible (V3) | El sistema, al anular la devolución    |
| Corregir a mano con un motivo | Ajuste manual                           | Planeado (V6)   | Propietario o Administrador            |
| Pagar al vendedor su saldo    | Pago de comisión (resta el saldo)       | Planeado (V6)   | Propietario                            |

## Reglas

- **COM-RN-01** Disponible (V3; V6a para transferencias y depósitos). Al registrar un abono en efectivo, el sistema escribe siempre un asiento de devengo para el vendedor del evento, aunque el módulo Comisiones esté apagado, aunque la tasa sea 0 o aunque no quede base por comisionar (en ese caso el asiento sale en cero). Con una transferencia o un depósito el asiento se escribe cuando el abono se acepta (PAG-RN-33), no al registrarlo, y un abono rechazado nunca genera asiento. Se escribe en la misma operación que el cambio de estado del abono: o quedan los dos o ninguno. Fuente: spec §3.6, §5.6, D-19, D-27; alcance de V3 (decisión 1) y de V6a (decisión 6). Ver PAG-RN-27 y H-35.
- **COM-RN-02** Disponible (V3). La tasa de comisión se congela en el evento cuando se le asigna vendedor: al crear el borrador, con la tasa por defecto de quien lo crea, y al cambiar de vendedor, con la del vendedor nuevo. No hay pantalla ni acción para editarla a mano. Cambiar después el porcentaje por defecto de un usuario no altera sus eventos ya creados. Fuente: spec §5.2 (I-07), §4.3, D-19, CA-12. Ver EVT-RN-04 y EVT-RN-21.
- **COM-RN-03** Disponible (V3). La base de un devengo se limita a lo contratado: es el menor entre el importe del abono y lo que todavía le queda por comisionar al contratado vigente. Lo que se cobra de más sobre lo contratado no genera comisión. El importe del asiento es la base por la tasa, redondeado por movimiento hacia arriba desde el medio centavo. Fuente: spec §5.6, §5.2 (I-07c), D-19, CA-12.
- **COM-RN-04** Disponible (V3). El beneficiario del devengo es el vendedor del evento en el momento del abono. Si el evento cambia de vendedor, los asientos anteriores conservan a su beneficiario y los abonos siguientes comisionan para el vendedor nuevo con su tasa. Fuente: spec §5.6, §5.2 (I-07), CA-12.
- **COM-RN-05** Disponible (V3). Anular un abono deja un asiento contrario exacto del devengo de ese abono, con el mismo beneficiario, la misma tasa y la misma base, aunque el evento ya tenga otro vendedor. La base que liberaba vuelve a estar disponible para los siguientes abonos. Fuente: spec §3.6, §5.6, CA-12.
- **COM-RN-06** Disponible (V3). Devolver dinero de un abono deja un ajuste que resta comisión con la tasa y el beneficiario del devengo original. Las devoluciones de un abono liberan primero la base que ese abono había comisionado; lo que supere esa base (el exceso cobrado, que nunca comisionó) no deja ningún asiento. Fuente: spec §5.6, CA-12, CA-17.
- **COM-RN-07** Disponible (V3). Anular una devolución deja el contrario exacto del ajuste que esa devolución había producido (mismo tipo, beneficiario y tasa). Si la devolución no había dejado ajuste, no deja nada. Fuente: spec §3.6, §5.6.
- **COM-RN-08** Disponible (V3). Un asiento no se edita ni se borra; la base de datos lo rechaza. Cada hecho produce a lo más un asiento por tipo, y repetir la misma operación no duplica asientos. Una corrección es siempre un asiento nuevo. Fuente: spec §5.2 (I-03, I-07b).
- **COM-RN-09** Disponible (V3). Si el precio del evento baja por debajo de lo ya comisionado, no se toca ningún asiento. El Propietario y el Administrador de ese salón ven en la cabecera del evento: «Comisión sobre la base: el contratado bajó de lo ya comisionado. Se ajusta con un asiento manual (comisiones, V6).». El Vendedor no ve el aviso. Si el contratado vuelve a subir, los abonos siguientes recuperan base disponible. Fuente: spec §5.6, §4.3, CA-12.
- **COM-RN-10** Disponible (V3). El interruptor Comisiones de Apariencia no cambia nada hoy: los asientos se escriben y el aviso de COM-RN-09 se muestra igual. Fuente: alcance de V3 (decisión 1). Ver CFG-RN-20 y CFG-RN-21.
- **COM-RN-11** Planeado (V6). Un Propietario o un Administrador podrá registrar un ajuste manual de comisión, con motivo, sobre los asientos de sus salones; es la vía para atender el aviso de COM-RN-09. Puede cambiar. Fuente: spec §4.3, §4.2, §5.6.
- **COM-RN-12** Planeado (V6). El saldo por pagar de cada vendedor será la suma de todos sus asientos, de todos sus salones. Un saldo negativo, por ejemplo por anular un abono después de haber pagado, quedará visible y se compensará con asientos futuros o con un ajuste manual. Puede cambiar. Fuente: spec §5.6, §4.2, CA-12.
- **COM-RN-13** Planeado (V6). Solo el Propietario podrá pagar comisiones, por el saldo del vendedor, y no podrá pagar más que ese saldo. Repetir el mismo pago con la misma clave devolverá la respuesta original sin duplicarlo, y un pago con saldo en cero se rechazará. Anular después un abono ya pagado no borrará el pago: dejará el saldo en negativo. Puede cambiar. Fuente: spec §4.2, §4.3, §5.6, CA-12.
- **COM-RN-14** Planeado (V6). Cada persona podrá ver sus propias comisiones, y el Propietario y el Administrador las de los salones que administran. Hoy no existe pantalla de comisiones. Puede cambiar. Fuente: spec §4.3, §4.2.
- **COM-RN-15** Planeado (entrega por decidir; ver H-34). El Propietario definirá el porcentaje de comisión por defecto de cada usuario. Hoy ninguna pantalla lo fija: todo usuario nace con 0 % y los eventos nuevos heredan 0 %. Ver H-34. Puede cambiar. Fuente: spec §4.3, §2.1 (fila Configuración y onboarding), D-19.
- **COM-RN-16** Disponible (V6a). Como el devengo de un abono con comprobante se escribe al aceptarlo, el orden de los asientos y la base por comisionar siguen el orden de aceptación, no el de registro: si dos abonos juntos pasan de lo contratado, el que se acepta primero se lleva la base y el otro recibe la que quede. Fuente: spec §5.6 (comisión por movimiento); alcance de V6a (decisión 6).

## Límites actuales

- **Sin pantallas**: no hay lista de comisiones, ni saldo por vendedor, ni vista «mis comisiones». Todo lo visible es el aviso de COM-RN-09.
- **Sin porcentaje configurable**: todo usuario nace con 0 % y ninguna pantalla lo cambia, así que hoy todos los asientos salen con importe 0 (H-34). Los asientos ya escritos no se recalculan.
- **Sin ajustes ni pagos**: los tipos de asiento «ajuste manual» y «pago de comisión» existen en el esquema de datos pero ningún caso de uso los escribe todavía (V6).
- **Sin tasa por evento editable**: es decisión de producto (D-19), no un pendiente.
- **Cambios de precio con comisión ya anotada**: solo se avisa; no se corrige solo.

## Dónde se ve

- Detalle del evento (`/eventos/[id]`): la cabecera muestra el aviso de COM-RN-09 al Propietario y al Administrador. No hay otra pantalla de comisiones.
- Menú: no hay opción de comisiones.
- Configuración, Apariencia (`/configuracion/apariencia`): el interruptor «Comisiones» de la sección Módulos (sin efecto visible hoy).

## Referencias

- Spec del producto §2.1, §3.6, §4.2, §4.3, §5.2, §5.6; decisiones D-19 (en [docs/decisions.md](../decisions.md)); criterio CA-12.
- Alcance de la entrega: [V3 pagos y saldo](../superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md) (decisión 1). V6 está en el [plan maestro](../superpowers/plans/2026-10-12-cita-agil-master-plan.md), todavía sin alcance propio.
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
  - COM-RN-11 a COM-RN-15 (Planeado): sin prueba; no existen aún.
