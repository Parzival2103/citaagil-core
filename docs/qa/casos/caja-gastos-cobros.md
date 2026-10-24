# Casos de QA: caja, gastos y cobros

> Estado: Planeado (V6b: movimientos, reporte por día y gastos) · Revisado: 2026-10-24 contra `3330586` · Fuente: spec §4.2, §4.3, §7.2 (Cobros, Inicio), §8.5, D-18, D-24, CA-1, CA-8, CA-13, CA-18; catálogo de [caja, gastos y cobros](../../funciones/caja-gastos-cobros.md); [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md)

**No ejecutar todavía.** Estos casos describen lo aprobado para V6b, que aún no está programado. Cuentan qué debe pasar en lenguaje llano. Los textos exactos de botones y mensajes se fijan al implementar y se ajustan aquí antes de la primera ejecución. La cola «Por revisar» (V6a) ya está disponible y sus casos están en [Pagos y saldo](pagos-y-saldo.md).

Datos comunes: los de [Preparación](../preparacion.md), con «Ana Ejemplo», «Salón Jardín Demo» (asignado al Administrador y al Vendedor de prueba) y un segundo salón que el Administrador no tiene asignado. Salvo que el caso diga otra cosa, el evento es de «Ana Ejemplo» en «Salón Jardín Demo», con contratado `$15,000.00`. «El mes» es el mes en curso.

Lo que no se prueba a mano (lo cubren las pruebas automáticas): que la suma de los movimientos sea exactamente la fórmula del spec, la repetición del mismo envío con la misma clave y dos personas registrando a la vez.

### QA-CAJ-01 — Cada abono aparece una sola vez en los movimientos

| Campo        | Valor                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                    |
| Cubre        | [CAJ-RN-01](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-13](../../funciones/caja-gastos-cobros.md#reglas) · CA-13 |
| Rol          | Administrador (Salón Jardín Demo)                                                                                       |
| Dispositivo  | Ambos                                                                                                                   |
| Automatizado | no (Planeado)                                                                                                           |

**Precondición:** un evento Apartado sin abonos y el módulo Documentos encendido.

**Pasos:**

1. Registra en el evento un abono en efectivo de `4500` que alcance el anticipo. El evento queda Confirmado y se emiten recibo y contrato.
2. Entra a «Cobros», pestaña «Movimientos», en el mes actual.

**Resultado esperado:** el abono aparece una sola vez, como entrada (con el signo + escrito, no solo en color), con el cliente, «Efectivo» y `$4,500.00`. Ni el recibo, ni el contrato, ni la confirmación agregan otra fila. Los totales de arriba dicen Entradas `$4,500.00` y Neto `$4,500.00`.

**Negativos:**

- Abre otra vez el evento y emite un estado de cuenta → en Movimientos sigue habiendo una sola fila de ese abono.

### QA-CAJ-02 — Anular en otro mes no cambia el mes anterior

| Campo        | Valor                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                    |
| Cubre        | [CAJ-RN-02](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-03](../../funciones/caja-gastos-cobros.md#reglas) · CA-18 |
| Rol          | Administrador (Salón Jardín Demo)                                                                                       |
| Dispositivo  | Escritorio ≥1280                                                                                                        |
| Automatizado | no (Planeado)                                                                                                           |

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

| Campo        | Valor                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                   |
| Cubre        | [CAJ-RN-03](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-12](../../funciones/caja-gastos-cobros.md#reglas) · CA-18 |
| Rol          | Administrador (Salón Jardín Demo)                                                        |
| Dispositivo  | Ambos                                                                                    |
| Automatizado | no (Planeado)                                                                            |

**Precondición:** un evento Confirmado.

**Pasos:**

1. Registra un abono en efectivo de `1000` con fecha efectiva de hace 5 días.
2. En «Cobros» → «Movimientos», busca el abono.

**Resultado esperado:** aparece agrupado en el día de hace 5 días, no en el de hoy, y la fila dice que se capturó hoy (por ejemplo «Capturado el <fecha de hoy>»). El detalle de la fila repite las dos fechas.

**Negativos:**

- Un abono capturado el mismo día de su fecha efectiva no muestra la leyenda de captura.

### QA-CAJ-04 — Una transferencia en revisión no está en la caja; aceptada, entra el día en que se registró

| Campo        | Valor                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                      |
| Cubre        | [CAJ-RN-08](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-02](../../funciones/caja-gastos-cobros.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 3) |
| Rol          | Vendedor (Salón Jardín Demo) y Administrador (Salón Jardín Demo)                                                                                                          |
| Dispositivo  | Ambos                                                                                                                                                                     |
| Automatizado | no (Planeado)                                                                                                                                                             |

**Precondición:** un evento Apartado.

**Pasos:**

1. Como Vendedor, registra una transferencia de `3000` con una foto de comprobante.
2. Como Administrador, abre «Cobros» → «Movimientos».
3. En «Por revisar», acepta la transferencia.
4. Vuelve a «Movimientos».

**Resultado esperado:** Paso 2: la transferencia no aparece en los movimientos ni en los totales. Paso 4: aparece como entrada de `$3,000.00`, «Transferencia», en el día en que el Vendedor la registró.

**Negativos:**

- Repite con otra transferencia y recházala con motivo → nunca aparece en los movimientos.

### QA-CAJ-05 — El reporte por día separa las formas de pago

| Campo        | Valor                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                    |
| Cubre        | [CAJ-RN-06](../../funciones/caja-gastos-cobros.md#reglas) · CA-13 · CA-8                                                |
| Rol          | Administrador (Salón Jardín Demo)                                                                                       |
| Dispositivo  | Ambos                                                                                                                   |
| Automatizado | no (Planeado)                                                                                                           |

**Precondición:** hoy, en «Salón Jardín Demo», un abono en efectivo de `2000`, una transferencia aceptada de `3000` y un gasto en efectivo de `500`.

**Pasos:**

1. En «Cobros», abre la pestaña «Por día» y elige hoy.

**Resultado esperado:** la tabla tiene una fila por forma de pago. Efectivo: entró `$2,000.00`, salió `$500.00`, neto `$1,500.00`. Transferencia: entró `$3,000.00`, salió `$0.00`, neto `$3,000.00`. Depósito u otro: todo en cero. Debajo están los tres movimientos del día. El neto en efectivo se presenta como lo que debería haber en caja.

**Negativos:**

- Elige un día sin movimientos → mensaje de vacío, sin una tabla de ceros engañosa.

### QA-CAJ-06 — Registrar un gasto del salón

| Campo        | Valor                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                     |
| Cubre        | [CAJ-RN-04](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-13](../../funciones/caja-gastos-cobros.md#reglas) |
| Rol          | Administrador (Salón Jardín Demo)                                                        |
| Dispositivo  | Ambos                                                                                    |
| Automatizado | no (Planeado)                                                                            |

**Precondición:** el módulo Gastos encendido.

**Pasos:**

1. En «Cobros», toca «Registrar gasto».
2. Escribe importe `850`, categoría «Mantenimiento», forma de pago «Efectivo», concepto `Reparación del aire acondicionado`, proveedor `Clima Norte`. El destino es «Salón Jardín Demo». Deja la fecha de hoy.
3. Guarda.

**Resultado esperado:** Paso 2: como Administrador, el destino solo ofrece sus salones; no aparece «General». Paso 3: mientras se guarda, el botón no se puede volver a tocar. El gasto aparece en Movimientos como salida de `$850.00`, «Gasto · Mantenimiento», con el concepto. El neto del mes baja `$850.00`.

**Negativos:**

- Deja el concepto vacío → no se guarda y el campo dice que es obligatorio.
- Intenta elegir una fecha de mañana → no se permite.

### QA-CAJ-07 — Registrar un gasto de un evento desde su detalle

| Campo        | Valor                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                        |
| Cubre        | [CAJ-RN-04](../../funciones/caja-gastos-cobros.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 7) |
| Rol          | Administrador (Salón Jardín Demo)                                                                                                                           |
| Dispositivo  | Ambos                                                                                                                                                       |
| Automatizado | no (Planeado)                                                                                                                                               |

**Precondición:** un evento Confirmado.

**Pasos:**

1. Abre el evento, pestaña «Pagos», sección de gastos del evento, y toca «Registrar gasto».
2. Escribe importe `2500`, categoría «Proveedores del evento», «Efectivo», concepto `DJ de la boda`.
3. Guarda y vuelve a «Cobros» → «Movimientos».

**Resultado esperado:** Paso 1: el formulario ya trae el evento y su salón; no se puede cambiar el salón. Paso 3: el gasto aparece en la sección del evento y en Movimientos, con enlace al evento.

**Negativos:**

- En un evento en Borrador o Cotizado, la sección de gastos no permite registrar y lo explica.
- Como Vendedor, abre el mismo evento → no ve la sección de gastos.

### QA-CAJ-08 — Los gastos generales son solo del Propietario

| Campo        | Valor                                                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                  |
| Cubre        | [CAJ-RN-04](../../funciones/caja-gastos-cobros.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 5) · CA-1 |
| Rol          | Propietario y Administrador (Salón Jardín Demo)                                                                                                                       |
| Dispositivo  | Ambos                                                                                                                                                                 |
| Automatizado | no (Planeado)                                                                                                                                                         |

**Pasos:**

1. Como Propietario, registra en «Cobros» un gasto con destino «General»: `1200`, «Publicidad», «Transferencia», concepto `Anuncios del mes`.
2. Mira los movimientos y los totales con el selector en «Todos».
3. Como Administrador, abre «Cobros» → «Movimientos» del mismo mes.

**Resultado esperado:** Paso 2: el Propietario ve el gasto general y los totales lo incluyen. Paso 3: el Administrador no ve ese gasto en la lista y sus totales no lo incluyen. Tampoco ve los pagos de comisión.

**Negativos:**

- Un gasto del segundo salón (no asignado al Administrador) tampoco le aparece.

### QA-CAJ-09 — Un gasto no se edita: se anula con motivo

| Campo        | Valor                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                     |
| Cubre        | [CAJ-RN-05](../../funciones/caja-gastos-cobros.md#reglas) · [CAJ-RN-02](../../funciones/caja-gastos-cobros.md#reglas) |
| Rol          | Administrador (Salón Jardín Demo)                                                        |
| Dispositivo  | Ambos                                                                                    |
| Automatizado | no (Planeado)                                                                            |

**Precondición:** el gasto de QA-CAJ-06.

**Pasos:**

1. En «Movimientos», abre el gasto.
2. Busca cómo cambiar el importe.
3. Anula el gasto con el motivo `Importe equivocado`.

**Resultado esperado:** Paso 2: no hay opción para editar ni borrar, solo para anular. Paso 3: el gasto original sigue en la lista, marcado como anulado, y aparece una entrada nueva «Anulación de gasto» de `$850.00` con la fecha de hoy. El neto vuelve a como estaba antes del gasto.

**Negativos:**

- Intenta anular sin motivo → no se permite.
- Un gasto ya anulado no ofrece «Anular» otra vez.

### QA-CAJ-10 — El Vendedor no entra a Cobros

| Campo        | Valor                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                        |
| Cubre        | [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 5) · CA-1                                                |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                |
| Dispositivo  | Ambos                                                                                                                                                       |
| Automatizado | no (Planeado)                                                                                                                                               |

**Pasos:**

1. Mira el menú.
2. Escribe a mano la dirección `/cobros` en el navegador.

**Resultado esperado:** Paso 1: «Cobros» aparece apagado o no aparece. Paso 2: una página de acceso no permitido o no encontrada; no se ven movimientos ni totales.

### QA-CAJ-11 — Con el módulo Gastos apagado, los gastos ya registrados siguen en la caja

| Campo        | Valor                                                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                 |
| Cubre        | [CAJ-RN-14](../../funciones/caja-gastos-cobros.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 15) |
| Rol          | Propietario                                                                                                                                                            |
| Dispositivo  | Escritorio ≥1280                                                                                                                                                       |
| Automatizado | no (Planeado)                                                                                                                                                          |

**Precondición:** al menos un gasto registrado en el mes.

**Pasos:**

1. En «Configuración» → «Apariencia», apaga el módulo «Gastos» y guarda.
2. Abre «Cobros» → «Movimientos».
3. Abre un evento Confirmado, pestaña «Pagos».

**Resultado esperado:** Paso 2: no está el botón «Registrar gasto» ni el filtro de gastos, pero el gasto ya registrado sigue en la lista y en los totales. Paso 3: no aparece la sección de gastos del evento.

### QA-CAJ-12 — Inicio muestra las cifras del mes y los pendientes nuevos

| Campo        | Valor                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                      |
| Cubre        | [REP-RN-04](../../funciones/panel-y-reportes.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 16) |
| Rol          | Administrador (Salón Jardín Demo) y Vendedor (Salón Jardín Demo)                                                                                            |
| Dispositivo  | Ambos                                                                                                                                                       |
| Automatizado | no (Planeado)                                                                                                                                               |

**Precondición:** los movimientos de QA-CAJ-05, un evento con comisión por encima de lo contratado y un mensaje de WhatsApp en estado incierto.

**Pasos:**

1. Como Administrador, abre «Inicio».
2. Toca el pendiente de mensajes inciertos.
3. Como Vendedor, abre «Inicio».

**Resultado esperado:** Paso 1: las tarjetas «Cobros del mes» y «Flujo neto del mes» coinciden con los totales de «Cobros» → «Movimientos» para el mismo salón; la lista de pendientes trae «Eventos con comisión sobre la base (1)» y «Mensajes inciertos (1)». Paso 2: lleva a «Mensajes» ya filtrado. Paso 3: el Vendedor no ve esas tarjetas ni esos pendientes.
