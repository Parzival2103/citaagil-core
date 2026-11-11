#!/usr/bin/env bash
# Ejecuta una corrida del importador EN EL SERVIDOR y borra sus archivos al terminar (diseño §1.1, §6).
# Uso: importar-remote.sh <instalacion> <corrida> <dry-run|apply> <operador>
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
INST="${1:-}"; CORRIDA="${2:-}"; MODO="${3:-}"; OPERADOR="${4:-}"
# Solo las rutas se validan antes del `trap` que borra: una instalación o corrida vacía o con `..`
# apuntaría el `rm -rf` a otra carpeta. Con rutas válidas, cualquier salida borra la carpeta (diseño §6).
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
[[ "$CORRIDA" =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || { echo "corrida inválida" >&2; exit 2; }
BASE="${IMPORT_ROOT:-/root/importaciones}/$INST"
CARPETA="$BASE/$CORRIDA"
trap 'rm -rf "$CARPETA"' EXIT
[[ $# -eq 4 ]] || { sed -n '3p' "$0" >&2; exit 2; }
[[ "$MODO" == dry-run || "$MODO" == apply ]] || { echo "modo inválido" >&2; exit 2; }
[[ -n "$OPERADOR" ]] || { echo "falta el operador" >&2; exit 2; }
[[ -d "$CARPETA" ]] || { echo "no existe $CARPETA" >&2; exit 2; }
DIR="$(dir_de "$INST")" || { echo "no existe la instalación $INST" >&2; exit 2; }
install -d -m 700 "$BASE/reportes"
# El contenedor corre como `node` (Dockerfile: `USER node`, uid 1000 en la imagen oficial): una carpeta
# 0700 de root montada tal cual da EACCES. Se le da al uid del contenedor y sigue en 0700; `/root` es
# 0700 de root, así que ningún usuario del servidor con ese uid llega a ella.
CONTENEDOR_UID="${CONTENEDOR_UID:-1000}"
CONTENEDOR_GID="${CONTENEDOR_GID:-$CONTENEDOR_UID}"
chown -R "$CONTENEDOR_UID:$CONTENEDOR_GID" "$CARPETA"
chmod 700 "$CARPETA"
if [[ "$MODO" == apply ]]; then
  # Antes del candado: `backup.sh` toma `.ops.lock` por su cuenta y esperaría a este mismo script.
  bash "$OPS/backup.sh" "$DIR" || { echo "el respaldo previo falló; no se carga" >&2; exit 1; }
fi
# Mismo candado que `upgrade`, `backup` y `restore`: nada cambia la imagen ni el esquema durante la corrida.
exec 9>"$DIR/.ops.lock"
flock -w 1800 9 || { echo "otra operación tiene el candado de $INST; intenta más tarde" >&2; exit 1; }
cd "$DIR"
SALIDA="$BASE/reportes/$CORRIDA.salida"
REPORTE="$BASE/reportes/$CORRIDA.json"
set +e
# shellcheck disable=SC2016 # $1 y $2 los expande el sh del contenedor
dc run --rm --no-deps -T -e OPERATOR="$OPERADOR" -v "$CARPETA:/import:ro" web \
  sh -c 'pnpm -s cli import run --dir /import --json "--$1" --operator "$2"' _ "$MODO" "$OPERADOR" \
  > "$SALIDA"
codigo=$?
set -e
# pino escribe en la misma salida estándar. El reporte es la última línea que empieza con
# `{"v":1,"runId":` (armarReporte pone esas dos claves primero). Lo demás (avisos del log, sin datos
# personales) va a la salida de errores.
grep -v '^{"v":1,"runId":' "$SALIDA" >&2 || true
umask 077
grep '^{"v":1,"runId":' "$SALIDA" | tail -n 1 > "$REPORTE" || true
rm -f "$SALIDA"
if [[ ! -s "$REPORTE" ]]; then
  rm -f "$REPORTE"
  echo "la corrida no dejó reporte (código $codigo)" >&2
  [[ $codigo -ne 0 ]] || codigo=1
  exit "$codigo"
fi
chmod 600 "$REPORTE"
# Resumen legible si el servidor tiene node (la consola lo usa); si no, basta la ruta del reporte.
# shellcheck disable=SC2016 # las plantillas `${…}` son de JavaScript
node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));for(const[e,c]of Object.entries(r.conteos))console.log(`${e}: entran ${c.entran}, rechazadas ${c.rechazadas}, avisos ${c.avisos}`);if(r.error)console.log(`error: ${r.error}`)' "$REPORTE" 2>/dev/null || true
echo "reporte: $REPORTE"
exit "$codigo"
