#!/usr/bin/env bash
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado" ALERTA_ARCHIVO="$tmp/alertas.log" CITAAGIL_OPS="$OPS"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
cuenta() { [[ -f "$ALERTA_ARCHIVO" ]] && wc -l < "$ALERTA_ARCHIVO" | tr -d ' ' || echo 0; }

marcar app ok "FALLA x" "OK x";            [[ "$(cuenta)" == 0 ]]   # ok → ok: nada
marcar app falla "FALLA x" "OK x";         [[ "$(cuenta)" == 1 ]]   # ok → falla: avisa
marcar app falla "FALLA x" "OK x";         [[ "$(cuenta)" == 1 ]]   # sigue, menos de 2 h: nada
read -r _ desde _ < "$CITAAGIL_ESTADO/app"
echo "falla $desde $(( $(date +%s) - 7201 ))" > "$CITAAGIL_ESTADO/app"
marcar app falla "FALLA x" "OK x";         [[ "$(cuenta)" == 2 ]]   # 2 h después: recuerda
grep -q 'sigue desde' "$ALERTA_ARCHIVO"
marcar app ok "FALLA x" "OK x";            [[ "$(cuenta)" == 3 ]]   # se recupera: avisa OK
grep -q '\[Cita Ágil\] OK x' "$ALERTA_ARCHIVO"

[[ "$(printf 'd3\nd1\nd2\nd4\n' | sobrantes 2 | tr '\n' ' ')" == 'd1 d2 ' ]]
[[ -z "$(printf 'd1\n' | sobrantes 2)" ]]
