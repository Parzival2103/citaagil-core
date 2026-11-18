#!/usr/bin/env bash
# Corre `cli templates` de una instalación EN EL SERVIDOR sobre su carpeta de trabajo de plantillas
# (diseño plantillas-documentos §7): copia la carpeta a una corrida, la monta en un contenedor de un solo
# uso y borra la corrida al salir. export y preview dejan sus archivos en la carpeta de trabajo.
# Uso: plantillas-remote.sh <instalacion> <contrato|recibo|estado-de-cuenta> <export|preview|dry-run|apply> <operador>
# Salida: la del CLI (0 bien; 1 plantilla inválida, plan sin documentos o fallo); 2 uso; 1 faltan archivos
# o hay un enlace simbólico; 1 apply sin turno en el candado de operaciones (.ops.lock); 75 otro comando del CLI tiene el candado de la instalación.
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
INST="${1:-}"; TIPO="${2:-}"; MODO="${3:-}"; OPERADOR="${4:-}"
[[ $# -eq 4 ]] || { sed -n '5p' "$0" >&2; exit 2; }
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
case "$TIPO" in
  contrato) KIND=contract ;;
  recibo) KIND=receipt ;;
  estado-de-cuenta) KIND=statement ;;
  *) echo "tipo inválido: contrato, recibo o estado-de-cuenta" >&2; exit 2 ;;
esac
[[ "$MODO" =~ ^(export|preview|dry-run|apply)$ ]] || { echo "modo inválido: export, preview, dry-run o apply" >&2; exit 2; }
[[ -n "$OPERADOR" ]] || { echo "falta el operador" >&2; exit 2; }
DIR="$(dir_de "$INST")" || { echo "no existe la instalación $INST" >&2; exit 2; }

WORK_ROOT="${PLANTILLAS_WORK_ROOT:-/root/plantillas-work}"
WORK="$WORK_ROOT/$INST/$TIPO"
# Ni la carpeta del cliente, ni la del tipo, ni nada dentro puede ser un enlace: la copia y la vuelta de
# export/preview escribirían fuera de la carpeta de trabajo.
for d in "$WORK_ROOT/$INST" "$WORK"; do
  [[ ! -L "$d" ]] || { echo "$d es un enlace simbólico; quítalo antes de seguir" >&2; exit 1; }
done
if [[ -d "$WORK" ]] && find "$WORK" -type l -print -quit | grep -q .; then
  echo "hay un enlace simbólico en $WORK; quítalo antes de seguir" >&2
  exit 1
fi
if [[ "$MODO" != export ]]; then
  for f in plantilla.txt datos.json; do
    [[ -f "$WORK/$f" ]] || { echo "falta $WORK/$f: súbelo o trae la plantilla actual" >&2; exit 1; }
  done
fi

# La corrida: solo rutas armadas aquí (instalación ya validada y sello propio) llegan al `trap` que borra.
ROOT="${PLANTILLAS_ROOT:-/root/plantillas}"
CORRIDA="$(date -u +%Y%m%dT%H%M%SZ)-$$"
[[ "$CORRIDA" =~ ^[0-9]{8}T[0-9]{6}Z-[0-9]+$ && -n "$ROOT" ]] || { echo "corrida inválida" >&2; exit 2; }
RUN="$ROOT/$INST/$CORRIDA"
trap 'rm -rf "$RUN"' EXIT
install -d -m 700 "$ROOT" "$ROOT/$INST"
mkdir -m 700 "$RUN" "$RUN/entrada" "$RUN/salida"
if [[ "$MODO" != export ]]; then
  cp -- "$WORK/plantilla.txt" "$WORK/datos.json" "$RUN/entrada/"
fi
# El contenedor corre como `node` (uid 1000 en la imagen oficial): sin esto no puede leer la copia ni
# escribir en salida/. Sigue en 0700 y bajo la corrida.
CONTENEDOR_UID="${CONTENEDOR_UID:-1000}"
CONTENEDOR_GID="${CONTENEDOR_GID:-$CONTENEDOR_UID}"
chown -R "$CONTENEDOR_UID:$CONTENEDOR_GID" "$RUN/entrada" "$RUN/salida"
chmod 700 "$RUN/entrada" "$RUN/salida"

ENTRADA=(-v "$RUN/entrada:/plantilla:ro")
SALIDA=(-v "$RUN/salida:/salida")
case "$MODO" in
  export) MONTAJES=("${SALIDA[@]}"); ARGS=(export --kind "$KIND" --dir /salida) ;;
  preview)
    MONTAJES=("${ENTRADA[@]}" "${SALIDA[@]}")
    ARGS=(preview --kind "$KIND" --dir /plantilla --out /salida/prueba.pdf)
    ;;
  *) MONTAJES=("${ENTRADA[@]}"); ARGS=(load --kind "$KIND" --dir /plantilla "--$MODO" --operator "$OPERADOR") ;;
esac

# apply toma primero `.ops.lock`, el de upgrade/backup/restore: si upgrade falla y restaura la base desde
# su respaldo, una versión publicada en esa ventana se perdería sin aviso. Primero este y luego el de
# cli_web: upgrade nunca llama a cli_web, así que el orden no se cruza.
if [[ "$MODO" == apply ]]; then
  ESPERA_OPS="${PLANTILLAS_ESPERA_OPS:-1800}"
  exec 8>"$DIR/.ops.lock"
  flock -w "$ESPERA_OPS" 8 || {
    echo "plantillas-remote: otra operación (actualizar, respaldo o restauración) tiene el candado de operaciones de $INST; sin turno en $ESPERA_OPS s, intenta más tarde" >&2
    exit 1
  }
fi
# El candado de `cli_web` de la instalación: un CLI a la vez con la consola y el healthcheck (memoria).
mkdir -p "$CITAAGIL_ESTADO"
ESPERA="${PLANTILLAS_ESPERA:-60}"
exec 9>"$CITAAGIL_ESTADO/.cli-$(etiqueta "$DIR").lock"
flock -w "$ESPERA" 9 || {
  echo "plantillas-remote: otro comando del CLI sigue corriendo en $INST; sin turno en $ESPERA s, intenta más tarde" >&2
  exit 75
}
# Ya con turno: un PDF de una plantilla anterior no debe pasar por la vista previa de esta.
[[ "$MODO" != preview ]] || rm -f -- "$WORK/prueba.pdf"
cd "$DIR"
rc=0
dc run --rm --no-deps -T "${MONTAJES[@]}" web node --import tsx src/cli/index.ts templates "${ARGS[@]}" || rc=$?
exec 9>&- 8>&-
(( rc == 0 )) || exit "$rc"

# De vuelta a la carpeta de trabajo: copia a un temporal y `mv` (no sigue un enlace que apareciera).
volver() { # archivo de salida/ → carpeta de trabajo
  local src="$RUN/salida/$1" tmp="$WORK/.$1.$$"
  [[ -f "$src" && ! -L "$src" ]] || { echo "el CLI no dejó $1" >&2; exit 1; }
  cp -- "$src" "$tmp"; chmod 600 "$tmp"; mv -f -- "$tmp" "$WORK/$1"
}
case "$MODO" in
  export | preview)
    install -d -m 700 "$WORK_ROOT" "$WORK_ROOT/$INST" "$WORK"
    if [[ "$MODO" == export ]]; then volver plantilla.txt; volver datos.json; else volver prueba.pdf; fi
    echo "listo: $WORK"
    ;;
esac
