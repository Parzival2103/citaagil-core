#!/usr/bin/env bash
# Sube el contenido de la página pública y lo carga, o la apaga (diseño §6). Corre EN LA MAC.
# Uso: landing.sh <instalacion> <carpeta> (--dry-run|--apply|--unpublish) --operator <nombre> [--host <ssh>]
set -euo pipefail
[[ $# -ge 3 ]] || { sed -n '3p' "$0" >&2; exit 2; }
INST="$1"; DIR="$2"; MODO="$3"; shift 3
HOST=lebytek-vps; OPERADOR=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --operator) [[ $# -ge 2 ]] || { echo "falta el valor de --operator" >&2; exit 2; }; OPERADOR="$2"; shift 2 ;;
    --host) [[ $# -ge 2 ]] || { echo "falta el valor de --host" >&2; exit 2; }; HOST="$2"; shift 2 ;;
    *) echo "opción desconocida $1" >&2; exit 2 ;;
  esac
done
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
[[ -n "$OPERADOR" ]] || { echo "falta --operator" >&2; exit 2; }
case "$MODO" in
  --unpublish)
    # shellcheck disable=SC2029 # se expande aquí a propósito: %q ya citó al operador
    exec ssh "$HOST" "bash /opt/citaagil/ops/scripts/ops/landing-remote.sh $INST - unpublish $(printf %q "$OPERADOR")" ;;
  --dry-run|--apply) ;;
  *) echo "modo: --dry-run, --apply o --unpublish" >&2; exit 2 ;;
esac
[[ -f "$DIR/contenido.json" ]] || { echo "falta $DIR/contenido.json" >&2; exit 2; }
CORRIDA="$(date -u +%Y%m%dT%H%M%SZ)"
REMOTO="/root/landing/$INST/$CORRIDA"
# Si la subida o la conexión fallan antes de que landing-remote.sh ponga su propio `trap`, las fotos y
# el contenido quedarían en el VPS: se borran desde aquí. Si el paso remoto terminó, su `trap` ya lo hizo.
TERMINO=0
# shellcheck disable=SC2317,SC2329 # la llama el trap EXIT
limpiar_remoto() {
  [[ $TERMINO == 1 ]] && return 0
  # shellcheck disable=SC2029 # la ruta se expande aquí a propósito: %q ya la citó
  ssh "$HOST" "rm -rf $(printf %q "$REMOTO")" || echo "no se pudo borrar $REMOTO en $HOST; bórrala a mano" >&2
}
trap limpiar_remoto EXIT
# shellcheck disable=SC2029 # instalación y corrida (ya validadas) se expanden aquí a propósito
ssh "$HOST" "install -d -m 700 /root/landing /root/landing/$INST $REMOTO"
# COPYFILE_DISABLE y --no-xattrs: sin ellos, bsdtar (macOS) mete archivos `._*` y atributos extendidos.
# shellcheck disable=SC2029 # la ruta se expande aquí a propósito
COPYFILE_DISABLE=1 tar -C "$DIR" --no-xattrs -czf - . | ssh "$HOST" "tar -xzf - -C $REMOTO"
set +e
# shellcheck disable=SC2029 # se expande aquí a propósito: %q ya citó al operador
ssh "$HOST" "bash /opt/citaagil/ops/scripts/ops/landing-remote.sh $INST $CORRIDA ${MODO#--} $(printf %q "$OPERADOR")"
codigo=$?
set -e
# 255 es una falla de ssh (no se sabe si el script remoto llegó a correr): entonces se intenta borrar.
[[ $codigo -eq 255 ]] || TERMINO=1
exit "$codigo"
