# Importación desde un sistema anterior

> Estado: En construcción (importador, sin versión asignada) · Revisado: 2026-11-11 contra `dee1e1b` · Fuente: spec D-30, R-17, CA-28, §4.4, §5.1, I-10; [diseño del importador](../superpowers/specs/2026-11-07-importador-design.md) §2 a §7

## Qué resuelve

Un cliente nuevo que ya llevaba su negocio en otro sistema (una hoja de cálculo o una base de datos) no tiene que volver a capturar a mano sus clientes, sus eventos, sus abonos ni sus gastos. El operador carga esa información una sola vez, antes de que el salón empiece a usar Cita Ágil. Primero se hace una simulación que dice qué entraría, qué se rechaza y por qué, sin escribir nada; después se carga de verdad. La carga se puede repetir tras corregir el archivo sin duplicar lo que ya entró.

Esto no es una pantalla: lo hace el operador desde la terminal (D-30). Las reglas de abajo son lo que el salón verá en su información ya cargada.

## Quién puede hacerlo

| Acción                                         | Propietario | Administrador | Vendedor | Operador (terminal) |
| ---------------------------------------------- | ----------- | ------------- | -------- | ------------------- |
| Simular o cargar datos de un sistema anterior  | No          | No            | No       | Sí                  |
| Ver el resultado ya cargado (clientes, eventos, abonos, gastos) | Sí, todo | Sí, solo sus salones | Sí, solo sus salones | No aplica |
| Revisar y aceptar o rechazar un abono importado «por revisar»  | Sí | Sí | No | No aplica |

La importación usa un actor de sistema (`cli:import`) con una sola acción propia, `system.import`, que ningún rol de la aplicación tiene. La consola del operador no la lanza (D-29 no la cubre). Detalle: [permisos](../qa/permisos.md).

## Estados y cambios de estado

El estado que recibe cada evento depende de lo que traía el sistema anterior, de si su fecha ya pasó y de cuánto dinero tenía cobrado. Se escribe de una vez, sin recorrer los pasos intermedios.

| Lo que trae el archivo                            | Fecha del evento    | Queda en Cita Ágil                                                                                   | ¿Ocupa el salón? |
| ------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------- | ---------------- |
| Cotizado, sin dinero cobrado                      | Cualquiera          | Cotizado si tiene alguna línea de precio; si no, Borrador                                            | No               |
| Cotizado, con dinero cobrado                      | Cualquiera          | Se trata como activo (con aviso)                                                                     | Según activo     |
| Activo                                            | Ya pasó             | Realizado                                                                                            | Sí               |
| Activo                                            | Hoy o futura        | Confirmado si lo cobrado cubre el anticipo del salón; si no, Apartado                                | Sí               |
| Completado                                        | Ya pasó             | Realizado                                                                                            | Sí               |
| Completado                                        | Hoy o futura        | Se trata como activo (con aviso)                                                                     | Sí               |
| Cancelado                                         | Cualquiera          | Cancelado                                                                                            | No               |

Ningún evento importado queda Vencido.

## Reglas

- **IMP-RN-01** Qué entra: clientes, eventos con su salón, fecha y líneas de precio, abonos y gastos, pasados y futuros. No entran citas, catálogo de paquetes y servicios, salones, usuarios, devoluciones, pagos de comisión, comprobantes ni documentos emitidos. Los salones y el equipo los crea el Propietario en el asistente de arranque antes de importar, porque el importador nunca crea cuentas. Fuente: diseño §2, D-30.
- **IMP-RN-02** Solo antes de operar. La carga se rechaza entera si el asistente de arranque no está terminado, si ya hay algún evento, abono o gasto que no vino del importador, o si un salón o un correo del mapa no existe o está archivado. Si otra importación está corriendo, también se detiene sin esperar. En todos esos casos no cambia nada. Fuente: diseño §5.3, CA-28.
- **IMP-RN-03** Todo o nada. Una carga es una sola operación: si algo inesperado falla, se revierte completa y el reporte lo dice. Las filas rechazadas por las reglas de este catálogo no son errores: simplemente no se escriben, y el resto entra. La simulación recorre exactamente lo mismo que la carga, con las mismas colisiones reales de fechas, y al final lo deshace: no deja ni la bitácora. Fuente: diseño §5.4.
- **IMP-RN-04** Repetir no duplica. Cada registro del sistema anterior tiene una clave; lo que ya entró se salta con «ya importado». Si una fila ya importada cambió en el archivo, el reporte dice «cambió en el archivo; no se actualiza»: los hechos de dinero no se reescriben, y corregirlos es trabajo de la aplicación. Esto aplica también a un abono o gasto ya importado que ahora llega anulado: se avisa, no se reporta como omitido. Un abono o gasto nuevo de un evento que se importó antes se enlaza a ese evento sin recalcular su estado. Fuente: diseño §5.4.
- **IMP-RN-05** El archivo no se interpreta a ciegas. Un encabezado que no se reconoce, una columna repetida o dos encabezados que chocan al renombrarlos detienen toda la lectura. Un valor que el mapa no sabe traducir rechaza esa fila con «valor no mapeado», salvo que el mapa tenga un comodín. Una clave repetida rechaza todas las filas que la llevan, aunque una de las copias fuera válida por sí sola. Una clave de cliente con forma de teléfono se rechaza (`CLAVE_PERSONAL`): la clave queda guardada para siempre y sale en el reporte, así que nunca puede ser un dato personal. Una clave mal escrita en el mapa lo hace fallar entero. Fuente: diseño §2, §3, §5.6, §6.
- **IMP-RN-06** Clientes sin teléfono válido (vacío o inválido) entran con el teléfono vacío y la nota «Importado sin teléfono» al inicio de sus notas, con un aviso en el reporte. Nunca se fusionan con otro. En pantalla se ven como «Sin teléfono» (ver [Clientes](clientes.md)), sin botón de llamada, y al editarlos la aplicación exige escribir el número. La búsqueda de duplicados nunca compara un teléfono vacío. Fuente: diseño §4.2, §7; spec §5.1.
- **IMP-RN-07** Dos claves con el mismo teléfono son una sola persona: gana la primera por fecha de alta, y las dos claves apuntan al mismo cliente. Si los nombres difieren, hay aviso. La fusión también alcanza a los clientes de una importación anterior del mismo sistema. Un correo inválido se descarta con aviso; un nombre de menos de 2 caracteres rechaza la fila. Fuente: diseño §4.2.
- **IMP-RN-08** La etapa comercial de cada cliente se deduce de sus eventos: Ganado si tiene alguno Realizado, Confirmado o Apartado; Perdido si solo tiene cancelados; Cotizado si solo tiene borradores o cotizados; Contactado si no tiene eventos. Fuente: diseño §4.2.
- **IMP-RN-09** Salón, vendedor y horas. El salón sale del mapa. El vendedor sale del mapa por correo; si no está listado, el evento va al usuario por defecto del mapa y el reporte avisa. La tasa de comisión del evento es la que ese usuario tiene al importar. Un evento que ocupa un salón por horas debe traer hora de inicio y fin, o se rechaza; un evento que ocupa un salón por turnos se rechaza, porque la aplicación tampoco aparta por turnos todavía. Un evento de más de una noche, o de menos de 15 minutos o más de 7 días, se rechaza. Fuente: diseño §4.4.
- **IMP-RN-10** Choques. Si dos eventos que ocupan se cruzan en el mismo salón, entra el primero (por fecha de alta y luego por clave) y el otro se rechaza con «choca con el evento…». También se rechaza si choca con un bloqueo o con un evento de una importación anterior. Fuente: diseño §4.4, CA-28.
- **IMP-RN-11** Apartados importados. Un apartado sin dinero cobrado vence por la regla normal de la aplicación (a las horas de apartado, contadas desde la carga). El reporte lista cada uno con su fecha de vencimiento para que el salón lo confirme o lo extienda antes. Con dinero cobrado, no vence. Fuente: diseño §4.3, D-14.
- **IMP-RN-12** Cancelados. Un evento cancelado queda Cancelado sin ocupar el salón, con el motivo del archivo (o «Cancelado en el sistema anterior») y un cargo de cancelación que nunca pasa de lo contratado. Sus abonos entran intactos; el reporte cuenta los cancelados con dinero y su suma. Fuente: diseño §4.3, D-16.
- **IMP-RN-13** Abonos. Un abono aceptado entra como abono registrado, con la fecha del archivo (a las 12:00 si no trae hora) y sin recibo, sin folio y sin contrato. Un abono «por revisar» entra pendiente de revisión, sin comprobante, y aparece en la cola de revisión del Propietario y el Administrador. Los rechazados y anulados no entran y el reporte cuenta cuánto sumaban. Un abono con importe cero, con fecha futura o de un evento que no existe se rechaza. También se rechaza un abono, aceptado o por revisar, cuyo evento quedó en borrador o cotizado: un cotizado con dinero aceptado ya pasa a activo, y lo que sigue cotizado no admite abonos. Un abono de hoy sin hora toma el momento de la importación, nunca una hora futura. Fuente: diseño §4.3, §4.5.
- **IMP-RN-14** Gastos. Un gasto vigente entra con la fecha del archivo y como autor el usuario por defecto del mapa; los anulados no entran y se cuentan. Con evento, toma el salón del evento; si ese evento quedó en borrador o cotizado, el gasto entra como gasto del salón sin evento, con aviso. El concepto es obligatorio, el importe no puede ser cero y la fecha no puede ser futura; un gasto de hoy sin hora toma el momento de la importación. Fuente: diseño §4.6.
- **IMP-RN-15** Lo importado no genera comisión, recibos, contratos ni mensajes de WhatsApp. Los eventos llevan vendedor y tasa, pero las comisiones de lo cobrado antes de la migración se arreglan fuera de la aplicación o con un ajuste manual. Un abono nuevo que se registre en la aplicación después sí genera comisión, sobre el contratado menos lo ya comisionado en Cita Ágil, es decir, desde la migración. Fuente: diseño «Decisiones», §4.5, I-07c.
- **IMP-RN-16** Dinero y fechas. Los importes se leen como pesos con dos decimales como máximo y se guardan en centavos; texto, negativos o tres decimales rechazan la fila. Con coma decimal, un punto solo separa miles (`12.50` se rechaza en vez de leerse como 1250). Un evento cuyos descuentos superan lo contratado se rechaza, con sus abonos y gastos. Las fechas se interpretan en la zona de la empresa; una fecha imposible rechaza la fila. La primera ocupación importada fija la zona horaria de la empresa, igual que el primer apartado normal (D-23). Fuente: diseño §3, §4.4.
- **IMP-RN-17** Privacidad del reporte. El reporte y la bitácora nunca llevan nombres, teléfonos, correos, conceptos, notas ni referencias: para saber quién es una fila, el operador abre su propio archivo. La bitácora de la aplicación registra cada registro creado con el autor «cli:import (operador)» y sin usuario. Fuente: diseño §5.5, §5.6, §6.
- **IMP-RN-18** Volver atrás. No hay deshacer. Antes de una carga real se hace el respaldo de la instalación; si el cliente no está conforme, se recupera ese respaldo en una instalación limpia por el procedimiento de [Desastre](../tecnica/operacion.md#desastre) y se vuelve a importar. Fuente: diseño §5.7.

## Límites actuales

- **Sin pantalla.** La importación se corre desde la terminal del operador. La consola del operador no la lanza; si se quisiera, sería una ampliación de D-29 que el usuario tendría que aprobar.
- **No se actualiza lo ya importado.** Corregir un abono, un gasto o un evento ya cargado se hace en la aplicación, no repitiendo la importación.
- **Citas, catálogo, devoluciones, comprobantes y documentos no entran.** Los comprobantes de un abono del sistema anterior no se traen: un abono «por revisar» importado no tiene comprobante.
- **Salones por turnos.** Un evento que ocupa un salón por turnos no se puede importar.
- **Solo en una instalación que todavía no opera.** No sirve para agregar historial a un salón que ya captura eventos.
- **Los archivos del cliente viven en la Mac del operador**, que debe borrarlos cuando el cliente confirma o a más tardar 30 días después de la carga real: [Operación](../tecnica/operacion.md#importar-datos-de-un-sistema-anterior).

## Dónde se ve

- Clientes y su ficha (`/clientes`, `/clientes/[id]`): el teléfono vacío se ve como «Sin teléfono».
- Calendario: los eventos importados ocupan sus fechas como cualquier otro.
- Cobros, cola «Por revisar»: los abonos importados pendientes de revisión.
- Reportes: los abonos, gastos y contratado importados cuentan con la fecha del archivo.
- El resultado de la simulación o de la carga es el reporte del operador, no una pantalla: [técnica](../tecnica/importacion.md#el-reporte).

## Referencias

- Spec del producto: D-30, R-17, CA-28, §4.4, §5.1, I-10, §6.4.
- [Diseño del importador](../superpowers/specs/2026-11-07-importador-design.md) y [plan de implementación](../superpowers/plans/2026-11-07-importador-implementation.md).
- Cómo está hecho: [Importación (técnica)](../tecnica/importacion.md). Cómo se opera: [Importar datos de un sistema anterior](../tecnica/operacion.md#importar-datos-de-un-sistema-anterior).
- Casos de QA: [QA-IMP-01](../qa/casos/importacion.md#qa-imp-01--importar-el-juego-ficticio-en-una-instalación-nueva).
- Pruebas: `tests/db/import-run.test.ts`, `tests/db/import-writers.test.ts`, `tests/db/imports-module.test.ts`, `tests/db/cli-import.test.ts`.
