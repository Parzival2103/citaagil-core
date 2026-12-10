# Casos de QA: pagos y saldo

> Estado: Disponible (V3; comprobante y revisión: V6a) · Revisado: 2026-10-23 contra `a9a268f` · Fuente: spec §3.4, §3.6, §4.3, §5.6, §7.2; catálogo de [pagos y saldo](../../funciones/pagos-y-saldo.md) y de [comisiones](../../funciones/comisiones.md); manuales del [vendedor](../../manual/vendedor.md) y del [administrador](../../manual/administrador.md); [permisos](../permisos.md)

Casos para registrar un abono, apartar y abonar en un solo paso, ver el saldo, anular un abono, devolver dinero, anular una devolución y cobrar el cargo de un evento cancelado. Prepara el entorno con [Preparación](../preparacion.md), con el worker corriendo (`pnpm worker`) para que los recibos pasen de «Generando…» a «Descargar». Los recibos y los PDF se prueban a fondo en [Documentos](documentos.md); aquí solo se comprueba que el abono muestre su recibo.

Salvo que el caso diga otra cosa, los eventos son de «Ana Ejemplo» en «Salón Jardín Demo», a 30 días o más, y llevan una línea de «Importe libre» `Renta del salón` de `15000` que agregó el Propietario o el Administrador, porque el catálogo no tiene pantalla y el Vendedor no puede escribir una línea libre (H-12). Con esos valores el anticipo mínimo es el 20 %: `$3,000.00`. Las contraseñas y los correos los pones tú; no se anotan en ningún caso.

Los casos que dependen de un apartado vencido llevan «requiere esperar o datos preparados» (H-40): ver Preparación, apartado 4. Ese camino edita la base local a mano y no sirve en staging. Las carreras entre dos personas que mueven el dinero del mismo evento, el redondeo y la clave repetida con datos distintos no se reproducen a mano; los cubren las pruebas automáticas ([README](../README.md#cubierto-solo-por-pruebas-automáticas)). Tampoco se alcanzan desde la pantalla el aviso «La fecha efectiva no puede ser futura» (el selector de fecha no deja elegir un día de mañana) ni «Elige un método» (el método siempre viene con una opción elegida).

### QA-PAG-01 — Registrar un abono menor al anticipo: el evento sigue Apartado

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Cubre        | [PAG-RN-02](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-05](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-09](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-10](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-16](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-18](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-25](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-26](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Automatizado | sí: `tests/e2e/v3a-pagos.spec.ts` (abonos desde la pestaña Pagos)                                                                                                                                                                                                                                                                                                                                                                                     |

**Precondición:** un evento Apartado (todavía vigente) de «Ana Ejemplo» con la línea de `15000`, sin abonos. El plan incluye documentos (Plus o Max; la preparación local es Max) y el worker corre.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y toca la pestaña «Pagos».
2. Lee el texto de la lista y busca un campo de fecha en el formulario «Registrar abono».
3. Escribe «Importe» `1000`, elige «Método» «Efectivo», escribe «Referencia (opcional)» `SPEI 778` y «Nota (opcional)» `Primer abono`. No hay otro campo ni se pide comprobante (el efectivo no lo pide; con Transferencia sí, ver QA-PAG-24).
4. Lee la línea que está sobre el botón.
5. Toca «Registrar abono».
6. Mira la lista de abonos y la cabecera del evento.

**Resultado esperado:** Paso 2: la lista dice «Todavía no hay abonos.»; no hay campo de fecha y el formulario dice «Fecha efectiva: hoy.». Paso 3: el efectivo no pide comprobante ni espera una revisión; el abono cuenta al momento. Paso 4: «Saldo después de este abono: pendiente $14,000.00 · a favor $0.00» y no dice que el evento queda confirmado. Paso 5: mientras se envía, el botón dice «Registrando…» y no se puede volver a tocar; el abono aparece solo cuando el servidor responde y entonces un aviso al centro dice «Abono registrado» y se va solo. Paso 6: la lista trae la fecha de hoy, `$1,000.00`, «Efectivo · Vendedor Prueba · SPEI 778», la nota «Primer abono» y debajo «Recibo R-» con seis dígitos y «Generando…», que luego muestra «Descargar» y «Compartir». No dice «Registrado el», porque se capturó el mismo día. El formulario queda vacío. La cabecera trae «Contratado» `$15,000.00`, «Cobrado» `$1,000.00`, «Pendiente» `$14,000.00` y «Saldo a favor» `$0.00`. El evento sigue «Apartado», con «Apartado vence:». Debajo de las cifras dice «Liquidar antes del …» con una fecha 14 días antes del evento.

**Negativos:**

- Antes del paso 3, con el formulario vacío y sin tocar nada, la línea de saldo dice «Saldo después de este abono: pendiente $15,000.00 · a favor $0.00».

### QA-PAG-02 — Un abono que alcanza el anticipo confirma el evento solo

| Campo        | Valor                                                                                                                                                                                                                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                     |
| Cubre        | [PAG-RN-09](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-12](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-13](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-16](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-25](../../funciones/pagos-y-saldo.md#reglas) · CA-11 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                                             |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                                    |
| Automatizado | sí: `tests/e2e/v3a-pagos.spec.ts` (confirmación por anticipo)                                                                                                                                                                                                                            |

**Precondición:** el evento de QA-PAG-01, Apartado, con el abono de `1000`.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y la pestaña «Pagos».
2. Escribe «Importe» `1999.99` y lee la línea de saldo. No toques el botón.
3. Cambia el «Importe» a `3500` y lee otra vez.
4. Toca «Registrar abono».
5. Mira la cabecera y abre «Historial».

**Resultado esperado:** Paso 2: «Saldo después de este abono: pendiente $12,000.01 · a favor $0.00», sin la frase de confirmación (lo cobrado sumaría `$2,999.99`, un centavo menos que el anticipo de `$3,000.00`). Paso 3: «Saldo después de este abono: pendiente $10,500.00 · a favor $0.00» y, en negritas, «Con este abono el evento queda confirmado.»; el anticipo se compara contra todo lo cobrado (`$1,000.00` más `$3,500.00`), no solo contra este abono. Paso 4: la insignia pasa a «Confirmado» y desaparece «Apartado vence:». Paso 5: «Cobrado» `$4,500.00`, «Pendiente» `$10,500.00`. «Historial» trae, de arriba abajo, «Abono registrado» → «Confirmado por anticipo» → «Abono registrado» (el segundo abono confirma antes de quedar registrado en el historial). El contrato se emite solo si el interruptor de Empresa está encendido (ver [Documentos](documentos.md)).

**Negativos:**

- Un tercer abono sobre un evento que ya está Confirmado no vuelve a mostrar «Con este abono el evento queda confirmado.».

### QA-PAG-03 — Apartar y abonar en un solo paso

| Campo        | Valor                                                                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                            |
| Cubre        | [PAG-RN-03](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-05](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-12](../../funciones/pagos-y-saldo.md#reglas) · [CAL-RN-14](../../funciones/calendario-y-disponibilidad.md#reglas) · CA-11 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                    |
| Dispositivo  | Ambos                                                                                                                                                                                                                                           |
| Automatizado | sí: `tests/e2e/v3a-pagos.spec.ts` (Apartar y abonar el anticipo)                                                                                                                                                                                |

**Precondición:** un evento Cotizado de «Ana Ejemplo» con la línea de `15000`, a 30 días o más y con la fecha libre.

**Pasos:**

1. Como Vendedor Prueba, abre el evento, toca «Pagos» y el botón «Registrar abono»; en «Apartar la fecha» mira el botón.
2. Marca la casilla «Registrar abono ahora». Mira el cuadro «Abono» y el botón.
3. Escribe «Importe» `abc` y toca el botón.
4. Cambia el «Importe» a `4500`, elige «Método» «Efectivo» y «Referencia (opcional)» `SPEI 778`. Toca «Apartar y abonar».
5. Abre «Pagos».

**Resultado esperado:** Paso 1: el botón dice «Apartar». Paso 2: aparece el cuadro «Abono» con «Importe», «Método», «Referencia (opcional)» y «Nota (opcional)», sin campo de fecha («Fecha efectiva: hoy.»), y el botón pasa a «Apartar y abonar». Paso 3: «Importe inválido» y el evento sigue «Cotizado»: la fecha no queda apartada. Paso 4: mientras se envía, «Apartando…»; después el evento queda «Confirmado» de una vez, porque `$4,500.00` pasa del anticipo de `$3,000.00`. Paso 5: «Efectivo · Vendedor Prueba · SPEI 778» con `$4,500.00` y su recibo. Con Transferencia el abono quedaría «En revisión» y el evento seguiría Apartado (QA-PAG-24).

**Negativos:**

- Desmarca «Registrar abono ahora» → el cuadro «Abono» desaparece, el botón vuelve a «Apartar» y se aparta sin abono.
- «Extender y abonar» y «Re-apartar y abonar» no son del Vendedor: ver QA-PAG-16 y QA-PAG-17.

### QA-PAG-04 — El importe: formatos válidos y mensajes de error

| Campo        | Valor                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                    |
| Cubre        | [PAG-RN-07](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-09](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-10](../../funciones/pagos-y-saldo.md#reglas) · CA-9 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                              |
| Dispositivo  | Ambos                                                                                                                                                                     |
| Automatizado | parcial: `tests/unit/money.test.ts`, `tests/db/register-payment.test.ts` (los mensajes, no la pantalla)                                                                   |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000`, sin abonos.

**Pasos:**

1. Abre «Pagos». Escribe «Importe» `4,500.50` y lee la línea de saldo. No toques el botón.
2. Cambia a `$4500.5` y lee otra vez.
3. Escribe, uno por uno, `10.005`, `abc`, `-5` y `$1,000`, y mira lo que queda en el campo. No toques el botón.
4. Prueba, uno por uno, con «Registrar abono»: `.5`, `0`, `100000000000.01` y el campo vacío.
5. Con el «Método» «Efectivo» y la «Referencia (opcional)» llena, repite uno de los importes inválidos y mira qué se conserva.

**Resultado esperado:** Pasos 1 y 2: el campo se queda con `4500.50` y luego con `4500.5` (las comas y el signo `$` no se escriben) y la línea dice «Saldo después de este abono: pendiente $10,499.50 · a favor $0.00». Paso 3: el campo se queda con `10.00`, vacío, `5` y `1000`: las letras, el signo menos, las comas, el signo `$` y el tercer decimal no se escriben. Paso 4, en el mismo orden: «Importe inválido», «El importe debe ser mayor que cero», «Importe fuera de límite» y «Escribe el importe». En ningún caso se crea un abono. Paso 5: lo escrito se conserva y el motivo aparece en rojo sobre el botón, que vuelve a poder tocarse.

**Negativos:**

- El campo «Referencia (opcional)» no deja escribir más de 120 caracteres y «Nota (opcional)» más de 500: lo frena el navegador. Los avisos «La referencia no puede pasar de 120 caracteres» y «La nota no puede pasar de 500 caracteres» los cubren las pruebas automáticas.

### QA-PAG-05 — El Administrador registra un abono con fecha anterior

| Campo        | Valor                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                                             |
| Cubre        | [PAG-RN-08](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-05](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-25](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador; repetir con Propietario                                                                                                                             |
| Dispositivo  | Ambos                                                                                                                                                              |
| Automatizado | parcial: `tests/unit/movements.test.ts`, `tests/db/register-payment.test.ts` (la fecha, no la pantalla)                                                            |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000`, sin abonos.

**Pasos:**

1. Como Administrador Prueba, abre «Pagos».
2. Mira el campo «Fecha efectiva» y el texto de abajo.
3. Elige un día de hace tres días, escribe «Importe» `500` y toca «Registrar abono».
4. Registra otro abono de `500` sin llenar «Fecha efectiva».
5. Intenta elegir una fecha de mañana en «Fecha efectiva».

**Resultado esperado:** Paso 2: hay un campo de fecha «Fecha efectiva» y debajo «Déjala vacía si el abono es de hoy.»; no dice «Fecha efectiva: hoy.». Paso 3: el abono sale con la fecha de hace tres días y debajo «Registrado el» con la fecha de hoy, porque se capturó otro día. Paso 4: el abono sale con la fecha de hoy y sin «Registrado el». Paso 5: el selector no deja elegir un día posterior a hoy.

**Negativos:**

- El Vendedor no ve este campo: ver QA-PAG-13.

### QA-PAG-06 — Pagar de más deja saldo a favor y se devuelve con «Devolución parcial»

| Campo        | Valor                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                                             |
| Cubre        | [PAG-RN-15](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-16](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-21](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador                                                                                                                                                      |
| Dispositivo  | Escritorio                                                                                                                                                         |
| Automatizado | parcial: `tests/unit/balance.test.ts`                                                                                                                              |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000`, sin abonos.

**Pasos:**

1. Como Administrador Prueba, abre «Pagos» y registra `4500`.
2. Escribe «Importe» `11000` y lee la línea de saldo.
3. Toca «Registrar abono». Mira la cabecera.
4. Debajo del abono de `$11,000.00`, toca «Devolución parcial». Escribe «Importe a devolver» `500` y «Motivo de la devolución» `Devolución del saldo a favor`. Toca «Confirmar devolución».
5. Mira la cabecera.

**Resultado esperado:** Paso 1: el evento queda «Confirmado». Paso 2: «Saldo después de este abono: pendiente $0.00 · a favor $500.00». Paso 3: «Cobrado» `$15,500.00`, «Pendiente» `$0.00`, «Saldo a favor» `$500.00`; el abono se aceptó completo. Paso 4: el formulario dice «Disponible para devolver: $11,000.00». Paso 5: «Cobrado» `$15,000.00`, «Pendiente» `$0.00`, «Saldo a favor» `$0.00`. Un saldo a favor no se devuelve solo: hizo falta este paso.

### QA-PAG-07 — Los avisos «Liquidar antes del…» y «Liquidación vencida»

| Campo        | Valor                                                |
| ------------ | ---------------------------------------------------- |
| Prioridad    | normal                                               |
| Cubre        | [PAG-RN-18](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador                                        |
| Dispositivo  | Ambos                                                |
| Automatizado | parcial: `tests/unit/balance.test.ts`                |

**Precondición:** dos eventos Apartados de «Ana Ejemplo» con la línea de `15000`: uno a 30 días o más y otro a tres días de hoy (sin abonos). Ninguna pantalla impide apartar una fecha cercana.

**Pasos:**

1. Abre el evento a 30 días y lee la cabecera.
2. Abre el evento a tres días y lee la cabecera.
3. En el primero, registra un abono de `15000` en «Pagos» y vuelve a leer la cabecera.

**Resultado esperado:** Paso 1: debajo de las cifras, «Liquidar antes del» y una fecha larga 14 días antes del evento. Paso 2: en negritas y color de alerta, «Liquidación vencida: era antes del» y una fecha 14 días antes del evento (ya pasada). Es solo un aviso: los abonos se siguen registrando. Paso 3: «Pendiente» `$0.00` y el aviso desaparece.

### QA-PAG-08 — Anular un abono

| Campo        | Valor                                                                                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                          |
| Cubre        | [PAG-RN-14](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-19](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-20](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-25](../../funciones/pagos-y-saldo.md#reglas) · [DCM-RN-04](../../funciones/documentos.md#reglas) |
| Rol          | Administrador; repetir con Propietario                                                                                                                                                                                                                                        |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                         |
| Automatizado | sí: `tests/e2e/v3a-pagos.spec.ts` (anular un abono), `tests/db/reverse-payment.test.ts`                                                                                                                                                                                       |

**Precondición:** el evento de QA-PAG-02, Confirmado, con los abonos de `1000` y `3500` y su contrato.

**Pasos:**

1. Como Administrador Prueba, abre «Pagos».
2. Debajo del abono de `$3,500.00`, toca «Anular abono». Lee el resumen.
3. Toca «No anular».
4. Vuelve a tocar «Anular abono», escribe «Motivo de la anulación» `Se capturó por error` y toca «Confirmar anulación».
5. Mira la lista, la cabecera y el recibo del abono anulado.

**Resultado esperado:** Paso 2: se abre una ventana al centro de la pantalla, con el fondo atenuado, con «Anular abono de $3,500.00» y «El abono queda en la lista como anulado y el cobrado baja $3,500.00. El estado del evento no cambia.». Paso 3: la ventana se cierra y no pasa nada. Paso 4: mientras se envía, «Anulando…»; cuando el servidor confirma, un aviso al centro dice «Abono anulado» y se va solo. Paso 5: el abono sigue en la lista con el importe tachado y «Anulado el» con la fecha de hoy y «Motivo: Se capturó por error»; ya no tiene botón «Anular abono». «Cobrado» baja a `$1,000.00` y «Pendiente» sube a `$14,000.00`. El evento sigue «Confirmado» y la cabecera avisa, en negritas, «Confirmado sin anticipo completo: faltan $2,000.00 para el anticipo mínimo.»: el sistema no lo regresa a Apartado, lo decide una persona. El recibo no desaparece: dice «Recibo de pago anulado el» con la fecha y su folio, y sigue con «Descargar».

**Negativos:**

- El «Motivo de la anulación» no deja enviarse con menos de 3 caracteres: lo frena el navegador. «Este abono ya está anulado» lo cubren las pruebas automáticas, porque el botón desaparece.
- El Vendedor no ve el botón: ver QA-PAG-13.

### QA-PAG-09 — Devolver dinero de un abono

| Campo        | Valor                                                                                                                                                                                                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                             |
| Cubre        | [PAG-RN-14](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-16](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-19](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-21](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-25](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador; repetir con Propietario                                                                                                                                                                                                                                           |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                            |
| Automatizado | sí: `tests/e2e/v3b-devoluciones.spec.ts` (devolver parte de un abono)                                                                                                                                                                                                            |

**Precondición:** un evento Confirmado de «Ana Ejemplo» con la línea de `15000` y un solo abono de `4500` (hecho con «Apartar y abonar», QA-PAG-03).

**Pasos:**

1. Como Administrador Prueba, abre «Pagos».
2. Debajo del abono, toca «Devolución parcial». Lee el texto. En el teléfono se abre como una hoja desde abajo; en la computadora, como una ventana flotante junto al botón, que no se sale de la pantalla.
3. Escribe «Importe a devolver» `4500.01`, deja el «Método de la devolución» en «Efectivo», escribe «Motivo de la devolución» `Quitó la mesa de dulces` y toca «Confirmar devolución».
4. Escribe `10.005` en el importe y mira el campo.
5. Cambia el importe a `1000`, elige la «Fecha efectiva de la devolución» de hace un día y toca «Confirmar devolución».
6. Mira la lista, la cabecera y el botón «Devolución parcial».

**Resultado esperado:** Paso 2: aparece «Devolver dinero de este abono» con «Disponible para devolver: $4,500.00. El cobrado baja lo que devuelvas; el estado del evento no cambia.» y los campos «Importe a devolver», «Método de la devolución», «Fecha efectiva de la devolución» («Déjala vacía si la devolución es de hoy.») y «Motivo de la devolución». Paso 3: «La devolución no puede pasar del disponible del abono ($4,500.00)». Paso 4: el campo se queda con `10.00`: el tercer decimal no se escribe. Paso 5: mientras se envía, «Devolviendo…». Paso 6: debajo del abono, «Devuelto» con la fecha elegida, `$1,000.00` y «Quitó la mesa de dulces». El abono sigue vigente, con su importe `$4,500.00` sin tachar. «Cobrado» `$3,500.00` y «Pendiente» `$11,500.00`. El evento sigue «Confirmado», sin aviso de anticipo incompleto: `$3,500.00` todavía alcanza el anticipo de `$3,000.00`. El formulario de una nueva devolución dice «Disponible para devolver: $3,500.00».

**Negativos:**

- Una nueva devolución de `3500.01` → «La devolución no puede pasar del disponible del abono ($3,500.00)».
- El Vendedor no ve «Devolución parcial»: ver QA-PAG-13.

### QA-PAG-10 — Un abono con devolución vigente no se anula

| Campo        | Valor                                                                                |
| ------------ | ------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                 |
| Cubre        | [PAG-RN-22](../../funciones/pagos-y-saldo.md#reglas)                                 |
| Rol          | Administrador                                                                        |
| Dispositivo  | Ambos                                                                                |
| Automatizado | sí: `tests/e2e/v3b-devoluciones.spec.ts` (no anular el abono con devolución vigente) |

**Precondición:** el evento de QA-PAG-09, con la devolución de `1000` vigente.

**Pasos:**

1. Como Administrador Prueba, abre «Pagos».
2. Toca «Anular abono», escribe «Motivo de la anulación» `Prueba` y toca «Confirmar anulación».
3. Toca «No anular».

**Resultado esperado:** Paso 2: «Este abono tiene devoluciones vigentes; anúlalas antes de anular el abono» en rojo, y el abono sigue vigente. Paso 3: se cierra el formulario sin cambios.

### QA-PAG-11 — Anular una devolución y luego el abono

| Campo        | Valor                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                               |
| Cubre        | [PAG-RN-19](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-22](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-23](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador                                                                                                                                                      |
| Dispositivo  | Ambos                                                                                                                                                              |
| Automatizado | sí: `tests/e2e/v3b-devoluciones.spec.ts` (anular la devolución)                                                                                                    |

**Precondición:** el evento de QA-PAG-10.

**Pasos:**

1. Como Administrador Prueba, abre «Pagos». Debajo de la línea «Devuelto…», toca «Anular devolución de $1,000.00». Lee el texto.
2. Toca «No anular».
3. Vuelve a tocarlo, escribe «Motivo para anular la devolución» `No se entregó el dinero` y toca «Confirmar anulación de la devolución».
4. Mira la lista y la cabecera.
5. Ahora toca «Anular abono», escribe «Motivo de la anulación» `Se capturó por error` y toca «Confirmar anulación».

**Resultado esperado:** Paso 1: se abre una ventana al centro de la pantalla, con el fondo atenuado, con «Anular devolución de $1,000.00» y «Úsalo si la devolución no se hizo: el cobrado vuelve a subir $1,000.00.». Paso 2: la ventana se cierra sin cambios. Paso 3: mientras se envía, «Anulando…». Paso 4: la línea «Devuelto…» queda tachada y debajo dice «Devolución anulada el» con la fecha y «Motivo: No se entregó el dinero»; ya no hay botón para anularla otra vez y «Cobrado» vuelve a `$4,500.00`. Paso 5: ahora sí se anula el abono: queda tachado con «Anulado el» y su motivo, y «Cobrado» baja a `$0.00`.

**Negativos:**

- «Esta devolución ya está anulada» no se alcanza desde la pantalla, porque el botón desaparece; lo cubren las pruebas automáticas.
- El Vendedor no ve «Anular devolución de $1,000.00»: ver QA-PAG-13.

### QA-PAG-12 — Cobrar el cargo de un evento cancelado

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                        |
| Cubre        | [PAG-RN-02](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-17](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador; repetir con Propietario                                                                      |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/register-payment.test.ts`, `tests/unit/movements.test.ts` (el cargo de un cancelado)     |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000` y un abono de `1000` (hecho con «Apartar y abonar»; no confirma).

**Pasos:**

1. Como Administrador Prueba, abre el evento y baja hasta el final, al formulario «Cancelar evento».
2. Escribe «Motivo de cancelación» `Cliente desistió` y «Cargo por cancelación (opcional)» `3000`. Toca «Cancelar evento».
3. Abre «Pagos». Mira la cabecera.
4. Escribe «Importe» `2500` y toca «Registrar abono».
5. Cambia el «Importe» a `2000` y toca «Registrar abono».
6. Mira la lista, la cabecera y el estado.

**Resultado esperado:** Paso 2: el evento queda «Cancelado». Paso 3: «Cobrado» `$1,000.00`, «Pendiente» `$2,000.00` (lo exigible es el cargo de `$3,000.00`, no lo contratado) y «Saldo a favor» `$0.00`; el formulario «Registrar abono» sigue disponible. Paso 4: «El abono no puede pasar del cargo pendiente ($2,000.00)». Paso 5: el abono se registra. Paso 6: aparece en la lista con su recibo, «Cobrado» `$3,000.00`, «Pendiente» `$0.00`, y el evento sigue «Cancelado»: un abono en un cancelado no confirma nada.

**Negativos:**

- El Vendedor no puede cobrar este cargo: ver QA-PAG-14.

### QA-PAG-13 — El Vendedor no ve anular, devolver ni la fecha efectiva

| Campo        | Valor                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                      |
| Cubre        | [PAG-RN-08](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-20](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-21](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-23](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                              |
| Dispositivo  | Ambos                                                                                                                                                                                                                     |
| Automatizado | parcial: `tests/db/register-payment.test.ts`, `tests/db/reverse-payment.test.ts`, `tests/db/register-refund.test.ts` (el servicio rechaza al Vendedor)                                                                    |

**Precondición:** el evento de QA-PAG-09 después de la devolución de `1000` y antes de QA-PAG-11, que la anula: Confirmado, con un abono de `4500` y una devolución vigente hechos por el Administrador.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y «Pagos».
2. Lee la lista debajo del abono.
3. Mira el formulario «Registrar abono».

**Resultado esperado:** Paso 2: se ve el abono, el recibo y la línea «Devuelto…» con el motivo, como texto. No hay «Anular abono», «Devolución parcial» ni «Anular devolución de $1,000.00». Paso 3: el formulario trae «Importe», «Método», «Referencia (opcional)» y «Nota (opcional)», sin campo de fecha, y dice «Fecha efectiva: hoy.».

**Negativos:**

- Un abono con fecha anterior solo lo captura un administrador: la pantalla del Vendedor no da forma de pedirlo. El rechazo «Solo un administrador registra abonos con fecha anterior» lo cubren las pruebas automáticas.

### QA-PAG-14 — El Vendedor no cobra el cargo de un evento cancelado

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                      |
| Cubre        | [PAG-RN-02](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-17](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/register-payment.test.ts`, `tests/unit/movements.test.ts`                                |

**Precondición:** el evento de QA-PAG-12 después del paso 2 y antes de que se cobre el cargo: Cancelado, con un cargo de `3000` y un abono de `1000`.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y toca «Pagos».
2. Lee la cabecera y la pestaña.

**Resultado esperado:** La cabecera trae «Pendiente» `$2,000.00` y la pestaña dice «Solo un administrador cobra el cargo de un evento cancelado.», sin formulario «Registrar abono».

### QA-PAG-15 — En Borrador o Cotizado no hay formulario de abono

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                      |
| Cubre        | [PAG-RN-01](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-03](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo); repetir con Administrador                                                     |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/register-payment.test.ts`, `tests/unit/movements.test.ts`                                |

**Precondición:** un borrador de «Ana Ejemplo» sin líneas y un evento Cotizado con la línea de `15000`. Para el tercer paso: requiere esperar o datos preparados: un evento Vencido (un apartado sin abonos que el worker ya venció, H-40).

**Pasos:**

1. Como Vendedor Prueba, abre el borrador y toca «Pagos».
2. Abre el evento Cotizado y toca «Pagos».
3. Abre el evento Vencido y toca «Pagos».
4. Repite los tres pasos como Administrador Prueba.

**Resultado esperado:** En los tres estados, y con los dos roles, la pestaña dice «Aparta la fecha y registra el abono en el mismo paso.» y no hay formulario «Registrar abono». Con el evento Cotizado, la casilla «Registrar abono ahora» de «Datos» sí es el camino (QA-PAG-03). Con el evento Vencido el texto dice «Aparta» pero el botón de «Datos» se llama «Re-apartar la fecha», y el Vendedor no puede abonar al re-apartar (QA-PAG-17); el mensaje no lo explica (H-50).

### QA-PAG-16 — Un apartado vencido con abono: el Vendedor no abona y el Administrador lo extiende

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                                              |
| Cubre        | [PAG-RN-03](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-04](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-14](../../funciones/pagos-y-saldo.md#reglas) · [CAL-RN-11](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-12](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-14](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo) y Administrador                                                                                                                                                                                                                                                                                                                                      |
| Dispositivo  | Escritorio                                                                                                                                                                                                                                                                                                                                                                        |
| Automatizado | parcial: `tests/db/hold-payments-expiry.test.ts`, `tests/db/hold-and-pay.test.ts`                                                                                                                                                                                                                                                                                                 |

**Precondición:** requiere esperar o datos preparados (H-40): un evento Apartado con un abono de `1000` (hecho con «Apartar y abonar») cuyo vencimiento se forzó en la base local (Preparación, apartado 4). Con el abono vigente, el worker no lo vence.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y toca «Pagos».
2. Como Administrador Prueba, abre el mismo evento y lee la cabecera y «Pagos».
3. En «Pagos», sección «Reserva», toca «Extender apartado». Escribe «Motivo» `Cliente promete liquidar`.
4. Marca «Registrar abono ahora», escribe «Importe» `3500` y toca el botón, que ahora dice «Extender y abonar».
5. Abre «Pagos».

**Resultado esperado:** Paso 1: «Pagos» dice «El apartado venció. Pide a un administrador que lo extienda junto con el abono.» y no hay formulario ni sección «Reserva»; la cabecera también le muestra «Apartado vencido con abono: decide un administrador.», aviso que el Vendedor solo puede pasar al administrador. Paso 2: la cabecera avisa «Apartado vencido con abono: decide un administrador.» y «Pagos» dice «El apartado venció. Usa «Extender apartado» con «Registrar abono ahora».». La fecha sigue ocupada. Paso 4: mientras se envía, «Extendiendo…»; el evento queda «Confirmado», porque `$1,000.00` más `$3,500.00` llegan al anticipo, y desaparece el aviso. Paso 5: dos abonos y sus recibos.

**Negativos:**

- Sin el motivo, el navegador no deja enviar «Extender apartado». Con el motivo pero con un abono inválido (`abc`), el apartado no se extiende y el evento sigue vencido.

### QA-PAG-17 — Re-apartar y abonar: solo el Administrador

| Campo        | Valor                                                                                                                                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                                                                                                |
| Cubre        | [PAG-RN-03](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-04](../../funciones/pagos-y-saldo.md#reglas) · [CAL-RN-14](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-19](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Administrador; el Vendedor como contraste                                                                                                                                                                                                             |
| Dispositivo  | Escritorio                                                                                                                                                                                                                                            |
| Automatizado | parcial: `tests/db/hold-and-pay.test.ts`, `tests/db/hold-lifecycle.test.ts`                                                                                                                                                                           |

**Precondición:** requiere esperar o datos preparados (H-40): un evento Vencido de «Ana Ejemplo» con la línea de `15000` y la fecha libre; y un segundo evento Vencido igual para el Vendedor.

**Pasos:**

1. Como Vendedor Prueba, abre el primer evento Vencido, «Pagos» y «Registrar abono»; busca «Re-apartar la fecha» y la casilla «Registrar abono ahora».
2. Como Administrador Prueba, abre el segundo evento Vencido, «Datos» y «Re-apartar la fecha».
3. Marca «Registrar abono ahora». Escribe «Importe» `4500` y «Motivo» `Cliente regresó`. Toca el botón.

**Resultado esperado:** Paso 1: el Vendedor ve «Re-apartar la fecha» y el botón «Re-apartar», sin la casilla «Registrar abono ahora». Paso 2: el Administrador ve la casilla. Paso 3: el botón dice «Re-apartar y abonar»; el evento queda «Confirmado» y el abono aparece en «Pagos».

### QA-PAG-18 — Registrar un abono sin conexión no duplica nada

| Campo        | Valor                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                          |
| Cubre        | [PAG-RN-10](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-11](../../funciones/pagos-y-saldo.md#reglas) · [DCM-RN-01](../../funciones/documentos.md#reglas) · D-25 · CA-4 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                  |
| Dispositivo  | Móvil 390×844                                                                                                                                                                 |
| Automatizado | parcial: `tests/db/register-payment.test.ts`, `tests/db/idempotency-replay.test.ts` (la clave repetida)                                                                       |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000`, sin abonos.

**Pasos:**

1. Abre «Pagos», escribe «Importe» `1000` y «Referencia (opcional)» `Sin red`.
2. En las herramientas del navegador pon la red en «Sin conexión» y toca «Registrar abono».
3. Restablece la red y toca «Registrar abono» otra vez.
4. Recarga la página.
5. Con la red en «3G lenta», registra otro abono de `500` y vuelve a tocar el botón mientras dice «Registrando…». Quita la limitación.

**Resultado esperado:** Paso 2: «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.» en rojo; el botón vuelve a poder tocarse, lo escrito se conserva y la pantalla no dice que se registró. Paso 3: se registra un solo abono. Paso 4: la lista trae un solo abono de `$1,000.00` y un solo recibo. Paso 5: el botón queda bloqueado mientras dice «Registrando…» y no responde al segundo toque; queda un solo abono de `$500.00`.

### QA-PAG-19 — La ficha del cliente lista solo los abonos de los salones de quien mira

| Campo        | Valor                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                               |
| Cubre        | [PAG-RN-25](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-28](../../funciones/pagos-y-saldo.md#reglas) · CA-1 |
| Rol          | Administrador (solo Salón Jardín Demo) y Propietario                                                               |
| Dispositivo  | Ambos                                                                                                              |
| Automatizado | sí: `tests/e2e/v3b-devoluciones.spec.ts` (la ficha lista sus abonos con enlace al evento)                          |

**Precondición:** «Ana Ejemplo» con un evento en «Salón Jardín Demo» con un abono de `2000`, y otro en «Salón Terraza Demo» con un abono de `1000` (Terraza se aparta por horario, por ejemplo de 18:00 a 23:00). Un segundo Administrador con solo el Jardín asignado (Preparación, apartado 2). Un cliente sin eventos para el estado vacío.

**Pasos:**

1. Como ese Administrador, abre «Clientes», busca a «Ana Ejemplo», abre su ficha y baja a la sección «Pagos».
2. Toca la fila del abono.
3. Abre por su dirección (`/eventos/…`) el evento de «Salón Terraza Demo», que copiaste como Propietario.
4. Como Propietario, abre la ficha de Ana Ejemplo y lee «Pagos».
5. Abre la ficha de un cliente sin abonos.

**Resultado esperado:** Paso 1: una sola fila, con la fecha, `$2,000.00` y «Evento del» con la fecha y el salón del Jardín; no aparece el abono de la Terraza. Paso 2: abre el evento del Jardín. Paso 3: página no encontrada, sin datos del evento ni de sus abonos (ver QA-ACC-10). Paso 4: dos filas, una por salón. Paso 5: «Sin pagos registrados». Un abono anulado sale con el importe tachado y «Anulado»; uno con devolución trae «Devuelto» y el importe.

### QA-PAG-20 — Contenido extenso y estados de pantalla de Pagos

| Campo        | Valor                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                       |
| Cubre        | [PAG-RN-16](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-25](../../funciones/pagos-y-saldo.md#reglas) · D-25 · CA-25 |
| Rol          | Administrador                                                                                                              |
| Dispositivo  | Ambos                                                                                                                      |
| Automatizado | parcial: `tests/e2e/layout-mobile.spec.ts` (a 390 px, con pocos datos)                                                     |

**Precondición:** un cliente con el nombre `Cliente Con Un Nombre Largo Para Revisar Que Todo Se Acomode Bien En La Pantalla` (80 caracteres) y un evento Apartado suyo con 30 líneas de «Importe libre» (`Servicio 01` a `Servicio 30`, de `500`, que suman `$15,000.00`) y 30 abonos de `10`, el primero con «Referencia (opcional)» de 120 caracteres y «Nota (opcional)» de 500. Crear 30 abonos a mano es lento: reparte el trabajo o redúcelo a 15 y anótalo. Para un importe grande: un segundo evento con una línea de `250000000`.

**Pasos:**

1. Con la red en «3G lenta», abre el evento y «Pagos». Quita la limitación.
2. Baja por toda la lista de abonos.
3. Mira la cabecera del evento con la línea de `250000000`.
4. Repite en móvil (390×844) y en escritorio (1280 o más).
5. Abre «Pagos» de un evento sin abonos.
6. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga la página y vuélvelo a levantar al terminar con `docker compose --profile dev start postgres`.

**Resultado esperado:** Paso 1: la página aparece completa al terminar de cargar. Paso 2: la lista se desplaza; el nombre largo del cliente, la referencia y la nota se parten en líneas y no se cortan; los importes no se parten. En ninguno de los dos tamaños hay desplazamiento horizontal de la página. Paso 3: las cuatro cifras de la cabecera se ven completas, por ejemplo `$250,000,000.00`. Paso 5: «Todavía no hay abonos.». Paso 6: con la base detenida no se ve la pestaña a medias; se ve una pantalla de error. Hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next (H-48); anota lo que ves. Al levantar la base y recargar vuelve la pestaña.

### QA-PAG-21 — El aviso de comisión y el precio que baja por debajo de lo cobrado

| Campo        | Valor                                                                                                                                                                                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                                                                                                                             |
| Cubre        | [COM-RN-09](../../funciones/comisiones.md#reglas) · [COM-RN-10](../../funciones/comisiones.md#reglas) · [PAG-RN-27](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-29](../../funciones/pagos-y-saldo.md#reglas) · [CFG-RN-21](../../funciones/configuracion.md#reglas) · CA-12 |
| Rol          | Administrador; el Vendedor y el Propietario como contraste                                                                                                                                                                                                                         |
| Dispositivo  | Escritorio                                                                                                                                                                                                                                                                         |
| Automatizado | parcial: `tests/db/ca12-commissions.test.ts` (el cálculo, no el aviso en pantalla), `tests/db/line-changes.test.ts`                                                                                                                                                                |

**Precondición:** un evento Confirmado de «Ana Ejemplo» con la línea de `15000` y un abono de `4500` (QA-PAG-03). El Vendedor Prueba es su vendedor.

**Pasos:**

1. Como Administrador Prueba, abre el evento y mira la cabecera, debajo de las cifras.
2. Abre «Precio». Agrega un «Descuento»: «Descripción» `Descuento de cortesía`, «Importe» `11000.00` (en positivo). Toca «Agregar línea» (no pide motivo).
3. Mira la cabecera.
4. Como Vendedor Prueba, abre el mismo evento y mira la cabecera.
5. Como Propietario, en «Apariencia» apaga «Comisiones», toca «Guardar» y vuelve a abrir el evento. Enciéndelo de nuevo.

**Resultado esperado:** Paso 1: no hay aviso de comisión. Paso 2: «Contratado» baja a `$4,000.00`. Paso 3: «Cobrado» `$4,500.00`, «Pendiente» `$0.00`, «Saldo a favor» `$500.00` (los abonos no se tocan: lo cobrado pasa de lo contratado) y, en negritas, «Comisión sobre la base: el contratado bajó de lo ya comisionado. Se ajusta con un asiento manual (comisiones, V6).». Paso 4: el Vendedor no ve ese aviso; sí ve las cifras. Paso 5: con «Comisiones» apagado el aviso se muestra igual. Las pantallas de comisiones no existen todavía (V6).

**Negativos:**

- Hoy no hay forma de ver ni ajustar la comisión desde la pantalla; el aviso no tiene botón.

### QA-PAG-22 — Registrar un abono en un evento Realizado

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                      |
| Cubre        | [PAG-RN-02](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-16](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo); repetir con Administrador                                                     |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/register-payment.test.ts`, `tests/unit/movements.test.ts`                                |

**Precondición:** requiere esperar o datos preparados: un evento Realizado de «Ana Ejemplo» con la línea de `15000` y un abono previo de `4500` (Preparación, apartado 4: fecha pasada, anticipo y «Marcar realizado»). Queda pendiente `$10,500.00`.

**Pasos:**

1. Como Vendedor Prueba, abre el evento Realizado y toca «Pagos».
2. Escribe «Importe» `1000`, «Método» «Efectivo» y toca «Registrar abono».
3. Mira la cabecera y el estado.

**Resultado esperado:** Paso 1: el formulario «Registrar abono» está disponible (un Realizado admite abonos). Paso 2: el abono aparece con su recibo. Paso 3: «Cobrado» `$5,500.00`, «Pendiente» `$9,500.00`; el evento sigue «Realizado»: el abono no cambia el estado.

### QA-PAG-23 — Devolver dinero en Cancelado y en Realizado

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                      |
| Cubre        | [PAG-RN-21](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-14](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador                                                                                               |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/register-refund.test.ts`, `tests/unit/movements.test.ts`                                 |

**Precondición:** requiere esperar o datos preparados para el Realizado: dos eventos de «Ana Ejemplo» con la línea de `15000` y un abono vigente de `4500` cada uno, sin devoluciones: uno Cancelado con «Cancelar evento» dejando vacío el «Cargo por cancelación (opcional)» (el cobrado queda a favor) y uno Realizado (Preparación, apartado 4).

**Pasos:**

1. Como Administrador Prueba, abre «Pagos» del Cancelado. Debajo del abono, toca «Devolución parcial», escribe «Importe a devolver» `500`, «Motivo de la devolución» `Cliente pidió reembolso` y toca «Confirmar devolución».
2. Mira el estado del evento.
3. Abre «Pagos» del Realizado. Debajo del abono, toca «Devolución parcial», escribe «Importe a devolver» `500`, «Motivo de la devolución» `Ajuste posterior` y toca «Confirmar devolución».
4. Mira el estado del evento.

**Resultado esperado:** Paso 1: debajo del abono aparece «Devuelto» con `$500.00` y el motivo; «Cobrado» baja `$500.00`. Paso 2: el evento sigue «Cancelado». Paso 3: igual, con la devolución listada. Paso 4: el evento sigue «Realizado». Devolver no cambia el estado.

### QA-PAG-24 — Una transferencia con comprobante queda «En revisión»

| Campo        | Valor                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                      |
| Cubre        | [PAG-RN-30](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-31](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-32](../../funciones/pagos-y-saldo.md#reglas) · D-27 |
| Rol          | Vendedor (Salón A)                                                                                                                                                        |
| Dispositivo  | Móvil 390×844 y escritorio ≥1280                                                                                                                                          |
| Automatizado | parcial: `tests/e2e/v6a-comprobantes.spec.ts` (como Propietario)                                                                                                          |

**Precondición:** un evento Apartado vigente en el Salón A, contratado $15,000.00, sin abonos. Una foto JPEG de menos de 25 MB.

**Pasos:**

1. Abre el evento y toca la pestaña «Pagos».
2. Escribe «Importe» `4500` y elige «Método» «Transferencia».
3. Toca «Registrar abono» sin elegir archivo.
4. Toca «Comprobante (imagen o PDF)» y elige la foto. Espera.
5. Toca «Registrar abono».

**Resultado esperado:** Paso 2: aparece «Comprobante (imagen o PDF)» y el texto «Este abono quedará «En revisión»: no cuenta como cobrado ni confirma el evento hasta que un administrador lo acepte.». Paso 3: el navegador pide adjuntar el comprobante y la lista sigue en «Todavía no hay abonos.». Paso 4: se ve «Subiendo el comprobante… n %» y luego «Comprobante listo: <nombre>». Paso 5: el abono aparece con «En revisión · todavía no cuenta como cobrado» y «Ver comprobante»; «Cobrado» sigue en $0.00; la cabecera dice «En revisión: $4,500.00. Todavía no cuenta como cobrado ni confirma el evento.»; la insignia sigue en «Apartado».

**Negativos:**

- Elige «Efectivo»: el comprobante desaparece y el abono cuenta al momento.
- Un archivo de texto renombrado `.jpg` → «El comprobante debe ser una imagen JPEG, PNG o WebP, o un PDF. No se guardó nada.» (lo dice el servidor al terminar la subida).
- Un archivo de más de 25 MB → «El comprobante no puede pasar de 25 MB».
- Un PDF de más de 5 MB (y menos de 25 MB) → «El PDF no puede pasar de 5 MB. No se guardó nada.» (lo dice el servidor).
- Un `.heic` → «Usa una imagen JPEG, PNG o WebP, o un PDF».
- Sin conexión durante la subida → «No se pudo subir el comprobante. Revisa tu conexión. No se guardó nada.» y la lista sigue sin abonos.

### QA-PAG-25 — El Administrador acepta un abono en Cobros

| Campo        | Valor                                                                                                                                                                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                           |
| Cubre        | [PAG-RN-33](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-36](../../funciones/pagos-y-saldo.md#reglas) · [CAJ-RN-15](../../funciones/caja-gastos-cobros.md#reglas) a [CAJ-RN-17](../../funciones/caja-gastos-cobros.md#reglas) · [COM-RN-16](../../funciones/comisiones.md#reglas) · D-27 |
| Rol          | Administrador (Salón A)                                                                                                                                                                                                                                                                        |
| Dispositivo  | Móvil 390×844 y escritorio ≥1280                                                                                                                                                                                                                                                               |
| Automatizado | parcial: `tests/e2e/v6a-comprobantes.spec.ts`                                                                                                                                                                                                                                                  |

**Precondición:** el abono en revisión de [QA-PAG-24](#qa-pag-24--una-transferencia-con-comprobante-queda-en-revisión).

**Pasos:**

1. Toca «Cobros» en la barra.
2. Compara el comprobante con el importe, el método y la fecha efectiva.
3. Toca «Aceptar» y lee el resumen.
4. Toca «Confirmar aceptación».
5. Abre el evento: la cabecera, la pestaña «Pagos» y la pestaña «Documentos».

**Resultado esperado:** Paso 1: encabezado «Cobros», el comprobante grande y los datos del abono, y «Con este abono el apartado se confirma. Saldo después: pendiente $10,500.00 · a favor $0.00.». Paso 4: «No hay abonos por revisar.». Paso 5: el evento queda Confirmado, «Cobrado» $4,500.00, el abono dice «Aceptado el … por <nombre>» y, en Documentos, hay un recibo nuevo (el anterior queda como versión anterior) y, si «Emitir el contrato automáticamente» está encendido, el contrato.

**Negativos:**

- Dos administradores aceptan el mismo abono a la vez (dos ventanas): el segundo ve «Ya fue revisado por <nombre>». Ese aviso se queda arriba de la cola, la tarjeta vieja desaparece sin recargar (si era la última, aparece «No hay abonos por revisar.» y no hace falta «Saltar») y «Entendido» quita el aviso. Cubierto por `tests/e2e/v6a-comprobantes.spec.ts`.

### QA-PAG-26 — Rechazar un abono con motivo

| Campo        | Valor                                                       |
| ------------ | ----------------------------------------------------------- |
| Prioridad    | alta                                                        |
| Cubre        | [PAG-RN-34](../../funciones/pagos-y-saldo.md#reglas) · D-27 |
| Rol          | Administrador (Salón A)                                     |
| Dispositivo  | Móvil 390×844 y escritorio ≥1280                            |
| Automatizado | parcial: `tests/e2e/v6a-comprobantes.spec.ts`               |

**Precondición:** un abono en revisión (Transferencia, $4,500.00) en un evento Apartado vigente del Salón A.

**Pasos:**

1. En «Cobros» toca «Rechazar».
2. Deja el «Motivo del rechazo» vacío y toca «Confirmar rechazo».
3. Escribe «El monto no coincide con el comprobante» y toca «Confirmar rechazo».
4. Abre el evento, su pestaña «Pagos» y el recibo del abono.

**Resultado esperado:** Paso 2: el navegador pide el motivo. Paso 3: «No hay abonos por revisar.». Paso 4: el importe aparece tachado con «Rechazado el … · Motivo: El monto no coincide con el comprobante»; «Cobrado» sigue en $0.00, el evento sigue Apartado y no hay botón de anular; el recibo nuevo dice «Rechazado» y no trae el motivo.

**Negativos:**

- Un motivo de menos de 3 caracteres no se acepta.

### QA-PAG-27 — Un apartado vencido con abono en revisión no vence

| Campo        | Valor                                                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                             |
| Cubre        | [PAG-RN-35](../../funciones/pagos-y-saldo.md#reglas) · [CAL-RN-11](../../funciones/calendario-y-disponibilidad.md#reglas) · D-14 |
| Rol          | Administrador (Salón A)                                                                                                          |
| Dispositivo  | Escritorio ≥1280                                                                                                                 |
| Automatizado | parcial: `tests/db/expire-pending-review.test.ts`                                                                                |

**Precondición:** requiere esperar el plazo del apartado con `pnpm worker` corriendo, porque la interfaz no permite acortarlo. Un evento Apartado con un abono en revisión (como en [QA-PAG-24](#qa-pag-24--una-transferencia-con-comprobante-queda-en-revisión)) y, para el negativo, otro apartado sobre la misma fecha. La segunda reserva de la misma fecha y salón ya no se captura desde la pantalla (EVT-RN-03): prepárala como dice [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón).

**Pasos:**

1. Espera a que pase el plazo del apartado y abre el evento.
2. Abre Inicio.
3. Intenta apartar otro evento sobre esa fecha y ese salón.
4. Rechaza el abono en «Cobros» y espera unos 2 minutos.
5. En otro evento igual, acepta en cambio un abono registrado antes del vencimiento.

**Resultado esperado:** Paso 1: el evento sigue Apartado con «Apartado vencido con abono en revisión: un administrador debe aceptarlo o rechazarlo.». Paso 2: Inicio lista «Apartado vencido con abono en revisión». Paso 3: la fecha choca. Paso 4: el apartado pasa a Vencido. Paso 5: el evento queda Confirmado.

### QA-PAG-28 — Alcance de los comprobantes

| Campo        | Valor                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                    |
| Cubre        | [PAG-RN-37](../../funciones/pagos-y-saldo.md#reglas) · [CAJ-RN-15](../../funciones/caja-gastos-cobros.md#reglas) · CA-1 |
| Rol          | Vendedor (Salón A) y Propietario                                                                                        |
| Dispositivo  | Móvil 390×844 y escritorio ≥1280                                                                                        |
| Automatizado | parcial: `tests/db/payment-proofs.test.ts`                                                                              |

**Precondición:** un abono con comprobante en el Salón A y otro en el Salón B. El Vendedor solo tiene asignado el Salón A.

**Pasos:**

1. Como Vendedor, abre el evento del Salón A y toca «Ver comprobante».
2. Pega la dirección `/api/payment-proofs/<id>` del abono del Salón B (cópiala siendo Propietario).
3. Abre `/cobros` por su dirección.
4. Mira la barra de navegación.

**Resultado esperado:** Paso 1: el comprobante del Salón A se abre en un visor dentro de la aplicación, que se cierra con «Cerrar». Paso 2: una respuesta de texto con «Comprobante no encontrado», igual que si el abono no existiera; no se ve ninguna imagen. Paso 3: la página de no encontrada («404» y «No encontramos esta página.», con «Ir a Inicio»). Paso 4: «Cobros» no está en la barra. En el teléfono se ven «Citas» y, en Max, «Comisiones», sin «Más».

### QA-PAG-29 — Cobros: vacío, saltar, error y contenido extenso

| Campo        | Valor                                                                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                       |
| Cubre        | [CAJ-RN-15](../../funciones/caja-gastos-cobros.md#reglas) a [CAJ-RN-17](../../funciones/caja-gastos-cobros.md#reglas)                        |
| Rol          | Administrador (Salón A)                                                                                                                      |
| Dispositivo  | Móvil 390×844 y escritorio ≥1280                                                                                                             |
| Automatizado | parcial: `tests/unit/cobros-skip.test.ts`, `tests/db/home-pending.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts` (PDF e imagen que no carga) |

**Precondición:** una instalación sin abonos por revisar; después, dos abonos en revisión (uno con referencia de 120 caracteres y nota de 500), un abono en revisión con comprobante en PDF y uno con imagen, en otro salón, y un evento Cancelado con un abono en revisión por encima de su cargo pendiente.

**Pasos:**

1. Entra a «Cobros» sin abonos pendientes.
2. Con dos abonos, toca «Saltar» en el primero.
3. Revisa la tarjeta con la referencia y la nota largas, también a 390 px.
4. Corta la conexión y toca «Confirmar aceptación».
5. Abre la revisión del abono del evento Cancelado.
6. Con el abono de comprobante PDF a la vista, mira los botones del comprobante.
7. Con el abono de imagen a la vista, bloquea la solicitud de la imagen con las herramientas del navegador (Red → bloquear la dirección `/api/payment-proofs/…`) y recarga.
8. Toca «Rechazar» y mira la etiqueta del campo «Motivo del rechazo».
9. En Inicio, con el selector en el salón que tiene el abono en revisión, toca «Abonos por revisar».

**Resultado esperado:** Paso 1: «No hay abonos por revisar.». Paso 2: aparece el segundo, con «saltados en esta sesión: 1», y sigues en la pestaña «Por revisar»; en el último ya no hay «Saltar». Paso 3: el texto largo no rompe la pantalla. Paso 4: «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.» y el abono sigue en la cola. Paso 5: el aviso «El abono pasa del cargo pendiente ($…). No se puede aceptar; puedes rechazarlo con motivo.» y «Aceptar» deshabilitado; solo se puede rechazar. Paso 6: «Abrir el comprobante (PDF)» y «Descargar el PDF», ambos de al menos 44 px de alto; el primero abre el PDF en un visor dentro de la aplicación, con «Cerrar», y el segundo guarda el archivo. Paso 7: en lugar de la imagen, el aviso «No se pudo cargar el comprobante. Ábrelo con «Abrir la imagen completa» o vuelve a intentarlo.» y el botón «Abrir la imagen completa». Paso 8: la etiqueta lleva un asterisco rojo (obligatorio). Paso 9: Cobros se abre en ese mismo salón y el número de «Por revisar» es el de «Abonos por revisar (n)»; sin salón elegido (todos tus salones) lleva a la cola completa.

### QA-PAG-30 — El recibo dice la palabra de la revisión

| Campo        | Valor                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                   |
| Cubre        | [DCM-RN-02](../../funciones/documentos.md#reglas) · [PAG-RN-32](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador (Salón A)                                                                                  |
| Dispositivo  | Escritorio ≥1280                                                                                         |
| Automatizado | parcial: `tests/db/accept-payment.test.ts`                                                               |

**Precondición:** un abono en efectivo, uno con comprobante ya aceptado y uno rechazado.

**Pasos:**

1. Abre el recibo del abono en efectivo.
2. Abre el recibo del abono aceptado y, en la pestaña «Documentos», la versión anterior.
3. Abre el recibo del abono rechazado.

**Resultado esperado:** Paso 1: «Revisión del abono: Aceptado». Paso 2: el recibo vigente dice «Aceptado» y la versión anterior dice «Pendiente». Paso 3: «Revisión del abono: Rechazado», sin el motivo. En un recibo «Pendiente» o «Rechazado» todavía sale «Saldo después del abono» (límite conocido).

### QA-PAG-31 — Recibir la garantía junto con un abono y revisarla

| Campo        | Valor                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                      |
| Cubre        | [PAG-RN-39](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-40](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-41](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-42](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Vendedor y luego Administrador                                                                                                                                                                                            |
| Dispositivo  | Ambos                                                                                                                                                                                                                     |
| Automatizado | parcial: `tests/db/joint-guarantee.test.ts`                                                                                                                                                                               |

**Precondición:** un evento Apartado vigente con la línea de `15000`, sin abonos.

**Pasos:**

1. Como Vendedor, en «Pagos» toca «Registrar abono», escribe `4500` y marca «Incluye garantía de daños» con `1000`.
2. Elige «Transferencia», adjunta el comprobante y registra.
3. Como Administrador, abre «Cobros» → «Por revisar» y acepta.

**Resultado esperado:** se lee «Total que entrega: $5,500.00»; la cola muestra un solo elemento con «Abono $4,500.00 + Garantía $1,000.00»; al aceptar, el cobrado sube `$4,500.00` y la garantía queda «En custodia».

**Negativos:**

- Con una garantía ya registrada no vuelve a aparecer la casilla ni «Recibir garantía».

### QA-PAG-32 — Devolver, retener y anular la resolución

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                        |
| Cubre        | [PAG-RN-43](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-44](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Administrador                                                                                               |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/settle-guarantee.test.ts`                                                                |

**Precondición:** un evento Confirmado con una garantía de `1000` en custodia.

**Pasos:**

1. En «Pagos», toca «Retener una parte», escribe `300` y un motivo, y confirma.
2. Toca «Anular resolución» con motivo.
3. Toca «Devolver completa».

**Resultado esperado:** la confirmación dice «Sale de caja $700.00 · Se queda el salón $300.00»; la tarjeta pasa a «Retenida $300.00 (devuelto $700.00)», vuelve a «En custodia» y termina «Devuelta». El saldo del evento no cambia.

**Negativos:**

- Como Vendedor no aparecen los botones; en un evento Cancelado no aparece «Retener una parte».

### QA-PAG-33 — Un apartado con garantía no vence (requiere esperar o datos preparados)

| Campo        | Valor                                                |
| ------------ | ---------------------------------------------------- |
| Prioridad    | alta                                                 |
| Cubre        | [PAG-RN-45](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Propietario                                          |
| Dispositivo  | Ambos                                                |
| Automatizado | parcial: `tests/db/expire-guarantee.test.ts`         |

**Precondición:** un apartado con el plazo cumplido, sin abonos y con una garantía en custodia.

**Pasos:**

1. Deja correr el worker.
2. Abre Inicio.

**Resultado esperado:** el evento sigue Apartado e Inicio muestra «Apartado vencido con garantía», que lleva a Pagos.

**Negativos:**

- Después de devolver la garantía, el apartado vence en la siguiente pasada.
