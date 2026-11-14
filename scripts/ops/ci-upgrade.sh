#!/usr/bin/env bash
# CA-10 / CA-24: actualización buena, falla antes de reabrir y falla después de reabrir.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; WORK="$(mktemp -d)"
export ALERTA_ARCHIVO="$WORK/alertas.log" CITAAGIL_ESTADO="$WORK/estado"
# Si una comprobación falla, mostrar qué pasó: la línea, las bitácoras de la ventana y las alertas.
diagnostico() {
  local rc=$? linea=$1
  echo "ci-upgrade FALLÓ en la línea $linea (código $rc)" >&2
  for f in "$WORK"/up*.log "$ALERTA_ARCHIVO"; do [[ -f "$f" ]] && { echo "--- $f" >&2; tail -n 40 "$f" >&2; }; done
  curl -sS --max-time 5 http://127.0.0.1:3110/api/health >&2 || true
}
trap 'diagnostico $LINENO' ERR
# La app se compila una sola vez (o se reusa CI_UPGRADE_BASE, la imagen que ci-smoke acaba de
# construir en la misma corrida). Cada versión de prueba es una capa encima: su APP_VERSION y, si
# trae, una migración extra. Compilar la app cinco veces costaba ~7 min de CI.
BASE_IMAGE="${CI_UPGRADE_BASE:-}"
if [[ -z "$BASE_IMAGE" ]] || ! docker image inspect "$BASE_IMAGE" >/dev/null 2>&1; then
  BASE_IMAGE="citaagil:ci-upgrade-base"
  src="$WORK/src-base"; mkdir -p "$src"
  git -C "$ROOT" archive HEAD | tar -x -C "$src"
  docker build -q -t "$BASE_IMAGE" --build-arg APP_VERSION=ci "$src" >/dev/null
fi
build() { # versión [sql de migración extra]
  local ctx="$WORK/capa-$1" mig="prisma/migrations/29990101000000_ci_$1"
  rm -rf "$ctx"; mkdir -p "$ctx"
  {
    echo "FROM $BASE_IMAGE"
    echo "ENV APP_VERSION=$1"
  } > "$ctx/Dockerfile"
  if [[ -n "${2:-}" ]]; then
    echo "$2" > "$ctx/migration.sql"
    echo "COPY --chown=node:node migration.sql /app/$mig/migration.sql" >> "$ctx/Dockerfile"
  fi
  docker build -q -t "citaagil:$1" "$ctx" >/dev/null
}
build 1.0.0
build 1.1.0 'CREATE TABLE ci_upgrade_probe (id int);'
build 1.2.0 'SELECT 1/0;'

I="$WORK/inst/cliente"
PLAN=max MAX_VENUES=5 MAX_USERS=20 "$ROOT/scripts/ops/install.sh" "$I" citaagil:1.0.0 http://127.0.0.1:3110 rehearsal
( cd "$I" && docker compose --profile prod run --rm --no-deps -e OPERATOR=ci web pnpm cli create-owner --email ci@test.local --name CI --password ContraseñaLarga123 )
health() { curl -fsS "http://127.0.0.1:3110/api/health"; }
# La app consulta MAINTENANCE como máximo cada 2 s: tras reabrir, /api/health puede tardar en enterarse.
health_tiene() { # patrón...
  local body p ok
  for _ in $(seq 1 15); do
    body="$(health 2>/dev/null || true)"; ok=1
    for p in "$@"; do [[ "$body" == *"$p"* ]] || ok=0; done
    (( ok )) && return 0
    sleep 1
  done
  echo "health no llegó a: $* · último: $body" >&2; return 1
}
usuarios() { ( cd "$I" && docker compose --profile prod exec -T db psql -U citaagil -d citaagil -tAc 'select count(*) from "user"' ); }
U0="$(usuarios)"

echo "== 1. actualización buena, con la ventana observada"
UPGRADE_PAUSA_EN_VENTANA=15 "$ROOT/scripts/ops/upgrade-remote.sh" "$I" citaagil:1.1.0 1.1.0 > "$WORK/up1.log" 2>&1 &
pid=$!
for _ in $(seq 1 60); do health | grep -q '"maintenance":true' && break; sleep 1; done
[[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:3110/login)" == 503 ]]
[[ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3110/login)" == 200 ]]
wait "$pid"
tail -n 1 "$WORK/up1.log" | grep -q 'RESULTADO: actualizado a 1.1.0'
health_tiene '"version":"1.1.0"' '"migration":"29990101000000_ci_1.1.0"' '"maintenance":false'
[[ "$(usuarios)" == "$U0" ]]
grep -q 'ACTUALIZADO cliente' "$ALERTA_ARCHIVO"

echo "== 2. falla antes de reabrir"
set +e; "$ROOT/scripts/ops/upgrade-remote.sh" "$I" citaagil:1.2.0 1.2.0 > "$WORK/up2.log" 2>&1; rc=$?; set -e
[[ "$rc" == 4 ]]; tail -n 1 "$WORK/up2.log" | grep -q 'de vuelta en 1.1.0'
health_tiene '"version":"1.1.0"' '"maintenance":false'
[[ "$(usuarios)" == "$U0" ]]
grep -q 'FALLA cliente' "$ALERTA_ARCHIVO"

echo "== 3. falla después de reabrir"
build 1.3.0 'CREATE TABLE ci_upgrade_probe_2 (id int);'
set +e; UPGRADE_SIMULAR_FALLA=despues "$ROOT/scripts/ops/upgrade-remote.sh" "$I" citaagil:1.3.0 1.3.0 > "$WORK/up3.log" 2>&1; rc=$?; set -e
[[ "$rc" == 5 ]]; health_tiene '"version":"1.3.0"'
grep -q 'URGENTE cliente' "$ALERTA_ARCHIVO"

echo "== 4. vigilancia"
export CITAAGIL_ROOT="$WORK/inst" CITAAGIL_EXTRA=/nonexistent
: > "$ALERTA_ARCHIVO"
# El healthcheck revisa los respaldos cada 15 min; sin marcadores la corrida dependería del reloj.
mkdir -p "$I/backups"; touch "$I/backups/ULTIMO_LOCAL" "$I/backups/ULTIMA_SUBIDA"
"$ROOT/scripts/ops/healthcheck.sh"; [[ ! -s "$ALERTA_ARCHIVO" ]]          # sana: nada
( cd "$I" && docker compose --profile prod stop web )
# Cabecera por instalación desde los avisos sin ruido: «[Cita Ágil · cliente · <dominio>] FALLA: …».
"$ROOT/scripts/ops/healthcheck.sh"; grep -q '· cliente · .*\] FALLA' "$ALERTA_ARCHIVO"
"$ROOT/scripts/ops/healthcheck.sh"; [[ "$(grep -c '· cliente · .*\] FALLA' "$ALERTA_ARCHIVO")" == 1 ]]   # sin ruido
( cd "$I" && docker compose --profile prod start web ); sleep 20
# La recuperación no manda aviso: queda en recuperadas.log para el resumen diario del vigía.
"$ROOT/scripts/ops/healthcheck.sh"; grep -q '^cliente\.' "$CITAAGIL_ESTADO/recuperadas.log"
[[ "$(wc -l < "$ALERTA_ARCHIVO")" -eq 1 ]]

( cd "$I" && docker compose --profile prod down -v )
echo "ci-upgrade OK"
