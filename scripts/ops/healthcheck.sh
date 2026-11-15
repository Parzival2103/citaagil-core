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
revisar() { # dir
  local dir="$1" n q body age msj out
  n="$(etiqueta "$dir")"; q="$(quien "$dir")"
  cd "$dir" || return
  # Sin -f: un 503 por worker atrasado conserva el cuerpo y se distingue de una app que no contesta.
  body="$(curl -sS --max-time 10 "http://127.0.0.1:$(envget WEB_PORT)/api/health" 2>/dev/null || true)"
  # Solo avisos de falla, con la instalación en la cabecera; la recuperación va al resumen (parche 2026-11-08).
  if [[ "$body" != *'"db":"ok"'* ]]; then
    marcar "$n.app" falla "FALLA: la app no responde" "$q"; return
  fi
  marcar "$n.app" ok
  age="$(sed -n 's/.*"workerHeartbeatAgeSec":\([0-9]*\).*/\1/p' <<< "$body")"
  if [[ "$body" == *'"maintenance":true'* ]]; then
    msj="$(dcx exec -T web stat -c %Y /app/files/MAINTENANCE 2>/dev/null || date +%s)"
    if (( $(date +%s) - msj > 1800 )); then marcar "$n.mant" falla "FALLA: lleva más de 30 min en mantenimiento" "$q"
    else marcar "$n.mant" ok; fi
  else
    marcar "$n.mant" ok
    if [[ -z "$age" || "$age" -gt 300 ]]; then marcar "$n.worker" falla "FALLA: el worker no late desde hace más de 5 min" "$q"
    else marcar "$n.worker" ok; fi
  fi
  if (( $(df -P "$dir" | awk 'NR==2 {gsub("%","",$5); print 100-$5}') < 15 )); then marcar "$n.disco" falla "FALLA: menos de 15 % de disco libre" "$q"
  else marcar "$n.disco" ok; fi
  (( PROFUNDO )) || return
  # CLI con node directo y de uno en uno por instalación (candado de `cli_web`, compartido con la consola);
  # mismo tope de 120 s que `dcx`.
  if out="$(CLI_TOPE=120 cli_web check --json 2>&1)"; then marcar "$n.check" ok
  else marcar "$n.check" falla "FALLA: $(sed -n 's/.*"problems":\[\(.*\)\].*/\1/p' <<< "$out" | tr -d '"')" "$q"; fi
  # Respaldos con gracia de 26 h para una instalación nueva (backups/INSTALADA).
  if respaldo_vencido "$dir" ULTIMO_LOCAL; then marcar "$n.resp" falla "FALLA: el último respaldo local tiene más de 26 h" "$q"
  else marcar "$n.resp" ok; fi
  if respaldo_vencido "$dir" ULTIMA_SUBIDA; then marcar "$n.subida" falla "FALLA: la última subida al hosting tiene más de 26 h" "$q"
  else marcar "$n.subida" ok; fi
}

# A un arreglo antes de recorrer: `docker compose exec` lee stdin y se comería la lista de un `while read`.
mapfile -t dirs < <(instalaciones)
for dir in "${dirs[@]}"; do ( revisar "$dir" ); done
CONF="${ALERTA_CONF:-/etc/citaagil/alertas.env}"
if [[ -r "$CONF" ]]; then
  # shellcheck source=/dev/null
  . "$CONF"
  if [[ -n "${VIGIA_URL:-}" ]]; then
    # El latido lleva las fallas abiertas y las recuperaciones de 24 h para el resumen del vigía.
    curl -fsS --max-time 10 -o /dev/null "$VIGIA_URL?latido=${VIGIA_TOKEN:-}&$(latido_params)" || true
  fi
fi
