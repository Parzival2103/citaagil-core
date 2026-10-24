# Caja, gastos y cobros

> Estado: Disponible en parte (V6a: cola «Por revisar») · Planeado (V6b: caja, movimientos y gastos) · Revisado: 2026-10-23 contra `d23f404` · Fuente: spec §2.1 (fila Gastos y caja), §4.2, §4.3, §5.2, §5.5, §7.2 (Cobros), §8.5, D-18, D-24, D-27, CA-13, CA-18, alcance de V6a

## Qué resuelve

Esta función está disponible en parte. Con V6a ya existen el comprobante de transferencias y depósitos y la cola «Por revisar»; la caja diaria, los movimientos y los gastos (V6b) todavía no, y lo marcado como Planeado puede cambiar.

El salón necesita saber cuánto dinero entró y salió cada día, por qué método (efectivo, transferencia u otro) y quién lo registró, sin que un mismo abono se cuente dos veces ni que corregir un error reescriba el pasado. La caja es una vista de los hechos que ya se registran: cada abono, anulación, devolución y gasto aparece una vez, con su propia fecha. Además se podrán registrar los gastos del salón y de cada evento (V6b). Las transferencias y los depósitos ya llevan un comprobante que un administrador revisa antes de que cuenten como cobrados (V6a).

Hoy las transferencias y los depósitos llevan comprobante y el Propietario y el Administrador los revisan en Cobros (ver [Pagos y saldo](pagos-y-saldo.md), PAG-RN-30 a PAG-RN-37). Todavía no hay lista de movimientos, ni reporte diario, ni gastos.

## Quién puede hacerlo

Las filas de adjuntar el comprobante y de revisar abonos están Disponibles (V6a). Todo lo demás es Planeado (V6b) y puede cambiar.

| Acción                                                            | Propietario     | Administrador      | Vendedor                             |
| ----------------------------------------------------------------- | --------------- | ------------------ | ------------------------------------ |
| Registrar y anular un gasto de un evento o de un salón            | Sí              | Sí, en sus salones | No                                   |
| Registrar y anular un gasto general (sin salón)                   | Sí              | No                 | No                                   |
| Ver los movimientos de caja y el reporte diario                   | Sí, todos       | Sí, en sus salones | Por definir (H-36)                   |
| Adjuntar el comprobante al registrar una transferencia o depósito | Sí              | Sí, en sus salones | Sí, en sus salones, con fecha de hoy |
| Cerrar la caja (apertura, arqueo, bloqueo de periodos)            | No existe en v1 | No existe en v1    | No existe en v1                      |
| Revisar abonos en Cobros: aceptar, rechazar y saltar              | Sí              | Sí, en sus salones | No: no ve Cobros                     |

En el código ya existen los permisos `expense.venue` (Administrador y Propietario) y `expense.general` (solo Propietario), pero ninguna pantalla los usa.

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

- **CAJ-RN-01** Planeado (V6b). Cada pago es un solo movimiento de caja. Registrar un abono (por ejemplo, un anticipo) nunca crea un segundo ingreso: la caja es una vista de los abonos, las anulaciones, las devoluciones y los gastos ya registrados, no una tabla aparte donde se vuelva a anotar el dinero. Puede cambiar. Fuente: spec §8.5, CA-13.
- **CAJ-RN-02** Planeado (V6b). Cada movimiento se fecha por su propia fecha efectiva y lleva signo: el abono suma, su anulación resta, la devolución resta, la anulación de una devolución suma, el gasto resta, la anulación de un gasto suma y el pago de una comisión resta. Puede cambiar. Fuente: spec §8.5, CA-8. Ver COM-RN-13.
- **CAJ-RN-03** Planeado (V6b). Corregir no reescribe el pasado. Si un abono de octubre se anula en noviembre, el flujo de octubre queda igual y el de noviembre muestra el movimiento contrario. Un abono registrado tarde con fecha de un día anterior cuenta en esa fecha efectiva y conserva aparte su fecha de captura; la diferencia se ve en el detalle y en el CSV. Puede cambiar. Fuente: spec §8.5, CA-18. Ver PAG-RN-08.
- **CAJ-RN-04** Planeado (V6b). Los gastos se registran de un evento, de un salón o generales. El Propietario registra y anula todos; el Administrador, solo los de sus salones. Un gasto general (sin salón) es solo del Propietario, igual que cualquier operación global de caja. Puede cambiar. Fuente: spec §4.2, §4.3.
- **CAJ-RN-05** Planeado (V6b). Un gasto no se edita ni se borra: se anula, y la anulación queda como un movimiento nuevo con su propia fecha. Repetir el mismo envío del formulario no duplica el gasto ni su anulación. Puede cambiar. Fuente: spec §2.1, §5.2 (I-03), §5.5, D-12.
- **CAJ-RN-06** Planeado (V6b). El reporte diario muestra lo cobrado y lo gastado del día separado por método (efectivo, transferencia y otro), para el periodo y los salones que la persona puede ver. Puede cambiar. Fuente: spec §2.1, §8.5, D-18, CA-18.
- **CAJ-RN-07** Disponible (V6a). Una transferencia o un depósito se registran con un comprobante: una imagen (JPEG, PNG o WebP) o un PDF. El tipo se revisa por el contenido del archivo, la imagen se compacta al guardarla y hay un tope de peso (25 MB al subir; el PDF, 5 MB). Si la subida no termina, no se guarda nada. Fuente: spec §7.2 (Cobros), D-27; alcance de V6a (decisiones 11 y 12). Ver PAG-RN-30 y PAG-RN-31.
- **CAJ-RN-08** Disponible (V6a). Un abono con comprobante nace «En revisión»: no cuenta como cobrado ni confirma el evento mientras no se acepte. Fuente: spec §7.2 (Cobros), D-27. Ver PAG-RN-32.
- **CAJ-RN-09** Disponible (V6a). La revisión es una cola de uno en uno: la pantalla muestra el comprobante en grande, los datos del abono y tres opciones. Aceptar lo cuenta como cobrado. Rechazar deja el motivo y no cuenta. Saltar pasa al siguiente sin guardar nada y el abono sigue en la cola. Fuente: spec §7.2 (Cobros), D-27. Ver CAJ-RN-15 a CAJ-RN-17.
- **CAJ-RN-10** Disponible (V6a). El efectivo cuenta al momento: se registra sin archivo y no pasa por la cola de revisión. Fuente: spec §7.2 (Cobros), D-27.
- **CAJ-RN-11** Disponible (V6a). Al aceptar o rechazar un abono, el recibo se emite de nuevo con la palabra nueva (Aceptado o Rechazado). Mientras no se revise, el recibo dice «Pendiente». Esta palabra no se confunde con el estado técnico del PDF. Fuente: spec §7.2, D-27. Ver DCM-RN-02.
- **CAJ-RN-12** Planeado (V6b). No hay cierre de caja en la primera versión: ni apertura, ni arqueo, ni bloqueo de periodos. El Propietario y el Administrador pueden registrar movimientos con fecha pasada, y la fecha de captura los deja visibles. El cierre de caja es una entrega posterior (v1.1). Puede cambiar. Fuente: spec §2.1, §2.2, §8.5, D-18.
- **CAJ-RN-13** Planeado (V6b). La pantalla Cobros lista los movimientos del periodo por fecha efectiva, con filtro por método, y desde ahí el Propietario y el Administrador anulan o devuelven un abono y registran gastos. Puede cambiar. Fuente: spec §7.2 (Cobros), D-27.
- **CAJ-RN-14** Planeado (V6b). Gastos es un módulo que el Propietario enciende o apaga por instalación. Apagado, se oculta de la navegación y sus acciones se rechazan. Hoy el interruptor existe en Apariencia y no tiene efecto visible. Puede cambiar. Fuente: spec §2.1, D-24. Ver CFG-RN-20 y CFG-RN-21.
- **CAJ-RN-15** Disponible (V6a). «Cobros» está disponible para el Propietario y el Administrador y muestra «Por revisar»: los abonos en revisión de sus salones (el selector de salón filtra), del más antiguo al más nuevo, de uno en uno. El Vendedor no ve Cobros («Cobros (pronto)» deshabilitado): ve el estado de sus abonos en el evento. Fuente: spec §7.2; alcance de V6a (decisión 16).
- **CAJ-RN-16** Disponible (V6a). Cada abono por revisar muestra el comprobante grande (la imagen, con «Abrir la imagen completa»; o el PDF, con «Abrir el comprobante (PDF)» y «Descargar el PDF»), el cliente, el evento, el importe, el método, la fecha efectiva, quién lo registró y cuándo, la referencia y la nota, y dice qué pasaría al aceptarlo: «Con este abono el apartado se confirma», «Aún faltan $… de anticipo» y el saldo que quedaría. Si la imagen no carga, la tarjeta dice «No se pudo cargar el comprobante» y deja «Abrir la imagen completa» para abrirla aparte. Si el abono ya no se puede aceptar, lo dice y solo deja rechazarlo. Fuente: alcance de V6a (decisiones 6 y 16).
- **CAJ-RN-17** Disponible (V6a). Aceptar y rechazar piden confirmación con resumen y rechazar pide un motivo (el campo va marcado como obligatorio). Si otra persona ya lo revisó, aparece el aviso «Ya fue revisado por …» arriba de la cola y la cola se actualiza sola: el abono sale y aparece el siguiente, o «No hay abonos por revisar.» si era el último, sin recargar; el aviso se queda hasta que se toca «Entendido» o se decide otro abono. Saltar no guarda nada: los saltados de esta sesión siguen en la cola, y el contador «saltados en esta sesión» cuenta solo los que siguen en ella. Sin abonos pendientes dice «No hay abonos por revisar.». Fuente: alcance de V6a (decisiones 7 y 9).
- **CAJ-RN-18** Disponible (V6a). Inicio avisa al Propietario y al Administrador cuántos abonos hay por revisar («Abonos por revisar (n)») y qué apartados vencieron con dinero solo en revisión. Con un salón elegido en Inicio, el aviso lleva a Cobros en ese mismo salón y el número coincide; con todos tus salones, lleva a la cola completa. Fuente: spec §7.2 (Inicio); alcance de V6a (decisión 5).

## Límites actuales

- **Caja, movimientos, reporte diario y gastos**: Planeado (V6b). Cobros solo tiene «Por revisar». No hay tablas de gastos ni vista de caja; lo que existe es el permiso `expense.*` en la lista de permisos y el interruptor «Gastos» de Apariencia.
- **El menú «Cobros» está deshabilitado para el Vendedor**: en la barra del teléfono dice «Cobros (pronto)». Para el Propietario y el Administrador abre «Por revisar».
- **Los abonos en efectivo cuentan al registrarse**; los de transferencia y depósito, al aceptarse (PAG-RN-06).
- **Huecos del spec**: el alcance de V6a resolvió quién ve Cobros (Propietario y Administrador; el Vendedor no), quién revisa y cómo se llama el depósito («Depósito u otro»). Sigue abierto cómo aparecen en la caja los abonos en revisión y rechazados (H-36, V6b).
- **Reportes y CSV de caja**: son de V7 (ver [Panel y reportes](panel-y-reportes.md)).
- **Cierre de caja**: v1.1 (D-18).

## Dónde se ve

- Cobros (`/cobros`, «Por revisar»), para el Propietario y el Administrador; y el enlace «Ver comprobante» de la pestaña Pagos del evento. En la pestaña Documentos del evento, «Revisión del abono» en el recibo.
- Planeado (V6b): en Cobros, los movimientos, el reporte diario y los gastos; el registro de gastos desde ahí.
- Configuración, Apariencia (`/configuracion/apariencia`): el interruptor «Gastos» de la sección Módulos.

## Referencias

- Spec del producto §2.1, §2.2, §4.2, §4.3, §5.2, §5.5, §7.2, §8.5; decisiones D-12, D-18, D-24, D-27 (en [docs/decisions.md](../decisions.md)); criterios CA-8, CA-13, CA-18.
- Plan maestro: [V6 Comisiones, gastos y caja](../superpowers/plans/2026-10-12-cita-agil-master-plan.md). V6b todavía no tiene alcance propio.
- Páginas relacionadas: [Pagos y saldo](pagos-y-saldo.md), [Documentos](documentos.md), [Comisiones](comisiones.md), [Panel y reportes](panel-y-reportes.md), [Configuración](configuracion.md).
- Alcance de la entrega V6a: [Comprobantes y revisión de abonos](../superpowers/plans/2026-10-23-v6a-comprobantes-revision-scope.md). Plan: [V6a implementación](../superpowers/plans/2026-10-23-v6a-comprobantes-revision-implementation.md).
- Pruebas por regla:
  - CAJ-RN-07 a CAJ-RN-11: `tests/db/payment-proofs.test.ts`, `tests/db/register-payment-review.test.ts`, `tests/db/accept-payment.test.ts`, `tests/db/reject-payment.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - CAJ-RN-15 a CAJ-RN-18: `tests/db/review-queries.test.ts`, `tests/db/home-pending.test.ts`, `tests/unit/cobros-skip.test.ts`, `tests/unit/cobros-effect.test.ts`, `tests/unit/nav.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`, `tests/e2e/v5.5-front.spec.ts`.
  - CAJ-RN-01 a CAJ-RN-06 y CAJ-RN-12 a CAJ-RN-14 (Planeado, V6b): sin prueba; no existen aún. El permiso de gastos se define en `src/lib/authz.ts`; QA lo cubrirá con V6b.
