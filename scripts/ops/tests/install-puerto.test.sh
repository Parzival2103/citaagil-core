#!/usr/bin/env bash
# install.sh toma WEB_PORT del entorno; sin él, el :puerto de APP_URL (diseño V9 §6).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
# docker: `ps` devuelve un nombre que no es citaagil-*; lo demás no hace nada.
# shellcheck disable=SC2016 # el $* es del doble, no de esta prueba
printf '#!/bin/sh\ncase "$*" in *" ps "*) echo prueba-db-1 ;; esac\nexit 0\n' > "$tmp/bin/docker"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/curl"
# openssl no está en bash:5 (busybox)
printf '#!/bin/sh\necho 0123456789abcdef\n' > "$tmp/bin/openssl"
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH" PLAN=starter MAX_VENUES=1 MAX_USERS=3
WEB_PORT=3107 bash "$OPS/install.sh" "$tmp/c1" ghcr.io/x/citaagil:1.2.3 https://c1.ejemplo.com > /dev/null
grep -qx 'WEB_PORT=3107' "$tmp/c1/.env"
[[ -f "$tmp/c1/backups/INSTALADA" ]] || { echo "install.sh no escribió backups/INSTALADA" >&2; exit 1; }
# Sin WEB_PORT y con :puerto en la URL, se conserva lo de hoy.
bash "$OPS/install.sh" "$tmp/c2" ghcr.io/x/citaagil:1.2.3 http://127.0.0.1:3999 > /dev/null
grep -qx 'WEB_PORT=3999' "$tmp/c2/.env"
# WEB_PORT no numérico: se rechaza antes de crear nada.
if WEB_PORT=abc bash "$OPS/install.sh" "$tmp/c3" ghcr.io/x/citaagil:1.2.3 https://c3.ejemplo.com 2>/dev/null; then exit 1; fi
[[ ! -e "$tmp/c3" ]]
