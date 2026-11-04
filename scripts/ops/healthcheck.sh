#!/usr/bin/env bash
# Vigilancia dentro del VPS (diseño V9 §3). Cron cada 5 min. A fondo cada 15 min o con --profundo.
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# Una sola corrida a la vez: si la anterior sigue alertando, esta no hace nada (sale 0 sin alertar).
mkdir -p "$CITAAGIL_ESTADO" || { echo "healthcheck: no se puede crear $CITAAGIL_ESTADO" >&2; exit 1; }
exec 9>"$CITAAGIL_ESTADO/.healthcheck.lock" || { echo "healthcheck: no se puede abrir el candado" >&2; exit 1; }
flock -n 9 || exit 0
# dc con tope de tiempo: un contenedor colgado no puede estirar la corrida de 5 min.
dcx() { timeout 120 docker compose --profile prod "$@"; }
PROFUNDO=0; [[ "${1:-}" == --profundo || $(( 10#$(date +%M) % 15 )) -lt 5 ]] && PROFUNDO=1
edad() { echo $(( $(date +%s) - $(stat -c %Y "$1" 2>/dev/null || echo 0) )); }

revisar() { # dir
  local dir="$1" n body age msj out
  n="$(basename "$dir")"; [[ "$dir" == "${CITAAGIL_EXTRA:-}" ]] && n="staging"
  cd "$dir" || return
  # Sin -f: un 503 por worker atrasado conserva el cuerpo y se distingue de una app que no contesta.
  body="$(curl -sS --max-time 10 "http://127.0.0.1:$(envget WEB_PORT)/api/health" 2>/dev/null || true)"
  if [[ "$body" != *'"db":"ok"'* ]]; then
    marcar "$n.app" falla "FALLA $n: la app no responde" "OK $n: la app responde otra vez"; return
  fi
  marcar "$n.app" ok "" "OK $n: la app responde otra vez"
  age="$(sed -n 's/.*"workerHeartbeatAgeSec":\([0-9]*\).*/\1/p' <<< "$body")"
  if [[ "$body" == *'"maintenance":true'* ]]; then
    msj="$(dcx exec -T web stat -c %Y /app/files/MAINTENANCE 2>/dev/null || date +%s)"
    if (( $(date +%s) - msj > 1800 )); then marcar "$n.mant" falla "FALLA $n: lleva más de 30 min en mantenimiento" "OK $n: salió de mantenimiento"
    else marcar "$n.mant" ok "" "OK $n: salió de mantenimiento"; fi
  else
    marcar "$n.mant" ok "" "OK $n: salió de mantenimiento"
    if [[ -z "$age" || "$age" -gt 300 ]]; then marcar "$n.worker" falla "FALLA $n: el worker no late desde hace más de 5 min" "OK $n: el worker late"
    else marcar "$n.worker" ok "" "OK $n: el worker late"; fi
  fi
  if (( $(df -P "$dir" | awk 'NR==2 {gsub("%","",$5); print 100-$5}') < 15 )); then marcar "$n.disco" falla "FALLA $n: menos de 15 % de disco libre" "OK $n: hay disco"
  else marcar "$n.disco" ok "" "OK $n: hay disco"; fi
  (( PROFUNDO )) || return
  # `pnpm` en la imagen es un shim sin shebang: con exec directo da ENOEXEC; sh -c lo interpreta.
  if out="$(dcx exec -T web sh -c 'pnpm -s cli check --json' 2>&1)"; then marcar "$n.check" ok "" "OK $n: sin pendientes de avisos ni documentos"
  else marcar "$n.check" falla "FALLA $n: $(sed -n 's/.*"problems":\[\(.*\)\].*/\1/p' <<< "$out" | tr -d '"')" "OK $n: sin pendientes de avisos ni documentos"; fi
  if [[ "$n" != staging ]]; then
    if (( $(edad backups/ULTIMO_LOCAL) > 93600 )); then marcar "$n.resp" falla "FALLA $n: el último respaldo local tiene más de 26 h" "OK $n: respaldo local al día"
    else marcar "$n.resp" ok "" "OK $n: respaldo local al día"; fi
    if (( $(edad backups/ULTIMA_SUBIDA) > 93600 )); then marcar "$n.subida" falla "FALLA $n: la última subida al hosting tiene más de 26 h" "OK $n: respaldo en el hosting al día"
    else marcar "$n.subida" ok "" "OK $n: respaldo en el hosting al día"; fi
  fi
}

for dir in "${CITAAGIL_ROOT:-/srv/citaagil}"/* "${CITAAGIL_EXTRA:-/docker/staging-citaagil}"; do
  [[ -f "$dir/.env" && "$(basename "$dir")" != _ensayo-* ]] || continue
  ( revisar "$dir" )
done
CONF="${ALERTA_CONF:-/etc/citaagil/alertas.env}"
if [[ -r "$CONF" ]]; then
  # shellcheck source=/dev/null
  . "$CONF"
  if [[ -n "${VIGIA_URL:-}" ]]; then
    curl -fsS --max-time 10 -o /dev/null "$VIGIA_URL?latido=${VIGIA_TOKEN:-}" || true
  fi
fi
