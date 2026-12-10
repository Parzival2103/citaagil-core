# Casos de QA: panel y reportes

> Estado: Disponible (V0–V8; r27: resultado del mes) · Revisado: 2026-11-26 contra `55ef2c8` · Fuente: spec §4.2, §7.2 (Inicio, Reportes, Onboarding), §8.5, CA-8; catálogo de [panel y reportes](../../funciones/panel-y-reportes.md); manuales del [vendedor](../../manual/vendedor.md), del [administrador](../../manual/administrador.md) y del [propietario](../../manual/propietario.md); [permisos](../permisos.md)

Casos de Inicio y de Reportes. QA-REP-01 a QA-REP-06 recorren la pantalla de entrada. QA-REP-07 a QA-REP-16 copian los diez casos de uso del alcance de V7. La franja «Primeros pasos» del Propietario (REP-RN-11) se prueba en [Onboarding](onboarding.md), QA-ONB-08. Prepara el entorno con [Preparación](../preparacion.md): un usuario por rol, «Salón Jardín Demo» y «Salón Terraza Demo», con el Vendedor Prueba asignado solo al Jardín y el Administrador Prueba a los dos.

### QA-REP-01 — Inicio del Vendedor: tarjeta de fecha y su único salón

| Campo        | Valor                                                                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                            |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas)                |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                    |
| Dispositivo  | Ambos                                                                                                                           |
| Automatizado | parcial: `tests/e2e/v5.5-front.spec.ts` (Inicio, con un salón) y `tests/e2e/layout-mobile.spec.ts` (recorre `/inicio` en móvil) |

**Precondición:** sesión abierta del Vendedor Prueba.

**Pasos:**

1. Entra por `/login`. Llegas a Inicio.
2. Escribe la raíz del sitio (la dirección sin ninguna ruta) en la barra de direcciones.
3. Lee el título, la línea de debajo y la tarjeta de fecha.
4. Lee el menú.

**Resultado esperado:** Paso 1 y 2: la raíz lleva a Inicio. Paso 3: el título «Inicio»; debajo, el nombre del único salón; una tarjeta con el mes y el día de la semana abreviados, el día grande, «Hoy», el día largo y un icono, que abre el calendario sin iniciar una reserva. La cifra «Eventos del mes» y su número; la tarjeta abre el mes. No aparece la explicación «Borradores, cotizados, apartados, confirmados y realizados». Paso 4: en el celular el menú de abajo trae «Inicio», «Calendario», «Clientes», «Cobros» y «Más»; la cuenta se cierra con el icono de persona y «Cerrar sesión». No trae «Empresa», «Apariencia», «Salones» ni «Equipo» en esa barra.

**Negativos:**

- Sin sesión, abrir `/inicio` lleva a `/login`.

### QA-REP-02 — Inicio del Administrador con dos salones

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                           |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Administrador (los dos salones)                                                                                  |
| Dispositivo  | Ambos                                                                                                            |
| Automatizado | no                                                                                                               |

**Precondición:** sesión abierta del Administrador Prueba con los dos salones.

**Pasos:**

1. Abre Inicio.
2. Lee el título y el selector de salón de arriba.
3. Lee el menú.

**Resultado esperado:** El título «Inicio». El selector de arriba dice «Todos los salones» o el salón elegido; con «Todos los salones», la cifra y las listas suman los dos salones. La tarjeta de fecha muestra la fecha de hoy. En el celular el menú de abajo trae «Inicio», «Calendario», «Clientes», «Cobros» y «Más», sin Configuración. La sesión se cierra con el icono de persona y «Cerrar sesión».

### QA-REP-03 — Inicio del Propietario: todos los salones, también los nuevos

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                           |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [ACC-RN-02](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Propietario                                                                                                      |
| Dispositivo  | Ambos                                                                                                            |
| Automatizado | no                                                                                                               |

**Precondición:** sesión del Propietario Prueba con los dos salones creados.

**Pasos:**

1. Abre Inicio y lee el título, la tarjeta de fecha y el selector de salón.
2. En «Salones» crea «Salón Extra Demo» (Capacidad `50`, «Día completo», montaje y limpieza `0`) con «Crear salón».
3. Vuelve a Inicio desde el menú.

**Resultado esperado:** Paso 1: el título «Inicio» y la tarjeta de fecha; el selector de arriba incluye «Todos los salones», «Salón Jardín Demo» y «Salón Terraza Demo». En la computadora el menú izquierdo trae «Inicio», «Calendario», «Citas», «Clientes», «Cobros», «Reportes», «Mensajes», «Comisiones» y «Configuración». En el celular, Configuración está en «Más». Paso 3: el selector incluye «Salón Extra Demo» sin haber asignado nada a nadie.

### QA-REP-04 — Inicio sin salones

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                           |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Administrador (sin salones asignados)                                                                            |
| Dispositivo  | Ambos                                                                                                            |
| Automatizado | no                                                                                                               |

**Precondición:** un «Administrador Sin Salones» creado en «Equipo» sin marcar ningún salón.

**Pasos:**

1. Entra como ese Administrador.
2. Lee el título y la línea de debajo.

**Resultado esperado:** El título «Inicio» y, debajo, «Sin salones asignados». Ve el menú de siempre, pero sin actividad de ningún salón (ver QA-ACC-09).

### QA-REP-05 — Inicio muestra las cifras del mes y Reportes está en Más

| Campo        | Valor                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                              |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-02](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Propietario; repetir con Administrador y Vendedor                                                                 |
| Dispositivo  | Ambos                                                                                                             |
| Automatizado | parcial: `tests/e2e/v7-reportes.spec.ts` (vendedor sin la tarjeta)                                                |

**Precondición:** una instalación con eventos y abonos (por ejemplo, los de los casos de [Pagos y saldo](pagos-y-saldo.md)).

**Pasos:**

1. En Inicio, lee las tarjetas, la nota de la de pendiente y la sección «Pendientes».
2. Abre «Calendario» o «Clientes» y abre «Más».
3. Escribe en la barra de direcciones `/reportes`.
4. Como Propietario, escribe `/prototipo/inicio` y lee el encabezado.

**Resultado esperado:** Paso 1: «Eventos del mes», «Próximas citas» y «Próximos eventos». La tarjeta de «Eventos del mes» abre el calendario; no hay un botón «Ver». El Propietario y el Administrador ven además «Cobrado de eventos del mes», «Resultado del mes» y «Pendiente a 30 días», sin la frase «Cuenta desde hoy»; no ven «Ventas por vendedor» en Inicio. El Vendedor no ve esas tres tarjetas ni «Pendientes». No hay gráficas. Paso 2: en el teléfono, «Más» incluye «Reportes» para el Propietario y el Administrador, justo después de «Citas», y no lo incluye para el Vendedor. En escritorio esos destinos están en la barra lateral y «Más» no está. El Vendedor no ve «Cobros» ni «Más» en la barra inferior: ve «Citas» y, en Max, «Comisiones». Paso 3: el Propietario y el Administrador ven el título «Reportes»; el Vendedor ve página no encontrada. Paso 4: si tu instalación está en modo `dev` o `rehearsal`, se ve una propuesta visual con datos de ejemplo que no es la pantalla del producto; en una instalación de producción, esa propuesta no se muestra.

### QA-REP-06 — Inicio con nombres largos, red lenta y base detenida

| Campo        | Valor                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                     |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · D-25 · CA-25                                                     |
| Rol          | Propietario                                                                                                                |
| Dispositivo  | Ambos                                                                                                                      |
| Automatizado | parcial: `tests/e2e/v5.5-front.spec.ts` (Inicio a 390 px) y `tests/e2e/layout-mobile.spec.ts` (recorre `/inicio` en móvil) |

**Precondición:** un usuario con el nombre `Usuario Con Un Nombre Largo Para Revisar Que Todo Se Acomode Bien Ahora` (80 caracteres) y el Propietario con 12 salones de nombres largos de 60 caracteres (créalos en «Salones»; es lento: reduce a 6 y anótalo).

**Pasos:**

1. Con la red en «3G lenta», entra como ese usuario y abre Inicio. Quita la limitación.
2. Lee el título y la línea del salón.
3. Como Propietario, abre Inicio y comprueba el selector de salón.
4. Repite en móvil (390×844) y en escritorio (1280 o más).
5. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga Inicio y vuélvelo a levantar al terminar con `docker compose --profile dev start postgres`.

**Resultado esperado:** Paso 1: antes de la cabecera puede verse el esqueleto de carga (título y tarjeta); después la página aparece completa. Paso 2: el nombre largo se parte en líneas y no se corta; la tarjeta de fecha no desborda. Paso 3: el selector incluye los nombres completos y el alcance no se repite en la cabecera. En ninguno de los dos tamaños hay desplazamiento horizontal de la página. Paso 5: con la base detenida se ve una pantalla de error; hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next (H-48); anota lo que ves. Al levantar la base y recargar vuelve Inicio.

### QA-REP-07 — Reportes abre en el mes en curso y el flujo se separa por método

| Campo        | Valor                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                              |
| Cubre        | [REP-RN-06](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-10](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Propietario                                                                                                       |
| Dispositivo  | Ambos                                                                                                             |
| Automatizado | parcial: `tests/e2e/v7-reportes.spec.ts` (siete bloques y una descarga, a 390 px y a 1280 px)                     |

**Precondición:** sesión del Propietario. Hay al menos un movimiento en el mes en curso o en octubre.

**Pasos:**

1. En «Calendario», toca «Más» y luego «Reportes».
2. Lee el mes que aparece en el selector, entre «Mes anterior» y «Mes siguiente».
3. Toca «Mes anterior» o «Mes siguiente», o elige «octubre 2026» en el selector de mes.
4. Lee el bloque «Flujo de caja».

**Resultado esperado:** Paso 2: el mes es el de hoy. Paso 4: ves Efectivo, Transferencia, Depósito u otro y Total, con entradas, salidas y neto. La definición dice «Dinero que entró y salió en el mes, por la fecha de cada movimiento, en total y por método.». Cada bloque tiene «Exportar CSV». El flujo tiene además «Exportar movimientos».

**Negativos:**

- No hay gráficas.
- Sin movimientos en el mes, el bloque dice «No hay movimientos en este periodo» y ofrece «Registrar movimiento». No muestra la tabla en cero.

### QA-REP-08 — Un evento de noviembre cobrado en octubre cae en dos meses distintos

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                        |
| Cubre        | [REP-RN-05](../../funciones/panel-y-reportes.md#reglas) · CA-8                                              |
| Rol          | Propietario                                                                                                 |
| Dispositivo  | Escritorio ≥1280                                                                                            |
| Automatizado | parcial: `tests/db/reports-sales.test.ts` (reparto octubre/noviembre; la anulación posterior solo está ahí) |

**Precondición:** un evento confirmado o realizado con fecha en noviembre y un abono cuya fecha efectiva cae en octubre. Anota el nombre del cliente y el importe del abono.

**Pasos:**

1. Abre «Reportes» y pasa a «octubre 2026». Lee «Flujo de caja» y «Venta contratada».
2. Pasa a «noviembre 2026». Lee otra vez los dos bloques.

**Resultado esperado:** El abono aparece en el flujo de caja de octubre y no en el de noviembre. El evento aparece en la venta contratada de noviembre y no en la de octubre. La definición de la venta dice «Lo contratado de eventos confirmados o realizados cuya fecha cae en el mes.».

Anular ese abono en noviembre y comprobar que el flujo de octubre no cambia no es un paso de esta pantalla: «Anular abono» no admite una fecha futura. Si hoy sigue siendo octubre, fechar la anulación en noviembre haría fallar el caso. Esa comprobación vive solo en `tests/db/reports-sales.test.ts`.

### QA-REP-09 — La venta del mes sigue al vendedor actual y la comisión se queda en el evento

| Campo        | Valor                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                              |
| Cubre        | [REP-RN-02](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-05](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Propietario                                                                                                       |
| Dispositivo  | Ambos                                                                                                             |
| Automatizado | parcial: `tests/db/reports-sales.test.ts`                                                                         |

**Precondición:** en el mes que vas a abrir hay un evento confirmado o realizado con vendedor y con comisión ya anotada. Anota el contratado y el nombre del vendedor.

**Pasos:**

1. Abre «Reportes» en ese mes. Lee «Venta contratada» y «Ventas por vendedor».
2. En Inicio, busca una tarjeta «Ventas por vendedor».
3. En el evento, cambia el vendedor y vuelve a «Ventas por vendedor» y a «Resultado operativo».

**Resultado esperado:** La venta contratada es la suma de lo contratado de los confirmados o realizados de ese mes, con el número de eventos. «Ventas por vendedor» agrupa esa misma venta; la definición dice «Esa misma venta, agrupada por el vendedor que el evento tiene ahora.». Inicio no tiene esa tarjeta. Después del cambio, el importe pasa al vendedor nuevo. La comisión anotada sigue en la fila de ese evento en «Resultado operativo».

**Negativos:**

- Un apartado, una cotización o un borrador de ese mes no entra en la suma.
- Sin eventos contratados en el mes, «Venta contratada» dice «No hay eventos en este periodo» y ofrece «Nuevo evento». «Ventas por vendedor» dice «No hay ventas por vendedor».

### QA-REP-10 — El resultado operativo deja fuera la renta y el pago al vendedor

| Campo        | Valor                                                   |
| ------------ | ------------------------------------------------------- |
| Prioridad    | alta                                                    |
| Cubre        | [REP-RN-08](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Propietario                                             |
| Dispositivo  | Ambos                                                   |
| Automatizado | parcial: `tests/db/reports-sales.test.ts`               |

**Precondición:** un evento confirmado del mes con abonos cobrados, un gasto de ese evento y comisión anotada. Si puedes, registra también un gasto general y un pago de comisión a ese vendedor.

**Pasos:**

1. Abre «Reportes» en el mes del evento y lee «Resultado operativo».
2. Abre el evento y compara lo cobrado, los gastos del evento y la comisión que muestra el reporte.

**Resultado esperado:** El bloque se llama «Resultado operativo», nunca «utilidad». La definición dice «Lo cobrado del evento, menos sus gastos, menos la comisión generada.». La fila del evento usa lo que el cliente ha pagado, menos lo gastado en ese evento, menos la comisión anotada. No incluye la renta del local ni el pago que ya se le hizo al vendedor. El gasto general no está en esa fila; aparece en el pie, en «Gastos sin evento del mes», y el pie cierra con «Resultado del mes» (ver QA-REP-18).

**Negativos:**

- Sin eventos en el mes, el bloque dice «No hay resultado en este periodo» y conserva la definición.

### QA-REP-11 — La ocupación cuenta días vendidos y días que se podían vender

| Campo        | Valor                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                       |
| Cubre        | [REP-RN-09](../../funciones/panel-y-reportes.md#reglas) · [CAL-RN-20](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Propietario                                                                                                                  |
| Dispositivo  | Ambos                                                                                                                        |
| Automatizado | parcial: `tests/db/reports-occupancy.test.ts` y `tests/unit/reports-domain.test.ts`                                          |

**Precondición:** «Salón Jardín Demo» en día completo, con un evento confirmado o realizado en el mes. Si existe un salón «Por turnos», úsalo en el paso 3. Si no, anótalo y salta ese paso.

**Pasos:**

1. Abre «Reportes» en ese mes y lee «Ocupación» del Jardín.
2. Bloquea un día entero del mismo mes sin evento y vuelve a leer la ocupación. Quita el bloqueo al terminar.
3. Elige el salón por turnos y lee su fila.

**Resultado esperado:** La definición dice «Fechas con un evento confirmado o realizado, entre los días del mes que se podían vender.». El Jardín muestra «N de M» y un porcentaje entero. El día bloqueado entero deja de contar como vendible. Un bloqueo de unas horas no. El salón por turnos dice «Este salón se renta por turnos y todavía no se aparta desde la app.» y no muestra porcentaje. Con «Todos» hay una fila por salón, sin un promedio único.

**Negativos:**

- Si un mes no tiene días vendibles, dice «Sin días vendibles» y el porcentaje queda vacío.
- Sin fechas vendidas, y sin salón por turnos ni mes sin días vendibles, el bloque dice «No hay eventos en este periodo» en lugar de filas en cero.

### QA-REP-12 — En Inicio, lo de 7 días está dentro de lo de 30 y un abono en revisión no lo baja

| Campo        | Valor                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                                     |
| Cubre        | [REP-RN-02](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-07](../../funciones/panel-y-reportes.md#reglas) · [PAG-RN-16](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Propietario                                                                                                                                                              |
| Dispositivo  | Ambos                                                                                                                                                                    |
| Automatizado | parcial: `tests/db/reports-pending.test.ts` y `tests/e2e/v7-reportes.spec.ts`                                                                                            |

**Precondición:** un apartado o un confirmado con saldo, con fecha de hoy o de los próximos 6 días, y otro con fecha entre el día 8 y el día 30. Anota lo que falta cobrar. Deja un abono de uno de ellos en revisión.

**Pasos:**

1. Abre Inicio y lee «Pendiente a 30 días».
2. Abre esa tarjeta.
3. En Reportes, cambia de mes y vuelve a leer «Pendiente a 7 y 30 días».
4. Compara «A 7 días» con «A 30 días» y con el saldo del evento cuyo abono sigue en revisión.

**Resultado esperado:** En Inicio la tarjeta muestra solo el importe a 30 días, sin la frase «Cuenta desde hoy», y sigue visible aunque la cifra sea cero. Abrirla lleva a Reportes. Ahí se ven «A 7 días» y «A 30 días». Lo de 7 días es menor o igual que lo de 30. Cambiar el mes no mueve esas dos cifras. El abono que sigue en revisión no las baja. La definición dice «Lo que falta cobrar de apartados y confirmados desde hoy, a 7 y a 30 días.».

**Negativos:**

- Sin eventos con saldo en la ventana, el bloque dice «No hay saldos pendientes» y no muestra «A 7 días» ni «A 30 días» en cero.

### QA-REP-13 — Inicio avisa el apartado con dinero, el anticipo corto y el PDF que falló

| Campo        | Valor                                                                 |
| ------------ | --------------------------------------------------------------------- |
| Prioridad    | alta                                                                  |
| Cubre        | [REP-RN-04](../../funciones/panel-y-reportes.md#reglas) · D-14 · CA-3 |
| Rol          | Propietario; repetir con Administrador                                |
| Dispositivo  | Ambos                                                                 |
| Automatizado | parcial: `tests/db/reports-pending.test.ts`                           |

**Precondición:** con un plan que incluye documentos (Plus o Max), prepara uno de cada uno si puedes: un apartado vencido que ya tiene un abono cobrado, un confirmado que no cubre el anticipo y un documento que dice «No se pudo generar». Si falta alguno, anótalo y comprueba solo los que existan.

**Pasos:**

1. Abre Inicio, con un salón elegido si tienes varios, y lee «Pendientes».
2. Toca «Apartado vencido con abono».
3. Vuelve y toca «Confirmado con anticipo insuficiente».
4. Vuelve y toca «No se pudo generar».

**Resultado esperado:** Cada aviso es una fila, con el cliente y la fecha. Los dos primeros abren el evento. El del PDF muestra el tipo, el cliente y la fecha, y abre el evento en Documentos. No aparece la sección si no hay ninguno.

**Negativos:**

- Con Documentos apagado, no hay fila «No se pudo generar».
- El Vendedor no ve «Pendientes» (QA-REP-15).

### QA-REP-14 — El administrador no ve gastos generales ni pagos de comisión

| Campo        | Valor                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                              |
| Cubre        | [REP-RN-06](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-10](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Administrador (los dos salones); contrastar con el Propietario                                                    |
| Dispositivo  | Ambos                                                                                                             |
| Automatizado | parcial: `tests/db/reports-export.test.ts`                                                                        |

**Precondición:** el Propietario registró un gasto general y un pago de comisión en el mes. El Administrador tiene asignados los dos salones de prueba y no un tercero, si existe.

**Pasos:**

1. Como Propietario, abre «Reportes» con «Todos» y anota el flujo del mes y si ves el gasto general y el pago de comisión.
2. Entra como Administrador, abre «Reportes» con «Todos» y lee el mismo mes.
3. Elige un solo salón y vuelve a leer el flujo.
4. Toca «Exportar CSV» del flujo.

**Resultado esperado:** El Administrador ve solo sus salones. No ve el gasto general ni el pago de comisión, ni con «Todos» ni con un salón. El archivo que descarga tampoco los trae ni trae salones que no tiene. El Propietario, con «Todos», sí ve esos dos.

### QA-REP-15 — El vendedor no ve Reportes, ni esas tarjetas, ni esos pendientes

| Campo        | Valor                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                        |
| Cubre        | [REP-RN-02](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-04](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-10](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                |
| Dispositivo  | Ambos                                                                                                                                                                       |
| Automatizado | sí: `tests/e2e/v7-reportes.spec.ts` (sin entrada y sin la tarjeta)                                                                                                          |

**Precondición:** sesión del Vendedor Prueba. El Propietario sí tiene pendientes y la tarjeta de pendiente.

**Pasos:**

1. Abre Inicio y lee las tarjetas y «Pendientes».
2. Abre «Más».
3. Escribe `/reportes`.
4. Si conoces la dirección de un archivo CSV de Reportes, ábrela con esta sesión.

**Resultado esperado:** No ves «Cobrado de eventos del mes», «Resultado del mes», «Pendiente a 7 y 30 días» ni «Pendientes». «Más» no trae «Reportes». `/reportes` es página no encontrada. La descarga no entrega archivo.

### QA-REP-16 — Exportar abre por columnas y el de movimientos trae la fecha de captura

| Campo        | Valor                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                |
| Cubre        | [REP-RN-10](../../funciones/panel-y-reportes.md#reglas) · D-20                                                                                                                      |
| Rol          | Propietario                                                                                                                                                                         |
| Dispositivo  | Ambos                                                                                                                                                                               |
| Automatizado | parcial: `tests/db/reports-export.test.ts`, `tests/unit/reports-domain.test.ts`, `tests/unit/reportes-page.test.ts` y `tests/e2e/v7-reportes.spec.ts` (el paso en iPhone es manual) |

**Precondición:** en octubre hay al menos un movimiento capturado hoy, o en otro día, con fecha efectiva de ese mes. Excel en español, o un editor que respete el punto y coma.

**Pasos:**

1. Abre «Reportes» en «octubre 2026».
2. En «Flujo de caja», toca «Exportar CSV» y abre el archivo.
3. Toca «Exportar movimientos» y abre ese archivo.
4. En «Pendiente a 7 y 30 días», toca «Exportar CSV» y lee el nombre del archivo.
5. En un iPhone con la app instalada en la pantalla de inicio (modo PWA), abre «Reportes», toca «Exportar CSV» en «Flujo de caja» y elige «Guardar en Archivos» (o el destino que prefieras) en la hoja que aparece. Toca también «Exportar movimientos».

**Resultado esperado:** Cada descarga ocurre sin salir de «Reportes»: la pantalla sigue en el mismo mes. Excel muestra columnas, no una sola celda con todo el renglón. Los importes traen dos decimales y coma decimal. El de movimientos incluye la columna «fecha de captura», distinta de la fecha efectiva, de modo que un registro hecho hoy con fecha del mes pasado se distingue. El archivo del pendiente se llama con el día de hoy, no con el mes elegido. Un bloque en cero igual descarga archivo, con sus filas en cero o solo el encabezado si la lista está vacía. En el iPhone con la app instalada, la hoja de compartir con el CSV aparece sobre «Reportes»; al guardar o cerrarla la app sigue en «Reportes», con el menú inferior visible, sin cerrar ni volver a abrir la app. Mientras se prepara el archivo, el botón dice «Preparando…».

**Negativos:**

- Sin sesión, la descarga no entrega el archivo.
- Con un rango ilegible en la dirección, la respuesta dice «Indica un rango de fechas válido». El pendiente ignora ese rango.
- Si la descarga falla (por ejemplo, sin conexión o con la sesión vencida), el motivo aparece en rojo debajo del botón, en «Reportes»; no se abre ninguna pantalla con texto técnico.

### QA-REP-17 — Inicio muestra «Cobrado de eventos del mes» y «Resultado del mes» según el plan

| Campo        | Valor                                                                                                                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                         |
| Cubre        | [REP-RN-12](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-13](../../funciones/panel-y-reportes.md#reglas) · [CAJ-RN-19](../../funciones/caja-gastos-cobros.md#reglas) · CA-8 · CA-13 |
| Rol          | Propietario; repetir con Administrador y Vendedor                                                                                                                                            |
| Dispositivo  | Ambos                                                                                                                                                                                        |
| Automatizado | parcial: `tests/unit/home-kpis.test.ts`, `tests/db/reports-lens.test.ts` y `tests/e2e/cobros-resultado-del-mes.spec.ts`                                                                      |

**Precondición:** en Max, un evento del mes en curso con abonos, un gasto del evento y comisión generada, y un anticipo de un evento del mes siguiente cobrado este mes. Quien opera puede reiniciar con `PLAN=plus`.

**Pasos:**

1. Como Propietario, en Max, abre «Inicio» y lee las tarjetas.
2. Toca «Cobrado de eventos del mes».
3. Compara las cifras con el resumen de «Cobros» → «Movimientos» del mes en curso.
4. Con quien opera en Plus, abre otra vez «Inicio».
5. Entra como Vendedor y abre «Inicio».

**Resultado esperado:** Paso 1: ves «Cobrado de eventos del mes» (lo cobrado de los eventos del mes, sin el anticipo del evento del mes siguiente), «Resultado del mes» y «Pendiente a 30 días»; ya no hay «Cobros del mes» ni «Flujo neto del mes». Paso 2: lleva a «Cobros» → «Movimientos». Paso 3: las dos cifras coinciden con el resumen. Paso 4: en Plus solo está «Cobrado de eventos del mes», aunque el plan no incluya Reportes; no está «Resultado del mes» ni «Pendiente a 30 días». Paso 5: el Vendedor no ve ninguna de las tres tarjetas.

**Negativos:**

- Con un solo salón elegido en el selector, las cifras son las de ese salón y siguen coincidiendo con «Cobros» para ese mismo salón.

### QA-REP-18 — Reportes: el flujo de caja y el pie de resultado del mes coinciden con Inicio

| Campo        | Valor                                                                                                                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                         |
| Cubre        | [REP-RN-06](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-14](../../funciones/panel-y-reportes.md#reglas) · [CAJ-RN-19](../../funciones/caja-gastos-cobros.md#reglas) · CA-8 · CA-13 |
| Rol          | Propietario (Max); repetir con Administrador                                                                                                                                                 |
| Dispositivo  | Ambos                                                                                                                                                                                        |
| Automatizado | parcial: `tests/db/reports-sales.test.ts`, `tests/db/reports-lens.test.ts` y `tests/e2e/v7-reportes.spec.ts`                                                                                 |

**Precondición:** los datos de QA-REP-17 y un gasto sin evento con fecha de gasto en el mes en curso.

**Pasos:**

1. Abre «Reportes» en el mes en curso.
2. Lee el título del bloque de flujo y su tabla.
3. Lee el bloque «Resultado operativo» hasta el pie.
4. Compara «Resultado del mes» con la tarjeta de Inicio y con el resumen de «Cobros» → «Movimientos».

**Resultado esperado:** Paso 2: el bloque se llama «Flujo de caja» (ya no «Flujo del periodo») y cuenta por la fecha de cada movimiento, incluido el anticipo del evento del mes siguiente. Paso 3: debajo de las filas de los eventos hay «Gastos sin evento del mes» y «Resultado del mes». Paso 4: las tres cifras son la misma. El Administrador ve lo mismo solo de sus salones y no ve gastos generales.

**Negativos:**

- En un mes sin eventos con dinero, gastos ni comisión, y sin gastos sin evento, el bloque dice «No hay resultado en este periodo» y no muestra el pie.

### QA-REP-19 — Avisos de garantía y resultado operativo

| Campo        | Valor                                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                              |
| Cubre        | [REP-RN-15](../../funciones/panel-y-reportes.md#reglas) · [REP-RN-16](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Propietario                                                                                                       |
| Dispositivo  | Ambos                                                                                                             |
| Automatizado | parcial: `tests/db/guarantee-queue.test.ts`                                                                       |

**Precondición:** una garantía en custodia de un evento de ayer y otra retenida en parte.

**Pasos:**

1. Abre Inicio.
2. Abre «Reportes» y exporta «Resultado operativo».

**Resultado esperado:** Inicio muestra «Garantías por devolver (1)»; el reporte y el CSV tienen la columna de garantías retenidas.

**Negativos:**

- El Vendedor no ve esos avisos.
