#!/usr/bin/env bash
# ci-cambios-ops.sh: ops-smoke solo corre si el cambio toca lo que prueba.
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
git init -q -b main . && git config user.email ci@test.local && git config user.name ci
commit() { mkdir -p "$(dirname "$1")"; echo "$RANDOM" >> "$1"; git add -A; git commit -qm "$1"; git rev-parse HEAD; }
dice() { bash "$OPS/ci-cambios-ops.sh" "$@"; }

base="$(commit README.md)"
pantalla="$(commit 'src/app/(app)/inicio/page.tsx')"
[[ "$(dice "$base" "$pantalla")" == ops=false ]]                     # solo pantallas: no
doc="$(commit docs/manual/vendedor.md)"
[[ "$(dice "$pantalla" "$doc")" == ops=false ]]                       # solo docs: no
for f in Dockerfile docker-compose.yml package.json pnpm-lock.yaml prisma/schema.prisma \
  prisma/migrations/1_x/migration.sql scripts/ops/upgrade-remote.sh scripts/docker/entrypoint.sh \
  src/cli/commands/seed.ts src/seed/base.ts src/modules/documents/render.ts \
  src/app/api/health/route.ts .github/workflows/ci.yml; do
  antes="$(git rev-parse HEAD)"; despues="$(commit "$f")"
  [[ "$(dice "$antes" "$despues")" == ops=true ]] || { echo "FALLA: $f debería pedir ops-smoke" >&2; exit 1; }
done
[[ "$(dice "$base" HEAD)" == ops=true ]]                              # varios commits: cuenta todos
[[ "$(dice '')" == ops=true ]]                                        # sin base: se prueba
[[ "$(dice 0000000000000000000000000000000000000000)" == ops=true ]]  # primer push de la rama
[[ "$(dice deadbeefdeadbeefdeadbeefdeadbeefdeadbeef)" == ops=true ]]  # base que no existe
