#!/usr/bin/env bash
# Publica una versión de Cita Ágil. Se ejecuta DESDE TU MÁQUINA.
# Uso: scripts/ops/release.sh X.Y.Z
# Crea la etiqueta vX.Y.Z y la sube; GitHub Actions (imagen.yml) construye ghcr.io/parzival2103/citaagil:X.Y.Z.
set -euo pipefail
NEXT="${1:?Uso: release.sh X.Y.Z}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$ROOT"
[[ "$(git branch --show-current)" == main ]] || { echo "tienes que estar en main" >&2; exit 2; }
[[ -z "$(git status --porcelain)" ]] || { echo "hay cambios sin commit" >&2; exit 2; }
git fetch -q origin main --tags
[[ "$(git rev-parse HEAD)" == "$(git rev-parse origin/main)" ]] || { echo "main no está al día con origin/main" >&2; exit 2; }
git rev-parse -q --verify "refs/tags/v$NEXT" >/dev/null && { echo "la etiqueta v$NEXT ya existe" >&2; exit 2; }
# Solo las etiquetas de versión (vX.Y.Z) cuentan como anterior: hay etiquetas viejas que no son semver (p. ej. v0.0.0-v0).
PREV_TAG="$(git tag -l 'v*' --sort=-v:refname | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | head -n 1 || true)"
if [[ -n "$PREV_TAG" ]]; then
  PREV="${PREV_TAG#v}"
  MIG=no; [[ -n "$(git diff --name-only --diff-filter=A "$PREV_TAG"..HEAD -- prisma/migrations)" ]] && MIG=si
  ENVN=no; git diff "$PREV_TAG"..HEAD -- scripts/ops/.env.template | grep -Eq '^\+[A-Z_]+=(__[A-Z_]+__)?$' && ENVN=si
else
  PREV=ninguna; MIG=no; ENVN=no
fi
node scripts/ops/semver-rule.mjs --prev "$PREV" --next "$NEXT" --migracion "$MIG" --env-nueva "$ENVN" --changelog CHANGELOG.md
git tag -a "v$NEXT" -m "Cita Ágil $NEXT"
git push origin "v$NEXT"
echo "v$NEXT publicada. La imagen ghcr.io/parzival2103/citaagil:$NEXT aparece cuando termine el workflow «imagen»."
