#!/usr/bin/env bash
# Cambia el dominio canónico de una instalación o le agrega un alias con 301. Se ejecuta DESDE TU MÁQUINA.
# Uso: scripts/ops/dominio-cliente.sh --host <alias> [--alias] [--sin-subir] <cliente> <dominio>
#   Sin --alias, <dominio> pasa a ser el canónico: web y worker se recrean (unos segundos sin servicio),
#   todos vuelven a iniciar sesión una vez y el dominio anterior queda como alias que redirige al nuevo.
#   Antes sube los scripts al VPS, solo desde main sin cambios e igual a origin/main; --sin-subir no los sube.
# Salida: la de dominio-remote.sh (0 listo · 2 uso · 3 sin cambios · 4 falló a medias · 5 volvió al .env anterior)
set -euo pipefail
HOST="" ALIAS=0 SUBIR=1 ARGS=()
uso() { sed -n '2,7p' "$0" >&2; exit 2; }
while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) HOST="${2:?--host necesita el alias de ssh}"; shift 2 ;;
    --alias) ALIAS=1; shift ;;
    --sin-subir) SUBIR=0; shift ;;
    -h|--help) sed -n '2,7p' "$0"; exit 0 ;;
    -*) echo "opción desconocida: $1" >&2; exit 2 ;;
    *) ARGS+=("$1"); shift ;;
  esac
done
[[ -n "$HOST" && ${#ARGS[@]} -eq 2 ]] || uso
CLIENTE="${ARGS[0]}" DOMINIO="${ARGS[1]}"
O=/opt/citaagil/ops/scripts/ops
OPERADOR="$(id -un)"
# Cada argumento va citado con %q: llega intacto al bash remoto.
# shellcheck disable=SC2029 # se expande aquí a propósito: %q ya citó cada argumento
remoto() { ssh "$HOST" "$(printf '%q ' "$@")"; }
OPC=()
if (( ALIAS )); then OPC=(--alias); fi
if (( SUBIR )); then
  # shellcheck source=scripts/ops/lib/subida.sh
  source "$(dirname "$0")/lib/subida.sh"
  m="$(subida_permitida "$(cd "$(dirname "$0")/../.." && pwd)")" ||
    { echo "no se suben los scripts al servidor: $m. Usa --sin-subir para correr con los que ya tiene." >&2; exit 2; }
  "$(dirname "$0")/subir-ops.sh" --host "$HOST"
else
  echo "--sin-subir: se usan los scripts que ya están en el servidor."
fi
rc=0
remoto "$O/dominio-remote.sh" --operador "$OPERADOR" ${OPC[@]+"${OPC[@]}"} "$CLIENTE" "$DOMINIO" || rc=$?
(( rc == 0 )) || exit "$rc"
if (( ! ALIAS )); then
  # Desde fuera: DNS público, certificado y proxy de verdad.
  body="$(curl -sS --max-time 15 "https://$DOMINIO/api/health" || true)"
  [[ "$body" == *'"db":"ok"'* ]] ||
    { echo "https://$DOMINIO/api/health no responde bien desde aquí: ${body:-sin respuesta}" >&2; exit 4; }
fi
"$(dirname "$0")/versiones.sh" --host "$HOST"
if (( ! ALIAS )); then
  echo
  echo "Todos vuelven a iniciar sesión una vez; quien instaló la app en el teléfono debe reinstalarla desde el dominio nuevo."
fi
