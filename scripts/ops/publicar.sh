#!/usr/bin/env bash
# Publica el trabajo actual: commit, push, pull request y merge a main.
# No despliega. Después corre scripts/ops/deploy-staging.sh --yes HEAD
#
# Uso:
#   scripts/ops/publicar.sh --yes --branch cursor/nombre --message "feat(scope): …"
#
#   --yes        Obligatorio. Sin él no hace nada.
#   --branch     Rama a publicar. Obligatoria si estás en main. Debe empezar por cursor/.
#   --message    Mensaje del commit y título del pull request. Obligatorio si hay cambios.
#   --body       Archivo con el cuerpo del pull request. Si falta, se usa el mensaje.
#
# Qué hace:
#   1. Si estás en main, crea --branch.
#   2. Agrega los cambios, excepto .env y otros secretos.
#   3. Commit, si hay algo que guardar.
#   4. git push -u origin HEAD
#   5. Abre el pull request si no existe.
#   6. Lo fusiona en main.
#   7. Deja el repo en main, actualizado.
set -euo pipefail

YES=0
BRANCH=""
MESSAGE=""
BODY_FILE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --yes) YES=1; shift ;;
    --branch) BRANCH="${2:-}"; shift 2 ;;
    --message) MESSAGE="${2:-}"; shift 2 ;;
    --body) BODY_FILE="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,22p' "$0"; exit 0 ;;
    *) echo "opción desconocida: $1" >&2; exit 2 ;;
  esac
done

if [[ "$YES" != 1 ]]; then
  echo "falta --yes" >&2
  exit 2
fi

root=$(git rev-parse --show-toplevel)
cd "$root"

if git status --porcelain | grep -E '(^|/)(\.env($|\.)|.*\.(pem|key)$)' >/dev/null; then
  echo "hay un secreto en los cambios (.env, .pem o .key). No se publica." >&2
  exit 1
fi

current=$(git branch --show-current)
if [[ "$current" == "main" || "$current" == "master" ]]; then
  if [[ -z "$BRANCH" ]]; then
    echo "estás en $current: hace falta --branch cursor/…" >&2
    exit 2
  fi
  git checkout -b "$BRANCH"
else
  BRANCH="${BRANCH:-$current}"
fi

if [[ "$BRANCH" != cursor/* ]]; then
  echo "la rama debe empezar por cursor/: $BRANCH" >&2
  exit 2
fi

git add -A
git reset -q -- .env .env.* 2>/dev/null || true

if ! git diff --cached --quiet; then
  if [[ -z "$MESSAGE" ]]; then
    echo "hay cambios y falta --message" >&2
    exit 2
  fi
  git commit -m "$MESSAGE"
elif [[ -z "$MESSAGE" ]]; then
  MESSAGE=$(git log -1 --pretty=%s)
fi

git push -u origin HEAD

if [[ -n "$BODY_FILE" ]]; then
  body=$(cat "$BODY_FILE")
else
  body="$MESSAGE"
fi

if ! gh pr view --json url -q .url >/dev/null 2>&1; then
  gh pr create --base main --title "$MESSAGE" --body "$body"
fi

gh pr merge --merge
git checkout main
git pull origin main
echo "main está en $(git rev-parse --short HEAD)"
