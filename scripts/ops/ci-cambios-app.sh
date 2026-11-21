#!/usr/bin/env bash
# Dice qué partes de la CI aplican a un cambio: imprime tres líneas en formato $GITHUB_OUTPUT.
#   app=true|false      ¿toca lo que `build` compila? (código, esquema, dependencias, configuración)
#   db=true|false       ¿toca lo que prueban las pruebas de base de datos? (código, esquema, scripts, helpers)
#   scripts=true|false  ¿toca scripts o workflows? (shellcheck, pruebas de ops e importación, vigía)
# Uso: ci-cambios-app.sh <sha-base> [sha-cabeza]
# Sin base válida (ejecución manual, primer push de la rama, historia reescrita) contesta todo «true»:
# ante la duda, se prueba. Un cambio solo de documentos, de pruebas E2E o de archivos que ninguna de
# estas listas nombra no activa nada de esto (lint, tipos, formato y pruebas unitarias corren siempre).
set -euo pipefail
BASE="${1:-}" HEAD_REF="${2:-HEAD}"
# build: lo que entra en la aplicación o en la imagen.
APP='^(src/|public/|prisma/|patches/|package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|\.nvmrc|next\.config\.ts|prisma\.config\.ts|tsconfig[^/]*\.json|postcss\.config\.[a-z]+|components\.json|Dockerfile|\.dockerignore|\.github/workflows/ci\.yml)'
# db: lo que las pruebas de base de datos ejecutan. Doce de ellas importan pantallas (`src/app`,
# `src/components`), así que un cambio de pantallas también las activa.
DB='^(src/|prisma/|patches/|scripts/|tests/db/|tests/helpers/|vitest\.[a-z.]+|package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|\.nvmrc|prisma\.config\.ts|next\.config\.ts|\.github/workflows/ci\.yml)'
SCRIPTS='^(scripts/|\.github/workflows/ci\.yml)'
if [[ -z "$BASE" || "$BASE" =~ ^0+$ ]] || ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  printf 'app=true\ndb=true\nscripts=true\n'; exit 0
fi
files="$(git diff --name-only "$BASE" "$HEAD_REF")"
flag() { if grep -qE "$1" <<< "$files"; then echo true; else echo false; fi }
printf 'app=%s\ndb=%s\nscripts=%s\n' "$(flag "$APP")" "$(flag "$DB")" "$(flag "$SCRIPTS")"
