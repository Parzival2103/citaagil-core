#!/usr/bin/env bash
# install.sh espera a que la base esté sana antes de migrar: en un volumen nuevo, Postgres se
# inicializa y se reinicia, y una migración temprana falla con P1001.
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
# docker: anota cada llamada; `ps` da un nombre que no es citaagil-*; `up … --wait db` sale con
# $DB_SANA (0 = sana).
# shellcheck disable=SC2016 # los $ son del doble, no de esta prueba
printf '#!/bin/sh\necho "$*" >> "$LLAMADAS"\ncase "$*" in *" ps "*) echo prueba-db-1 ;; *"up -d --wait db"*) exit "${DB_SANA:-0}" ;; esac\nexit 0\n' > "$tmp/bin/docker"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/curl"
printf '#!/bin/sh\necho 0123456789abcdef\n' > "$tmp/bin/openssl"
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH" PLAN=starter MAX_VENUES=1 MAX_USERS=3 LLAMADAS="$tmp/llamadas"

# Base sana: espera, y solo después migra.
WEB_PORT=3107 bash "$OPS/install.sh" "$tmp/c1" ghcr.io/x/citaagil:1.2.3 https://c1.ejemplo.com > /dev/null
espera="$(grep -n 'up -d --wait db' "$LLAMADAS" | cut -d: -f1 || true)"
migra="$(grep -n 'migrate deploy' "$LLAMADAS" | cut -d: -f1 || true)"
[[ -n "$espera" && -n "$migra" && "$espera" -lt "$migra" ]] ||
  { echo "FALLA: install.sh migra sin esperar a la base" >&2; cat "$LLAMADAS" >&2; exit 1; }

# Base que nunca queda sana: install.sh sale con error y no migra.
: > "$LLAMADAS"
if DB_SANA=1 WEB_PORT=3108 bash "$OPS/install.sh" "$tmp/c2" ghcr.io/x/citaagil:1.2.3 https://c2.ejemplo.com > /dev/null 2>&1; then
  echo "FALLA: install.sh siguió con la base sin sanar" >&2; exit 1
fi
if grep -q 'migrate deploy' "$LLAMADAS"; then
  echo "FALLA: install.sh migró con la base sin sanar" >&2; exit 1
fi
