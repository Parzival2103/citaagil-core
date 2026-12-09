#!/usr/bin/env bash
# Publica una página de muestra (solo la landing) en un subdominio. Corre EN EL SERVIDOR.
# Una sola web, sin base ni worker, sirve todas. La llama la consola.
# Uso: vitrina-publicar.sh <etiqueta> <dominio> <empresa> <capacidad> <zona> <dry-run|apply> <operador> <imagen>
# Salida: 0 lista · 1 contenido inválido · 2 uso · 3 simulación con avisos o se detuvo sin abrir el dominio · 4 falló a medias
# Última línea: RESULTADO: …
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"
# shellcheck source=scripts/ops/lib/vitrina.sh
source "$OPS/lib/vitrina.sh"

WORK="${VITRINA_WORK_ROOT:-/root/vitrina-work}"
DIR="$CITAAGIL_ROOT/vitrina"
COMPOSE="$OPS/docker-compose.vitrina.yml"

fin() { echo "RESULTADO: $1"; exit "$2"; }

(( $# == 8 )) || { sed -n '2,6p' "$0" >&2; fin "uso" 2; }
ETIQUETA="$1" DOMINIO="$2" EMPRESA="$3" CAPACIDAD="$4" ZONA="$5" MODO="$6" OPERADOR="$7" IMAGEN="$8"
m="$(validar_cliente "$ETIQUETA")" || fin "$m" 2
m="$(validar_dominio "$DOMINIO")" || fin "$m" 2
[[ "$MODO" == dry-run || "$MODO" == apply ]] || fin "modo inválido: $MODO" 2
[[ -n "$OPERADOR" ]] || fin "falta el operador" 2
[[ "$EMPRESA" != *$'\n'* && ${#EMPRESA} -ge 1 && ${#EMPRESA} -le 120 ]] || fin "empresa inválida" 2
[[ "$CAPACIDAD" =~ ^[0-9]{1,4}$ ]] || fin "capacidad inválida" 2
(( CAPACIDAD >= 1 && CAPACIDAD <= 5000 )) || fin "capacidad inválida" 2
[[ "$ZONA" =~ ^[A-Za-z0-9_+-]+(/[A-Za-z0-9_+-]+){1,2}$ ]] || fin "zona inválida: $ZONA" 2
[[ "$IMAGEN" =~ ^[A-Za-z0-9._/-]+:[A-Za-z0-9._-]+$ ]] || fin "imagen inválida: $IMAGEN" 2
CARPETA="$WORK/$ETIQUETA"
[[ -f "$CARPETA/contenido.json" ]] || fin "falta $CARPETA/contenido.json" 3

# Las pruebas reemplazan estas tres. La de verdad habla con Docker y con CloudPanel.
asegurar_base() {
  mkdir -p "$DIR" && chmod 700 "$DIR"
  cp -f "$COMPOSE" "$DIR/docker-compose.vitrina.yml"
  touch "$DIR/.vitrina"
  if [[ ! -f "$DIR/.env" ]]; then
    local puerto secreto
    puerto="$(puertos_ocupados | elegir_puerto "$ALTA_PUERTO_DESDE")" || return 1
    secreto="$(openssl rand -base64 48 | tr -d '\n')"
    umask 077
    cat > "$DIR/.env" <<EOF
CITAAGIL_IMAGE=$IMAGEN
APP_VERSION=${IMAGEN##*:}
WEB_PORT=$puerto
POSTGRES_USER=citaagil
POSTGRES_PASSWORD=vitrina
POSTGRES_DB=citaagil
DATABASE_URL=postgresql://citaagil:vitrina@127.0.0.1:9/citaagil
BETTER_AUTH_SECRET=$secreto
BETTER_AUTH_URL=https://vitrina.local
APP_URL=https://vitrina.local
APP_MODE=production
PLAN=starter
MAX_VENUES=1
MAX_USERS=3
FILES_DIR=/app/files
WHATSAPP_PROVIDER=fake
LOG_LEVEL=info
VITRINA=1
COMPOSE_PROJECT_NAME=vitrina
EOF
    chmod 600 "$DIR/.env"
  fi
  (
    cd "$DIR"
    [[ "$(envget CITAAGIL_IMAGE)" == "$IMAGEN" ]] || envset CITAAGIL_IMAGE "$IMAGEN"
    [[ "$(envget APP_VERSION)" == "${IMAGEN##*:}" ]] || envset APP_VERSION "${IMAGEN##*:}"
    grep -q '^VITRINA=1$' .env || echo 'VITRINA=1' >> .env
  )
}

levantar_web() {
  docker image inspect "$IMAGEN" > /dev/null 2>&1 || docker pull "$IMAGEN" > /dev/null
  (cd "$DIR" && docker compose -f docker-compose.vitrina.yml up -d web)
  local puerto
  puerto="$(cd "$DIR" && envget WEB_PORT)"
  for _ in $(seq 1 30); do
    curl -fsS "http://127.0.0.1:$puerto/api/health" > /dev/null 2>&1 && return 0
    sleep 2
  done
  echo "la vitrina no respondió en el puerto $puerto" >&2
  return 1
}

# Entorno mínimo para que el CLI arranque en un contenedor suelto (la simulación no escribe).
correr_cli() {
  local modo_flag
  [[ "$MODO" == apply ]] && modo_flag=--apply || modo_flag=--dry-run
  CONTENEDOR_UID="${CONTENEDOR_UID:-1000}"
  CONTENEDOR_GID="${CONTENEDOR_GID:-$CONTENEDOR_UID}"
  chown -R "$CONTENEDOR_UID:$CONTENEDOR_GID" "$CARPETA"
  chmod 700 "$CARPETA"
  if [[ "$MODO" == dry-run ]]; then
    docker image inspect "$IMAGEN" > /dev/null 2>&1 || docker pull "$IMAGEN" > /dev/null
    docker run --rm \
      -e NODE_ENV=production \
      -e DATABASE_URL=postgresql://citaagil:vitrina@127.0.0.1:9/citaagil \
      -e BETTER_AUTH_SECRET=vitrina-secret-vitrina-secret-vitrina-1234 \
      -e BETTER_AUTH_URL=https://vitrina.local \
      -e APP_URL=https://vitrina.local \
      -e APP_MODE=production \
      -e PLAN=starter -e MAX_VENUES=1 -e MAX_USERS=3 \
      -e FILES_DIR=/tmp/vitrina-files \
      -e WHATSAPP_PROVIDER=fake \
      -e VITRINA=1 \
      -v "$CARPETA:/landing:ro" \
      "$IMAGEN" \
      sh -c 'pnpm -s cli vitrina publish --dir /landing --host "$1" --empresa "$2" --capacidad "$3" --zona "$4" "$5" --operator "$6"' \
      _ "$DOMINIO" "$EMPRESA" "$CAPACIDAD" "$ZONA" "$modo_flag" "$OPERADOR"
    return
  fi
  (cd "$DIR" && docker compose -f docker-compose.vitrina.yml run --rm --no-deps -T \
    -v "$CARPETA:/landing:ro" web \
    sh -c 'pnpm -s cli vitrina publish --dir /landing --host "$1" --empresa "$2" --capacidad "$3" --zona "$4" --apply --operator "$5"' \
    _ "$DOMINIO" "$EMPRESA" "$CAPACIDAD" "$ZONA" "$OPERADOR")
}

# La tarjeta de la consola rellena el formulario con esto. No es el contenido publicado.
guardar_ficha() {
  node --input-type=module -e 'import {writeFileSync} from "node:fs"; const [dominio,empresa,capacidad,zona,version,dest]=process.argv.slice(1); writeFileSync(dest, JSON.stringify({dominio,empresa,capacidad,zona,version})+"\n");' \
    "$DOMINIO" "$EMPRESA" "$CAPACIDAD" "$ZONA" "${IMAGEN##*:}" "$CARPETA/ficha.json" \
    || echo "no se pudo guardar la ficha de $ETIQUETA" >&2
}

abrir_dominio() {
  local puerto m
  puerto="$(cd "$DIR" && envget WEB_PORT)"
  m="$(asegurar_sitio "$DOMINIO" "$puerto" "$ETIQUETA")" || { echo "$m"; return 1; }
  m="$(asegurar_certificado "$DOMINIO")" || { echo "$m"; return 1; }
  m="$(asegurar_limites "$DOMINIO")" || { echo "$m"; return 1; }
}

tomar_candado() {
  mkdir -p "$CITAAGIL_ESTADO"
  exec 8>"$CITAAGIL_ESTADO/.vitrina.lock"
  flock -w 1800 8
}

# shellcheck source=/dev/null
[[ -n "${VITRINA_DOBLES:-}" ]] && source "$VITRINA_DOBLES"

tomar_candado || fin "otra vitrina está en curso" 3

# Un subdominio por vitrina: ni pisar la página de otra, ni dejar en línea la anterior.
if otra="$(dominio_de_otra "$WORK" "$ETIQUETA" "$DOMINIO")"; then fin "$DOMINIO ya es de la vitrina «$otra»" 3; fi
anterior="$(ficha_dominio "$CARPETA")"
if [[ -n "$anterior" && "$anterior" != "$DOMINIO" ]] && sitio_existe "$anterior"; then
  fin "«$ETIQUETA» sigue en línea en https://$anterior; dala de baja antes de cambiar de subdominio" 3
fi

echo "vitrina $ETIQUETA → https://$DOMINIO ($MODO, $IMAGEN)"
if [[ "$MODO" == dry-run ]]; then
  set +e
  correr_cli
  rc=$?
  set -e
  m="$(dns_apunta "$DOMINIO" "${VPS_IPV4:-$(vps_ipv4)}" "${VPS_IPV6:-$(vps_ipv6)}")" || echo "$m"
  if (( rc != 0 && rc != 3 )); then fin "la simulación falló" "$rc"; fi
  [[ -z "${m:-}" ]] || fin "el dominio todavía no apunta a este VPS" 3
  (( rc == 3 )) && fin "simulación con avisos; nada publicado" 3
  fin "simulación: el dominio no se abrió" 0
fi

m="$(dns_apunta "$DOMINIO" "${VPS_IPV4:-$(vps_ipv4)}" "${VPS_IPV6:-$(vps_ipv6)}")" || fin "$m" 3
asegurar_base || fin "no se pudo preparar la vitrina" 4
levantar_web || fin "la web de la vitrina no arrancó" 4
set +e
correr_cli
rc=$?
set -e
if (( rc != 0 && rc != 3 )); then fin "la carga falló" "$rc"; fi
guardar_ficha
abrir_dominio || fin "el contenido quedó cargado, pero el dominio no se abrió" 4
if (( rc == 3 )); then fin "publicada con avisos: https://$DOMINIO" 3; fi
fin "publicada: https://$DOMINIO" 0
