#!/usr/bin/env bash
# sql-a-csv.sh sobre el mini volcado sintético produce los CSV esperados. Requiere Docker.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")/.." && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
command -v docker > /dev/null || { echo "omitida: sin docker"; exit 0; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
bash "$AQUI/sql-a-csv.sh" "$AQUI/recetas/villanov/prueba.sql" "$AQUI/recetas/villanov" "$tmp/out" > /dev/null
for f in clientes eventos lineas abonos gastos; do
  diff -u "$AQUI/recetas/villanov/esperado/$f.csv" "$tmp/out/$f.csv"
done
cmp "$AQUI/recetas/villanov/mapa.json" "$tmp/out/mapa.json"
[[ "$(stat -c %a "$tmp/out" 2>/dev/null || stat -f %Lp "$tmp/out")" == 700 ]]
[[ -z "$(docker ps -aq --filter name=citaagil-import-)" ]]

# De extremo a extremo: `import check` lee esa salida sin error fatal (0 = limpio, 3 = con avisos).
# Solo donde hay node y dependencias (no en el contenedor bash:5).
if command -v node > /dev/null && [[ -d "$RAIZ/node_modules" ]]; then
  set +e
  (cd "$RAIZ" && node --import tsx src/cli/index.ts import check --dir "$tmp/out" > /dev/null)
  rc=$?
  set -e
  [[ $rc == 0 || $rc == 3 ]] || { echo "import check salió con $rc"; exit 1; }
fi
