#!/usr/bin/env bash
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado" ALERTA_ARCHIVO="$tmp/alertas.log" CITAAGIL_OPS="$OPS"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
cuenta() { [[ -f "$ALERTA_ARCHIVO" ]] && wc -l < "$ALERTA_ARCHIVO" | tr -d ' ' || echo 0; }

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

[[ "$(printf 'd3\nd1\nd2\nd4\n' | sobrantes 2 | tr '\n' ' ')" == 'd1 d2 ' ]]
[[ -z "$(printf 'd1\n' | sobrantes 2)" ]]
