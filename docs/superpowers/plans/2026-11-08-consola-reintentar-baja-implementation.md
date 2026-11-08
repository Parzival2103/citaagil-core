# Consola: reintentar, corregir, otro enlace y baja — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Lee primero `AGENTS.md`.

**Goal:** Que la consola del operador:
- reintente un trabajo fallido con los mismos datos;
- deje corregir el formulario del alta cuando su simulación no pasa;
- genere otro enlace del Propietario desde la página del alta;
- dé de baja una instalación, con confirmación escrita.

Todo sin escribir comandos en el VPS.

**Architecture:**
- **La consola no reimplementa nada.** La baja es un script nuevo, `scripts/ops/baja-remote.sh`, que hace los pasos de la baja manual de `docs/tecnica/operacion.md` («Baja de un cliente (a mano)»). La consola lo llama como a los demás.
- **Datos del trabajo:** al lanzar un trabajo, la consola guarda junto a su bitácora `<id>.datos.json` con los campos del formulario. Con ellos arma el reintento.
- **Sin cambios en la app**, sin dependencias npm nuevas y sin migración.

**Tech Stack:** Node ≥ 18 del VPS (solo módulos `node:`); Bash 5 con `lib/comun.sh` y `lib/alta.sh`; `node:test` y la suite de shell de `scripts/ops/tests/`.

**Spec:**
- `docs/superpowers/specs/2026-11-06-consola-operador-design.md`: §3, §3.1 y §3.2; criterios 10 a 12; «Parche 2».
- Spec de producto r15: D-29 y §10, viñeta de la consola. Ya aplicado por el coordinador, con la aprobación del usuario del 2026-11-08.
- Requisitos que sigue: R-10 (operación) y CA-24 (operación sin pasos manuales), los mismos de la consola original.

## Global Constraints

- **Predecesores en `main`, antes de empezar:**
  - el PR de `fix/alta-espera-nginx` (espera tras recargar nginx en `lib/alta.sh` y `COPYFILE_DISABLE=1` en `subir-ops.sh`);
  - el PR de este plan y del parche al diseño (`docs/plan-consola-baja`).
- **Rama** desde `main` actualizado:

  ```bash
  git fetch origin && git worktree add .worktrees/consola-baja -b cursor/consola-baja origin/main
  ```

- **Seguridad, igual que la consola** (diseño §6):
  - todo `POST` con token y `Origin` propio;
  - argumentos como arreglo a `spawn`, nunca dentro de una cadena de shell;
  - todo valor escapado al pintarse;
  - el directorio de una instalación sale de la lista o de `$CITAAGIL_ROOT/<cliente>` validado, **nunca del formulario**;
  - `<id>.datos.json` nunca lleva el token ni el enlace.
- **La baja es irreversible.** Ninguna prueba corre la baja real fuera de dobles. El script exige la confirmación y rechaza staging aunque la consola ya lo haya hecho.
- **No se borran los respaldos del hosting** (`cifrado:<cliente>/`), en ningún caso.
- **Español** en páginas, bitácoras y alertas. Las alertas usan `alerta.sh` (`FALLA`, `OK`, `BAJA`).
- **Un commit por tarea**, con `feat|fix|test|docs(consola|ops): …`.
- El usuario fusiona. Los pasos en el VPS (Task 6), solo con su OK en el momento.

## File Map

| Archivo | Cambio | Task |
|---|---|---|
| `scripts/ops/consola/trabajos.mjs` | `lanzar` guarda `<id>.datos.json`; `leerTrabajo` lo devuelve como `datos` | 1 |
| `scripts/ops/consola/servidor.mjs` | `POST /corregir`; botones de reintento y de otro enlace; `baja` en revisar/ejecutar; `bajaEl` en la ficha | 1, 4 |
| `scripts/ops/consola/paginas.mjs` | botones «Reintentar con los mismos datos», «Corregir los datos», «Generar otro enlace»; «Dar de baja» y su confirmación | 1, 4 |
| `scripts/ops/consola/acciones.mjs` | acciones `baja-simular` y `baja`; significados de `baja-remote.sh` | 4 |
| `scripts/ops/consola/fichas.mjs` | `bajaEl` válido; sin avisos para una ficha dada de baja | 4 |
| `scripts/ops/consola/config.mjs` | `raiz` (`CITAAGIL_ROOT`, `/srv/citaagil`) | 4 |
| `scripts/ops/lib/alta.sh` | `ini_quitar`, `vigia_quitar`, `sitio_borrar` | 2 |
| `scripts/ops/lib/comun.sh` | `instalaciones` salta las carpetas con la marca `.baja` | 2 |
| `scripts/ops/baja-remote.sh` | nuevo | 3 |
| `scripts/ops/tests/alta-dobles.sh` | dobles de `vigia_quitar`, `sitio_borrar`, `respaldo_final` | 3 |
| `scripts/ops/tests/baja-remote.test.sh`, `scripts/ops/tests/alta-lib.test.sh`, `scripts/ops/consola-*.test.mjs` | pruebas | 1–4 |
| `docs/tecnica/operacion.md`, `docs/funciones/operacion.md`, `CHANGELOG.md` | documentación | 5 |

---

### Task 1: Datos del trabajo, reintentar, corregir y otro enlace

Requisitos: diseño §3.1; criterio 10.

- [ ] **Step 1: pruebas primero** en `scripts/ops/consola-servidor.test.mjs` y `consola-acciones.test.mjs` (los dobles de scripts que ya usan):
  - lanzar un alta deja `<id>.datos.json` (modo 600) con `{ accion: 'alta', campos: {cliente, dominio, alias, version, plan, salones, correo, nombre} }`, solo esas claves y sin `token`;
  - la página de un alta terminada con código 4 tiene un formulario `POST /revisar` con el token, `accion=alta` y los mismos campos ocultos, y el botón «Reintentar con los mismos datos»;
  - una terminada en 0 no lo tiene, y tampoco la de un trabajo sin `datos.json` (los de antes de este cambio);
  - lo mismo para `actualizar` y `dominio`, pero **no** para `enlace`, que es corto y no deja datos;
  - un alta con simulación que no pasa: la revisión ofrece «Corregir los datos», un `POST /corregir` con token y los campos. `/corregir` responde 200 con la página principal y el formulario del alta lleno con esos valores, escapados. `/corregir` sin token da 403;
  - un alta terminada en 0, sin enlace en memoria (ya mostrado o la consola se reinició), muestra «Generar otro enlace»: un `POST /revisar` con `accion=enlace`, el cliente y el correo del alta.
- [ ] **Step 2: `trabajos.mjs`.**
  - `lanzar(accion, cliente, pasos, campos = null)`: si llegan `campos`, escribe `join(dirLogs, `${id}.datos.json`)` con `{ accion, campos }`, flag `wx` y modo 600, antes de correr el primer paso.
  - `leerTrabajo(id)` devuelve además `datos`: el JSON si existe y es válido, si no `null`. Un JSON roto no tumba la página.
  - `historial` sigue listando solo `*.log`.
- [ ] **Step 3: `servidor.mjs`.**
  - `ejecutar` pasa a `lanzar` los campos filtrados con `CAMPOS[accion]` de `paginas.mjs`: la misma lista que la revisión pasa a «Ejecutar».
  - `POST /corregir`: valida token y `Origin` como todo `POST`. Responde `principal(res, { campos })` con los campos del alta. No corre nada.
  - `verTrabajo` pasa `datos` a `paginas.trabajo`.
- [ ] **Step 4: `paginas.mjs`.**
  - En `trabajo()`, si `!info.corriendo && info.code !== 0 && info.datos` y la acción está en `['alta', 'actualizar', 'dominio', 'baja']`: `formulario('/revisar', token, ocultos de datos.campos más accion, 'Reintentar con los mismos datos')`. Encima, una línea: «Vuelve a revisar y a simular con estos datos; el script sigue donde quedó».
  - En `trabajo()`, si es un alta terminada en 0, `!hayEnlace` y no hay secreto: «Generar otro enlace» con `accion=enlace`, `cliente` y `correo` de `datos.campos`.
  - En `revision()`, cuando `simulacion.code !== 0` y la acción es `alta`: además del aviso, `formulario('/corregir', token, ocultos de CAMPOS.alta, 'Corregir los datos')`.
- [ ] **Step 5:** `node --test scripts/ops/*.test.mjs` en verde; `pnpm lint` y `prettier --check scripts/ops/consola`.
- [ ] **Step 6:** commit `feat(consola): reintentar con los mismos datos, corregir y otro enlace`.

### Task 2: Funciones de baja en `lib/alta.sh`

Requisitos: diseño §3.2, pasos 4 y 5.

- [ ] **Step 1: pruebas primero** en `scripts/ops/tests/alta-lib.test.sh`:
  - `ini_quitar instalaciones prueba` sobre un INI con `[instalaciones]` (`prueba = https://…` y `otro = https://…`) y otra sección: quita solo esa línea, conserva el resto y el orden, y sale 0. Si la clave no está, deja el INI igual y sale 0.
  - `ini_quitar` no toca una clave igual en otra sección.
- [ ] **Step 2: `ini_quitar`**, junto a `ini_poner` y con su mismo estilo (`awk`, INI en stdin → stdout): `ini_quitar <sección> <clave>`.
- [ ] **Step 3: `vigia_quitar <nombre>`**, espejo de `vigia_poner`:
  - lee `vigia.ini` con `rclone cat`;
  - si la clave existe, deja `vigia.ini.bak-<UTC>` (conserva 3) y sube el INI sin ella;
  - comprueba que ya no esté;
  - si no estaba, sale 0 sin escribir.
- [ ] **Step 4: `sitio_borrar <dominio>`**:
  - si `sitio_existe`, corre `clpctl site:delete --domainName=<d> --force` (antes, en el VPS y en solo lectura, `clpctl site:delete --help` para confirmar la opción que evita la pregunta interactiva);
  - después `nginx_asentar`, y comprueba que ya no exista;
  - si no existía, sale 0.
- [ ] **Step 5: `instalaciones` salta `.baja`.** En `lib/comun.sh`, una carpeta con `.env` **y** `.baja` no sale en la lista (ni staging, si algún día la tuviera). Prueba en `scripts/ops/tests/instalaciones.test.sh`: con `prueba/.env` y `prueba/.baja`, `instalaciones` no la lista y `dir_de prueba` sale distinto de 0. El `.env` no se toca: el compose lo usa (`env_file: .env`) para bajar los contenedores.
- [ ] **Step 6:** suite de shell en `bash:5` y `shellcheck` como en CI; commit `feat(ops): quitar del vigía, borrar el sitio y saltar las bajas`.

### Task 3: `baja-remote.sh`

Requisitos: diseño §3.2; criterios 11 y 12.

- [ ] **Step 1: pruebas primero**, en `scripts/ops/tests/baja-remote.test.sh` con `ALTA_DOBLES` como `alta-remote.test.sh`. Carpeta temporal como `CITAAGIL_ROOT`, con `prueba/.env`, `prueba/dominios.txt` (`canonico vns.ejemplo.com` y `alias www.vns.ejemplo.com`) y `$CITAAGIL_ESTADO/prueba.app`. Casos:
  1. Sin `--confirmar`, o con otro nombre: sale 2 y `$LLAMADAS` queda vacío.
  2. `staging`, o un nombre que empieza con `staging` o `citaagil`: sale 2.
  3. Una carpeta que no existe: sale 3.
  4. `--dry-run`: sale 0 sin llamadas. La salida lista los dos dominios, «contenedores y volúmenes de prueba», el último respaldo («nunca» si no hay marcas) y si habrá respaldo final.
  5. **Real, sin respaldos previos:**
     - el orden en `$LLAMADAS` es `respaldo_final` (intento), `vigia_quitar prueba`, `sitio_borrar vns.ejemplo.com`, `sitio_borrar www.vns.ejemplo.com`, `dc … down -v --remove-orphans`;
     - la carpeta y `prueba.*` del estado ya no existen;
     - hay una alerta `BAJA prueba`;
     - la última línea es `RESULTADO: baja lista …` y sale 0.
  6. **Con `backups/ULTIMA_SUBIDA` y `FALLA_EN=respaldo_final`:** sale 4, no hay `vigia_quitar` ni `sitio_borrar` ni `down`, y la carpeta sigue con su `.env`.
  7. **Sin respaldos previos y `FALLA_EN=respaldo_final`:** sigue, sale 0, y la bitácora dice que no hubo respaldo final.
  8. **Baja a medias** (`FALLA_EN=sitio_borrar`): sale 4, la carpeta tiene `.baja` y conserva su `.env`. Al volver a correr sin la falla, no repite el respaldo final (ya hay `.baja`) y termina en 0. `vigia_quitar` se vuelve a llamar, pero la función real no escribe si la clave ya no está.
  9. La salida y la bitácora no contienen el `.env` ni ninguna contraseña.
- [ ] **Step 2: `baja-remote.sh`**, con la forma de `alta-remote.sh` (`log`, `fin`, `alto`, `falla` y `ALTA_DOBLES` al final de las cargas). Uso:

  ```
  baja-remote.sh [--dry-run] [--operador <nombre>] --confirmar <cliente> <cliente>
  ```

  Salida: 0 lista · 2 uso o confirmación distinta · 3 no existe · 4 falló a medias, volver a correr.

  Pasos, en este orden:
  1. **Revisiones.**
     - `validar_cliente` (que ya rechaza `staging*` y `citaagil*`);
     - `--confirmar` igual al cliente;
     - `DIR="$CITAAGIL_ROOT/$CLIENTE"` con `.env` (con o sin `.baja`: una baja a medias se vuelve a correr);
     - dominios de `dominios_canonico` y `dominios_alias`.

     Con `--dry-run`, imprime el resumen y sale 0.
  2. **Respaldo final** (`respaldo_final`, que llama a `"$OPS/backup.sh" "$DIR"`):
     - solo si **no** existe `.baja` (en una baja a medias ya se tomó);
     - va **antes** de tomar el candado, porque `backup.sh <dir>` toma el mismo `.ops.lock` y esperaría 30 min;
     - con `backups/ULTIMO_LOCAL` o `backups/ULTIMA_SUBIDA` y el respaldo falla: `falla` sin tocar nada más;
     - sin esas marcas, se intenta: si falla, `log "AVISO: sin respaldo final (la instalación nunca tuvo respaldos)"` y sigue.
  3. **Candado** `exec 9>"$DIR/.ops.lock"; flock -n 9` (si no, `alto "otra operación en curso"`).
  4. `touch .baja`: desde aquí `instalaciones` la salta.
  5. `vigia_quitar "$CLIENTE"`.
  6. `sitio_borrar` por cada dominio.
  7. `dc down -v --remove-orphans`, desde `$DIR` (`dc` es `docker compose --profile prod` de `lib/comun.sh`; el proyecto sale de `COMPOSE_PROJECT_NAME` del `.env`).
  8. Suelta el candado, `rm -rf -- "$DIR"` (solo si `$DIR` empieza con `$CITAAGIL_ROOT/` y el cliente pasó la validación) y `rm -f "$CITAAGIL_ESTADO/$CLIENTE".*`.
  9. `"$OPS/alerta.sh" "BAJA $CLIENTE: instalación borrada; sus respaldos del hosting se conservan"`, y `fin "baja lista: $CLIENTE (respaldos del hosting intactos)" 0`.

  La bitácora va a `/var/log/citaagil/altas.log`, como el alta.
- [ ] **Step 3: dobles** en `alta-dobles.sh`: `respaldo_final`, `vigia_quitar` y `sitio_borrar` anotan y respetan `FALLA_EN`; `dc` ya anota.
- [ ] **Step 4:** suite de shell y `shellcheck`; `funciones-definidas.test.sh` cubre el script nuevo; `subir-ops.sh` ya copia `scripts/ops`. Commit `feat(ops): baja-remote.sh`.

### Task 4: «Dar de baja» en la consola

Requisitos: diseño §3 (tabla), §3.2; criterios 11 y 12.

- [ ] **Step 1: pruebas primero.**
  - **`consola-acciones.test.mjs`:**
    - `armar('baja-simular', {cliente:'prueba'}, ctx)` da `baja-remote.sh --dry-run --operador consola --confirmar prueba prueba`;
    - `armar('baja', {cliente:'prueba', confirmacion:'prueba'}, ctx)` da el mismo comando sin `--dry-run`, `largo: true`;
    - con `confirmacion:'Prueba'` o vacía, `ok:false` con «escribe «prueba» para confirmar»;
    - con `cliente:'staging'`, `ok:false`;
    - una carpeta que no está en `ctx.instalaciones` pero sí en disco (`ctx.existe(dir)`; baja a medias) se acepta; una que no está en ninguno de los dos, no;
    - `significado('baja-remote.sh', 4)` da «falló a medias, volver a correr».
  - **`consola-servidor.test.mjs`:**
    - «Dar de baja» en la página principal para un cliente y no para staging;
    - `POST /revisar` con `accion=baja` corre la simulación y pinta su salida, más el campo «Escribe prueba para confirmar» dentro del formulario de «Ejecutar»;
    - `POST /ejecutar` con la confirmación mal escrita da 400 y no lanza nada (el doble de `spawn` no se llama);
    - con la correcta, lanza el trabajo, y al terminar en 0 la ficha de `prueba` tiene `bajaEl` con la fecha de hoy en `America/Monterrey`;
    - `/ejecutar` con `accion=baja-simular` da 400, como `alta-simular`.
  - **`consola-fichas.test.mjs`:** `validarFicha` conserva `bajaEl` (`AAAA-MM-DD`), y `avisosFicha` no da avisos para una ficha con `bajaEl`.
- [ ] **Step 2: `config.mjs`:** `raiz: env.CITAAGIL_ROOT ?? '/srv/citaagil'`.
- [ ] **Step 3: `acciones.mjs`:**
  - acciones `baja-simular` y `baja`: `errorCliente` y el directorio de `ctx.instalaciones`, o `join(ctx.raiz, cliente)` si `ctx.existe` lo encuentra con `.env` (una baja a medias tiene `.baja` y ya no sale en la lista);
  - la confirmación solo se exige en `baja`;
  - `SIGNIFICADOS['baja-remote.sh'] = {0:'lista', 2:'uso o confirmación distinta', 3:'no existe; nada que hacer', 4:'falló a medias, volver a correr'}`.
- [ ] **Step 4: `paginas.mjs`:**
  - `CAMPOS.baja = ['cliente']`. La confirmación no se guarda en `datos.json`: el reintento vuelve a pedirla;
  - `NOMBRE_ACCION.baja = 'Dar de baja'`;
  - en `accionesDe`, salvo staging: «Dar de baja» con la advertencia «Borra la instalación, sus contenedores, sus datos y su sitio. Los respaldos del hosting se conservan.» y el botón «Revisar»;
  - en `revision()` para `baja`: la simulación, y dentro del formulario de «Ejecutar» `entrada('Escribe «<cliente>» para confirmar', 'confirmacion', '', ' required autocomplete="off"')`.
- [ ] **Step 5: `servidor.mjs`:**
  - `revisar` simula también la baja, como el alta;
  - `ejecutar` valida con `armar('baja', …)`, que exige la confirmación;
  - al terminar en 0, la ficha recibe `bajaEl`. Igual que el alta crea la ficha al lanzar, pero aquí al terminar: se hace en `verTrabajo` o donde `enCurso()` cierra, comprobando `info.accion === 'baja' && info.code === 0`, una sola vez.
- [ ] **Step 6:** `node --test scripts/ops/*.test.mjs`, `pnpm lint` y `prettier`. Commit `feat(consola): dar de baja una instalación con confirmación escrita`.

### Task 5: Documentación

- [ ] **`docs/tecnica/operacion.md`:**
  - la tabla de scripts gana `baja-remote.sh`;
  - en «Consola del operador», la fila «Dar de baja», el reintento, «Corregir los datos» y «Generar otro enlace»; la viñeta «La baja de un cliente, el respaldo y el ensayo no están en la consola» pasa a «El respaldo y el ensayo no están en la consola»;
  - «Baja de un cliente (a mano)» pasa a «Baja de un cliente»: desde la consola o con `baja-remote.sh`, qué hace y qué no borra. Los pasos manuales quedan como respaldo, si el script no pudiera correr.
- [ ] **`docs/funciones/operacion.md`:** OPE-RN-24 menciona la baja y el reintento. Nueva OPE-RN-25: la baja en lenguaje llano (confirmación escrita, respaldo final, los respaldos del hosting se conservan, staging no). En «Límites actuales», la baja deja de ser manual. Tabla «Quién puede hacerlo»: fila «Dar de baja una instalación», solo el operador.
- [ ] **`CHANGELOG.md`**, en «Para el operador» de la versión sin publicar: reintentar, corregir, otro enlace y baja desde la consola.
- [ ] `pnpm docs:check` y `prettier --check docs`. Commit `docs(consola): reintentar y baja`.

### Task 6: Puerta, PR y prueba en el VPS

- [ ] **Step 1: puerta en la rama:**
  - `node --test scripts/ops/*.test.mjs`;
  - suite de shell en `bash:5`;
  - `shellcheck` con el comando de CI;
  - `pnpm lint`, `pnpm docs:check` y `prettier`.

  No hace falta la puerta de la app, porque no hay cambios en `src/`. Si los hay, la puerta completa.
- [ ] **Step 2:** PR con la etiqueta `ops`. Esperar CI en verde y la fusión del usuario.
- [ ] **Step 3: en el VPS, con el usuario** (coordinador):
  1. `subir-ops.sh --host lebytek-vps` desde `main`.
  2. En la consola, abrir el alta fallida de `prueba` y pulsar «Reintentar con los mismos datos»: la simulación pasa, «Ejecutar» sigue desde el paso 4 y termina en 0.
  3. Mostrar el enlace; dejarlo vencer o ya mostrado, y usar «Generar otro enlace».
  4. «Dar de baja» `prueba`:
     - con el nombre mal escrito, no corre;
     - con `prueba`, termina en 0.
  5. Comprobar en el VPS que no quedan:
     - contenedores ni volúmenes `prueba_*`;
     - el sitio `vns.citaagil.com` en CloudPanel;
     - la línea del vigía;
     - la carpeta ni el estado.
  6. Comprobar que `cifrado:prueba/` sigue en el hosting, si la instalación llegó a respaldarse.
- [ ] **Step 4:** el coordinador registra el cierre en `docs/status.md`, con lo **verificado**.
