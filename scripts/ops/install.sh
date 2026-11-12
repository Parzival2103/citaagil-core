#!/usr/bin/env bash
# Uso: install.sh <directorio_instalacion> <imagen:version> <app_url> [app_mode]
set -euo pipefail
# La instalación, su .env y sus respaldos, solo para root (revisión de seguridad A3).
umask 077
: "${PLAN:?Falta PLAN}"
: "${MAX_VENUES:?Falta MAX_VENUES}"
: "${MAX_USERS:?Falta MAX_USERS}"
# Puerto: WEB_PORT del entorno manda; si no, el :puerto de APP_URL; si no, el 3000 de la plantilla.
if [[ -n "${WEB_PORT:-}" && ! "$WEB_PORT" =~ ^[0-9]+$ ]]; then echo "WEB_PORT inválido: $WEB_PORT" >&2; exit 2; fi
DIR="$1"; IMAGE="$2"; APP_URL="$3"; MODE="${4:-production}"
REPO_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
mkdir -p "$DIR" && chmod 700 "$DIR"
mkdir -p "$DIR/backups" && chmod 700 "$DIR/backups"
# Hora de la alta: el healthcheck no exige respaldo en las primeras 26 h (parche 2026-11-08).
[[ -e "$DIR/backups/INSTALADA" ]] || touch "$DIR/backups/INSTALADA"
cp "$REPO_DIR/docker-compose.yml" "$DIR/docker-compose.yml"
if [[ ! -f "$DIR/.env" ]]; then
  PG_PASSWORD="$(openssl rand -hex 24)"; AUTH_SECRET="$(openssl rand -base64 48 | tr -d '\n')"
  sed -e "s|__VERSION__|${IMAGE##*:}|g" -e "s|__PG_PASSWORD__|$PG_PASSWORD|g" -e "s|__AUTH_SECRET__|$AUTH_SECRET|g" -e "s|__APP_URL__|$APP_URL|g" -e "s|__PLAN__|$PLAN|g" -e "s|__MAX_VENUES__|$MAX_VENUES|g" -e "s|__MAX_USERS__|$MAX_USERS|g" \
      "$REPO_DIR/scripts/ops/.env.template" > "$DIR/.env"
  sed -i.bak "s|^CITAAGIL_IMAGE=.*|CITAAGIL_IMAGE=$IMAGE|; s|^APP_MODE=.*|APP_MODE=$MODE|" "$DIR/.env" && rm -f "$DIR/.env.bak"
  PUERTO="${WEB_PORT:-}"
  [[ -z "$PUERTO" && "${APP_URL##*:}" =~ ^[0-9]+$ ]] && PUERTO="${APP_URL##*:}"
  if [[ -n "$PUERTO" ]]; then
    sed -i.bak "s|^WEB_PORT=.*|WEB_PORT=$PUERTO|" "$DIR/.env" && rm -f "$DIR/.env.bak"
  fi
  # El compose del repo fija name: citaagil (Postgres de desarrollo). Cada instalación usa su directorio.
  echo "COMPOSE_PROJECT_NAME=$(basename "$DIR")" >> "$DIR/.env"
  chmod 600 "$DIR/.env"
fi
cd "$DIR"
# --wait: hasta que el healthcheck diga sana. En un volumen nuevo, Postgres se inicializa y se
# reinicia; migrar antes falla con P1001. Si no sana (30 intentos de 5 s), sale con error.
docker compose --profile prod up -d --wait db
db_name="$(docker compose --profile prod ps -a --format '{{.Name}}' db)"
if [[ "$db_name" == citaagil-* ]]; then
  echo "BLOCKED: el proyecto Compose es citaagil; no se toca el Postgres de desarrollo" >&2
  docker compose --profile prod stop db
  exit 1
fi
docker compose --profile prod run --rm --no-deps web pnpm prisma migrate deploy
docker compose --profile prod up -d web worker
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$(grep -E '^WEB_PORT=' .env | cut -d= -f2)/api/health" >/dev/null 2>&1; then echo "instalación lista en $DIR"; exit 0; fi
  sleep 2
done
echo "health no respondió a tiempo" >&2; docker compose --profile prod logs --tail=50 web; exit 1
