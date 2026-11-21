#!/usr/bin/env bash
# ci-cambios-app.sh: build, db y scripts solo corren si el cambio toca lo que prueban.
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
git init -q -b main . && git config user.email ci@test.local && git config user.name ci
commit() { mkdir -p "$(dirname "$1")"; echo "$RANDOM" >> "$1"; git add -A; git commit -qm "$1"; git rev-parse HEAD; }
dice() { bash "$OPS/ci-cambios-app.sh" "$@" | tr '\n' ' '; }
# Una línea por caso: app, db y scripts, en ese orden.
sin='app=false db=false scripts=false '

base="$(commit README.md)"
doc="$(commit docs/manual/vendedor.md)"
[[ "$(dice "$base" "$doc")" == "$sin" ]]                              # solo docs: nada
e2e="$(commit tests/e2e/v4b-documentos.spec.ts)"
[[ "$(dice "$doc" "$e2e")" == "$sin" ]]                               # solo E2E: nada
unit="$(commit tests/unit/algo.test.ts)"
[[ "$(dice "$e2e" "$unit")" == "$sin" ]]                              # solo pruebas unitarias: corren siempre en quality
bandeja="$(commit .claude/agents/clasificador.md)"
[[ "$(dice "$unit" "$bandeja")" == "$sin" ]]                          # solo configuración de agentes: nada

pantalla="$(commit 'src/app/(app)/inicio/page.tsx')"
[[ "$(dice "$bandeja" "$pantalla")" == 'app=true db=true scripts=false ' ]]   # una pantalla activa build y db
prueba_db="$(commit tests/db/algo.test.ts)"
[[ "$(dice "$pantalla" "$prueba_db")" == 'app=false db=true scripts=false ' ]]
ops="$(commit scripts/ops/upgrade-remote.sh)"
[[ "$(dice "$prueba_db" "$ops")" == 'app=false db=true scripts=true ' ]]
docker="$(commit Dockerfile)"
[[ "$(dice "$ops" "$docker")" == 'app=true db=false scripts=false ' ]]
for f in package.json pnpm-lock.yaml prisma/schema.prisma next.config.ts .github/workflows/ci.yml; do
  antes="$(git rev-parse HEAD)"; despues="$(commit "$f")"
  [[ "$(dice "$antes" "$despues")" == 'app=true db=true '* ]] || { echo "FALLA: $f debería pedir build y db" >&2; exit 1; }
done
[[ "$(dice "$base" HEAD)" == 'app=true db=true scripts=true ' ]]       # varios commits: cuenta todos
[[ "$(dice '')" == 'app=true db=true scripts=true ' ]]                 # sin base: se prueba todo
[[ "$(dice 0000000000000000000000000000000000000000)" == 'app=true db=true scripts=true ' ]]
[[ "$(dice deadbeefdeadbeefdeadbeefdeadbeefdeadbeef)" == 'app=true db=true scripts=true ' ]]
