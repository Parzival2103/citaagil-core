# shellcheck shell=bash
# Funciones comunes de los scripts del servidor. Se carga con `source`; no se ejecuta.
# Respaldos y estado solo para root (revisión de seguridad A3).
umask 077
CITAAGIL_OPS="${CITAAGIL_OPS:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
CITAAGIL_ESTADO="${CITAAGIL_ESTADO:-/var/lib/citaagil/estado}"
# Clientes en $CITAAGIL_ROOT/<cliente>; staging vive aparte, en $CITAAGIL_EXTRA.
CITAAGIL_ROOT="${CITAAGIL_ROOT:-/srv/citaagil}"
CITAAGIL_EXTRA="${CITAAGIL_EXTRA:-/docker/staging-citaagil}"

dc() { docker compose --profile prod "$@"; }
# cli_web ARGS… — corre el CLI de la app dentro del `web` en marcha, desde el directorio actual (la instalación).
# Con node directo (sin pnpm: cada pnpm suma un proceso node y ~220 MB) y de uno en uno por instalación: un
# candado compartido por la consola y el healthcheck. Tres CLI a la vez pasaron el tope de 768 MB de `web`
# y el OOM-killer lo reiniciaba (502). CLI_ESPERA = segundos para tomar el candado (25); CLI_TOPE = tope
# opcional del comando, en segundos. Sin candado a tiempo: aviso en stderr y salida 75.
cli_web() {
  local lock rc; mkdir -p "$CITAAGIL_ESTADO" || return 1
  lock="$CITAAGIL_ESTADO/.cli-$(etiqueta "$PWD").lock"
  flock -w "${CLI_ESPERA:-25}" -E 75 "$lock" ${CLI_TOPE:+timeout "$CLI_TOPE"} \
    docker compose --profile prod exec -T web node --import tsx src/cli/index.ts "$@"
  rc=$?
  (( rc == 75 )) && echo "cli_web: otro comando del CLI sigue corriendo en $(etiqueta "$PWD"); sin turno en ${CLI_ESPERA:-25} s" >&2
  return "$rc"
}
envget() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2-; }
# ¿La versión nueva es más nueva que la actual? 0 sí · 1 no (igual o más vieja) · 2 no se pudo comparar.
# Entre X.Y.Z manda el orden de versiones; si alguna es otra cosa (main-<sha7>, un hash sin orden), manda
# la fecha de creación de las imágenes: la nueva debe ser estrictamente posterior a la actual.
version_mas_nueva() { # versión_actual versión_nueva imagen_actual imagen_nueva
  local semver='^[0-9]+\.[0-9]+\.[0-9]+$' f_ant f_nueva t_ant t_nueva
  [[ "$1" != "$2" ]] || return 1
  if [[ "$1" =~ $semver && "$2" =~ $semver ]]; then
    [[ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -n 1)" == "$2" ]]; return
  fi
  f_ant="$(docker image inspect -f '{{.Created}}' "$3" 2> /dev/null)" || return 2
  f_nueva="$(docker image inspect -f '{{.Created}}' "$4" 2> /dev/null)" || return 2
  t_ant="$(date -d "$f_ant" +%s 2> /dev/null)" || return 2
  t_nueva="$(date -d "$f_nueva" +%s 2> /dev/null)" || return 2
  (( t_nueva > t_ant ))
}
# El valor va escapado para sed: un token puede traer `|`, `&` o `\` (p. ej. `5|abc` de Lebytek).
envset() {
  local v="${2//\\/\\\\}"; v="${v//|/\\|}"; v="${v//&/\\&}"
  if grep -qE "^$1=" .env; then sed -i.tmp "s|^$1=.*|$1=$v|" .env && rm -f .env.tmp
  else printf '%s=%s\n' "$1" "$2" >> .env; fi
}
# Directorio de cada instalación, uno por línea: los clientes y staging. Omite `_ensayo-*`, la
# vitrina (`.vitrina`: una sola web sin base ni worker) y carpetas sin `.env` ni las dadas de baja
# (`.baja`; su `.env` se queda para bajar los contenedores). Es la única lista: backup, healthcheck
# y el ensayo recorren las mismas instalaciones.
instalaciones() {
  local d
  for d in "$CITAAGIL_ROOT"/* "$CITAAGIL_EXTRA"; do
    [[ -f "$d/.env" && ! -e "$d/.baja" && ! -e "$d/.vitrina" && "$(basename "$d")" != _ensayo-* ]] && printf '%s\n' "$d"
  done
  return 0
}
# Nombre de la instalación en alertas y bitácoras: staging se llama «staging»; un cliente, su carpeta.
# La carpeta del hosting sigue siendo `basename` (respaldos y vigia.ini no cambian).
etiqueta() { if [[ "$1" == "$CITAAGIL_EXTRA" ]]; then echo staging; else basename "$1"; fi; }
# Directorio de una instalación por su carpeta o por «staging».
dir_de() {
  local d
  while read -r d; do
    [[ "$(basename "$d")" == "$1" || "$(etiqueta "$d")" == "$1" ]] && { echo "$d"; return 0; }
  done < <(instalaciones)
  return 1
}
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
# Nombres en stdin (ordenables por fecha en el nombre); escribe los que sobran para quedarse con los N mayores.
sobrantes() { sort | head -n "-$1"; }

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
    est=; read -r est _ < "$f" || true; [[ "$est" == falla ]] && fallas+="${fallas:+,}$k"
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
