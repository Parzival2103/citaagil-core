#!/usr/bin/env bash
# Uso: restore.sh <directorio_instalacion_vacia> <directorio_respaldo> [timestamp] [--expect-migration X]
# Solo sobre una instalación recién creada con install.sh y sin uso. Para ensayo usar APP_MODE=rehearsal en install.sh.
# El respaldo es db-<TS>.dump y files-<TS>.tgz, o la carpeta <origen>/archivos/ del espejo del hosting.
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/db-restore.sh
source "$OPS/lib/db-restore.sh"

DIR=""; SRC=""; TS=""; EXPECT=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --expect-migration) EXPECT="${2:?--expect-migration necesita un valor}"; shift 2 ;;
    --expect-migration=*) EXPECT="${1#*=}"; shift ;;
    -*) echo "Uso: restore.sh <dir> <origen> [TS] [--expect-migration X]" >&2; exit 2 ;;
    *)
      if [[ -z "$DIR" ]]; then DIR="$1"
      elif [[ -z "$SRC" ]]; then SRC="$1"
      elif [[ -z "$TS" ]]; then TS="$1"
      else echo "Uso: restore.sh <dir> <origen> [TS] [--expect-migration X]" >&2; exit 2; fi
      shift ;;
  esac
done
[[ -n "$DIR" && -n "$SRC" ]] || { echo "Uso: restore.sh <dir> <origen> [TS] [--expect-migration X]" >&2; exit 2; }
[[ -d "$SRC" ]] || { echo "no existe el directorio de respaldo $SRC" >&2; exit 1; }
cd "$DIR"; set -a; # shellcheck source=/dev/null
. ./.env; set +a

if [[ -z "$TS" ]]; then
  # Sin [TS]: el db-*.dump más nuevo del origen (ordenado por nombre). Los marcadores ULTIMO_LOCAL no llevan fecha.
  dump="$(find "$SRC" -maxdepth 1 -type f -name 'db-*.dump' | sort | tail -n 1)"
  [[ -n "$dump" ]] || { echo "no hay db-*.dump en $SRC" >&2; exit 1; }
  TS="$(basename "$dump")"; TS="${TS#db-}"; TS="${TS%.dump}"
fi
DUMP="$SRC/db-$TS.dump"
[[ -r "$DUMP" ]] || { echo "no existe el respaldo $DUMP" >&2; exit 1; }
if [[ -f "$SRC/files-$TS.tgz" ]]; then ARCHIVOS=tgz
elif [[ -d "$SRC/archivos" ]]; then ARCHIVOS=carpeta
else echo "no hay files-$TS.tgz ni $SRC/archivos" >&2; exit 1; fi

dc stop web worker
restaurar_dump "$DUMP"
if [[ "$ARCHIVOS" == tgz ]]; then
  # Por stdin y no por un montaje: los respaldos son solo de root (umask 077) y `web` corre como `node`.
  dc run --rm --no-deps -T web sh -c "rm -rf /app/files/* && tar -xzf - -C /app" < "$SRC/files-$TS.tgz"
else
  tar -C "$SRC/archivos" -czf - . | dc run --rm --no-deps -T web sh -c "rm -rf /app/files/* && tar -xzf - -C /app/files"
fi
dc run --rm --no-deps web pnpm prisma migrate deploy
dc up -d web worker
verify=(run --rm --no-deps web pnpm cli verify-restore)
[[ -n "$EXPECT" ]] && verify+=(--expect-migration "$EXPECT")
dc "${verify[@]}"
echo "restauración $TS verificada en $DIR"
