#!/usr/bin/env bash
# Da de alta una instalación nueva con su dominio, en un solo paso. Se ejecuta DESDE TU MÁQUINA.
# Uso:
#   scripts/ops/alta-cliente.sh --host <alias> --version <X.Y.Z|main-sha7> --plan <starter|plus|max> [--salones <n>] \
#     --propietario <correo> --nombre '<nombre>' [--alias <dominio>]... [--dry-run] [--forzar-ram] [--sin-subir] <cliente> <dominio>
#   scripts/ops/alta-cliente.sh --host <alias> --enlace <cliente> <correo>
# Si algo falla, vuelve a correr el mismo comando: cada paso revisa si ya está hecho.
# Antes sube los scripts al VPS (subir-ops.sh), solo desde main sin cambios e igual a origin/main (si no, sale 2).
# --dry-run y --sin-subir usan los scripts que ya están en el servidor.
# Variables: CITAAGIL_REGISTRO=ghcr.io/parzival2103/citaagil
set -euo pipefail
HOST="" VERSION="" PLAN="" SALONES="-" CORREO="" NOMBRE="" ENLACE=0 DRY=0 SUBIR=1 REMOTO=() ARGS=()
uso() { sed -n '2,10p' "$0" >&2; exit 2; }
while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) HOST="${2:?}"; shift 2 ;; --version) VERSION="${2:?}"; shift 2 ;;
    --plan) PLAN="${2:?}"; shift 2 ;; --salones) SALONES="${2:?}"; shift 2 ;;
    --propietario) CORREO="${2:?}"; shift 2 ;; --nombre) NOMBRE="${2:?}"; shift 2 ;;
    --alias) REMOTO+=(--alias "${2:?}"); shift 2 ;;
    --dry-run) DRY=1; REMOTO+=("$1"); shift ;; --forzar-ram) REMOTO+=("$1"); shift ;;
    --enlace) ENLACE=1; shift ;; --sin-subir) SUBIR=0; shift ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    -*) echo "opción desconocida: $1" >&2; exit 2 ;;
    *) ARGS+=("$1"); shift ;;
  esac
done
O=/opt/citaagil/ops/scripts/ops
OPERADOR="$(id -un)"
# Cada argumento va citado con %q: nombres con espacios o acentos llegan intactos al bash remoto.
# shellcheck disable=SC2029 # se expande aquí a propósito: %q ya citó cada argumento
remoto() { ssh "$HOST" "$(printf '%q ' "$@")"; }
if (( ENLACE )); then
  [[ -n "$HOST" && ${#ARGS[@]} -eq 2 ]] || uso
  remoto "$O/enlace-propietario.sh" "${ARGS[0]}" "${ARGS[1]}" "$OPERADOR"; exit $?
fi
[[ -n "$HOST" && -n "$VERSION" && -n "$PLAN" && -n "$CORREO" && -n "$NOMBRE" && ${#ARGS[@]} -eq 2 ]] || uso
[[ "$VERSION" =~ ^([0-9]+\.[0-9]+\.[0-9]+|main-[0-9a-f]{7})$ ]] || { echo "versión inválida: $VERSION" >&2; exit 2; }
CLIENTE="${ARGS[0]}" DOMINIO="${ARGS[1]}" REG="${CITAAGIL_REGISTRO:-ghcr.io/parzival2103/citaagil}"
# Una simulación no cambia el servidor, ni sus scripts ni su cron.
if (( DRY )); then echo "Simulación con los scripts que ya están en el servidor (no se suben)."
elif (( ! SUBIR )); then echo "--sin-subir: se usan los scripts que ya están en el servidor."
else
  # shellcheck source=scripts/ops/lib/subida.sh
  source "$(dirname "$0")/lib/subida.sh"
  m="$(subida_permitida "$(cd "$(dirname "$0")/../.." && pwd)")" ||
    { echo "no se suben los scripts al servidor: $m. Usa --sin-subir para correr con los que ya tiene." >&2; exit 2; }
  "$(dirname "$0")/subir-ops.sh" --host "$HOST"
fi
rc=0
remoto "$O/alta-remote.sh" --operador "$OPERADOR" ${REMOTO[@]+"${REMOTO[@]}"} \
  "$CLIENTE" "$DOMINIO" "$REG:$VERSION" "$PLAN" "$SALONES" "$CORREO" "$NOMBRE" || rc=$?
(( rc == 0 && ! DRY )) || exit "$rc"
# Desde fuera: DNS público, certificado y proxy de verdad.
body="$(curl -sS --max-time 15 "https://$DOMINIO/api/health" || true)"
[[ "$body" == *"\"version\":\"$VERSION\""* && "$body" == *'"db":"ok"'* ]] ||
  { echo "https://$DOMINIO/api/health no responde bien desde aquí: ${body:-sin respuesta}" >&2; exit 4; }
"$(dirname "$0")/versiones.sh" --host "$HOST"
echo
echo "Enlace para que el Propietario elija su contraseña (sirve una vez, vence en 30 min):"
remoto "$O/enlace-propietario.sh" "$CLIENTE" "$CORREO" "$OPERADOR"
echo "Otro enlace después: scripts/ops/alta-cliente.sh --host $HOST --enlace $CLIENTE $CORREO"
