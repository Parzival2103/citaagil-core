#!/usr/bin/env bash
# Dice si los archivos cambiados desde BASE tocan lo que ops-smoke prueba. Imprime «ops=true» u
# «ops=false» (formato de $GITHUB_OUTPUT). Uso: ci-cambios-ops.sh <sha-base> [sha-cabeza]
# Sin base válida (primer push de la rama, historia reescrita) contesta «ops=true»: ante la duda,
# se prueba.
set -euo pipefail
BASE="${1:-}" HEAD_REF="${2:-HEAD}"
# Lo que entra en la imagen o la arranca, los scripts del servidor, el esquema y migraciones, y el
# código que ci-smoke ejecuta dentro del contenedor (CLI, semilla, documentos y salud).
PATRON='^(Dockerfile|\.dockerignore|docker-compose\.yml|package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|\.nvmrc|next\.config\.ts|prisma\.config\.ts|patches/|prisma/|scripts/ops/|scripts/docker/|src/cli/|src/seed/|src/modules/documents/|src/usecases/render-document\.ts|src/app/api/health/|\.github/workflows/ci\.yml)'
if [[ -z "$BASE" || "$BASE" =~ ^0+$ ]] || ! git cat-file -e "$BASE^{commit}" 2>/dev/null; then
  echo "ops=true"; exit 0
fi
if git diff --name-only "$BASE" "$HEAD_REF" | grep -qE "$PATRON"; then echo "ops=true"; else echo "ops=false"; fi
