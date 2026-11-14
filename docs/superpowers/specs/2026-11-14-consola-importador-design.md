# Consola: importar datos del sistema anterior — diseño

> **Para agentes:** este es el parche 4 del diseño de la consola y amplía D-29. El operador sube a la consola el volcado SQL o los CSV de un cliente nuevo, los convierte, simula la carga y carga, sin correr los cuatro pasos por terminal desde la Mac. El usuario lo aprobó en chat el 2026-11-14. Se aceptan SQL con receta y CSV canónicos. Los archivos se quedan en el VPS hasta la carga real, con un tope de 7 días, y el `.sql` se borra al convertirlo.
>
> Documentos relacionados:
> - Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §1.3 (D-29, D-30) y §10.
> - Consola base: `docs/superpowers/specs/2026-11-06-consola-operador-design.md`.
> - Importador: `docs/superpowers/specs/2026-11-07-importador-design.md` (§1, §5.6, §6 y §11).
> - Patrón que se copia: `docs/superpowers/specs/2026-11-12-consola-landing-design.md`.
> - Plan: `docs/superpowers/plans/2026-11-14-consola-importador-implementation.md`, que se escribe después de aprobar este diseño.

**Objetivo:** que, desde la ficha de cada instalación, el operador:
1. suba un volcado `.sql` con su receta, o los CSV canónicos con su `mapa.json`;
2. ajuste el mapa;
3. simule;
4. cargue, solo si la última simulación corrió sobre esos mismos archivos.

En pantalla solo se ven conteos, totales y filas rechazadas por clave de origen; nunca un dato personal.

**Arquitectura:**
- La consola guarda los archivos en `/root/import-work/<cliente>/`.
- Un script nuevo, `import-work-remote.sh`, hace tres cosas:
  - convierte el `.sql` con el `sql-a-csv.sh` de siempre, que ahora también corre en el VPS;
  - copia `csv/` a una corrida de `/root/importaciones/` y llama a `importar-remote.sh`, que no cambia salvo el resumen (§6);
  - registra la huella de lo que se simuló.
- La carga exige esa huella.
- Un cron diario borra las carpetas con más de 7 días.
- No se reimplementa el importador: siguen mandando `pnpm cli import run` y sus guardias (diseño del importador §5.3).

## Decisiones (usuario, 2026-11-14)

| Pregunta | Respuesta |
|---|---|
| ¿Qué acepta la consola? | **Las dos cosas.** Un volcado `.sql` más una receta de `scripts/import/recetas/`, que el VPS convierte con la MariaDB desechable. O los CSV canónicos con `mapa.json`. |
| ¿Cuánto tiempo se quedan los archivos en el VPS? | **Hasta la carga, con un tope de 7 días.** Se borran al terminar una carga real (código 0 o 3), con «Borrar archivos» o por un cron a los 7 días de la última subida. El `.sql` se borra al terminar la conversión, salga bien o mal. |
| ¿Cómo se habilita «Cargar»? | **Con la última simulación sobre los mismos archivos.** Tiene que haber terminado en 0 o 3 sobre la misma huella. No se repite la simulación dentro de la pantalla de revisión: con mucho historial tardaría más de lo que aguanta una petición. |
| ¿Confirmación? | **Escrita.** La revisión pide escribir el nombre de la instalación, como la baja. Una carga solo se deshace restaurando el respaldo previo (importador §5.7). |
| ¿Revisión por IA? | **Sí, opcional.** Un comando de Claude Code en la Mac, `/revisar-importacion <instalación>`, revisa un paquete de contexto que arma el VPS **sin datos personales** (§11) y propone un `mapa.json` corregido. «Cargar» no la exige. |
| ¿La ruta de la Mac? | **Sigue igual.** `sql-a-csv.sh`, `pnpm cli import check` e `importar.sh` funcionan como hoy. La consola es el camino habitual; la Mac sirve para volcados de más de 40 MiB o para escribir una receta nueva. |

## 1. Forma

- Mismo programa Node sin dependencias (`scripts/ops/consola/`), sin JavaScript en el navegador. El token, Origin y Host se exigen como en el diseño base §6. Las subidas usan el multipart que ya existe (`multipart.mjs`, tope de 40 MiB por petición).
- **La app no cambia.** No hay migración, ni comandos nuevos de la CLI, ni acciones nuevas en `authz`, ni tag nuevo de la imagen. Se despliega con `subir-ops.sh`.
- Se ofrece en todas las instalaciones de la lista, staging incluido, para ensayar. Las guardias del importador ya rechazan una instalación que opera (eventos, abonos o gastos que no vienen del importador), o con salones o usuarios del mapa que no existen. La consola muestra ese rechazo; no lo calcula.

## 2. Carpeta de trabajo

### 2.1 Rutas

| Ruta | Rol |
|---|---|
| `/root/import-work/<cliente>/` | Carpeta de trabajo, 0700 de root. Se crea al subir el primer archivo. |
| `…/origen.sql` | El volcado subido. Solo existe entre la subida y el final de «Convertir». |
| `…/csv/` | Los CSV canónicos (`clientes`, `eventos`, `lineas`, `abonos`, `gastos`) y `mapa.json`. Es lo que se simula y se carga. |
| `…/receta` | Nombre de la receta del último «Convertir». Solo lo usa la revisión por IA (§11). |
| `…/simulacion.json` | La última simulación válida: `{ huella, codigo, corrida, reporte, fin }`. No tiene datos personales. |
| `/root/importaciones/<cliente>/<corrida>/` | Copia temporal para `importar-remote.sh`. Se borra al terminar, igual que hoy. |
| `/root/importaciones/<cliente>/reportes/<corrida>.json` | El reporte. Ya existe y no tiene datos personales (importador §5.6). |

`<cliente>` es la etiqueta de la instalación y sigue la misma regla que la página pública (`CLIENTE` y estar en la lista). Nunca se toma una ruta del formulario. Toda escritura se resuelve con `path.resolve` y se comprueba que quede bajo la carpeta del cliente. Si hay un enlace simbólico dentro de la carpeta, se rechaza.

### 2.2 Huella

La huella es el sha256 de la lista ordenada `nombre + sha256` de los archivos de `csv/`. La calcula solo `import-work-remote.sh`:

```bash
cd csv && find . -maxdepth 1 -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1
```

La consola no la calcula. Para mostrar «Cargar» le basta que exista `simulacion.json` con código 0 o 3: toda subida o conversión lo borra, así que su presencia ya indica que nada cambió desde la simulación. Aun así, el script vuelve a comparar la huella antes de cargar (§4.4).

### 2.3 Estado en pantalla

Sección **«Importar datos»** en la ficha de cada instalación:

- Archivos en `csv/`: nombre, número de filas (líneas menos el encabezado) y fecha de la última modificación. Si hay un `origen.sql` sin convertir, su tamaño. **Nunca** el contenido.
- Si hay `simulacion.json`: fecha, código («lista» o «lista con avisos») y el enlace al trabajo de esa simulación.
- Días que faltan para el borrado automático (7 menos los días desde la última subida).
- Botones:
  - Subir SQL (archivo y receta);
  - Subir CSV;
  - Descargar `mapa.json`;
  - Simular;
  - Cargar, solo con una simulación válida;
  - Borrar archivos.

## 3. Subidas

### 3.1 Volcado SQL

- Un archivo por petición, de hasta 40 MiB (el tope del multipart). Se guarda como `origen.sql` y reemplaza al anterior.
- Validación: el nombre termina en `.sql` y el archivo no está vacío. No se analiza el SQL.
- El mismo formulario trae la **receta**: un `select` con las carpetas de `${ops}/scripts/import/recetas/` que tienen `mapa.json`. Su nombre debe cumplir `^[a-z0-9-]{1,32}$` y existir. Hoy solo hay `villanov`.
- Al guardar el archivo se lanza enseguida el trabajo `import-convertir` (§4.1). Subir y convertir es una sola acción para el operador. Si ya hay un trabajo en curso, responde 409 «Hay un trabajo en curso» **antes** de guardar, así que no queda un `.sql` huérfano.
- Si el archivo pasa de 40 MiB, la consola responde 400 y dice que se use la ruta de la Mac (`operacion.md`, «Importar desde el sistema anterior»).

### 3.2 CSV y mapa

- Uno o varios archivos por petición, a `csv/`. Solo se aceptan `clientes.csv`, `eventos.csv`, `lineas.csv`, `abonos.csv`, `gastos.csv` y `mapa.json`. Cualquier otro nombre rechaza toda la petición con 400 y no se escribe nada.
- `mapa.json`: UTF-8, JSON válido y de hasta 1 MiB. El esquema Zod lo valida la simulación, no la consola.
- Un archivo con el mismo nombre reemplaza al anterior. No se borran los demás.
- Toda subida borra `simulacion.json`. Si la subida trae algún `.csv`, también borra `…/receta`, porque esos datos ya no vienen de esa receta. Subir solo `mapa.json` la conserva.

### 3.3 Descargar `mapa.json`

Un GET autenticado devuelve `csv/mapa.json` con `Content-Disposition: attachment`. Hace falta porque el mapa de la receta trae valores de ejemplo (`usuarioPorDefecto`, `vendedores`, `salones`), y el operador los cambia por los usuarios y salones reales de la instalación antes de simular. El mapa solo tiene correos del equipo del salón y nombres de salones; no tiene datos de los clientes del salón. Ningún CSV se puede descargar.

### 3.4 Borrar archivos

POST con confirmación de un clic, que borra `/root/import-work/<cliente>/` completa. Si hay un trabajo `import-*` en curso para esa instalación, responde 409 y no borra nada.

## 4. Acciones y scripts

Siguen las reglas comunes de la consola:
- un trabajo a la vez;
- bitácora en `/var/log/citaagil/consola/`;
- `OPERATOR=consola`;
- argumentos como arreglo a `spawn`;
- tope de 30 minutos sin matar el proceso;
- reintento con `<id>.datos.json`.

### 4.1 `import-work-remote.sh`

Es un script nuevo en `scripts/ops/`:

```text
Uso: import-work-remote.sh <instalacion> <convertir|dry-run|apply> <operador> [<receta>]
Uso: import-work-remote.sh <instalacion> contexto
Salida: convertir 0 bien, 1 falla; dry-run y apply propagan importar-remote.sh (0, 1, 2, 3); 2 uso o simulación vigente distinta; contexto 0 bien, 1 sin csv/.
```

Valida instalación, modo, operador y, en `convertir`, la receta. Raíz: `IMPORT_WORK_ROOT` (por omisión `/root/import-work`).

**`convertir <receta>`**
1. Exige `origen.sql`. Pone un `trap` que borra `origen.sql` al salir, sea cual sea el código.
2. Borra `simulacion.json` y el contenido de `csv/`. Una conversión siempre parte de cero, así que no se mezclan CSV viejos con los de un volcado nuevo.
3. Corre `scripts/import/sql-a-csv.sh origen.sql <ops>/scripts/import/recetas/<receta> csv/`.
4. Escribe el nombre de la receta en `…/receta`, fuera de `csv/` para que no entre en la huella.
5. Imprime los archivos generados con su número de filas.

**`dry-run`**
1. Exige `csv/eventos.csv` y `csv/mapa.json`, y que no haya enlaces simbólicos.
2. Calcula la huella.
3. Copia `csv/` a una corrida nueva `/root/importaciones/<inst>/<corrida>/` en 0700, con la misma forma de corrida que `importar.sh`.
4. Llama a `importar-remote.sh <inst> <corrida> dry-run <operador>`.
5. Si termina en 0 o 3, escribe `simulacion.json` (0600) con la huella, el código, la corrida, la ruta del reporte y la hora, siempre con las claves en ese orden (`{"huella":…,"codigo":…,"corrida":…,"reporte":…,"fin":…}`), para que bash lo lea sin `node`. Con cualquier otro código borra `simulacion.json`.

**`apply`**
1. Calcula la huella.
2. Exige `simulacion.json` con la misma huella y código 0 o 3. Si no, sale 2 con «los archivos cambiaron o no hay simulación vigente; simula de nuevo».
3. Copia `csv/` a una corrida y llama a `importar-remote.sh … apply`, que ya toma el respaldo antes de escribir y el candado `.ops.lock`.
4. Si termina en 0 o 3, borra `/root/import-work/<inst>/`. Con 1 conserva la carpeta para corregir y volver a simular.

`convertir` se queda junto a la carpeta de trabajo y no toca la instalación, así que no toma su candado.

**`contexto`.** Imprime el paquete de la revisión por IA (§11.1) en una línea de JSON. Solo lee, no toma candado, no cambia `simulacion.json` y no es una acción de la consola: lo llama el comando de la Mac por ssh.

### 4.2 Acciones de la consola

| Acción | Pasos (`armar`) | Revisión |
|---|---|---|
| `import-convertir` | `import-work-remote.sh <cliente> convertir consola <receta>` | No. Se lanza al subir el `.sql`. |
| `import-simular` | `import-work-remote.sh <cliente> dry-run consola` | No. Directo, como «Simular» de la página pública. |
| `import-cargar` | `import-work-remote.sh <cliente> apply consola` | Sí: resumen de la simulación vigente y confirmación escrita. |

Etiquetas en pantalla: «Convertir», «Simular» y «Cargar». Las tres van con `largo: true` y `secreto: false`. `significado()` agrega `import-work-remote.sh` con estos códigos:

| Código | Significado |
|---|---|
| 0 | lista |
| 1 | error, guardia o candado; nada cargado |
| 2 | uso o simulación vigente distinta |
| 3 | lista con avisos o rechazos |

El reintento guarda `{ accion, campos: { cliente, receta? } }`. Reintentar `import-convertir` falla con claridad si ya no hay `origen.sql`, porque el `trap` lo borró: hay que subirlo de nuevo.

### 4.3 Revisión de «Cargar»

1. POST «Cargar» abre la pantalla de **revisión** con la instalación, la fecha de la simulación vigente y el resumen de su reporte (`reportes/<corrida>.json`):
   - conteos por entidad: leídas, entran, ya importadas, omitidas, rechazadas y avisos;
   - eventos por estado;
   - totales en pesos;
   - apartados sin abono, con su vencimiento;
   - número de filas rechazadas. El detalle está en la página del trabajo de simulación (§6).
2. Si no hay `simulacion.json` con 0 o 3, la revisión dice «Simula primero» y no ofrece «Ejecutar».
3. «Ejecutar» exige escribir exactamente el nombre de la instalación (`Escribe «<cliente>» para confirmar`). Si no coincide, responde 400 y no corre nada.
4. La revisión avisa: «Antes de cargar se saca un respaldo. Una carga solo se deshace restaurando ese respaldo en una instalación limpia.»

### 4.4 Doble guardia

La consola solo ofrece «Cargar» si hay una simulación válida. El script lo vuelve a comprobar con la huella. Si alguien cambia `csv/` por ssh entre la simulación y la carga, la carga sale 2 y no escribe nada.

## 5. Borrado automático

- `scripts/ops/import-work-purga.sh [--dias N]`, con 7 días por omisión, recorre `/root/import-work/*/`. Borra cada carpeta cuyo archivo más reciente (sin contar `simulacion.json`) tenga N días o más y escribe una línea en el log por cada una («borrada <cliente>, última subida <fecha>»).
- `subir-ops.sh` lo agrega al bloque de cron de root: `45 3 * * *`, después del respaldo de las 3:15. Log: `/var/log/citaagil/import-work.log`.
- Se salta la carpeta de una instalación con un trabajo `import-*` en curso, según `/var/lib/citaagil/consola/trabajo.json`. Si el archivo falta, no hay trabajo y no se salta ninguna. Si existe pero no se puede leer o no trae `accion` y `cliente`, no borra nada en esa pasada y lo anota en el log.
- No toca `/root/importaciones/*/reportes/`, porque los reportes no tienen datos personales.

## 6. Resumen de la simulación en la bitácora

Hoy `importar-remote.sh` imprime solo los conteos por entidad, con un `node -e`. Ese resumen pasa a un módulo propio, `scripts/ops/import-resumen.mjs`, que exporta `resumenLineas(reporte, { incidencias })` y se puede correr por línea de comandos. `importar-remote.sh` lo llama, y la revisión de «Cargar» (§4.3) usa la misma función sin el detalle de incidencias. El resumen dice:

- conteos por entidad, como hoy;
- eventos por estado;
- totales: abonos por método, gastos, contratado, omitidos y rechazados, en pesos;
- apartados sin abono: cuántos y el vencimiento más próximo;
- incidencias, una por línea: `nivel archivo:fila clave código — motivo`, ordenadas por archivo y fila, con un tope de 200 y la línea «… y N más (ver el reporte)». El reporte no tiene datos personales (importador §5.6), así que la clave de origen y el motivo pueden ir a la bitácora;
- `error`, si lo hay.

El mismo cambio le sirve a `importar.sh` desde la Mac.

## 7. `subir-ops.sh`

Además de `docker-compose.yml` y `scripts/ops`, copia `scripts/import`, sin `scripts/import/tests`, a `/opt/citaagil/ops/scripts/import/`. Así llegan al VPS `sql-a-csv.sh`, `tsv-a-csv.py` y las recetas. Ningún archivo cambia de lugar en el repo.

`sql-a-csv.sh` ya funciona en Linux: usa Docker y `python3 -I`, y el VPS tiene los dos. Se corrige su cabecera («Corre EN LA MAC» → «Corre en la Mac o en el VPS»). La primera conversión descarga `mariadb:11.4.4`.

## 8. Privacidad

| Antes (importador §6) | Ahora |
|---|---|
| Los originales y los CSV viven solo en la Mac; el VPS los tiene durante una corrida. | Si se usa la consola, también viven en `/root/import-work/<cliente>/` (0700 de root) hasta la carga real, «Borrar archivos» o 7 días. El `.sql` se borra al convertir. |
| La consola no ve nada de esto (D-29). | La consola guarda los archivos, pero **nunca muestra su contenido**: solo nombres, filas, fechas, conteos, totales y filas rechazadas por clave de origen. No se descarga ningún CSV ni el `.sql`. |
| — | La revisión por IA (§11) recibe solo el paquete de contexto: códigos, conteos, formatos de fecha, el reporte, el mapa y los salones y usuarios del equipo. Ningún dato de los clientes del salón sale del VPS hacia el modelo. |

Sin cambios:
- la carpeta de la corrida se borra con `trap`;
- el contenedor es efímero;
- el reporte no tiene datos personales;
- ninguna receta ni prueba lleva datos reales;
- la prueba en el VPS usa el volcado sintético `scripts/import/recetas/villanov/prueba.sql`, nunca `villanov_db`;
- los respaldos de la instalación no incluyen `/root/import-work/`.

## 9. Parches a otros documentos (al cerrar la entrega)

### 9.1 Spec de producto, revisión r19

1. **D-29 (§1.3).** Después de la página pública se agrega: «También importa los datos del sistema anterior (D-30): el operador sube el volcado SQL con su receta o los CSV canónicos a `/root/import-work/<cliente>/`, la consola los convierte, simula y carga con `import-work-remote.sh` e `importar-remote.sh`, y la carga exige una simulación vigente de los mismos archivos y confirmación escrita. Esos archivos se borran al cargar, con «Borrar archivos» o a los 7 días; la consola nunca muestra su contenido.» La frase «nunca datos de los clientes del salón» pasa a ser: «De cada instalación lee solo conteos, fechas, salud y configuración no secreta, y nunca muestra datos de los clientes del salón».
2. **§10, viñeta Consola:** se agregan `import-work-remote.sh` (convertir, dry-run y apply desde `/root/import-work/<cliente>/`) y la purga diaria.
3. **Historial:** fila r19, y la fila D-29 de `docs/decisions.md` al día.

### 9.2 Diseños

- **Importador (`2026-11-07-importador-design.md`):**
  - §1.2: la nota «Consola del operador. No lanza el importador…» apunta a este diseño;
  - §6: la última viñeta y la carpeta de trabajo, según §8;
  - §11: se quita «Lanzar el importador desde la consola»;
  - la decisión «¿Dónde vive el archivo del cliente?» lleva una nota de la ampliación del 2026-11-14.
- **Consola (`2026-11-06-consola-operador-design.md`):** anotar el parche 4 junto a los anteriores.

### 9.3 Documentación del área

- `docs/tecnica/operacion.md`:
  - fila de `import-work-remote.sh` e `import-work-purga.sh` en la tabla de scripts;
  - las tres acciones en la tabla de la consola;
  - en «Importar desde el sistema anterior», la ruta de la consola primero y la de la Mac para volcados grandes o recetas nuevas;
  - la purga en el cron.
- `docs/manual/` del operador, si describe el importador: el paso a paso con la consola y el ajuste del mapa.
- `docs/agent/README.md`: una línea del comando `/revisar-importacion`.
- `CHANGELOG.md` → «Sin publicar», en «Para el operador»: una línea.
- `pnpm docs:check` en verde.

## 10. Pruebas

**Unitarias de la consola** (`node --test`):
- Subida de CSV:
  - acepta los seis nombres;
  - un nombre ajeno rechaza toda la petición sin escribir;
  - un `mapa.json` inválido no se escribe;
  - toda subida borra `simulacion.json`.
- Subida de SQL:
  - una extensión distinta de `.sql` o un archivo vacío dan 400;
  - una receta inexistente o con un nombre inválido da 400;
  - el archivo se guarda como `origen.sql`.
- Rutas: un cliente o una receta con `..` o `/` dan 400; nada se escribe fuera de `/root/import-work/<cliente>/`.
- Estado de la ficha: muestra nombres, filas y fechas, y nunca el contenido. Con un CSV de prueba que lleva un nombre ficticio, el HTML de la ficha no contiene ese nombre.
- `armar()`: pasos y argumentos de las tres acciones; `import-cargar` sin confirmación exacta → error.
- Servidor:
  - sin token, Origin o Host → 403;
  - revisión de «Cargar» sin `simulacion.json` → no hay «Ejecutar»;
  - «Borrar archivos» con un trabajo `import-*` en curso → 409;
  - un trabajo a la vez.

**Shell** (`scripts/ops/tests/`, con `docker` y `importar-remote.sh` simulados como en las pruebas que ya existen):
- `import-work-remote.test.sh`:
  - `convertir` borra `origen.sql` también si `sql-a-csv` falla;
  - vacía `csv/` antes de convertir;
  - `dry-run` 0/3 escribe `simulacion.json` y 1 lo borra;
  - `apply` sin simulación, o con la huella cambiada → 2 sin llamar a `importar-remote`;
  - `apply` 0/3 borra la carpeta y 1 la conserva;
  - enlaces simbólicos → 1.
- `import-work-purga.test.sh`: borra lo viejo (con `touch -d`), conserva lo reciente y respeta `--dias`.
- `importar-remote.test.sh`: el resumen incluye totales e incidencias, con el tope de 200.
- `subir-ops`: el tar incluye `scripts/import/sql-a-csv.sh` y las recetas, y excluye `scripts/import/tests`. Puede ser una prueba del armado del tar, si ya existe un patrón; si no, se revisa a mano en la puerta.

**Puerta en el VPS** (con el OK del usuario, en staging):
1. `subir-ops.sh`.
2. Subir `prueba.sql` con la receta `villanov`.
3. Ver los CSV con sus filas.
4. Descargar el mapa, ajustar `usuarioPorDefecto` y `salones` a staging, y subirlo.
5. Simular y ver el resumen.
6. Cargar con confirmación y comprobar que `/root/import-work/staging/` desapareció.
7. Correr `import-work-purga.sh --dias 0` sobre una carpeta de prueba.

## 11. Revisión por IA (opcional)

Es un paso entre «Simular» y «Cargar». Se corre en la Mac con Claude Code y revisa lo que la simulación sola no explica: si el mapa traduce bien el sistema anterior a esta instalación. No cambia la consola y no bloquea la carga.

### 11.1 Paquete de contexto

Lo arma `import-work-remote.sh <instalación> contexto` en el VPS. Un script Node sin dependencias, `scripts/ops/import-contexto.mjs`, lee `csv/` y aplica los `columnas` del mapa para encontrar cada columna canónica. Su salida es una línea JSON `{ "v": 1, … }`:

| Clave | Contenido |
|---|---|
| `instalacion`, `generado` | Etiqueta y hora. |
| `simulacion` | `simulacion.json` (huella, código, corrida, fecha) o `null`. |
| `reporte` | El reporte de esa simulación (importador §5.6), completo. Ya no tiene datos personales. |
| `mapa` | `csv/mapa.json` tal cual. |
| `receta` | La receta del último «Convertir», si lo hubo. `convertir` la anota en `…/receta`, que una subida de CSV borra. |
| `archivos` | Por archivo: filas y encabezados. |
| `valores` | Valores distintos con su conteo, **solo** de una lista cerrada de columnas: `eventos.{estado,salon,vendedor,tipo,termina_dia_siguiente}`, `lineas.tipo`, `abonos.{estado,metodo}` y `gastos.{estado,metodo,categoria,salon}`. Hasta 50 valores por columna, cada uno de hasta 60 caracteres, y «… N más». La celda vacía cuenta como `""`. |
| `fechas` | Por columna de fecha u hora (`eventos.{fecha,inicio,fin,creado}`, `abonos.fecha`, `gastos.fecha`, `clientes.creado`): mínimo y máximo como texto, 3 ejemplos del formato y cuántas celdas vacías hay. |
| `destino` | Lo que tiene la instalación para recibir: nombres de los salones activos, y correo y rol de los usuarios activos. Se lee con `dc exec -T db psql … -tAc`, con el mismo patrón de `upgrade-remote.sh`. Son datos del equipo del salón, no de sus clientes, y son los mismos que el operador escribe en el mapa. |

**Nunca entran** las columnas `nombre`, `telefono`, `correo`, `notas`, `descripcion`, `concepto`, `referencia`, `nota`, `proveedor`, `motivo_cancelacion` ni `cliente`, ni ninguna fila completa. La lista es cerrada: una columna nueva del formato canónico no entra hasta que se agregue a propósito.

### 11.2 Comando `/revisar-importacion`

Skill del repo en `.claude/skills/revisar-importacion/SKILL.md`, con `disable-model-invocation: true`: solo lo lanza el operador, porque corre ssh. Recibe `<instalación>` y, opcionalmente, `--host` (por omisión `lebytek-vps`).

1. Trae el paquete: `ssh <host> bash /opt/citaagil/ops/scripts/ops/import-work-remote.sh <instalación> contexto`.
2. Lee las reglas que aplican: diseño del importador §3 (mapa) y §4 (traducción), y `src/import/mapa.ts` y `valores.ts` para los valores válidos.
3. Revisa y escribe un dictamen en español llano:
   - valores de `valores` sin traducción en el mapa y sin comodín: los mismos que darán «valor no mapeado»;
   - comodines que esconden algo raro, como un `"*": "OTHER"` que se traga el 40 % de los gastos;
   - vendedores que caen en `usuarioPorDefecto`, y correos o salones del mapa que no están en `destino`;
   - formatos de fecha que no cuadran con `formatos.fecha`, y fechas vacías u imposibles;
   - del reporte: rechazos agrupados por código, cancelados con dinero, apartados sin abono que vencen pronto y totales que el operador debe cuadrar con el sistema anterior (los dice, no los inventa);
   - si no hay simulación vigente, lo dice y revisa solo mapa y valores.
4. Termina con uno de tres veredictos:
   - **«Listo para cargar»**;
   - **«Corrige el mapa»**: escribe el `mapa.json` propuesto en el scratchpad de la sesión y muestra el diff;
   - **«Hay que revisar el sistema anterior»**: cuando el problema está en los datos y no en el mapa. Da la clave de origen, nunca el contenido.
5. Subir el mapa corregido: el operador lo sube desde la consola (§3.2), o el comando lo sube por `scp` a `csv/mapa.json` **solo si el operador lo confirma en ese momento**. Toda subida borra `simulacion.json`, así que hay que volver a simular. El comando lo dice.

El comando nunca simula, carga, borra ni lee los CSV directamente.

### 11.3 Pruebas de la revisión

- `import-contexto.test.mjs` (`node --test`):
  - con CSV de prueba que llevan nombres, teléfonos, correos y notas ficticios y reconocibles, la salida no contiene ninguno;
  - aplica los `columnas` del mapa;
  - respeta los topes de 50 valores y 60 caracteres;
  - una columna fuera de la lista cerrada no aparece aunque exista en el CSV.
- `import-work-remote.test.sh`: `contexto` sin `csv/` sale 1; con `csv/` imprime una sola línea JSON y no toca `simulacion.json`; `psql` simulado.
- Puerta: en staging, después de simular `prueba.sql` con el mapa de ejemplo sin ajustar, `/revisar-importacion staging` debe señalar `usuarioPorDefecto` y `salones` y proponer los de `destino`.

## Criterios de aceptación

1. Desde la ficha se sube un `.sql` con su receta; «Convertir» deja los CSV en `csv/` y el `.sql` ya no existe, salga bien o mal.
2. Se suben los CSV canónicos y `mapa.json`. Un nombre ajeno se rechaza y no se escribe nada.
3. El `mapa.json` se descarga y se vuelve a subir. Ningún CSV ni el `.sql` se pueden descargar.
4. «Simular» corre `importar-remote.sh` en dry-run sobre una copia, y la bitácora muestra conteos, totales e incidencias sin datos personales.
5. «Cargar» solo aparece con una simulación vigente (0 o 3) de los mismos archivos, pide escribir el nombre de la instalación y, con 0 o 3, borra la carpeta de trabajo. Si los archivos cambiaron, el script no carga.
6. «Borrar archivos» y la purga de 7 días borran la carpeta; la purga queda en el cron de `subir-ops.sh`.
7. La ficha nunca muestra contenido de los archivos. Cualquier POST sin token, Origin o Host → 403.
8. `importar.sh` y `sql-a-csv.sh` desde la Mac siguen funcionando sin cambios obligatorios.
9. `import-work-remote.sh <instalación> contexto` entrega el paquete de §11.1 sin ningún dato personal de los clientes del salón, y `/revisar-importacion` da un dictamen con uno de los tres veredictos. Solo sube un mapa con la confirmación del operador.

## Fuera de alcance

- Subidas de más de 40 MiB, o en streaming (se usa la ruta de la Mac).
- Editar el mapa en pantalla. Se descarga, se edita fuera y se sube.
- Escribir o probar recetas nuevas desde la consola. Eso es trabajo de desarrollo, con `check` en la Mac.
- Ver o descargar las filas rechazadas con sus datos. El operador busca la clave de origen en su sistema o en su copia.
- Excel (`.xlsx`) directo.
- Que la revisión por IA sea obligatoria para cargar, o que vea filas o datos personales (decidido el 2026-11-14: solo el paquete de §11.1).
- IA dentro de la consola o de la app. La revisión vive en Claude Code, en la Mac.
- Importar en una instalación que ya opera (lo rechazan las guardias del importador).
- Cambios en la app, la CLI o el esquema.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Los datos de un cliente se quedan en el VPS más de lo necesario | Se borran al cargar, con el botón o a los 7 días por cron. El `.sql` se borra al convertir. La ficha dice cuántos días faltan. |
| Se carga algo distinto de lo que se simuló | Huella en `simulacion.json`, que toda subida borra, y una segunda comprobación en el script antes de `apply`. |
| La conversión en el VPS compite por memoria con las instalaciones | La MariaDB desechable vive solo durante la conversión y sin red. Hay un trabajo a la vez. El VPS tiene unos 5 GB libres. |
| El mapa de la receta trae usuarios o salones de ejemplo | La simulación los rechaza con su motivo. La ficha recuerda «ajusta `usuarioPorDefecto`, `vendedores` y `salones` del mapa antes de simular». |
| El paquete de la revisión filtra un dato personal | Lista cerrada de columnas, topes de longitud y una prueba con datos ficticios reconocibles. Las columnas de texto libre nunca entran. |
| La IA propone un mapa equivocado | Es solo una propuesta con diff. La simulación vuelve a validar todo y «Cargar» sigue exigiendo una simulación vigente. |
| La purga borra mientras corre un trabajo | La purga se salta la carpeta de la instalación que tenga un trabajo `import-*` en curso, según `trabajo.json` de la consola. |

## Relación con otras entregas

- **Requiere:** el importador en la imagen de la instalación (1.1.0, D-30) y la consola con multipart (parche 3, 1.1.1).
- **No toca** el esquema de Prisma ni la app. Se despliega con `subir-ops.sh`, sin tag nuevo de la imagen. La línea de `CHANGELOG.md` sale en la siguiente versión que se publique.
- **Proceso:** spec y plan aquí; la ejecución en otra sesión, con una rama sacada de `main` actualizado.
