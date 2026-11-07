#!/usr/bin/env bash
# Respaldos y carpetas de instalación solo para root (revisión de seguridad A3).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
modo() { stat -c %a "$1"; }

# 1. Lo que crea un script que carga lib/comun.sh queda en 600 (archivo) y 700 (carpeta).
(
  umask 022
  # shellcheck source=scripts/ops/lib/comun.sh
  . "$OPS/lib/comun.sh"
  : > "$tmp/respaldo.dump"; mkdir "$tmp/diarios"
)
[[ "$(modo "$tmp/respaldo.dump")" == 600 ]]
[[ "$(modo "$tmp/diarios")" == 700 ]]

# 2. install.sh deja la instalación, su .env y backups/ solo para root.
mkdir -p "$tmp/bin"
# shellcheck disable=SC2016 # el $* es del doble, no de esta prueba
printf '#!/bin/sh\ncase "$*" in *" ps "*) echo prueba-db-1 ;; esac\nexit 0\n' > "$tmp/bin/docker"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/curl"
printf '#!/bin/sh\necho 0123456789abcdef\n' > "$tmp/bin/openssl"
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH" PLAN=starter MAX_VENUES=1 MAX_USERS=3
( umask 022; bash "$OPS/install.sh" "$tmp/c1" ghcr.io/x/citaagil:1.2.3 http://127.0.0.1:3107 > /dev/null )
[[ "$(modo "$tmp/c1")" == 700 ]]
[[ "$(modo "$tmp/c1/.env")" == 600 ]]
[[ "$(modo "$tmp/c1/backups")" == 700 ]]

# 3. Una instalación que ya existía en 755 queda en 700 al volver a instalar.
mkdir -p "$tmp/c2/backups"; chmod 755 "$tmp/c2" "$tmp/c2/backups"
( umask 022; bash "$OPS/install.sh" "$tmp/c2" ghcr.io/x/citaagil:1.2.3 http://127.0.0.1:3108 > /dev/null )
[[ "$(modo "$tmp/c2")" == 700 ]]
[[ "$(modo "$tmp/c2/backups")" == 700 ]]
