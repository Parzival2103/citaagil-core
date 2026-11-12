# Importador del sistema anterior — diseño

> **For agentic workers:** este documento fija cómo se migran a una instalación de Cita Ágil los datos que un cliente nuevo trae de su sistema anterior (Excel/CSV o volcado SQL), sin IA y con reglas deterministas. El usuario lo aprobó por secciones el 2026-11-07 en una sesión de brainstorming. Plan: `docs/superpowers/plans/2026-11-07-importador-implementation.md`. Se ejecuta **después de publicar la 1.0.0**, en una rama que sale de `main` actualizado; no bloquea la 1.0.0. Los parches al spec de producto de la §10 los aplica el coordinador.

**Goal:** que el operador pueda cargar en la instalación de un cliente nuevo, antes de que empiece a usarla, sus clientes, eventos (pasados y futuros) con su salón, fecha y líneas de precio, sus abonos y sus gastos. Primero se simula con un reporte de lo que entra, lo que se rechaza y por qué; luego se carga, y la carga se puede repetir sin duplicar.

**Architecture:** una sola vía de importación. El operador convierte en su Mac el archivo de origen a un **formato canónico** de CSV con una *receta* por sistema. Dentro del contenedor `web` de la instalación, `pnpm cli import run` valida, traduce con un **mapa** de valores y escribe el **estado final** de cada registro con funciones `import…` del `service.ts` de cada módulo, coordinadas por el caso de uso `src/usecases/import-run.ts`. El actor es de sistema (`cli:import` + operador), con una sola acción nueva (`system.import`). La clave de origen vive en la tabla nueva `import_records`. `--dry-run` es el mismo camino con rollback al final.

**Tech Stack:** el de V0–V9. Prisma 7.10.0 exacto, PostgreSQL, `src/lib/time`, `src/lib/money`, Zod. Sin dependencias npm nuevas: el lector de CSV es propio y el mapa es JSON. La conversión de SQL usa una MariaDB desechable en Docker en la Mac del operador.

**Spec de producto:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`. Este diseño pide los parches de la §10, que el usuario aprobó junto con el diseño.

## Decisiones (usuario, 2026-11-07)

| Pregunta | Respuesta |
|---|---|
| ¿Para qué origen se diseña? | **Genérico.** `villanov_db` (volcado de MariaDB de un portal de salones) es una muestra realista para escribir la primera receta y las pruebas, no el primer cliente. |
| ¿Cuánto historial? | **Completo:** eventos pasados (completados y cancelados) con líneas, abonos y gastos, además de lo vivo. |
| ¿Comisiones de lo importado? | **No generan comisión.** Los eventos llevan vendedor y tasa; lo pagado o adeudado antes se arregla fuera o con `MANUAL_ADJ`. Los abonos nuevos que se registren en la app sí generan comisión. |
| ¿En qué instalaciones? | **Solo antes de operar:** la carga exige que no haya eventos, abonos ni gastos que no vengan del importador. |
| ¿Vendedores del sistema anterior? | **Se mapean por correo a usuarios que ya existen;** lo no mapeado va a un usuario por defecto del mapa. El importador nunca crea cuentas. |
| ¿Dónde vive el archivo del cliente? | **En la Mac del operador;** el VPS lo recibe por corrida en una carpeta temporal y la borra al terminar. El reporte no lleva datos personales. |
| ¿Clientes sin teléfono válido? | **Entran con el teléfono vacío** y la nota «Importado sin teléfono»; al editarlos en la app se exige el número. Nunca se fusionan. |
| ¿Enfoque? | **Vía única de importación** por los servicios de cada módulo (no dos capas como la semilla, no tablas de paso con SQL). |

## Por qué no pasa por los casos de uso de la app

Los casos de uso que crean y mueven eventos rechazan un día pasado (Hallazgo 22: `holdEvent`, `quickCapture` y `rescheduleEvent` llaman a `assertNotPastDate` de `src/lib/past-date.ts`). Un evento de hace un año no puede apartarse ni recorrer `HOLD → CONFIRMED → COMPLETED`. Además, `registerPayment` emite un recibo con folio de hoy, puede pedir el contrato automático y exige un actor P/A, así que la bitácora diría que el Propietario capturó la historia. La semilla de desarrollo resolvió lo mismo escribiendo el historial directo con Prisma (`src/seed/history.ts`). Este diseño no copia eso: escribe a través de funciones de los módulos que aplican las mismas reglas que las transiciones, pero producen el estado final de una vez.

La excepción a la vía única (§6.4) queda acotada: una acción de sistema (`system.import`), un actor (`cli:import`) y una condición (la instalación no opera todavía).

## 1. Flujo del operador y piezas

### 1.1 Flujo

1. **Convertir, en la Mac.**
   - Excel: cada hoja se guarda como CSV UTF-8 y se acomoda al formato canónico. Con `columnas` del mapa (§3) basta renombrar encabezados.
   - Volcado SQL: `scripts/import/sql-a-csv.sh <volcado.sql> <receta> <salida>` levanta una MariaDB desechable en Docker (imagen con versión fija), carga el volcado, ejecuta las consultas de la receta (`scripts/import/recetas/<sistema>/*.sql`, una por archivo canónico) y deja los CSV canónicos en `<salida>`. Al terminar borra el contenedor y su volumen. Los joins y derivaciones del sistema viejo se hacen aquí, en SQL: el cliente en línea en el evento, extras como líneas, horario a hora de inicio y fin, proveedor a categoría.
2. **Validar sin base, en la Mac.** `pnpm cli import check --dir <csv> --mapa <mapa.json>` revisa encabezados, formatos, fechas, importes, valores del mapa y referencias internas (abono → evento, evento → cliente), sin conectarse a ninguna base. Imprime el mismo reporte que la simulación, sin los choques que solo ve la base. Sirve para iterar la receta rápido.
3. **Simular, en el VPS.** `scripts/import/importar.sh <instalacion> <dir-csv> <mapa.json> --dry-run --operator <nombre>` (desde la Mac):
   - sube los CSV y el mapa por `scp` a `/root/importaciones/<instalacion>/<corrida>/` (0700, root);
   - corre en el VPS `importar-remote.sh`, que da la carpeta al usuario del contenedor (`node`; sigue en 0700), toma el candado de operaciones de la instalación (`.ops.lock`, el mismo de `upgrade`, `backup` y `restore`) y ejecuta `docker compose --profile prod run --rm --no-deps -T -e OPERATOR=<nombre> -v <carpeta>:/import:ro web sh -c 'pnpm -s cli import run --dir /import --dry-run --json'` (el `pnpm` de la imagen va dentro de `sh -c`, como en `enlace-propietario.sh`);
   - guarda el reporte en `/root/importaciones/<instalacion>/reportes/<corrida>.json` y lo imprime. El log de la app sale por la misma salida estándar, así que el script separa el reporte (la línea `{"v":1,"runId":…}`) y manda lo demás a la salida de errores;
   - borra `/root/importaciones/<instalacion>/<corrida>/`, salga bien o mal (`trap`).
4. **Cargar.** El mismo comando con `--apply` en vez de `--dry-run`. Antes de cargar, `importar-remote.sh` corre el respaldo que ya existe (`backup.sh` de la instalación) y aborta si falla. El respaldo va antes de tomar el candado, porque `backup.sh` lo toma por su cuenta.
5. **Repetir si hace falta.** Tras corregir la receta o el archivo, se vuelve a simular y cargar. Lo ya importado se salta (§5.4).
6. **Borrar en la Mac.** Cuando el cliente confirma que todo está bien, o a más tardar 30 días después de la carga real, el operador borra el original y los CSV. El manual del operador lo recuerda (§9).

### 1.2 Piezas

| Pieza | Ruta | ¿En la imagen? |
|---|---|---|
| Lector de CSV, esquema del formato canónico y del mapa, reglas puras de traducción | `src/import/` | Sí |
| Funciones de escritura por módulo: `customersService.importInTx`, `eventsService.importInTx` (evento y líneas) y las que ya existen `schedulingService.insertEventOccupancy`, `paymentsService.insert`, `expensesService.register` | `src/modules/{customers,events,scheduling,payments,expenses}/service.ts` | Sí |
| Módulo dueño de `import_records` (lecturas y escritura) | `src/modules/imports/{service,queries}.ts` | Sí |
| Caso de uso que ordena, valida contra la base y escribe | `src/usecases/import-run.ts` | Sí |
| Comando `import check` / `import run` | `src/cli/commands/import.ts` y `src/cli/index.ts` | Sí |
| Conversión de SQL y envoltura local | `scripts/import/sql-a-csv.sh`, `scripts/import/importar.sh` | No |
| Envoltura remota (corre en el VPS) | `scripts/ops/importar-remote.sh` | No |
| Recetas y mapas por sistema (solo consultas y valores, nunca datos) | `scripts/import/recetas/<sistema>/` | No |
| Tabla de claves de origen | una migración | — |

`importar-remote.sh` vive en `scripts/ops/` porque `subir-ops.sh` solo sube esa carpeta; llega al VPS como los demás scripts de operación.

**Consola del operador.** No lanza el importador en esta entrega: D-29 no lo cubre. Si después se quiere, será una ampliación de D-29 que el usuario apruebe, y la consola mostraría solo el resumen de conteos del reporte.

## 2. Formato canónico

Cinco CSV con nombres y columnas fijos: UTF-8 (con o sin BOM), separador coma, comillas dobles para campos con coma, comillas o saltos de línea, primera fila de encabezados en español. Solo `eventos.csv` es obligatorio; los demás pueden faltar. Un encabezado desconocido rechaza el archivo entero: no se pierden columnas en silencio. Una celda vacía es «sin valor».

| Archivo | Columnas (obligatorias en **negrita**) |
|---|---|
| `clientes.csv` | **clave**, **nombre**, telefono, correo, origen, notas, creado |
| `eventos.csv` | **clave**, **cliente**, salon, vendedor, **estado**, **fecha**, inicio, fin, termina_dia_siguiente, tipo, asistentes, notas, total, creado, motivo_cancelacion, cargo_cancelacion |
| `lineas.csv` | **evento**, **tipo**, **descripcion**, cantidad, **precio_unitario** |
| `abonos.csv` | **clave**, **evento**, **importe**, metodo, **fecha**, referencia, nota, estado |
| `gastos.csv` | **clave**, **importe**, **categoria**, metodo, **fecha**, **concepto**, evento, salon, proveedor, nota, estado |

- `clave` es la clave del registro en el sistema de origen; es única por archivo (repetida → se rechazan todas las filas con esa clave). Las referencias entre archivos (`cliente`, `evento`) usan esas claves.
- `eventos.cliente` debe existir en `clientes.csv`. Si `clientes.csv` falta, no puede haber eventos.
- `lineas.tipo`: `base`, `paquete`, `servicio`, `descuento`. `cantidad` entero ≥ 1 (por defecto 1). El importe de la línea es `cantidad × precio_unitario`; un descuento es una línea negativa (el precio se escribe positivo y el importador le pone el signo).
- Un evento sin filas en `lineas.csv` toma `total` como una sola línea `base` con la descripción «Contratado en el sistema anterior». Sin líneas ni total, el contratado es 0. Con líneas, `total` se ignora y, si no cuadra con la suma, hay aviso.
- `termina_dia_siguiente`: `si`/`no` (por defecto `no`).
- `creado`: fecha (y hora opcional) en que se registró en el sistema viejo. Solo ordena y fecha (`createdAt`); si falta, se usa el momento de la importación.
- `estado`, `metodo` y `categoria` llegan con los valores del sistema viejo y los traduce el mapa (§3). `estado` de abonos y gastos es opcional: vacío significa `aceptado` y `vigente`.

**No entran en esta entrega:** citas, catálogo (paquetes y servicios), salones, usuarios, devoluciones, pagos de comisión, comprobantes y documentos emitidos. Los salones y el equipo los crea el Propietario en `/empezar` antes de importar.

## 3. El mapa

Un `mapa.json` por sistema de origen, escrito por el operador y validado con Zod antes de leer los CSV. Traduce valores, no estructura.

```json
{
  "sistema": "villanov",
  "formatos": { "fecha": "AAAA-MM-DD", "hora": "HH:mm", "decimal": "." },
  "columnas": { "eventos": { "fecha": "fecha_evento" } },
  "valores": {
    "estadoEvento": { "5": "completado", "3": "activo", "2": "cotizado", "9": "cancelado" },
    "estadoAbono": { "11": "aceptado", "1": "por_revisar", "12": "rechazado", "9": "anulado" },
    "estadoGasto": { "1": "vigente", "9": "anulado" },
    "metodo": { "efectivo": "CASH", "transferencia": "TRANSFER", "*": "OTHER" },
    "categoria": { "Nomina": "STAFF", "CFE": "UTILITIES", "*": "OTHER" }
  },
  "usuarioPorDefecto": "propietario@villa.mx",
  "vendedores": { "4": "admin@villa.mx" },
  "salones": { "*": "Villa Novena" }
}
```

- `sistema` (obligatorio, `[a-z0-9-]+`) es el `source_system` de `import_records`. Dos mapas con el mismo `sistema` comparten claves.
- `formatos.fecha`: `AAAA-MM-DD`, `DD/MM/AAAA` o `MM/DD/AAAA`. `formatos.hora`: `HH:mm` o `HH:mm:ss`. Una fecha puede traer hora tras un espacio. `formatos.decimal`: `.` o `,`; el otro signo se acepta como separador de miles.
- `columnas.<archivo>.<canónica>: <encabezado del archivo>` renombra encabezados.
- `valores.estadoEvento` → `cotizado | activo | completado | cancelado`. `valores.estadoAbono` → `aceptado | por_revisar | rechazado | anulado`. `valores.estadoGasto` → `vigente | anulado`. `valores.metodo` → `CASH | TRANSFER | OTHER` (vacío = `CASH`). `valores.categoria` → las ocho de `ExpenseCategory`.
- `usuarioPorDefecto` (obligatorio): correo de un usuario existente, no archivado, normalmente el Propietario. Es el vendedor de todo evento cuyo `vendedor` no esté en `vendedores` (vacío incluido) y el autor (`byId`) de los gastos.
- `vendedores`: valor de `eventos.vendedor` → correo de un usuario existente, no archivado. Aquí no hay comodín: lo no listado va a `usuarioPorDefecto`, con aviso. `salones`: valor de `eventos.salon` / `gastos.salon` → nombre exacto de un salón existente, no archivado. Un gasto sin salón ni evento es general (`venueId` nulo) salvo que `salones` tenga `"*"`.
- **Comodín** (en `valores` y `salones`). `"*"` es el valor para todo lo no listado, también para la celda vacía, salvo en `metodo`, `estadoAbono` y `estadoGasto`, donde la celda vacía vale `CASH`, `aceptado` y `vigente`. **Sin comodín, no se adivina:** un valor no listado rechaza la fila con el motivo «valor no mapeado: estadoEvento=7».

**Dinero.** Texto decimal en pesos, con el separador del mapa. Se convierte con `parseMoney` (`src/lib/money`) a centavos `bigint`. Más de dos decimales, letras, vacío donde es obligatorio o negativo → fila rechazada. Nunca `number`.

**Fechas y horas.** Locales, interpretadas en la zona de la empresa (`Company.timeZone`) con `src/lib/time`. Fechas imposibles (`0000-00-00`, 31 de febrero) → fila rechazada. Abonos y gastos: sin hora, toman las 12:00 locales, como el registro retroactivo de §3.6/§8.5; con hora, la hora local del archivo.

## 4. Reglas de traducción

Deterministas: el mismo archivo, mapa e instalación dan el mismo resultado. Toda regla que cambia o descarta algo deja una línea en el reporte (§5.6) con archivo, número de fila, clave y motivo.

### 4.1 Orden

clientes → eventos (con líneas y ocupación) → abonos → gastos. Una fila cuyo padre no entró se rechaza en cascada con el motivo «su cliente no entró» o «su evento no entró».

### 4.2 Clientes

- **Teléfono.** `tryNormalizeMxPhone` (`src/lib/phone-mx.ts`): acepta 10 dígitos, `52`, `01` o `521` delante, con espacios y signos. Sin número válido, el cliente entra con `phone = ''` y la nota «Importado sin teléfono» al inicio de `notes` (aviso en el reporte).
- **Fusión.** Dos claves con el mismo teléfono normalizado son un solo cliente: gana la primera clave en orden de `creado` (y luego de clave). Las dos claves apuntan al mismo cliente en `import_records`. Si los nombres difieren, hay aviso. Un cliente sin teléfono nunca se fusiona. La fusión también alcanza a los clientes de corridas anteriores del mismo `sistema`: una clave nueva con el teléfono de un cliente ya importado no crea otro; solo agrega su clave en `import_records` apuntando a él (aviso «mismo teléfono que un cliente de una importación anterior»).
- **Nombre.** Recortado; menos de 2 caracteres → fila rechazada. Correo inválido → se descarta el correo, con aviso.
- **Etapa** (`pipelineStage`), derivada después de cargar los eventos del cliente:

| Lo que tiene el cliente | Etapa |
|---|---|
| Algún evento `COMPLETED`, `CONFIRMED` o `HOLD` | `GANADO` |
| Solo eventos `CANCELLED` | `PERDIDO` |
| Solo eventos `DRAFT` o `QUOTED` | `COTIZADO` |
| Ningún evento | `CONTACTADO` |

### 4.3 Eventos: estado final

«Hoy» es el día local en `Company.timeZone` al empezar la corrida. «Cobrado» es la suma de los abonos del evento que entran como `aceptado` (§4.5).

| Estado canónico | Fecha | Estado en Cita Ágil | Ocupación |
|---|---|---|---|
| `cotizado`, cobrado 0 | cualquiera | `QUOTED` si tiene alguna línea; si no, `DRAFT` | No |
| `cotizado`, cobrado > 0 | cualquiera | Se trata como `activo`, con aviso | según `activo` |
| `activo` | anterior a hoy | `COMPLETED` | Sí |
| `activo` | hoy o posterior | `CONFIRMED` si `minDeposit` (`payments/domain/balance.ts`, con `depositRuleFor` del salón) no es nulo y cobrado ≥ anticipo; si no, `HOLD` | Sí |
| `completado` | anterior a hoy | `COMPLETED` | Sí |
| `completado` | hoy o posterior | Se trata como `activo`, con aviso | Sí |
| `cancelado` | cualquiera | `CANCELLED` | No |

- `COMPLETED`: `completedAt` = el menor entre el fin del periodo (`upper(period)`) y el momento de la importación (un evento de ayer que termina hoy no queda completado en el futuro).
- `HOLD`: `holdExpiresAt` = inicio de la corrida + `Settings.holdHours`. Un `HOLD` con cobrado 0 vence por la regla normal (§3.2); el reporte lo lista con su fecha de vencimiento para que el salón lo confirme o lo extienda antes. Con cobrado > 0 no vence (D-14).
- `CANCELLED`: `cancelReason` = `motivo_cancelacion` o «Cancelado en el sistema anterior»; `cancellationChargeAmount` = `cargo_cancelacion` o 0, topado al contratado (D-16, con aviso si se topa); `cancelledAt` = el momento de la importación. Sus abonos entran igual (pagos intactos, §3.2); el reporte cuenta los cancelados con dinero y su suma.
- Ningún evento importado queda `EXPIRED`.

### 4.4 Eventos: fecha, salón, vendedor y ocupación

- **Salón.** `salones` del mapa. El evento guarda ese `venueId`.
- **Vendedor y tasa.** `vendedores` del mapa; `commissionRateBps` = `defaultCommissionBps` de ese usuario al importar (I-07). Si el vendedor cayó en `usuarioPorDefecto` y la columna traía un valor, la nota del evento termina con «Vendedor en el sistema anterior: <valor>».
- **Horas.** Según el `occupancyMode` del salón, con la misma `slotTimesFor` que usa `holdEvent`: `FULL_DAY` ignora horas; `TIME_RANGE` guarda `inicio` y `fin` y, si el evento ocupa, los exige (falta → fila rechazada: la receta debe poner una hora por defecto); si el evento ocupa y el salón es `SHIFTS` → rechazada con el mensaje de `SHIFTS_UNSUPPORTED`, porque la app tampoco aparta en salones por turnos todavía (`periodFor` lo rechaza). Un evento que no ocupa sí entra en un salón por turnos, sin horas.
- **Duración.** Más de una noche (algo que `termina_dia_siguiente` no representa) → rechazada. Duración fuera de 15 min – 7 días (I-01b) → rechazada.
- **Zona y periodo.** `Event.timeZone` = `Company.timeZone`. `period` = `periodFor` (`src/modules/scheduling/period.ts`) con los buffers vigentes del salón. Fecha, horas y periodo se escriben juntos (I-02b).
- **Ocupación.** Una `Occupancy(kind=EVENT)` exactamente para `HOLD`, `CONFIRMED` y `COMPLETED` (I-02), insertada por `scheduling`, con la exclusión GiST como red final (I-01).
- **Choques.** Antes de abrir la transacción se ordenan los eventos que ocupan por `creado` y luego por clave, y se comparan en memoria entre sí y con las ocupaciones que ya hay en la base (bloqueos de P/A, eventos de corridas anteriores). Si dos se cruzan en el mismo salón, entra el primero y el otro se rechaza con «choca con el evento <clave>» (o «choca con un bloqueo»). Un `23P01` dentro de la transacción ya no es una regla sino un error inesperado: invalida la transacción de PostgreSQL y revierte la corrida entera (§5.4).
- **Zona bloqueada.** Si entra alguna ocupación, el caso de uso fija `Company.timeZoneLockedAt` si estaba nulo, con la misma sentencia que `holdEvent` y `admin-block` (D-23).
- **Otros campos.** `tipo`, `asistentes` (entero ≥ 0; inválido → se descarta con aviso), `notas`. Si el contratado es 0 y el evento ocupa, hay aviso.

### 4.5 Abonos

| Estado canónico | En Cita Ágil |
|---|---|
| `aceptado` | `Payment` `POSTED` |
| `por_revisar` | `Payment` `PENDING_REVIEW`, sin comprobante: cae en la cola de revisión de P/A |
| `rechazado`, `anulado` | No se importan; el reporte los cuenta con su suma |

- `paidAt` = la fecha del archivo (§3). Un abono con fecha posterior a hoy → rechazado (nadie registra un día futuro, §3.6).
- `recordedAt` = el momento de la importación: §8.5 ya lo usa para mostrar lo retroactivo.
- `registeredById` = el vendedor del evento.
- `reference` y `note` del archivo.
- **Sin efectos de `registerPayment`:** no hay recibo ni folio (`IssuedDocument`), no se pide contrato, no cambia el estado del evento (ya se decidió en §4.3) y **no hay `CommissionEntry`** (decisión de comisiones). Como lo importado no consume base comisionable, un abono nuevo registrado en la app devenga sobre el contratado menos lo ya comisionado en Cita Ágil (I-07c), es decir, desde la migración.
- Un abono cuyo evento no existe en el archivo → rechazado, con su suma en el reporte. Un abono con importe 0 → rechazado.
- Los comprobantes del sistema viejo (URL) no se traen. La cola de revisión y el detalle del abono deben mostrar un `PENDING_REVIEW` sin comprobante sin romperse; se comprueba en las pruebas y en la revisión renderizada (§7, §8).

### 4.6 Gastos

| Estado canónico | En Cita Ágil |
|---|---|
| `vigente` | `Expense` `POSTED` |
| `anulado` | No se importa; el reporte lo cuenta con su suma |

- `spentAt` = la fecha del archivo; `recordedAt` = el momento de la importación; `byId` = `usuarioPorDefecto` del mapa.
- Con `evento`: `venueId` = el salón del evento. Si ese evento quedó `DRAFT` o `QUOTED` (estados que no admiten gastos, §5.1), el gasto entra como gasto del salón sin evento, con aviso. Si el evento no entró → rechazado en cascada.
- Sin evento: el salón del mapa o, sin él, general.
- `concepto` obligatorio; `proveedor` va a `supplierName`. Importe 0 → rechazado (la base exige `amount > 0`).
- Fecha posterior a hoy → rechazada.

## 5. Garantías, idempotencia y operación

### 5.1 Migración

Una sola migración, de un integrador: tabla `import_records`.

| Columna | Tipo | Nota |
|---|---|---|
| `id` | uuid v7 | |
| `source_system` | text | del mapa |
| `entity` | text | `customer`, `event`, `payment`, `expense` |
| `source_key` | text | clave del archivo |
| `target_id` | text | id en Cita Ágil |
| `run_id` | text | corrida |
| `content_hash` | text | SHA-256 de la fila canónica normalizada, para detectar cambios (§5.4) |
| `created_at` | timestamptz | |

`UNIQUE (source_system, entity, source_key)` e índice en `(entity, target_id)`. Las tablas de negocio no cambian. `Customer.phone` sigue siendo `NOT NULL`; el vacío es `''`.

`import_records` es histórico (I-10): nunca se borra salvo con la instalación.

### 5.2 Actor y permisos

`systemCtx('cli:import', operador)` con alcance `ALL`. Acción nueva `system.import` en la lista `SYSTEM` de `src/lib/authz.ts` y en §4.4 del spec. `importRun` llama `authorize(ctx, 'system.import')` antes de cualquier lectura, y `customersService.importInTx` y `eventsService.importInTx` lo vuelven a llamar. `--operator` (o `OPERATOR`) es obligatorio y no puede ser `desconocido`: sin él, el comando aborta antes de leer nada.

### 5.3 Guardias antes de escribir

`import run` aborta sin cambiar nada si:

1. El asistente no está terminado (`Company.onboardingConfirmedAt` nulo).
2. **La instalación ya opera:** existe algún `Event`, `Payment` o `Expense` cuyo id no está en `import_records`.
3. Un salón o un correo del mapa (`usuarioPorDefecto` incluido) no existe o está archivado.
4. Otra corrida está en curso: `pg_advisory_xact_lock(hashtext('import'))` al abrir la transacción.

### 5.4 Transacción, simulación e idempotencia

- **Primero en memoria.** Toda la lectura, validación, traducción, fusión y detección de choques entre filas ocurre antes de abrir la transacción. Dentro solo se escribe, para no chocar con `idle_in_transaction_session_timeout` (10 s) de `src/lib/db.ts`. Cada sentencia respeta `statement_timeout` (15 s): las inserciones son fila a fila, sentencias cortas y seguidas, sin esperas entre ellas.
- **Todo o nada.** Una corrida es una sola transacción con `withTx(…, { timeoutMs })` amplio (10 min). Las filas rechazadas por las reglas de §4 no son errores: simplemente no se escriben. Un error inesperado revierte la corrida entera y el reporte lo dice.
- **`--dry-run`** recorre exactamente el mismo código, incluidas las escrituras y los choques reales de la base, arma el reporte y fuerza el rollback al final. Nada queda escrito, ni siquiera la bitácora.
- **Idempotencia por clave.** Una clave ya presente en `import_records` (mismo `sistema` y entidad) se salta con «ya importado». Si su `content_hash` cambió, el aviso es «cambió en el archivo; no se actualiza»: los hechos monetarios son inmutables (I-03) y corregir es trabajo de la app. Así se puede repetir la corrida tras arreglar la receta: entra lo que antes se rechazó y nada se duplica.
- Un abono o gasto nuevo cuyo evento ya se importó en una corrida anterior se enlaza a ese evento por `import_records`. El estado de ese evento no se recalcula.

### 5.5 Auditoría

Un `AuditLog` por registro creado: acción `import.customer`, `import.event`, `import.payment` o `import.expense`, `entity`/`entityId` del registro, `after` resumido (estado, fecha, importe en cadena de centavos, clave de origen; sin nombre ni teléfono) y `actorLabel` = «cli:import (<operador>)» (el formato de `actorLabel` de `src/lib/authz.ts`), `actorId` nulo (§4.4). Uno `import.run` al final con los conteos. Todo en la misma transacción (I-09).

### 5.6 Reporte

El comando imprime un resumen legible y, con `--json`, el reporte completo en una línea de JSON, que `importar-remote.sh` guarda. Contiene:

- `run_id`, `sistema`, modo (`check`, `dry-run`, `apply`), inicio, fin, versión de la app.
- Por entidad: leídas, entran, ya importadas, omitidas (estado `rechazado`/`anulado`), rechazadas, con aviso.
- Eventos por estado final y apartados sin abono con su `holdExpiresAt`.
- Totales para cuadrar con el sistema viejo, en pesos: Σ abonos que entran (por método), Σ gastos que entran, Σ contratado de los eventos que entran, y Σ de lo rechazado y lo omitido por entidad.
- Filas rechazadas y avisos: archivo, número de fila, clave de origen, código y motivo.

**Sin datos personales:** ni nombres, teléfonos, correos, conceptos, notas ni referencias. Para saber quién es una fila, el operador abre su CSV.

Códigos de salida: 0 sin rechazos, 3 con rechazos o avisos (la corrida terminó), 1 error o guardia.

### 5.7 Volver atrás

No hay comando de deshacer. `importar-remote.sh` corre el respaldo de la instalación antes de `--apply`. Si el cliente no está conforme, ese respaldo se recupera en una instalación limpia por el procedimiento «Desastre» de `docs/tecnica/operacion.md` (`restore.sh` y `post-restore`), y se vuelve a importar. Restaurar encima de la misma instalación queda fuera del contrato de `restore.sh` (ajuste del cierre, 2026-11-11).

## 6. Privacidad

- Los archivos originales y los CSV viven en la Mac del operador, fuera del repositorio. Ninguna receta, mapa, prueba ni documento lleva datos reales. El volcado de muestra `villanov_db` nunca entra al repo.
- En el VPS, la carpeta de la corrida vive bajo `/root` (0700 de root), es 0700 del usuario del contenedor, se monta de solo lectura en el contenedor y `importar-remote.sh` la borra al terminar con `trap`, salga bien o mal.
- El contenedor de `run` es efímero (`--rm`) y no copia los archivos a ningún volumen.
- El reporte guardado no tiene datos personales (§5.6).
- Lo cargado en Cita Ágil es del cliente: queda en su base y en sus respaldos cifrados como cualquier otro dato.
- El operador borra los archivos de su Mac cuando el cliente confirma, o a más tardar 30 días después de la carga real.
- La consola del operador no ve nada de esto (D-29).

## 7. Pantallas

El único cambio visible. Donde se muestra el teléfono de un cliente (lista de Clientes, ficha, detalle y formulario de cita, coincidencias de duplicados, detalle del evento), un teléfono vacío se muestra como «Sin teléfono» en texto atenuado: etiqueta, no solo color (D-25). Compartir por WhatsApp y el enlace `tel:` ya omiten el vacío; se comprueba. Editar un cliente sin teléfono exige escribirlo (la validación de siempre). La búsqueda de duplicados nunca compara con un teléfono vacío.

Revisión renderizada a 390 y 1280 de la lista y la ficha con un cliente sin teléfono, y de la cola de revisión con un abono importado `por_revisar` sin comprobante (D-25, CA-25).

## 8. Pruebas

**Sin base (`pnpm test`):**

- Lector de CSV: comillas, comas y saltos de línea dentro de campos, comillas dobladas, BOM, CRLF, UTF-8 inválido (error con número de fila), encabezado desconocido, clave repetida.
- Esquema del mapa: campos obligatorios, comodín, valor no mapeado.
- Dinero (`1,250.50` con `decimal: "."`, `1.250,50` con `","`, tres decimales, negativo, vacío) y fechas (`0000-00-00`, 31 de febrero, los tres formatos, hora en el cambio de horario).
- Tabla de estados de §4.3, fila por fila.
- Fusión de clientes, cliente sin teléfono nunca fusionado y etapa derivada.
- Orden, cascada y choques entre filas.

**Con base (`pnpm test:db`):** un juego de CSV canónicos **ficticios** (nombres del diccionario de la semilla, teléfonos sintéticos) que genera `tests/helpers/import-fixture.ts` en una carpeta temporal, con fechas relativas a hoy para que no caduque, y que cubre cada regla. Comprueba:

- conteos del reporte; `--dry-run` deja cero filas nuevas en todas las tablas, incluidas `audit_log` e `import_records`;
- I-02: ocupación exactamente en `HOLD`, `CONFIRMED`, `COMPLETED`; `period` igual a `periodFor`; `timeZoneLockedAt` fijado;
- ningún `CommissionEntry` ni `IssuedDocument` por lo importado;
- un abono registrado después con `registerPayment` sobre un evento importado devenga sobre la base correcta (I-07c);
- repetir la corrida no duplica; una fila cambiada da «no se actualiza»; un abono nuevo de una segunda corrida se enlaza al evento de la primera;
- cada guardia de §5.3 aborta sin cambiar nada;
- choque entre dos eventos importados: entra el primero;
- `AuditLog` con `actorLabel` «cli:import (<operador>)» (el formato de `actorLabel` de `src/lib/authz.ts`) y `actorId` nulo;
- un `HOLD` importado sin abono vence con `expireHoldIfDue` como cualquier otro;
- un abono importado `por_revisar` sin comprobante se acepta y se rechaza con `acceptPayment` / `rejectPayment` como cualquier otro.

**Scripts (`test:ops`):** `sql-a-csv.sh` sobre un mini volcado **sintético** con el mismo esquema que `villanov_db` (filas inventadas, en `scripts/import/recetas/villanov/prueba.sql`) y la receta `villanov`; compara los CSV de salida con los esperados. `importar-remote.sh` borra la carpeta de la corrida también cuando el comando falla.

**Manual del operador (no en CI):** antes de usar la receta con un cliente, se corre en la Mac contra el volcado real de muestra, que nunca va al repo, y se revisa el reporte de `import check`.

## 9. Documentación

Según `docs/agent/playbook.md` → «Documentar una entrega»:

| Carpeta | Contenido |
|---|---|
| `docs/funciones/importacion.md` (nueva) | Las reglas de §4 en lenguaje llano, citando este diseño y el spec |
| `docs/tecnica/importacion.md` (nueva) | Formato canónico, mapa, cómo escribir una receta, `import_records` |
| `docs/tecnica/operacion.md` | La sección del operador: paso a paso de §1.1, borrado a los 30 días, volver atrás |
| `docs/funciones/clientes.md` | Cliente importado sin teléfono |
| `docs/qa/casos/` | Un caso: importar el juego ficticio en una instalación nueva y revisar Calendario, Cobros y Reportes |
| `docs/README.md` y los README de carpeta | Enlaces |

`pnpm docs:check` en verde.

## 10. Parches al spec de producto (aprobados con este diseño)

Los aplica el coordinador como r16:

1. **§1.3:** decisión nueva **D-30 Importador del sistema anterior.** «El operador carga en una instalación que todavía no opera los clientes, eventos, abonos y gastos de un sistema anterior, con un formato canónico de CSV, un mapa de valores por sistema y `pnpm cli import` (simulación y carga idempotente por clave de origen). Escribe el estado final por funciones de importación de cada módulo con el actor `cli:import`; lo importado no genera comisión, recibos ni contratos. Motivo: que un cliente nuevo migre sin captura manual sin romper las invariantes (diseño `2026-11-07-importador-design.md`).» Y su fila en `docs/decisions.md`.
2. **§2.2:** quitar «importación Excel/CSV» de las entregas posteriores (pasa a D-30). La importación de citas, catálogo y devoluciones sigue fuera.
3. **§4.4:** agregar `system.import` a la lista cerrada de acciones de sistema; solo con la instalación sin datos capturados a mano.
4. **§5.1 (`Customer`):** «`phone` puede estar vacío solo si el cliente vino del importador; al editarlo se exige un teléfono válido».
5. **§5.2 (I-10):** agregar `ImportRecord` a los históricos.
6. **§6.4:** «La CLI de importación escribe estados finales por las funciones `import…` de los módulos, no por los casos de uso de captura (D-30)».
7. **§9.1 y §9.2:** requisito **R-17** «Migración desde un sistema anterior determinista, simulable, idempotente y sin romper invariantes» → **CA-28** (abajo).

**CA-28 Importador (D-30).** Con el juego ficticio de pruebas sobre una instalación con el asistente terminado y sin datos: `--dry-run` reporta conteos, rechazos con motivo y avisos, y no deja ninguna fila nueva; `--apply` crea exactamente lo reportado; un evento `activo` pasado queda `COMPLETED` con ocupación, uno futuro con anticipo cubierto `CONFIRMED`, uno futuro sin abono `HOLD` que vence por la regla normal, uno `cancelado` con abonos `CANCELLED` sin ocupación y con los abonos intactos; dos eventos que se cruzan dejan entrar solo al primero; ningún `CommissionEntry` ni `IssuedDocument` nace de lo importado; repetir la carga no duplica nada; con un evento capturado a mano, la carga aborta sin cambios; el reporte no contiene nombres, teléfonos ni conceptos.

## 11. Fuera de alcance

- Lanzar el importador desde la consola del operador (ampliación de D-29, por separado).
- Importar en una instalación que ya opera.
- Citas, catálogo, salones, usuarios, devoluciones, pagos de comisión, comprobantes, documentos y depósitos en garantía (la receta decide si un depósito va como abono o se omite).
- Actualizar o borrar lo ya importado desde el importador.
- Comando de deshacer (se usa el respaldo previo).
- Leer Excel (`.xlsx`) o SQL directamente en la app.
- IA o heurísticas no deterministas para adivinar columnas o valores.

## 12. Riesgos

| Riesgo | Mitigación |
|---|---|
| Las funciones `import…` se desfasan de las reglas de las transiciones cuando el producto cambie | Reutilizan las mismas funciones de dominio (`periodFor`, `slotTimesFor`, `minDeposit`, `depositRuleFor`, `parseMoney`, `tryNormalizeMxPhone`); las pruebas de CA-28 fallan si una invariante se rompe. Toda entrega que cambie una transición revisa su `import…`. |
| Volúmenes mayores a lo previsto (decenas de miles de filas) | Inserciones por lotes; `timeoutMs` configurable; el reporte dice cuánto tardó la simulación antes de cargar. |
| El contratado del sistema viejo no cuadra con lo cobrado | Saldos derivados (I-04): se ven como saldo pendiente o a favor; el reporte da los totales para cuadrar. |
| Un HOLD sin abono vence antes de que el salón lo revise | El reporte los lista con su vencimiento; el operador avisa al cliente y P/A pueden extender o confirmar desde la app. |
| La receta SQL tiene un error y carga datos mal traducidos | `check` en la Mac, `--dry-run` en el VPS y respaldo antes de `--apply`. |

## Relación con otras entregas

| Entrega | Relación |
|---|---|
| 1.0.0 | Se hace después de publicarla. Una migración: la entrega es MENOR por semver (**1.1.0**). |
| V8 onboarding | El Propietario termina `/empezar` (empresa, zona, salones, equipo) antes de importar; el importador lo exige. |
| Semilla de desarrollo | Comparte el diccionario de nombres para los datos ficticios de prueba. No comparten código de escritura: la semilla escribe directo con Prisma solo en desarrollo; el importador escribe por los módulos. |
| V9 operación | Usa `backup.sh` antes de cargar y `restore.sh` para volver atrás. `importar-remote.sh` llega con `subir-ops.sh`. |
| Consola (D-29) | No cambia. |
