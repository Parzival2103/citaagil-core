#!/usr/bin/env bash
# Quita una página de muestra: su sitio y su contenido. No apaga el contenedor compartido.
# Corre EN EL SERVIDOR. La llama la consola.
# Uso: vitrina-baja.sh <etiqueta> <dominio> <dry-run|apply> <operador>
# Salida: 0 lista · 2 uso · 3 se detuvo sin cambiar nada · 4 falló a medias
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

fin() { echo "RESULTADO: $1"; exit "$2"; }

(( $# == 4 )) || { sed -n '2,6p' "$0" >&2; fin "uso" 2; }
ETIQUETA="$1" DOMINIO="$2" MODO="$3" OPERADOR="$4"
m="$(validar_cliente "$ETIQUETA")" || fin "$m" 2
m="$(validar_dominio "$DOMINIO")" || fin "$m" 2
[[ "$MODO" == dry-run || "$MODO" == apply ]] || fin "modo inválido: $MODO" 2
[[ -n "$OPERADOR" ]] || fin "falta el operador" 2
CARPETA="$WORK/$ETIQUETA"
[[ -d "$CARPETA" ]] || fin "no hay una vitrina «$ETIQUETA»" 3

puerto_vitrina() {
  [[ -f "$DIR/.env" ]] || return 1
  (cd "$DIR" && envget WEB_PORT)
}

# Borra solo la carpeta de ese dominio dentro del volumen de archivos.
quitar_publicada() {
  local puerto
  puerto="$(puerto_vitrina)" || return 0
  [[ "$puerto" =~ ^[0-9]+$ ]] || return 1
  (cd "$DIR" && docker compose -f docker-compose.vitrina.yml run --rm --no-deps -T --user 0 --entrypoint sh web \
    -c 'rm -rf -- "/app/files/vitrina/$1"' _ "$DOMINIO")
}

tomar_candado() {
  mkdir -p "$CITAAGIL_ESTADO"
  exec 8>"$CITAAGIL_ESTADO/.vitrina.lock"
  flock -w 1800 8
}

# shellcheck source=/dev/null
[[ -n "${VITRINA_DOBLES:-}" ]] && source "$VITRINA_DOBLES"

tomar_candado || fin "otra vitrina está en curso" 3

# Solo se quita el subdominio que consta como de esta vitrina.
propio="$(ficha_dominio "$CARPETA")"
[[ -n "$propio" ]] || fin "no consta el subdominio de «$ETIQUETA»; publícala una vez y después dala de baja" 3
[[ "$propio" == "$DOMINIO" ]] || fin "«$ETIQUETA» está en https://$propio, no en $DOMINIO; no se borra" 3

# Un sitio que no apunta al puerto de la vitrina es de otra instalación: no se toca.
if sitio_existe "$DOMINIO"; then
  puerto="$(puerto_vitrina)" || fin "$DOMINIO ya es un sitio y no hay vitrina para compararlo" 3
  [[ "$(sitio_proxy "$DOMINIO")" == "http://127.0.0.1:$puerto" ]] || fin "$DOMINIO no apunta a la vitrina; no se borra" 3
fi

if [[ "$MODO" == dry-run ]]; then
  if sitio_existe "$DOMINIO"; then fin "simulación: se quitaría https://$DOMINIO" 0; fi
  fin "simulación: no hay sitio; se borraría la carpeta de $ETIQUETA" 0
fi

if sitio_existe "$DOMINIO"; then
  sitio_borrar "$DOMINIO" || fin "no se pudo borrar el sitio de $DOMINIO" 4
fi
quitar_publicada || fin "el sitio se quitó, pero quedó el contenido publicado" 4
rm -rf -- "$CARPETA"
fin "baja lista: https://$DOMINIO" 0
