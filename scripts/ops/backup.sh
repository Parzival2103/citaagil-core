#!/usr/bin/env bash
# Uso: backup.sh <directorio_instalacion> <directorio_destino>
# Orden: primero dump (snapshot transaccional), después archivos (inmutables, solo se añaden).
set -euo pipefail
DIR="$1"; DEST="$2"; TS="$(date -u +%Y%m%dT%H%M%SZ)"
cd "$DIR"; mkdir -p "$DEST"
DEST_ABS="$(cd "$DEST" && pwd)"
set -a; source .env; set +a
docker compose --profile prod exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$DEST_ABS/db-$TS.dump"
docker compose --profile prod run --rm --no-deps -v "$DEST_ABS:/backup" web tar -czf "/backup/files-$TS.tgz" -C /app files
printf '%s\n' "$TS" > "$DEST_ABS/LATEST"
echo "respaldo $TS en $DEST_ABS"
