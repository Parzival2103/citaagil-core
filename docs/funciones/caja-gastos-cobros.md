# Caja, gastos y cobros

> Estado: Disponible (V6a: cola «Por revisar»; V6b: movimientos, día y gastos; r27: resultado del mes por fecha de evento) · Revisado: 2026-11-26 contra `55ef2c8` · Fuente: spec §2.1 (fila Gastos y caja), §4.2, §4.3, §5.2, §5.5, §7.2 (Cobros), §8.5, D-18, D-24, D-27, D-33, CA-13, CA-18, alcance de V6a y V6b

## Qué resuelve

El salón necesita saber cuánto dinero entró y salió cada día, por qué método (efectivo, transferencia u otro) y quién lo registró, sin que un mismo abono se cuente dos veces ni que corregir un error reescriba el pasado. La caja es una vista de los hechos que ya se registran: cada abono, anulación, devolución, gasto y pago de comisión aparece una vez, con su propia fecha. El Propietario y el Administrador registran y anulan gastos del salón, de cada evento y generales; las transferencias y los depósitos llevan comprobante y se revisan en Cobros antes de contar como cobrados (ver [Pagos y saldo](pagos-y-saldo.md), PAG-RN-30 a PAG-RN-37).

## Quién puede hacerlo

Las filas de adjuntar el comprobante y de revisar abonos están Disponibles (V6a). Movimientos, reporte por día y gastos están Disponibles (V6b).

| Acción                                                            | Propietario     | Administrador      | Vendedor                             |
| ----------------------------------------------------------------- | --------------- | ------------------ | ------------------------------------ |
| Registrar y anular un gasto de un evento o de un salón            | Sí              | Sí, en sus salones | No                                   |
| Registrar y anular un gasto general (sin salón)                   | Sí              | No                 | No                                   |
| Ver los movimientos de caja y el reporte diario                   | Sí, todos       | Sí, en sus salones | No                                   |
| Adjuntar el comprobante al registrar una transferencia o depósito | Sí              | Sí, en sus salones | Sí, en sus salones, con fecha de hoy |
| Cerrar la caja (apertura, arqueo, bloqueo de periodos)            | No existe en v1 | No existe en v1    | No existe en v1                      |
| Revisar abonos en Cobros: aceptar, rechazar y saltar              | Sí              | Sí, en sus salones | No: no ve Cobros                     |

Los permisos `cash.read`, `expense.venue` y `expense.general` controlan la caja y los gastos en pantalla.

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

Un gasto, como un abono, no se edita: se registra y, si fue un error, se anula con otro movimiento. Un abono con comprobante pasa antes por una revisión.

```mermaid
stateDiagram-v2
    [*] --> GastoVigente : Registrar gasto
    GastoVigente --> GastoAnulado : Anular gasto
    [*] --> AbonoEnRevision : Transferencia o deposito con comprobante
    AbonoEnRevision --> AbonoEnRevision : Saltar
    AbonoEnRevision --> AbonoAceptado : Aceptar
    AbonoEnRevision --> AbonoRechazado : Rechazar con motivo
```

| Desde             | Hacia             | Quién                                                 | Qué lo dispara                                                      |
| ----------------- | ----------------- | ----------------------------------------------------- | ------------------------------------------------------------------- |
| (alta)            | Gasto vigente     | P (general, de salón y de evento), A (de sus salones) | Registrar el gasto                                                  |
| Gasto vigente     | Gasto anulado     | P, A (según el gasto)                                 | Anular el gasto; la anulación es un movimiento nuevo con su fecha   |
| (alta)            | Abono en revisión | Quien registra el abono                               | Registrar una transferencia o un depósito con comprobante           |
| Abono en revisión | Abono en revisión | Quien revisa                                          | Saltar: lo deja en la cola                                          |
| Abono en revisión | Abono Aceptado    | Quien revisa                                          | Aceptar: pasa a contar como cobrado y se emite de nuevo el recibo   |
| Abono en revisión | Abono Rechazado   | Quien revisa                                          | Rechazar con motivo: sale del cobrado y se emite de nuevo el recibo |

## Reglas

- **CAJ-RN-01** Disponible (V6b). Cada pago es un solo movimiento de caja. Registrar un abono (por ejemplo, un anticipo) nunca crea un segundo ingreso: la caja es una vista de los abonos, las anulaciones, las devoluciones, los gastos y los pagos de comisión ya registrados, no una tabla aparte donde se vuelva a anotar el dinero. Fuente: spec §8.5, CA-13.
- **CAJ-RN-02** Disponible (V6b). Cada movimiento se fecha por su propia fecha efectiva y lleva signo: el abono suma, su anulación resta, la devolución resta, la anulación de una devolución suma, el gasto resta, la anulación de un gasto suma y el pago de una comisión resta. Esa fecha manda en la caja («Por día», el flujo de caja de Reportes y el CSV de movimientos). «Movimientos» y las tarjetas de Inicio cuentan por la fecha del evento (CAJ-RN-19). Fuente: spec §8.5, CA-8. Ver COM-RN-13.
- **CAJ-RN-03** Disponible (V6b). Corregir no reescribe el pasado. Si un abono de octubre se anula en noviembre, el flujo de octubre queda igual y el de noviembre muestra el movimiento contrario. Un abono registrado tarde con fecha de un día anterior cuenta en esa fecha efectiva y conserva aparte su fecha de captura; la diferencia se ve en el detalle y en el CSV de V7. Fuente: spec §8.5, CA-18. Ver PAG-RN-08.
- **CAJ-RN-04** Disponible (V6b). Los gastos se registran de un evento, de un salón o generales. El Propietario registra y anula todos; el Administrador, solo los de sus salones. Un gasto general (sin salón) es solo del Propietario, igual que cualquier operación global de caja. Fuente: spec §4.2, §4.3.
- **CAJ-RN-05** Disponible (V6b). Un gasto no se edita ni se borra: se anula, y la anulación queda como un movimiento nuevo con su propia fecha. En el detalle de un gasto, Cobros muestra su nota, y la sección de gastos del evento muestra la nota de cada gasto y un botón «Anular gasto» (pide el motivo y se confirma con «Confirmar anulación»). Repetir el mismo envío del formulario no duplica el gasto ni su anulación. Fuente: spec §2.1, §5.2 (I-03), §5.5, D-12.
- **CAJ-RN-06** Disponible (V6b). El reporte diario muestra lo cobrado y lo gastado del día separado por método (efectivo, transferencia y otro), para el periodo y los salones que la persona puede ver. Fuente: spec §2.1, §8.5, D-18, CA-18.
- **CAJ-RN-07** Disponible (V6a). Una transferencia o un depósito se registran con un comprobante: una imagen (JPEG, PNG o WebP) o un PDF. El tipo se revisa por el contenido del archivo, la imagen se compacta al guardarla y hay un tope de peso (25 MB al subir; el PDF, 5 MB). Si la subida no termina, no se guarda nada. Fuente: spec §7.2 (Cobros), D-27; alcance de V6a (decisiones 11 y 12). Ver PAG-RN-30 y PAG-RN-31.
- **CAJ-RN-08** Disponible (V6a). Un abono con comprobante nace «En revisión»: no cuenta como cobrado ni confirma el evento mientras no se acepte. Fuente: spec §7.2 (Cobros), D-27. Ver PAG-RN-32.
- **CAJ-RN-09** Disponible (V6a). La revisión es una cola de uno en uno: la pantalla muestra el comprobante en grande, los datos del abono y tres opciones. Aceptar lo cuenta como cobrado. Rechazar deja el motivo y no cuenta. Saltar pasa al siguiente sin guardar nada, se queda en la pestaña «Por revisar» y el abono sigue en la cola. Fuente: spec §7.2 (Cobros), D-27. Ver CAJ-RN-15 a CAJ-RN-17.
- **CAJ-RN-10** Disponible (V6a). El efectivo cuenta al momento: se registra sin archivo y no pasa por la cola de revisión. Fuente: spec §7.2 (Cobros), D-27.
- **CAJ-RN-11** Disponible (V6a). Al aceptar o rechazar un abono, el recibo se emite de nuevo con la palabra nueva (Aceptado o Rechazado). Mientras no se revise, el recibo dice «Pendiente». Esta palabra no se confunde con el estado técnico del PDF. Fuente: spec §7.2, D-27. Ver DCM-RN-02.
- **CAJ-RN-12** Disponible (V6b). No hay cierre de caja en la primera versión: ni apertura, ni arqueo, ni bloqueo de periodos. El Propietario y el Administrador pueden registrar gastos y abonos con fecha pasada, y la fecha de captura los deja visibles. El cierre de caja es una entrega posterior (v1.1). Fuente: spec §2.1, §2.2, §8.5, D-18.
- **CAJ-RN-13** Disponible (V6b; ampliada en r27). «Movimientos» muestra el mes de los eventos con las reglas CAJ-RN-19 a CAJ-RN-21 y «Por día» muestra la caja por fecha efectiva, con filtros por método y por tipo, y desde ahí el Propietario y el Administrador anulan o devuelven un abono y registran gastos de salón o generales. En «Por día», si un día tiene más de cinco movimientos, se ven cinco y el resto se abre con «Ver N más» en el mismo día. En «Movimientos», el mes se elige con las flechas «Mes anterior» y «Mes siguiente» y con un selector de mes. En «Por día», al salir de hoy la flecha del lado por el que te alejaste pasa a ser «Hoy». En el detalle de un abono de transferencia o depósito que ya se revisó, Cobros dice «Aceptado por …» con el nombre de quien lo revisó (un abono rechazado no es un movimiento de caja, CAJ-RN-08). Fuente: spec §7.2 (Cobros), D-27, D-33.
- **CAJ-RN-14** Disponible (V6b). Cobros es de Plus y Max. En Plus se ve sin gastos. Los gastos son de Max: fuera de Max se ocultan el botón y el filtro de gastos en Cobros y la sección de gastos del evento, y registrar o anular se rechaza con «Tu plan no incluye gastos». Las filas ya guardadas siguen y vuelven a verse al subir a Max. En Starter no hay Cobros. Fuente: spec §7.2, D-24. Ver CFG-RN-20 y CFG-RN-21.
- **CAJ-RN-15** Disponible (V6a). «Cobros» está disponible para el Propietario y el Administrador y muestra «Por revisar»: los abonos en revisión de sus salones (el selector de salón filtra), del más antiguo al más nuevo, de uno en uno. El Vendedor no ve Cobros en la barra: ve el estado de sus abonos en el evento. Fuente: spec §7.2; alcance de V6a (decisión 16).
- **CAJ-RN-16** Disponible (V6a). Cada abono por revisar muestra el comprobante grande (la imagen, con «Abrir la imagen completa»; o el PDF, con «Abrir el comprobante (PDF)» y «Descargar el PDF»), el cliente, el evento, el importe, el método, la fecha efectiva, quién lo registró y cuándo, la referencia y la nota, y dice qué pasaría al aceptarlo: «Con este abono el apartado se confirma», «Aún faltan $… de anticipo» y el saldo que quedaría. «Abrir la imagen completa» y «Abrir el comprobante (PDF)» abren el comprobante dentro de la aplicación, en un visor con el botón «Cerrar», sin salir de la pantalla. Si la imagen no carga, la tarjeta dice «No se pudo cargar el comprobante» y deja «Abrir la imagen completa» para verla en el visor. Si el abono ya no se puede aceptar, lo dice y solo deja rechazarlo. Fuente: alcance de V6a (decisiones 6 y 16).
- **CAJ-RN-17** Disponible (V6a). Aceptar y rechazar piden confirmación con resumen y rechazar pide un motivo (el campo va marcado como obligatorio). Si otra persona ya lo revisó, aparece el aviso «Ya fue revisado por …» arriba de la cola y la cola se actualiza sola: el abono sale y aparece el siguiente, o «No hay abonos por revisar.» si era el último, sin recargar; el aviso se queda hasta que se toca «Entendido» o se decide otro abono. Saltar no guarda nada: los saltados de esta sesión siguen en la cola, y el contador «saltados en esta sesión» cuenta solo los que siguen en ella. Sin abonos pendientes dice «No hay abonos por revisar.» dentro de la tarjeta «¡Todo en orden!». Fuente: alcance de V6a (decisiones 7 y 9).
- **CAJ-RN-18** Disponible (V6a). Inicio avisa al Propietario y al Administrador cuántos abonos hay por revisar («Abonos por revisar (n)») y qué apartados vencieron con dinero solo en revisión. Con un salón elegido en Inicio, el aviso lleva a Cobros en ese mismo salón y el número coincide; con todos tus salones, lleva a la cola completa. Fuente: spec §7.2 (Inicio); alcance de V6a (decisión 5).
- **CAJ-RN-19** Disponible (r27). «Movimientos» y las tarjetas de Inicio cuentan por la **fecha del evento**. «Cobrado de eventos del mes» es lo cobrado (abonos aceptados menos devoluciones, de cualquier fecha) de los eventos Apartado, Confirmado, Realizado o Cancelado con fecha en el mes; un cancelado con anticipo retenido cuenta por lo retenido. En Max se suman «Gastos del mes» (los gastos de esos eventos, más los gastos sin evento con fecha de gasto en el mes), «Comisión generada» (la de esos eventos; la de un cancelado no cuenta, COM-RN-17) y «Resultado del mes» (cobrado − gastos − comisión). Plus ve solo el cobrado. Un evento reprogramado a otro mes se lleva su cobro y sus gastos. Fuente: spec §8.5, D-33, CA-8.
- **CAJ-RN-20** Disponible (r27). Los abonos cobrados en el mes de eventos de otros meses (por ejemplo, un anticipo de un evento futuro) se ven aparte, en un bloque plegado «Dinero de otros meses (liquidez)» con su total y la nota «No entra en el resultado»: son liquidez, no lo que generaron los eventos del mes. Siguen en la caja («Por día») y en el CSV de movimientos. Fuente: spec §8.5, D-33.
- **CAJ-RN-21** Disponible (r27; hallazgo H-0030). «Movimientos» muestra los 5 movimientos más recientes del mes, del más nuevo al más viejo (empate por fecha de captura), y «Ver todos (N)» abre el resto agrupado por día, cada día plegado con su fecha, cantidad y neto. Cada abono y gasto de evento dice la fecha de su evento. La opción «Comisiones» del filtro de tipo sale de «Movimientos»: los pagos de comisión viven solo en «Por día». Sin ningún movimiento, dice «Sin movimientos en {mes}.» y ofrece «Ver mes anterior». Si el mes no tiene movimientos de eventos pero sí dinero de otros meses y no hay filtros activos, dice «Sin movimientos de eventos en {mes}.» arriba del bloque de otros meses; con filtros activos, «Sin movimientos con estos filtros en {mes}.». Fuente: spec §7.2 (Cobros), D-33.

- **CAJ-RN-22** La garantía de daños entra a caja al recibirla (o al aceptarla, con su fecha efectiva) y sale al devolverla; cada anulación la compensa en su propia fecha. En revisión o rechazada no mueve caja, y no cuenta como cobrado. Se ve en «Por día», donde tiene el tipo «Garantías», en el flujo de caja de Reportes y en su CSV; «Movimientos», que va por fecha del evento, solo muestra el resumen de lo retenido. Fuente: D-38, CA-31.
- **CAJ-RN-23** Lo retenido suma en el resultado del mes de la fecha del evento, en el renglón «Garantías retenidas», también si el apartado después venció. No genera comisión. Fuente: D-33, D-38, CA-31.

## Límites actuales

- **El Vendedor no entra a Cobros**: no aparece en su barra; ve el estado de sus abonos en el evento (H-36 cerrado en V6b).
- **Los abonos en efectivo cuentan al registrarse**; los de transferencia y depósito, al aceptarse. Los en revisión y los rechazados no aparecen en movimientos (PAG-RN-06, CAJ-RN-08).
- **El Administrador no ve gastos generales ni pagos de comisión** en la caja ni en los totales.
- **Exportación CSV de movimientos**: V7 (ver [Panel y reportes](panel-y-reportes.md)).
- **Cierre de caja**: v1.1 (D-18).

## Dónde se ve

- Cobros (`/cobros`): «Movimientos», «Por día» y «Por revisar» en un control que se desliza; la pestaña abierta queda en azul. En Movimientos, el resumen del mes de eventos; en Por día, neto, entradas y salidas de la caja. Registro de gastos de salón o generales desde «Por día». Solo el Propietario y el Administrador.
- Detalle del evento, pestaña Pagos: gastos del evento (con su nota y «Anular gasto») y «Ver comprobante», que abre el visor; pestaña Documentos: «Revisión del abono» en el recibo.
- El plan lo fija quien opera el servidor. Apariencia no enciende gastos (CFG-RN-20).

## Referencias

- Spec del producto §2.1, §2.2, §4.2, §4.3, §5.2, §5.5, §7.2, §8.5; decisiones D-12, D-18, D-24, D-27, D-33 (en [docs/decisions.md](../decisions.md)); criterios CA-8, CA-13, CA-18.
- Plan maestro: [V6 Comisiones, gastos y caja](../superpowers/plans/2026-10-12-cita-agil-master-plan.md). Alcance V6b: [Caja, gastos y comisiones](../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md). Plan: [V6b implementación](../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-implementation.md).
- Páginas relacionadas: [Pagos y saldo](pagos-y-saldo.md), [Documentos](documentos.md), [Comisiones](comisiones.md), [Panel y reportes](panel-y-reportes.md), [Configuración](configuracion.md).
- Alcance de la entrega V6a: [Comprobantes y revisión de abonos](../superpowers/plans/2026-10-23-v6a-comprobantes-revision-scope.md). Plan: [V6a implementación](../superpowers/plans/2026-10-23-v6a-comprobantes-revision-implementation.md).
- Pruebas por regla:
  - CAJ-RN-07 a CAJ-RN-11: `tests/db/payment-proofs.test.ts`, `tests/db/register-payment-review.test.ts`, `tests/db/accept-payment.test.ts`, `tests/db/reject-payment.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - CAJ-RN-15 a CAJ-RN-18: `tests/db/review-queries.test.ts`, `tests/db/home-pending.test.ts`, `tests/unit/cobros-skip.test.ts`, `tests/unit/cobros-effect.test.ts`, `tests/unit/nav.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`, `tests/e2e/v5.5-front.spec.ts`.
  - CAJ-RN-19 a CAJ-RN-21: `tests/unit/reports-lens.test.ts`, `tests/unit/cobros-lens-list.test.ts`, `tests/db/reports-lens.test.ts`, `tests/e2e/cobros-resultado-del-mes.spec.ts`, `tests/e2e/v6b-caja-comisiones.spec.ts`.
  - CAJ-RN-01 a CAJ-RN-06 y CAJ-RN-12 a CAJ-RN-14: `tests/db/cash-movements-query.test.ts`, `tests/db/expenses-service.test.ts`, `tests/db/register-expense-event.test.ts`, `tests/e2e/v6b-caja-comisiones.spec.ts`.
