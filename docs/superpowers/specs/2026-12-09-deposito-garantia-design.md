# Garantía de daños de un evento — diseño

> Estado: **aprobado por el usuario el 2026-12-09** · 2026-12-09 · Base: `origin/main` en `0fb9cdc` (spec principal en r32)
>
> **[A]** = acordado contigo. **[P]** = propuesta mía, aprobada junto con el documento. Las tres preguntas que quedaban abiertas se decidieron en §14.

## 1. Intención

El salón pide al cliente un dinero que responde por daños y que devuelve después del evento. Hoy el sistema no lo conoce: si se captura como abono, infla el cobrado, puede confirmar la fecha y genera comisión; si no se captura, nadie sabe qué dinero ajeno hay en la caja ni a quién falta devolvérselo.

**Nombre [P].** En pantalla y documentos del sistema: **«Garantía de daños»**. En código: `guarantee`, nunca `deposit`, porque `depositRule*`, `minDeposit` y `confirmWithoutDeposit` ya significan anticipo mínimo y «Depósito u otro» es un método de pago.

La plantilla de contrato de ejemplo (`scripts/ops/consola/plantillas-ejemplo/contrato/plantilla.txt`) ya la llama «depósito de garantía», reembolsable, con el importe en `datos.json`. Ese texto es del salón y no se toca.

## 2. Objetivos y no objetivos

**Objetivos**

- Registrar la garantía, sola o junto con un abono, sin que afecte el saldo del evento.
- Saber en cada evento si está en revisión, en custodia, devuelta o retenida.
- Que la caja cuadre con el dinero físico: entra al recibirla y sale al devolverla.
- Que lo retenido cuente como ingreso del salón.

**No objetivos [P]**

- Importe predeterminado en Políticas o Salones: se captura cada vez.
- Ligarla al `{{extra.deposito}}` del contrato o exigirla antes del evento.
- Avisos o recordatorios por WhatsApp.
- Aplicarla al saldo pendiente: se devuelve y se registra un abono.
- Cobrar daños que superen la garantía: se hace agregando una línea al precio.
- Recibo de la devolución o de la retención (§14, decisión 3).
- Mostrarla en el estado de cuenta (sus renglones deben sumar el cobrado) o en la ficha del cliente.

**Anti-objetivo:** que algún total de cobrado, anticipo, comisión o pendiente la incluya.

## 3. Enfoques considerados

| Enfoque | Qué implica | Resultado |
|---|---|---|
| **A. Concepto propio** | Tablas y reglas propias; las sumas de abonos no cambian | **Elegido** |
| B. Abono marcado como garantía | Reusa revisión, recibo y caja, pero cada suma de abonos debe excluirlo; un olvido es silencioso | Descartado |
| C. Nota en el evento | Sin migración; sin control de dinero ni de devolución | Descartado |

El costo de A: revisión, comprobante, caja y recibo deben aprender un concepto nuevo.

## 4. Restricciones

Las del proyecto: dinero en `bigint` de centavos; hechos inmutables corregidos con hechos nuevos (I-03); candado del evento antes de escribir; idempotencia (I-11); auditoría en la misma transacción (I-09); los documentos emitidos se vuelven a generar idénticos (I-05); una migración por tarea; nunca éxito antes de confirmar en servidor.

## 5. Reglas

### 5.1 Recibir

1. **[A]** No cuenta como cobrado, no confirma el apartado, no genera comisión y no entra al resultado del mes.
2. **[A]** Sola o junto con un abono. Juntos: un solo envío atómico e idempotente, un comprobante, un recibo, mismo método y fecha. Con métodos distintos se registran por separado.
3. **[A]** Un solo ciclo por evento. **[P]** Hay como máximo una garantía viva (en revisión, en custodia o ya resuelta). Una rechazada o anulada no impide registrar otra.
4. **[A]** El Vendedor la recibe donde ya puede registrar un abono. **[P]** Es decir: evento asignado, con fecha de hoy, en Apartado vigente, Confirmado o Realizado. Propietario y Administrador pueden poner fecha pasada; nadie, futura.
5. **[P]** También va incluida en «Apartar y abonar», «Extender y abonar» y «Re-apartar y abonar», con los permisos de cada uno. Sola no se recibe en Borrador, Cotizado o Vencido.
6. **[P]** No se recibe en un Cancelado, ni siquiera junto al abono del cargo por cancelación.
7. **[P]** Importe mayor que cero, sin tope ni relación con lo contratado. Referencia y nota opcionales, como en el abono.
8. **[P]** No cambia la etapa del cliente ni genera aviso del sistema. En un envío conjunto, el abono hace ambas cosas como hoy.

### 5.2 Revisión (transferencia y «Depósito u otro»)

9. **[P]** Sola, también nace «En revisión» con comprobante obligatorio. El efectivo queda en custodia al guardarse.
10. **[A]** Junto con un abono se aceptan o rechazan juntos.
11. **[P]** Si el abono ya no se puede aceptar (por ejemplo, un cancelado por encima del cargo pendiente), no se acepta ninguno y solo queda rechazar. Una garantía sola sí se puede aceptar en un evento cancelado: el dinero llegó y hay que devolverlo.
12. **[P]** En revisión no se puede devolver, retener ni anular.

### 5.3 Devolver o retener

13. **[A]** Se devuelve entera o se retiene una parte con motivo. Es de Propietario y Administrador.
14. **[A]** Lo retenido es ingreso del salón, sin comisión.
15. **[P]** Es una sola operación («resolver»): importe retenido entre cero y el total; se devuelve el resto. Se permite retener todo. Si se retiene algo, el motivo es obligatorio (3 a 500 caracteres). Si se devuelve algo, pide método. Fecha efectiva: hoy o pasada, no anterior a la recepción. La devolución no lleva comprobante, como las devoluciones de abono.
16. **[P]** En un evento Cancelado o Vencido solo se puede devolver entera (§14, decisión 2).

### 5.4 Correcciones **[P]**

17. **Anular la garantía** (captura equivocada): Propietario o Administrador, con motivo, solo en custodia.
18. **Anular la resolución** (el dinero no salió o se capturó mal): con motivo; la garantía vuelve a custodia y se puede resolver de nuevo. No rompe el «un solo ciclo»: solo hay una resolución vigente.
19. Abono y garantía que entraron juntos se anulan por separado. Anular uno no toca el otro, y la confirmación de anulación lo dice.

### 5.5 Estado del evento

20. **[P]** Cancelar, realizar, reprogramar o vencer un evento no mueve la garantía.
21. **[P]** Un Apartado con garantía en revisión o en custodia **no vence solo** (§14, decisión 1).

## 6. Modelo de datos **[P]**

| Tabla | Contenido | Estados |
|---|---|---|
| `damage_guarantees` | evento, importe, método, fecha efectiva y de captura, quién, referencia, nota, `payment_id` opcional (si entró con un abono) | `PENDING_REVIEW → HELD \| REJECTED`; `HELD → VOIDED` |
| `damage_guarantee_reviews` | decisión, motivo, quién, cuándo | |
| `damage_guarantee_voids` | motivo, quién, cuándo | |
| `damage_guarantee_settlements` | importe retenido, método de devolución, motivo, fecha, quién | `POSTED → VOIDED` |
| `damage_guarantee_settlement_voids` | motivo, quién, cuándo | |

- Importe devuelto = importe − retenido; no se guarda. «Devuelta» y «Retenida» se derivan de la resolución vigente.
- Índice único parcial: una garantía no rechazada ni anulada por evento; una resolución `POSTED` por garantía.
- `0 ≤ retenido ≤ importe` garantizado también en la base.
- Comprobante: solo, `payment_proofs` gana `guarantee_id`; conjunto, el comprobante sigue siendo del abono y la garantía lo alcanza por `payment_id`.
- Recibo: solo, `issued_documents` gana `guarantee_id`; conjunto, es el recibo del abono.
- Las tablas son históricas (I-10). La retención en espera de comprobantes sin usar considera ambos enlaces.

**Idempotencia.** El envío conjunto usa la clave del abono (`payment.register`, o la del apartado) e incluye la garantía en el contenido comparado solo cuando viene, para no alterar los registros existentes. Nuevas: `guarantee.register`, `guarantee.accept`, `guarantee.reject`, `guarantee.void`, `guarantee.settle`, `guarantee.settlement.void`. Aceptar o rechazar el conjunto usa `payment.accept` / `payment.reject`.

## 7. Pantallas

**Detalle del evento, pestaña Pagos [A]**

- En el formulario de abono: casilla «Incluye garantía de daños», campo de importe aparte y «Total que entrega: $…».
- Un bloque con el estado y las acciones de devolver o retener.

```
Garantía de daños
$1,000.00 · En custodia · Efectivo · 12 dic · Ana
[Devolver completa]  [Retener una parte]  [Anular]
```

**[P]**

- «Saldo después de este abono» y «queda confirmado» ignoran la garantía.
- Para recibirla sola: botón «Recibir garantía» en el bloque cuando no hay una viva. Sin garantía y sin permiso para recibirla, el bloque no aparece.
- Estados: En revisión, En custodia, Devuelta, Retenida $… (devuelto $…), Rechazada, Anulada. Rechazadas y anuladas quedan en la lista con su motivo.
- Las acciones piden confirmación con resumen de lo que sale y lo que se queda.
- El Vendedor ve el bloque solo en sus eventos (D-34), sin acciones de resolver ni anular.
- Móvil y escritorio, con carga, error, vacío y motivo largo (D-25).

**Cobros, «Por revisar» [P].** Una garantía sola es un elemento de la cola. El conjunto es un solo elemento con total y desglose «Abono $… + Garantía $…»; «qué pasaría al aceptarlo» usa solo el abono. El contador de Inicio cuenta elementos de la cola y su texto deja de decir solo «abonos».

**Inicio [P].** Aviso a Propietario y Administrador: «Garantías por devolver (n)», las que siguen en custodia con la fecha del evento ya pasada o el evento cancelado o vencido.

**Inicio: apartado vencido que solo tiene garantía [P]** (agregado tras la revisión del 2026-12-09). Por la regla 21 ese apartado no vence y sigue ocupando la fecha, y los avisos de apartado vencido solo miran abonos. Propietario y Administrador ven uno por evento, «Apartado vencido con garantía», con cliente y fecha del evento, que abre la pestaña Pagos. Aplica a un Apartado con el plazo cumplido, con garantía en revisión o en custodia, sin cobrado ni abono en revisión (con abono ya sale en los avisos de hoy). Se muestra en cualquier plan.

## 8. Caja y reportes

**Caja por fecha efectiva** («Por día», flujo de caja de Reportes, CSV de movimientos) **[A]** entrada y salida. **[P]** la vista `cash_movements` suma cuatro orígenes:

| Origen | Signo | Importe | Fecha |
|---|---|---|---|
| Garantía recibida (`HELD` o `VOIDED`) | + | importe | recepción |
| Anulación de la garantía | − | importe | anulación |
| Devolución (resolución con algo devuelto) | − | importe − retenido | resolución |
| Anulación de esa devolución | + | importe − retenido | anulación |

La parte retenida no es un movimiento de caja: el dinero ya había entrado. Cada fila dice «Garantía de daños» para que no se lea como ingreso.

**Resultado por fecha de evento** (D-33: «Movimientos», Inicio, Reportes)

- **[A]** La garantía recibida o devuelta no entra.
- **[P]** Lo retenido sí (lectura mía de «es ingreso del salón»), en un renglón propio «Garantías retenidas», sin mezclarlo con el cobrado: `resultado = cobrado + retenido − gastos − comisión`. Cuenta en el mes del evento, igual que su cobro. Plus ve el cobrado y ese renglón; Max, además el resultado. El resultado operativo del evento sigue la misma fórmula, y un evento que solo tiene retención aparece.
- **[P]** «Dinero de otros meses», pendiente a 7/30 días, venta contratada y ventas por vendedor no cambian.

## 9. Documentos

- **[A]** Un solo recibo para el conjunto, con la garantía en renglón aparte.
- **[P]** El recibo del abono muestra además el total entregado; «Saldo después del abono» no incluye la garantía.
- **[P]** Una garantía sola genera su recibo con folio («Recibo de garantía de daños»), con la palabra de revisión. Al aceptar o rechazar se emite de nuevo, como hoy.
- **[P]** El renglón sale con cualquier plantilla de recibo ya publicada, sin que el operador republique nada, y los recibos emitidos antes se generan idénticos. `receipt.v1/v2` están publicados y no se editan en lo que ya dibujan; el cómo queda a quien implemente (§13).

## 10. Permisos y planes

| Acción | Propietario | Administrador | Vendedor | Permiso |
|---|---|---|---|---|
| Ver | Sí | Sus salones | Sus eventos | el de ver pagos |
| Recibir | Sí | Sus salones | Sus eventos, fecha de hoy | `payment.register` |
| Aceptar o rechazar | Sí | Sus salones | No | `payment.review` |
| Devolver, retener, anular | Sí | Sus salones | No | `guarantee.manage` (nuevo) **[P]** |

- **[A]** Plus y Max. **[P]** Usa el área `cobros`; sin interruptor nuevo.
- **[P]** En Starter no se recibe. Si la instalación baja de plan con una en custodia, Propietario y Administrador todavía pueden devolverla o retenerla, para no dejar dinero atrapado. Una que quedó en revisión sigue la misma suerte que un abono en revisión.

## 11. Cambios que requiere el spec principal (r34, con la entrega)

| Sección | Cambio |
|---|---|
| §1.3 | Decisión nueva D-38: la garantía de daños es dinero en custodia, fuera del saldo |
| §2.1 | Alcance: garantía de daños en Plus y Max |
| §3.4 | `cobrado` no la incluye; un Apartado con garantía viva no vence |
| §3.6 | Flujo de recepción, revisión conjunta y resolución |
| §4.3 | Filas de la matriz de §10 y permiso `guarantee.manage` |
| §5.1, §5.2 | Entidades; I-03 e I-10 |
| §5.4, §5.5 | Casos de uso y claves de idempotencia |
| §7.2 | Bloque en Pagos, cola de revisión y avisos en Inicio |
| §8.2 | Recibo con renglón de garantía y recibo propio |
| §8.5 | Cuatro orígenes de caja; «Garantías retenidas» en el resultado del mes y del evento |
| §9 | Requisito y criterio de aceptación nuevos, con los siguientes números libres |

Con la entrega se actualizan `docs/funciones/`, `docs/manual/`, `docs/qa/`, `docs/producto/` y `docs/tecnica/`. La entrega necesita plan propio.

## 12. Pruebas de riesgo

1. **No contamina:** con garantía en custodia, cobrado, pendiente, anticipo, estado del evento, comisión, estado de cuenta, pendiente a 7/30 y cobrado del mes quedan iguales.
2. **Conjunto atómico:** si falla cualquiera de los dos, no queda ni abono ni garantía ni recibo. Repetir el envío no duplica; misma clave con otro importe de garantía da `IDEMPOTENCY_MISMATCH`.
3. **Revisión conjunta:** aceptar y rechazar mueven ambos; dos revisores a la vez, uno recibe «Ya fue revisado».
4. **Concurrencia:** dos recepciones a la vez dejan una sola; dos resoluciones a la vez, una sola salida de caja; recepción contra vencimiento del apartado, una cosa o la otra.
5. **Caja:** recibir, devolver en parte y anular cuadran por fecha y método; anular después no reescribe meses pasados; lo retenido aparece una vez en el resultado y no genera comisión.
6. **Permisos:** el Vendedor no resuelve ni anula; fuera de su alcance responde como no encontrado; Starter no recibe.
7. **Documentos:** un recibo emitido antes se genera idéntico; el conjunto muestra los dos renglones con plantilla genérica y con plantilla propia.
8. **Pantallas:** revisión renderizada en móvil y escritorio.

## 13. A criterio de quien implemente

- Si el código vive en `src/modules/payments` o en un módulo propio.
- Cómo dibujar el renglón en el recibo (bloque condicional o layout y versión de foto nuevos), cumpliendo §9.
- Forma de las restricciones en base (índices, disparadores) y reparto en migraciones y tareas.
- Composición visual del bloque y textos secundarios, dentro de D-25.

## 14. Decisiones cerradas (2026-12-09)

1. **Un Apartado que solo tiene la garantía no vence.** Liberar la fecha mientras el salón guarda dinero del cliente genera un reclamo. Para que no quede ocupada sin que nadie lo vea, Inicio avisa (§7).
2. **En un evento cancelado no se retiene nada de la garantía.** Se devuelve entera; lo que el salón se queda por cancelar es el cargo por cancelación.
3. **La devolución y la retención no llevan comprobante en esta entrega,** igual que las devoluciones de abono.
