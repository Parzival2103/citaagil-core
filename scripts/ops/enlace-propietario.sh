#!/usr/bin/env bash
# Enlace de un solo uso (30 min) para que el Propietario elija su contraseña. Corre EN EL SERVIDOR.
# Uso: enlace-propietario.sh <cliente> <correo> [operador]
# El enlace sale solo por la salida estándar: no va a bitácoras ni a alertas.
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
[[ $# -ge 2 ]] || { sed -n '3p' "$0" >&2; exit 2; }
DIR="$(dir_de "$1")" || { echo "no existe la instalación $1" >&2; exit 2; }
cd "$DIR"
# `pnpm` en la imagen es un shim sin shebang: va dentro de sh -c (ver healthcheck.sh).
# shellcheck disable=SC2016 # $1 y $2 los expande el sh del contenedor
dc exec -T web sh -c 'pnpm -s cli reset-access --email "$1" --operator "$2"' _ "$2" "${3:-operador}"
