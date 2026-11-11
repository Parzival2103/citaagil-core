#!/usr/bin/env bash
# La lista única de instalaciones (lib/comun.sh): clientes y staging, sin ensayos ni carpetas a medias.
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/srv/c1" "$tmp/srv/c2" "$tmp/srv/_ensayo-c1" "$tmp/docker/staging-citaagil"
touch "$tmp/srv/c1/.env" "$tmp/srv/_ensayo-c1/.env" "$tmp/docker/staging-citaagil/.env"   # c2 sin .env
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/docker/staging-citaagil" CITAAGIL_OPS="$OPS"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"

[[ "$(instalaciones | tr '\n' ' ')" == "$tmp/srv/c1 $tmp/docker/staging-citaagil " ]]
[[ "$(etiqueta "$tmp/srv/c1")" == c1 ]]
[[ "$(etiqueta "$tmp/docker/staging-citaagil")" == staging ]]
[[ "$(dir_de c1)" == "$tmp/srv/c1" ]]
[[ "$(dir_de staging)" == "$tmp/docker/staging-citaagil" ]]
[[ "$(dir_de staging-citaagil)" == "$tmp/docker/staging-citaagil" ]]
# `! cmd` no detiene `set -e`: la negación se comprueba con if.
if dir_de c2 >/dev/null; then echo "c2 no tiene .env" >&2; exit 1; fi
if dir_de _ensayo-c1 >/dev/null; then echo "_ensayo-* no es instalación" >&2; exit 1; fi

# Una instalación dada de baja (.baja) sale de la lista; su .env se queda (el compose lo usa).
mkdir -p "$tmp/srv/prueba"; touch "$tmp/srv/prueba/.env"
[[ "$(instalaciones | tr '\n' ' ')" == "$tmp/srv/c1 $tmp/srv/prueba $tmp/docker/staging-citaagil " ]]
touch "$tmp/srv/prueba/.baja"
[[ "$(instalaciones | tr '\n' ' ')" == "$tmp/srv/c1 $tmp/docker/staging-citaagil " ]]
if dir_de prueba >/dev/null; then echo "prueba está de baja" >&2; exit 1; fi
[[ -f "$tmp/srv/prueba/.env" ]]

# Sin clientes (VPS recién preparado): solo staging, y la función no falla con `set -e`.
rm -rf "$tmp/srv"/*
[[ "$(instalaciones)" == "$tmp/docker/staging-citaagil" ]]
# Sin staging (CI): lista vacía, sin error.
CITAAGIL_EXTRA=/nonexistent
[[ -z "$(instalaciones)" ]]
