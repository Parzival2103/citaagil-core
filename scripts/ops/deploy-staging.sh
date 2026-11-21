#!/usr/bin/env bash
# Deploy manual de Cita Ágil a staging (VPS con Docker Compose). Se ejecuta DESDE TU MÁQUINA.
#
# Uso:
#   scripts/ops/deploy-staging.sh [opciones] [ref]
#
#   ref            Commit/rama/tag a desplegar (por defecto: HEAD). Se despliega el commit, no el árbol de trabajo.
#   --dry-run      Muestra qué haría y revisa el VPS en solo lectura; no cambia nada.
#   --yes          No pide confirmación.
#   --rollback     Vuelve a la imagen anterior (el sufijo del .env.*.bak más reciente del VPS).
#                  No pasa por la ventana y no aplica migraciones.
#
# Variables (con su valor por defecto):
#   DEPLOY_HOST=lebytek-vps               alias de ssh
#   DEPLOY_DIR=/docker/staging-citaagil   directorio de la instalación en el VPS
#
# Qué hace:
#   1. Verifica el VPS (directorio, proyecto Compose, APP_VERSION actual). Con --dry-run muestra también
#      si al .env remoto le faltan PLAN, MAX_VENUES o MAX_USERS (sin PLAN la web no arranca) y no cambia nada.
#   2. Sin --rollback, llama scripts/ops/upgrade.sh --forzar: la misma ventana que un cliente (respaldo,
#      migraciones, cambio de imagen, prueba de humo y vuelta atrás automática). La imagen main-<sha7> la
#      publica imagen.yml en cuanto el commit llega a main (sin esperar a la CI, que corre en el PR); si
#      todavía se está construyendo, upgrade-remote.sh termina
#      con «sin cambios (no se pudo descargar …)».
#   3. Con --rollback, restaura el .env.<versión>.bak y levanta web y worker: sin ventana y sin migraciones
#      (la base se queda como está).
#   4. Después comprueba sharp y la escritura en /app/files/proofs.
set -euo pipefail

HOST="${DEPLOY_HOST:-lebytek-vps}"
DIR="${DEPLOY_DIR:-/docker/staging-citaagil}"
DRY=0 YES=0 ROLLBACK=0 REF=HEAD

for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --yes) YES=1 ;;
    --rollback) ROLLBACK=1 ;;
    -h|--help) sed -n '2,26p' "$0"; exit 0 ;;
    --force|--forzar) echo "--force ya no existe aquí: se fuerza la ventana de upgrade.sh, no el deploy." >&2; exit 2 ;;
    -*) echo "opción desconocida: $a" >&2; exit 2 ;;
    *) REF="$a" ;;
  esac
done

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { echo "ERROR: $*" >&2; exit 1; }
remote() { ssh -o ConnectTimeout=15 -o BatchMode=yes "$HOST" "$@"; }
# Ejecuta un script bash en el VPS desde stdin, con DIR ya definido.
remote_sh() { remote "cd '$DIR' && bash -se"; }

REG="${CITAAGIL_REGISTRO:-ghcr.io/parzival2103/citaagil}"
cd "$(git rev-parse --show-toplevel)"

# ---------------------------------------------------------------- 1. verificación
say "Verificando el VPS ($HOST:$DIR)"
case "$DIR" in
  /docker/staging-*) ;;
  *) [ "${ALLOW_NON_STAGING:-0}" = 1 ] || die "DEPLOY_DIR=$DIR no parece staging (/docker/staging-*). No toco otra instalación. (ALLOW_NON_STAGING=1 para forzar)" ;;
esac
INFO="$(remote_sh <<'EOF'
set -e
[ -f .env ] && [ -f docker-compose.yml ] || { echo "MISSING_INSTALL"; exit 0; }
proj="$(grep -E '^COMPOSE_PROJECT_NAME=' .env | cut -d= -f2)"
img="$(grep -E '^CITAAGIL_IMAGE=' .env | cut -d= -f2)"
ver="$(grep -E '^APP_VERSION=' .env | cut -d= -f2)"
port="$(grep -E '^WEB_PORT=' .env | cut -d= -f2)"
url="$(grep -E '^APP_URL=' .env | cut -d= -f2)"
mode="$(grep -E '^APP_MODE=' .env | cut -d= -f2)"
gaps=""
note_gap() {
  if [ -n "$gaps" ]; then gaps="$gaps, $1"; else gaps="$1"; fi
}
for key in PLAN MAX_VENUES MAX_USERS; do
  if grep -qE "^${key}=.+" .env; then
    continue
  elif grep -qE "^${key}=" .env; then
    note_gap "${key} (sin valor)"
  else
    note_gap "$key"
  fi
done
echo "proj=$proj"; echo "img=$img"; echo "ver=$ver"; echo "port=$port"; echo "url=$url"; echo "mode=$mode"
echo "plan_gaps=$gaps"
EOF
)"
echo "$INFO" | grep -q MISSING_INSTALL && die "no hay instalación en $HOST:$DIR (.env/docker-compose.yml)"
get() { echo "$INFO" | sed -n "s/^$1=//p"; }
PROJ="$(get proj)"; CUR_IMG="$(get img)"; CUR_VERSION="$(get ver)"; PORT="$(get port)"; URL="$(get url)"; MODE="$(get mode)"
PLAN_GAPS="$(get plan_gaps)"
case "$PROJ" in citaagil|agendrea*|"") die "COMPOSE_PROJECT_NAME='$PROJ' no es de staging; me detengo." ;; esac
echo "proyecto=$PROJ  versión actual=${CUR_VERSION:-?}  imagen=${CUR_IMG:-?}  puerto=$PORT  modo=$MODE  url=$URL"

# ---------------------------------------------------------------- 2. versión destino
if [ "$ROLLBACK" = 1 ]; then
  # El respaldo más reciente cuya imagen sea distinta de la actual (un --forzar deja un respaldo de la misma imagen).
  PREV="$(remote "cd '$DIR' && for f in \$(ls -1t .env.*.bak 2>/dev/null); do [ \"\$(grep -E '^CITAAGIL_IMAGE=' \"\$f\" | cut -d= -f2)\" != '$CUR_IMG' ] && { echo \"\$f\"; break; }; done")"
  [ -n "$PREV" ] || die "no hay un .env.<versión>.bak con otra imagen en el VPS"
  # El nombre no es fuente de verdad: `.env.rollback-from-<v>.bak` es la copia de seguridad que deja
  # este mismo script y también puede ser el elegido. La versión destino es la del archivo.
  TARGET="$(remote "cd '$DIR' && grep -E '^APP_VERSION=' '$PREV' | cut -d= -f2")"
  [ -n "$TARGET" ] || die "el respaldo $PREV no trae APP_VERSION"
  PREV_IMG="$(remote "cd '$DIR' && grep -E '^CITAAGIL_IMAGE=' '$PREV' | cut -d= -f2")"
  [ -n "$PREV_IMG" ] || die "el respaldo $PREV no trae CITAAGIL_IMAGE"
else
  git rev-parse --verify --quiet "$REF^{commit}" >/dev/null || die "ref desconocida: $REF"
  SHA7="$(git rev-parse --short=7 "$REF^{commit}")"
  TARGET="main-$SHA7"
  IMAGE="$REG:$TARGET"
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "AVISO: hay cambios sin commit en archivos versionados; se despliega el commit $SHA7, no el árbol de trabajo."
  fi
fi

say "Plan"
echo "destino=$HOST:$DIR"
echo "versión actual=${CUR_VERSION:-?}  versión destino=$TARGET"
if [ "$ROLLBACK" = 1 ]; then
  echo "respaldo de .env: $PREV  (imagen $PREV_IMG). Sin ventana y sin migraciones."
else
  echo "imagen=$IMAGE"
fi
if [ -n "$PLAN_GAPS" ]; then
  echo "AVISO: al .env de $HOST:$DIR le falta: $PLAN_GAPS. Sin PLAN, MAX_VENUES y MAX_USERS la web no arranca."
fi
if [ "$DRY" = 1 ]; then echo "(dry-run) no se cambia nada"; exit 0; fi
if [ -n "$PLAN_GAPS" ] && [ "$ROLLBACK" = 0 ]; then
  die "al .env de $HOST:$DIR le falta: $PLAN_GAPS. Sin PLAN, MAX_VENUES y MAX_USERS la web no arranca. Me detengo antes de la ventana."
fi
if [ "$YES" = 0 ]; then
  if [ "$ROLLBACK" = 1 ]; then read -r -p "¿Volver a $TARGET? [s/N] " r; else read -r -p "¿Actualizar staging a $TARGET? [s/N] " r; fi
  [ "$r" = s ] || die "cancelado"
fi

# ---------------------------------------------------------------- 3. aplicar
if [ "$ROLLBACK" = 1 ]; then
  # Camino directo, sin ventana y sin migraciones: el smoke de upgrade-remote.sh exige que la última
  # migración de la base sea la de la imagen, y al volver a una imagen anterior la base queda adelante.
  # Aquí solo se repone el .env anterior (con su CITAAGIL_IMAGE/APP_VERSION) y se levantan web y worker.
  say "Volviendo a $TARGET (sin ventana; no se aplican migraciones)"
  BACKUP_ACTUAL=".env.rollback-from-${CUR_VERSION:-desconocida}.bak"
  remote_sh <<EOF
set -e
cp -p .env "$BACKUP_ACTUAL"
cp -p "$PREV" .env
docker compose --profile prod up -d web worker </dev/null
EOF
  OK=0
  for _ in $(seq 1 40); do
    H="$(remote "curl -fsS 'http://127.0.0.1:$PORT/api/health'" 2>/dev/null || true)"
    case "$H" in *"\"version\":\"$TARGET\""*) OK=1; echo "$H"; break ;; esac
    sleep 3
  done
  if [ "$OK" != 1 ]; then
    remote "cd '$DIR' && docker compose --profile prod logs --tail=40 web" || true
    die "health no respondió con $TARGET tras el rollback. El .env anterior a este cambio quedó en $HOST:$DIR/$BACKUP_ACTUAL."
  fi
else
  # ---------------------------------------------------------------- 3. ventana de mantenimiento
  say "Actualizando staging a $TARGET (misma ventana que un cliente)"
  RC=0
  "$(dirname "$0")/upgrade.sh" --host "$HOST" --dir "$DIR" --forzar staging "$TARGET" || RC=$?
  case "$RC" in
    0) ;;
    3) die "sin cambios: $TARGET no se aplicó (¿la imagen todavía no está publicada? ¿la instalación no responde?). Staging sigue como estaba." ;;
    4) die "la actualización falló y volvió a la versión anterior. Las migraciones NO se revierten. Revisa la bitácora en $HOST:$DIR/upgrades." ;;
    5) die "la actualización falló después de reabrir y NO se restauró. Sigue el procedimiento de conciliación (docs/tecnica/operacion.md)." ;;
    6) die "la actualización falló y NO se pudo volver: staging sigue en mantenimiento. Revisa la bitácora en $HOST:$DIR/upgrades." ;;
    *) die "la actualización terminó con código $RC. Revisa la bitácora en $HOST:$DIR/upgrades." ;;
  esac
fi

# ---------------------------------------------------------------- 4. comprobaciones
say "Comprobaciones"
sleep 5
remote "curl -fsS '$URL/api/health'" && echo
remote_sh <<'EOF'
docker compose --profile prod ps --format '{{.Name}} {{.Image}} {{.Status}}'
docker compose --profile prod exec -T web node -e '
const fs=require("fs");fs.mkdirSync("/app/files/proofs",{recursive:true});fs.writeFileSync("/app/files/proofs/.deploy-check","x");fs.unlinkSync("/app/files/proofs/.deploy-check");console.log("proofs/ escribible");
require("sharp")({create:{width:2,height:2,channels:3,background:{r:255,g:255,b:255}}}).jpeg().toBuffer().then(b=>console.log("sharp ok",b.length))' </dev/null
EOF
CODE="$(remote "curl -s -o /dev/null -w '%{http_code}' -X POST '$URL/api/payment-proofs'")"
[ "$CODE" = 401 ] && echo "POST /api/payment-proofs sin sesión -> 401 (esperado)" || echo "AVISO: POST /api/payment-proofs sin sesión -> $CODE (se esperaba 401)"

if [ "$ROLLBACK" = 1 ]; then say "Listo: $URL vuelve a $TARGET"; else say "Listo: $URL corre $TARGET"; fi
echo "Rollback de imagen:  scripts/ops/deploy-staging.sh --rollback   (las migraciones no se revierten)"
echo "Pendiente a mano: una subida real de comprobante por $URL (el vhost permite 26 MB en /api/payment-proofs y 2 MB en lo demás; ver docs/tecnica/operacion.md)."
