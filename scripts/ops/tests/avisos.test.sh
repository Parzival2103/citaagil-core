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
