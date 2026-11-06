#!/usr/bin/env bash
# Alta de una instalación nueva con su dominio (diseño V9 §6). Corre EN EL SERVIDOR; lo llama alta-cliente.sh.
# Uso: alta-remote.sh [--dry-run] [--forzar-ram] [--alias <dominio>]... [--operador <nombre>] \
#        <cliente> <dominio> <imagen:versión> <plan> <salones|-> <correo> <nombre>
# Cada paso revisa si ya está hecho: si algo falla, se vuelve a correr igual y sigue donde quedó.
# Última línea: RESULTADO: …   Salida: 0 lista · 2 uso · 3 se detuvo sin cambiar nada · 4 falló a medias
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"

DRY=0 FORZAR_RAM=0 OPERADOR="${OPERATOR:-operador}" ALIAS=() ARGS=()
while (( $# )); do
  case "$1" in
    --dry-run) DRY=1; shift ;; --forzar-ram) FORZAR_RAM=1; shift ;;
    --alias) ALIAS+=("${2:?--alias necesita un dominio}"); shift 2 ;;
    --operador) OPERADOR="${2:?--operador necesita un nombre}"; shift 2 ;;
    -) ARGS+=("$1"); shift ;;  # «-» es el valor de <salones>, no una opción
    -*) echo "opción desconocida: $1" >&2; exit 2 ;;
    *) ARGS+=("$1"); shift ;;
  esac
done
(( ${#ARGS[@]} == 7 )) || { sed -n '2,6p' "$0" >&2; exit 2; }
CLIENTE="${ARGS[0]}" DOMINIO="${ARGS[1]}" IMAGEN="${ARGS[2]}" PLAN="${ARGS[3]}" SALONES="${ARGS[4]}" CORREO="${ARGS[5]}" NOMBRE="${ARGS[6]}"
[[ "$SALONES" == - ]] && SALONES=""
DIR="$CITAAGIL_ROOT/$CLIENTE" URL="https://$DOMINIO" VERSION="${IMAGEN##*:}"

# Pasos con efecto fuera de lib/alta.sh (los dobles de las pruebas los reemplazan).
imagen_disponible() { docker image inspect "$IMAGEN" > /dev/null 2>&1 || docker pull -q "$IMAGEN" > /dev/null 2>&1; }
instalar() { WEB_PORT="$PUERTO" PLAN="$PLAN" MAX_VENUES="$MAX_VENUES" MAX_USERS="$MAX_USERS" "$OPS/install.sh" "$DIR" "$IMAGEN" "$URL"; }
salud_con() { [[ "$1" == *"\"version\":\"$VERSION\""* && "$1" == *'"db":"ok"'* ]]; }
salud_local() { salud_con "$(curl -sS --max-time 5 "http://127.0.0.1:$PUERTO/api/health" 2>/dev/null)"; }
salud_dominio() { salud_con "$(curl -sS --max-time 10 --resolve "$DOMINIO:443:127.0.0.1" "$URL/api/health" 2>/dev/null)"; }
crear_propietario() {
  # La contraseña va por el entorno (`-e CITAAGIL_PW` sin valor la toma de aquí), no en la línea de
  # `docker compose`; nunca se imprime. El Propietario elige la suya con el enlace de reset-access.
  # `docker compose` directo y no `dc`: una asignación delante de una función no se garantiza al hijo.
  local out rc
  out="$(cd "$DIR" && CITAAGIL_PW="$(openssl rand -base64 32 | tr -d '\n')" docker compose --profile prod run --rm --no-deps -T -e CITAAGIL_PW -e OPERATOR="$OPERADOR" web \
    sh -c 'pnpm -s cli create-owner --email "$1" --name "$2" --password "$CITAAGIL_PW"' _ "$CORREO" "$NOMBRE" 2>&1)"; rc=$?
  if (( rc == 0 )); then log "propietario creado: $CORREO"; return 0; fi
  if [[ "$out" == *'Ya existe un propietario'* ]]; then log "ya hay propietario; no se toca"; return 0; fi
  log "$out"; return 1
}
# Solo pruebas: reemplaza las funciones con efecto por dobles.
# shellcheck source=/dev/null
[[ -n "${ALTA_DOBLES:-}" ]] && source "$ALTA_DOBLES"

mkdir -p "$(dirname "${ALTA_LOG:-/var/log/citaagil/altas.log}")" "$CITAAGIL_ESTADO"
exec > >(tee -a "${ALTA_LOG:-/var/log/citaagil/altas.log}") 2>&1
log() { echo "[$(date -u +%H:%M:%S)] $*"; }
fin() { echo "RESULTADO: $1"; exit "$2"; }
alto() { fin "sin cambios ($1)" 3; }
falla() { "$OPS/alerta.sh" "FALLA alta $CLIENTE: $1. Vuelve a correr alta-cliente.sh" || true; fin "falló en $1; vuelve a correr el mismo comando" 4; }

exec 8>"$CITAAGIL_ESTADO/.alta.lock"
flock -n 8 || alto "otra alta o cambio de dominio en curso"
log "alta de $CLIENTE en $URL con $IMAGEN"

log "1/8 revisiones previas"
m="$(validar_cliente "$CLIENTE")" || alto "$m"
for d in "$DOMINIO" "${ALIAS[@]}"; do m="$(validar_dominio "$d")" || alto "$m"; done
for d in "${ALIAS[@]}"; do [[ "$d" != "$DOMINIO" ]] || alto "$d es el dominio canónico; no puede ser también su alias"; done
lim="$(limites_de_plan "$PLAN" "$SALONES")" || alto "PLAN=$PLAN con ${SALONES:-sus} salones no cuadra (starter 1, plus 3, max 5 o más)"
read -r MAX_VENUES MAX_USERS <<< "$lim"
[[ "$CORREO" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || alto "correo inválido: $CORREO"
otra="$(grep -lxF "APP_URL=$URL" "$CITAAGIL_ROOT"/*/.env "$CITAAGIL_EXTRA/.env" 2>/dev/null | grep -vxF "$DIR/.env" | head -n 1)"
[[ -z "$otra" ]] || alto "$URL ya es la URL de ${otra%/.env}"
if [[ -f "$DIR/.env" ]]; then
  NUEVA=0
  [[ "$(cd "$DIR" && envget APP_URL)" == "$URL" ]] || alto "$CLIENTE ya existe con otra URL; para cambiarla usa dominio-cliente.sh"
  PUERTO="$(cd "$DIR" && envget WEB_PORT)"
else
  NUEVA=1
  PUERTO="$(puertos_ocupados | elegir_puerto "$ALTA_PUERTO_DESDE")" || alto "$PUERTO"
fi
for d in "$DOMINIO" "${ALIAS[@]}"; do
  if sitio_existe "$d" && [[ "$(sitio_proxy "$d")" != "http://127.0.0.1:$PUERTO" ]]; then alto "$d ya es un sitio de CloudPanel que no es de $CLIENTE"; fi
done
if (( NUEVA )); then
  m="$(ram_alcanza "$(ram_disponible_mb)")" || { (( FORZAR_RAM )) || alto "$m (usa --forzar-ram para seguir)"; log "AVISO: $m; sigue por --forzar-ram"; }
fi
s="$(swap_usado_pct)"; (( s > 50 )) && log "AVISO: el swap está al $s %; la RAM real anda justa"
(( $(df -P "$(dirname "$CITAAGIL_ROOT")" | awk 'NR==2 { gsub("%", "", $5); print 100 - $5 }') >= 15 )) || alto "menos de 15 % de disco libre"
V4="${VPS_IPV4:-$(vps_ipv4)}" V6="${VPS_IPV6:-$(vps_ipv6)}"
for d in "$DOMINIO" "${ALIAS[@]}"; do m="$(dns_apunta "$d" "$V4" "$V6")" || alto "$m"; done
imagen_disponible || alto "no se pudo descargar $IMAGEN"
log "cliente $CLIENTE · $URL · puerto $PUERTO · PLAN=$PLAN ($MAX_VENUES salones, $MAX_USERS usuarios) · alias: ${ALIAS[*]:-ninguno} · RAM disponible $(ram_disponible_mb) MB"
(( DRY )) && fin "simulación: nada cambió; puerto $PUERTO" 0

log "2/8 instalación en $DIR"
if (( NUEVA )) || ! salud_local; then instalar || falla "la instalación"; fi
# shellcheck disable=SC2046 # sin comillas a propósito: un dominio por palabra
dominios_fijar "$DIR" "$DOMINIO" $(dominios_alias "$DIR") "${ALIAS[@]}"
log "3/8 propietario"; crear_propietario || falla "crear al propietario"
log "4/8 proxy y certificado de $DOMINIO"
m="$(asegurar_sitio "$DOMINIO" "$PUERTO" "$CLIENTE")" || falla "$m"
m="$(asegurar_certificado "$DOMINIO")" || falla "$m"
log "5/8 límite de 26 MB"; m="$(cuerpo_26mb_pasa "$DOMINIO")" || falla "$m"
log "6/8 alias"
for a in "${ALIAS[@]}"; do
  m="$(asegurar_sitio "$a" "$PUERTO" "$CLIENTE")" || falla "$m"
  m="$(asegurar_certificado "$a")" || falla "$m"
  m="$(asegurar_redireccion "$a" "$DOMINIO")" || falla "$m"
done
log "7/8 vigía externo"; m="$(vigia_poner "$CLIENTE" "$URL")" || falla "$m"
log "8/8 salud por $DOMINIO"; salud_dominio || falla "la salud por $URL"
if [[ ! -f "$DIR/.alta-avisada" ]]; then
  "$OPS/alerta.sh" "ALTA $CLIENTE: $URL en $VERSION (puerto $PUERTO)" || true
  touch "$DIR/.alta-avisada"
fi
fin "alta lista: $URL en $VERSION, puerto $PUERTO" 0
