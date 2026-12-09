# Casos de QA: comisiones

> Estado: Disponible (V6b) · Revisado: 2026-12-07 contra `b1a97eb` · Fuente: spec §4.2, §4.3, §5.6, D-19, D-24, D-36, CA-1, CA-12, CA-16; catálogo de [comisiones](../../funciones/comisiones.md); [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md)

Datos comunes: los de [Preparación](../preparacion.md). «Vendedor Prueba» tiene 10 % de comisión por defecto **antes** de crear los eventos del caso (la tasa se congela al asignar al vendedor). Salvo que el caso diga otra cosa, el evento es de «Ana Ejemplo» en «Salón Jardín Demo», con contratado `$15,000.00` y vendedor «Vendedor Prueba». Un abono de `$4,500.00` deja una comisión de `$450.00`. Para los casos que pagan comisión, el evento tiene fecha de hoy y está Confirmado (COM-RN-17); si no, la comisión queda «Por liberar».

Lo que no se prueba a mano (lo cubren las pruebas automáticas): el escenario completo de CA-12 con dos vendedores y devoluciones, dos pagos de comisión del mismo vendedor al mismo tiempo (CA-16) y la repetición del mismo envío con la misma clave.

### QA-COM-01 — Un usuario nuevo nace con 10 % y el Propietario lo cambia

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                  |
| Cubre        | [COM-RN-15](../../funciones/comisiones.md#reglas) · [COM-RN-02](../../funciones/comisiones.md#reglas) |
| Rol          | Propietario                                                                                           |
| Dispositivo  | Ambos                                                                                                 |
| Automatizado | no                                                                                                    |

**Pasos:**

1. En «Configuración» → «Equipo», da de alta un vendedor nuevo sin tocar el porcentaje de comisión.
2. Abre su ficha.
3. Cambia su porcentaje a `8` y guarda.
4. Crea un evento con ese vendedor, registra un abono en efectivo de `4500` y abre «Comisiones».

**Resultado esperado:** Paso 2: el porcentaje dice 10 %. Paso 3: se guarda. Paso 4: la comisión de ese abono es `$360.00` (8 %).

**Negativos:**

- Escribe `150` como porcentaje → no se guarda; el máximo es 100 %.
- Cambiar el porcentaje no modifica la comisión de eventos que ese vendedor ya tenía.
- Como Administrador, en «Equipo» no hay campo de porcentaje (o no hay acceso a «Equipo»).

### QA-COM-02 — La vendedora ve sus comisiones

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                  |
| Cubre        | [COM-RN-14](../../funciones/comisiones.md#reglas) · [COM-RN-12](../../funciones/comisiones.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                          |
| Dispositivo  | Ambos                                                                                                 |
| Automatizado | no                                                                                                    |

**Precondición:** un evento con un abono en efectivo de `4500`.

**Pasos:**

1. En «Más», abre «Comisiones».

**Resultado esperado:** la pantalla se llama algo como «Mis comisiones». Muestra «Disponible» (`$450.00`) y «Por liberar» (`$0.00`), el evento con el asiento «Comisión generada» de `$450.00` y una sección de pagos recibidos vacía. No muestra a otros vendedores ni el botón «Pagar».

**Negativos:**

- Sin ningún asiento, la pantalla muestra un mensaje de vacío en lugar de una tabla en ceros.

### QA-COM-03 — Pagar parte del saldo de un vendedor

| Campo        | Valor                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                          |
| Cubre        | [COM-RN-13](../../funciones/comisiones.md#reglas) · [COM-RN-12](../../funciones/comisiones.md#reglas) · CA-12 |
| Rol          | Propietario                                                                                                   |
| Dispositivo  | Ambos                                                                                                         |
| Automatizado | sí (`tests/e2e/v6b-caja-comisiones.spec.ts`)                                                                  |

**Precondición:** el saldo de «Vendedor Prueba» es `$450.00`.

**Pasos:**

1. En «Más» → «Comisiones», abre a «Vendedor Prueba».
2. Toca «Pagar». Mira el importe propuesto.
3. Cambia el importe a `300`, elige «Efectivo», deja la fecha de hoy y toca «Registrar pago».
4. Abre «Cobros» → «Movimientos».

**Resultado esperado:** Paso 1: la lista muestra a cada vendedor con su saldo. Paso 2: el importe propuesto es lo disponible, `$450.00`. Paso 3: mientras se guarda, el botón no se puede volver a tocar; el saldo queda en `$150.00` y el pago aparece en la lista de pagos y en los asientos como «Pago». Paso 4: hay una salida «Pago de comisión · Vendedor Prueba» de `$300.00`. Como Vendedor, «Mis comisiones» muestra el pago recibido y lo disponible, `$150.00`.

**Negativos:**

- Como Administrador, no aparece el botón «Pagar».

### QA-COM-04 — No se puede pagar más que el saldo

| Campo        | Valor                                                     |
| ------------ | --------------------------------------------------------- |
| Prioridad    | alta                                                      |
| Cubre        | [COM-RN-13](../../funciones/comisiones.md#reglas) · CA-12 |
| Rol          | Propietario                                               |
| Dispositivo  | Ambos                                                     |
| Automatizado | no                                                        |

**Precondición:** el saldo de «Vendedor Prueba» es `$150.00`.

**Pasos:**

1. Toca «Pagar» y escribe `200`.
2. Confirma.

**Resultado esperado:** no se guarda; un mensaje en lenguaje llano dice que el importe pasa de lo disponible. El saldo sigue en `$150.00` y no aparece ningún movimiento nuevo en la caja.

**Negativos:**

- Con disponible `$0.00` no aparece el botón «Pagar».
- Escribe `0` → no se guarda.
- Una fecha de mañana no se permite.

### QA-COM-05 — Anular un pago de comisión devuelve el saldo

| Campo        | Valor                                                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                      |
| Cubre        | [COM-RN-13](../../funciones/comisiones.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 9) |
| Rol          | Propietario                                                                                                                                               |
| Dispositivo  | Ambos                                                                                                                                                     |
| Automatizado | no                                                                                                                                                        |

**Precondición:** el pago de `$300.00` de QA-COM-03.

**Pasos:**

1. En el detalle de «Vendedor Prueba», toca «Anular» en ese pago.
2. Confirma sin motivo.
3. Escribe el motivo `Se pagó a otra persona` y confirma.
4. Abre «Cobros» → «Movimientos».

**Resultado esperado:** Paso 2: no se permite sin motivo. Paso 3: el pago queda marcado como anulado (sigue a la vista) y el saldo sube `$300.00`. Paso 4: el pago original sigue como salida y hay una entrada «Anulación de pago de comisión» de `$300.00` con la fecha de hoy.

**Negativos:**

- Un pago ya anulado no ofrece «Anular» otra vez.

### QA-COM-06 — Ajustar la comisión de un evento con motivo

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                  |
| Cubre        | [COM-RN-11](../../funciones/comisiones.md#reglas) · [COM-RN-09](../../funciones/comisiones.md#reglas) |
| Rol          | Administrador (Salón Jardín Demo)                                                                     |
| Dispositivo  | Ambos                                                                                                 |
| Automatizado | no                                                                                                    |

**Precondición:** un evento Confirmado con un abono de `4500` (comisión `$450.00`) al que luego se le quitó precio, de modo que muestra el aviso de comisión sobre la base.

**Pasos:**

1. Abre el evento, pestaña «Acciones», y toca «Ajustar comisión».
2. Mira a quién se puede elegir como beneficiario.
3. Elige «Vendedor Prueba», escribe `-100` y el motivo `Descuento posterior al cobro`, y confirma.
4. Abre «Más» → «Comisiones» → «Vendedor Prueba».

**Resultado esperado:** Paso 2: aparecen el vendedor actual y quien ya tiene comisión en ese evento. Paso 3: se guarda. Paso 4: el evento muestra un asiento «Ajuste manual» de `−$100.00` con el motivo, y el saldo bajó `$100.00`.

**Negativos:**

- Importe `0` o motivo vacío → no se guarda.
- Como Vendedor, la pestaña «Acciones» no ofrece «Ajustar comisión».
- Como Administrador, un evento del segundo salón (no asignado) no se puede abrir.

### QA-COM-07 — El Administrador ve lo generado en sus salones, no los saldos

| Campo        | Valor                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                              |
| Cubre        | [COM-RN-14](../../funciones/comisiones.md#reglas) · [alcance de V6b](../../superpowers/plans/2026-10-24-v6b-caja-gastos-comisiones-scope.md) (decisión 13) · CA-1 |
| Rol          | Administrador (Salón Jardín Demo)                                                                                                                                 |
| Dispositivo  | Ambos                                                                                                                                                             |
| Automatizado | no                                                                                                                                                                |

**Precondición:** «Vendedor Prueba» tiene comisión en «Salón Jardín Demo» y también en el segundo salón (preparado por el Propietario).

**Pasos:**

1. En «Más» → «Comisiones», mira la lista.
2. Abre a «Vendedor Prueba».

**Resultado esperado:** Paso 1: por cada vendedor ve la comisión generada este mes solo en «Salón Jardín Demo»; no ve un saldo total. Paso 2: solo ve los asientos de eventos de su salón; no ve los pagos de comisión ni el botón «Pagar».

**Negativos:**

- Ningún número de la pantalla incluye lo del segundo salón.

### QA-COM-08 — Anular un abono ya pagado deja el saldo en negativo

| Campo        | Valor                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                            |
| Cubre        | [COM-RN-12](../../funciones/comisiones.md#reglas) · [COM-RN-13](../../funciones/comisiones.md#reglas) · [COM-RN-05](../../funciones/comisiones.md#reglas) · CA-12 |
| Rol          | Propietario                                                                                                                                                       |
| Dispositivo  | Escritorio ≥1280                                                                                                                                                  |
| Automatizado | no                                                                                                                                                                |

**Precondición:** un evento con un abono de `4500`; el Propietario ya pagó los `$450.00` y el saldo está en `$0.00`.

**Pasos:**

1. En el evento, anula el abono con motivo.
2. Abre «Comisiones» → «Vendedor Prueba».

**Resultado esperado:** aparece un asiento «Anulación» de `−$450.00` y el saldo queda en `−$450.00`, visible como negativo con texto, no solo con color. El pago de `$450.00` sigue en la lista, sin cambios.

**Negativos:**

- Con disponible negativo no aparece el botón «Pagar».

### QA-COM-09 — Fuera de Max no hay pantalla, y el asiento se escribe igual

| Campo        | Valor                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                                       |
| Cubre        | [COM-RN-01](../../funciones/comisiones.md#reglas) · [COM-RN-10](../../funciones/comisiones.md#reglas) · [PAG-RN-27](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Propietario                                                                                                                                                  |
| Dispositivo  | Escritorio ≥1280                                                                                                                                             |
| Automatizado | parcial: `tests/db/plan-gates.test.ts`                                                                                                                       |

**Precondición:** quien opera arrancó con `PLAN=plus`, `MAX_VENUES=3` y `MAX_USERS=8` (Starter vale igual para la pantalla). Un evento Confirmado de «Ana Ejemplo» con vendedor al 10 %.

**Pasos:**

1. Mira «Más» y la pestaña «Acciones» del evento.
2. Registra un abono en efectivo de `1000`.
3. Quien opera vuelve a Max (`PLAN=max`, `MAX_VENUES=5`, `MAX_USERS=20`), reinicia y abre Comisiones.

**Resultado esperado:** Paso 1: no aparece «Comisiones» en «Más» ni «Ajustar comisión» en el evento. Paso 3: el abono del paso 2 dejó su comisión de `$100.00`. El asiento se escribe en todos los planes.

**Negativos:**

- Mientras el plan no es Max, la dirección `/comisiones` escrita a mano no muestra la pantalla.

### QA-COM-10 — La comisión se libera el día del evento y un cancelado no se paga

| Campo        | Valor                                                     |
| ------------ | --------------------------------------------------------- |
| Prioridad    | alta                                                      |
| Cubre        | [COM-RN-17](../../funciones/comisiones.md#reglas) · CA-12 |
| Rol          | Propietario                                               |
| Dispositivo  | Ambos                                                     |
| Automatizado | no                                                        |

**Precondición:** un evento Confirmado con fecha de la próxima semana y un abono en efectivo de `4500`; sin otras comisiones.

**Pasos:**

1. En «Comisiones», mira a «Vendedor Prueba» y ábrelo.
2. En el evento, reprograma la fecha a hoy y vuelve a «Comisiones».
3. Crea otro evento igual para la próxima semana, cancélalo sin devolver el anticipo y vuelve a «Comisiones».

**Resultado esperado:** Paso 1: Disponible `$0.00`, Por liberar `$450.00`, el evento dice «Por liberar» y no hay botón «Pagar». Paso 2: Disponible `$450.00`, el evento dice «Disponible» y aparece «Pagar». Paso 3: las cifras no cambian; el evento cancelado dice «Cancelado · no se paga».

**Negativos:**

- Un evento Apartado con fecha de hoy sigue «Por liberar» hasta confirmarlo.
- En el evento cancelado, «Ajustar comisión» rechaza un importe positivo («aquí solo se puede restar») y acepta uno negativo.
