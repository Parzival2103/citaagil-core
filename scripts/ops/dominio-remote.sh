#!/usr/bin/env bash
# Cambia el dominio canónico de una instalación o le agrega un alias (diseño V9 §6). Corre EN EL SERVIDOR.
# Uso: dominio-remote.sh [--alias] [--operador <nombre>] <cliente> <dominio>
#   Sin --alias, <dominio> pasa a ser el canónico y el anterior (y sus alias) redirigen a él con 301.
# Salida: 0 listo · 2 uso · 3 sin cambios · 4 falló a medias (volver a correr) · 5 falló el cambio de URL y volvió al .env anterior
# Última línea: RESULTADO: …
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"

ALIAS=0 OPERADOR="${OPERATOR:-operador}" ARGS=()
while (( $# )); do
  case "$1" in
    --alias) ALIAS=1; shift ;;
    --operador) OPERADOR="${2:?--operador necesita un nombre}"; shift 2 ;;
    -*) echo "opción desconocida: $1" >&2; exit 2 ;;
    *) ARGS+=("$1"); shift ;;
  esac
done
(( ${#ARGS[@]} == 2 )) || { sed -n '2,6p' "$0" >&2; exit 2; }
CLIENTE="${ARGS[0]}" DOMINIO="${ARGS[1]}"
# Solo pruebas: reemplaza las funciones con efecto por dobles.
# shellcheck source=/dev/null
[[ -n "${ALTA_DOBLES:-}" ]] && source "$ALTA_DOBLES"

mkdir -p "$(dirname "${ALTA_LOG:-/var/log/citaagil/altas.log}")" "$CITAAGIL_ESTADO"
exec > >(tee -a "${ALTA_LOG:-/var/log/citaagil/altas.log}") 2>&1
log() { echo "[$(date -u +%H:%M:%S)] $*"; }
fin() { echo "RESULTADO: $1"; exit "$2"; }
alto() { fin "sin cambios ($1)" 3; }
falla() { "$OPS/alerta.sh" "FALLA dominio $CLIENTE: $1. Vuelve a correr dominio-cliente.sh" || true; fin "falló en $1; vuelve a correr el mismo comando" 4; }

exec 8>"$CITAAGIL_ESTADO/.alta.lock"
flock -n 8 || alto "otra alta o cambio de dominio en curso"
log "dominio de $CLIENTE: $DOMINIO (alias: $ALIAS) por $OPERADOR"

m="$(validar_cliente "$CLIENTE")" || alto "$m"
DIR="$CITAAGIL_ROOT/$CLIENTE"
[[ -f "$DIR/.env" ]] || alto "no existe la instalación $CLIENTE en $CITAAGIL_ROOT"
m="$(validar_dominio "$DOMINIO")" || alto "$m"
cd "$DIR" || alto "no se puede entrar a $DIR"
PUERTO="$(envget WEB_PORT)" URL="https://$DOMINIO" VERSION="$(envget APP_VERSION)"
ACTUAL="$(envget APP_URL)"; ACTUAL="${ACTUAL#https://}"; ACTUAL="${ACTUAL%/}"
CANONICO="$(dominios_canonico "$DIR")"; CANONICO="${CANONICO:-$ACTUAL}"
otra="$(grep -lxF "APP_URL=$URL" "$CITAAGIL_ROOT"/*/.env "$CITAAGIL_EXTRA/.env" 2>/dev/null | grep -vxF "$DIR/.env" | head -n 1)"
[[ -z "$otra" ]] || alto "$URL ya es la URL de ${otra%/.env}"
if sitio_existe "$DOMINIO" && [[ "$(sitio_proxy "$DOMINIO")" != "http://127.0.0.1:$PUERTO" ]]; then alto "$DOMINIO ya es un sitio de CloudPanel que no es de $CLIENTE"; fi
# Un alias igual al canónico se redirigiría a sí mismo. Un alias no se promueve aquí: su vhost ya responde
# 301, y el canónico nuevo se redirigiría al viejo (operacion.md, «Cambiar el dominio de un cliente»).
if (( ALIAS )); then
  [[ "$DOMINIO" != "$CANONICO" ]] || alto "$DOMINIO ya es el canónico de $CLIENTE"
elif [[ "$DOMINIO" != "$CANONICO" ]] && dominios_alias "$DIR" | grep -qxF "$DOMINIO"; then
  alto "$DOMINIO es hoy un alias de $CANONICO y su vhost redirige; promoverlo a canónico se hace a mano"
fi
m="$(dns_apunta "$DOMINIO" "${VPS_IPV4:-$(vps_ipv4)}" "${VPS_IPV6:-$(vps_ipv6)}")" || alto "$m"

log "1/4 proxy y certificado de $DOMINIO"
m="$(asegurar_sitio "$DOMINIO" "$PUERTO" "$CLIENTE")" || falla "$m"
m="$(asegurar_certificado "$DOMINIO")" || falla "$m"
# Un alias solo redirige: el tope de cuerpo va en el canónico.
(( ALIAS )) || { m="$(asegurar_limites "$DOMINIO")" || falla "$m"; }
m="$(cuerpo_26mb_pasa "$DOMINIO")" || falla "$m"
(( ALIAS )) || { m="$(cuerpo_grande_rechazado "$DOMINIO")" || falla "$m"; }

if (( ALIAS )); then
  log "2/4 $DOMINIO redirige a $CANONICO"
  m="$(asegurar_redireccion "$DOMINIO" "$CANONICO")" || falla "$m"
  # shellcheck disable=SC2046 # sin comillas a propósito: un dominio por palabra
  dominios_fijar "$DIR" "$CANONICO" $(dominios_alias "$DIR") "$DOMINIO"
  fin "$DOMINIO es alias de $CANONICO" 0
fi

if [[ "$ACTUAL" != "$DOMINIO" ]]; then
  log "2/4 APP_URL $ACTUAL → $DOMINIO (web y worker se recrean)"
  exec 9>"$DIR/.ops.lock"; flock -n 9 || alto "otra operación en curso en $CLIENTE"
  PREVIO="$(cat dominios.txt 2>/dev/null || true)"
  BAK=".env.dominio-$(date -u +%Y%m%dT%H%M%SZ).bak"; cp .env "$BAK" || alto "no se pudo respaldar el .env"
  # Se anota antes de cambiar: si se corta aquí, la siguiente corrida sabe cuál era el anterior.
  # shellcheck disable=SC2046 # sin comillas a propósito: un dominio por palabra
  dominios_fijar "$DIR" "$DOMINIO" "$CANONICO" $(dominios_alias "$DIR")
  envset APP_URL "$URL"; envset BETTER_AUTH_URL "$URL"
  ok=0; dc up -d --force-recreate web worker && for _ in $(seq 1 45); do salud_dominio "$DOMINIO" "$VERSION" && { ok=1; break; }; sleep "${ALTA_ESPERA:-2}"; done
  if (( ! ok )); then
    cp "$BAK" .env
    if [[ -n "$PREVIO" ]]; then printf '%s\n' "$PREVIO" > dominios.txt; else rm -f dominios.txt; fi
    dc up -d --force-recreate web worker || true
    "$OPS/alerta.sh" "FALLA dominio $CLIENTE: $DOMINIO no respondió; de vuelta en $ACTUAL" || true
    fin "falló el cambio a $DOMINIO; de vuelta en $ACTUAL" 5
  fi
  flock -u 9
  find "$DIR" -maxdepth 1 -name '.env.dominio-*.bak' | sort | sobrantes 3 | xargs -r rm -f
  AVISAR=1
fi
log "3/4 los alias redirigen a $DOMINIO"
for a in $(dominios_alias "$DIR"); do m="$(asegurar_redireccion "$a" "$DOMINIO")" || falla "$m"; done
log "4/4 vigía externo"; m="$(vigia_poner "$CLIENTE" "$URL")" || falla "$m"
(( ${AVISAR:-0} )) && { "$OPS/alerta.sh" "DOMINIO $CLIENTE: https://$ACTUAL → $URL. Todos vuelven a iniciar sesión una vez" || true; }
fin "$URL es el canónico de $CLIENTE" 0
