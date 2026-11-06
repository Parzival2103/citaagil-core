# Alta de clientes y dominios en un paso — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un solo comando desde la Mac haga el alta completa de un cliente en el VPS: `scripts/ops/alta-cliente.sh`. Hoy son los 6 pasos a mano de `docs/tecnica/operacion.md` → «Alta de un cliente». El cliente puede usar un subdominio (`salonpedro.citaagil.com`) o su propio dominio (`salonpedro.com`). Un segundo comando, `scripts/ops/dominio-cliente.sh`, cambia el dominio canónico o agrega alias que redirigen con 301.

**Architecture:**
- Se sigue el patrón de `upgrade.sh`. En la Mac corren `alta-cliente.sh` y `dominio-cliente.sh`: llaman a `subir-ops.sh` y después, por ssh, a `alta-remote.sh`, `dominio-remote.sh` y `enlace-propietario.sh`, que corren en el VPS.
- La lógica vive en `scripts/ops/lib/alta.sh`. Hay funciones puras (validar, elegir puerto, DNS, RAM, editar el INI, editar el vhost) y funciones con efecto (CloudPanel, certificado, límite de cuerpo, `vigia.ini`).
- **Se puede volver a correr.** Cada paso revisa si ya está hecho. No hay vuelta atrás: si algo falla, se vuelve a correr el mismo comando y sigue. La única excepción es el cambio de `APP_URL` en `dominio-remote.sh`, que sí vuelve al `.env` anterior si la app no responde.
- **Un dominio canónico por instalación** (`APP_URL` = `BETTER_AUTH_URL`). Cualquier otro dominio es un alias: un sitio de CloudPanel con su propio certificado cuyo `location /` responde `301 https://<canónico>$request_uri`. `/.well-known` sigue sirviéndose para que el certificado se renueve. La app nunca se sirve en dos dominios.
- **El Propietario no recibe una contraseña.** Se crea con una contraseña aleatoria que nunca se muestra ni se guarda, y `cli reset-access` le da un enlace de un solo uso (30 min) para que elija la suya. **No hay cambios en la app.**

**Tech Stack:** bash con GNU coreutils en el VPS (bash 5). `clpctl` y `sqlite3` de CloudPanel 6, nginx, `dig`, `curl`, `openssl` y `rclone` (ya configurado en V9). Los scripts de la Mac corren en **bash 3.2** de macOS. Sin dependencias npm nuevas, sin migración y sin tocar `src/`.

**Diseño y plan aprobados por el usuario el 2026-11-06** (en el chat de la sesión de diseño, con las recomendaciones A–D). Spec que se corrige: `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md` («Fuera de alcance» hoy excluye las altas automatizadas). Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §10, R-10 y CA-10.

## Global Constraints

- **Rama** `ops/alta-cliente`, que sale de `main` actualizado.
- **Predecesor:** PR #24 (`cursor/v9-cierre-ops`) fusionado en `main`. Este plan usa `instalaciones`, `etiqueta`, `dir_de`, `CITAAGIL_ROOT` y `CITAAGIL_EXTRA` de `scripts/ops/lib/comun.sh`, que solo existen en esa rama. Si no está fusionado, **no se empieza**.
- **Sin cambios en `src/`, `prisma/` ni `package.json`.** El plan no necesita versión nueva de la imagen.
- **Mac en bash 3.2.** `alta-cliente.sh` y `dominio-cliente.sh` no usan arreglos asociativos, `mapfile`, `${x,,}` ni `"${arr[@]}"` vacío con `set -u` (en 3.2 da «unbound variable»; usar `${arr[@]+"${arr[@]}"}`). Los scripts del VPS pueden usar bash 5.
- **Pruebas:** `scripts/ops/tests/*.test.sh` en el contenedor `bash:5` (`docker run --rm -v "$PWD":/w -w /w bash:5 bash scripts/ops/tests/run.sh`) y `shellcheck` sobre todos los `.sh` tocados (el mismo comando que la CI: `shellcheck scripts/ops/*.sh scripts/ops/lib/*.sh scripts/ops/tests/*.sh scripts/ops/hosting/*.sh`). `bash:5` es busybox: las pruebas no pueden depender de `curl`, `dig`, `openssl`, `ss`, `sqlite3`, `nginx` ni `docker`. Esos van con dobles.
- **Secretos.** La contraseña aleatoria del Propietario y la del usuario de sitio de CloudPanel se generan en el VPS, no se imprimen, no van a bitácoras y no se guardan. El enlace de `reset-access` sale **solo** por la salida estándar de `enlace-propietario.sh`: nunca va a `altas.log` ni a una alerta. `vigia.ini` contiene secretos: su copia temporal en el VPS va en `mktemp -d` y se borra. Lo que queda: las dos contraseñas aleatorias se ven unos segundos en `ps` del VPS (argumentos de `clpctl` y de `node`). Se acepta; cerrarlo exige `--password-stdin` en la CLI (fuera de este plan).
- **CloudPanel.** `clpctl` no edita vhosts. Para volver alias un sitio se edita el **archivo** `/etc/nginx/sites-enabled/<dominio>.conf` **y** la plantilla `site.vhost_template` del sqlite de CloudPanel (`/home/clp/htdocs/app/data/db.sq3`), los dos con la misma transformación. El sqlite se escribe **como el usuario `clp`** (`sudo -u clp sqlite3`), para que un archivo de diario no quede de root. Se respalda antes en `/var/lib/citaagil/vhosts/` (nunca dentro de `sites-enabled/`) y se corre `nginx -t` antes de recargar.
- **No tocar** los sitios de otros clientes del VPS (agendrea, credikappa, kidslifeupmty, lebytek), ni `citaagil.com`, `app.`, `portal.` o `api.citaagil.com`, ni `../crmsalones` y `../villanovenasur`. Los dominios reservados están en `ALTA_RESERVADOS`.
- **Alertas** con el prefijo de siempre (`alerta.sh`) y dos etiquetas nuevas: `ALTA` y `DOMINIO`. Un fallo a medias avisa `FALLA`.
- **Commits:** uno por tarea, `feat|fix|test|docs(ops): …`. Solo cuando el usuario lo pida (AGENTS.md).
- **Dueños de documentos:** el coordinador edita el spec, `docs/decisions.md`, `docs/status.md` y este plan (casillas y cierre).

## Hechos del VPS (comprobados el 2026-11-06, solo lectura)

- IPv4 2.24.197.198 (`ip -4 route get 1.1.1.1` → `src`). IPv6 `2a02:4780:75:43b2::1` (`ip -6 route get 2606:4700:4700::1111` → `src`). `*.citaagil.com` resuelve a la IPv4 por comodín y no tiene AAAA.
- En `127.0.0.1` escuchan 3010, 3011, 3020, 3030 y 3040 (staging). `/srv/citaagil` todavía no existe.
- `MemAvailable` ≈ 5.3 GB de 7.8 GB; **swap 1.5 de 2 GB usados**. Cada instalación ocupa unos 410 MB en reposo.
- `nginx.conf` global: `client_max_body_size 64M`; los vhosts no lo bajan. `include /etc/nginx/sites-enabled/*.conf` (los `.bak-*` que hay ahí no se cargan).
- CloudPanel: `site:add:reverse-proxy`, `site:delete`, `lets-encrypt:install:certificate [--subjectAlternativeName]`. No hay comando de vhost. Tabla `site(domain_name, type, user, vhost_template, reverse_proxy_url, …)`, sqlite 3.45 con `journal_mode=delete`, dueño `clp:clp`. En las plantillas, el bloque `location / { try_files $uri @reverse_proxy; }` es idéntico al del archivo.
- `rclone` llega a `hosting:vigia/vigia.ini` (junto a `vigia.php`, `.htaccess`, `vigia-estado.json` y `vigia-latido.txt`). Hoy `[instalaciones]` tiene `staging-citaagil = https://staging.citaagil.com`.
- `PLAN` solo cuadra así (`src/lib/config.ts` → `planMismatch`): `starter` 1 salón / 3 usuarios, `plus` 3 / 8, `max` con v ≥ 5 salones y `20 + (v − 5) × 6` usuarios.
- `cli create-owner` falla con «Ya existe un propietario…» si ya hay uno. `cli reset-access --email` imprime «Enlace de un solo uso (30 min):» y la URL (`APP_URL/restablecer`).

## File Map

| Archivo | Acción | Tarea |
|---|---|---|
| `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md` | §6 nuevo, criterios 10–12, «Fuera de alcance» corregido, etiquetas `ALTA` y `DOMINIO` | 1 |
| `docs/decisions.md` | D-28 | 1 |
| `scripts/ops/install.sh` | Respeta `WEB_PORT` del entorno | 2 |
| `scripts/ops/tests/install-puerto.test.sh` | Nuevo | 2 |
| `scripts/ops/lib/alta.sh` | Nuevo: funciones puras (T3) y con efecto (T4) | 3, 4 |
| `scripts/ops/tests/alta-lib.test.sh` | Nuevo | 3 |
| `scripts/ops/tests/alta-vhost.test.sh` | Nuevo | 4 |
| `scripts/ops/alta-remote.sh`, `scripts/ops/enlace-propietario.sh` | Nuevos (VPS) | 5 |
| `scripts/ops/tests/alta-remote.test.sh` | Nuevo | 5 |
| `scripts/ops/dominio-remote.sh` | Nuevo (VPS) | 6 |
| `scripts/ops/tests/dominio-remote.test.sh` | Nuevo | 6 |
| `scripts/ops/alta-cliente.sh`, `scripts/ops/dominio-cliente.sh` | Nuevos (Mac) | 7 |
| `docs/tecnica/operacion.md`, `docs/funciones/operacion.md` (si describe el alta) | Alta en un paso, cambio de dominio, tabla de scripts | 8 |

---

### Task 1: Contrato (coordinador)

Requisitos: R-10, CA-10. Lo hace el **coordinador**; el usuario aprobó el cambio de contrato con el diseño.

**Files:** `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md`, `docs/decisions.md`

- [ ] **Step 1: «Fuera de alcance».** Reemplazar el punto «Un segundo VPS, actualizar varios clientes con un comando y altas de clientes automatizadas. El alta sigue siendo `install.sh` más el procedimiento de CloudPanel, documentado.» por:

  > - Un segundo VPS y actualizar varios clientes con un comando. El alta de un cliente y el cambio de dominio sí se automatizan (§6, añadido el 2026-11-06). La baja de un cliente sigue siendo manual.

- [ ] **Step 2: sección nueva** antes de «Criterios de aceptación»:

  ```markdown
  ## 6. Alta de clientes y dominios (añadido el 2026-11-06, aprobado por el usuario)

  - `alta-cliente.sh` (Mac) da de alta una instalación en un paso. Primero revisa sin cambiar nada: nombre, dominio, plan, puerto, RAM, disco, DNS e imagen. Después instala, crea al Propietario, publica el proxy y el certificado, comprueba el límite de 26 MB, agrega la URL a `vigia.ini`, comprueba la salud y avisa `ALTA`. Si algo falla, se vuelve a correr y sigue donde quedó; no deshace.
  - **Puerto:** el primero desde 3100 en el que nadie escuche, que no sea el `WEB_PORT` de ninguna instalación (aunque esté apagada) y que no aparezca en un proxy de CloudPanel.
  - **DNS:** antes de pedir un certificado, el registro A de cada dominio, consultado en 1.1.1.1 y 8.8.8.8, es solo la IPv4 del VPS. El AAAA está vacío o es la IPv6 del VPS. Vale igual para subdominios de `citaagil.com` y para dominios propios.
  - **RAM:** se detiene si, después de sumar 410 MB, quedan menos de 1024 MB de `MemAvailable`, salvo con `--forzar-ram`. Avisa si el swap está usado en más del 50 %.
  - **Propietario:** se crea con una contraseña aleatoria que nadie conoce. El operador recibe un enlace de un solo uso (`cli reset-access`, 30 min) para que el Propietario elija la suya. El enlace no va a bitácoras ni a alertas.
  - **Un dominio canónico** por instalación (`APP_URL` = `BETTER_AUTH_URL`). Los demás son alias que responden 301 al canónico con la misma ruta. Nunca se sirve la app en dos dominios.
  - `dominio-cliente.sh` cambia el canónico (el anterior queda como alias) o agrega un alias. Cambiar el canónico recrea `web` y `worker` (unos segundos sin servicio) y vuelve al `.env` anterior si la app no responde en el dominio nuevo. Todos vuelven a iniciar sesión una vez; los enlaces viejos siguen sirviendo por el 301.
  - No contradice D-01: cada subdominio es su propia instalación, no un tenant.
  ```

- [ ] **Step 3: criterios de aceptación** (se agregan después del 9):

  ```markdown
  10. `alta-cliente.sh --dry-run` no cambia nada y dice el puerto, la URL y por qué se detendría. Un dominio cuyo A no es el VPS, o que tiene un AAAA ajeno, se detiene antes de crear la instalación.
  11. Un alta real deja `https://<dominio>/api/health` con la versión pedida, aceptando cuerpos de 26 MB en `/api/payment-proofs`, en `versiones.sh`, en `[instalaciones]` de `vigia.ini` y con un enlace de un solo uso para el Propietario. La contraseña no queda en el historial de ningún shell. Volver a correr el mismo comando no duplica nada ni repite el aviso `ALTA`.
  12. `dominio-cliente.sh` cambia el canónico. El dominio anterior responde 301 al nuevo con la misma ruta, `vigia.ini` tiene la URL nueva y, si la app no responde en el dominio nuevo, el `.env` vuelve al anterior.
  ```

- [ ] **Step 4: etiquetas.** Donde §3 enumera las etiquetas de alerta (`FALLA`, `OK`, `ACTUALIZADO`, `URGENTE`, `ENSAYO`), agregar `ALTA` y `DOMINIO`.
- [ ] **Step 5: `docs/decisions.md`.** En «Documentos, avisos y operación», agregar:

  `| D-28 | Alta y cambio de dominio en un paso (`alta-cliente.sh`, `dominio-cliente.sh`): puerto desde 3100, DNS comprobado antes del certificado, Propietario por enlace de un solo uso, un canónico y alias con 301, vhost de alias editado en archivo y en el sqlite de CloudPanel. | Seis pasos a mano repetidos por cliente; dominios propios y subdominios en el mismo VPS. | V9 §6 |`

- [ ] **Step 6:** `pnpm docs:check` en verde. Commit `docs(ops): alta de clientes y dominios en el contrato de V9`.

---

### Task 2: `install.sh` respeta `WEB_PORT`

Criterio 11. Hoy el puerto solo sale de `APP_URL` con `:puerto`; con `https://<dominio>` cae en 3000.

**Files:** Modify `scripts/ops/install.sh` · Create `scripts/ops/tests/install-puerto.test.sh`

- [ ] **Step 1: prueba que falla** (`scripts/ops/tests/install-puerto.test.sh`). Corre `install.sh` con `docker` y `curl` como dobles en el `PATH` y revisa el `.env` generado:

  ```bash
  #!/usr/bin/env bash
  set -euo pipefail
  OPS="$(cd "$(dirname "$0")/.." && pwd)"
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  mkdir -p "$tmp/bin"
  # docker: `ps` devuelve un nombre que no es citaagil-*; lo demás no hace nada.
  printf '#!/bin/sh\ncase "$*" in *" ps "*) echo prueba-db-1 ;; esac\nexit 0\n' > "$tmp/bin/docker"
  printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/curl"
  # openssl no está en bash:5 (busybox)
  printf '#!/bin/sh\necho 0123456789abcdef\n' > "$tmp/bin/openssl"
  chmod +x "$tmp/bin/"*
  export PATH="$tmp/bin:$PATH" PLAN=starter MAX_VENUES=1 MAX_USERS=3
  WEB_PORT=3107 bash "$OPS/install.sh" "$tmp/c1" ghcr.io/x/citaagil:1.2.3 https://c1.ejemplo.com > /dev/null
  grep -qx 'WEB_PORT=3107' "$tmp/c1/.env"
  # Sin WEB_PORT y con :puerto en la URL, se conserva lo de hoy.
  bash "$OPS/install.sh" "$tmp/c2" ghcr.io/x/citaagil:1.2.3 http://127.0.0.1:3999 > /dev/null
  grep -qx 'WEB_PORT=3999' "$tmp/c2/.env"
  # WEB_PORT no numérico: se rechaza antes de crear nada.
  if WEB_PORT=abc bash "$OPS/install.sh" "$tmp/c3" ghcr.io/x/citaagil:1.2.3 https://c3.ejemplo.com 2>/dev/null; then exit 1; fi
  [[ ! -e "$tmp/c3" ]]
  ```

  Correr: `docker run --rm -v "$PWD":/w -w /w bash:5 bash scripts/ops/tests/install-puerto.test.sh`. Esperado: falla en la primera aserción (queda `WEB_PORT=3000`).

- [ ] **Step 2: cambio en `install.sh`.** Después de los `: "${MAX_USERS:?…}"`:

  ```bash
  # Puerto: WEB_PORT del entorno manda; si no, el :puerto de APP_URL; si no, el 3000 de la plantilla.
  if [[ -n "${WEB_PORT:-}" && ! "$WEB_PORT" =~ ^[0-9]+$ ]]; then echo "WEB_PORT inválido: $WEB_PORT" >&2; exit 2; fi
  ```

  En el bloque que genera el `.env`, sustituir el cálculo de `WEB_PORT_FROM_URL` por:

  ```bash
  PUERTO="${WEB_PORT:-}"
  [[ -z "$PUERTO" && "${APP_URL##*:}" =~ ^[0-9]+$ ]] && PUERTO="${APP_URL##*:}"
  if [[ -n "$PUERTO" ]]; then
    sed -i.bak "s|^WEB_PORT=.*|WEB_PORT=$PUERTO|" "$DIR/.env" && rm -f "$DIR/.env.bak"
  fi
  ```

  La validación va **antes** de `mkdir -p "$DIR"`. Un `.env` que ya existe no se toca (como hoy).

- [ ] **Step 3:** la prueba pasa; `run.sh` completo en `bash:5` en verde; `shellcheck scripts/ops/install.sh scripts/ops/tests/install-puerto.test.sh` sin avisos.
- [ ] **Step 4:** commit `fix(ops): install.sh toma WEB_PORT del entorno`.

---

### Task 3: `lib/alta.sh`, funciones puras

Criterios 10 y 11. Cada función se prueba sin red ni Docker.

**Files:** Create `scripts/ops/lib/alta.sh`, `scripts/ops/tests/alta-lib.test.sh`

**Interfaces** (todas devuelven 0/1; ante una falla escriben el motivo **en stdout**, en español y en una línea, para que quien llama lo pase a `alto`/`falla`):

| Función | Entrada | Salida |
|---|---|---|
| `validar_cliente <nombre>` | `^[a-z0-9][a-z0-9-]{0,22}[a-z0-9]$`; no `citaagil*`, no `staging*` | — |
| `validar_dominio <dominio>` | FQDN en minúsculas, sin esquema ni barra, no en `ALTA_RESERVADOS` | — |
| `limites_de_plan <plan> [salones]` | según `planMismatch` | `"<MAX_VENUES> <MAX_USERS>"` |
| `elegir_puerto <desde>` | puertos ocupados en stdin | primer puerto libre ≥ desde y ≤ 3999 |
| `ips_publicas <A\|AAAA> <dominio>` | `dig` en `ALTA_RESOLVEDORES` | IPs únicas, sin CNAME |
| `dns_apunta <dominio> <ipv4> [ipv6]` | — | motivo si no apunta |
| `ram_disponible_mb`, `swap_usado_pct` | `ALTA_MEMINFO` | número |
| `ram_alcanza <disponible_mb>` | `ALTA_RAM_INSTALACION_MB`, `ALTA_RAM_RESERVA_MB` | motivo si no alcanza |
| `ini_valor <sección> <clave>` | INI en stdin | valor |
| `ini_poner <sección> <clave> <valor>` | INI en stdin | INI en stdout con la clave puesta o reemplazada; si falta la sección, la crea al final |
| `vhost_redireccion <canónico>` | vhost (archivo o plantilla) en stdin | el mismo vhost con `location /` → `return 301 https://<canónico>$request_uri;`; sale 3 si no encuentra el bloque |
| `dominios_canonico <dir>`, `dominios_alias <dir>`, `dominios_fijar <dir> <canónico> [alias…]` | `<dir>/dominios.txt` (líneas `canonico <d>` / `alias <d>`) | — |

- [ ] **Step 1: prueba que falla** (`scripts/ops/tests/alta-lib.test.sh`):

  ```bash
  #!/usr/bin/env bash
  set -euo pipefail
  OPS="$(cd "$(dirname "$0")/.." && pwd)"
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  export CITAAGIL_ESTADO="$tmp/estado"
  # shellcheck source=scripts/ops/lib/comun.sh
  source "$OPS/lib/comun.sh"
  # shellcheck source=scripts/ops/lib/alta.sh
  source "$OPS/lib/alta.sh"
  no() { if "$@" > /dev/null; then echo "debió fallar: $*"; exit 1; fi; }

  # nombres
  validar_cliente salonpedro; validar_cliente s2; validar_cliente salon-pedro
  no validar_cliente S; no validar_cliente -x; no validar_cliente x-; no validar_cliente citaagil-x
  no validar_cliente staging2; no validar_cliente _ensayo-x; no validar_cliente "$(printf 'a%.0s' {1..25})"
  # dominios
  validar_dominio salonpedro.com; validar_dominio salonpedro.citaagil.com; validar_dominio www.salon-pedro.com.mx
  no validar_dominio https://x.com; no validar_dominio x.com/; no validar_dominio X.com; no validar_dominio localhost
  no validar_dominio app.citaagil.com; no validar_dominio citaagil.com; no validar_dominio staging.citaagil.com
  # planes (planMismatch)
  [[ "$(limites_de_plan starter)" == "1 3" && "$(limites_de_plan plus)" == "3 8" ]]
  [[ "$(limites_de_plan max)" == "5 20" && "$(limites_de_plan max 7)" == "7 32" ]]
  no limites_de_plan starter 2; no limites_de_plan max 4; no limites_de_plan oro
  # puertos
  [[ "$(printf '3010\n3040\n' | elegir_puerto 3100)" == 3100 ]]
  [[ "$(printf '3100\n3101\n3103\n' | elegir_puerto 3100)" == 3102 ]]
  [[ "$(printf '' | elegir_puerto 3100)" == 3100 ]]
  no elegir_puerto 4000 < /dev/null
  # DNS con dig doble: el registro de cada resolvedor sale de $tmp/dns/<resolvedor>/<tipo>-<dominio>
  mkdir -p "$tmp/bin" "$tmp/dns/1.1.1.1" "$tmp/dns/8.8.8.8"
  cat > "$tmp/bin/dig" <<EOF
  #!/bin/sh
  # dig +short +time=3 +tries=2 <tipo> <dominio> @<resolvedor>  → \$4 tipo, \$5 dominio, \$6 @resolvedor
  f="$tmp/dns/\${6#@}/\$4-\$5"; [ -f "\$f" ] && cat "\$f"; exit 0
  EOF
  chmod +x "$tmp/bin/dig"; PATH="$tmp/bin:$PATH"
  for r in 1.1.1.1 8.8.8.8; do echo 2.24.197.198 > "$tmp/dns/$r/A-bien.com"; done
  for r in 1.1.1.1 8.8.8.8; do printf 'bien.com.\n2.24.197.198\n' > "$tmp/dns/$r/A-cname.com"; done
  echo 2.24.197.198 > "$tmp/dns/1.1.1.1/A-medio.com"; echo 9.9.9.9 > "$tmp/dns/8.8.8.8/A-medio.com"
  for r in 1.1.1.1 8.8.8.8; do echo 2.24.197.198 > "$tmp/dns/$r/A-v6.com"; echo 2001:db8::1 > "$tmp/dns/$r/AAAA-v6.com"; done
  for r in 1.1.1.1 8.8.8.8; do echo 2.24.197.198 > "$tmp/dns/$r/A-v6bien.com"; echo 2a02:4780:75:43b2::1 > "$tmp/dns/$r/AAAA-v6bien.com"; done
  dns_apunta bien.com 2.24.197.198 2a02:4780:75:43b2::1
  dns_apunta cname.com 2.24.197.198
  dns_apunta v6bien.com 2.24.197.198 2a02:4780:75:43b2::1
  no dns_apunta medio.com 2.24.197.198            # un resolvedor todavía ve otra IP
  no dns_apunta v6.com 2.24.197.198 2a02:4780:75:43b2::1   # AAAA ajeno
  no dns_apunta nada.com 2.24.197.198
  [[ "$(dns_apunta v6.com 2.24.197.198 x)" == *AAAA* ]]
  # RAM
  printf 'MemTotal: 8130560 kB\nMemAvailable: 5449728 kB\nSwapTotal: 2097148 kB\nSwapFree: 497664 kB\n' > "$tmp/meminfo"
  ALTA_MEMINFO="$tmp/meminfo"
  [[ "$(ram_disponible_mb)" == 5322 && "$(swap_usado_pct)" == 76 ]]
  ram_alcanza 5322; ram_alcanza 1434; no ram_alcanza 1433
  # INI
  ini='; vigía
  [vigia]
  token_latido = x
  [instalaciones]
  ; comentario = no
  staging-citaagil = https://staging.citaagil.com
  [otra]
  a = b'
  [[ "$(ini_valor instalaciones staging-citaagil <<< "$ini")" == https://staging.citaagil.com ]]
  [[ -z "$(ini_valor instalaciones comentario <<< "$ini")" ]]
  n="$(ini_poner instalaciones salonpedro https://salonpedro.com <<< "$ini")"
  [[ "$(ini_valor instalaciones salonpedro <<< "$n")" == https://salonpedro.com ]]
  [[ "$(ini_valor instalaciones staging-citaagil <<< "$n")" == https://staging.citaagil.com ]]
  [[ "$(ini_valor otra a <<< "$n")" == b && "$(ini_valor vigia token_latido <<< "$n")" == x ]]
  n2="$(ini_poner instalaciones salonpedro https://pedro.mx <<< "$n")"
  [[ "$(ini_valor instalaciones salonpedro <<< "$n2")" == https://pedro.mx && "$(grep -c '^salonpedro' <<< "$n2")" == 1 ]]
  [[ "$(ini_poner instalaciones salonpedro https://pedro.mx <<< "$n2")" == "$n2" ]]     # idempotente
  n3="$(ini_poner instalaciones c1 https://c1.mx <<< '[vigia]
  a = b')"
  [[ "$(ini_valor instalaciones c1 <<< "$n3")" == https://c1.mx ]]
  # vhost
  vh='server {
    server_name viejo.com;
    location ^~ /.well-known {
      try_files $uri @reverse_proxy;
    }
    location / {
      try_files $uri @reverse_proxy;
    }
  }'
  r="$(vhost_redireccion nuevo.com <<< "$vh")"
  grep -qF 'return 301 https://nuevo.com$request_uri;' <<< "$r"
  [[ "$(grep -c 'try_files' <<< "$r")" == 1 ]]            # /.well-known sigue sirviendo
  [[ "$(vhost_redireccion otro.com <<< "$r" | grep -c 'return 301')" == 1 ]]   # reapuntar no duplica
  grep -qF 'https://otro.com$request_uri' <<< "$(vhost_redireccion otro.com <<< "$r")"
  set +e; vhost_redireccion x.com <<< 'server { }' > /dev/null; rc=$?; set -e; [[ $rc == 3 ]]
  # dominios.txt
  mkdir "$tmp/c"; dominios_fijar "$tmp/c" a.com b.com a.com c.com b.com
  [[ "$(dominios_canonico "$tmp/c")" == a.com && "$(dominios_alias "$tmp/c" | tr '\n' ' ')" == 'b.com c.com ' ]]
  ```

  Nota para el ejecutor: el `heredoc` del `vhost` y el del INI llevan la sangría de este documento. En el archivo real, cada línea va **sin** las dos columnas de sangría de la lista (o se escribe con `printf`). Esperado al correr: falla porque `lib/alta.sh` no existe.

- [ ] **Step 2: `scripts/ops/lib/alta.sh` (parte pura)**

  ```bash
  # shellcheck shell=bash
  # Alta de clientes y dominios (diseño V9 §6). Se carga con `source` después de lib/comun.sh; no se ejecuta.
  # Las funciones que fallan escriben el motivo en stdout, en una línea, para quien las llama.
  ALTA_PUERTO_DESDE="${ALTA_PUERTO_DESDE:-3100}"
  ALTA_RAM_INSTALACION_MB="${ALTA_RAM_INSTALACION_MB:-410}"
  ALTA_RAM_RESERVA_MB="${ALTA_RAM_RESERVA_MB:-1024}"
  ALTA_MEMINFO="${ALTA_MEMINFO:-/proc/meminfo}"
  ALTA_RESOLVEDORES="${ALTA_RESOLVEDORES:-1.1.1.1 8.8.8.8}"
  # Dominios que no son de ninguna instalación: el sitio público, el sistema anterior y staging.
  ALTA_RESERVADOS="citaagil.com www.citaagil.com app.citaagil.com portal.citaagil.com api.citaagil.com staging.citaagil.com demo.citaagil.com"

  validar_cliente() { # nombre de la carpeta (y de la instalación en vigia.ini y en el hosting)
    [[ "$1" =~ ^[a-z0-9][a-z0-9-]{0,22}[a-z0-9]$ ]] || { echo "nombre inválido: «$1» (minúsculas, números y guiones; 2 a 24)"; return 1; }
    case "$1" in citaagil*|staging*) echo "nombre reservado: $1"; return 1 ;; esac
  }

  validar_dominio() { # dominio sin esquema
    local r
    [[ "$1" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$ ]] || { echo "dominio inválido: «$1» (sin https:// ni barra, en minúsculas)"; return 1; }
    for r in $ALTA_RESERVADOS; do [[ "$1" == "$r" ]] && { echo "dominio reservado: $1"; return 1; }; done
    return 0
  }

  limites_de_plan() { # plan [salones] → "MAX_VENUES MAX_USERS" (mismas reglas que planMismatch en src/lib/config.ts)
    local v="${2:-}"
    case "$1" in
      starter) [[ -z "$v" || "$v" == 1 ]] || return 1; echo "1 3" ;;
      plus) [[ -z "$v" || "$v" == 3 ]] || return 1; echo "3 8" ;;
      max) v="${v:-5}"; [[ "$v" =~ ^[0-9]+$ ]] && (( v >= 5 )) || return 1; echo "$v $(( 20 + (v - 5) * 6 ))" ;;
      *) return 1 ;;
    esac
  }

  elegir_puerto() { # desde; puertos ocupados en stdin
    local p="$1" x; local -A usado=()
    while read -r x; do [[ "$x" =~ ^[0-9]+$ ]] && usado[$x]=1; done
    while [[ -n "${usado[$p]:-}" ]]; do p=$(( p + 1 )); done
    (( p <= 3999 )) || { echo "no hay puertos libres entre $1 y 3999"; return 1; }
    echo "$p"
  }

  ips_publicas() { # A|AAAA dominio → IPs únicas según los resolvedores públicos (sin los CNAME)
    local r patron='^[0-9]+(\.[0-9]+){3}$'
    [[ "$1" == AAAA ]] && patron='^[0-9a-fA-F]*:[0-9a-fA-F:]*$'
    for r in $ALTA_RESOLVEDORES; do dig +short +time=3 +tries=2 "$1" "$2" "@$r" 2>/dev/null; done | grep -E "$patron" | sort -u
    return 0
  }

  dns_apunta() { # dominio ipv4 [ipv6]: el A es solo este VPS y el AAAA está vacío o es este VPS
    local a aaaa
    a="$(ips_publicas A "$1")"; aaaa="$(ips_publicas AAAA "$1")"
    [[ "$a" == "$2" ]] || { echo "$1: el registro A es «${a//$'\n'/ }»; debe ser solo $2 (en 1.1.1.1 y 8.8.8.8)"; return 1; }
    [[ -z "$aaaa" || ( -n "${3:-}" && "$aaaa" == "$3" ) ]] ||
      { echo "$1: tiene AAAA «${aaaa//$'\n'/ }», que no es este VPS; bórralo o apúntalo a ${3:-(este VPS no tiene IPv6)}"; return 1; }
  }

  ram_disponible_mb() { awk '/^MemAvailable:/ { print int($2 / 1024) }' "$ALTA_MEMINFO"; }
  swap_usado_pct() { awk '/^SwapTotal:/ { t = $2 } /^SwapFree:/ { f = $2 } END { print (t > 0) ? int((t - f) * 100 / t) : 0 }' "$ALTA_MEMINFO"; }
  ram_alcanza() { # disponible_mb
    local queda=$(( $1 - ALTA_RAM_INSTALACION_MB ))
    (( queda >= ALTA_RAM_RESERVA_MB )) ||
      { echo "RAM: hay $1 MB disponibles; con otra instalación (${ALTA_RAM_INSTALACION_MB} MB) quedarían $queda MB, menos que la reserva de ${ALTA_RAM_RESERVA_MB} MB"; return 1; }
  }

  ini_valor() { # sección clave (INI en stdin)
    awk -v s="[$1]" -v k="$2" '
      { t = $0; gsub(/^[ \t]+|[ \t]+$/, "", t) }
      t ~ /^\[.*\]$/ { d = (t == s); next }
      d && t !~ /^;/ { c = t; sub(/[ \t]*=.*/, "", c); if (c == k) { v = t; sub(/^[^=]*=[ \t]*/, "", v); print v; exit } }'
  }

  ini_poner() { # sección clave valor (INI en stdin → stdout)
    awk -v s="[$1]" -v k="$2" -v v="$3" '
      function poner() { if (!hecho) { print k " = " v; hecho = 1 } }
      { t = $0; gsub(/^[ \t]+|[ \t]+$/, "", t) }
      t ~ /^\[.*\]$/ { if (dentro) poner(); dentro = (t == s); if (dentro) visto = 1; print; next }
      dentro && t !~ /^;/ { c = t; sub(/[ \t]*=.*/, "", c); if (c == k) { poner(); next } }
      { print }
      END { if (dentro) poner(); else if (!visto) { print ""; print s; poner() } }'
  }

  vhost_redireccion() { # canónico (vhost en stdin → stdout); sale 3 si no hay bloque «location /»
    awk -v dest="$1" '
      /^[ \t]*location \/ \{[ \t]*$/ { print; ind = $0; sub(/location.*/, "", ind); print ind "  return 301 https://" dest "$request_uri;"; salta = 1; hubo = 1; next }
      salta && /^[ \t]*\}[ \t]*$/ { salta = 0; print; next }
      salta { next }
      { print }
      END { if (!hubo) exit 3 }'
  }

  dominios_canonico() { awk '$1 == "canonico" { print $2 }' "$1/dominios.txt" 2>/dev/null; return 0; }
  dominios_alias() { awk '$1 == "alias" { print $2 }' "$1/dominios.txt" 2>/dev/null; return 0; }
  dominios_fijar() { # dir canónico [alias…]: reescribe dominios.txt sin repetidos ni el canónico entre los alias
    local dir="$1" c="$2" a; shift 2
    { echo "canonico $c"; for a in "$@"; do if [[ "$a" != "$c" ]]; then echo "alias $a"; fi; done; } | awk '!visto[$0]++' > "$dir/dominios.txt"
  }
  ```

  Un `ini_poner` que agrega la clave al final de una sección que no es la última la deja justo antes del siguiente encabezado. Se acepta: es cosmético.

- [ ] **Step 3:** la prueba pasa en `bash:5`; `shellcheck` sin avisos (un `# shellcheck disable=` solo con el motivo al lado).
- [ ] **Step 4:** commit `feat(ops): funciones del alta de clientes`.

---

### Task 4: `lib/alta.sh`, CloudPanel, certificado, límite y vigía

Criterios 11 y 12.

**Files:** Modify `scripts/ops/lib/alta.sh` · Create `scripts/ops/tests/alta-vhost.test.sh`

**Interfaces** (con efecto; los dobles de las Tasks 5 y 6 las reemplazan):

| Función | Qué hace |
|---|---|
| `vps_ipv4`, `vps_ipv6` | `src` de `ip route get`; se pueden fijar con `VPS_IPV4` y `VPS_IPV6` |
| `clp_sql <sql>` / `clp_sql < archivo` | `sudo -u clp sqlite3 "$CLP_DB"` |
| `sitio_existe <d>`, `sitio_proxy <d>` | fila en `site`; su `reverse_proxy_url` |
| `usuario_libre <cliente>` | `ca-<cliente>`, `ca-<cliente>-2`, … que no exista en Linux ni en `site.user` |
| `puertos_ocupados` | `ss -ltnH`, `WEB_PORT` de cada `.env` bajo `CITAAGIL_ROOT` (con `_ensayo-*`) y staging, y los puertos de `site.reverse_proxy_url` |
| `asegurar_sitio <d> <puerto> <cliente>` | crea el proxy si falta; falla si existe con otro destino |
| `cert_valido <d>` / `asegurar_certificado <d>` | certificado de confianza para `<d>` que no vence en 7 días; si no, `clpctl lets-encrypt:install:certificate` |
| `cuerpo_26mb_pasa <d>` | POST de 26 MiB a `/api/payment-proofs` por nginx; falla con 413 o sin respuesta |
| `asegurar_redireccion <alias> <canónico>` | archivo y plantilla con `vhost_redireccion`, `nginx -t`, recarga y comprobación del 301 |
| `vigia_poner <nombre> <url>` | baja `vigia.ini`, respalda en el hosting (`vigia.ini.bak-<ts>`, conserva 3), pone la línea, sube y relee |

- [ ] **Step 1: prueba que falla** (`scripts/ops/tests/alta-vhost.test.sh`). Usa dobles en `PATH` para `sudo` (quita `-u clp` y ejecuta el resto), `sqlite3` (un `select` imprime `$tmp/plantilla`; por stdin guarda el SQL en `$tmp/sql`), `nginx` (sale `${NGINX_SALE:-0}`), `systemctl` (anota en `$tmp/llamadas`) y `curl` (imprime `301 https://nuevo.com/prueba?x=1`). Casos:
  1. El archivo `"$NGINX_SITIOS/viejo.com.conf"` y la plantilla terminan con `return 301 https://nuevo.com$request_uri;`. `$tmp/sql` tiene un `update site set vhost_template = '…' where domain_name = 'viejo.com';` con las comillas simples duplicadas (la plantilla de prueba trae `add_header X 'y';`). El respaldo del archivo y el de la plantilla están en `$ALTA_VHOSTS_BAK`. `systemctl reload nginx` se llamó una vez.
  2. Volver a correr no escribe nada (no hay `$tmp/sql` nuevo ni otra recarga) y sale 0.
  3. Con `NGINX_SALE=1`: sale ≠ 0, el archivo vuelve a ser idéntico al original, no hubo `update` ni recarga.
  4. Con un `curl` doble que imprime `200 `: sale ≠ 0 («no redirige»).
  5. `vigia_poner` con un remoto `alias` de rclone local (como `backup-retencion.test.sh`; se omite si no hay `rclone`): agrega la línea, deja un `vigia.ini.bak-*` y, con 5 respaldos previos, conserva 3. Volver a llamarla con la misma URL no crea respaldo.

- [ ] **Step 2: agregar a `lib/alta.sh`**

  ```bash
  CLP_DB="${CLP_DB:-/home/clp/htdocs/app/data/db.sq3}"
  NGINX_SITIOS="${NGINX_SITIOS:-/etc/nginx/sites-enabled}"
  ALTA_VHOSTS_BAK="${ALTA_VHOSTS_BAK:-/var/lib/citaagil/vhosts}"
  VIGIA_REMOTO="${VIGIA_REMOTO:-hosting:vigia/vigia.ini}"
  export RCLONE_CONFIG="${RCLONE_CONFIG:-/etc/citaagil/rclone.conf}"

  vps_ipv4() { ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1; }
  vps_ipv6() { ip -6 route get 2606:4700:4700::1111 2>/dev/null | sed -n 's/.* src \([0-9a-f:]*\).*/\1/p' | head -n 1; }

  # El sqlite de CloudPanel se toca como `clp`: un diario creado por root le impediría escribir después.
  # Los dominios y usuarios que se interpolan ya pasaron por validar_dominio/validar_cliente.
  clp_sql() { sudo -u clp sqlite3 "$CLP_DB" "$@"; }
  sitio_existe() { [[ "$(clp_sql "select count(*) from site where domain_name = '$1'")" != 0 ]]; }
  sitio_proxy() { clp_sql "select reverse_proxy_url from site where domain_name = '$1'"; }
  usuario_libre() { # cliente
    local u="ca-$1" n=2
    while id -u "$u" > /dev/null 2>&1 || [[ "$(clp_sql "select count(*) from site where user = '$u'")" != 0 ]]; do u="ca-$1-$n"; n=$(( n + 1 )); done
    echo "$u"
  }
  puertos_ocupados() {
    local f
    ss -ltnH 2>/dev/null | awk '{ print $4 }' | sed -n 's/.*:\([0-9][0-9]*\)$/\1/p'
    for f in "$CITAAGIL_ROOT"/*/.env "$CITAAGIL_EXTRA/.env"; do [[ -f "$f" ]] && sed -n 's/^WEB_PORT=//p' "$f"; done
    clp_sql "select reverse_proxy_url from site where reverse_proxy_url is not null" 2>/dev/null | sed -n 's|.*:\([0-9][0-9]*\)/\{0,1\}$|\1|p'
    return 0
  }

  asegurar_sitio() { # dominio puerto cliente
    local url="http://127.0.0.1:$2" actual pw
    if sitio_existe "$1"; then
      actual="$(sitio_proxy "$1")"
      [[ "$actual" == "$url" ]] && return 0
      echo "$1 ya es un sitio de CloudPanel (${actual:-sin proxy}), no de $url"; return 1
    fi
    # La contraseña del usuario de sitio no se usa: nadie entra por SSH/SFTP a estos sitios. No se guarda.
    pw="$(openssl rand -base64 24 | tr -d '/+=\n')-Aa1"
    clpctl site:add:reverse-proxy --domainName="$1" --reverseProxyUrl="$url" --siteUser="$(usuario_libre "$3")" --siteUserPassword="$pw" > /dev/null 2>&1
    [[ "$(sitio_proxy "$1")" == "$url" ]] || { echo "clpctl no creó el proxy de $1"; return 1; }
  }

  cert_valido() { # dominio
    # Sin -f: cualquier código HTTP sirve; lo que importa es que curl confíe en el certificado para ese nombre.
    curl -sS -o /dev/null --max-time 10 --resolve "$1:443:127.0.0.1" "https://$1/.well-known/citaagil" 2>/dev/null || return 1
    echo | openssl s_client -connect 127.0.0.1:443 -servername "$1" 2>/dev/null | openssl x509 -noout -checkend 604800 > /dev/null 2>&1
  }
  asegurar_certificado() { # dominio
    cert_valido "$1" && return 0
    clpctl lets-encrypt:install:certificate --domainName="$1" > /dev/null 2>&1
    cert_valido "$1" || { echo "no se pudo emitir el certificado de $1 (Let's Encrypt; revisa el DNS)"; return 1; }
  }

  cuerpo_26mb_pasa() { # dominio: 26 MiB por nginx no reciben 413 (docs/tecnica/operacion.md, Proxy inverso)
    local code
    code="$(head -c 27262976 /dev/zero | curl -sS -o /dev/null -w '%{http_code}' --max-time 120 --resolve "$1:443:127.0.0.1" \
      -H 'Content-Type: application/octet-stream' --data-binary @- "https://$1/api/payment-proofs" 2>/dev/null)"
    [[ -n "$code" && "$code" != 000 && "$code" != 413 ]] || { echo "$1: un cuerpo de 26 MB en /api/payment-proofs recibe ${code:-nada}; el proxy debe permitir al menos 26 MB"; return 1; }
  }

  asegurar_redireccion() { # alias canónico
    local f="$NGINX_SITIOS/$1.conf" linea="return 301 https://$2\$request_uri;" tmp bak
    [[ -f "$f" ]] || { echo "no existe $f"; return 1; }
    if ! grep -qF "$linea" "$f"; then
      tmp="$(mktemp -d)"; mkdir -p "$ALTA_VHOSTS_BAK"; bak="$ALTA_VHOSTS_BAK/$1.conf.$(date -u +%Y%m%dT%H%M%SZ)"
      cp "$f" "$bak"
      clp_sql "select vhost_template from site where domain_name = '$1'" > "$tmp/plantilla" && cp "$tmp/plantilla" "$bak.plantilla"
      if ! vhost_redireccion "$2" < "$f" > "$tmp/conf" || ! vhost_redireccion "$2" < "$tmp/plantilla" > "$tmp/plantilla.n"; then
        rm -rf "$tmp"; echo "el vhost de $1 no tiene el bloque «location /» esperado; no se tocó"; return 1
      fi
      cp "$tmp/conf" "$f"
      if ! nginx -t > /dev/null 2>&1; then cp "$bak" "$f"; rm -rf "$tmp"; echo "nginx -t rechazó el vhost de $1; quedó como estaba"; return 1; fi
      if ! printf "update site set vhost_template = '%s' where domain_name = '%s';\n" "$(sed "s/'/''/g" "$tmp/plantilla.n")" "$1" | clp_sql; then
        cp "$bak" "$f"; rm -rf "$tmp"; echo "no se pudo guardar la plantilla de $1 en CloudPanel; quedó como estaba"; return 1
      fi
      rm -rf "$tmp"
      systemctl reload nginx || { echo "nginx no recargó"; return 1; }
    fi
    [[ "$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 10 --resolve "$1:443:127.0.0.1" "https://$1/prueba?x=1" 2>/dev/null)" == "301 https://$2/prueba?x=1" ]] ||
      { echo "$1 no redirige a $2"; return 1; }
  }

  vigia_poner() { # nombre url
    local tmp rc=0 dir="${VIGIA_REMOTO%/*}"
    tmp="$(mktemp -d)"
    if ! rclone cat "$VIGIA_REMOTO" > "$tmp/ini" 2>/dev/null || [[ ! -s "$tmp/ini" ]]; then rm -rf "$tmp"; echo "no se pudo leer $VIGIA_REMOTO"; return 1; fi
    if [[ "$(ini_valor instalaciones "$1" < "$tmp/ini")" != "$2" ]]; then
      { ini_poner instalaciones "$1" "$2" < "$tmp/ini" > "$tmp/nuevo" &&
        rclone copyto "$tmp/ini" "$VIGIA_REMOTO.bak-$(date -u +%Y%m%dT%H%M%SZ)" &&
        rclone copyto "$tmp/nuevo" "$VIGIA_REMOTO"; } || rc=1
      rclone lsf "$dir" --include 'vigia.ini.bak-*' 2>/dev/null | sobrantes 3 | while read -r b; do rclone deletefile "$dir/$b" || true; done
    fi
    [[ $rc == 0 && "$(rclone cat "$VIGIA_REMOTO" 2>/dev/null | ini_valor instalaciones "$1")" == "$2" ]] || rc=1
    rm -rf "$tmp"
    (( rc == 0 )) || echo "vigia.ini no quedó con $1 = $2"
    return "$rc"
  }
  ```

  Los respaldos de `vigia.ini` quedan en `vigia/`, que el `.htaccess` niega (solo sirve `vigia.php`). Así quedan protegidos como el original.

- [ ] **Step 3:** prueba en verde en `bash:5` y `shellcheck` sin avisos.
- [ ] **Step 4:** commit `feat(ops): CloudPanel, certificado, límite y vigía para el alta`.

---

### Task 5: `alta-remote.sh` y `enlace-propietario.sh`

Criterios 10 y 11.

**Files:** Create `scripts/ops/alta-remote.sh`, `scripts/ops/enlace-propietario.sh`, `scripts/ops/tests/alta-remote.test.sh`

**Interfaces:**
- `alta-remote.sh [--dry-run] [--forzar-ram] [--alias <d>]... [--operador <n>] <cliente> <dominio> <imagen:versión> <plan> <salones|-> <correo> <nombre>`.
  - Salida: `0` lista (o simulación) · `2` uso · `3` se detuvo sin cambiar nada · `4` falló a medias (volver a correr).
  - Última línea `RESULTADO: …`. Bitácora en `${ALTA_LOG:-/var/log/citaagil/altas.log}`.
- `enlace-propietario.sh <cliente> <correo> [operador]`: imprime la salida de `cli reset-access`. Sale 2 si no existe la instalación.
- `ALTA_DOBLES=<archivo>`: **solo pruebas**. Se carga después de las bibliotecas y reemplaza funciones con efecto.

- [ ] **Step 1: prueba que falla** (`scripts/ops/tests/alta-remote.test.sh`). Exporta `CITAAGIL_ROOT`, `CITAAGIL_EXTRA`, `CITAAGIL_ESTADO`, `ALTA_LOG` y `ALERTA_ARCHIVO` a un temporal, más `VPS_IPV4=2.24.197.198` y `VPS_IPV6=2a02:4780:75:43b2::1`. Escribe un archivo de dobles que define, anotando cada llamada en `$LLAMADAS`:
  - `ram_disponible_mb` (lee `$RAM_MB`, por defecto 5000), `swap_usado_pct` (0), `puertos_ocupados` (`printf '3040\n3100\n'`), `dns_apunta` (falla si el dominio está en `$DNS_MALO`), `imagen_disponible`, `sitio_existe`, `sitio_proxy`;
  - `instalar`: crea `$DIR/.env` con `APP_URL`, `WEB_PORT` y `APP_VERSION`;
  - `salud_local` y `salud_dominio`: 0 si existe `$DIR/.env`;
  - `crear_propietario`, `asegurar_sitio`, `asegurar_certificado`, `cuerpo_26mb_pasa`, `asegurar_redireccion`, `vigia_poner`: 0, o falla si su nombre está en `$FALLA_EN`.

  Casos:
  1. **Simulación:** `--dry-run` sale 0, la última línea empieza con `RESULTADO: simulación`, dice `puerto 3101`, no llama a `instalar` y no crea `$CITAAGIL_ROOT/salonpedro`.
  2. **DNS malo** (`DNS_MALO=salonpedro.com`): sale 3 y no llama a `instalar`. Un alias con DNS malo también sale 3.
  3. **RAM:** `RAM_MB=1000` sale 3 y el motivo dice «RAM». Con `--forzar-ram` sigue y la bitácora tiene `AVISO`.
  4. **Plan:** `starter 2` sale 3.
  5. **Alta completa** con `--alias www.salonpedro.com`. El orden de `$LLAMADAS` es `instalar`, `crear_propietario`, `asegurar_sitio salonpedro.com 3101`, `asegurar_certificado salonpedro.com`, `cuerpo_26mb_pasa`, `asegurar_sitio www.salonpedro.com 3101`, `asegurar_certificado www.salonpedro.com`, `asegurar_redireccion www.salonpedro.com salonpedro.com`, `vigia_poner salonpedro https://salonpedro.com`. Sale 0. `ALERTA_ARCHIVO` tiene una línea con `ALTA salonpedro`. `dominios.txt` tiene `canonico salonpedro.com` y `alias www.salonpedro.com`.
  6. **Volver a correr** el mismo comando: sale 0, no llama a `instalar` y no agrega otra alerta `ALTA`. Ningún motivo, bitácora ni salida contiene el valor de una contraseña (`grep -c CITAAGIL_PW` en `$ALTA_LOG` es 0 salvo en el nombre de la variable).
  7. **Falla a medias** (`FALLA_EN=asegurar_certificado`): sale 4, alerta `FALLA alta salonpedro`. Al volver a correr sin `FALLA_EN`, sigue y sale 0.
  8. **Otra URL:** si `$CITAAGIL_ROOT/salonpedro/.env` tiene otra `APP_URL`, sale 3 y nombra `dominio-cliente.sh`.
  9. **Dominio ocupado:** si otra instalación tiene `APP_URL=https://salonpedro.com`, sale 3.
  10. **Otra alta en curso:** con el candado `$CITAAGIL_ESTADO/.alta.lock` tomado por otro proceso, sale 3.

- [ ] **Step 2: `scripts/ops/alta-remote.sh`**

  ```bash
  #!/usr/bin/env bash
  # Alta de una instalación nueva con su dominio (diseño V9 §6). Corre EN EL SERVIDOR; lo llama alta-cliente.sh.
  # Uso: alta-remote.sh [--dry-run] [--forzar-ram] [--alias <dominio>]... [--operador <nombre>] \
  #        <cliente> <dominio> <imagen:versión> <plan> <salones|-> <correo> <nombre>
  # Cada paso revisa si ya está hecho: si algo falla, se vuelve a correr igual y sigue donde quedó.
  # Última línea: RESULTADO: …   Salida: 0 lista · 2 uso · 3 se detuvo sin cambiar nada · 4 falló a medias
  set -uo pipefail
  OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  # shellcheck source=scripts/ops/lib/comun.sh
  source "$OPS/lib/comun.sh"
  # shellcheck source=scripts/ops/lib/alta.sh
  source "$OPS/lib/alta.sh"

  DRY=0 FORZAR_RAM=0 OPERADOR="${OPERATOR:-operador}" ALIAS=() ARGS=()
  while (( $# )); do
    case "$1" in
      --dry-run) DRY=1; shift ;; --forzar-ram) FORZAR_RAM=1; shift ;;
      --alias) ALIAS+=("${2:?--alias necesita un dominio}"); shift 2 ;;
      --operador) OPERADOR="${2:?--operador necesita un nombre}"; shift 2 ;;
      -*) echo "opción desconocida: $1" >&2; exit 2 ;;
      *) ARGS+=("$1"); shift ;;
    esac
  done
  (( ${#ARGS[@]} == 7 )) || { sed -n '2,6p' "$0" >&2; exit 2; }
  CLIENTE="${ARGS[0]}" DOMINIO="${ARGS[1]}" IMAGEN="${ARGS[2]}" PLAN="${ARGS[3]}" SALONES="${ARGS[4]}" CORREO="${ARGS[5]}" NOMBRE="${ARGS[6]}"
  [[ "$SALONES" == - ]] && SALONES=""
  DIR="$CITAAGIL_ROOT/$CLIENTE" URL="https://$DOMINIO" VERSION="${IMAGEN##*:}"

  # Pasos con efecto fuera de lib/alta.sh (los dobles de las pruebas los reemplazan).
  imagen_disponible() { docker image inspect "$IMAGEN" > /dev/null 2>&1 || docker pull -q "$IMAGEN" > /dev/null 2>&1; }
  instalar() { WEB_PORT="$PUERTO" PLAN="$PLAN" MAX_VENUES="$MAX_VENUES" MAX_USERS="$MAX_USERS" "$OPS/install.sh" "$DIR" "$IMAGEN" "$URL"; }
  salud_con() { [[ "$1" == *"\"version\":\"$VERSION\""* && "$1" == *'"db":"ok"'* ]]; }
  salud_local() { salud_con "$(curl -sS --max-time 5 "http://127.0.0.1:$PUERTO/api/health" 2>/dev/null)"; }
  salud_dominio() { salud_con "$(curl -sS --max-time 10 --resolve "$DOMINIO:443:127.0.0.1" "$URL/api/health" 2>/dev/null)"; }
  crear_propietario() {
    # La contraseña va por el entorno (`-e CITAAGIL_PW` sin valor la toma de aquí), no en la línea de
    # `docker compose`; nunca se imprime. El Propietario elige la suya con el enlace de reset-access.
    # `docker compose` directo y no `dc`: una asignación delante de una función no se garantiza al hijo.
    local out rc
    out="$(cd "$DIR" && CITAAGIL_PW="$(openssl rand -base64 32 | tr -d '\n')" docker compose --profile prod run --rm --no-deps -T -e CITAAGIL_PW -e OPERATOR="$OPERADOR" web \
      sh -c 'pnpm -s cli create-owner --email "$1" --name "$2" --password "$CITAAGIL_PW"' _ "$CORREO" "$NOMBRE" 2>&1)"; rc=$?
    if (( rc == 0 )); then log "propietario creado: $CORREO"; return 0; fi
    if [[ "$out" == *'Ya existe un propietario'* ]]; then log "ya hay propietario; no se toca"; return 0; fi
    log "$out"; return 1
  }
  # Solo pruebas: reemplaza las funciones con efecto por dobles.
  # shellcheck source=/dev/null
  [[ -n "${ALTA_DOBLES:-}" ]] && source "$ALTA_DOBLES"

  mkdir -p "$(dirname "${ALTA_LOG:-/var/log/citaagil/altas.log}")" "$CITAAGIL_ESTADO"
  exec > >(tee -a "${ALTA_LOG:-/var/log/citaagil/altas.log}") 2>&1
  log() { echo "[$(date -u +%H:%M:%S)] $*"; }
  fin() { echo "RESULTADO: $1"; exit "$2"; }
  alto() { fin "sin cambios ($1)" 3; }
  falla() { "$OPS/alerta.sh" "FALLA alta $CLIENTE: $1. Vuelve a correr alta-cliente.sh" || true; fin "falló en $1; vuelve a correr el mismo comando" 4; }

  exec 8>"$CITAAGIL_ESTADO/.alta.lock"
  flock -n 8 || alto "otra alta o cambio de dominio en curso"
  log "alta de $CLIENTE en $URL con $IMAGEN"

  log "1/8 revisiones previas"
  m="$(validar_cliente "$CLIENTE")" || alto "$m"
  for d in "$DOMINIO" "${ALIAS[@]}"; do m="$(validar_dominio "$d")" || alto "$m"; done
  lim="$(limites_de_plan "$PLAN" "$SALONES")" || alto "PLAN=$PLAN con ${SALONES:-sus} salones no cuadra (starter 1, plus 3, max 5 o más)"
  read -r MAX_VENUES MAX_USERS <<< "$lim"
  [[ "$CORREO" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || alto "correo inválido: $CORREO"
  otra="$(grep -lxF "APP_URL=$URL" "$CITAAGIL_ROOT"/*/.env "$CITAAGIL_EXTRA/.env" 2>/dev/null | grep -vxF "$DIR/.env" | head -n 1)"
  [[ -z "$otra" ]] || alto "$URL ya es la URL de ${otra%/.env}"
  if [[ -f "$DIR/.env" ]]; then
    NUEVA=0
    [[ "$(cd "$DIR" && envget APP_URL)" == "$URL" ]] || alto "$CLIENTE ya existe con otra URL; para cambiarla usa dominio-cliente.sh"
    PUERTO="$(cd "$DIR" && envget WEB_PORT)"
  else
    NUEVA=1
    PUERTO="$(puertos_ocupados | elegir_puerto "$ALTA_PUERTO_DESDE")" || alto "$PUERTO"
  fi
  for d in "$DOMINIO" "${ALIAS[@]}"; do
    if sitio_existe "$d" && [[ "$(sitio_proxy "$d")" != "http://127.0.0.1:$PUERTO" ]]; then alto "$d ya es un sitio de CloudPanel que no es de $CLIENTE"; fi
  done
  if (( NUEVA )); then
    m="$(ram_alcanza "$(ram_disponible_mb)")" || { (( FORZAR_RAM )) || alto "$m (usa --forzar-ram para seguir)"; log "AVISO: $m; sigue por --forzar-ram"; }
  fi
  s="$(swap_usado_pct)"; (( s > 50 )) && log "AVISO: el swap está al $s %; la RAM real anda justa"
  (( $(df -P "$(dirname "$CITAAGIL_ROOT")" | awk 'NR==2 { gsub("%", "", $5); print 100 - $5 }') >= 15 )) || alto "menos de 15 % de disco libre"
  V4="${VPS_IPV4:-$(vps_ipv4)}" V6="${VPS_IPV6:-$(vps_ipv6)}"
  for d in "$DOMINIO" "${ALIAS[@]}"; do m="$(dns_apunta "$d" "$V4" "$V6")" || alto "$m"; done
  imagen_disponible || alto "no se pudo descargar $IMAGEN"
  log "cliente $CLIENTE · $URL · puerto $PUERTO · PLAN=$PLAN ($MAX_VENUES salones, $MAX_USERS usuarios) · alias: ${ALIAS[*]:-ninguno} · RAM disponible $(ram_disponible_mb) MB"
  (( DRY )) && fin "simulación: nada cambió; puerto $PUERTO" 0

  log "2/8 instalación en $DIR"
  if (( NUEVA )) || ! salud_local; then instalar || falla "la instalación"; fi
  dominios_fijar "$DIR" "$DOMINIO" $(dominios_alias "$DIR") "${ALIAS[@]}"
  log "3/8 propietario"; crear_propietario || falla "crear al propietario"
  log "4/8 proxy y certificado de $DOMINIO"
  m="$(asegurar_sitio "$DOMINIO" "$PUERTO" "$CLIENTE")" || falla "$m"
  m="$(asegurar_certificado "$DOMINIO")" || falla "$m"
  log "5/8 límite de 26 MB"; m="$(cuerpo_26mb_pasa "$DOMINIO")" || falla "$m"
  log "6/8 alias"
  for a in "${ALIAS[@]}"; do
    m="$(asegurar_sitio "$a" "$PUERTO" "$CLIENTE")" || falla "$m"
    m="$(asegurar_certificado "$a")" || falla "$m"
    m="$(asegurar_redireccion "$a" "$DOMINIO")" || falla "$m"
  done
  log "7/8 vigía externo"; m="$(vigia_poner "$CLIENTE" "$URL")" || falla "$m"
  log "8/8 salud por $DOMINIO"; salud_dominio || falla "la salud por $URL"
  if [[ ! -f "$DIR/.alta-avisada" ]]; then
    "$OPS/alerta.sh" "ALTA $CLIENTE: $URL en $VERSION (puerto $PUERTO)" || true
    touch "$DIR/.alta-avisada"
  fi
  fin "alta lista: $URL en $VERSION, puerto $PUERTO" 0
  ```

  `dominios_fijar … $(dominios_alias "$DIR")` va sin comillas a propósito (un dominio por palabra). Lleva `# shellcheck disable=SC2046` con ese motivo.

- [ ] **Step 3: `scripts/ops/enlace-propietario.sh`**

  ```bash
  #!/usr/bin/env bash
  # Enlace de un solo uso (30 min) para que el Propietario elija su contraseña. Corre EN EL SERVIDOR.
  # Uso: enlace-propietario.sh <cliente> <correo> [operador]
  # El enlace sale solo por la salida estándar: no va a bitácoras ni a alertas.
  set -euo pipefail
  OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  # shellcheck source=scripts/ops/lib/comun.sh
  source "$OPS/lib/comun.sh"
  [[ $# -ge 2 ]] || { sed -n '3p' "$0" >&2; exit 2; }
  DIR="$(dir_de "$1")" || { echo "no existe la instalación $1" >&2; exit 2; }
  cd "$DIR"
  # `pnpm` en la imagen es un shim sin shebang: va dentro de sh -c (ver healthcheck.sh).
  dc exec -T web sh -c 'pnpm -s cli reset-access --email "$1" --operator "$2"' _ "$2" "${3:-operador}"
  ```

- [ ] **Step 4:** pruebas en verde en `bash:5` y `shellcheck` sin avisos.
- [ ] **Step 5:** commit `feat(ops): alta-remote.sh y enlace del propietario`.

---

### Task 6: `dominio-remote.sh`

Criterio 12.

**Files:** Create `scripts/ops/dominio-remote.sh`, `scripts/ops/tests/dominio-remote.test.sh`

**Interfaces:**
- `dominio-remote.sh [--alias] [--operador <n>] <cliente> <dominio>`.
- Sin `--alias`: `<dominio>` pasa a ser el canónico y el anterior (y sus alias) redirigen a él.
- Con `--alias`: agrega `<dominio>` como alias del canónico.
- Salida: `0` listo · `2` uso · `3` sin cambios · `4` falló a medias (volver a correr) · `5` el cambio de URL falló y se volvió al `.env` anterior.

- [ ] **Step 1: prueba que falla** (`scripts/ops/tests/dominio-remote.test.sh`). Usa los mismos dobles que la Task 5, más `dc` (anota la llamada) y `salud_dominio` (falla si `$SALUD_MALA` existe). La instalación de prueba tiene `.env` con `APP_URL=https://salonpedro.citaagil.com`, `BETTER_AUTH_URL=` igual y `WEB_PORT=3101`, y un `dominios.txt` con el alias `viejo-alias.com`. Casos:
  1. **Cambio:** `dominio-remote.sh salonpedro salonpedro.com` sale 0. `.env` tiene las dos URL nuevas y existe un `.env.dominio-*.bak`. `dc up -d --force-recreate web worker` se llamó. Se llamó `asegurar_redireccion` para `salonpedro.citaagil.com` y para `viejo-alias.com`, los dos hacia `salonpedro.com`. Se llamó `vigia_poner salonpedro https://salonpedro.com`. `dominios.txt` queda en `canonico salonpedro.com`, con alias `salonpedro.citaagil.com` y `viejo-alias.com`. Hay una alerta `DOMINIO salonpedro`.
  2. **Volver a correr** el mismo cambio: sale 0, no vuelve a recrear y no repite la alerta.
  3. **Falla la salud** (`SALUD_MALA`): sale 5. `.env` vuelve a `https://salonpedro.citaagil.com`, se recreó dos veces, `dominios.txt` quedó como antes y hay alerta `FALLA`.
  4. **Alias:** `--alias www.salonpedro.com` sale 0, no toca `.env` ni recrea y llama `asegurar_redireccion www.salonpedro.com <canónico>`.
  5. **Sin cambios:** cliente inexistente, `staging` o un dominio con DNS malo salen 3.

- [ ] **Step 2: `scripts/ops/dominio-remote.sh`.** La misma cabecera, bibliotecas, `ALTA_DOBLES`, bitácora (`altas.log`), `log`/`fin`/`alto`/`falla` y candado `.alta.lock` que `alta-remote.sh`. Después:

  ```bash
  DIR="$CITAAGIL_ROOT/$CLIENTE"
  [[ -f "$DIR/.env" ]] || alto "no existe la instalación $CLIENTE en $CITAAGIL_ROOT"
  m="$(validar_dominio "$DOMINIO")" || alto "$m"
  cd "$DIR" || alto "no se puede entrar a $DIR"
  PUERTO="$(envget WEB_PORT)" URL="https://$DOMINIO"
  ACTUAL="$(envget APP_URL)"; ACTUAL="${ACTUAL#https://}"; ACTUAL="${ACTUAL%/}"
  CANONICO="$(dominios_canonico "$DIR")"; CANONICO="${CANONICO:-$ACTUAL}"
  otra="$(grep -lxF "APP_URL=$URL" "$CITAAGIL_ROOT"/*/.env "$CITAAGIL_EXTRA/.env" 2>/dev/null | grep -vxF "$DIR/.env" | head -n 1)"
  [[ -z "$otra" ]] || alto "$URL ya es la URL de ${otra%/.env}"
  if sitio_existe "$DOMINIO" && [[ "$(sitio_proxy "$DOMINIO")" != "http://127.0.0.1:$PUERTO" ]]; then alto "$DOMINIO ya es un sitio de CloudPanel que no es de $CLIENTE"; fi
  m="$(dns_apunta "$DOMINIO" "${VPS_IPV4:-$(vps_ipv4)}" "${VPS_IPV6:-$(vps_ipv6)}")" || alto "$m"

  log "1/4 proxy y certificado de $DOMINIO"
  m="$(asegurar_sitio "$DOMINIO" "$PUERTO" "$CLIENTE")" || falla "$m"
  m="$(asegurar_certificado "$DOMINIO")" || falla "$m"
  m="$(cuerpo_26mb_pasa "$DOMINIO")" || falla "$m"

  if (( ALIAS )); then
    log "2/4 $DOMINIO redirige a $CANONICO"
    m="$(asegurar_redireccion "$DOMINIO" "$CANONICO")" || falla "$m"
    dominios_fijar "$DIR" "$CANONICO" $(dominios_alias "$DIR") "$DOMINIO"
    fin "$DOMINIO es alias de $CANONICO" 0
  fi

  if [[ "$ACTUAL" != "$DOMINIO" ]]; then
    log "2/4 APP_URL $ACTUAL → $DOMINIO (web y worker se recrean)"
    exec 9>"$DIR/.ops.lock"; flock -n 9 || alto "otra operación en curso en $CLIENTE"
    PREVIO="$(cat dominios.txt 2>/dev/null || true)"
    BAK=".env.dominio-$(date -u +%Y%m%dT%H%M%SZ).bak"; cp .env "$BAK" || alto "no se pudo respaldar el .env"
    # Se anota antes de cambiar: si se corta aquí, la siguiente corrida sabe cuál era el anterior.
    dominios_fijar "$DIR" "$DOMINIO" "$CANONICO" $(dominios_alias "$DIR")
    envset APP_URL "$URL"; envset BETTER_AUTH_URL "$URL"
    ok=0; dc up -d --force-recreate web worker && for _ in $(seq 1 45); do salud_dominio && { ok=1; break; }; sleep 2; done
    if (( ! ok )); then
      cp "$BAK" .env; printf '%s\n' "$PREVIO" > dominios.txt; dc up -d --force-recreate web worker || true
      "$OPS/alerta.sh" "FALLA dominio $CLIENTE: $DOMINIO no respondió; de vuelta en $ACTUAL" || true
      fin "falló el cambio a $DOMINIO; de vuelta en $ACTUAL" 5
    fi
    flock -u 9
    find "$DIR" -maxdepth 1 -name '.env.dominio-*.bak' | sort | sobrantes 3 | xargs -r rm -f
    AVISAR=1
  fi
  log "3/4 los alias redirigen a $DOMINIO"
  for a in $(dominios_alias "$DIR"); do m="$(asegurar_redireccion "$a" "$DOMINIO")" || falla "$m"; done
  log "4/4 vigía externo"; m="$(vigia_poner "$CLIENTE" "$URL")" || falla "$m"
  (( ${AVISAR:-0} )) && { "$OPS/alerta.sh" "DOMINIO $CLIENTE: https://$ACTUAL → $URL. Todos vuelven a iniciar sesión una vez" || true; }
  fin "$URL es el canónico de $CLIENTE" 0
  ```

  - `staging` no se acepta porque `DIR` sale de `CITAAGIL_ROOT`.
  - El `sleep` del bucle se salta en las pruebas con `ALTA_ESPERA=0`: el ejecutor parametriza la espera.
  - En el caso 3 se recrea dos veces: con el `.env` nuevo y otra vez con el viejo.

- [ ] **Step 3:** pruebas en verde en `bash:5` y `shellcheck` sin avisos.
- [ ] **Step 4:** commit `feat(ops): dominio-remote.sh para cambiar el dominio o agregar alias`.

---

### Task 7: Comandos de la Mac

Criterios 10 a 12.

**Files:** Create `scripts/ops/alta-cliente.sh`, `scripts/ops/dominio-cliente.sh`

**Interfaces:**
- `alta-cliente.sh --host <alias> --version <X.Y.Z|main-<sha7>> --plan <starter|plus|max> [--salones <n>] --propietario <correo> --nombre '<nombre>' [--alias <d>]... [--dry-run] [--forzar-ram] <cliente> <dominio>`.
- `alta-cliente.sh --host <alias> --enlace <cliente> <correo>`.
- `dominio-cliente.sh --host <alias> [--alias] <cliente> <dominio>`.
- El código de salida es el del script remoto. `4` también si la comprobación desde fuera falla.
- Variable `CITAAGIL_REGISTRO`, por defecto `ghcr.io/parzival2103/citaagil`.

- [ ] **Step 1: `scripts/ops/alta-cliente.sh`** (bash 3.2)

  ```bash
  #!/usr/bin/env bash
  # Da de alta una instalación nueva con su dominio, en un solo paso. Se ejecuta DESDE TU MÁQUINA.
  # Uso:
  #   scripts/ops/alta-cliente.sh --host <alias> --version <X.Y.Z|main-sha7> --plan <starter|plus|max> [--salones <n>] \
  #     --propietario <correo> --nombre '<nombre>' [--alias <dominio>]... [--dry-run] [--forzar-ram] <cliente> <dominio>
  #   scripts/ops/alta-cliente.sh --host <alias> --enlace <cliente> <correo>
  # Si algo falla, vuelve a correr el mismo comando: cada paso revisa si ya está hecho.
  # Variables: CITAAGIL_REGISTRO=ghcr.io/parzival2103/citaagil
  set -euo pipefail
  HOST="" VERSION="" PLAN="" SALONES="-" CORREO="" NOMBRE="" ENLACE=0 DRY=0 REMOTO=() ARGS=()
  uso() { sed -n '2,8p' "$0" >&2; exit 2; }
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --host) HOST="${2:?}"; shift 2 ;; --version) VERSION="${2:?}"; shift 2 ;;
      --plan) PLAN="${2:?}"; shift 2 ;; --salones) SALONES="${2:?}"; shift 2 ;;
      --propietario) CORREO="${2:?}"; shift 2 ;; --nombre) NOMBRE="${2:?}"; shift 2 ;;
      --alias) REMOTO+=(--alias "${2:?}"); shift 2 ;;
      --dry-run) DRY=1; REMOTO+=("$1"); shift ;; --forzar-ram) REMOTO+=("$1"); shift ;;
      --enlace) ENLACE=1; shift ;;
      -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
      -*) echo "opción desconocida: $1" >&2; exit 2 ;;
      *) ARGS+=("$1"); shift ;;
    esac
  done
  O=/opt/citaagil/ops/scripts/ops
  OPERADOR="$(id -un)"
  # Cada argumento va citado con %q: nombres con espacios o acentos llegan intactos al bash remoto.
  remoto() { ssh "$HOST" "$(printf '%q ' "$@")"; }
  if (( ENLACE )); then
    [[ -n "$HOST" && ${#ARGS[@]} -eq 2 ]] || uso
    remoto "$O/enlace-propietario.sh" "${ARGS[0]}" "${ARGS[1]}" "$OPERADOR"; exit $?
  fi
  [[ -n "$HOST" && -n "$VERSION" && -n "$PLAN" && -n "$CORREO" && -n "$NOMBRE" && ${#ARGS[@]} -eq 2 ]] || uso
  [[ "$VERSION" =~ ^([0-9]+\.[0-9]+\.[0-9]+|main-[0-9a-f]{7})$ ]] || { echo "versión inválida: $VERSION" >&2; exit 2; }
  CLIENTE="${ARGS[0]}" DOMINIO="${ARGS[1]}" REG="${CITAAGIL_REGISTRO:-ghcr.io/parzival2103/citaagil}"
  "$(dirname "$0")/subir-ops.sh" --host "$HOST"
  rc=0
  remoto "$O/alta-remote.sh" --operador "$OPERADOR" ${REMOTO[@]+"${REMOTO[@]}"} \
    "$CLIENTE" "$DOMINIO" "$REG:$VERSION" "$PLAN" "$SALONES" "$CORREO" "$NOMBRE" || rc=$?
  (( rc == 0 && ! DRY )) || exit "$rc"
  # Desde fuera: DNS público, certificado y proxy de verdad.
  body="$(curl -sS --max-time 15 "https://$DOMINIO/api/health" || true)"
  [[ "$body" == *"\"version\":\"$VERSION\""* && "$body" == *'"db":"ok"'* ]] ||
    { echo "https://$DOMINIO/api/health no responde bien desde aquí: ${body:-sin respuesta}" >&2; exit 4; }
  "$(dirname "$0")/versiones.sh" --host "$HOST"
  echo
  echo "Enlace para que el Propietario elija su contraseña (sirve una vez, vence en 30 min):"
  remoto "$O/enlace-propietario.sh" "$CLIENTE" "$CORREO" "$OPERADOR"
  echo "Otro enlace después: scripts/ops/alta-cliente.sh --host $HOST --enlace $CLIENTE $CORREO"
  ```

- [ ] **Step 2: `scripts/ops/dominio-cliente.sh`** (bash 3.2). Usa `--host`, `--alias` y dos argumentos, y la misma función `remoto`. Después de `subir-ops.sh` llama `remoto "$O/dominio-remote.sh" --operador "$OPERADOR" [--alias] <cliente> <dominio>`. Si sale 0 y no es `--alias`, comprueba desde fuera que `https://<dominio>/api/health` dé `"db":"ok"`. Después muestra `versiones.sh` y recuerda: «Todos vuelven a iniciar sesión una vez; quien instaló la app en el teléfono debe reinstalarla desde el dominio nuevo».
- [ ] **Step 3: revisión en la Mac.**
  - `bash -n` de los dos scripts con `/bin/bash` (3.2).
  - `shellcheck` sin avisos.
  - `scripts/ops/alta-cliente.sh` sin argumentos: muestra el uso y sale 2.
  - `--version 1.2` sale 2.
  - `--enlace` sin correo sale 2.
  - Ninguno de estos casos llama a ssh: se comprueba con `HOST` inexistente y midiendo que termine al instante.
- [ ] **Step 4:** commit `feat(ops): alta-cliente.sh y dominio-cliente.sh`.

---

### Task 8: Documentación

**Files:** `docs/tecnica/operacion.md`; `docs/funciones/operacion.md` solo si describe el alta.

- [ ] **Step 1: «Alta de un cliente».** Se reescribe:
  - Qué preparar: nombre de la carpeta, dominio y DNS. Un subdominio de `citaagil.com` ya resuelve; un dominio propio necesita un A a 2.24.197.198 y ningún AAAA ajeno. Para `www`, hace falta su propio A.
  - El comando con un ejemplo de subdominio y otro de dominio propio con `--alias www.…`.
  - Primero `--dry-run`.
  - Qué hace cada paso, qué hacer si sale 3 o 4, y el enlace del Propietario con `--enlace`.
  - Los 6 pasos de hoy se conservan abreviados como «A mano, si el script no sirve», con la creación del Propietario por `reset-access` en lugar de `--password`.
- [ ] **Step 2: sección nueva «Cambiar el dominio de un cliente».**
  - `dominio-cliente.sh`.
  - Efectos: unos segundos sin servicio, todos vuelven a iniciar sesión, la PWA se reinstala, los enlaces viejos siguen por 301.
  - `--alias`.
  - El vhost del alias se edita en el archivo y en el sqlite de CloudPanel: **no editarlo a mano en la pantalla de CloudPanel sin conservar el `return 301`**. Los respaldos están en `/var/lib/citaagil/vhosts/`.
- [ ] **Step 3: tabla de scripts.** Filas para `alta-cliente.sh` (Mac), `alta-remote.sh` (VPS), `enlace-propietario.sh` (VPS), `dominio-cliente.sh` (Mac) y `dominio-remote.sh` (VPS). La fila de `install.sh` gana «`WEB_PORT` del entorno manda sobre el de la URL». Se quita la frase «si 3000 ya está ocupado, install.sh fallará…» o se ajusta.
- [ ] **Step 4: «Baja de un cliente (a mano)».**
  1. `docker compose --profile prod down -v` en la carpeta.
  2. `clpctl site:delete --domainName=<d>` por cada dominio de `dominios.txt`.
  3. Quitar la línea de `[instalaciones]` (`rclone cat` → editar → `rclone copyto`).
  4. Borrar la carpeta y `/var/lib/citaagil/estado/<cliente>.*`.
  5. Decidir si se conservan los respaldos del hosting.
- [ ] **Step 5:** `pnpm docs:check` en verde. Commit `docs(ops): alta en un paso y cambio de dominio`.

---

### Task 9: Puerta y prueba real en el VPS

Criterios 10 a 12. **Necesita al usuario**: las alertas llegan al grupo de WhatsApp y la prueba crea sitios en CloudPanel. Cada paso con efecto en el VPS se confirma en el chat antes de correrlo.

- [ ] **Step 1: puerta local.**
  - `docker run --rm -v "$PWD":/w -w /w bash:5 bash scripts/ops/tests/run.sh`: todo `ok`.
  - `shellcheck scripts/ops/*.sh scripts/ops/lib/*.sh scripts/ops/tests/*.sh scripts/ops/hosting/*.sh`: sin avisos.
  - `pnpm test:ops`, `pnpm docs:check`.
  - `git diff main -- src prisma package.json pnpm-lock.yaml` vacío.
- [ ] **Step 2: simulación.** `scripts/ops/alta-cliente.sh --host lebytek-vps --version <v> --plan starter --propietario <correo del usuario> --nombre 'Prueba Alta' --alias prueba-alta2.citaagil.com --dry-run prueba-alta prueba-alta.citaagil.com`.
  - Esperado: `puerto 3100`, `RESULTADO: simulación`, nada nuevo en `/srv/citaagil` ni en CloudPanel.
  - `<v>` es la última versión publicada en `ghcr.io`, o el `main-<sha7>` de staging si todavía no hay `1.0.0`.
- [ ] **Step 3: DNS que no apunta.** La misma simulación con un dominio propio del usuario que no apunte al VPS debe salir 3 con el motivo del registro A.
- [ ] **Step 4: alta real** del Step 2 sin `--dry-run`. Comprobar:
  - `https://prueba-alta.citaagil.com/api/health` responde desde la Mac;
  - `https://prueba-alta2.citaagil.com/x?y=1` responde 301 a `https://prueba-alta.citaagil.com/x?y=1`;
  - `versiones.sh` muestra `prueba-alta`;
  - `rclone cat hosting:vigia/vigia.ini` tiene la línea (mostrar solo `[instalaciones]`);
  - la alerta `ALTA` llegó;
  - el enlace abre `/restablecer` y, con la contraseña elegida, el Propietario entra;
  - en CloudPanel, el vhost de `prueba-alta2` muestra el `return 301`;
  - en el historial del shell de la Mac (`fc -l -5`) no hay ninguna contraseña.
- [ ] **Step 5: volver a correr** el mismo comando: sale 0, no repite la alerta `ALTA` y no duplica sitios en CloudPanel.
- [ ] **Step 6: comprobante real.** Desde el navegador, como Propietario, subir una foto de más de 5 MB en un abono por transferencia, pasando por el proxy. Debe guardarse (operacion.md, Proxy inverso).
- [ ] **Step 7: cambio de dominio.** `scripts/ops/dominio-cliente.sh --host lebytek-vps prueba-alta prueba-alta3.citaagil.com`. Comprobar:
  - `prueba-alta.citaagil.com` y `prueba-alta2` responden 301 a `prueba-alta3`;
  - `.env` tiene las dos URL nuevas;
  - `vigia.ini` tiene la URL nueva;
  - llegó la alerta `DOMINIO`;
  - el Propietario tuvo que volver a iniciar sesión.
- [ ] **Step 8: limpieza**, con el OK del usuario, siguiendo «Baja de un cliente (a mano)» para `prueba-alta` y sus tres dominios. Comprobar que `versiones.sh` y `[instalaciones]` quedan como antes. Si ya corrió el respaldo de las 03:15, borrar también `cifrado:prueba-alta/`.
- [ ] **Step 9: cierre (coordinador).** Registrar en `docs/status.md` los comandos y resultados de los Steps 1–8, lo que quedó sin verificar y las desviaciones. Commit `docs(status): cierre del alta en un paso`.

## Fuera de este plan

- `--password-stdin` en `cli create-owner`, para que la contraseña aleatoria no se vea en `ps` (necesita versión nueva).
- `baja-cliente.sh` (la baja queda documentada a mano).
- `--demo` en el alta (`APP_MODE=rehearsal` más `seed --profile demo`) y el ajuste de D-22 para demos por cliente.
- Que `versiones.sh` muestre el dominio de cada instalación (hoy muestra la carpeta).

## Self-review

- **Los 9 puntos del encargo:**

  | Punto | Dónde |
  |---|---|
  | 1. Puerto libre | `elegir_puerto` y `puertos_ocupados` (T3, T4) |
  | 2. `dig` antes del certificado | `dns_apunta` (T3), en las revisiones previas (T5) |
  | 3. `APP_URL` definitiva | `instalar` (T5) y `install.sh` con `WEB_PORT` (T2) |
  | 4. Contraseña fuera del historial | enlace de `reset-access` (T5) |
  | 5. Proxy, 26 MB y certificado | `asegurar_sitio`, `cuerpo_26mb_pasa`, `asegurar_certificado` (T4) |
  | 6. `vigia.ini` | `vigia_poner` (T4) |
  | 7. Health, `versiones.sh` y `alerta.sh` | T5 y T7 |
  | 8. Canónico y alias, cambio de dominio | `asegurar_redireccion` (T4) y `dominio-remote.sh` (T6) |
  | 9. RAM | `ram_alcanza` y `swap_usado_pct` (T3, T5) |

- **Riesgos conocidos:**
  - Editar el sqlite de CloudPanel: se mitiga con el usuario `clp`, respaldo, `nginx -t` y la comprobación del 301.
  - Una versión futura de CloudPanel que cambie el esquema de `site`: `asegurar_redireccion` falla sin tocar nada si no encuentra la plantilla o el bloque.
  - Los límites de Let's Encrypt (5 validaciones fallidas por hora y nombre): se mitigan comprobando el DNS antes.
  - `printf %q` de bash 3.2 produce `$'…'` para acentos: el shell remoto de root es bash.
