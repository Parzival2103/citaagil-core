#!/usr/bin/env bash
# Baja de una instalación (diseño de la consola §3.2). Corre EN EL SERVIDOR; la lanza la consola del operador.
# Uso: baja-remote.sh [--dry-run] [--operador <nombre>] --confirmar <cliente> <cliente>
# IRREVERSIBLE: borra la carpeta, los volúmenes y los sitios de CloudPanel. NO toca los respaldos del hosting.
# Cada paso revisa si ya está hecho: si algo falla, se vuelve a correr igual y sigue donde quedó.
# Última línea: RESULTADO: …   Salida: 0 lista · 2 uso o confirmación distinta · 3 no existe · 4 falló a medias
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"

DRY=0 OPERADOR="${OPERATOR:-operador}" CONFIRMAR="" ARGS=()
while (( $# )); do
  case "$1" in
    --dry-run) DRY=1; shift ;;
    --operador) (( $# >= 2 )) || { echo "--operador necesita un nombre" >&2; exit 2; }; OPERADOR="$2"; shift 2 ;;
    --confirmar) (( $# >= 2 )) || { echo "--confirmar necesita el nombre del cliente" >&2; exit 2; }; CONFIRMAR="$2"; shift 2 ;;
    -*) echo "opción desconocida: $1" >&2; exit 2 ;;
    *) ARGS+=("$1"); shift ;;
  esac
done
(( ${#ARGS[@]} == 1 )) || { sed -n '2,6p' "$0" >&2; exit 2; }
CLIENTE="${ARGS[0]}"
[[ -n "$CONFIRMAR" && "$CONFIRMAR" == "$CLIENTE" ]] || { echo "falta --confirmar $CLIENTE (igual al nombre del cliente)" >&2; exit 2; }
m="$(validar_cliente "$CLIENTE")" || { echo "$m" >&2; exit 2; }
DIR="$CITAAGIL_ROOT/$CLIENTE"

# Pasos con efecto (el doble de las pruebas lo reemplaza). Va antes del candado: backup.sh <dir> toma el mismo .ops.lock.
respaldo_final() { "$OPS/backup.sh" "$DIR"; }
# shellcheck source=/dev/null
[[ -n "${ALTA_DOBLES:-}" ]] && source "$ALTA_DOBLES"

mkdir -p "$(dirname "${ALTA_LOG:-/var/log/citaagil/altas.log}")" "$CITAAGIL_ESTADO"
exec > >(tee -a "${ALTA_LOG:-/var/log/citaagil/altas.log}") 2>&1
log() { echo "[$(date -u +%H:%M:%S)] $*"; }
fin() { echo "RESULTADO: $1"; exit "$2"; }
alto() { fin "sin cambios ($1)" 3; }
falla() { "$OPS/alerta.sh" "FALLA baja $CLIENTE: $1. Vuelve a correr la baja" || true; fin "falló en $1; vuelve a correr el mismo comando" 4; }

log "1/7 revisiones de la baja de $CLIENTE (operador: $OPERADOR)"
# Sin .env pero con .baja: un rm -rf a medias de una baja anterior; solo falta terminar el borrado.
if [[ -f "$DIR/.env" ]]; then YA_BAJADA=0; elif [[ -e "$DIR/.baja" ]]; then YA_BAJADA=1; else alto "no existe $DIR/.env"; fi
CANONICO="$(dominios_canonico "$DIR")"
if [[ -z "$CANONICO" && -f "$DIR/.env" ]]; then # sin dominios.txt: el host de APP_URL, como dominio-remote.sh
  CANONICO="$(cd "$DIR" && envget APP_URL)"; CANONICO="${CANONICO#https://}"; CANONICO="${CANONICO%/}"
fi
mapfile -t DOMINIOS < <({ echo "$CANONICO"; dominios_alias "$DIR"; } | grep .)
PROYECTO=""; [[ -f "$DIR/.env" ]] && PROYECTO="$(cd "$DIR" && envget COMPOSE_PROJECT_NAME)"; PROYECTO="${PROYECTO:-$CLIENTE}"
# Antes de cualquier efecto: lo que se borra debe ser de este cliente (sin .env ya no hay con qué comprobarlo).
if (( ! YA_BAJADA )); then
  for d in "${DOMINIOS[@]}"; do m="$(validar_dominio "$d")" || alto "$m"; done
  PUERTO="$(cd "$DIR" && envget WEB_PORT)"
  for d in "${DOMINIOS[@]}"; do
    if sitio_existe "$d" && [[ "$(sitio_proxy "$d")" != "http://127.0.0.1:$PUERTO" ]]; then alto "$d es un sitio de CloudPanel que no es de $CLIENTE"; fi
  done
  [[ "$PROYECTO" == "$CLIENTE" ]] || alto "el proyecto de Docker de $DIR es $PROYECTO, no $CLIENTE"
fi
ultimo=nunca
for f in ULTIMO_LOCAL ULTIMA_SUBIDA; do
  [[ -e "$DIR/backups/$f" ]] && ultimo="$(date -r "$DIR/backups/$f" '+%F %T' 2>/dev/null || echo "con marca")"
done
CON_MARCAS=0; [[ -e "$DIR/backups/ULTIMO_LOCAL" || -e "$DIR/backups/ULTIMA_SUBIDA" ]] && CON_MARCAS=1
FINAL=sí; [[ -e "$DIR/.baja" ]] && FINAL="no (la baja ya empezó; el respaldo final ya se tomó)"
log "se borrará: la carpeta $DIR · los sitios de CloudPanel: ${DOMINIOS[*]:-ninguno} · contenedores y volúmenes de $PROYECTO"
log "último respaldo: $ultimo · respaldo final: $FINAL · los respaldos del hosting se conservan"
(( DRY )) && fin "simulación: nada cambió" 0

log "2/7 respaldo final"
if [[ ! -e "$DIR/.baja" ]]; then
  # Bueno solo si salió 0 Y subió al hosting: backup.sh sale 0 aunque la subida falle, y la baja borra la copia local.
  desde="$(mktemp)"; sleep 1
  if respaldo_final && [[ "$DIR/backups/ULTIMA_SUBIDA" -nt "$desde" ]]; then rm -f "$desde"; log "respaldo final listo y subido al hosting"
  elif (( CON_MARCAS )); then rm -f "$desde"; falla "el respaldo final no llegó al hosting"
  else rm -f "$desde"; log "AVISO: sin respaldo final (la instalación nunca tuvo respaldos)"; fi
else log "ya hay respaldo final de la baja anterior"; fi

log "3/7 candado"
exec 9>"$DIR/.ops.lock"
flock -n 9 || alto "otra operación en curso"
exec 8>"$CITAAGIL_ESTADO/.alta.lock" # con el que se ordenan alta y dominio (ambos tocan vigia.ini y CloudPanel)
flock -n 8 || alto "otra alta o cambio de dominio en curso"
log "4/7 marca de baja"; touch "$DIR/.baja"
if (( YA_BAJADA )); then log "5/7 y 6/7 vigía y sitios ya quitados en la baja anterior"
else
  log "5/7 vigía externo"; m="$(vigia_quitar "$CLIENTE")" || falla "${m:-quitar del vigía}"
  log "6/7 sitios de CloudPanel"
  for d in "${DOMINIOS[@]}"; do m="$(sitio_borrar "$d")" || falla "${m:-borrar el sitio $d}"; done
fi
log "7/7 contenedores, volúmenes y carpeta"
if (( YA_BAJADA )); then log "contenedores y volúmenes ya bajados"
else ( cd "$DIR" && dc down -v --remove-orphans ) || falla "bajar los contenedores"; fi
if [[ "$DIR" == "$CITAAGIL_ROOT/"?* && -n "$CLIENTE" ]]; then rm -rf -- "$DIR"; else falla "ruta de borrado inesperada"; fi
[[ ! -e "$DIR" ]] || falla "borrar la carpeta $DIR"
rm -f "$CITAAGIL_ESTADO/$CLIENTE".*
exec 8>&- 9>&-  # suelta los candados cuando ya no queda nada que otra operación pueda ver a medias
"$OPS/alerta.sh" "BAJA $CLIENTE: instalación borrada; sus respaldos del hosting se conservan" || true
fin "baja lista: $CLIENTE (respaldos del hosting intactos)" 0
