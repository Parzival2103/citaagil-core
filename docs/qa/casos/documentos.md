# Casos de QA: documentos

> Estado: Disponible (V4; revisión del abono en el recibo: V6a; plantillas por instalación: 1.2.0, casos 20 a 24 sin ejecutar) · Revisado: 2026-11-17 contra `fe9dd94` · Fuente: spec §3.6, §4.3, §7.2, §8.2; catálogo de [documentos](../../funciones/documentos.md); manuales del [vendedor](../../manual/vendedor.md) y del [administrador](../../manual/administrador.md); [permisos](../permisos.md)

Casos para los recibos, el contrato, el estado de cuenta, la descarga y «Compartir». Prepara el entorno con [Preparación](../preparacion.md) y deja corriendo el worker (`pnpm worker`): sin él, ningún PDF pasa de «Generando…» a «Descargar» (QA-DCM-12 lo prueba a propósito). Los abonos y el saldo se prueban en [Pagos y saldo](pagos-y-saldo.md).

Salvo que el caso diga otra cosa, los eventos son de «Ana Ejemplo» en «Salón Jardín Demo», a 30 días o más, con una línea de «Importe libre» `Renta del salón` de `15000` que agregó el Propietario o el Administrador (el catálogo no tiene pantalla, H-12). El anticipo mínimo es `$3,000.00` (20 %). Los pasos de PDF no usan ningún programa fuera de la aplicación: el PDF se abre con «Descargar», que lo muestra en otra pestaña del navegador. Los textos de los PDF se leen en esa pestaña.

Que dos abonos lleguen a la vez y confirmen una sola vez, la clave repetida y el PDF generado por el worker bajo fallos se cubren solo con pruebas automáticas ([README](../README.md#cubierto-solo-por-pruebas-automáticas)). En Starter no se emite el recibo ni el contrato; un PDF ya emitido no se descarga y la respuesta es «Tu plan no incluye documentos» (QA-DCM-16). La respuesta «Se está generando» de la descarga directa tampoco se alcanza a mano: el enlace «Descargar» aparece solo cuando el PDF está listo.

### QA-DCM-01 — El recibo de un abono: «Generando…», «Descargar» y su contenido

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                                         |
| Cubre        | [DCM-RN-01](../../funciones/documentos.md#reglas) · [DCM-RN-02](../../funciones/documentos.md#reglas) · [DCM-RN-03](../../funciones/documentos.md#reglas) · [DCM-RN-11](../../funciones/documentos.md#reglas) · [DCM-RN-12](../../funciones/documentos.md#reglas) · [DCM-RN-13](../../funciones/documentos.md#reglas) · [PAG-RN-26](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                                                                                                                                 |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                                                                                                                        |
| Automatizado | sí: `tests/e2e/v4a-recibos.spec.ts` (el abono emite su recibo y se descarga)                                                                                                                                                                                                                                                                                                 |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000`, sin abonos. El plan incluye documentos (Plus o Max; la preparación local es Max) y el worker corre.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y «Pagos». Escribe «Importe» `4500`, elige «Método» «Efectivo» y toca «Registrar abono».
2. Mira la lista de abonos justo después.
3. Espera unos segundos, sin recargar.
4. Toca «Descargar».
5. En la pestaña del PDF, lee el recibo.
6. Vuelve al evento. Abre la pestaña «Documentos» y mira la sección «Recibos».
7. Registra otro abono de `100` y compara el folio de su recibo con el del primero.

**Resultado esperado:** Paso 1: el evento queda «Confirmado» y el abono sale en la lista con «Recibo R-» y seis dígitos. Paso 2: debajo del folio dice «Generando…». Paso 3: la pantalla se actualiza sola y aparecen «Descargar» y «Compartir»; «Generando…» desaparece. Paso 4: se abre otra pestaña con el PDF; el archivo se llama «Recibo R-….pdf». Paso 5: el recibo ocupa la mitad superior de una hoja carta, con una línea punteada de corte, y trae el nombre de la empresa, «Recibo» con el folio (`R-` y seis dígitos), «Emitido el» con la fecha, el importe `$4,500.00` y debajo «CUATRO MIL QUINIENTOS PESOS 00/100 M.N.», el «Cliente» «Ana Ejemplo», el «Evento» con la fecha larga y «Salón Jardín Demo», el «Método» «Efectivo», la «Fecha del abono», el «Saldo después del abono» «Pendiente $10,500.00 · A favor $0.00», «Registró» «Vendedor Prueba» y «Revisión del abono: Aceptado» (el abono es en efectivo). Paso 6: el mismo recibo aparece en «Recibos» con «Emitido el» y su fecha. Paso 7: el folio del segundo recibo es el siguiente en la numeración de recibos (`R-` con un número mayor); puede haber saltos, pero no se repite.

**Negativos:**

- Un abono no genera dos recibos: en «Recibos» hay uno por abono (ver QA-PAG-18).
- Un abono con comprobante (transferencia o depósito) emite un recibo «Pendiente»; al aceptarlo o rechazarlo se emite uno nuevo y el anterior queda como versión anterior (ver QA-PAG-30).

### QA-DCM-02 — El importe con letra: centavos y apócope

| Campo        | Valor                                                                 |
| ------------ | --------------------------------------------------------------------- |
| Prioridad    | normal                                                                |
| Cubre        | [DCM-RN-03](../../funciones/documentos.md#reglas)                     |
| Rol          | Administrador                                                         |
| Dispositivo  | Escritorio                                                            |
| Automatizado | parcial: `tests/unit/documents-domain.test.ts` (el importe con letra) |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000`, sin abonos. El worker corre.

**Pasos:**

1. Como Administrador Prueba, registra en «Pagos», uno por uno, abonos de `1000`, `10000.50`, `0.50`, `1` y `21`.
2. Abre «Documentos» y, en «Recibos», toca «Descargar» en cada uno.
3. Lee el importe y la línea de debajo en cada PDF.

**Resultado esperado:** Identifica cada recibo por su importe. Los cinco dicen `$1,000.00` con «MIL PESOS 00/100 M.N.», `$10,000.50` con «DIEZ MIL PESOS 50/100 M.N.», `$0.50` con «CERO PESOS 50/100 M.N.», `$1.00` con «UN PESO 00/100 M.N.» y `$21.00` con «VEINTIÚN PESOS 00/100 M.N.».

### QA-DCM-03 — El recibo de un abono anulado sigue disponible

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                |
| Cubre        | [DCM-RN-04](../../funciones/documentos.md#reglas) · [DCM-RN-01](../../funciones/documentos.md#reglas) |
| Rol          | Administrador                                                                                         |
| Dispositivo  | Ambos                                                                                                 |
| Automatizado | parcial: `tests/db/receipt-issue.test.ts`, `tests/db/documents-queries.test.ts`                       |

**Precondición:** un evento Confirmado de «Ana Ejemplo» con un abono de `4500` y su recibo ya en «Descargar».

**Pasos:**

1. Como Administrador Prueba, abre «Pagos» y toca «Descargar» en el recibo. Anota el folio y cierra la pestaña.
2. Anula el abono: «Anular abono», «Motivo de la anulación» `Se capturó por error`, «Confirmar anulación».
3. Mira el recibo del abono anulado, en «Pagos» y en «Documentos» → «Recibos».
4. Toca «Descargar» otra vez.

**Resultado esperado:** Paso 3: el recibo no desaparece; dice «Recibo de pago anulado el» con la fecha y el mismo folio, en las dos pestañas, y conserva «Descargar» y «Compartir». Paso 4: el PDF es el mismo: mismo folio, mismo importe y «Revisión del abono: Aceptado» (el abono es en efectivo); anular el abono no lo modificó.

### QA-DCM-04 — «Sin recibo» en un abono anterior a los documentos

| Campo        | Valor                                             |
| ------------ | ------------------------------------------------- |
| Prioridad    | normal                                            |
| Cubre        | [DCM-RN-05](../../funciones/documentos.md#reglas) |
| Rol          | Administrador                                     |
| Dispositivo  | Escritorio                                        |
| Automatizado | parcial: `tests/db/documents-queries.test.ts`     |

**Precondición:** requiere datos preparados: una base con un abono registrado antes de que existieran los documentos. En una instalación nueva no se puede crear uno desde la pantalla. Si no tienes una base así, salta el caso y anótalo.

**Pasos:**

1. Como Administrador Prueba, abre el evento de ese abono y toca «Pagos».
2. Mira el abono antiguo y, si lo hay, uno nuevo debajo.

**Resultado esperado:** El abono antiguo dice «Sin recibo», sin «Descargar» ni «Reintentar»: no hay forma de generarlo después. Un abono nuevo del mismo evento sí muestra su «Recibo R-…».

### QA-DCM-05 — El contrato se emite solo al confirmar el evento

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                                                 |
| Cubre        | [DCM-RN-06](../../funciones/documentos.md#reglas) · [DCM-RN-11](../../funciones/documentos.md#reglas) · [DCM-RN-12](../../funciones/documentos.md#reglas) · [DCM-RN-13](../../funciones/documentos.md#reglas) · [DCM-RN-19](../../funciones/documentos.md#reglas) · [DCM-RN-20](../../funciones/documentos.md#reglas) · [PAG-RN-12](../../funciones/pagos-y-saldo.md#reglas) · CA-11 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                                                                                                                                         |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                                                                                                                                |
| Automatizado | sí: `tests/e2e/v4b-documentos.spec.ts` (apartar y abonar, confirmado, contrato listo y descargado)                                                                                                                                                                                                                                                                                   |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000` y un abono de `1000`. El interruptor «Emitir el contrato automáticamente al confirmar» de «Empresa» está encendido (es el valor de inicio). El worker corre.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y toca «Documentos». Lee lo que dice.
2. En «Pagos» registra un abono de `3500` (con lo cobrado llega al anticipo).
3. Vuelve a «Documentos».
4. Espera unos segundos y toca «Descargar» en el contrato.
5. Lee el PDF.
6. Registra otro abono de `100` y vuelve a «Documentos».

**Resultado esperado:** Paso 1: con el evento Apartado y un recibo emitido, la pestaña trae tres secciones: «Contrato» con «Sin contrato», «Estados de cuenta» con «Sin estados de cuenta» y «Recibos» con el recibo del abono de `1000`. Paso 3: la tarjeta «Contrato vigente» trae «Contrato C-» con seis dígitos y la insignia «Versión 1», «Emitido el» con la fecha y «Generando…», que se actualiza sola hasta mostrar «Descargar» y «Compartir». «Recibos» trae dos recibos. Paso 5: el PDF del contrato, en tamaño carta, trae el nombre de la empresa, «Contrato» y el folio, el «Cliente» «Ana Ejemplo» con su «Teléfono» `5500000000`, la «Fecha del evento», el «Horario», el «Salón» «Salón Jardín Demo», los «Asistentes», el «Tipo de evento» y «Atiende» «Vendedor Prueba»; un texto con las cláusulas de objeto, precio, anticipo y liquidación, cancelación, cambio de fecha y responsabilidad; la tabla «Concepto», «Cant.», «Unitario» e «Importe» con «Renta del salón» y `$15,000.00`; los totales «Total contratado» `$15,000.00`, «Pagado a la fecha» `$4,500.00`, «Pendiente» `$10,500.00`, «Anticipo mínimo» `$3,000.00` y «Liquidar antes del»; las firmas «El Salón» y «El Cliente»; y al pie «C-… · Página 1 de 1». Paso 6: sigue habiendo un solo contrato: sale una sola vez por evento.

### QA-DCM-06 — Qué dice «Documentos» cuando todavía no hay nada

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                |
| Cubre        | [DCM-RN-06](../../funciones/documentos.md#reglas) · [DCM-RN-19](../../funciones/documentos.md#reglas) |
| Rol          | Administrador                                                                                         |
| Dispositivo  | Ambos                                                                                                 |
| Automatizado | parcial: `tests/e2e/v4b-documentos.spec.ts` (con el interruptor apagado)                              |

**Precondición:** el interruptor de contrato automático de «Empresa» está apagado (QA-CFG-04). Cuatro eventos de «Ana Ejemplo» con la línea de `15000`, sin abonos: uno Cotizado, uno Apartado, uno Confirmado con «Confirmar sin anticipo» (créalo con el interruptor apagado, para que no salga contrato) y uno Cancelado con «Cancelar evento».

**Pasos:**

1. Enciende el interruptor. Abre «Documentos» del evento Apartado.
2. Con el interruptor encendido, abre «Documentos» del Cancelado.
3. Apaga el interruptor. Abre «Documentos» del Cotizado y del Apartado.
4. Con el interruptor apagado, abre «Documentos» del Confirmado.
5. Vuelve a encender el interruptor.

**Resultado esperado:** En los cuatro, «Contrato» dice «Sin contrato» con una línea debajo. Paso 1: «El contrato se emite al confirmar el evento.» y ningún botón de emitir. Paso 2: «Este evento no tiene contrato.». Paso 3: «Con el evento confirmado, podrás emitir el contrato.», sin botón. Paso 4: «Emite el contrato para compartirlo con el cliente.» y el botón «Emitir contrato». En los cuatro, «Estados de cuenta» dice «Sin estados de cuenta» y «Recibos», «Sin recibos».

### QA-DCM-07 — Emitir el contrato a mano

| Campo        | Valor                                                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                    |
| Cubre        | [DCM-RN-06](../../funciones/documentos.md#reglas) · [DCM-RN-07](../../funciones/documentos.md#reglas) · [DCM-RN-11](../../funciones/documentos.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                              |
| Dispositivo  | Móvil 390×844                                                                                                                                             |
| Automatizado | sí: `tests/e2e/v4b-documentos.spec.ts` (con el interruptor apagado, se emite a mano)                                                                      |

**Precondición:** el interruptor de contrato automático apagado (QA-CFG-04) y un evento Confirmado con «Confirmar sin anticipo» (lo hace el Administrador), sin documentos. El worker corre.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y «Documentos».
2. En la sección «Contrato», toca «Emitir contrato».
3. Espera unos segundos.
4. Mira si queda algún botón «Emitir contrato».
5. Enciende el interruptor otra vez (como Propietario).

**Resultado esperado:** Paso 1: «Sin contrato» con «Emite el contrato para compartirlo con el cliente.». Paso 2: mientras se envía, el botón dice «Emitiendo…»; después aparece la tarjeta «Contrato vigente» con «Contrato C-…», «Versión 1» y «Generando…». Paso 3: «Descargar» y «Compartir». Paso 4: ya no hay botón «Emitir contrato»; para cambiarlo hay que emitir una nueva versión (la hace un administrador, QA-DCM-08).

**Negativos:**

- Con el evento Apartado, el botón «Emitir contrato» no existe (el contrato manual es solo con el evento Confirmado o Realizado).

### QA-DCM-08 — Una nueva versión del contrato, con motivo

| Campo        | Valor                                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                             |
| Cubre        | [DCM-RN-08](../../funciones/documentos.md#reglas) · [DCM-RN-09](../../funciones/documentos.md#reglas) · [DCM-RN-11](../../funciones/documentos.md#reglas) · CA-6 |
| Rol          | Administrador; repetir con Propietario                                                                                                                           |
| Dispositivo  | Escritorio                                                                                                                                                       |
| Automatizado | sí: `tests/e2e/v4b-documentos.spec.ts` (nueva versión con motivo)                                                                                                |

**Precondición:** un evento Confirmado de «Ana Ejemplo» con la línea de `15000`, un abono de `4500` y su contrato ya en «Descargar». Para el último negativo: requiere esperar o datos preparados: un evento Realizado (Preparación, apartado 4).

**Pasos:**

1. Como Administrador Prueba, abre «Documentos» y toca «Descargar» en el contrato. Anota el «Total contratado» y cierra la pestaña.
2. En «Precio» agrega un «Descuento» `Cortesía`, «Importe» `1000.00` (en positivo). Toca «Agregar línea» (no pide motivo).
3. Vuelve a «Documentos» y descarga otra vez el contrato.
4. Toca «Nueva versión». Se abre una ventana al centro de la pantalla, con el fondo atenuado. Lee el aviso. Toca «No emitir».
5. Toca «Nueva versión» otra vez, escribe «Motivo de la nueva versión» `Cambió el precio` y toca «Emitir nueva versión».
6. Descarga el contrato nuevo y el anterior.

**Resultado esperado:** Paso 3: el PDF no cambió; sigue diciendo «Total contratado» `$15,000.00`: un documento ya emitido no cambia aunque cambie el precio. Paso 4: la ventana, titulada «Nueva versión del contrato», dice «El contrato C-… queda sustituido; el nuevo tendrá folio nuevo. Los dos se siguen pudiendo descargar.» y «No emitir» la cierra sin cambios. Paso 5: mientras se envía, el botón dice «Emitiendo…»; luego la ventana se cierra, aparece el aviso «Nueva versión emitida» y se ve la tarjeta «Contrato vigente» con «Contrato C-…» de folio nuevo (mayor), «Versión 2», «Motivo: Cambió el precio» y «Generando…»; el anterior pasa a «Versiones anteriores (1)» y, al abrir la lista, dice «Contrato C-…» con «Versión 1» y «Sustituido por C-…». Paso 6: el nuevo trae «Sustituye al contrato C-… emitido el …» y «Total contratado» `$14,000.00`; el anterior sigue con `$15,000.00`.

**Negativos:**

- Con el evento Realizado, la pestaña «Documentos» ya no ofrece «Nueva versión».
- El motivo de menos de 3 caracteres lo frena el navegador.

### QA-DCM-09 — El Vendedor no emite una nueva versión del contrato

| Campo        | Valor                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                 |
| Cubre        | [DCM-RN-08](../../funciones/documentos.md#reglas) · [DCM-RN-13](../../funciones/documentos.md#reglas)                |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                         |
| Dispositivo  | Ambos                                                                                                                |
| Automatizado | parcial: `tests/db/contract-statement.test.ts`, `tests/db/document-access.test.ts` (el servicio rechaza al Vendedor) |

**Precondición:** el evento de QA-DCM-08, Confirmado y con contrato.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y «Documentos».
2. Mira la sección «Contrato».

**Resultado esperado:** El Vendedor ve el contrato con «Descargar» y «Compartir», pero no el botón «Nueva versión» ni «Emitir contrato». Sí ve «Generar estado de cuenta» (QA-DCM-10).

### QA-DCM-10 — Generar un estado de cuenta

| Campo        | Valor                                                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                          |
| Cubre        | [DCM-RN-09](../../funciones/documentos.md#reglas) · [DCM-RN-10](../../funciones/documentos.md#reglas) · [DCM-RN-11](../../funciones/documentos.md#reglas) · [DCM-RN-19](../../funciones/documentos.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                  |
| Dispositivo  | Ambos                                                                                                                                                                                                         |
| Automatizado | sí: `tests/e2e/v4b-documentos.spec.ts` (estado de cuenta)                                                                                                                                                     |

**Precondición:** un evento Confirmado de «Ana Ejemplo» con la línea de `15000` y dos abonos: uno de `1000` que el Administrador anuló y uno de `4500` con una devolución de `500` que el Administrador también anuló. Un borrador de «Ana Ejemplo» para el paso 6.

**Pasos:**

1. Como Vendedor Prueba, abre el evento, «Documentos», sección «Estados de cuenta». Toca «Generar estado de cuenta».
2. Espera unos segundos y toca «Descargar».
3. Lee el PDF.
4. Toca «Generar estado de cuenta» otra vez.
5. Abre «Estados de cuenta».
6. Abre «Documentos» de un evento Borrador.

**Resultado esperado:** Paso 1: mientras se envía, el botón dice «Generando…»; aparece «Estado de cuenta E-» con seis dígitos, «Emitido el» y «Generando…». Paso 3: el PDF trae el nombre de la empresa, «Estado de cuenta» y el folio, el «Cliente», la «Fecha del evento», el «Salón» y el «Estado del evento»; la sección «Desglose» con «Renta del salón» y `$15,000.00`; la sección «Movimientos» con las fechas y los conceptos «Abono · Efectivo» (o el método que usaste), «Abono anulado», «Devolución» y «Devolución anulada», con sus importes; y los totales «Total contratado» `$15,000.00`, «Cobrado» `$4,500.00`, «Pendiente» `$10,500.00`, «Saldo a favor» `$0.00` y «Liquidar antes del». Paso 4: sale un documento nuevo con un folio `E-` mayor; repetir el mismo envío por error de red no genera otro (lo cubren las pruebas automáticas). Paso 5: el más reciente aparece primero y los dos se pueden descargar. Paso 6: en un Borrador no hay botón «Generar estado de cuenta».

**Negativos:**

- Un estado de cuenta de un evento sin movimientos dice «Sin movimientos a la fecha.» en su sección «Movimientos».
- El mensaje «Agrega el precio del evento antes de emitir el estado de cuenta» no se alcanza desde la pantalla, porque el botón no se ofrece en Borrador; lo cubren las pruebas automáticas. Hoy el sistema lo da por el estado Borrador y no por la falta de líneas de precio (H-49).

### QA-DCM-11 — Descargar y Compartir

| Campo        | Valor                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                          |
| Cubre        | [DCM-RN-13](../../funciones/documentos.md#reglas) · [DCM-RN-18](../../funciones/documentos.md#reglas)           |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                    |
| Dispositivo  | Ambos                                                                                                           |
| Automatizado | parcial: `tests/unit/documents-domain.test.ts` (el texto y el enlace de WhatsApp); el navegador no tiene prueba |

**Precondición:** un evento Confirmado de «Ana Ejemplo» (teléfono `5500000000`) con un abono de `4500` y su recibo y contrato en «Descargar». Para la hoja de compartir real: requiere un celular real con WhatsApp; las herramientas de emulación del navegador no la muestran.

**Pasos:**

1. Como Vendedor Prueba, abre «Pagos» y toca «Descargar» en el recibo.
2. Toca «Compartir» en el recibo.
3. Con la red en «Sin conexión», toca «Compartir» otra vez.
4. En «Documentos», toca «Compartir» en el contrato.
5. En un celular real, repite el paso 2 y cierra la hoja de compartir sin enviar nada.

**Resultado esperado:** Paso 1: el PDF se abre en otra pestaña y la pantalla del evento queda como estaba. Paso 2: el botón dice «Preparando…» un momento. Si el navegador permite compartir archivos, se abre la hoja de compartir del sistema con el PDF «Recibo R-….pdf» adjunto y el texto «Recibo R-… de» el nombre de la empresa «por $4,500.00». Si no, se descarga el PDF y se abre una pestaña de WhatsApp con el chat del cliente (`52` y los diez dígitos, `525500000000`) y ese texto; el PDF no va adjunto, lo adjunta la persona. Paso 3: «No se pudo compartir. Usa Descargar.» en rojo bajo el documento. Paso 4: el texto es «Contrato C-… de» el nombre de la empresa, sin importe. Paso 5: al cerrar la hoja no aparece ningún error. Nada se envía por la integración de WhatsApp de la aplicación.

### QA-DCM-12 — Con el worker detenido, el PDF espera pero el abono se registra

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                  |
| Cubre        | [DCM-RN-12](../../funciones/documentos.md#reglas) · [DCM-RN-23](../../funciones/documentos.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo); Operador (terminal) en el paso 6                                        |
| Dispositivo  | Escritorio                                                                                            |
| Automatizado | parcial: `tests/db/render-document.test.ts`, `tests/db/receipt-issue.test.ts`                         |

**Precondición:** un evento Apartado vigente de «Ana Ejemplo» con la línea de `15000`. El worker detenido (cierra el proceso de `pnpm worker`).

**Pasos:**

1. Como Vendedor Prueba, abre «Pagos» y registra un abono de `1000`.
2. Mira el recibo y espera un minuto sin recargar.
3. Abre «Documentos» y espera un minuto sin tocar «Actualizar» (esta pestaña arranca su propio temporizador al abrirla).
4. Arranca el worker (`pnpm worker`), espera unos segundos y toca «Actualizar».
5. Detén otra vez el worker y registra un abono de `200`.
6. En una terminal, en el repositorio, ejecuta `pnpm cli render-pending`.

**Resultado esperado:** Paso 1: el abono se registra y la lista trae «Recibo R-…» con «Generando…»; la operación no esperó al PDF y ningún documento lo emitió el worker, solo lo genera. Paso 2: la pantalla se actualiza sola cada 3 segundos y, pasado un minuto, dice «El recibo tarda más de lo normal.» con el botón «Actualizar»; el auto-refresco se detiene. Paso 3: pasado un minuto desde que abriste «Documentos», dice «Un documento tarda más de lo normal.» con «Actualizar»; el auto-refresco de esa pestaña también se detiene. Paso 4: tras tocar «Actualizar», el recibo pasa a «Descargar» y «Compartir». Paso 5: el recibo nuevo queda en «Generando…». Paso 6: el comando imprime «Documentos listos: 1 · fallidos: 0» y, al recargar, el recibo muestra «Descargar» aunque el worker siga detenido.

### QA-DCM-13 — Reintentar un PDF que no se pudo generar

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                |
| Cubre        | [DCM-RN-13](../../funciones/documentos.md#reglas) · [DCM-RN-14](../../funciones/documentos.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                          |
| Dispositivo  | Escritorio                                                                                            |
| Automatizado | parcial: `tests/db/render-document.test.ts`, `tests/db/document-access.test.ts`                       |

**Precondición:** requiere datos preparados: un documento en «No se pudo generar». No hay forma de provocarlo desde la pantalla; un programador lo deja así en la base local. El worker corre.

**Pasos:**

1. Como Vendedor Prueba, abre el documento en «Documentos» (o el recibo en «Pagos»).
2. Toca «Reintentar».
3. Repite con la red en «Sin conexión».

**Resultado esperado:** Paso 1: debajo del folio dice «No se pudo generar» y el botón «Reintentar». Paso 2: el botón dice «Reintentando…»; el documento pasa a «Generando…» y luego a «Descargar» y «Compartir». Paso 3: «No se pudo reintentar. Revisa tu conexión.» en rojo y el documento sigue en «No se pudo generar».

### QA-DCM-14 — Un archivo faltante o alterado se vuelve a generar

| Campo        | Valor                                                                           |
| ------------ | ------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                          |
| Cubre        | [DCM-RN-15](../../funciones/documentos.md#reglas)                               |
| Rol          | Administrador                                                                   |
| Dispositivo  | Escritorio                                                                      |
| Automatizado | parcial: `tests/db/document-access.test.ts`, `tests/db/render-document.test.ts` |

**Precondición:** solo en tu entorno local (nunca en staging ni con datos reales): un recibo ya en «Descargar» y acceso a la carpeta de archivos (`FILES_DIR` de tu `.env`, subcarpeta `documents`). El worker corre.

**Pasos:**

1. Como Administrador Prueba, copia la dirección del enlace «Descargar» del recibo (termina en `/api/documents/` y un identificador). Descarga el PDF y anota su folio.
2. En la carpeta de archivos, borra el archivo `<identificador>.pdf`.
3. Toca «Descargar» otra vez.
4. Vuelve a la pestaña del evento y espera.
5. Toca «Descargar».
6. Altera el archivo (por ejemplo, `printf x >> files/documents/<identificador>.pdf` desde la raíz del repositorio) y repite los pasos 3 a 5.

**Resultado esperado:** Paso 3: la pestaña nueva muestra un mensaje que dice «Se está regenerando» y no el PDF. Paso 4: el documento dice «Se está regenerando» y, en pocos segundos, vuelve a «Descargar». Paso 5: el PDF es el mismo documento: mismo folio y mismos datos. Paso 6: ocurre lo mismo: el archivo alterado no se entrega.

### QA-DCM-15 — Descargar respeta el alcance del usuario

| Campo        | Valor                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                     |
| Cubre        | [DCM-RN-16](../../funciones/documentos.md#reglas) · CA-1                                                                 |
| Rol          | Vendedor (Salón Jardín Demo); sin sesión                                                                                 |
| Dispositivo  | Escritorio                                                                                                               |
| Automatizado | parcial: `tests/db/document-access.test.ts` (el servicio), `tests/e2e/v4a-recibos.spec.ts` (la ruta, con el Propietario) |

**Precondición:** un evento en «Salón Terraza Demo» con un recibo ya en «Descargar», y otro en «Salón Jardín Demo» igual.

**Pasos:**

1. Como Propietario, abre el evento de la Terraza y copia la dirección del enlace «Descargar» del recibo (clic derecho, «Copiar dirección del enlace»). Copia también la dirección del documento del Jardín.
2. Como Vendedor Prueba, pega en la barra de direcciones la dirección del documento de la Terraza.
3. Pega la dirección del documento del Jardín.
4. En una ventana privada, sin sesión, pega la dirección del documento del Jardín.

**Resultado esperado:** Paso 2: una respuesta de texto con «Documento no encontrado», igual que si el documento no existiera; no se descarga nada. Paso 3: se abre el PDF. Paso 4: una respuesta de texto con `UNAUTHENTICATED`, sin PDF.

**Negativos:**

- Un Administrador con solo el Jardín recibe «Documento no encontrado» con el documento de la Terraza.

### QA-DCM-16 — En Starter no se emiten documentos y un PDF ya hecho no se descarga

| Campo        | Valor                                                                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                          |
| Cubre        | [DCM-RN-17](../../funciones/documentos.md#reglas) · [PAG-RN-26](../../funciones/pagos-y-saldo.md#reglas) · [CFG-RN-21](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario; repetir los pasos 2 y 3 con Vendedor                                                                                                               |
| Dispositivo  | Escritorio                                                                                                                                                      |
| Automatizado | parcial: `tests/db/plan-gates.test.ts`, `tests/db/starter-account.test.ts`                                                                                      |

**Precondición:** en Max, un evento Confirmado de «Ana Ejemplo» con la línea de `15000`, un abono de `4500`, su recibo y su contrato en «Descargar». Copiaste la dirección del enlace «Descargar» del recibo. Quien opera reinició con `PLAN=starter`, `MAX_VENUES=1` y `MAX_USERS=3`. El salón y los usuarios que ya existían siguen.

**Pasos:**

1. Abre el evento y mira las pestañas y «Pagos».
2. En «Pagos» registra un abono en efectivo de `100`.
3. Abre la dirección de descarga que copiaste.
4. Quien opera vuelve a Plus (`PLAN=plus`, `MAX_VENUES=3`, `MAX_USERS=8`) y reinicia. Abre el evento y descarga el recibo anterior.

**Resultado esperado:** Paso 1: no hay pestaña «Documentos» y los abonos no muestran recibo. Paso 2: el abono queda cobrado y no nace recibo. Paso 3: «Tu plan no incluye documentos», sin PDF. Paso 4: vuelve la pestaña «Documentos» con el contrato y el recibo de `4500`, y ese PDF se descarga. El abono de `100` no trae recibo: nació en Starter.

### QA-DCM-17 — Documentos con mucho contenido y sus estados de pantalla

| Campo        | Valor                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                 |
| Cubre        | [DCM-RN-19](../../funciones/documentos.md#reglas) · [DCM-RN-22](../../funciones/documentos.md#reglas) · D-25 · CA-25 |
| Rol          | Administrador                                                                                                        |
| Dispositivo  | Ambos                                                                                                                |
| Automatizado | parcial: `tests/unit/documents-layouts.test.ts` (las páginas), `tests/e2e/layout-mobile.spec.ts`                     |

**Precondición:** un cliente con el nombre `Cliente Con Un Nombre Largo Para Revisar Que Todo Se Acomode Bien En La Pantalla` (80 caracteres) y un evento con 30 líneas de «Importe libre» (`Servicio 01` a `Servicio 30`, de `500`), Confirmado con «Confirmar sin anticipo» y el interruptor de contrato encendido. Un evento Confirmado sin documentos, con el interruptor apagado, para el estado vacío.

**Pasos:**

1. Con la red en «3G lenta», abre el evento y «Documentos». Quita la limitación.
2. Genera 10 estados de cuenta, uno tras otro, con «Generar estado de cuenta».
3. Baja por toda la pestaña.
4. Descarga el contrato y baja por todo el PDF.
5. Repite en móvil (390×844) y en escritorio (1280 o más).
6. Abre «Documentos» del evento sin documentos.
7. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga y vuélvelo a levantar al terminar con `docker compose --profile dev start postgres`.

**Resultado esperado:** Paso 1: la página aparece completa al terminar de cargar. Paso 3: «Estados de cuenta» lista primero el más reciente; cada tarjeta trae «Emitido el»; el nombre largo del cliente en la cabecera se parte en líneas. En ninguno de los dos tamaños hay desplazamiento horizontal de la página, y los botones «Descargar», «Compartir» y «Generar estado de cuenta» se pueden tocar. Paso 4: el contrato ocupa varias páginas; el pie de cada una dice «C-… · Página n de m» con el mismo folio; la tabla de líneas se reparte entre páginas y las firmas «El Salón» y «El Cliente» no quedan partidas. Paso 6: «Contrato» dice «Sin contrato», «Estados de cuenta» dice «Sin estados de cuenta» y «Recibos» dice «Sin recibos». Paso 7: con la base detenida se ve una pantalla de error; hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next (H-48); anota lo que ves.

### QA-DCM-18 — El logo en los PDF y la plantilla que no se edita en la app

| Campo        | Valor                                                                                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                                                           |
| Cubre        | [DCM-RN-20](../../funciones/documentos.md#reglas) · [DCM-RN-21](../../funciones/documentos.md#reglas) · [DCM-RN-09](../../funciones/documentos.md#reglas) · [CFG-RN-19](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario; el Administrador genera el estado de cuenta                                                                                                                                                         |
| Dispositivo  | Escritorio                                                                                                                                                                                                       |
| Automatizado | parcial: `tests/unit/documents-layouts.test.ts`, `tests/db/appearance-logo-asset.test.ts`                                                                                                                        |

**Precondición:** un evento Confirmado de «Ana Ejemplo» con la línea de `15000` y un abono. Un PNG pequeño y un WebP pequeño que no sean de la empresa. El worker corre.

**Pasos:**

1. Como Propietario, en «Apariencia», sube el PNG en «Logo» y toca «Guardar».
2. Como Administrador Prueba, genera un estado de cuenta en «Documentos» y descárgalo.
3. Como Propietario, sube el WebP y toca «Guardar». Lee el texto bajo el campo del logo.
4. Genera otro estado de cuenta y descárgalo.
5. Vuelve a descargar el primero.
6. Revisa «Configuración» en busca de algo para editar los textos del recibo, el contrato o el estado de cuenta.

**Resultado esperado:** Paso 2: el PDF trae el logo junto al nombre de la empresa. Paso 3: bajo el campo, «Usa PNG o JPEG para que el logo salga en los recibos y contratos. Un logo WebP solo se ve en la app.». Paso 4: el PDF nuevo muestra solo el nombre de la empresa, sin imagen. Paso 5: el primero conserva el logo que tenía al emitirse. Paso 6: no hay nada para editar plantillas dentro de la aplicación; el diseño base (logo, color, tipografía) es el mismo en todas las instalaciones y el texto solo lo cambia el operador desde la consola (QA-OPE-15).

### QA-DCM-19 — Compartir un estado de cuenta

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                |
| Cubre        | [DCM-RN-13](../../funciones/documentos.md#reglas) · [DCM-RN-18](../../funciones/documentos.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                          |
| Dispositivo  | Ambos                                                                                                 |
| Automatizado | parcial: `tests/unit/documents-domain.test.ts` (el texto de WhatsApp); el navegador no tiene prueba   |

**Precondición:** un evento Confirmado de «Ana Ejemplo» (teléfono `5500000000`) con un estado de cuenta en «Descargar» (QA-DCM-10). Para la hoja de compartir real: requiere un celular real con WhatsApp.

**Pasos:**

1. Como Vendedor Prueba, abre «Documentos», sección «Estados de cuenta», y toca «Compartir» en el estado de cuenta.
2. En un celular real, cierra la hoja de compartir sin enviar nada.

**Resultado esperado:** Paso 1: el botón dice «Preparando…» un momento. Si el navegador permite compartir archivos, se abre la hoja de compartir con el PDF «Estado de cuenta E-….pdf» y el texto «Estado de cuenta E-… de» el nombre de la empresa, sin importe. Si no, se descarga el PDF y se abre WhatsApp con el chat del cliente (`52` y los diez dígitos) y ese texto. Paso 2: al cerrar la hoja no aparece error. Nada se envía por la integración de WhatsApp de la aplicación.

### QA-DCM-20 — La validación de una plantilla rechaza lo que está mal y dice la línea

| Campo        | Valor                                                                                                                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                              |
| Cubre        | [DCM-RN-24](../../funciones/documentos.md#reglas) · [DCM-RN-25](../../funciones/documentos.md#reglas) · [DCM-RN-26](../../funciones/documentos.md#reglas) · [DCM-RN-27](../../funciones/documentos.md#reglas) · [DCM-RN-28](../../funciones/documentos.md#reglas) |
| Rol          | Operador (terminal)                                                                                                                                                                                                                                               |
| Dispositivo  | Escritorio                                                                                                                                                                                                                                                        |
| Automatizado | parcial: `tests/unit/template-format.test.ts`, `tests/db/cli-templates.test.ts`                                                                                                                                                                                   |

**Estado:** no ejecutado (1.2.0).

**Precondición:** una instalación con Docker y documentos (Max), o tu entorno local de [Preparación](../preparacion.md). Una carpeta `prueba/` con la copia del contrato de ejemplo (`scripts/ops/consola/plantillas-ejemplo/contrato/`: `plantilla.txt` y `datos.json`).

**Pasos:**

1. Ejecuta `pnpm cli templates check --kind contract --dir prueba`.
2. En `plantilla.txt` escribe en un párrafo una variable inexistente, `{{cliente.apodo}}`. Repite el `check`.
3. Quita esa variable y escribe `{{extra.piscina}}` (sin `piscina` en `campos` de `datos.json`). Repite el `check`.
4. Quita esa variable y escribe en una línea sola `{{bloque:abono}}` (es del recibo). Repite el `check`.
5. Quita el bloque y agrega a `datos.json` una clave de más, `"colorFondo": "rojo"`. Repite el `check`.
6. Quita la clave y repite el `check` con `--json`.

**Resultado esperado:** Paso 1: «La plantilla es válida» y código de salida 0. Pasos 2 a 4: salida 1 con un mensaje en español que dice «Línea N:» y qué variable o bloque no sirve (el bloque `abono` «no aplica» a un contrato). Paso 5: salida 1 con un mensaje que nombra `datos.json` y la clave de más. Paso 6: `{"ok":true,"errors":[]}` y salida 0.

### QA-DCM-21 — Publicar crea la versión siguiente y lo emitido antes no cambia

| Campo        | Valor                                                                                                |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                 |
| Cubre        | [DCM-RN-24](../../funciones/documentos.md#reglas) · [DCM-RN-9](../../funciones/documentos.md#reglas) |
| Rol          | Operador (terminal) y Vendedor                                                                       |
| Dispositivo  | Escritorio                                                                                           |
| Automatizado | parcial: `tests/db/templates-publish.test.ts`, `tests/db/render-document.test.ts`                    |

**Estado:** no ejecutado (1.2.0).

**Precondición:** una instalación con documentos (Max) y el worker en marcha. Un evento Confirmado de «Ana Ejemplo» con un contrato ya descargado: anota su folio y calcula el hash SHA-256 del archivo descargado.

**Pasos:**

1. Ejecuta `pnpm cli templates status` y anota la versión activa del contrato.
2. Ejecuta `pnpm cli templates load --kind contract --dir prueba --dry-run --operator qa` y después con `--apply`.
3. Ejecuta `pnpm cli templates status` otra vez.
4. Como Vendedor Prueba, vuelve a descargar el contrato del primer paso y calcula su hash.
5. Emite un contrato nuevo (otro evento Confirmado) y léelo.

**Resultado esperado:** Paso 2: el `--dry-run` no cambia nada; `--apply` dice «Publicada la versión n de contract». Paso 3: la versión activa es la anterior más uno y el diseño es 2. Paso 4: el contrato viejo es idéntico (mismo hash, mismo folio y texto). Paso 5: el contrato nuevo usa el texto de la plantilla publicada.

### QA-DCM-22 — El contrato de ejemplo trae todas sus partes y se ve bien en dos o más hojas

| Campo        | Valor                                                                                                                                                                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                              |
| Cubre        | [DCM-RN-20](../../funciones/documentos.md#reglas) · [DCM-RN-24](../../funciones/documentos.md#reglas) · [DCM-RN-25](../../funciones/documentos.md#reglas) · [DCM-RN-26](../../funciones/documentos.md#reglas) · [DCM-RN-22](../../funciones/documentos.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                      |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                             |
| Automatizado | parcial: `tests/unit/documents-layouts-v2.test.ts`, `tests/unit/plantillas-ejemplo.test.ts`; el visor no tiene prueba                                                                                                                                             |

**Estado:** no ejecutado (1.2.0).

**Precondición:** el contrato de ejemplo publicado (QA-DCM-21) y un evento Confirmado de «Ana Ejemplo» con el paquete «Para 50 personas» en `datos.json → paquetes`, un servicio extra y dos abonos aceptados. El worker corre.

**Pasos:**

1. Como Vendedor Prueba, emite el contrato a mano y descárgalo cuando diga «Descargar».
2. Ábrelo en un visor de PDF en escritorio y recorre todas las hojas.
3. Repite la lectura en un teléfono (visor del navegador).
4. Emite el contrato de otro evento cuyo paquete no está en `paquetes`.

**Resultado esperado:** Paso 2: tabla de datos del evento, contenido del paquete según el paquete del evento, extras, las 17 cláusulas, el tabulador de daños, el historial de abonos con fecha, concepto y monto, y las firmas. Dos o más hojas, las tablas largas se parten con su encabezado repetido, y cada hoja trae el pie con el texto de `piePagina` y «Página X de Y» sin encimarse. Las líneas tienen un interlineado normal y las tildes se leen bien. Paso 3: lo mismo, sin que la página se desplace de lado. Paso 4: no aparece el bloque «Contenido del paquete».

### QA-DCM-23 — Recibo y estado de cuenta con plantilla nueva, y un abono en revisión no se lista

| Campo        | Valor                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                   |
| Cubre        | [DCM-RN-24](../../funciones/documentos.md#reglas) · [DCM-RN-26](../../funciones/documentos.md#reglas) · [DCM-RN-2](../../funciones/documentos.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                             |
| Dispositivo  | Escritorio                                                                                                                                               |
| Automatizado | parcial: `tests/unit/documents-layouts-v2.test.ts`, `tests/db/document-snapshot-v2.test.ts`                                                              |

**Estado:** no ejecutado (1.2.0).

**Precondición:** las plantillas de ejemplo de recibo y estado de cuenta publicadas (carpetas `recibo/` y `estado-de-cuenta/` de `plantillas-ejemplo`). Un evento Confirmado de «Ana Ejemplo» con un abono en efectivo aceptado. El worker corre.

**Pasos:**

1. Registra un abono en efectivo de `500` y descarga su recibo.
2. Genera un estado de cuenta y descárgalo.
3. Registra un abono por transferencia con comprobante (queda «Pendiente»). Emite otro contrato nuevo del mismo evento (Propietario, «Nueva versión») y descárgalo.

**Resultado esperado:** Paso 1: el recibo muestra su bloque del abono (importe, importe con letra, método, fecha, referencia y revisión «Aceptado»), las firmas y el pie con «Página 1 de 1». Paso 2: el estado de cuenta muestra los conceptos, los movimientos con su total y el pie. Paso 3: en el historial de abonos del contrato solo salen los abonos aceptados; la transferencia en revisión no aparece.

### QA-DCM-24 — En Starter, publicar una plantilla se rechaza

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                |
| Cubre        | [DCM-RN-28](../../funciones/documentos.md#reglas) · [DCM-RN-17](../../funciones/documentos.md#reglas) |
| Rol          | Operador (terminal)                                                                                   |
| Dispositivo  | Escritorio                                                                                            |
| Automatizado | parcial: `tests/db/cli-templates.test.ts`, `scripts/ops/consola-acciones.test.mjs`                    |

**Estado:** no ejecutado (1.2.0).

**Precondición:** una instalación de plan Starter (`PLAN=starter`) y una carpeta `prueba/` válida.

**Pasos:**

1. Ejecuta `pnpm cli templates load --kind contract --dir prueba --dry-run --operator qa`.
2. Ejecuta `pnpm cli templates load --kind contract --dir prueba --apply --operator qa`.
3. En la consola, en la ficha de esa instalación, pulsa «Publicar» en Contrato y llega al trabajo.

**Resultado esperado:** Paso 1: «La plantilla es válida» (la revisión no mira el plan). Paso 2: «Tu plan no incluye documentos», salida 1 y ninguna versión nueva. Paso 3: el trabajo termina con código 1 y la bitácora dice «Tu plan no incluye documentos».

### QA-DCM-25 — El importe libre sale en los extras cuando hay paquete

| Campo        | Valor                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                  |
| Cubre        | [DCM-RN-26](../../funciones/documentos.md#reglas) · [DCM-RN-25](../../funciones/documentos.md#reglas) |
| Rol          | Propietario                                                                                           |
| Dispositivo  | Ambos                                                                                                 |
| Automatizado | parcial: `tests/unit/document-snapshot-extras.test.ts`, `tests/db/document-snapshot-v2.test.ts`       |

**Estado:** no ejecutado (1.3.0).

**Precondición:** el contrato de ejemplo publicado (QA-DCM-21). Un evento Confirmado de «Ana Ejemplo» con un paquete, un servicio y su contrato ya emitido. Un segundo evento Confirmado sin paquete, con una línea de «Importe libre» `Renta del salón`. El worker corre.

**Pasos:**

1. En el primer evento, agrega un «Importe libre» `Hora adicional` de `1500`.
2. Descarga el contrato que ya estaba emitido.
3. Emite una versión nueva del contrato y descárgala.
4. Emite el contrato del segundo evento y descárgalo.

**Resultado esperado:** Paso 2: el contrato anterior sigue igual, sin `Hora adicional`. Paso 3: `Hora adicional` está en «Extras del evento» junto al servicio; en «Total», la parte de extras suma los dos y la del paquete solo el paquete. Paso 4: `Renta del salón` no está en los extras; cuenta como la parte del paquete en «Total».

### QA-DCM-26 — Recibos con garantía

| Campo        | Valor                                             |
| ------------ | ------------------------------------------------- |
| Prioridad    | alta                                              |
| Cubre        | [DCM-RN-29](../../funciones/documentos.md#reglas) |
| Rol          | Propietario                                       |
| Dispositivo  | Ambos                                             |
| Automatizado | parcial: `tests/db/guarantee-receipt.test.ts`     |

**Precondición:** plan Max y el worker corriendo.

**Pasos:**

1. Registra un abono con garantía y descarga su recibo.
2. En otro evento, recibe solo la garantía y abre «Documentos».

**Resultado esperado:** el primer recibo muestra los dos importes y el total; el segundo es «Recibo de garantía de daños».

**Negativos:**

- Devolver la garantía no genera un recibo nuevo.
