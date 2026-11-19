#!/usr/bin/env bash
# Manda un mensaje de prueba al grupo de avisos de una instalación EN EL SERVIDOR (avisos-del-sistema §7): corre `cli whatsapp group-test` en el web en marcha. No toca el .env ni recrea contenedores.
# Uso: grupo-prueba-remote.sh <cliente>
# Salida: 0 aceptado por el proveedor · 1 rechazado o sin grupo configurado · 2 uso · 3 sin cambios (no existe u otra operación en curso)
# Última línea: RESULTADO: …
# El CLI no imprime tokens; por si acaso, cualquier token del .env se enmascara antes de la bitácora.
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"

log() { echo "[$(date -u +%H:%M:%S)] $*"; }
fin() { echo "RESULTADO: $1"; exit "$2"; }
invalido() { echo "$1" >&2; fin "sin cambios ($1)" 2; }

[[ $# -eq 1 ]] || { sed -n '3p' "$0" >&2; fin "sin cambios (uso)" 2; }
CLIENTE="$1"
# Un cliente pasa por validar_cliente; staging también tiene grupo (puerta de la entrega).
if [[ "$CLIENTE" != staging ]]; then m="$(validar_cliente "$CLIENTE")" || invalido "$m"; fi

DIR="$(dir_de "$CLIENTE")" || fin "sin cambios (no existe la instalación $CLIENTE)" 3
# Mismo candado que upgrade, backup, dominio y whatsapp: no se prueba a mitad de una recreación.
exec 9>"$DIR/.ops.lock"
flock -n 9 || fin "sin cambios (otra operación en curso en $CLIENTE)" 3
cd "$DIR" || fin "sin cambios (no se puede entrar a $DIR)" 3

log "prueba del grupo de avisos de $CLIENTE"
salida="$(cli_web whatsapp group-test 2>&1)"; rc=$?
for k in LEBYTEK_API_TOKEN GREENAPI_API_TOKEN; do
  t="$(envget "$k" || true)"; [[ -n "$t" ]] && salida="${salida//"$t"/••••}"
done
printf '%s\n' "$salida"
ultima="$(tail -n 1 <<< "$salida")"
case "$rc" in
  0) fin "aceptado: el mensaje de prueba salió al grupo" 0 ;;
  1) if [[ "$ultima" == 'Sin grupo configurado' ]]; then fin "sin grupo configurado" 1; fi
     fin "rechazado (${ultima:-sin detalle})" 1 ;;
  75) fin "sin cambios (otro comando del CLI ocupaba la instalación; vuelve a intentarlo)" 3 ;;
  *) fin "no se pudo enviar (código $rc)" 1 ;;
esac
