# QA

Esta carpeta es para quien prueba Cita Ágil. Reúne la preparación del entorno, la matriz de permisos y los casos de prueba manuales por área. Cada caso cita las reglas del [catálogo de funciones](../funciones/README.md) que comprueba y se escribe para ejecutarse sin leer la base de datos.

Un caso tiene prioridad `alta` si cubre el recorrido principal, dinero, permisos o la pérdida de una fecha; el resto es `normal`. Solo se ejecutan los casos de áreas **Disponibles**; los de áreas en construcción llevan la marca «no ejecutar». Las carreras de concurrencia, la idempotencia con clave repetida y el redondeo no se pueden reproducir a mano: se cubren solo con pruebas automáticas.

## Páginas

| Página                        | Para qué sirve                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| [Preparación](preparacion.md) | Levantar el entorno local, crear un usuario por rol y los datos mínimos de prueba   |
| [Permisos](permisos.md)       | Qué puede hacer, ver o no ver cada rol, acción por acción, para los casos negativos |
| [Ejecuciones](ejecuciones.md) | Registro de ejecuciones reales (fecha, commit, caso, resultado)                     |

## Casos por área

Cada archivo agrupa los casos de un área del [catálogo de funciones](../funciones/README.md). Los IDs son estables: `QA-<ÁREA>-NN`.

| Archivo                                                             | Estado                                                                   | Casos         |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------- |
| [Acceso y equipo](casos/acceso-y-equipo.md)                         | Disponible (V0)                                                          | 18 (`QA-ACC`) |
| [Configuración](casos/configuracion.md)                             | Disponible (V0, V0.5)                                                    | 20 (`QA-CFG`) |
| [Onboarding](casos/onboarding.md)                                   | Disponible (V8)                                                          | 8 (`QA-ONB`)  |
| [Clientes](casos/clientes.md)                                       | Disponible (V1, V2)                                                      | 15 (`QA-CLI`) |
| [Eventos y cotizaciones](casos/eventos-y-cotizaciones.md)           | Disponible (V1, V2, V3)                                                  | 20 (`QA-EVT`) |
| [Calendario y disponibilidad](casos/calendario-y-disponibilidad.md) | Disponible (V1, V2, V3)                                                  | 24 (`QA-CAL`) |
| [Pagos y saldo](casos/pagos-y-saldo.md)                             | Disponible (V3)                                                          | 23 (`QA-PAG`) |
| [Documentos](casos/documentos.md)                                   | Disponible (V4)                                                          | 24 (`QA-DCM`) |
| [Panel y reportes](casos/panel-y-reportes.md)                       | Disponible (V0–V8)                                                       | 16 (`QA-REP`) |
| [Operación](casos/operacion.md)                                     | Disponible (V0); En construcción (consola: WhatsApp y plantillas, 1.2.0) | 15 (`QA-OPE`) |
| [Recorrido completo](casos/recorrido-completo.md)                   | Disponible (V4)                                                          | 2 (`QA-REC`)  |
| [Citas](casos/citas.md)                                             | Disponible (V5)                                                          | 18 (`QA-CIT`) |
| [Mensajes de WhatsApp](casos/mensajes-whatsapp.md)                  | Disponible (V5); En construcción (conexión y avisos del sistema, 1.2.0)  | 42 (`QA-MSG`) |
| [Caja, gastos y cobros](casos/caja-gastos-cobros.md)                | Disponible (V6b)                                                         | 12 (`QA-CAJ`) |
| [Importación](casos/importacion.md)                                 | En construcción (importador)                                             | 1 (`QA-IMP`)  |
| [Página pública](casos/pagina-publica.md)                           | En construcción (página pública)                                         | 4 (`QA-PUB`)  |
| [Comisiones](casos/comisiones.md)                                   | Disponible (V6b)                                                         | 9 (`QA-COM`)  |
| [Interfaz](casos/interfaz.md)                                       | Disponible                                                               | 1 (`QA-INT`)  |

## Cómo usar los casos

Cada caso es un bloque con el mismo formato (el molde está en [la plantilla de casos](../plantillas/caso-qa.md)): título con su ID, una tabla de campos (prioridad, qué reglas y criterios cubre, rol, dispositivo y si ya lo cubre una prueba automática), la precondición, los pasos numerados con el texto exacto de los botones, el resultado esperado y los negativos.

1. Prepara el entorno con [Preparación](preparacion.md): un usuario por rol, los dos salones y el cliente «Ana Ejemplo». Lee la precondición del caso, porque algunos piden datos que no se pueden crear desde la pantalla y llevan «requiere esperar o datos preparados» (apartados vencidos, catálogo con paquetes, salones por turnos). Si no los puedes preparar, salta el caso y anótalo.
2. Entra con el rol del campo «Rol» y usa el dispositivo del campo «Dispositivo»: móvil es 390×844 y escritorio es 1280 o más. Si dice «Ambos», repite los pasos en los dos tamaños.
3. Sigue los pasos tal cual. Todo lo que se espera ver está en pantalla; no hace falta leer la base de datos.
4. Marca el caso como pasó solo si el resultado esperado y cada negativo ocurren con el texto exacto.

**Prioridad.** `alta` cubre el recorrido principal, dinero, permisos o la pérdida de una fecha; `normal` es todo lo demás. Ante poco tiempo, ejecuta primero las `alta`.

**Automatizado.** Dice si una prueba automática ya cubre el caso (`sí`, con el archivo), solo una parte (`parcial`, con el archivo) o ninguna (`no`). Es informativo: no exime de ejecutar el caso en pantalla.

**Si un caso falla.** Escribe un reporte con los datos de [Cómo reportar un fallo](preparacion.md#6-cómo-reportar-un-fallo): el ID del caso, el rol, el dispositivo, el commit, los pasos, lo esperado frente a lo obtenido con el mensaje exacto, y una captura completa. Si el fallo se debe a que el caso está mal escrito, corrige el caso y dilo en el reporte.

Un comportamiento que ya figura como hallazgo (`H-nn`) no es un fallo nuevo: el caso lo cita y dice qué esperar hoy.

## Cubierto solo por pruebas automáticas

Estas cosas no se pueden reproducir a mano con confianza, así que no tienen caso manual. Cada fila dice qué archivo las prueba hoy en `main`.

| Qué                                                                    | Criterio | Archivos de prueba                                                                                                                                                                                                   |
| ---------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dos personas apartan al mismo tiempo la misma fecha: una gana          | CA-2     | `tests/db/hold-event.test.ts` (dos conexiones), `tests/db/occupancy-exclusion.test.ts`, `tests/db/admin-block.test.ts`                                                                                               |
| Carreras de dinero: dos abonos o dos devoluciones simultáneas          | CA-16    | `tests/db/register-payment.test.ts`, `tests/db/register-refund.test.ts`, `tests/db/void-refund.test.ts`, `tests/db/hold-payments-expiry.test.ts`, `tests/db/auto-contract.test.ts`                                   |
| Dos citas simultáneas del mismo vendedor que se encimen                | CA-15    | Sin archivo en `main`: las citas están en `main` (V5): `tests/db/schedule-appointment.test.ts` y afines                                                                                                              |
| Repetir la misma clave no duplica abonos, recibos ni líneas            | CA-4     | `tests/db/register-payment.test.ts`, `tests/db/receipt-issue.test.ts`, `tests/db/reverse-payment.test.ts`, `tests/db/line-idempotency.test.ts`, `tests/db/idempotency-replay.test.ts`, `tests/db/hold-event.test.ts` |
| Redondeo y dinero: centavos, medio centavo; horas de cambio de horario | CA-9     | `tests/unit/money.test.ts`, `tests/unit/balance.test.ts`, `tests/unit/time.test.ts`, `tests/unit/scheduling-period.test.ts`                                                                                          |
| Si falla una transacción, no queda ni la fila ni el trabajo en cola    | CA-21    | `tests/db/pgboss-tx.test.ts`, `tests/db/receipt-issue.test.ts`                                                                                                                                                       |
| Aislamiento por salón al llamar al servicio sin pasar por la pantalla  | CA-1     | `tests/db/ca1-isolation.test.ts`, `tests/db/document-access.test.ts`, `tests/db/register-payment.test.ts`, `tests/db/idempotency-replay.test.ts`                                                                     |

Para CA-1, el caso manual cubre solo la parte que se ve: el Vendedor o el Administrador abre por su dirección un evento de un salón que no tiene asignado y recibe una página no encontrada (QA-ACC-10 en [Acceso y equipo](casos/acceso-y-equipo.md)). Las pruebas listadas llaman a los servicios y a las consultas con un contexto armado. Sí existe una prueba de extremo a extremo que descarga un PDF por la ruta de descarga (`tests/e2e/v4a-recibos.spec.ts`), pero con el Propietario: ninguna prueba ejecuta una Server Action ni esa ruta con un Vendedor o un Administrador de otro salón, ni manda un `venueId` o `venueIds` falso (H-44).
