#!/usr/bin/env bash
# Actualiza UNA instalación a una versión, con ventana de mantenimiento. Se ejecuta DESDE TU MÁQUINA.
# Uso:
#   scripts/ops/upgrade.sh --host <alias> [--dir <ruta>] [--forzar] <cliente> <versión>
#   scripts/ops/upgrade.sh --host <alias> [--dir <ruta>] --seguir <cliente>
# La actualización corre en el servidor aunque se corte tu conexión; --seguir vuelve a mostrarla.
# Variables: CITAAGIL_REGISTRO=ghcr.io/parzival2103/citaagil
set -euo pipefail
HOST="" DIR="" FORZAR="" SEGUIR=0 ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) HOST="${2:?--host necesita el alias de ssh}"; shift 2 ;; --dir) DIR="${2:?--dir necesita una ruta}"; shift 2 ;;
    --forzar) FORZAR=--forzar; shift ;; --seguir) SEGUIR=1; shift ;;
    -h|--help) sed -n '2,7p' "$0"; exit 0 ;;
    -*) echo "opción desconocida: $1" >&2; exit 2 ;;
    *) ARGS+=("$1"); shift ;;
  esac
done
[[ -n "$HOST" && ${#ARGS[@]} -ge 1 ]] || { sed -n '2,7p' "$0" >&2; exit 2; }
CLIENTE="${ARGS[0]}"; DIR="${DIR:-/srv/citaagil/$CLIENTE}"
REG="${CITAAGIL_REGISTRO:-ghcr.io/parzival2103/citaagil}"
O=/opt/citaagil/ops/scripts/ops

# El código de salida refleja el RESULTADO de upgrade-remote.sh (0 actualizado · 3 sin cambios ·
# 4 falló y volvió · 5 falló tras reabrir · 6 no pudo volver o no pudo cerrar el mantenimiento);
# 1 si no hubo RESULTADO que leer.
resultado() { # texto de la última línea RESULTADO
  case "$1" in
    'RESULTADO: actualizado'*) return 0 ;;
    'RESULTADO: sin cambios'*) return 3 ;;
    'RESULTADO: no se pudo quitar MAINTENANCE'*) return 6 ;;
    'RESULTADO: falló'*'no se pudo volver'*) return 6 ;;
    'RESULTADO: falló después de reabrir'*) return 5 ;;
    'RESULTADO: falló'*'de vuelta en'*) return 4 ;;
    *) return 1 ;;
  esac
}

seguir() { # log
  # tail -F --pid corre en el servidor (GNU coreutils). Si el .pid falta o ya no es del upgrade
  # (bitácoras viejas), se muestra la bitácora completa en lugar de quedarse esperando un pid ajeno.
  # shellcheck disable=SC2029 # la ruta se expande aquí a propósito: es parte del comando remoto
  ssh "$HOST" "p=\$(cat '$1.pid' 2>/dev/null); if [ -n \"\$p\" ] && ps -p \"\$p\" -o args= 2>/dev/null | grep -q upgrade-remote.sh; then tail -n +1 -F '$1' --pid=\"\$p\"; else tail -n +1 '$1'; fi" || true
  local r
  # shellcheck disable=SC2029
  r="$(ssh "$HOST" "grep '^RESULTADO:' '$1' | tail -n 1" || true)"
  resultado "$r"
}

if (( SEGUIR )); then
  # shellcheck disable=SC2029
  LOG="$(ssh "$HOST" "ls -1t '$DIR'/upgrades/*.log 2>/dev/null | head -n 1" || true)"
  [[ -n "$LOG" ]] || { echo "no hay bitácoras en $HOST:$DIR/upgrades" >&2; exit 2; }
  seguir "$LOG"; exit $?
fi
VERSION="${ARGS[1]:?falta la versión}"
"$(dirname "$0")/subir-ops.sh" --host "$HOST"
LOG="$DIR/upgrades/$(date -u +%Y%m%dT%H%M%SZ)-$VERSION.log"
# shellcheck disable=SC2029 # cliente y versión se expanden aquí a propósito: van al comando remoto
ssh "$HOST" "mkdir -p '$DIR/upgrades' && { setsid nohup $O/upgrade-remote.sh '$DIR' '$REG:$VERSION' '$VERSION' $FORZAR > '$LOG' 2>&1 < /dev/null & echo \$! > '$LOG.pid'; }"
echo "bitácora: $HOST:$LOG"
seguir "$LOG"
