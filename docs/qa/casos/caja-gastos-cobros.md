# Casos de QA: caja, gastos y cobros

> Estado: Disponible (V6b) · Revisado: 2026-10-24 contra `4bf9087` · Fuente: spec §4.2, §4.3, §7.2 (Cobros, Inicio), §8.5, D-18, D-24, CA-1, CA-8, CA-13, CA-18; catálogo de [caja, gastos y cobros](../../funciones/caja-gastos-cobros.md); [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md)

La cola «Por revisar» (V6a) tiene sus casos en [Pagos y saldo](pagos-y-saldo.md).

Datos comunes: los de [Preparación](../preparacion.md), con «Ana Ejemplo», «Salón Jardín Demo» (asignado al Administrador y al Vendedor de prueba) y un segundo salón que el Administrador no tiene asignado. Salvo que el caso diga otra cosa, el evento es de «Ana Ejemplo» en «Salón Jardín Demo», con contratado `$15,000.00`. «El mes» es el mes en curso.

Lo que no se prueba a mano (lo cubren las pruebas automáticas): que la suma de los movimientos sea exactamente la fórmula del spec, la repetición del mismo envío con la misma clave y dos personas registrando a la vez.

### QA-CAJ-01 — Cada abono aparece una sola vez en los movimientos

| Campo        | Valor                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                          |
| Cubre        | [CAJ-RN-01](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-13](../../funciones/caja-gastos-cobros.md#reglas) · CA-13 |
| Rol          | Administrador (Salón Jardín Demo)                                                                                             |
| Dispositivo  | Ambos                                                                                                                         |
| Automatizado | parcial (`tests/e2e/v6b-caja-comisiones.spec.ts`; no cubre el abono único)                                                    |

**Precondición:** un evento Apartado sin abonos y el plan incluye documentos (Plus o Max).

**Pasos:**

1. Registra en el evento un abono en efectivo de `4500` que alcance el anticipo. El evento queda Confirmado y se emiten recibo y contrato.
2. Entra a «Cobros», pestaña «Movimientos», en el mes actual.

**Resultado esperado:** el abono aparece una sola vez, como entrada (con el signo + escrito, no solo en color), con el cliente, «Efectivo» y `$4,500.00`. Ni el recibo, ni el contrato, ni la confirmación agregan otra fila. Los totales de arriba dicen Entradas `$4,500.00` y Neto `$4,500.00`.

**Negativos:**

- Abre otra vez el evento y emite un estado de cuenta → en Movimientos sigue habiendo una sola fila de ese abono.

### QA-CAJ-02 — Anular en otro mes no cambia el mes anterior

| Campo        | Valor                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                          |
| Cubre        | [CAJ-RN-02](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-03](../../funciones/caja-gastos-cobros.md#reglas) · CA-18 |
| Rol          | Administrador (Salón Jardín Demo)                                                                                             |
| Dispositivo  | Escritorio ≥1280                                                                                                              |
| Automatizado | no                                                                                                                            |

**Precondición:** requiere datos preparados: un abono en efectivo de `2000` con fecha efectiva de un día del mes anterior.

**Pasos:**

1. En «Cobros» → «Movimientos», ve al mes anterior y anota el neto.
2. Abre el abono desde su fila y anúlalo con el motivo `Capturado por error`.
3. Vuelve al mes anterior.
4. Ve al mes actual.

**Resultado esperado:** Paso 3: el mes anterior muestra el mismo neto que en el paso 1; el abono sigue en su lista. Paso 4: el mes actual muestra una salida «Anulación de abono» de `$2,000.00` con la fecha de hoy.

**Negativos:**

- La anulación no aparece en el mes anterior.

### QA-CAJ-03 — Un abono con fecha pasada muestra cuándo se capturó

| Campo        | Valor                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                        |
| Cubre        | [CAJ-RN-03](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-12](../../funciones/caja-gastos-cobros.md#reglas) · CA-18 |
| Rol          | Administrador (Salón Jardín Demo)                                                                                             |
| Dispositivo  | Ambos                                                                                                                         |
| Automatizado | no                                                                                                                            |

**Precondición:** un evento Confirmado.

**Pasos:**

1. Registra un abono en efectivo de `1000` con fecha efectiva de hace 5 días.
2. En «Cobros» → «Movimientos», busca el abono.

**Resultado esperado:** aparece agrupado en el día de hace 5 días, no en el de hoy, y la fila dice que se capturó hoy (por ejemplo «Capturado el <fecha de hoy>»). El detalle de la fila repite las dos fechas.

**Negativos:**

- Un abono capturado el mismo día de su fecha efectiva no muestra la leyenda de captura.

### QA-CAJ-04 — Una transferencia en revisión no está en la caja; aceptada, entra el día en que se registró

| Campo        | Valor                                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                          |
| Cubre        | [CAJ-RN-08](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-02](../../funciones/caja-gastos-cobros.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 3) |
| Rol          | Vendedor (Salón Jardín Demo) y Administrador (Salón Jardín Demo)                                                                                                                                                              |
| Dispositivo  | Ambos                                                                                                                                                                                                                         |
| Automatizado | no                                                                                                                                                                                                                            |

**Precondición:** un evento Apartado.

**Pasos:**

1. Como Vendedor, registra una transferencia de `3000` con una foto de comprobante.
2. Como Administrador, abre «Cobros» → «Movimientos».
3. En «Por revisar», acepta la transferencia.
4. Vuelve a «Movimientos» y abre la transferencia.

**Resultado esperado:** Paso 2: la transferencia no aparece en los movimientos ni en los totales. Paso 4: aparece como entrada de `$3,000.00`, «Transferencia», en el día en que el Vendedor la registró; su detalle trae «Revisión» `Aceptado por` y el nombre del Administrador.

**Negativos:**

- Repite con otra transferencia y recházala con motivo → nunca aparece en los movimientos.

### QA-CAJ-05 — El reporte por día separa las formas de pago

| Campo        | Valor                                                                    |
| ------------ | ------------------------------------------------------------------------ |
| Prioridad    | alta                                                                     |
| Cubre        | [CAJ-RN-06](../../funciones/caja-gastos-cobros.md#reglas) · CA-13 · CA-8 |
| Rol          | Administrador (Salón Jardín Demo)                                        |
| Dispositivo  | Ambos                                                                    |
| Automatizado | no                                                                       |

**Precondición:** hoy, en «Salón Jardín Demo», un abono en efectivo de `2000`, una transferencia aceptada de `3000` y un gasto en efectivo de `500`.

**Pasos:**

1. En «Cobros», abre la pestaña «Por día» y elige hoy.

**Resultado esperado:** la tabla tiene una fila por forma de pago. Efectivo: entró `$2,000.00`, salió `$500.00`, neto `$1,500.00`. Transferencia: entró `$3,000.00`, salió `$0.00`, neto `$3,000.00`. Depósito u otro: todo en cero. Debajo están los tres movimientos del día. El neto en efectivo se presenta como lo que debería haber en caja.

**Negativos:**

- Elige un día sin movimientos → mensaje de vacío, sin una tabla de ceros engañosa.

### QA-CAJ-06 — Registrar un gasto del salón

| Campo        | Valor                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                  |
| Cubre        | [CAJ-RN-04](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-13](../../funciones/caja-gastos-cobros.md#reglas) |
| Rol          | Administrador (Salón Jardín Demo)                                                                                     |
| Dispositivo  | Ambos                                                                                                                 |
| Automatizado | sí (`tests/e2e/v6b-caja-comisiones.spec.ts`)                                                                          |

**Precondición:** el plan es Max (incluye gastos).

**Pasos:**

1. En «Cobros», toca «Registrar gasto».
2. Escribe importe `850`, categoría «Mantenimiento», método «Efectivo», concepto `Reparación del aire acondicionado`, proveedor `Clima Norte` y «Nota» `Pagado al técnico`. El destino es «Salón Jardín Demo». Deja la fecha de hoy.
3. Toca «Guardar gasto».

**Resultado esperado:** Paso 2: como Administrador, el destino solo ofrece sus salones; no aparece «General». Paso 3: mientras se guarda, el botón no se puede volver a tocar. El gasto aparece en Movimientos como salida de `$850.00`, «Gasto · Mantenimiento», con el concepto. El neto del mes baja `$850.00`. Al abrir el gasto, el detalle trae «Nota» `Pagado al técnico`.

**Negativos:**

- Deja el concepto vacío → no se guarda y el campo dice que es obligatorio.
- Intenta elegir una fecha de mañana → no se permite.

### QA-CAJ-07 — Registrar un gasto de un evento desde su detalle

| Campo        | Valor                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                              |
| Cubre        | [CAJ-RN-04](../../funciones/caja-gastos-cobros.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 7) |
| Rol          | Administrador (Salón Jardín Demo)                                                                                                                                 |
| Dispositivo  | Ambos                                                                                                                                                             |
| Automatizado | no                                                                                                                                                                |

**Precondición:** un evento Confirmado.

**Pasos:**

1. Abre el evento, pestaña «Pagos», sección de gastos del evento, y toca «Registrar gasto».
2. Escribe importe `2500`, categoría «Proveedores del evento», «Efectivo», concepto `DJ de la boda` y «Nota» `Anticipo pagado`.
3. Guarda y vuelve a «Cobros» → «Movimientos».

**Resultado esperado:** Paso 1: el formulario ya trae el evento y su salón; no se puede cambiar el salón. Paso 3: el gasto aparece en la sección del evento, con su nota `Anticipo pagado` y el botón «Anular gasto», y en Movimientos, con enlace al evento.

**Negativos:**

- En un evento en Borrador o Cotizado, la sección de gastos no permite registrar y lo explica.
- Como Vendedor, abre el mismo evento → no ve la sección de gastos.

### QA-CAJ-08 — Los gastos generales son solo del Propietario

| Campo        | Valor                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                                     |
| Cubre        | [CAJ-RN-04](../../funciones/caja-gastos-cobros.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 5) · CA-1 |
| Rol          | Propietario y Administrador (Salón Jardín Demo)                                                                                                                          |
| Dispositivo  | Ambos                                                                                                                                                                    |
| Automatizado | no                                                                                                                                                                       |

**Pasos:**

1. Como Propietario, registra en «Cobros» un gasto con destino «General»: `1200`, «Publicidad», «Transferencia», concepto `Anuncios del mes`.
2. Mira los movimientos y los totales con el selector en «Todos».
3. Como Administrador, abre «Cobros» → «Movimientos» del mismo mes.

**Resultado esperado:** Paso 2: el Propietario ve el gasto general y los totales lo incluyen. Paso 3: el Administrador no ve ese gasto en la lista y sus totales no lo incluyen. Tampoco ve los pagos de comisión.

**Negativos:**

- Un gasto del segundo salón (no asignado al Administrador) tampoco le aparece.

### QA-CAJ-09 — Un gasto no se edita: se anula con motivo

| Campo        | Valor                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                  |
| Cubre        | [CAJ-RN-05](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-02](../../funciones/caja-gastos-cobros.md#reglas) |
| Rol          | Administrador (Salón Jardín Demo)                                                                                     |
| Dispositivo  | Ambos                                                                                                                 |
| Automatizado | no                                                                                                                    |

**Precondición:** el gasto de QA-CAJ-06.

**Pasos:**

1. En «Movimientos», abre el gasto.
2. Busca cómo cambiar el importe.
3. Anula el gasto con el motivo `Importe equivocado`.
4. Registra otro gasto desde el detalle de un evento (QA-CAJ-07) y, en la sección de gastos del evento, toca «Anular gasto», escribe el motivo y toca «Confirmar anulación».

**Resultado esperado:** Paso 2: no hay opción para editar ni borrar, solo para anular. Paso 3: el gasto original sigue en la lista, marcado como anulado, y aparece una entrada nueva «Anulación de gasto» de `$850.00` con la fecha de hoy. El neto vuelve a como estaba antes del gasto. Paso 4: el gasto del evento queda marcado como anulado, sin el botón «Anular gasto», y en Movimientos aparece su anulación.

**Negativos:**

- Intenta anular sin motivo → no se permite.
- Un gasto ya anulado no ofrece «Anular» otra vez.

### QA-CAJ-10 — El Vendedor no entra a Cobros

| Campo        | Valor                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                         |
| Cubre        | [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 5) · CA-1 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                 |
| Dispositivo  | Ambos                                                                                                        |
| Automatizado | no                                                                                                           |

**Pasos:**

1. Mira el menú.
2. Escribe a mano la dirección `/cobros` en el navegador.

**Resultado esperado:** Paso 1: «Cobros» aparece apagado o no aparece. Paso 2: una página de acceso no permitido o no encontrada; no se ven movimientos ni totales.

### QA-CAJ-11 — En Plus, Cobros no tiene gastos

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                           |
| Cubre        | [CAJ-RN-14](../../funciones/caja-gastos-cobros.md#reglas) · [CFG-RN-21](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                      |
| Dispositivo  | Escritorio ≥1280                                                                                                 |
| Automatizado | parcial: `tests/db/plan-gates.test.ts`                                                                           |

**Precondición:** en Max, al menos un gasto registrado en el mes. Quien opera reinició con `PLAN=plus`, `MAX_VENUES=3` y `MAX_USERS=8`.

**Pasos:**

1. Abre «Cobros».
2. Abre un evento Confirmado, pestaña «Pagos».
3. Quien opera vuelve a Max y abre «Cobros».

**Resultado esperado:** Paso 1: Cobros abre y no está el botón «Registrar gasto» ni el filtro de gastos. Paso 2: no aparece la sección de gastos del evento. Paso 3: el gasto que ya estaba vuelve a verse. Registrar un gasto en Plus se rechaza con «Tu plan no incluye gastos».

### QA-CAJ-12 — Inicio muestra las cifras del mes y los pendientes nuevos

| Campo        | Valor                                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                           |
| Cubre        | [REP-RN-04](../../funciones/panel-y-reportes.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 16) |
| Rol          | Administrador (Salón Jardín Demo) y Vendedor (Salón Jardín Demo)                                                                                                 |
| Dispositivo  | Ambos                                                                                                                                                            |
| Automatizado | no                                                                                                                                                               |

**Precondición:** los movimientos de QA-CAJ-05, un evento con comisión por encima de lo contratado y un mensaje de WhatsApp en estado incierto.

**Pasos:**

1. Como Administrador, abre «Inicio».
2. Toca el pendiente de mensajes inciertos.
3. Como Vendedor, abre «Inicio».

**Resultado esperado:** Paso 1: las tarjetas «Cobros del mes» y «Flujo neto del mes» coinciden con los totales de «Cobros» → «Movimientos» para el mismo salón; la lista de pendientes trae «Eventos con comisión sobre la base (1)» y «Mensajes inciertos (1)». Paso 2: lleva a «Mensajes» ya filtrado. Paso 3: el Vendedor no ve esas tarjetas ni esos pendientes.
