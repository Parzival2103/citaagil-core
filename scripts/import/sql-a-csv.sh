#!/usr/bin/env bash
# Convierte un volcado MySQL/MariaDB a los CSV canónicos del importador (diseño §1.1). Corre EN LA MAC.
# Uso: sql-a-csv.sh <volcado.sql> <carpeta-receta> <salida>
# Levanta una MariaDB desechable, carga el volcado, corre cada <archivo>.sql de la receta y la borra.
set -euo pipefail
[[ $# -eq 3 ]] || { sed -n '3p' "$0" >&2; exit 2; }
VOLCADO="$1"; RECETA="$2"; SALIDA="$3"
[[ -f "$VOLCADO" && -d "$RECETA" ]] || { echo "no existe el volcado o la receta" >&2; exit 2; }
[[ -f "$RECETA/mapa.json" ]] || { echo "falta mapa.json en la receta" >&2; exit 2; }
AQUI="$(cd "$(dirname "$0")" && pwd)"
IMAGEN="mariadb:11.4.4"
NOMBRE="citaagil-import-$$"
# Los CSV llevan datos personales: carpeta 0700 y archivos 0600.
umask 077
mkdir -p "$SALIDA"; chmod 700 "$SALIDA"
trap 'docker rm -f -v "$NOMBRE" > /dev/null 2>&1 || true' EXIT
# Sin red: el contenedor solo se usa con `docker exec`. Sin modo estricto: un volcado de un servidor
# viejo trae valores que el modo estricto de 11.4 rechaza al cargarlo (fechas y textos sin validar).
docker run -d --name "$NOMBRE" --network none -e MARIADB_ROOT_PASSWORD=desechable -e MARIADB_DATABASE=origen \
  "$IMAGEN" --sql-mode=NO_ENGINE_SUBSTITUTION > /dev/null
# Se espera por TCP: el servidor temporal de la inicialización usa --skip-networking y se apaga al terminar;
# cargar contra él cortaría la carga a la mitad.
listo=0
for _ in $(seq 1 90); do
  if docker exec "$NOMBRE" mariadb --protocol=tcp -h127.0.0.1 -uroot -pdesechable -e 'SELECT 1' origen > /dev/null 2>&1; then
    listo=1; break
  fi
  sleep 1
done
[[ $listo == 1 ]] || { echo "la MariaDB desechable no arrancó" >&2; exit 1; }
SQL=(docker exec -i "$NOMBRE" mariadb -uroot -pdesechable --default-character-set=utf8mb4)
"${SQL[@]}" origen < "$VOLCADO"
for q in "$RECETA"/{clientes,eventos,lineas,abonos,gastos}.sql; do
  [[ -f "$q" ]] || continue
  nombre="$(basename "$q" .sql)"
  # --batch da TSV con \t y escapa \n como \\n; tsv-a-csv lo pasa a CSV RFC 4180.
  "${SQL[@]}" --batch --raw=false origen < "$q" | python3 -I "$AQUI/tsv-a-csv.py" > "$SALIDA/$nombre.csv"
done
cp "$RECETA/mapa.json" "$SALIDA/mapa.json"
echo "CSV en $SALIDA"
