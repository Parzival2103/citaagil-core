# Importación (técnica)

Cómo está hecho el importador del sistema anterior (D-30): formato canónico, mapa, recetas, la tabla `import_records`, los módulos que escriben y los códigos de salida. Las reglas del producto están en [Importación desde un sistema anterior](../funciones/importacion.md); cómo se corre en un servidor está en [Importar datos de un sistema anterior](operacion.md#importar-datos-de-un-sistema-anterior). El diseño completo es [`2026-11-07-importador-design.md`](../superpowers/specs/2026-11-07-importador-design.md).

Revisado: 2026-11-11 contra `dee1e1b` (importador, En construcción).

> Esta página no contiene datos reales. Los ejemplos usan valores inventados (`propietario@ejemplo.test`, «Ana Prueba», teléfonos `664000xxxx`). Los archivos de un cliente nunca entran al repositorio.

## Dónde vive cada pieza

| Pieza                                                                                                                                                                                                                 | Ruta                                                                                       | ¿En la imagen? |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------- |
| Lector de CSV (`csv.ts`), cabeceras y lectura de carpeta (`archivos.ts`), mapa (`mapa.ts`)                                                                                                                            | `src/import/`                                                                              | Sí             |
| Normalización de filas (`filas.ts`), valores (`valores.ts`), decisiones puras (`decidir.ts`), reporte (`reporte.ts`), tipos (`tipos.ts`)                                                                              | `src/import/`                                                                              | Sí             |
| Dueño de `import_records`: `service.ts` (única escritura) y `queries.ts` (únicas lecturas)                                                                                                                            | `src/modules/imports/`                                                                     | Sí             |
| Escrituras `import…` de los módulos: `customersService.importInTx`, `eventsService.importInTx`; y las que ya existían: `schedulingService.insertEventOccupancy`, `paymentsService.insert`, `expensesService.register` | `src/modules/{customers,events,scheduling,payments,expenses}/service.ts`                   | Sí             |
| Caso de uso que lee, decide, escribe y arma el reporte                                                                                                                                                                | `src/usecases/import-run.ts`                                                               | Sí             |
| Comando `import check` y `import run`                                                                                                                                                                                 | `src/cli/commands/import.ts`, `src/cli/index.ts`                                           | Sí             |
| Conversión de SQL y envoltura de la Mac                                                                                                                                                                               | `scripts/import/sql-a-csv.sh`, `scripts/import/tsv-a-csv.py`, `scripts/import/importar.sh` | No             |
| Envoltura del servidor                                                                                                                                                                                                | `scripts/ops/importar-remote.sh`                                                           | No             |
| Recetas por sistema (solo consultas y valores)                                                                                                                                                                        | `scripts/import/recetas/<sistema>/`                                                        | No             |

Las reglas de capas de [Arquitectura](arquitectura.md) siguen valiendo: `src/modules/<m>` no importa el `service.ts` de otro módulo y solo `src/usecases/import-run.ts` coordina varios servicios con la misma `tx`. La acción `system.import` está en la lista de acciones de sistema de `src/lib/authz.ts`; ningún rol de usuario la tiene.

## Formato canónico

Cinco CSV con nombres y columnas fijos: UTF-8 (con o sin BOM), separador coma, comillas dobles para campos con coma, comillas o saltos de línea. La primera fila es de encabezados. Solo `eventos.csv` es obligatorio. Una celda vacía es «sin valor». Un encabezado desconocido, una columna repetida o dos encabezados que chocan después de renombrarlos detienen toda la lectura con un error fatal; no se pierden columnas en silencio. Un archivo que no es UTF-8 falla con el número de línea.

| Archivo        | Columnas (obligatorias en **negrita**)                                                                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clientes.csv` | **clave**, **nombre**, telefono, correo, origen, notas, creado                                                                                                                    |
| `eventos.csv`  | **clave**, **cliente**, salon, vendedor, **estado**, **fecha**, inicio, fin, termina_dia_siguiente, tipo, asistentes, notas, total, creado, motivo_cancelacion, cargo_cancelacion |
| `lineas.csv`   | **evento**, **tipo**, **descripcion**, cantidad, **precio_unitario**                                                                                                              |
| `abonos.csv`   | **clave**, **evento**, **importe**, metodo, **fecha**, referencia, nota, estado                                                                                                   |
| `gastos.csv`   | **clave**, **importe**, **categoria**, metodo, **fecha**, **concepto**, evento, salon, proveedor, nota, estado                                                                    |

- `clave` es la clave del registro en el sistema de origen. Es única por archivo: una clave repetida rechaza **todas** las filas que la llevan, aunque una de las copias fallara por otra razón. Las referencias entre archivos (`cliente`, `evento`) usan esas claves.
- **`clave` nunca puede ser un dato personal** (teléfono, correo, nombre): va al reporte, a la bitácora (`after.sourceKey`) y a `import_records.source_key`, que un trigger congela. Usa un id del sistema anterior. Como red, una fila de `clientes.csv` cuya clave tiene forma de teléfono (10 a 13 dígitos, con `+` opcional, sin contar espacios, guiones ni paréntesis) se rechaza con `CLAVE_PERSONAL` («la clave parece un teléfono; usa un id del sistema anterior»), y esa incidencia sale **sin** la clave.
- `lineas.tipo`: `base`, `paquete`, `servicio` o `descuento`. `cantidad` es un entero ≥ 1 (1 por omisión). `cantidad` y `asistentes` no pasan de 2147483647 (el tope de la columna): una cantidad mayor rechaza la línea y unos asistentes mayores se descartan con aviso `ASISTENTES`. El descuento se escribe en positivo; el importador le pone el signo. Si los descuentos superan a las demás líneas, el evento se rechaza con `CONTRATADO_NEGATIVO` y sus abonos y gastos caen en cascada. Un evento sin líneas toma `total` como una sola línea `base` («Contratado en el sistema anterior»; sin `total`, el contratado es 0). Con líneas, `total` se ignora y, si no cuadra con la suma, hay aviso `TOTAL`.
- `termina_dia_siguiente`: `si` o `no` (`no` por omisión). `creado` solo ordena y fecha (`createdAt`); sin él se usa el momento de la importación.
- `estado`, `metodo` y `categoria` llegan con los valores del sistema anterior y los traduce el mapa. `estado` de abonos y gastos es opcional: vacío significa `aceptado` y `vigente`.

### `fila` es el número de registro

En el reporte, `fila` es el **número de registro** (la fila de encabezados es la 1, el primer dato es la 2), no la línea física del archivo. Cuando un campo entre comillas trae saltos de línea, el registro ocupa varias líneas físicas y su `fila` no coincide con la línea que muestra un editor de texto. Para ubicar una fila en una hoja de cálculo, el número de registro sí coincide.

## El mapa

Un `mapa.json` por sistema de origen, validado con Zod (`mapaSchema`) antes de leer los CSV. Traduce valores, no estructura. Ejemplo con valores inventados:

```json
{
  "sistema": "ejemplo",
  "formatos": { "fecha": "AAAA-MM-DD", "hora": "HH:mm", "decimal": "." },
  "columnas": { "eventos": { "fecha": "fecha_evento" } },
  "valores": {
    "estadoEvento": { "5": "completado", "3": "activo", "2": "cotizado", "9": "cancelado" },
    "estadoAbono": { "11": "aceptado", "1": "por_revisar", "12": "rechazado" },
    "estadoGasto": { "1": "vigente", "9": "anulado" },
    "metodo": { "efectivo": "CASH", "transferencia": "TRANSFER", "*": "OTHER" },
    "categoria": { "Nomina": "STAFF", "CFE": "UTILITIES", "*": "OTHER" }
  },
  "usuarioPorDefecto": "propietario@ejemplo.test",
  "vendedores": { "4": "admin@ejemplo.test" },
  "salones": { "*": "Salón Jardín Demo" }
}
```

- El mapa es estricto en la raíz, en `formatos` y en `valores`: una clave desconocida o mal escrita (`vendedor` por `vendedores`, `estadoAbonos` por `estadoAbono`) lo hace fallar, en vez de ignorarse en silencio.
- `sistema` (obligatorio, `[a-z0-9-]+`) es el `source_system` de `import_records`: dos mapas con el mismo `sistema` comparten claves. Cámbialo solo si de verdad es otro origen.
- `formatos.fecha`: `AAAA-MM-DD`, `DD/MM/AAAA` o `MM/DD/AAAA`. `formatos.hora`: `HH:mm` o `HH:mm:ss`. Una fecha puede traer la hora tras un espacio. `formatos.decimal`: `.` o `,`; el otro signo se acepta como separador de miles.
- `columnas.<archivo>.<canónica>: <encabezado del archivo>` renombra encabezados.
- `valores.estadoEvento` → `cotizado | activo | completado | cancelado`. `estadoAbono` → `aceptado | por_revisar | rechazado | anulado`. `estadoGasto` → `vigente | anulado`. `metodo` → `CASH | TRANSFER | OTHER`. `categoria` → las ocho categorías de gasto de la aplicación.
- `usuarioPorDefecto` (obligatorio): correo de un usuario existente y no archivado, normalmente el Propietario. Es el vendedor de todo evento cuyo `vendedor` no esté en `vendedores` y el autor de los gastos.
- `vendedores`: valor de `eventos.vendedor` → correo de un usuario existente. **No admite comodín**: lo no listado va a `usuarioPorDefecto`, con aviso. `salones`: valor de `salon` → nombre exacto de un salón existente y no archivado.
- **Comodín `"*"`** (en `valores` y `salones`): vale para todo lo no listado, también para la celda vacía, salvo en `metodo`, `estadoAbono` y `estadoGasto`, donde la celda vacía vale `CASH`, `aceptado` y `vigente`. **Sin comodín no se adivina:** un valor no listado rechaza la fila con «valor no mapeado: estadoEvento=7».
- **Dinero:** texto decimal en pesos, convertido con `parseMoney` a centavos `bigint`. Más de dos decimales, letras, vacío donde es obligatorio o negativo rechazan la fila. Nunca `number`. Con `decimal: ","`, un punto solo puede separar miles de a tres (`1.250,50`, `12,5` y `800` pasan; `12.50` se rechaza con «Importe inválido para el separador decimal del mapa» en vez de leerse como 1250). Con `decimal: "."`, `parseMoney` ya rechaza `12,50`.
- **Fechas:** locales, en la zona de la empresa (`Company.timeZone`) con `src/lib/time`. `0000-00-00` o un 31 de febrero rechazan la fila. Abonos y gastos sin hora toman las 12:00 locales; si eso queda después del momento de la importación (un abono de hoy, por la mañana), toman ese momento, como hace la app con «hoy».

## Cómo escribir una receta SQL

Una receta convierte el volcado de un sistema anterior en los CSV canónicos. Vive en `scripts/import/recetas/<sistema>/`: una consulta `SELECT` por archivo (`clientes.sql`, `eventos.sql`, `lineas.sql`, `abonos.sql`, `gastos.sql`; los que falten se omiten) y un `mapa.json`. **Solo consultas y valores, nunca datos.** `villanov` es la receta de ejemplo (de un portal de salones con base MariaDB).

1. Las claves (`clave`, `cliente`, `evento`) son ids del sistema anterior o derivadas de ellos, **nunca** un teléfono, correo o nombre (ver `CLAVE_PERSONAL` arriba). Si el sistema no tiene id de cliente, deriva uno de un id que sí tenga.
2. Cada consulta devuelve exactamente las columnas del archivo canónico, con esos nombres (`AS clave`, `AS cliente`…). Los joins y derivaciones del sistema viejo se hacen aquí, en SQL: el cliente en línea en el evento, los extras como líneas, el horario como `inicio` y `fin`, el proveedor como categoría. Pon `ORDER BY` para que la salida sea estable y comparable con `diff`.
3. Escribe las fechas como `AAAA-MM-DD` (con `HH:mm` si las hay) y los importes como decimal con punto (`FORMAT(x, 2, 'en_US')`).
4. `sql-a-csv.sh <volcado.sql> <carpeta-receta> <salida>` hace el resto: levanta una MariaDB desechable en Docker (imagen fijada a `mariadb:11.4.4`, `--network none`), espera por TCP a que acepte conexiones (el servidor temporal de inicialización no sirve para cargar), carga el volcado con `utf8mb4` y con el modo SQL relajado (`NO_ENGINE_SUBSTITUTION`: un volcado viejo trae fechas `0000-00-00` y textos que el modo estricto de 11.4 rechaza), corre cada consulta, pasa la salida por `tsv-a-csv.py` (TSV a CSV RFC 4180, UTF-8 explícito) y copia `mapa.json`. La carpeta de salida queda 0700 y los archivos 0600. Al terminar borra el contenedor y su volumen, bien o mal (`trap`).
5. Prueba la receta con datos **sintéticos**: `scripts/import/recetas/villanov/prueba.sql` es un mini volcado con el mismo esquema (filas inventadas) y `esperado/*.csv` son los CSV que debe producir. `scripts/import/tests/sql-a-csv.test.sh` los compara y exige los permisos 0700/0600.
6. Antes de usarla con un cliente, córrela en la Mac contra su volcado real (que nunca va al repo) y revisa el reporte de `import check`.

Detalles de `villanov` que conviene conocer: el sistema guarda el cliente en línea en cada evento, sin id propio. Los eventos con el mismo teléfono (en dígitos) son un cliente, cuya clave es `C<id más bajo de esos eventos>`; sin teléfono, `E<id del evento>`. `clientes.sql` y `eventos.sql` usan la misma expresión, así que coinciden, y el teléfono nunca sale como clave; las fechas desde 2050 quedan fuera; un horario que termina a las 00:00 se escribe `23:59`; `lineas.sql` usa `Eventos.total` como línea base y suma los extras aparte, así que si el total de un sistema ya incluye los extras saldrá un aviso `TOTAL` en la simulación.

## La tabla `import_records`

Una sola migración de la entrega crea la tabla; las de negocio no cambian.

| Columna         | Nota                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------- |
| `source_system` | el `sistema` del mapa                                                                       |
| `entity`        | `customer`, `event`, `payment` o `expense`                                                  |
| `source_key`    | la clave del archivo                                                                        |
| `target_id`     | el id en Cita Ágil                                                                          |
| `run_id`        | la corrida que lo creó                                                                      |
| `content_hash`  | SHA-256 de la fila canónica normalizada: detecta si la fila cambió en una corrida posterior |

`UNIQUE (source_system, entity, source_key)` e índice en `(entity, target_id)`. Es una tabla histórica (I-10): un trigger impide `UPDATE` y `DELETE`, y solo desaparece con la instalación. Dos claves fusionadas en un cliente apuntan al mismo `target_id`. Solo `src/modules/imports/service.ts` escribe en ella.

### Guardias

El caso de uso aborta sin cambiar nada (excepción `ImportGuardError`, código de salida 1) si:

1. El asistente de arranque no está terminado (`Company.onboardingConfirmedAt` nulo).
2. Un salón o un correo del mapa (`usuarioPorDefecto` incluido) no existe o está archivado.
3. La instalación ya opera: hay algún evento, abono o gasto cuyo id no está en `import_records`. Se revisa dentro de la transacción.
4. **Otra corrida está en curso:** `pg_try_advisory_xact_lock(hashtext('import'))` al abrir la transacción. Si no se obtiene, aborta de inmediato, no espera.
5. **Otra corrida cambió lo importado** entre la lectura del plan y el candado: se compara el conteo de `import_records` del mismo `sistema` con el que se leyó. Si difiere, el plan está viejo y se aborta con «vuelve a correr».

Las guardias 1 y 2 se comprueban antes de abrir la transacción; las demás, dentro.

## Módulos y caso de uso

`importRun(ctx, { tablas, mapa, modo })` en `src/usecases/import-run.ts`:

1. `authorize(ctx, 'system.import')` antes de leer nada. `customersService.importInTx` y `eventsService.importInTx` lo vuelven a llamar.
2. **En memoria, antes de la transacción:** lee la instalación (empresa, salones, usuarios, ocupaciones, lo importado antes), normaliza las filas (`filas.ts`), decide el estado final, la fusión, la cascada y los choques (`decidir.ts`) y arma el plan. Nada de esto toca la base para escribir, así que no choca con `idle_in_transaction_session_timeout`.
3. **Una transacción** (`withTx`, sin reintentos, plazo amplio): toma el candado, revisa las guardias 3 a 5 y escribe fila a fila en el orden clientes → eventos (con líneas y ocupación) → abonos → gastos. Cada registro deja un `AuditLog` (`import.customer`, `import.event`, `import.payment`, `import.expense`) con `actorId` nulo y `actorLabel` `cli:import (<operador>)`; al final, un `import.run` con los conteos. Fija `Company.timeZoneLockedAt` si entró alguna ocupación (D-23).
4. `--dry-run` recorre el mismo código y lanza una excepción interna al final para forzar el rollback; nada queda escrito, ni la bitácora.
5. **Un error inesperado dentro de la transacción revierte todo.** El caso de uso devuelve un reporte cuyo campo `error` lleva solo la clase del error y el SQLSTATE (nunca el texto, que podría traer valores de filas) y el CLI sale con código 1. Ese reporte se arma sin el plan: `entran` y `ya importadas` en 0, sin eventos por estado ni totales de lo que entra, para que no parezca cargado; conserva las incidencias y lo rechazado. Una excepción de guardia, en cambio, se propaga y el CLI la imprime y sale con 1.

Lo importado no usa `registerPayment` ni las transiciones: `paymentsService.insert` no emite recibo ni contrato ni `CommissionEntry`, y los eventos se escriben con su estado final. No se crean `IssuedDocument`, `OutboundMessage` ni trabajos de pg-boss.

## El reporte

Se imprime como resumen legible y, con `--json`, como una línea JSON que empieza con `{"v":1,"runId":` (`importar-remote.sh` la reconoce por ese prefijo). Contiene `runId`, `sistema`, `modo` (`check`, `dry-run`, `apply`), inicio, fin y versión; por entidad, leídas, entran, ya importadas, omitidas (`rechazado` o `anulado` en el origen), rechazadas y con aviso; los eventos por estado final; `canceladosConDinero` (cuántos eventos cancelados tienen abonos y su suma, en pesos); los apartados sin abono con su `venceEl`; los totales en pesos para cuadrar con el sistema anterior (abonos que entran por método, gastos, contratado, y lo omitido y lo rechazado por entidad); y las incidencias (archivo, `fila`, clave, código y motivo). **Nunca** lleva nombres, teléfonos, correos, conceptos, notas ni referencias.

Un abono, aceptado o por revisar, cuyo evento queda en borrador o cotizado (nuevo en esta corrida o de una anterior) se rechaza con `ESTADO_EVENTO` («su evento quedó cotizado; no admite abonos»). Un cotizado con dinero aceptado ya pasó a activo, así que esto alcanza sobre todo a los abonos por revisar. El gasto de ese evento sí entra, sin evento (`SIN_EVENTO`). Un cliente sin teléfono, vacío o inválido, deja el aviso `SIN_TELEFONO`.

Un abono o gasto que ya se había importado y ahora llega `anulado` no se cuenta como omitido: sale como aviso «cambió en el archivo; no se actualiza» (`CAMBIO_NO_APLICADO`). Se revisa contra las claves ya importadas antes de omitir.

### `import check` no toca la base

`pnpm cli import check --dir <carpeta> --mapa <mapa.json>` solo lee los archivos, valida formatos, valores del mapa y referencias, y **no abre ninguna conexión** ni carga Prisma. Por eso su reporte siempre dice `entran = 0` y los rechazados en pesos son 0: «cuánto entra» y los totales solo los decide `run --dry-run`, que usa el estado real de la instalación. Tampoco ve lo que depende de la base: choques de fechas, horas del salón, vendedor por defecto o fusión con clientes ya importados. Sirve para iterar la receta rápido en la Mac. El resumen de texto lo recuerda con una última línea: «check no ve la base: choques, salones, correos, estados finales y omitidas se revisan con run --dry-run».

## Códigos de salida

| Código | Significa                                                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| 0      | La corrida terminó sin rechazos ni avisos.                                                                                       |
| 3      | La corrida terminó, pero hay rechazos o avisos (las filas omitidas por estado no cuentan).                                       |
| 1      | Error: argumentos mal puestos, archivo o mapa ilegible, una guardia, o un error inesperado dentro de la transacción (revertida). |

`importar.sh` conserva el código del paso remoto. `importar-remote.sh` sale con 1 si el respaldo previo falla, si no consigue el candado de la instalación en 30 minutos, o si la corrida no dejó reporte.

## Archivos en el servidor

`importar.sh` (Mac) sube solo los cinco CSV canónicos que existan (`clientes`, `eventos`, `lineas`, `abonos`, `gastos`) y el mapa a `/root/importaciones/<instalación>/<corrida>/` y llama a `importar-remote.sh`, que:

- valida la instalación y el nombre de la corrida **antes** de poner el `trap` que borra la carpeta (una ruta vacía o con `..` haría que el `rm -rf` apuntara a otro lado);
- da la carpeta al usuario del contenedor (`CONTENEDOR_UID` y `CONTENEDOR_GID`, ambos 1000 por omisión: el contenedor corre como `node`; la carpeta sigue en 0700) y la monta de solo lectura en `/import`;
- en `apply`, corre `backup.sh` antes de tomar el candado (`backup.sh` toma `.ops.lock` por su cuenta) y aborta si el respaldo falla;
- toma `.ops.lock` (el mismo de `upgrade`, `backup` y `restore`) y corre `docker compose --profile prod run --rm --no-deps -T … web sh -c 'pnpm -s cli import run --dir /import --json …'`;
- guarda el reporte en `/root/importaciones/<instalación>/reportes/<corrida>.json` (0600), imprime un resumen por entidad (y la línea `error:` si la corrida falló) cuando el servidor tiene `node`, manda el resto de la salida (el log de la app) a la salida de errores y **borra la carpeta de la corrida en cualquier salida**, correcta o no. `importar.sh` borra además la carpeta remota si la subida o la conexión fallan antes de llegar al paso remoto.

## Pruebas

- Sin base (`pnpm test`): `tests/unit/import-csv.test.ts`, `import-archivos`, `import-mapa`, `import-valores`, `import-filas`, `import-decidir`, `import-reporte`.
- Con PostgreSQL (`pnpm test:db`): `tests/db/import-run.test.ts`, `import-writers.test.ts`, `imports-module.test.ts`, `cli-import.test.ts`, con el juego ficticio de `tests/helpers/import-fixture.ts`.
- Scripts (`pnpm test:ops`): `scripts/import/tests/` (conversión de SQL con la receta `villanov`, `importar.sh`) y `scripts/ops/tests/importar-remote.test.sh` (borra la carpeta también cuando el comando falla). CI corre las dos suites y `shellcheck` sobre `scripts/ops` y `scripts/import`; `sql-a-csv.test.sh` se omite solo donde no hay Docker.
