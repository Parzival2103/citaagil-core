# Avisos sin ruido — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Lee primero `AGENTS.md`.

**Goal:** que los avisos de WhatsApp del operador lleguen solo cuando algo falla, con la instalación y su dominio en la cabecera, y que el único OK sea el resumen diario del vigía. Una instalación recién dada de alta no debe avisar de respaldos antes de su primer respaldo.

**Por qué:** el 2026-11-08, el primer respaldo de la instalación `prueba` produjo cuatro mensajes en 15 minutos:

- tres eran avisos de recuperación de verificaciones distintas;
- uno era un recordatorio «FALLA… sigue desde 01:15», que llegó mientras la subida al hosting seguía en curso.

Todas esas verificaciones estaban en falla desde la alta, porque la instalación aún no tenía respaldos. Además, el operador no reconoció «prueba» como el nombre de la instalación.

**Architecture:**
- **`marcar()`** (`scripts/ops/lib/comun.sh`) y **`marcar()`** (`vigia.php`) avisan al pasar a falla y luego cada 2 h mientras siga. Al recuperarse no mandan nada: anotan la recuperación.
- **El resumen diario del vigía** (8:00, zona de `vigia.ini`) es el único aviso de OK. Junta:
  - las fallas abiertas del vigía;
  - las fallas abiertas del VPS, que el healthcheck manda en el latido que ya hace cada 5 min;
  - las recuperaciones de las últimas 24 h de los dos.
- **La cabecera** de los avisos de verificación pasa de `[Cita Ágil]` a `[Cita Ágil · <instalación> · <dominio>]`. `alerta.sh` la arma con `ALERTA_QUIEN`.
- **Gracia de 26 h** en las verificaciones de respaldo de una instalación nueva:
  - en el VPS, desde `backups/INSTALADA`, que escribe `install.sh`;
  - en el vigía, desde la primera vez que ve la instalación.
- **Sin cambios en la app** ni en la imagen: solo scripts de operación y documentos.

**Tech Stack:** Bash 5 con `lib/comun.sh`, PHP del hosting (el `vigia.php` actual ya usa funciones flecha: PHP ≥ 7.4), la suite de shell de `scripts/ops/tests/` y `scripts/ops/hosting/vigia.test.sh`.

**Spec:**
- `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md` §3 y criterio 5, con el «parche 2026-11-08». Lo aprobó el usuario el 2026-11-08 y está aplicado.
- Spec de producto §10 (respaldos y supervisión) y CA-10: no cambian. El §10 no fija los avisos de recuperación.
- Requisito: R-10 (operación).

## Global Constraints

- **Rama** desde `main` actualizado, con este plan ya fusionado:

  ```bash
  git fetch origin && git worktree add .worktrees/avisos -b cursor/avisos origin/main
  ```

- **Solo** `scripts/ops/` (bash y `hosting/vigia.php`), sus pruebas y los documentos de la Task 4. No se tocan `src/`, `prisma/`, la imagen ni los demás sitios del VPS.
- **Sin secretos en los avisos ni en el latido:** solo claves de verificación (`prueba.subida`) y horas en segundos epoch. Nunca valores del `.env`, tokens ni datos de clientes.
- **Los avisos de eventos no cambian:** `ACTUALIZADO`, `ALTA`, `DOMINIO`, `ENSAYO` y `URGENTE` siguen igual. Ya nombran la instalación y no son OK repetidos.
- **Pruebas de shell:** en local, `docker run --rm -v "$PWD":/w -w /w bash:5 sh -c 'apk add -q util-linux coreutils && bash scripts/ops/tests/run.sh'` (`flock -w` y `touch -d '-27 hours'` no existen en BusyBox; en CI, Ubuntu ya los trae). `vigia.test.sh` necesita `php` (en macOS, el de Homebrew; en CI, el del runner).
- **Shellcheck como en CI:** `docker run --rm -v "$PWD":/w -w /w --entrypoint sh koalaman/shellcheck-alpine:v0.9.0 -c 'shellcheck scripts/ops/*.sh scripts/ops/lib/*.sh scripts/ops/tests/*.sh scripts/ops/hosting/*.sh'`.
- **Commits** `fix(ops): …` / `test(ops): …` / `docs(ops): …` al final de cada tarea. Sin push ni PR salvo que el usuario lo pida.
- **Despliegue** (Task 5) solo con el OK del usuario en ese momento.

## Mapa de archivos

| Archivo | Cambio |
|---|---|
| `scripts/ops/alerta.sh` | Cabecera con `ALERTA_QUIEN` |
| `scripts/ops/lib/comun.sh` | `quien`, `respaldo_vencido`, `latido_params`; `marcar` sin aviso de recuperación |
| `scripts/ops/healthcheck.sh` | Textos sin `OK`, cabecera, gracia y latido con fallas y recuperaciones |
| `scripts/ops/backup.sh` | Sus `FALLA` con cabecera |
| `scripts/ops/install.sh` | Escribe `backups/INSTALADA` |
| `scripts/ops/hosting/vigia.php` | Cabecera, sin aviso de recuperación, gracia, latido con datos y resumen único |
| `scripts/ops/tests/marcar.test.sh`, `scripts/ops/tests/avisos.test.sh` (nueva), `scripts/ops/hosting/vigia.test.sh` | Pruebas |
| `docs/funciones/operacion.md`, `docs/tecnica/operacion.md`, `CHANGELOG.md`, `docs/status.md` | Documentos |

## Claves de verificación (referencia)

Las usa el resumen para escribir cada falla en llano. Se definen una sola vez, en `vigia.php`.

| Clave | Quién la marca | Texto en el resumen |
|---|---|---|
| `<inst>.app` | VPS | la app no responde |
| `<inst>.mant` | VPS | más de 30 min en mantenimiento |
| `<inst>.worker` | VPS | el worker no late |
| `<inst>.disco` | VPS | poco disco libre |
| `<inst>.check` | VPS | pendientes de avisos o documentos |
| `<inst>.resp` | VPS | respaldo local atrasado |
| `<inst>.subida` | VPS | subida al hosting atrasada |
| `app.<inst>` | vigía | no responde desde fuera |
| `tls.<inst>` | vigía | certificado por vencer |
| `resp.<inst>` | vigía | sin respaldo reciente en el hosting |
| `vps` | vigía | el VPS no responde |
| `latido` | vigía | el vigilante del VPS no late |

`<inst>` es la etiqueta de la instalación. En el VPS es `etiqueta` (`staging` para staging); en el vigía, el nombre de `[instalaciones]` (`staging-citaagil`).

---

### Task 1: cabecera, `marcar` sin recuperación y funciones de apoyo

**Requisitos:** diseño V9 §3 (parche 2026-11-08), criterio 5; R-10.

**Files:**
- Modify: `scripts/ops/alerta.sh`, `scripts/ops/lib/comun.sh`
- Modify: `scripts/ops/tests/marcar.test.sh`
- Create: `scripts/ops/tests/avisos.test.sh`

**Interfaces (Produces):**
- `alerta.sh "<texto>"`: con `ALERTA_QUIEN=<q>` en el entorno, el texto sale como `[Cita Ágil · <q>] <texto>`; sin él, como `[Cita Ágil] <texto>`, igual que hoy.
- `quien <dir>` → `<etiqueta> · <host de APP_URL>`, o solo `<etiqueta>` si el `.env` no tiene `APP_URL`.
- `marcar CLAVE ok|falla "texto de falla" ["quién"]`: el cuarto argumento ya no es el texto de recuperación, sino la cabecera.
- `respaldo_vencido <dir> <marcador>` → sale 0 si el respaldo está vencido, 1 si no.
- `latido_params` → imprime `fallas=<k1,k2>&recuperadas=<k:desde:hasta,…>` a partir de `$CITAAGIL_ESTADO`.

- [ ] **Step 1: pruebas que fallan**

`scripts/ops/tests/marcar.test.sh`: reemplazar el bloque de `marcar` por:

```bash
marcar app ok "FALLA: x" "prueba · vns.ejemplo.com";    [[ "$(cuenta)" == 0 ]]   # ok → ok: nada
marcar app falla "FALLA: x" "prueba · vns.ejemplo.com"; [[ "$(cuenta)" == 1 ]]   # ok → falla: avisa
grep -q '\[Cita Ágil · prueba · vns.ejemplo.com\] FALLA: x' "$ALERTA_ARCHIVO"
marcar app falla "FALLA: x" "prueba · vns.ejemplo.com"; [[ "$(cuenta)" == 1 ]]   # sigue, menos de 2 h: nada
read -r _ desde _ < "$CITAAGIL_ESTADO/app"
echo "falla $desde $(( $(date +%s) - 7201 ))" > "$CITAAGIL_ESTADO/app"
marcar app falla "FALLA: x" "prueba · vns.ejemplo.com"; [[ "$(cuenta)" == 2 ]]   # 2 h después: recuerda
grep -q 'sigue desde' "$ALERTA_ARCHIVO"
marcar app ok "FALLA: x" "prueba · vns.ejemplo.com";    [[ "$(cuenta)" == 2 ]]   # se recupera: NO avisa
grep -qE "^app $desde [0-9]+$" "$CITAAGIL_ESTADO/recuperadas.log"                 # …pero lo anota
marcar app falla "FALLA: x";                             [[ "$(cuenta)" == 3 ]]   # vuelve a fallar: avisa
tail -n 1 "$ALERTA_ARCHIVO" | grep -q '\[Cita Ágil\] FALLA: x'                     # sin quién: cabecera de siempre
```

`scripts/ops/tests/avisos.test.sh` (nueva):

```bash
#!/usr/bin/env bash
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado" CITAAGIL_OPS="$OPS" CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/staging"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
mkdir -p "$tmp/srv/prueba/backups" "$tmp/staging" "$tmp/srv/sinurl" "$CITAAGIL_ESTADO"

# quien
echo 'APP_URL=https://vns.ejemplo.com' > "$tmp/srv/prueba/.env"
echo 'APP_URL=https://staging.ejemplo.com/' > "$tmp/staging/.env"
echo 'WEB_PORT=1' > "$tmp/srv/sinurl/.env"
[[ "$(quien "$tmp/srv/prueba")" == 'prueba · vns.ejemplo.com' ]]
[[ "$(quien "$tmp/staging")" == 'staging · staging.ejemplo.com' ]]
[[ "$(quien "$tmp/srv/sinurl")" == 'sinurl' ]]

# alerta.sh con y sin ALERTA_QUIEN
ALERTA_ARCHIVO="$tmp/a.log" ALERTA_QUIEN='prueba · vns.ejemplo.com' "$OPS/alerta.sh" 'FALLA: y'
ALERTA_ARCHIVO="$tmp/a.log" "$OPS/alerta.sh" 'ALTA z'
grep -q $'\t\\[Cita Ágil · prueba · vns.ejemplo.com\\] FALLA: y$' "$tmp/a.log"
grep -q $'\t\\[Cita Ágil\\] ALTA z$' "$tmp/a.log"

# respaldo_vencido: sale 0 = vencido. Con `set -e`, un `! cmd` no corta: los casos «no vencido» van con if.
d="$tmp/srv/prueba"
no_vencido() { if respaldo_vencido "$d" ULTIMO_LOCAL; then echo "vencido y no debía: $1" >&2; exit 1; fi; }
respaldo_vencido "$d" ULTIMO_LOCAL                       # sin marcador ni INSTALADA: vencido (instalación anterior)
touch "$d/backups/INSTALADA"
no_vencido 'nueva, menos de 26 h'
touch -d '-27 hours' "$d/backups/INSTALADA"
respaldo_vencido "$d" ULTIMO_LOCAL                       # nueva pero de más de 26 h y sin respaldo: vencido
touch "$d/backups/ULTIMO_LOCAL"
no_vencido 'respaldo reciente'
touch -d '-27 hours' "$d/backups/ULTIMO_LOCAL"
respaldo_vencido "$d" ULTIMO_LOCAL                       # respaldo viejo: vencido

# latido_params
now="$(date +%s)"
echo "falla $(( now - 600 )) $now" > "$CITAAGIL_ESTADO/prueba.subida"
echo "ok $now $now" > "$CITAAGIL_ESTADO/prueba.app"
echo "falla 1 1" > "$CITAAGIL_ESTADO/.healthcheck.lock"   # no es una verificación
printf 'prueba.resp %s %s\nstaging.app 1 %s\n' "$(( now - 3600 ))" "$(( now - 60 ))" "$(( now - 3 * 86400 ))" > "$CITAAGIL_ESTADO/recuperadas.log"
[[ "$(latido_params)" == "fallas=prueba.subida&recuperadas=prueba.resp:$(( now - 3600 )):$(( now - 60 ))" ]]
if grep -q staging.app "$CITAAGIL_ESTADO/recuperadas.log"; then echo "no podó lo de más de 48 h" >&2; exit 1; fi
```

- [ ] **Step 2: correr y ver que fallan**

Run: la suite de shell (Global Constraints). Expected: `FALLA ./marcar.test.sh` y `FALLA ./avisos.test.sh` (`quien` y las demás no existen; `marcar` todavía avisa al recuperarse).

- [ ] **Step 3: `alerta.sh`**

Cambiar la línea del texto por:

```bash
# Avisos de una verificación: la instalación y su dominio en la cabecera (parche 2026-11-08).
TEXTO="[Cita Ágil${ALERTA_QUIEN:+ · $ALERTA_QUIEN}] $1"
```

y en el comentario de uso agregar `ALERTA_QUIEN=<instalación · dominio>`.

- [ ] **Step 4: `lib/comun.sh`**

Reemplazar `marcar` y agregar las tres funciones, tras `etiqueta`/`dir_de`:

```bash
# «<etiqueta> · <dominio>» para la cabecera de los avisos; sin APP_URL, solo la etiqueta.
quien() {
  local u h
  u="$(grep -E '^APP_URL=' "$1/.env" 2>/dev/null | tail -n 1 | cut -d= -f2-)"
  h="${u#*://}"; h="${h%%/*}"
  echo "$(etiqueta "$1")${h:+ · $h}"
}

# respaldo_vencido DIR MARCADOR → 0 si el marcador (ULTIMO_LOCAL o ULTIMA_SUBIDA) tiene más de 26 h.
# Sin marcador, una instalación con backups/INSTALADA de menos de 26 h todavía no tiene por qué tener
# respaldo (parche 2026-11-08). Sin INSTALADA (instalaciones anteriores), no hay gracia.
respaldo_vencido() {
  local b="$1/backups" ahora; ahora="$(date +%s)"
  if [[ -e "$b/$2" ]]; then (( ahora - $(stat -c %Y "$b/$2") > 93600 )); return; fi
  [[ -e "$b/INSTALADA" ]] && (( ahora - $(stat -c %Y "$b/INSTALADA") <= 93600 )) && return 1
  return 0
}

# marcar CLAVE ok|falla "texto de falla" ["quién"]
# Avisa al pasar a falla y recuerda cada 2 h mientras siga. Al recuperarse no avisa: anota
# «CLAVE desde hasta» en recuperadas.log, que llega al resumen diario del vigía (parche 2026-11-08).
marcar() {
  local f="$CITAAGIL_ESTADO/$1" now prev=ok since=0 last=0
  mkdir -p "$CITAAGIL_ESTADO"; now="$(date +%s)"
  [[ -f "$f" ]] && read -r prev since last < "$f"
  if [[ "$2" == falla ]]; then
    if [[ "$prev" != falla ]]; then
      ALERTA_QUIEN="${4:-}" "$CITAAGIL_OPS/alerta.sh" "$3" || true; echo "falla $now $now" > "$f"
    elif (( now - last >= 7200 )); then
      ALERTA_QUIEN="${4:-}" "$CITAAGIL_OPS/alerta.sh" "$3 (sigue desde $(date -u -d "@$since" +%H:%M) UTC)" || true
      echo "falla $since $now" > "$f"
    fi
  else
    [[ "$prev" == falla ]] && echo "$1 $since $now" >> "$CITAAGIL_ESTADO/recuperadas.log"
    echo "ok $now $now" > "$f"
  fi
}

# Parámetros del latido al vigía: fallas abiertas y recuperaciones de las últimas 24 h. Solo claves
# `<inst>.<verificación>` y horas epoch; poda de recuperadas.log lo de más de 48 h.
latido_params() {
  local e="$CITAAGIL_ESTADO" ahora f k est fallas="" recup="" c d h
  ahora="$(date +%s)"
  for f in "$e"/*.*; do
    k="$(basename "$f")"
    [[ "$k" =~ ^[a-z0-9-]+\.(app|mant|worker|disco|check|resp|subida)$ ]] || continue
    read -r est _ < "$f"; [[ "$est" == falla ]] && fallas+="${fallas:+,}$k"
  done
  if [[ -f "$e/recuperadas.log" ]]; then
    awk -v lim=$(( ahora - 172800 )) '$3 >= lim' "$e/recuperadas.log" > "$e/recuperadas.tmp"
    mv "$e/recuperadas.tmp" "$e/recuperadas.log"
    while read -r c d h; do
      (( h >= ahora - 86400 )) && recup+="${recup:+,}$c:$d:$h"
    done < "$e/recuperadas.log"
  fi
  printf 'fallas=%s&recuperadas=%s\n' "$fallas" "$recup"
}
```

- [ ] **Step 5: correr las pruebas**

Run: la suite de shell y shellcheck. Expected: `ok  ./marcar.test.sh`, `ok  ./avisos.test.sh`, todo lo demás `ok`, shellcheck sin salida.

- [ ] **Step 6: commit**

```bash
git add scripts/ops/alerta.sh scripts/ops/lib/comun.sh scripts/ops/tests/marcar.test.sh scripts/ops/tests/avisos.test.sh
git commit -m "fix(ops): avisos sin OK de recuperación y con la instalación en la cabecera"
```

---

### Task 2: healthcheck, respaldo e instalación

**Requisitos:** diseño V9 §3 (parche 2026-11-08); R-10.

**Files:**
- Modify: `scripts/ops/healthcheck.sh`, `scripts/ops/backup.sh`, `scripts/ops/install.sh`
- Test: la prueba de `install.sh` que ya existe (`install-puerto.test.sh` o `install-espera-db.test.sh`, la que llegue al paso de `mkdir -p "$DIR/backups"`)

- [ ] **Step 1: prueba que falla**

En la prueba de `install.sh` elegida, después de correr `install.sh`, agregar:

```bash
[[ -f "$DIR/backups/INSTALADA" ]] || { echo "install.sh no escribió backups/INSTALADA" >&2; exit 1; }
```

(con `$DIR` como lo llame esa prueba). Run: la suite. Expected: FALLA esa prueba.

- [ ] **Step 2: `install.sh`**

Tras `mkdir -p "$DIR/backups" && chmod 700 "$DIR/backups"`:

```bash
# Hora de la alta: el healthcheck no exige respaldo en las primeras 26 h (parche 2026-11-08).
[[ -e "$DIR/backups/INSTALADA" ]] || touch "$DIR/backups/INSTALADA"
```

(Si `install.sh` se vuelve a correr sobre una instalación existente, no reinicia la gracia.)

- [ ] **Step 3: `healthcheck.sh`**

En `revisar`:
- Declarar `q` en los `local` y, después de `n="$(etiqueta "$dir")"`, poner `q="$(quien "$dir")"`.
- Cada `marcar` pierde el texto de OK, pasa `"$q"` como cuarto argumento y quita `$n` del texto, porque la instalación ya va en la cabecera. Así quedan los textos:

| Clave | Texto de falla |
|---|---|
| `$n.app` | `FALLA: la app no responde` |
| `$n.mant` | `FALLA: lleva más de 30 min en mantenimiento` |
| `$n.worker` | `FALLA: el worker no late desde hace más de 5 min` |
| `$n.disco` | `FALLA: menos de 15 % de disco libre` |
| `$n.check` | `FALLA: <problemas de cli check>` |
| `$n.resp` | `FALLA: el último respaldo local tiene más de 26 h` |
| `$n.subida` | `FALLA: la última subida al hosting tiene más de 26 h` |

- Las dos verificaciones de respaldo usan la gracia:

```bash
  if respaldo_vencido "$dir" ULTIMO_LOCAL; then marcar "$n.resp" falla "FALLA: el último respaldo local tiene más de 26 h" "$q"
  else marcar "$n.resp" ok; fi
  if respaldo_vencido "$dir" ULTIMA_SUBIDA; then marcar "$n.subida" falla "FALLA: la última subida al hosting tiene más de 26 h" "$q"
  else marcar "$n.subida" ok; fi
```

- Las ramas `ok` quedan como `marcar "$n.<x>" ok`, sin más argumentos.
- El latido manda los datos:

```bash
    curl -fsS --max-time 10 -o /dev/null "$VIGIA_URL?latido=${VIGIA_TOKEN:-}&$(latido_params)" || true
```

- [ ] **Step 4: `backup.sh`**

Sus tres `FALLA $et: …` (candado, respaldo local y subida) pasan a la cabecera:

```bash
ALERTA_QUIEN="$(quien "$dir")" "$OPS/alerta.sh" "FALLA: el respaldo local falló"
```

(y lo mismo con «el respaldo no obtuvo el candado en 30 min» y «la subida del respaldo al hosting falló»).

- [ ] **Step 5: verificar**

Run: la suite de shell y shellcheck. Expected: todo `ok`, incluida la prueba de `install.sh`; shellcheck sin salida.

Además, comprobar a mano que ningún `marcar` quedó con cinco argumentos ni con un texto `OK`:

```bash
grep -n 'marcar ' scripts/ops/healthcheck.sh
grep -n '"OK ' scripts/ops/healthcheck.sh scripts/ops/lib/comun.sh
```

Expected: el segundo `grep` no imprime nada.

- [ ] **Step 6: commit**

```bash
git add scripts/ops/healthcheck.sh scripts/ops/backup.sh scripts/ops/install.sh scripts/ops/tests
git commit -m "fix(ops): healthcheck sin OK sueltos, gracia de 26 h y fallas en el latido"
```

---

### Task 3: el vigía

**Requisitos:** diseño V9 §3 (parche 2026-11-08), criterio 5; R-10.

**Files:**
- Modify: `scripts/ops/hosting/vigia.php`, `scripts/ops/hosting/vigia.test.sh`

**Comportamiento:**
1. **Latido con datos.**
   - `?latido=<token>&fallas=…&recuperadas=…` guarda la hora, como hoy.
   - Además escribe `vigia-vps.json` con `{ "hora": <epoch>, "fallas": [...], "recuperadas": [{ "clave", "desde", "hasta" }] }`.
   - Valida cada clave con `^[a-z0-9-]+\.(app|mant|worker|disco|check|resp|subida)$` y cada hora como entero. Descarta lo que no valide.
   - Topes: 200 fallas y 200 recuperadas. Un latido sin esos parámetros guarda listas vacías.
   - Responde 204 como hoy, o 500 si no puede escribir.
2. **Cabecera.**
   - `alertar(string $texto, string $quien = '')` arma `[Cita Ágil · <quien>] <texto>`, o `[Cita Ágil] <texto>` si `$quien` está vacío.
   - Para una instalación, `<quien>` es `<nombre> · <host de su URL>`.
   - `vps` y `latido` no llevan instalación.
3. **`marcar(clave, ok, falla, quien)` sin aviso de recuperación.**
   - Al pasar a falla guarda `desde`.
   - Al recuperarse agrega `{clave, desde, hasta}` a `$estado['recuperadas']` y no manda nada.
   - Los textos de falla pierden el nombre de la instalación, que ya va en la cabecera: `FALLA: no responde desde fuera`, `FALLA: el certificado vence en N días`, `FALLA: sin respaldo de menos de 26 h en el hosting`.
4. **Gracia de respaldos.**
   - `$estado['vista'][$nombre]` guarda la primera vez que se ve cada instalación.
   - Sin ningún dump y con `vista` de menos de 26 h, `resp.<nombre>` cuenta como bien.
   - Con al menos un dump, la regla es la de hoy (dos corridas seguidas sin dump reciente).
   - Una instalación que sale de `vigia.ini` pierde su `vista` y sus marcas.
5. **Resumen único** a `resumen_hora`, una vez al día, como hoy.
   - **Fallas abiertas:** las del vigía más las de `vigia-vps.json`, si su `hora` tiene menos de 15 min. Si es más vieja, el resumen dice «sin datos del VPS desde HH:MM».
   - **Recuperaciones:** las de las últimas 24 h, del vigía y del VPS.
   - Cada falla y cada recuperación sale como «<inst>: <texto>» con el texto de la tabla «Claves de verificación».
   - Las horas van con `date('H:i')`, en la zona de `vigia.ini`.
   - **Formato:**

     ```text
     [Cita Ágil] Resumen: 3 instalaciones bien y respaldos al día.
     [Cita Ágil] Resumen: fallas abiertas — prueba: subida al hosting atrasada (desde 19:15). Se recuperó en 24 h — prueba: sin respaldo reciente en el hosting (de 18:40 a 19:20).
     ```

   - La parte de recuperaciones solo aparece si hay alguna.
   - `$estado['recuperadas']` se poda a 48 h en cada corrida.

- [ ] **Step 1: pruebas que fallan**

En `vigia.test.sh`:
- Antes de la corrida 1, sembrar `vigia-estado.json` con `{"vista":{"sano":<ahora-2 días>,"caido":<ahora-2 días>}}`, para que la regla de respaldos de siempre siga probándose.
- Corrida 2:
  - el aviso de la caída lleva cabecera: `grep -q '\[Cita Ágil · caido · 127.0.0.1\] FALLA: no responde desde fuera'`;
  - el aviso de respaldo dice `FALLA: sin respaldo`;
  - nada habla de `sano`.
- Recuperación: crear `$tmp/caido/api/health` con `{"status":"ok"}` y correr.
  - La salida no tiene ninguna línea con `OK`.
  - `vigia-estado.json` tiene en `recuperadas` la clave `app.caido`.
- Instalación nueva: agregar `nueva = http://127.0.0.1:8765/sano` a `[instalaciones]`, sin respaldos y sin `vista`, y correr dos veces. Ninguna salida contiene `sin respaldo` para `nueva`.
- Latido con datos:
  - `curl -s -o /dev/null -w '%{http_code}' 'http://127.0.0.1:8765/vigia.php?latido=t&fallas=prueba.subida,mala..clave&recuperadas=prueba.resp:100:200'` responde `204`;
  - `vigia-vps.json` tiene `fallas` = `["prueba.subida"]` (la clave mala se descartó) y una recuperación;
  - con token malo responde `404` y `vigia-vps.json` no cambia.
- Resumen:
  - poner en el `.ini` `resumen_hora` = la hora actual (`date +%-H`, con la `zona` del `.ini` o sin zona) y correr;
  - la salida tiene una sola línea `Resumen:`, con `prueba: subida al hosting atrasada` y `Se recuperó en 24 h`, y sin ninguna línea `OK`;
  - otra corrida en la misma hora no repite el resumen.

Run: `bash scripts/ops/hosting/vigia.test.sh`. Expected: falla en la cabecera de la corrida 2.

- [ ] **Step 2: implementar en `vigia.php`**

Según el «Comportamiento». Notas:
- `quienDe(string $nombre, string $url): string` → `$nombre . ' · ' . parse_url($url, PHP_URL_HOST)`.
- Lee `vigia-vps.json` con el mismo patrón que `vigia-estado.json` (si falta o es ilegible, vacío).
- Los textos de la tabla de claves van en una constante `ETIQUETAS`, de verificación a texto. Para el VPS, la verificación es lo que va después del punto; para el vigía, lo que va antes.
- `--prueba` sigue escribiendo en la salida en lugar de enviar.

- [ ] **Step 3: correr las pruebas**

Run: `bash scripts/ops/hosting/vigia.test.sh` → sale 0. `php -l scripts/ops/hosting/vigia.php` → «No syntax errors». Después, la suite de shell y shellcheck (la prueba es bash).

- [ ] **Step 4: commit**

```bash
git add scripts/ops/hosting/vigia.php scripts/ops/hosting/vigia.test.sh
git commit -m "fix(ops): vigía con resumen único, cabecera por instalación y gracia de respaldos"
```

---

### Task 4: documentación y cierre

**Files:**
- Modify: `docs/funciones/operacion.md` (OPE-RN-18)
- Modify: `docs/tecnica/operacion.md`: tabla de scripts (`healthcheck.sh`, `alerta.sh`, `hosting/vigia.php`), sección del vigía y el formato de los avisos
- Modify: `CHANGELOG.md`: «Sin publicar», en «Para el operador»
- Modify: `docs/status.md` (coordinador)

- [ ] **Step 1: OPE-RN-18.** Reescribir «Avisa por WhatsApp al operador al pasar a falla, recuerda cada 2 horas y avisa al recuperarse» como:

  > Avisa por WhatsApp al operador al pasar a falla, con la instalación y su dominio al principio del mensaje, y recuerda cada 2 horas mientras siga. La recuperación no manda mensaje: aparece en el resumen diario del vigilante externo, que es el único aviso de que todo está bien. Una instalación recién dada de alta no avisa de respaldos en sus primeras 26 horas.

  Agregar `avisos.test.sh` a su línea de pruebas.
- [ ] **Step 2: `docs/tecnica/operacion.md`.** Agregar un ejemplo del formato nuevo, `[Cita Ágil · prueba · vns.citaagil.com] FALLA: …`. Agregar `backups/INSTALADA` donde se describen los marcadores. Decir que el latido lleva `fallas` y `recuperadas` y que el resumen junta las dos fuentes.
- [ ] **Step 3: CHANGELOG.** Una línea en «Para el operador»: «Los avisos de WhatsApp ya no mandan OK al recuperarse: llegan las fallas, con la instalación y su dominio, y un solo resumen diario. Las altas nuevas no avisan de respaldos en sus primeras 26 h. Hay que subir `vigia.php` al hosting».
- [ ] **Step 4: verificar.** La suite de shell, `vigia.test.sh`, shellcheck y `pnpm docs:check` → `docs:check OK`.
- [ ] **Step 5: commit** `docs(ops): avisos sin ruido en operación y CHANGELOG`.
- [ ] **Step 6 (coordinador):** cierre en `docs/status.md` con lo que se corrió y la fila del índice maestro.

---

### Task 5: despliegue (coordinador, solo con el OK del usuario en ese momento)

- [ ] **Step 1:** desde `main` ya fusionado, `bash scripts/ops/subir-ops.sh`, para subir los scripts del VPS. El healthcheck toma el cambio en su siguiente corrida de cron.
- [ ] **Step 2:** subir el vigía al hosting desde el VPS, con el mismo remoto de `vigia.ini`:

  ```bash
  ssh lebytek-vps 'rclone copyto /opt/citaagil/ops/scripts/ops/hosting/vigia.php hosting:vigia/vigia.php'
  ```

  Antes, guardar en el hosting una copia del `vigia.php` actual, `vigia.php.bak-<UTC>`.
- [ ] **Step 3:** comprobar.
  - En el VPS: `bash /opt/citaagil/ops/scripts/ops/healthcheck.sh` termina sin enviar avisos, y `/var/log/citaagil/alertas.log` no tiene «NO ENVIADA» nuevas.
  - En el hosting: `php vigia.php --prueba` imprime solo las fallas reales, con cabecera.
- [ ] **Step 4:** al día siguiente, el usuario confirma que llegó un solo resumen a las 8:00 y ningún OK suelto. Anotarlo en `docs/status.md`.
- [ ] **Step 5:** instalaciones creadas antes del cambio:
  - no tienen `backups/INSTALADA`, así que siguen sin gracia, lo cual es correcto, porque ya tienen respaldos;
  - el estado de `vigia-estado.json` es compatible: las marcas sin `desde` se toman como `desde = ultimo`.
