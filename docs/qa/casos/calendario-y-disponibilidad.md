# Casos de QA: calendario y disponibilidad

> Estado: Disponible (V1, V2, V3; abonos en revisión: V6a) · Revisado: 2026-11-23 contra `dbb35c2` · Fuente: spec §3.1, §3.2, §4.3, §5.2, §5.3, §7.2; catálogo de [calendario y disponibilidad](../../funciones/calendario-y-disponibilidad.md); manuales del [vendedor](../../manual/vendedor.md) y del [administrador](../../manual/administrador.md); [permisos](../permisos.md)

Casos para ver el calendario, apartar una fecha (con o sin abono), extender, confirmar sin anticipo, reprogramar, marcar realizado, cancelar y bloquear. Prepara el entorno con [Preparación](../preparacion.md), con el worker corriendo (`pnpm worker`) para los casos que lo piden. Salvo que el caso diga otra cosa, los eventos son de «Ana Ejemplo» y llevan una línea de «Importe libre» `Renta del salón` de `10000` que agregó el Propietario, porque el catálogo no tiene pantalla (H-12). Usa fechas a 30 días o más. Para ver otro mes usa las flechas «Mes anterior» y «Mes siguiente» o el selector de mes; también sirve abrir la dirección `/calendario?mes=AAAA-MM-01`.

Los casos que dependen de un apartado vencido llevan «requiere esperar o datos preparados» (H-40): ver Preparación, apartado 4. Ese camino edita la base local a mano y no sirve en staging. Las carreras entre dos personas, el vencimiento justo contra un abono simultáneo y la clave repetida se cubren solo con pruebas automáticas ([README](../README.md#cubierto-solo-por-pruebas-automáticas)).

### QA-CAL-01 — Ver el calendario del mes

| Campo        | Valor                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                            |
| Cubre        | [CAL-RN-01](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-02](../../funciones/calendario-y-disponibilidad.md#reglas) · D-25  |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                    |
| Dispositivo  | Ambos                                                                                                                                           |
| Automatizado | parcial: `tests/unit/status-paint.test.ts`, `tests/unit/calendar-days.test.ts`, `tests/e2e/quick-capture.spec.ts` (los puntos y su descripción) |

**Precondición:** en el mes que vas a abrir, en días distintos y en el Jardín: un borrador, un apartado, un confirmado y un bloqueo; además un evento Cancelado y otro Vencido (o solo el Cancelado). Los pone el Propietario.

**Pasos:**

1. En el menú, toca «Calendario».
2. Lee el título del mes, los botones «Mes» y «Agenda», la leyenda y la cuadrícula.
3. Mira los puntos de cada día y, con las herramientas de accesibilidad del navegador o un lector de pantalla, la descripción de cada día.
4. Busca el día del evento Cancelado.

**Resultado esperado:** Abre en la vista «Mes» del mes actual, con el título (por ejemplo «Noviembre 2026»), «Mes» resaltado y la cuadrícula de lunes a domingo. La leyenda dice «Apartado» (rojo), «Pendiente» (amarillo) y «Bloqueo» (negro), cada una con un punto de color distinto. Cada día con algo trae su punto, grande para verse a simple vista; un día vacío no trae ninguno. Los días anteriores a hoy se ven atenuados. La descripción de cada día lo dice con palabras, por ejemplo «20 de diciembre, 1 apartado», «21 de diciembre, 1 bloqueo», «22 de diciembre, 1 apartado, 1 pendiente» (un evento y una cita; las citas se pintan como Pendiente) o «…, libre». Hoy aparece resaltado. Los eventos Cancelado y Vencido no se pintan: su día se ve libre. No hay filtro por estado.

### QA-CAL-02 — Ir a otro mes

| Campo        | Valor                                                               |
| ------------ | ------------------------------------------------------------------- |
| Prioridad    | normal                                                              |
| Cubre        | [CAL-RN-02](../../funciones/calendario-y-disponibilidad.md#reglas)  |
| Rol          | Administrador                                                       |
| Dispositivo  | Ambos                                                               |
| Automatizado | parcial: `tests/e2e/quick-capture.spec.ts` (abre `?mes=2026-12-01`) |

**Precondición:** un apartado de un evento en el mes siguiente al actual.

**Pasos:**

1. Abre «Calendario» y toca «Mes siguiente».
2. Toca «Mes siguiente» una vez más y luego «Hoy».
3. Abre el selector de mes y elige el mes siguiente.
4. Escribe en la barra de direcciones `/calendario?mes=` y el primer día del mes siguiente, con el formato `AAAA-MM-01`.

**Resultado esperado:** Pasos 1 y 3: el título cambia al del mes siguiente y se ve su apartado; el selector de mes muestra el mes elegido. Paso 2: «Hoy» regresa al mes actual. Paso 4: el título cambia al del mes siguiente y se ve su apartado.

### QA-CAL-03 — La agenda de los próximos 60 días

| Campo        | Valor                                                                          |
| ------------ | ------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                         |
| Cubre        | [CAL-RN-01](../../funciones/calendario-y-disponibilidad.md#reglas)             |
| Rol          | Vendedor (Salón Jardín Demo)                                                   |
| Dispositivo  | Ambos                                                                          |
| Automatizado | parcial: `tests/db/events-queries.test.ts` (ordena por fecha dentro del rango) |

**Precondición:** eventos en el Jardín en 3 fechas distintas dentro de los próximos 60 días, dos de ellos el mismo día, uno a más de 60 días y un bloqueo. Para el estado vacío: requiere datos preparados (ningún evento en los próximos 60 días). La segunda reserva de la misma fecha y salón ya no se captura desde la pantalla (EVT-RN-03): prepárala como dice [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón).

**Pasos:**

1. En «Calendario», toca «Agenda».
2. Lee la lista y la nota de abajo.
3. Toca un evento de la lista.
4. Toca «Mes».
5. Con una base sin eventos en 60 días, toca «Agenda».

**Resultado esperado:** Paso 2: eventos ordenados por fecha, cada fila con el día, el día de la semana y el mes, el nombre del cliente y «Estado · Salón»; dos eventos del mismo día muestran la fecha una sola vez. No aparece el bloqueo ni el evento a más de 60 días. Debajo dice «Agenda del … al ….». Paso 3: abre el evento. Paso 4: vuelve a la vista «Mes». Paso 5: «Sin eventos en los próximos 60 días», «Hasta el … no hay eventos registrados.» y el botón «Nueva reserva».

### QA-CAL-04 — Tocar un día: día libre, día con eventos y evento que cruza la medianoche

| Campo        | Valor                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                                                                    |
| Cubre        | [CAL-RN-04](../../funciones/calendario-y-disponibilidad.md#reglas)                                                                                                                                                        |
| Rol          | Administrador                                                                                                                                                                                                             |
| Dispositivo  | Ambos                                                                                                                                                                                                                     |
| Automatizado | parcial: `tests/unit/calendar-days.test.ts` (un evento del mes anterior que ocupa el día 1); `tests/unit/day-link.test.ts` (a dónde lleva cada día); `tests/e2e/v5.5-front.spec.ts` (clic en un día con una sola reserva) |

**Precondición:** el Administrador Prueba con los dos salones. Un apartado en «Salón Terraza Demo» de 20:00 a 02:00 (con «Termina al día siguiente (cruza la medianoche)», ver QA-CAL-07). Un día libre y un día con un borrador en el Jardín. Los pasos 5 y 6 requieren esperar o datos preparados: un evento de fecha pasada (Preparación, apartado 4, último párrafo); los pasos 1 a 4 no lo necesitan. La segunda reserva de la misma fecha y salón ya no se captura desde la pantalla (EVT-RN-03): prepárala como dice [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón).

**Pasos:**

1. Toca un día libre.
2. Toca «Cerrar».
3. Toca el día con el borrador del Jardín (solo ese evento). Vuelve al calendario y toca un día que tenga dos eventos (o un evento y un bloqueo, o un evento y una cita). Toca un día con una sola cita.
4. Toca el día en que empieza el apartado de la Terraza y luego el día siguiente.
5. Toca un día anterior a hoy que no tenga nada y luego uno que sí tenga un evento.
6. En la hoja de un día pasado (o en la cabecera), toca «Nueva reserva».

**Resultado esperado:** Paso 1: se abre de inmediato la hoja «Nueva reserva». Paso 2: la hoja se cierra y vuelve el calendario. Paso 3: el día con un solo evento abre directo la pantalla de ese evento, sin hoja; el día con dos elementos abre la hoja del día con la fecha larga como título; cada evento muestra el nombre del cliente y «Estado · Salón» y cada cita, «Cita · hora · Salón»; el día con una sola cita abre directo la pantalla de esa cita; abajo están «Nueva reserva» y «Bloquear esta fecha». Paso 4: el día siguiente también trae su punto y, en su hoja, el evento aparece con «evento del …» y la fecha del día en que empezó. Tocar el nombre abre el evento. Paso 5: el día pasado vacío no abre una reserva nueva: su hoja dice «Sin eventos este día.» y no trae «Nueva reserva»; el día pasado con un solo evento abre directo ese evento (con más de un elemento, su hoja con la lista). Paso 6: la hoja «Nueva reserva» se abre con la fecha de hoy, no con la del día pasado.

### QA-CAL-05 — El selector de salón

| Campo        | Valor                                                                            |
| ------------ | -------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                           |
| Cubre        | [CAL-RN-03](../../funciones/calendario-y-disponibilidad.md#reglas) · CA-1        |
| Rol          | Administrador (los dos salones); repetir con Vendedor (solo Jardín)              |
| Dispositivo  | Ambos                                                                            |
| Automatizado | parcial: `tests/db/events-queries.test.ts` (combina selector de salón y alcance) |

**Precondición:** un evento en cada salón, en el mismo mes.

**Pasos:**

1. Como Administrador, abre «Calendario» y mira el selector «Salón».
2. Elige «Salón Terraza Demo».
3. Elige «Todos».
4. Como Vendedor Prueba, abre «Calendario».

**Resultado esperado:** Paso 1: el selector trae «Todos», «Salón Jardín Demo» y «Salón Terraza Demo». Paso 2: solo se pintan los eventos de la Terraza. Paso 3: se pintan los dos. Paso 4: el Vendedor, con un solo salón, no ve selector y solo ve el evento del Jardín.

### QA-CAL-06 — Apartar una fecha en un salón de día completo

| Campo        | Valor                                                                                                                                                                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                              |
| Cubre        | [CAL-RN-05](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-06](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-09](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-25](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                                      |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                             |
| Automatizado | parcial: `tests/db/hold-event.test.ts`, `tests/e2e/quick-capture.spec.ts` (apartar desde el evento)                                                                                                                                                                               |

**Precondición:** un evento Cotizado de «Ana Ejemplo» en «Salón Jardín Demo» con `10000` y sin abonos. Repite con un Borrador sin líneas. Para el paso 8, un segundo evento Cotizado de «Ana Ejemplo» en «Salón Jardín Demo» con la fecha del día siguiente a la del primero, y el Propietario edita «Salón Jardín Demo» en Configuración → Salones con «Montaje (min antes)» `120` y «Limpieza (min después)» `120`; al terminar el caso, los deja en `0`.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y toca «Datos».
2. Toca «Pagos» y el botón «Registrar abono»; lee «Apartar la fecha».
3. Anota la hora y toca «Apartar».
4. Lee la cabecera.
5. Abre «Calendario» en ese mes y mira el día.
6. Abre «Historial».
7. Si este es el primer apartado de la instalación, entra como Propietario y mira «Zona horaria» en «Empresa».
8. Con el salón en montaje y limpieza `120`, abre el segundo evento y apártalo.

**Resultado esperado:** Paso 2: dice «Se aparta el día completo.» y «El apartado vence si no se confirma antes del plazo.»; no pide horas. Paso 3: mientras se envía, el botón dice «Apartando…». Paso 4: la insignia cambia a «Apartado»; «Apartado vence:» marca una fecha y hora 48 horas después de la que anotaste; «Ocupa el salón:» no aparece (el salón es de día completo). Paso 5: el día trae el punto de «Pendiente». Paso 6: «Fecha apartada» con «Vendedor Prueba». Paso 7: el campo «Zona horaria» está apagado y dice «Fija desde la primera reserva.»; las fechas y horas del evento se leen en esa zona. Un Borrador sin líneas se aparta igual. Paso 8: se aparta sin error; en ninguno de los dos eventos aparece «Ocupa el salón:» y el calendario pinta cada uno solo en su día, así que el montaje y la limpieza no cuentan en día completo.

**Negativos:**

- Un evento cuya fecha ya pasó no se aparta: «Elige hoy o un día posterior» y no queda ocupación. No se reproduce a mano, porque la captura y el cambio de fecha ya no aceptan un día pasado; lo cubre `tests/db/hold-event.test.ts`.

### QA-CAL-07 — Apartar en un salón por horario, con montaje y limpieza

| Campo        | Valor                                                                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                           |
| Cubre        | [CAL-RN-07](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-09](../../funciones/calendario-y-disponibilidad.md#reglas) · [CFG-RN-06](../../funciones/configuracion.md#reglas) |
| Rol          | Vendedor (con «Salón Terraza Demo» asignado)                                                                                                                                                   |
| Dispositivo  | Ambos                                                                                                                                                                                          |
| Automatizado | parcial: `tests/db/hold-event.test.ts`, `tests/unit/scheduling-period.test.ts`, `tests/unit/slot-form.test.ts`, `tests/unit/event-header.test.ts`, `tests/unit/calendar-format.test.ts`        |

**Precondición:** un evento Cotizado de «Ana Ejemplo» en «Salón Terraza Demo» (montaje 60 min, limpieza 30 min). Crea para esto un «Vendedor Terraza» con ese salón (los salones de un usuario ya creado no se cambian, H-16) o usa el Propietario.

**Pasos:**

1. Abre el evento y toca «Pagos».
2. Escribe «Hora de inicio» `18:00` y «Hora de fin» `18:10`. Toca «Apartar».
3. Cambia «Hora de fin» a `22:00` y toca «Apartar».
4. Lee «Ocupa el salón:» en la cabecera.
5. En otro evento de la Terraza en otra fecha, escribe «Hora de inicio» `20:00`, «Hora de fin» `02:00`, marca «Termina al día siguiente (cruza la medianoche)» y toca «Apartar».
6. En un tercer evento, escribe `20:00` y `02:00` sin marcar la casilla y toca «Apartar».

**Resultado esperado:** Paso 1: aparece el cuadro «Horario» con «Hora de inicio», «Hora de fin» y la casilla; no dice «Se aparta el día completo.». Paso 2: «El fin debe ser posterior al inicio (mínimo 15 min)» y no se aparta. Paso 3: queda Apartado. Paso 4: «Ocupa el salón:» dice «<día> de 6 pm a 10 pm» (el horario del evento, sin sumar el montaje ni la limpieza); el calendario sigue pintando el tramo completo, de las 17:00 a las 22:30 (60 min de montaje antes y 30 de limpieza después). Paso 5: queda Apartado; «Ocupa el salón:» dice «<día> de 8 pm a 2 am del siguiente día», y en el calendario ocupa de las 19:00 de ese día a las 02:30 del siguiente y pinta los dos días. Paso 6: «El fin debe ser posterior al inicio (mínimo 15 min)». Extra: en otro evento de la Terraza, con «Hora de inicio» `16:00`, «Hora de fin» `23:00` y sin casilla, «Ocupa el salón:» dice «<día> de 4 pm a 11 pm»; con `16:30` a `23:00`, dice «de 4:30 pm a 11 pm».

**Negativos:**

- Dejar una hora vacía: el navegador no deja enviar (las dos horas son obligatorias). El aviso «Indica la hora de inicio y la hora de fin» solo sale si no se aplica la validación del navegador.

### QA-CAL-08 — Dos reservas no pueden ocupar el mismo salón al mismo tiempo

| Campo        | Valor                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                           |
| Cubre        | [CAL-RN-08](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-09](../../funciones/calendario-y-disponibilidad.md#reglas) · CA-2 |
| Rol          | Administrador (los dos salones)                                                                                                                |
| Dispositivo  | Ambos                                                                                                                                          |
| Automatizado | parcial: `tests/db/hold-event.test.ts` (CA-2, incluso con dos conexiones), `tests/db/occupancy-exclusion.test.ts`                              |

**Precondición:** el Administrador Prueba con los dos salones. Dos eventos de clientes distintos en el Jardín, para la misma fecha. Tres eventos de clientes distintos en la Terraza, para otra misma fecha. Un tercer evento del Jardín, de otro cliente, con esa misma fecha de la Terraza (para el paso 6). La segunda reserva de la misma fecha y salón ya no se captura desde la pantalla (EVT-RN-03): prepárala como dice [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón).

**Pasos:**

1. Aparta el primer evento del Jardín.
2. Abre el segundo evento del Jardín, de la misma fecha, y toca «Apartar».
3. En la Terraza, aparta el primer evento de 18:00 a 22:00 (ocupa de 17:00 a 22:30).
4. Aparta el segundo de 22:00 a 23:00.
5. Aparta el tercero de 23:30 a 23:45.
6. Aparta un evento del Jardín en la misma fecha que uno ya apartado en la Terraza.

**Resultado esperado:** Paso 2: «Salón Jardín Demo ya está ocupado el» seguido de la fecha larga (por ejemplo, «sábado 14 de noviembre de 2026»); el segundo evento sigue como estaba. Paso 4: «Salón Terraza Demo ya está ocupado el …» (el montaje de 60 minutos lo hace traslapar con la limpieza del primero). Paso 5: queda Apartado: su ocupación (22:30 a 00:15) empieza justo donde termina la del primero y no choca. Paso 6: queda Apartado; otro salón no choca.

### QA-CAL-09 — Apartar y abonar en un solo paso

| Campo        | Valor                                                                                                                                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                  |
| Cubre        | [CAL-RN-14](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-05](../../funciones/calendario-y-disponibilidad.md#reglas) · [CFG-RN-11](../../funciones/configuracion.md#reglas) · [PAG-RN-03](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                          |
| Dispositivo  | Móvil 390×844                                                                                                                                                                                                                                         |
| Automatizado | parcial: `tests/e2e/v3a-pagos.spec.ts` (CA-11, tramo V3), `tests/db/hold-and-pay.test.ts`                                                                                                                                                             |

**Precondición:** dos eventos Cotizados de «Ana Ejemplo» en «Salón Jardín Demo», con `10000` cada uno, en fechas distintas.

**Pasos:**

1. Abre el primer evento y toca «Pagos».
2. Marca la casilla «Registrar abono ahora». Mira el cuadro «Abono» y el botón.
3. Escribe «Importe» `0` y toca el botón.
4. Cambia «Importe» a `1000`, deja «Método» en «Efectivo» y toca «Apartar y abonar».
5. Toca la pestaña «Pagos».
6. En el segundo evento, repite el proceso con «Importe» `2000`.

**Resultado esperado:** Paso 2: el cuadro «Abono» trae «Importe», «Método» («Efectivo», «Transferencia», «Depósito u otro»), «Fecha efectiva: hoy.» (sin campo de fecha), «Referencia (opcional)» y «Nota (opcional)»; el botón dice «Apartar y abonar». Paso 3: «El importe debe ser mayor que cero» y el evento sigue Cotizado, no apartado. Paso 4: queda «Apartado» con «Apartado vence:». Paso 5: el abono de `$1,000.00` está en la lista; la cabecera dice «Cobrado» `$1,000.00` y «Pendiente» `$9,000.00`. Paso 6: el evento queda «Confirmado» de una vez, sin «Apartado vence:» (2 000 son el 20 % de 10 000).

### QA-CAL-10 — Re-apartar un apartado vencido

| Campo        | Valor                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                    |
| Cubre        | [CAL-RN-19](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-14](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo); repetir con Administrador                                                                                 |
| Dispositivo  | Ambos                                                                                                                                   |
| Automatizado | parcial: `tests/db/hold-event.test.ts` (CA-3), `tests/db/hold-and-pay.test.ts` (Re-apartar y abonar: V no; P/A con motivo)              |

**Precondición:** requiere esperar o datos preparados (H-40): dos eventos del Jardín que quedaron Vencidos, sin abonos, en fechas distintas y con la fecha todavía libre. Se preparan como dice Preparación, apartado 4, con `pnpm worker` corriendo.

**Pasos:**

1. Como Vendedor Prueba, abre el primer evento Vencido, «Pagos» y el botón «Registrar abono».
2. Mira si hay una casilla «Registrar abono ahora» y toca «Re-apartar».
3. Abre «Historial».
4. Como Administrador, abre el segundo evento Vencido, «Pagos» y «Registrar abono».
5. Marca «Registrar abono ahora», escribe «Importe» `3000` y «Motivo» `Cliente confirmó por teléfono`, y toca «Re-apartar y abonar».

**Resultado esperado:** Paso 1: la sección dice «Re-apartar la fecha». Paso 2: el Vendedor no ve la casilla y, al tocar «Re-apartar», el evento queda «Apartado» con un vencimiento nuevo. Paso 3: el historial conserva «Apartado vencido» y agrega «Fecha apartada». Paso 5: el Administrador sí ve la casilla y el campo «Motivo»; el evento queda «Confirmado» con el abono de `$3,000.00` en «Pagos».

**Negativos:**

- Si mientras tanto otra reserva tomó la fecha, «Re-apartar» responde «Salón Jardín Demo ya está ocupado el …».

### QA-CAL-11 — El apartado sin abono vence solo

| Campo        | Valor                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                           |
| Cubre        | [CAL-RN-10](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-23](../../funciones/calendario-y-disponibilidad.md#reglas) · CA-3 |
| Rol          | Administrador                                                                                                                                  |
| Dispositivo  | Escritorio                                                                                                                                     |
| Automatizado | parcial: `tests/db/expire-hold.test.ts`, `tests/db/worker-schedules.test.ts`                                                                   |

**Precondición:** requiere esperar o datos preparados (H-40): un evento Apartado sin abonos, con el vencimiento forzado en la base local (Preparación, apartado 4). Dos casos: uno con `pnpm worker` corriendo y otro sin el worker, con otro evento Apartado y otro vencimiento forzado. La segunda reserva de la misma fecha y salón ya no se captura desde la pantalla (EVT-RN-03): prepárala como dice [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón).

**Pasos:**

1. Con el worker corriendo, espera hasta 2 minutos tras forzar el vencimiento y recarga el primer evento.
2. Mira «Calendario» ese día e intenta apartar otro evento sobre esa fecha.
3. Abre «Historial» del primer evento.
4. Con el worker apagado, espera 5 minutos y recarga el segundo evento.
5. Intenta apartar un tercer evento sobre la misma fecha del segundo.
6. Recarga el segundo evento.

**Resultado esperado:** Paso 1: la insignia cambia a «Vencido». Paso 2: el día ya no trae el punto de «Pendiente» y el otro evento se aparta sin choque. Paso 3: «Apartado vencido» con «worker:holds.expire». Paso 4: sin worker, el segundo evento sigue «Apartado», pero la cabecera ya no dice «Apartado vence:» con la fecha pasada. Paso 5: el tercer evento queda Apartado sin choque. Paso 6: el segundo evento ya dice «Vencido», porque al intentar apartar encima se venció en ese momento.

### QA-CAL-12 — Apartado vencido con abono: lo decide un administrador

| Campo        | Valor                                                                                                                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                      |
| Cubre        | [CAL-RN-11](../../funciones/calendario-y-disponibilidad.md#reglas)                                                                                                                                        |
| Rol          | Vendedor (Salón Jardín Demo) y Administrador                                                                                                                                                              |
| Dispositivo  | Ambos                                                                                                                                                                                                     |
| Automatizado | parcial: `tests/db/hold-payments-expiry.test.ts`, `tests/unit/balance.test.ts` (indicador de apartado vencido con abono), `tests/unit/event-header.test.ts` (sin «Apartado vence:» con el plazo cumplido) |

**Precondición:** requiere esperar o datos preparados (H-40): un evento Apartado con un abono de `1000` (con «Apartar y abonar») cuyo vencimiento se forzó en la base local; `pnpm worker` corriendo. Más un segundo evento del Jardín para la misma fecha. La segunda reserva de la misma fecha y salón ya no se captura desde la pantalla (EVT-RN-03): prepárala como dice [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón).

**Pasos:**

1. Espera unos 2 minutos y abre el evento como Vendedor Prueba.
2. Toca «Pagos» y mira la zona de «Registrar abono».
3. Intenta apartar el segundo evento sobre la misma fecha.
4. Como Administrador, abre el evento y toca «Pagos».
5. Toca «Pagos».

**Resultado esperado:** Paso 1: el evento no vence: sigue «Apartado» y la cabecera dice «Apartado vencido con abono: decide un administrador.» y no dice «Apartado vence:». Paso 2: «El apartado venció. Pide a un administrador que lo extienda junto con el abono.» y no hay formulario de abono. Paso 3: «Salón Jardín Demo ya está ocupado el …»: la fecha sigue ocupada. Paso 4: «El apartado venció. Usa «Extender apartado» con «Registrar abono ahora».» y tampoco hay abono suelto. Paso 5: el Administrador ve «Confirmar sin anticipo» y «Extender apartado». El aviso solo se ve al abrir el evento; no hay lista de pendientes en Inicio (H-23).

### QA-CAL-13 — Extender un apartado

| Campo        | Valor                                                                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                                                                         |
| Cubre        | [CAL-RN-12](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-14](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-06](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Administrador                                                                                                                                                                                                |
| Dispositivo  | Ambos                                                                                                                                                                                                        |
| Automatizado | parcial: `tests/db/hold-lifecycle.test.ts`, `tests/db/hold-and-pay.test.ts`                                                                                                                                  |

**Precondición:** dos eventos Apartados del Jardín (sin abonos) con `10000`, en fechas distintas.

**Pasos:**

1. Abre el primer evento y toca «Pagos». Anota «Apartado vence:» y la hora actual.
2. En «Extender apartado» escribe «Motivo» `Cliente pidió más tiempo` y toca «Extender apartado».
3. En el segundo evento, escribe «Motivo», marca «Registrar abono ahora», escribe «Importe» `3000` y toca «Extender y abonar».
4. Abre «Historial» del primer evento.

**Resultado esperado:** Paso 2: «Apartado vence:» pasa a 48 horas después de ahora, no del vencimiento anterior. Paso 3: el evento queda «Confirmado», sin «Apartado vence:», con el abono en «Pagos». Paso 4: «Apartado extendido» con «Administrador Prueba» con «Motivo: Cliente pidió más tiempo».

**Negativos:**

- Un evento Vencido no muestra «Extender apartado», sino «Re-apartar la fecha».

### QA-CAL-14 — Confirmar sin anticipo

| Campo        | Valor                                                              |
| ------------ | ------------------------------------------------------------------ |
| Prioridad    | alta                                                               |
| Cubre        | [CAL-RN-13](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Administrador                                                      |
| Dispositivo  | Ambos                                                              |
| Automatizado | parcial: `tests/db/hold-lifecycle.test.ts`                         |

**Precondición:** un evento Apartado del Jardín con `10000` y sin abonos.

**Pasos:**

1. Abre el evento y toca «Pagos».
2. En «Confirmar sin anticipo» escribe «Motivo» `Cliente conocido` y toca «Confirmar sin anticipo».
3. Lee la cabecera.
4. En «Pagos», registra un abono de `3000`.
5. Abre «Historial».

**Resultado esperado:** Paso 2: la insignia cambia a «Confirmado» y desaparece «Apartado vence:». Paso 3: «Confirmado sin anticipo completo: faltan $2,000.00 para el anticipo mínimo.»; «Ocupa el salón:» no cambia (si el salón es por horario; en día completo no aparece). Paso 4: el aviso desaparece. Paso 5: «Confirmado sin anticipo» con «Administrador Prueba» con el motivo.

### QA-CAL-15 — Reprogramar un apartado o un confirmado

| Campo        | Valor                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                    |
| Cubre        | [CAL-RN-15](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-16](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Administrador                                                                                                                           |
| Dispositivo  | Ambos                                                                                                                                   |
| Automatizado | parcial: `tests/db/reschedule-event.test.ts`                                                                                            |

**Precondición:** un evento Apartado del Jardín, otro del Jardín en una fecha ocupada, un evento Apartado de la Terraza de 18:00 a 22:00 y un Confirmado del Jardín. El Administrador Prueba con los dos salones.

**Pasos:**

1. Abre el evento Apartado del Jardín y toca «Pagos». Anota «Apartado vence:».
2. En «Reprogramar» elige una «Nueva fecha» libre y toca «Reprogramar».
3. Elige como «Nueva fecha» la fecha del evento ocupado y toca «Reprogramar».
4. En «Salón» elige «Salón Terraza Demo», escribe «Hora de inicio» `18:00` y «Hora de fin» `22:00` en una fecha libre, y toca «Reprogramar».
5. En el evento de la Terraza (18:00 a 22:00), cambia el horario a `20:00` y `00:00`, con la casilla «Termina al día siguiente (cruza la medianoche)», y toca «Reprogramar».
6. En el evento Confirmado, reprograma a otra fecha libre.

**Resultado esperado:** Paso 2: aparece el aviso «Evento reprogramado» al centro unos segundos y la cabecera muestra la nueva fecha; «Apartado vence:» no cambia. Paso 3: «Salón Jardín Demo ya está ocupado el …» y el evento queda como estaba. Paso 4: cambian juntos el salón y la fecha, y «Ocupa el salón:» dice «<nuevo día> de 6 pm a 10 pm»; el calendario deja libre el día anterior. Paso 5: funciona aunque el nuevo horario se traslape con su propio horario anterior (no choca consigo mismo); «Ocupa el salón:» dice «… de 8 pm a 12 am del siguiente día». Paso 6: el evento sigue Confirmado en la nueva fecha.

**Negativos:**

- La «Nueva fecha» no puede ser un día anterior a hoy: el selector de fecha no lo deja elegir. El aviso del servidor «Elige hoy o un día posterior» solo sale si el navegador no aplica ese mínimo, y lo cubren las pruebas automáticas.
- Un apartado ya Vencido, con la fecha libre, no se reprograma: «El apartado venció; extiéndelo primero» (requiere esperar o datos preparados, H-40).
- «El evento cambió de estado. Recarga la página e inténtalo de nuevo.» solo sale si alguien cancela el evento mientras lo reprogramas; no se reproduce a mano y lo cubren las pruebas automáticas.

### QA-CAL-16 — Marcar un evento como realizado

| Campo        | Valor                                                              |
| ------------ | ------------------------------------------------------------------ |
| Prioridad    | alta                                                               |
| Cubre        | [CAL-RN-18](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Administrador                                                      |
| Dispositivo  | Ambos                                                              |
| Automatizado | parcial: `tests/db/complete-event.test.ts`                         |

**Precondición:** requiere esperar o datos preparados: un evento Confirmado del Jardín con fecha pasada (Preparación, apartado 4, último párrafo) y otro Confirmado con fecha futura. Para el paso 5, el segundo evento de la misma fecha se prepara como dice [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón).

**Pasos:**

1. Abre el Confirmado de fecha futura y toca «Pagos».
2. Abre el Confirmado de fecha pasada y toca «Pagos».
3. Toca «Marcar realizado».
4. Abre «Historial» y «Calendario».
5. Intenta apartar otro evento del Jardín en esa misma fecha pasada (requiere datos preparados: un evento con esa fecha pasada que aún no esté apartado).
6. En «Pagos» del evento Realizado, mira «Registrar abono».

**Resultado esperado:** Paso 1: «Podrás marcarlo como realizado cuando termine la ocupación del salón.», sin botón. Paso 2: se ve «Evento realizado» con «Marcar realizado». Paso 3: aparece el aviso «Evento marcado como realizado» al centro unos segundos y la insignia cambia a «Realizado». Paso 4: «Marcado como realizado» con «Administrador Prueba»; el día trae el punto de «Apartado». Paso 5: «Elige hoy o un día posterior»: ya no se aparta un día que pasó. Que el Realizado sigue ocupando su fecha lo cubre `tests/db/complete-event.test.ts`, que corre con el reloj en ese día. Paso 6: se pueden seguir registrando abonos. «Datos» y «Precio» ya no se editan (QA-EVT-06 y QA-EVT-15).

**Negativos:**

- Sin hacer nada, a la siguiente hora en punto el worker lo marca solo: «Marcado como realizado» con «worker:events.complete» (requiere esperar).

### QA-CAL-17 — Cancelar un evento

| Campo        | Valor                                                                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                     |
| Cubre        | [CAL-RN-17](../../funciones/calendario-y-disponibilidad.md#reglas)                                                                       |
| Rol          | Administrador                                                                                                                            |
| Dispositivo  | Ambos                                                                                                                                    |
| Automatizado | parcial: `tests/e2e/v2-correcciones.spec.ts` (C-9, solo el error del cargo que conserva motivo y cargo), `tests/db/cancel-event.test.ts` |

**Precondición:** dos eventos Apartados del Jardín con `10000`, en fechas distintas, más otro evento del Jardín para la fecha del primero. La segunda reserva de la misma fecha y salón ya no se captura desde la pantalla (EVT-RN-03): prepárala como dice [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón).

**Pasos:**

1. Abre el primer evento y baja hasta el final de la pantalla, debajo de cualquier pestaña.
2. En «Motivo de cancelación» escribe `Cliente desistió` y en «Cargo por cancelación (opcional)» `99999`. Toca «Cancelar evento».
3. Borra el cargo y toca «Cancelar evento».
4. Intenta apartar el otro evento del Jardín en la fecha del primero.
5. En el segundo evento, escribe motivo y «Cargo por cancelación (opcional)» `1000`, y toca «Cancelar evento».

**Resultado esperado:** Paso 1: se ve el formulario «Cancelar evento» con la ayuda «Máximo $10,000.00. Vacío = sin cargo.». Paso 2: «El cargo no puede exceder lo contratado ($10,000.00)» y el motivo y el cargo siguen escritos. Paso 3: aparece el aviso «Evento cancelado» al centro unos segundos y la insignia cambia a «Cancelado». Paso 4: queda Apartado: la fecha quedó libre. Paso 5: «Cancelado» y, en la cabecera, «Pendiente» `$1,000.00`. Los abonos ya recibidos no se tocan.

### QA-CAL-18 — Bloquear una fecha

| Campo        | Valor                                                                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                     |
| Cubre        | [CAL-RN-20](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-08](../../funciones/calendario-y-disponibilidad.md#reglas) · CA-2                                                           |
| Rol          | Administrador                                                                                                                                                                                            |
| Dispositivo  | Ambos                                                                                                                                                                                                    |
| Automatizado | parcial: `tests/e2e/quick-capture.spec.ts` (bloquear un día completo), `tests/e2e/v2-correcciones.spec.ts` (C-9, bloquear una fecha ocupada), `tests/db/admin-block.test.ts` (los horarios y el montaje) |

**Precondición:** el Administrador Prueba con los dos salones. Un día libre del Jardín (sin ningún evento ese día, ni de interés), un evento Apartado del Jardín en otra fecha y dos eventos Cotizados de la Terraza. Para el paso 4, crea un evento del Jardín con esa fecha de interés y cotízalo con «Importe libre» `10000`. Hazlo así: haz el paso 1 (después de una captura la hoja de ese día ya no abre en «Nueva reserva»), luego captura la reserva con una captura normal desde la ficha del cliente (o en otra pestaña), antes del paso 2 y antes de bloquear, sin SQL: después del bloqueo la captura rechaza esa fecha. Los dos eventos Cotizados de la Terraza deben tener la misma fecha de interés: es la fecha que bloqueas en el paso 6 y en la que apartas en el paso 7. El segundo se prepara con la sentencia de [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón) (indica en ella la fecha del primero); nace Borrador y hay que cotizarlo, como el del Jardín.

**Pasos:**

1. En «Calendario», toca un día libre. En la hoja «Nueva reserva», toca «Bloquear esta fecha».
2. Elige «Salón Jardín Demo», escribe «Motivo» `Fumigación` y toca «Bloquear fecha».
3. Toca «Cerrar» y mira el día.
4. Abre el evento del Jardín que creaste para esa fecha y toca «Apartar».
5. Toca la fecha del evento Apartado, «Bloquear esta fecha», escribe «Motivo» `Mantenimiento` y toca «Bloquear fecha».
6. En la Terraza, bloquea otra fecha de `09:00` a `12:00` con «Motivo» `Pintura`.
7. Aparta un evento de la Terraza ese día de `12:30` a `14:00`, y otro de `13:00` a `14:00`.

**Resultado esperado:** Paso 1: se abre «Bloquear fecha» con la fecha larga; en el Jardín dice «Se bloquea el día completo.» y no pide horas. Paso 2: mientras se envía, el botón dice «Bloqueando…»; después «Fecha bloqueada» y «<fecha larga> queda bloqueada en Salón Jardín Demo.». Paso 3: el día trae el punto de «Bloqueo» y, al tocarlo, la hoja lista «Fumigación» con «Bloqueo · Salón Jardín Demo». Paso 4: «Salón Jardín Demo ya está ocupado el …». Paso 5: «Salón Jardín Demo ya está ocupado el …» y el «Motivo» sigue escrito. Paso 6: en la Terraza el formulario pide el cuadro «Horario». Paso 7: el de `12:30` choca (su montaje de 60 minutos empieza a las 11:30) con «Salón Terraza Demo ya está ocupado el …»; el de `13:00` se aparta (su montaje empieza a las 12:00, justo cuando termina el bloqueo, que no lleva montaje ni limpieza).

### QA-CAL-19 — Quitar un bloqueo

| Campo        | Valor                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                              |
| Cubre        | [CAL-RN-21](../../funciones/calendario-y-disponibilidad.md#reglas)                                                                                |
| Rol          | Administrador                                                                                                                                     |
| Dispositivo  | Ambos                                                                                                                                             |
| Automatizado | parcial: `tests/e2e/quick-capture.spec.ts` (el aviso, «No, conservar» y «Sí, quitar bloqueo»; no la falla de red), `tests/db/admin-block.test.ts` |

**Precondición:** un bloqueo `Fumigación` en el Jardín (QA-CAL-18), con un evento Apartado del Jardín en otra fecha y el evento Cotizado del Jardín cuya fecha de interés es la del bloqueo (el que no pudo apartarse en QA-CAL-18, paso 4).

**Pasos:**

1. En «Calendario», toca el día bloqueado.
2. Junto al bloqueo, toca «Quitar bloqueo».
3. Toca «No, conservar». Repite pulsando Esc y tocando el fondo atenuado.
4. Toca otra vez «Quitar bloqueo». Pon la red en «Sin conexión» y toca «Sí, quitar bloqueo».
5. Restablece la red y toca «Sí, quitar bloqueo».
6. Abre el evento Cotizado de esa fecha y toca «Apartar».

**Resultado esperado:** Paso 2: aparece una ventana al centro, con el fondo atenuado, con «¿Quitar este bloqueo?» y un resumen que incluye «Fumigación», el salón y la fecha, y termina con «La fecha queda libre para apartar.», con los botones «Sí, quitar bloqueo» y «No, conservar». Paso 3: se cierra la ventana y el bloqueo sigue; la hoja del día sigue abierta, también con Esc y con el toque en el fondo. Paso 4: «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.» y el bloqueo sigue. Paso 5: mientras se envía, «Quitando…»; después el bloqueo desaparece de la hoja del día, que sigue abierta con el evento Cotizado («Pendiente · Salón Jardín Demo»), porque ese día ya no está bloqueado pero tampoco está libre (si no hubiera ningún evento ese día, se abriría «Nueva reserva»). El evento Apartado no se toca. Paso 6: el Cotizado se aparta sin choque.

### QA-CAL-20 — Un bloqueo no libera un apartado vencido que el worker no ha liberado

| Campo        | Valor                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                  |
| Cubre        | [CAL-RN-22](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-10](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Administrador                                                                                                                           |
| Dispositivo  | Escritorio                                                                                                                              |
| Automatizado | parcial: `tests/db/admin-block.test.ts`, `tests/db/expire-hold.test.ts`                                                                 |

**Precondición:** requiere esperar o datos preparados (H-40): un evento Apartado sin abonos con el vencimiento forzado en la base local (Preparación, apartado 4), con el worker apagado.

**Pasos:**

1. Con el worker apagado, abre «Calendario» en esa fecha, toca el día y «Bloquear esta fecha».
2. Escribe «Motivo» `Pruebas` y toca «Bloquear fecha».
3. Arranca el worker (`pnpm worker`), espera 2 minutos y repite los pasos 1 y 2.

**Resultado esperado:** Paso 2: «Salón Jardín Demo ya está ocupado el …»: el apartado vencido sigue ocupando hasta que el worker lo venza. Paso 3: el evento pasa a «Vencido» y esta vez el bloqueo se guarda con «Fecha bloqueada».

### QA-CAL-21 — Un salón por turnos no admite apartar ni bloquear

| Campo        | Valor                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                    |
| Cubre        | [CAL-RN-24](../../funciones/calendario-y-disponibilidad.md#reglas) · [CFG-RN-07](../../funciones/configuracion.md#reglas) |
| Rol          | Administrador                                                                                                             |
| Dispositivo  | Escritorio                                                                                                                |
| Automatizado | parcial: `tests/db/hold-event.test.ts`, `tests/db/admin-block.test.ts`                                                    |

**Precondición:** requiere datos preparados: un salón «Salón Turnos Demo» por turnos, que la pantalla no permite crear (H-15), asignado al Administrador Prueba, con un borrador. Lo carga un programador en la base local. Para el paso 3: ningún otro salón del Administrador admite bloqueos (un Administrador con solo ese salón).

**Pasos:**

1. Abre el borrador de «Salón Turnos Demo» y toca «Pagos».
2. Mira el borrador de otro salón del Administrador para comparar.
3. Con el Administrador que solo tiene el salón por turnos, toca un día en «Calendario» y «Bloquear esta fecha».

**Resultado esperado:** Paso 1: «Este salón todavía no admite apartados desde la app.» y no hay botón «Apartar». Paso 3: «Ningún salón admite bloqueos desde la app todavía.».

### QA-CAL-22 — Las acciones que el Vendedor no tiene

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Cubre        | [CAL-RN-05](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-12](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-13](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-15](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-17](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-18](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-20](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-21](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Automatizado | parcial: `tests/db/hold-lifecycle.test.ts`, `tests/db/reschedule-event.test.ts`, `tests/db/cancel-event.test.ts`, `tests/db/complete-event.test.ts`, `tests/db/admin-block.test.ts` (el servicio rechaza al Vendedor)                                                                                                                                                                                                                                                                                                                                                 |

**Precondición:** requiere esperar o datos preparados (Preparación, apartado 4, último párrafo): un evento Apartado, uno Confirmado y uno Confirmado de fecha pasada del Jardín, y un bloqueo en el Jardín.

**Pasos:**

1. Como Vendedor Prueba, abre el evento Apartado y toca «Pagos».
2. Repite con el Confirmado y con el Confirmado de fecha pasada.
3. Baja hasta el final de cada uno de los tres eventos.
4. En «Calendario», toca el día del bloqueo y el de un día con eventos.
5. Escribe `/calendario?dia=` y una fecha con `&bloqueo=1` en la barra de direcciones.

**Resultado esperado:** Pasos 1 y 2: en «Pagos» no hay botón «Registrar abono» ni «Extender apartado» ni «Confirmar sin anticipo», y en «Acciones» no hay «Reprogramar» ni «Marcar realizado». Paso 3: no hay «Cancelar evento». Paso 4: la hoja del día trae «Nueva reserva» y no «Bloquear esta fecha»; junto al bloqueo no hay «Quitar bloqueo». Paso 5: no se abre el formulario «Bloquear fecha»; se ve la hoja normal del día.

### QA-CAL-23 — Apartar sin conexión

| Campo        | Valor                                                                                |
| ------------ | ------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                               |
| Cubre        | [CAL-RN-05](../../funciones/calendario-y-disponibilidad.md#reglas) · D-25            |
| Rol          | Vendedor (Salón Jardín Demo)                                                         |
| Dispositivo  | Móvil 390×844                                                                        |
| Automatizado | sí: `tests/e2e/v2-correcciones.spec.ts` (C-8, el reintento reutiliza la misma clave) |

**Precondición:** un evento Cotizado del Jardín con `10000`.

**Pasos:**

1. Abre el evento y toca «Pagos».
2. Pon la red en «Sin conexión» y toca «Apartar».
3. Restablece la red y toca «Apartar» otra vez.
4. Recarga y abre «Historial».

**Resultado esperado:** Paso 2: «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.», el botón vuelve a poder tocarse y la pantalla no dice que se apartó. Paso 3: el evento queda «Apartado». Paso 4: una sola «Fecha apartada» y un solo vencimiento.

### QA-CAL-24 — Calendario con muchos eventos y nombres largos

| Campo        | Valor                                                                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                        |
| Cubre        | [CAL-RN-01](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-03](../../funciones/calendario-y-disponibilidad.md#reglas) · [CAL-RN-04](../../funciones/calendario-y-disponibilidad.md#reglas) · D-25 · CA-25 |
| Rol          | Administrador                                                                                                                                                                                                               |
| Dispositivo  | Ambos                                                                                                                                                                                                                       |
| Automatizado | parcial: `tests/e2e/layout-mobile.spec.ts` (a 390 px, con pocos datos)                                                                                                                                                      |

**Precondición:** un cliente con el nombre `Cliente Con Un Nombre Largo Para Revisar Que Todo Se Acomode Bien En La Pantalla` (80 caracteres) y 10 borradores suyos en el Jardín, uno por día en 10 días distintos (la captura no admite dos en el mismo día); además, 30 eventos repartidos en los próximos 60 días. Crear 40 eventos a mano es lento: calcula un buen rato, o reparte el trabajo entre varias personas.

**Pasos:**

1. Con la red en «3G lenta», abre «Calendario». Quita la limitación.
2. Toca un día con varios elementos (por ejemplo, uno que tenga un evento y un bloqueo) y baja por la hoja.
3. Toca «Agenda» y baja por toda la lista.
4. Repite en móvil (390×844) y en escritorio (1280 o más).
5. En un mes sin ningún evento, abre `/calendario?mes=` y ese mes.
6. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga «Calendario» y vuelve a levantarlo al terminar con `docker compose --profile dev start postgres`.

**Resultado esperado:** Paso 1: la página aparece completa al terminar de cargar. Paso 2: en móvil, la hoja se desplaza dentro de su espacio y no tapa el menú de abajo; los 10 nombres largos se parten en líneas y cada fila se puede tocar. En escritorio, la hoja queda a la derecha del mes. Paso 3: la lista completa se desplaza; los nombres largos se parten y la fecha no se corta. En ninguno de los dos tamaños hay desplazamiento horizontal de la página. Paso 5: todos los días se ven libres, sin puntos. Paso 6: con la base detenida no se ve el calendario a medias; se ve una pantalla de error. Hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next, porque el layout de la aplicación consulta la sesión fuera del límite de `error.tsx` (H-48); anota lo que ves. Al levantar la base y recargar vuelve el calendario.
