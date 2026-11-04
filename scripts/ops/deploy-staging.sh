#!/usr/bin/env bash
# Deploy manual de Cita Ágil a staging (VPS con Docker Compose). Se ejecuta DESDE TU MÁQUINA.
#
# Uso:
#   scripts/ops/deploy-staging.sh [opciones] [ref]
#
#   ref            Commit/rama/tag a desplegar (por defecto: HEAD). Se despliega el commit, no el árbol de trabajo.
#   --dry-run      Muestra qué haría y revisa el VPS en solo lectura; no cambia nada.
#   --yes          No pide confirmación.
#   --force        Redespliega aunque el VPS ya corra esa versión.
#   --rollback     Vuelve a la imagen anterior (la que dice .env.<sha>.bak más reciente). No revierte migraciones.
#
# Variables (con su valor por defecto):
#   DEPLOY_HOST=lebytek-vps               alias de ssh
#   DEPLOY_DIR=/docker/staging-citaagil   directorio de la instalación en el VPS
#
# Qué hace (mismo procedimiento que el deploy manual del 2026-10-23):
#   1. Verifica el VPS (directorio, proyecto Compose, versión actual). Si el .env remoto no trae PLAN, MAX_VENUES o MAX_USERS, se detiene antes de construir y dice cuáles faltan.
#   2. Respaldo de la base:  backup-pre-<sha>.sql.gz  (se valida con gzip -t).
#   3. Sube `git archive <ref>` (solo archivos versionados) y comprueba el sha256.
#   4. Rota src -> src.prev-<shaAnterior> (nunca borra) y extrae el código nuevo en src.
#   5. docker build -t citaagil:<sha>  (log en build.log.<sha>).
#   6. Respalda .env, fija CITAAGIL_IMAGE/APP_VERSION, aplica `prisma migrate deploy`.
#   7. Levanta web y worker, espera /api/health, comprueba sharp y escritura en /app/files/proofs.
#   Si /api/health no responde con la versión nueva, vuelve a la imagen anterior (las migraciones NO se revierten;
#   el respaldo queda en el VPS).
set -euo pipefail

HOST="${DEPLOY_HOST:-lebytek-vps}"
DIR="${DEPLOY_DIR:-/docker/staging-citaagil}"
DRY=0 YES=0 FORCE=0 ROLLBACK=0 REF=HEAD

for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --yes) YES=1 ;;
    --force) FORCE=1 ;;
    --rollback) ROLLBACK=1 ;;
    -h|--help) sed -n '2,29p' "$0"; exit 0 ;;
    -*) echo "opción desconocida: $a" >&2; exit 2 ;;
    *) REF="$a" ;;
  esac
done

say() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
die() { echo "ERROR: $*" >&2; exit 1; }
remote() { ssh -o ConnectTimeout=15 -o BatchMode=yes "$HOST" "$@"; }
# Ejecuta un script bash en el VPS desde stdin, con DIR ya definido.
remote_sh() { remote "cd '$DIR' && bash -se" ; }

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
echo "proj=$proj"; echo "img=$img"; echo "port=$port"; echo "url=$url"; echo "mode=$mode"
echo "plan_gaps=$gaps"
EOF
)"
echo "$INFO" | grep -q MISSING_INSTALL && die "no hay instalación en $HOST:$DIR (.env/docker-compose.yml)"
get() { echo "$INFO" | sed -n "s/^$1=//p"; }
PROJ="$(get proj)"; CUR_IMG="$(get img)"; PORT="$(get port)"; URL="$(get url)"; MODE="$(get mode)"
case "$PROJ" in citaagil|agendrea*|"") die "COMPOSE_PROJECT_NAME='$PROJ' no es de staging; me detengo." ;; esac
CUR_SHA="${CUR_IMG#citaagil:}"
echo "proyecto=$PROJ  imagen actual=$CUR_IMG  puerto=$PORT  modo=$MODE  url=$URL"

# ---------------------------------------------------------------- rollback
if [ "$ROLLBACK" = 1 ]; then
  say "Rollback"
  # El respaldo más reciente cuya imagen sea distinta de la actual (un --force deja un respaldo de la misma imagen).
  PREV="$(remote "cd '$DIR' && for f in \$(ls -1t .env.*.bak 2>/dev/null); do [ \"\$(grep -E '^CITAAGIL_IMAGE=' \"\$f\" | cut -d= -f2)\" != '$CUR_IMG' ] && { echo \"\$f\"; break; }; done")"
  [ -n "$PREV" ] || die "no hay un .env.<sha>.bak con otra imagen en el VPS"
  PREV_IMG="$(remote "cd '$DIR' && grep -E '^CITAAGIL_IMAGE=' '$PREV' | cut -d= -f2")"
  echo "Respaldo de .env: $PREV  (imagen $PREV_IMG). Las migraciones NO se revierten."
  [ "$DRY" = 1 ] && { echo "(dry-run) no se cambia nada"; exit 0; }
  [ "$YES" = 1 ] || { read -r -p "¿Volver a $PREV_IMG? [s/N] " r; [ "$r" = s ] || die "cancelado"; }
  remote_sh <<EOF
set -e
cp -p .env ".env.rollback-from-$CUR_SHA.bak"
cp -p "$PREV" .env
docker compose --profile prod up -d web worker </dev/null
EOF
  for _ in $(seq 1 30); do remote "curl -fsS http://127.0.0.1:$PORT/api/health" && { echo; echo "rollback ok"; exit 0; }; sleep 3; done
  die "health no respondió tras el rollback"
fi

# ---------------------------------------------------------------- plan en el .env remoto (antes de construir; el rollback no pasa por aquí)
PLAN_GAPS="$(get plan_gaps)"
if [ -n "$PLAN_GAPS" ]; then
  die "el .env de $HOST:$DIR no trae: $PLAN_GAPS. Sin PLAN, MAX_VENUES y MAX_USERS la web no arranca. Me detengo antes de construir."
fi
echo "el .env remoto trae PLAN, MAX_VENUES y MAX_USERS"

# ---------------------------------------------------------------- preparar versión
git rev-parse --verify --quiet "$REF^{commit}" >/dev/null || die "ref desconocida: $REF"
SHA="$(git rev-parse --short "$REF")"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "AVISO: hay cambios sin commit en archivos versionados; NO se despliegan (se despliega el commit $SHA)."
fi
TAR="$(mktemp -d)/citaagil-$SHA.tar.gz"
git archive --format=tar.gz -o "$TAR" "$REF"
LOCAL_HASH="$(shasum -a 256 "$TAR" | cut -d' ' -f1)"
LATEST_MIG="$(find prisma/migrations -mindepth 1 -maxdepth 1 -type d -name '[0-9]*' -exec basename {} \; | sort | tail -1)"

say "Plan"
echo "desplegar $SHA (ref $REF) sobre $CUR_SHA en $HOST:$DIR"
echo "migración más reciente del código: $LATEST_MIG"
echo "paquete: $TAR ($(du -h "$TAR" | cut -f1)) sha256=$LOCAL_HASH"
if [ "$CUR_SHA" = "$SHA" ] && [ "$FORCE" = 0 ]; then
  echo "El VPS ya corre $SHA. Usa --force para redesplegar."; exit 0
fi
if [ "$DRY" = 1 ]; then echo "(dry-run) no se cambia nada"; exit 0; fi
if [ "$YES" = 0 ]; then read -r -p "¿Desplegar? [s/N] " r; [ "$r" = s ] || die "cancelado"; fi

# ---------------------------------------------------------------- 2. respaldo
say "Respaldo de la base"
remote_sh <<EOF
set -e
set -a; . ./.env; set +a
docker compose --profile prod exec -T db pg_dump -U "\$POSTGRES_USER" "\$POSTGRES_DB" </dev/null | gzip > "backup-pre-$SHA.sql.gz"
gzip -t "backup-pre-$SHA.sql.gz"
ls -la "backup-pre-$SHA.sql.gz"
EOF

# ---------------------------------------------------------------- 3-4. código
say "Subiendo el código"
scp -q "$TAR" "$HOST:$DIR/citaagil-$SHA.tar.gz"
remote_sh <<EOF
set -e
[ "\$(sha256sum "citaagil-$SHA.tar.gz" | cut -d' ' -f1)" = "$LOCAL_HASH" ] || { echo "sha256 distinto"; exit 1; }
OLD="src.prev-$CUR_SHA"
if [ -e "\$OLD" ]; then OLD="\$OLD-\$(date +%H%M%S)"; fi
mv src "\$OLD"
mkdir src
tar -xzf "citaagil-$SHA.tar.gz" -C src
rm "citaagil-$SHA.tar.gz"
echo "código anterior en \$OLD; nuevo en src (\$(ls src/prisma/migrations | grep -E '^[0-9]' | tail -1))"
EOF

# ---------------------------------------------------------------- 5. imagen
say "Construyendo citaagil:$SHA (puede tardar unos minutos)"
remote "cd '$DIR' && docker build --build-arg APP_VERSION=$SHA -t citaagil:$SHA src > build.log.$SHA 2>&1" \
  || { remote "tail -25 '$DIR/build.log.$SHA'" || true; die "falló docker build (log en $DIR/build.log.$SHA). Nada cambió en .env: el sitio sigue con $CUR_IMG."; }
echo "imagen citaagil:$SHA lista"

# ---------------------------------------------------------------- 6. env + migración
say "Aplicando migraciones y cambiando de imagen"
remote_sh <<EOF
set -e
cp -p .env ".env.$CUR_SHA.bak"
sed -i "s|^CITAAGIL_IMAGE=.*|CITAAGIL_IMAGE=citaagil:$SHA|; s|^APP_VERSION=.*|APP_VERSION=$SHA|" .env
grep -E '^(CITAAGIL_IMAGE|APP_VERSION)=' .env
docker compose --profile prod run -T --rm --no-deps web pnpm prisma migrate deploy </dev/null 2>&1 | tail -12
EOF

# ---------------------------------------------------------------- 7. levantar y comprobar
say "Levantando web y worker"
remote "cd '$DIR' && docker compose --profile prod up -d web worker 2>&1 | tail -6"
OK=0
for _ in $(seq 1 40); do
  H="$(remote "curl -fsS http://127.0.0.1:$PORT/api/health" 2>/dev/null || true)"
  if echo "$H" | grep -q "\"version\":\"$SHA\""; then OK=1; echo "$H"; break; fi
  sleep 3
done
if [ "$OK" != 1 ]; then
  echo "health no respondió con la versión $SHA; vuelvo a $CUR_IMG" >&2
  remote "cd '$DIR' && cp -p '.env.$CUR_SHA.bak' .env && docker compose --profile prod up -d web worker" || true
  remote "cd '$DIR' && docker compose --profile prod logs --tail=40 web" || true
  die "deploy fallido. Las migraciones aplicadas NO se revirtieron. Respaldo: $DIR/backup-pre-$SHA.sql.gz"
fi

say "Comprobaciones"
sleep 15
remote "curl -fsS '$URL/api/health'" && echo
remote_sh <<'EOF'
docker compose --profile prod ps --format '{{.Name}} {{.Image}} {{.Status}}'
docker compose --profile prod exec -T web node -e '
const fs=require("fs");fs.mkdirSync("/app/files/proofs",{recursive:true});fs.writeFileSync("/app/files/proofs/.deploy-check","x");fs.unlinkSync("/app/files/proofs/.deploy-check");console.log("proofs/ escribible");
require("sharp")({create:{width:2,height:2,channels:3,background:{r:255,g:255,b:255}}}).jpeg().toBuffer().then(b=>console.log("sharp ok",b.length))' </dev/null
EOF
CODE="$(remote "curl -s -o /dev/null -w '%{http_code}' -X POST '$URL/api/payment-proofs'")"
[ "$CODE" = 401 ] && echo "POST /api/payment-proofs sin sesión -> 401 (esperado)" || echo "AVISO: POST /api/payment-proofs sin sesión -> $CODE (se esperaba 401)"

say "Listo: $URL corre $SHA"
echo "Rollback de imagen:  scripts/ops/deploy-staging.sh --rollback   (las migraciones no se revierten)"
echo "Pendiente a mano: una subida real de comprobante por $URL (nginx permite 64M; ver docs/tecnica/operacion.md)."
