#!/usr/bin/env bash
# Ensayo de restauración desde el hosting (CA-10, diseño V9 §4). Corre EN EL SERVIDOR.
# Uso: ensayo-remote.sh <cliente|staging> [fecha AAAAMMDD]   |   ensayo-remote.sh --todos
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
export RCLONE_CONFIG="${RCLONE_CONFIG:-/etc/citaagil/rclone.conf}"
ROOTD="$CITAAGIL_ROOT"; LOGD="${CITAAGIL_LOG:-/var/log/citaagil}"; mkdir -p "$LOGD"

ensayo() { # directorio de la instalación [fecha]
  # c = carpeta (y carpeta del hosting); et = nombre en alertas. La copia temporal va siempre en
  # $ROOTD/_ensayo-<c>, también para staging, que vive fuera de $ROOTD.
  local dir="$1" fecha="${2:-}" c et t tmp t0 dump ts img mig port dur inst rc=0 motivo
  c="$(basename "$dir")"; et="$(etiqueta "$dir")"; t="$ROOTD/_ensayo-$c"
  # `_ensayo-*` no es un nombre de proyecto Compose válido (debe empezar por letra o número): el
  # directorio conserva el prefijo para que healthcheck y backup --todos lo ignoren, pero install.sh
  # recibe un proyecto válido y luego se corrige el .env temporal.
  local proj="ensayo-$c-$RANDOM"
  t0="$(date +%s)"
  img="$(cd "$dir" && envget CITAAGIL_IMAGE)" || return 1
  # La migración esperada se lee de la base del cliente, no de `/api/health`: un ensayo tiene que
  # funcionar justo cuando la app está caída o degradada (health devuelve 503 y no habría mig).
  mig="$( cd "$dir" || exit 1
    set -a
    # shellcheck source=/dev/null
    . ./.env
    set +a
    dc exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
      "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1" |
      tr -d '[:space:]' || true )"
  [[ -n "$mig" ]] || { "$OPS/alerta.sh" "ENSAYO FALLA $et: no se pudo leer la migración de la base del cliente"; return 1; }
  dump="$(rclone lsf "cifrado:$c/diarios" 2>/dev/null | grep "db-${fecha}" | sort | tail -n 1 || true)"
  [[ -n "$dump" ]] || { "$OPS/alerta.sh" "ENSAYO FALLA $et: no hay respaldo en el hosting"; return 1; }
  ts="${dump#db-}"; ts="${ts%.dump}"
  tmp="$(mktemp -d)"
  { mkdir -p "$tmp/archivos" && rclone copy "cifrado:$c/diarios/$dump" "$tmp/" && rclone copy "cifrado:$c/archivos" "$tmp/archivos"; } || rc=1
  port=$(( 3900 + RANDOM % 90 ))
  if (( rc == 0 )); then
    # Solo PLAN/MAX_*: exportar todo el .env del cliente pisaría las credenciales que install.sh
    # genera para la instalación temporal.
    ( cd "$dir" || exit 1
      PLAN="$(envget PLAN)" MAX_VENUES="$(envget MAX_VENUES)" MAX_USERS="$(envget MAX_USERS)" \
        COMPOSE_PROJECT_NAME="$proj" "$OPS/install.sh" "$t" "$img" "http://127.0.0.1:$port" rehearsal )
    inst=$?
    # install.sh escribe COMPOSE_PROJECT_NAME=_ensayo-… (inválido); se corrige también si falló a
    # medias, para que la limpieza pueda bajar sus contenedores.
    if [[ -f "$t/.env" ]]; then ( cd "$t" && envset COMPOSE_PROJECT_NAME "$proj" ); fi
    (( inst == 0 )) && "$OPS/restore.sh" "$t" "$tmp" "$ts" --expect-migration "$mig" || rc=1
  fi
  dur=$(( ($(date +%s) - t0 + 59) / 60 ))
  ( cd "$t" 2>/dev/null && dc down -v ) ; rm -rf "$t" "$tmp"
  if (( rc == 0 && dur <= 120 )); then
    echo "$(date -u +%FT%TZ) $et bien $dur min respaldo $ts" >> "$LOGD/ensayos.log"
    "$OPS/alerta.sh" "ENSAYO $et: bien, $dur min (meta 2 h), respaldo $ts"
  else
    echo "$(date -u +%FT%TZ) $et FALLA $dur min respaldo $ts" >> "$LOGD/ensayos.log"
    if (( rc )); then motivo='la restauración no pasó verify-restore'
    else motivo="tardó $dur min, más que la meta de 2 h"; fi
    "$OPS/alerta.sh" "ENSAYO FALLA $et: $motivo"
    return 1
  fi
}

if [[ "${1:-}" == --todos ]]; then
  rc=0
  mapfile -t dirs < <(instalaciones) # arreglo: `docker compose exec` lee stdin
  for d in "${dirs[@]}"; do ensayo "$d" || rc=1; done
  exit "$rc"
fi
[[ -n "${1:-}" ]] || { echo "Uso: ensayo-remote.sh <cliente|staging> [AAAAMMDD] | --todos" >&2; exit 2; }
d="$(dir_de "$1")" || { echo "no hay instalación «$1» en $ROOTD ni en $CITAAGIL_EXTRA" >&2; exit 2; }
ensayo "$d" "${2:-}"
