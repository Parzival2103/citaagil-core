#!/usr/bin/env bash
# Uso: restore.sh <directorio_instalacion_vacia> <directorio_respaldo> [timestamp]
# Solo sobre una instalación recién creada con install.sh y sin uso. Para ensayo usar APP_MODE=rehearsal en install.sh.
set -euo pipefail
DIR="$1"; SRC="$2"; TS="${3:-$(cat "$SRC/LATEST")}"
cd "$DIR"; set -a; # shellcheck source=/dev/null
source .env; set +a
docker compose --profile prod stop web worker
docker compose --profile prod exec -T db psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS ${POSTGRES_DB}_restore" -c "CREATE DATABASE ${POSTGRES_DB}_restore OWNER $POSTGRES_USER"
docker compose --profile prod exec -T db pg_restore -U "$POSTGRES_USER" -d "${POSTGRES_DB}_restore" --no-owner --exit-on-error < "$SRC/db-$TS.dump"
docker compose --profile prod exec -T db psql -U "$POSTGRES_USER" -d postgres \
  -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$POSTGRES_DB' AND pid <> pg_backend_pid()" \
  -c "DROP DATABASE $POSTGRES_DB" -c "ALTER DATABASE ${POSTGRES_DB}_restore RENAME TO $POSTGRES_DB"
docker compose --profile prod run --rm --no-deps -v "$(cd "$SRC" && pwd):/backup:ro" web sh -c "rm -rf /app/files/* && tar -xzf /backup/files-$TS.tgz -C /app"
docker compose --profile prod run --rm --no-deps web pnpm prisma migrate deploy
docker compose --profile prod up -d web worker
docker compose --profile prod run --rm --no-deps web pnpm cli verify-restore
echo "restauración $TS verificada en $DIR"
