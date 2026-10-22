# Caja, gastos y cobros

> Estado: Planeado (V6) · Revisado: 2026-10-21 contra `42d108d` · Fuente: spec §2.1 (fila Gastos y caja), §4.2, §4.3, §5.2, §5.5, §7.2 (Cobros), §8.5, D-18, D-24, D-27, CA-13, CA-18

## Qué resuelve

Esta función aún no está disponible. Lo que sigue describe lo aprobado y puede cambiar.

El salón necesita saber cuánto dinero entró y salió cada día, por qué método (efectivo, transferencia u otro) y quién lo registró, sin que un mismo abono se cuente dos veces ni que corregir un error reescriba el pasado. La caja es una vista de los hechos que ya se registran: cada abono, anulación, devolución y gasto aparece una vez, con su propia fecha. Además se podrán registrar los gastos del salón y de cada evento, y las transferencias y los depósitos llevarán un comprobante que un administrador revisa antes de que cuenten como cobrados.

Hoy nada de esto existe como pantalla. Los abonos, las anulaciones y las devoluciones ya se registran (ver [Pagos y saldo](pagos-y-saldo.md)), y el recibo ya dice «Revisión del abono: Pendiente» ([Documentos](documentos.md), DCM-RN-02). Pero no hay lista de movimientos, ni reporte diario, ni gastos, ni comprobantes.

## Quién puede hacerlo

Todo lo de esta tabla es Planeado (V6) y puede cambiar.

| Acción                                                            | Propietario        | Administrador                                 | Vendedor           |
| ----------------------------------------------------------------- | ------------------ | --------------------------------------------- | ------------------ |
| Registrar y anular un gasto de un evento o de un salón            | Sí                 | Sí, en sus salones                            | No                 |
| Registrar y anular un gasto general (sin salón)                   | Sí                 | No                                            | No                 |
| Ver los movimientos de caja y el reporte diario                   | Sí, todos          | Sí, en sus salones                            | Por definir (H-36) |
| Adjuntar el comprobante al registrar una transferencia o depósito | Sí                 | Sí, en sus salones                            | Por definir (H-36) |
| Aceptar, Rechazar o Saltar un comprobante                         | Por definir (H-36) | Sí, en sus salones (D-27: «un administrador») | No                 |
| Cerrar la caja (apertura, arqueo, bloqueo de periodos)            | No existe en v1    | No existe en v1                               | No existe en v1    |

En el código ya existen los permisos `expense.venue` (Administrador y Propietario) y `expense.general` (solo Propietario), pero ninguna pantalla los usa.

Detalle por estado: matriz de permisos de QA (`docs/qa/permisos.md`, se publica con la entrega de QA) · spec §4.3.

## Estados y cambios de estado

Un gasto, como un abono, no se edita: se registra y, si fue un error, se anula con otro movimiento. Un abono con comprobante pasa antes por una revisión.

```mermaid
stateDiagram-v2
    [*] --> GastoVigente : Registrar gasto
    GastoVigente --> GastoAnulado : Anular gasto
    [*] --> AbonoPendiente : Transferencia o deposito con comprobante
    AbonoPendiente --> AbonoPendiente : Saltar
    AbonoPendiente --> AbonoAceptado : Aceptar
    AbonoPendiente --> AbonoRechazado : Rechazar con motivo
```

| Desde           | Hacia           | Quién                                                 | Qué lo dispara                                                      |
| --------------- | --------------- | ----------------------------------------------------- | ------------------------------------------------------------------- |
| (alta)          | Gasto vigente   | P (general, de salón y de evento), A (de sus salones) | Registrar el gasto                                                  |
| Gasto vigente   | Gasto anulado   | P, A (según el gasto)                                 | Anular el gasto; la anulación es un movimiento nuevo con su fecha   |
| (alta)          | Abono Pendiente | Quien registra el abono                               | Registrar una transferencia o un depósito con comprobante           |
| Abono Pendiente | Abono Pendiente | Quien revisa                                          | Saltar: lo deja en la cola                                          |
| Abono Pendiente | Abono Aceptado  | Quien revisa                                          | Aceptar: pasa a contar como cobrado y se emite de nuevo el recibo   |
| Abono Pendiente | Abono Rechazado | Quien revisa                                          | Rechazar con motivo: sale del cobrado y se emite de nuevo el recibo |

## Reglas

- **CAJ-RN-01** Planeado (V6). Cada pago es un solo movimiento de caja. Registrar un abono (por ejemplo, un anticipo) nunca crea un segundo ingreso: la caja es una vista de los abonos, las anulaciones, las devoluciones y los gastos ya registrados, no una tabla aparte donde se vuelva a anotar el dinero. Puede cambiar. Fuente: spec §8.5, CA-13.
- **CAJ-RN-02** Planeado (V6). Cada movimiento se fecha por su propia fecha efectiva y lleva signo: el abono suma, su anulación resta, la devolución resta, la anulación de una devolución suma, el gasto resta, la anulación de un gasto suma y el pago de una comisión resta. Puede cambiar. Fuente: spec §8.5, CA-8. Ver COM-RN-13.
- **CAJ-RN-03** Planeado (V6). Corregir no reescribe el pasado. Si un abono de octubre se anula en noviembre, el flujo de octubre queda igual y el de noviembre muestra el movimiento contrario. Un abono registrado tarde con fecha de un día anterior cuenta en esa fecha efectiva y conserva aparte su fecha de captura; la diferencia se ve en el detalle y en el CSV. Puede cambiar. Fuente: spec §8.5, CA-18. Ver PAG-RN-08.
- **CAJ-RN-04** Planeado (V6). Los gastos se registran de un evento, de un salón o generales. El Propietario registra y anula todos; el Administrador, solo los de sus salones. Un gasto general (sin salón) es solo del Propietario, igual que cualquier operación global de caja. Puede cambiar. Fuente: spec §4.2, §4.3.
- **CAJ-RN-05** Planeado (V6). Un gasto no se edita ni se borra: se anula, y la anulación queda como un movimiento nuevo con su propia fecha. Repetir el mismo envío del formulario no duplica el gasto ni su anulación. Puede cambiar. Fuente: spec §2.1, §5.2 (I-03), §5.5, D-12.
- **CAJ-RN-06** Planeado (V6). El reporte diario muestra lo cobrado y lo gastado del día separado por método (efectivo, transferencia y otro), para el periodo y los salones que la persona puede ver. Puede cambiar. Fuente: spec §2.1, §8.5, D-18, CA-18.
- **CAJ-RN-07** Planeado (V6). Una transferencia o un depósito se registran con un comprobante, que puede ser una imagen o un PDF. Se revisa el tipo del archivo, se compacta la imagen y hay un tope de peso. Si la subida no termina, el abono no queda a medias. Puede cambiar. Fuente: spec §7.2 (Cobros), D-27.
- **CAJ-RN-08** Planeado (V6). Un abono con comprobante nace Pendiente: no cuenta como cobrado ni confirma el evento mientras un administrador no lo acepte. Puede cambiar. Fuente: spec §7.2 (Cobros), D-27. Ver PAG-RN-06.
- **CAJ-RN-09** Planeado (V6). La revisión es una cola: la pantalla muestra el comprobante en grande, los datos del abono y tres opciones. Aceptar lo cuenta como cobrado. Rechazar lo saca del cobrado y deja el motivo. Saltar lo deja en la cola para después. Puede cambiar. Fuente: spec §7.2 (Cobros), D-27.
- **CAJ-RN-10** Planeado (V6). El efectivo cuenta al momento: se puede registrar sin archivo y no pasa por la cola de revisión. Puede cambiar. Fuente: spec §7.2 (Cobros), D-27.
- **CAJ-RN-11** Planeado (V6). Al aceptar o rechazar un abono, el recibo se emite de nuevo con la palabra nueva (Aceptado o Rechazado). Mientras no se revise, el recibo dice «Pendiente». Esta palabra no se confunde con el estado técnico del PDF. Puede cambiar. Fuente: spec §7.2, D-27. Ver DCM-RN-02.
- **CAJ-RN-12** Planeado (V6). No hay cierre de caja en la primera versión: ni apertura, ni arqueo, ni bloqueo de periodos. El Propietario y el Administrador pueden registrar movimientos con fecha pasada, y la fecha de captura los deja visibles. El cierre de caja es una entrega posterior (v1.1). Puede cambiar. Fuente: spec §2.1, §2.2, §8.5, D-18.
- **CAJ-RN-13** Planeado (V6). La pantalla Cobros lista los movimientos del periodo por fecha efectiva, con filtro por método, y desde ahí el Propietario y el Administrador anulan o devuelven un abono y registran gastos. Puede cambiar. Fuente: spec §7.2 (Cobros), D-27.
- **CAJ-RN-14** Planeado (V6). Gastos es un módulo que el Propietario enciende o apaga por instalación. Apagado, se oculta de la navegación y sus acciones se rechazan. Hoy el interruptor existe en Apariencia y no tiene efecto visible. Puede cambiar. Fuente: spec §2.1, D-24. Ver CFG-RN-20 y CFG-RN-21.

## Límites actuales

- **Todo es Planeado (V6)**: no hay tablas de gastos, ni vista de caja, ni subida de archivos, ni pantalla de Cobros. Lo único que existe es el permiso `expense.*` en la lista de permisos, el interruptor «Gastos» de Apariencia y la palabra «Pendiente» del recibo.
- **El menú «Cobros» está deshabilitado**: en el menú lateral dice «Cobros (próximamente)» y en la barra inferior del teléfono, «(pronto)». Hoy solo lo muestran Calendario, Clientes y el detalle del evento; Inicio tiene su propio menú, sin Cobros.
- **Hoy todo abono cuenta al registrarse**, sea cual sea el método (PAG-RN-06).
- **Huecos del spec**: el spec no dice si el Vendedor ve la pantalla Cobros, qué rol revisa los comprobantes (D-27 dice «un administrador»), cómo se llama el depósito frente a los tres métodos del abono, ni cómo aparecen en la caja los abonos Pendientes y Rechazados (H-36).
- **Reportes y CSV de caja**: son de V7 (ver [Panel y reportes](panel-y-reportes.md)).
- **Cierre de caja**: v1.1 (D-18).

## Dónde se ve

- Hoy: el menú deshabilitado «Cobros» (arriba) y, en la pestaña Documentos del evento, «Revisión del abono: Pendiente» en el recibo.
- Planeado (V6): Cobros (`/cobros`, ruta del menú que hoy no existe) para movimientos, reporte diario, gastos y la cola de revisión; el registro de gastos desde ahí; el campo de comprobante en «Registrar abono».
- Configuración, Apariencia (`/configuracion/apariencia`): el interruptor «Gastos» de la sección Módulos.

## Referencias

- Spec del producto §2.1, §2.2, §4.2, §4.3, §5.2, §5.5, §7.2, §8.5; decisiones D-12, D-18, D-24, D-27 (en [docs/decisions.md](../decisions.md)); criterios CA-8, CA-13, CA-18.
- Plan maestro: [V6 Comisiones, gastos y caja](../superpowers/plans/2026-10-12-cita-agil-master-plan.md). V6 todavía no tiene alcance propio.
- Páginas relacionadas: [Pagos y saldo](pagos-y-saldo.md), [Documentos](documentos.md), [Comisiones](comisiones.md), [Panel y reportes](panel-y-reportes.md), [Configuración](configuracion.md).
- Pruebas: no existen, porque la función no existe. El permiso de gastos se define en `src/lib/authz.ts`; QA lo cubrirá con V6.
