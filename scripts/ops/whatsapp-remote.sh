#!/usr/bin/env bash
# Da de alta el WhatsApp de una instalación EN EL SERVIDOR (diseño whatsapp-conexion §5): escribe el proveedor y sus variables en el .env y recrea web y worker.
# Uso: whatsapp-remote.sh <cliente>   (entrada estándar: CLAVE=valor por línea; WHATSAPP_PROVIDER y las de su proveedor, o solo WHATSAPP_GROUP_ID=<id>|- )
# Modo «solo grupo» (avisos-del-sistema §7): la entrada trae únicamente WHATSAPP_GROUP_ID=<id>@g.us (guardar) o =- (quitar); no toca al proveedor y solo vale con Green API.
# Salida: 0 listo · 2 uso o datos inválidos · 3 sin cambios (no existe u otra operación en curso) · 4 no sanó y volvió al .env anterior
# Última línea: RESULTADO: …
# Los secretos llegan solo por la entrada estándar (nunca en argumentos ni en el entorno) y la bitácora
# nunca los imprime: el valor de cualquier *_TOKEN sale como ••••<últimos 4>.
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"

log() { echo "[$(date -u +%H:%M:%S)] $*"; }
fin() { echo "RESULTADO: $1"; exit "$2"; }
invalido() { echo "$1" >&2; fin "sin cambios ($1)" 2; }

[[ $# -eq 1 ]] || { sed -n '3p' "$0" >&2; fin "sin cambios (uso)" 2; }
CLIENTE="$1"
# Un cliente pasa por validar_cliente; staging también se configura así (puerta de la entrega).
if [[ "$CLIENTE" != staging ]]; then m="$(validar_cliente "$CLIENTE")" || invalido "$m"; fi

# Variables de cada proveedor; `fake` (Simulado) no lleva ninguna.
TODAS=(LEBYTEK_API_URL LEBYTEK_INSTANCE_ID LEBYTEK_API_TOKEN GREENAPI_API_URL GREENAPI_ID_INSTANCE GREENAPI_API_TOKEN)
mostrar() { # clave valor → la línea para la bitácora, con el token enmascarado
  if [[ "$1" == *_TOKEN ]]; then echo "$1=••••${2: -4}"; else echo "$1=$2"; fi
}

# 1. Entrada: solo claves conocidas, una vez cada una, y valores sin espacios, comillas, `$`, comilla
#    invertida ni barra invertida. Los motivos nombran la clave, nunca el valor.
declare -A V=()
while IFS= read -r linea || [[ -n "$linea" ]]; do
  [[ -z "$linea" ]] && continue
  [[ "$linea" =~ ^([A-Z_]+)=(.*)$ ]] || invalido "una línea de la entrada no es CLAVE=valor"
  k="${BASH_REMATCH[1]}" v="${BASH_REMATCH[2]}"
  [[ "$k" == WHATSAPP_PROVIDER || "$k" == WHATSAPP_GROUP_ID || " ${TODAS[*]} " == *" $k "* ]] || invalido "clave no permitida: $k"
  [[ -z "${V[$k]+x}" ]] || invalido "clave repetida: $k"
  case "$v" in *[[:space:]\"\'\$\`\\]*|'') invalido "valor inválido en $k (vacío, o con espacios, comillas, \$ o barra invertida)" ;; esac
  V[$k]="$v"
done
# Modo «solo grupo»: el grupo va solo (sin proveedor ni otras claves). Mismo formato que la app (group-id.ts) o `-` para quitarlo.
SOLO_GRUPO=0 PROV="" PROPIAS=() g=""
if [[ -n "${V[WHATSAPP_GROUP_ID]+x}" ]]; then
  (( ${#V[@]} == 1 )) || invalido "el grupo se guarda solo (sin proveedor ni otras claves)"
  SOLO_GRUPO=1
  g="${V[WHATSAPP_GROUP_ID]}"
  [[ "$g" == - || "$g" =~ ^[0-9]{8,}(-[0-9]+)?@g\.us$ ]] || invalido "WHATSAPP_GROUP_ID debe ser un id de grupo (dígitos y termina en @g.us) o -"
fi
if (( ! SOLO_GRUPO )); then
  PROV="${V[WHATSAPP_PROVIDER]:-}"
  case "$PROV" in
    fake) PROPIAS=() ;;
    lebytek) PROPIAS=(LEBYTEK_API_URL LEBYTEK_INSTANCE_ID LEBYTEK_API_TOKEN) ;;
    greenapi) PROPIAS=(GREENAPI_API_URL GREENAPI_ID_INSTANCE GREENAPI_API_TOKEN) ;;
    '') invalido "falta WHATSAPP_PROVIDER" ;;
    *) invalido "proveedor inválido: $PROV (fake, lebytek o greenapi)" ;;
  esac
  for k in "${!V[@]}"; do
    [[ "$k" == WHATSAPP_PROVIDER || " ${PROPIAS[*]} " == *" $k "* ]] || invalido "$k no es de $PROV"
  done
  for k in "${PROPIAS[@]}"; do
    [[ -n "${V[$k]:-}" ]] || invalido "falta $k para $PROV"
    v="${V[$k]}"
    case "$k" in
      *_URL) [[ ${#v} -le 200 && "$v" =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?(/[A-Za-z0-9._~/-]*)?$ ]] ||
        invalido "$k debe ser una URL https" ;;
      LEBYTEK_INSTANCE_ID) [[ "$v" =~ ^[A-Za-z0-9_-]{1,64}$ ]] || invalido "$k: letras, números, _ o -; hasta 64" ;;
      # Mismo esquema que la app (src/lib/config.ts): solo dígitos.
      GREENAPI_ID_INSTANCE) [[ "$v" =~ ^[0-9]{1,64}$ ]] || invalido "$k: solo dígitos; hasta 64" ;;
      *_TOKEN) (( ${#v} >= 8 && ${#v} <= 256 )) || invalido "$k: de 8 a 256 caracteres" ;;
    esac
  done
fi

DIR="$(dir_de "$CLIENTE")" || fin "sin cambios (no existe la instalación $CLIENTE)" 3
# Mismo candado que upgrade, backup y dominio: nada más recrea los contenedores mientras tanto.
exec 9>"$DIR/.ops.lock"
flock -n 9 || fin "sin cambios (otra operación en curso en $CLIENTE)" 3
cd "$DIR" || fin "sin cambios (no se puede entrar a $DIR)" 3
# Lebytek no tiene grupos: guardar uno ahí no serviría. Quitarlo sí se permite.
if (( SOLO_GRUPO )) && [[ "$g" != - && "$(envget WHATSAPP_PROVIDER)" == lebytek ]]; then
  invalido "los grupos solo funcionan con Green API"
fi
PUERTO="$(envget WEB_PORT)" VERSION="$(envget APP_VERSION)"
if (( SOLO_GRUPO )); then QUE="el grupo de avisos"; log "grupo de avisos de $CLIENTE: $([[ "$g" == - ]] && echo quitar || echo "$g")"
else QUE="WhatsApp $PROV"; log "whatsapp de $CLIENTE: $PROV"; fi

log "1/3 .env (el anterior queda en .env.antes-whatsapp)"
{ cp .env .env.antes-whatsapp && chmod 600 .env.antes-whatsapp; } || fin "sin cambios (no se pudo respaldar el .env)" 3
escrito=1
if (( SOLO_GRUPO )); then
  # Solo el grupo: las variables del proveedor no se tocan.
  if [[ "$g" == - ]]; then
    if grep -qE '^WHATSAPP_GROUP_ID=' .env; then sed -i.tmp '/^WHATSAPP_GROUP_ID=/d' .env && rm -f .env.tmp || escrito=0; fi
    grep -qE '^WHATSAPP_GROUP_ID=' .env && escrito=0
    log "  WHATSAPP_GROUP_ID quitado"
  else
    envset WHATSAPP_GROUP_ID "$g" || escrito=0
    [[ "$(envget WHATSAPP_GROUP_ID)" == "$g" ]] || escrito=0
    log "  WHATSAPP_GROUP_ID=$g"
  fi
else
  for k in "${TODAS[@]}"; do
    [[ " ${PROPIAS[*]} " == *" $k "* ]] && continue
    if grep -qE "^$k=" .env; then sed -i.tmp "/^$k=/d" .env && rm -f .env.tmp || escrito=0; fi
  done
  envset WHATSAPP_PROVIDER "$PROV" || escrito=0
  log "  $(mostrar WHATSAPP_PROVIDER "$PROV")"
  for k in "${PROPIAS[@]}"; do
    envset "$k" "${V[$k]}" || escrito=0
    [[ "$(envget "$k")" == "${V[$k]}" ]] || escrito=0
    log "  $(mostrar "$k" "${V[$k]}")"
  done
fi
if (( ! escrito )) || { (( ! SOLO_GRUPO )) && [[ "$(envget WHATSAPP_PROVIDER)" != "$PROV" ]]; }; then
  cp .env.antes-whatsapp .env
  fin "sin cambios (no se pudo escribir el .env; quedó el anterior)" 3
fi

# Sana = /api/health con "db":"ok" y la versión del .env (mismo tope que upgrade-remote: 45 × 2 s).
sano() {
  local _
  for _ in $(seq 1 45); do salud_local "$PUERTO" "$VERSION" && return 0; sleep "${WHATSAPP_ESPERA:-2}"; done
  return 1
}
log "2/3 web y worker se recrean"
if ! { dc up -d --force-recreate web worker && sano; }; then
  log "FALLA: la app no sanó con $QUE; vuelta al .env anterior"
  cp .env.antes-whatsapp .env
  if dc up -d --force-recreate web worker && sano; then log "de vuelta: sana con el .env anterior"
  else log "tampoco sana con el .env anterior: revisar a mano"; fi
  "$OPS/alerta.sh" "FALLA whatsapp $CLIENTE: la app no sanó con $QUE; de vuelta en el .env anterior" || true
  fin "no sanó con $QUE; de vuelta en el .env anterior" 4
fi

log "3/3 estado de la conexión"
estado_json="$(cli_web whatsapp status --json 2>&1)"
# El CLI no imprime el token; por si acaso, cualquier aparición se enmascara antes de la bitácora.
for k in "${PROPIAS[@]}"; do
  [[ "$k" == *_TOKEN ]] && estado_json="${estado_json//"${V[$k]}"/••••}"
done
# Solo grupo: no hay tokens en la entrada, pero sí en el .env; también se enmascaran.
if (( SOLO_GRUPO )); then
  for k in LEBYTEK_API_TOKEN GREENAPI_API_TOKEN; do
    t="$(envget "$k" || true)"; [[ -n "$t" ]] && estado_json="${estado_json//"$t"/••••}"
  done
fi
printf '%s\n' "$estado_json"
estado="$(sed -n 's/.*"state":"\([a-z_]*\)".*/\1/p' <<< "$estado_json" | tail -n 1)"
if (( SOLO_GRUPO )); then fin "grupo $([[ "$g" == - ]] && echo quitado || echo "$g") · whatsapp ${estado:-sin dato}" 0; fi
fin "whatsapp $PROV · ${estado:-sin dato}" 0
