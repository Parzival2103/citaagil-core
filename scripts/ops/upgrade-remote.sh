#!/usr/bin/env bash
# Actualización con ventana de mantenimiento (§10 P-20, diseño V9 §2). Corre EN EL SERVIDOR.
# Uso: upgrade-remote.sh <dir_instalación> <imagen> <versión> [--forzar]
# Última línea: RESULTADO: …   Salida: 0 actualizado · 3 sin cambios · 4 falló y volvió · 5 falló tras reabrir · 6 no pudo volver o no pudo cerrar el mantenimiento
set -uo pipefail
DIR="$1"; IMAGE="$2"; VERSION="$3"; FORCE="${4:-}"
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/db-restore.sh
source "$OPS/lib/db-restore.sh"
NAME="$(basename "$DIR")"
cd "$DIR" || { echo "RESULTADO: sin cambios (no existe $DIR)"; exit 3; }
# Las variables del .env también van al entorno: `docker compose` les da prioridad sobre el archivo
# y la elección de imagen (`CITAAGIL_IMAGE`) se hace por interpolación.
cargar_env() { set -a; # shellcheck source=/dev/null
  . ./.env; set +a; }
cargar_env
log() { echo "[$(date -u +%H:%M:%S)] $*"; }
fin() { echo "RESULTADO: $1"; exit "$2"; }
alerta() { "$OPS/alerta.sh" "$1" || true; }
health() { curl -fsS --max-time 5 "http://127.0.0.1:$(envget WEB_PORT)/api/health"; }
mantenimiento() { dc exec -T web sh -c "$1 /app/files/MAINTENANCE"; } # "touch" o "rm -f"
# Reabrir es quitar MAINTENANCE y comprobar que ya no está. Si no se puede, la instalación no debe
# quedarse en mantenimiento sin avisar: nadie puede escribir y el healthcheck tarda 30 min en alertar.
abrir() { # contexto
  local queda
  mantenimiento "rm -f" > /dev/null 2>&1 || true
  queda="$(dc exec -T web sh -c 'test -e /app/files/MAINTENANCE && echo si || echo no' 2>/dev/null || echo error)"
  [[ "$queda" == no ]] || {
    alerta "URGENTE $NAME: no se pudo quitar MAINTENANCE ($1); sigue en mantenimiento. Revisar a mano; bitácora en $DIR/upgrades"
    fin "no se pudo quitar MAINTENANCE ($1); sigue en mantenimiento" 6
  }
}

exec 9>"$DIR/.ops.lock"
flock -n 9 || fin "sin cambios (otra operación en curso en $NAME)" 3

OLD_VERSION="$(envget APP_VERSION)"
log "previo: $NAME en $OLD_VERSION → $VERSION"
health > /dev/null || fin "sin cambios (la instalación no responde antes de empezar)" 3
db_kb="$(dc exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc 'select pg_database_size(current_database())/1024')"
db_kb="${db_kb//[!0-9]/}"; db_kb="${db_kb:-0}"
libre_kb="$(df -Pk "$DIR" | awk 'NR==2 {print $4}')"
(( libre_kb > 2 * db_kb )) || fin "sin cambios (poco disco: ${libre_kb} KB libres)" 3
if ! docker image inspect "$IMAGE" > /dev/null 2>&1; then
  docker pull -q "$IMAGE" > /dev/null || fin "sin cambios (no se pudo descargar $IMAGE)" 3
fi
if [[ "$FORCE" != --forzar ]]; then
  version_mas_nueva "$OLD_VERSION" "$VERSION" "$(envget CITAAGIL_IMAGE)" "$IMAGE"
  case $? in
    0) ;;
    1) fin "sin cambios ($VERSION no es más nueva que $OLD_VERSION)" 3 ;;
    *) fin "sin cambios (no se pudo comparar $VERSION con $OLD_VERSION por fecha de imagen; usa --forzar si es correcto)" 3 ;;
  esac
fi
MIG_ESPERADA="$(docker run --rm --entrypoint sh "$IMAGE" -c 'ls prisma/migrations | grep -v lock | sort | tail -n 1')"

T0="$(date +%s)"; TS="$(date -u +%Y%m%dT%H%M%SZ)"; BK="$DIR/backups/pre-$TS-$VERSION"

smoke() { # versión migración
  local body="" i age
  for i in $(seq 1 45); do
    body="$(health 2>/dev/null || true)"
    age="$(sed -n 's/.*"workerHeartbeatAgeSec":\([0-9]*\).*/\1/p' <<< "$body")"
    # El diseño pide un latido de menos de 60 s; los 45×2 s son el presupuesto total de espera.
    if [[ "$body" == *"\"version\":\"$1\""* && "$body" == *'"db":"ok"'* && -n "$age" && "$age" -lt 60 ]]; then break; fi
    (( i == 45 )) && { log "humo: /api/health no llegó a $1"; return 1; }
    sleep 2
  done
  [[ "$body" == *"\"migration\":\"$2\""* ]] || { log "humo: la migración no es $2"; return 1; }
  curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:$(envget WEB_PORT)/login" || { log "humo: /login no responde"; return 1; }
  dc exec -T web sh -c 'pnpm -s cli smoke' > /dev/null || { log "humo: cli smoke falló"; return 1; }
}

volver() { # paso
  log "FALLA en $1: vuelta a $OLD_VERSION"
  dc stop web worker || {
    alerta "URGENTE $NAME: la $VERSION falló en $1 y NO se pudo detener web/worker para volver. Sigue en mantenimiento. Bitácora en $DIR/upgrades"
    fin "falló en $1 y no se pudo volver; sigue en mantenimiento" 6
  }
  if restaurar_dump "$BK/db.dump" && cp ".env.$OLD_VERSION.bak" .env && cargar_env &&
     dc up -d web worker && smoke "$OLD_VERSION" "$MIG_ANTERIOR"; then
    abrir "reabrir tras la vuelta"
    alerta "FALLA $NAME: la $VERSION falló en $1; de vuelta en $OLD_VERSION. Bitácora en $DIR/upgrades"
    fin "falló en $1, de vuelta en $OLD_VERSION" 4
  fi
  alerta "URGENTE $NAME: la $VERSION falló en $1 y NO se pudo volver a $OLD_VERSION. Sigue en mantenimiento. Bitácora en $DIR/upgrades"
  fin "falló en $1 y no se pudo volver; sigue en mantenimiento" 6
}

MIG_ANTERIOR="$(health | sed -n 's/.*"migration":"\([^"]*\)".*/\1/p')"
log "1/7 mantenimiento"; mantenimiento touch || fin "sin cambios (no se pudo activar mantenimiento)" 3
log "2/7 worker en pausa"
dc stop -t 60 worker || { abrir "pausar el worker"; fin "sin cambios (no se pudo pausar el worker)" 3; }
log "3/7 respaldo de la ventana"
if ! "$OPS/backup.sh" --ventana "$BK" "$DIR"; then
  dc start worker; abrir "el respaldo de la ventana"; fin "sin cambios (falló el respaldo de la ventana)" 3
fi
cp .env ".env.$OLD_VERSION.bak" || {
  dc start worker; abrir "no se pudo guardar el .env anterior"; fin "sin cambios (no se pudo guardar el .env anterior)" 3
}
[[ -n "${UPGRADE_PAUSA_EN_VENTANA:-}" ]] && sleep "$UPGRADE_PAUSA_EN_VENTANA"
log "4/7 migraciones con $IMAGE"
CITAAGIL_IMAGE="$IMAGE" dc run --rm --no-deps web pnpm prisma migrate deploy || volver "migraciones"
log "5/7 imagen nueva"
if ! envset CITAAGIL_IMAGE "$IMAGE" || ! envset APP_VERSION "$VERSION" ||
   [[ "$(envget CITAAGIL_IMAGE)" != "$IMAGE" || "$(envget APP_VERSION)" != "$VERSION" ]]; then
  volver "cambiar .env"
fi
export CITAAGIL_IMAGE="$IMAGE" APP_VERSION="$VERSION"
dc up -d web worker || volver "arranque"
log "6/7 prueba de humo"; smoke "$VERSION" "$MIG_ESPERADA" || volver "prueba de humo"
log "7/7 reabrir"
if ! mantenimiento "rm -f"; then
  alerta "URGENTE $NAME: la $VERSION no pudo reabrir (MAINTENANCE sigue puesto). Revisar a mano; bitácora en $DIR/upgrades"
  fin "falló después de reabrir; no se pudo cerrar el mantenimiento" 5
fi
if [[ "${UPGRADE_SIMULAR_FALLA:-}" == despues ]] || ! smoke "$VERSION" "$MIG_ESPERADA"; then
  alerta "URGENTE $NAME: la $VERSION falló después de reabrir. No se restauró: sigue el procedimiento de conciliación (docs/tecnica/operacion.md)"
  fin "falló después de reabrir; no se restauró" 5
fi
find "$DIR/backups" -mindepth 1 -maxdepth 1 -type d -name 'pre-*' | sort -V | sobrantes 2 | xargs -r rm -rf
find "$DIR" -mindepth 1 -maxdepth 1 -type f -name '.env.*.bak' | sort -V | head -n -3 | xargs -r rm -f
MIN=$(( ($(date +%s) - T0 + 59) / 60 ))
alerta "ACTUALIZADO $NAME: $OLD_VERSION → $VERSION en $MIN min"
fin "actualizado a $VERSION en $MIN min" 0
