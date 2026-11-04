#!/usr/bin/env bash
set -euo pipefail
H="$(cd "$(dirname "$0")" && pwd)"; tmp="$(mktemp -d)"; trap 'kill $srv 2>/dev/null; rm -rf "$tmp"' EXIT
mkdir -p "$tmp/sano/api" "$tmp/respaldos/sano/diarios"
echo '{"status":"ok"}' > "$tmp/sano/api/health"
touch "$tmp/respaldos/sano/diarios/db-20990101T000000Z.dump"
php -S 127.0.0.1:8765 -t "$tmp" > /dev/null 2>&1 & srv=$!; sleep 1
cp "$H/vigia.php" "$tmp/"; date +%s > "$tmp/vigia-latido.txt"
cat > "$tmp/vigia.ini" <<EOF
[vigia]
token_latido = t
resumen_hora = 25
[green_api]
url = http://127.0.0.1:1
instancia = x
token = x
chat_id = x
[respaldos]
ruta = $tmp/respaldos
[instalaciones]
sano = http://127.0.0.1:8765/sano
caido = http://127.0.0.1:8765/caido
EOF
php "$tmp/vigia.php" --prueba > "$tmp/1.txt"; if grep -q 'FALLA' "$tmp/1.txt"; then echo "corrida 1 avisó antes de la segunda falla" >&2; exit 1; fi   # primera falla: espera la segunda
php "$tmp/vigia.php" --prueba > "$tmp/2.txt"; grep -q 'FALLA caido' "$tmp/2.txt"; if grep -q 'sano' "$tmp/2.txt"; then echo "corrida 2 habló de una instalación sana" >&2; exit 1; fi
grep -q 'sin respaldo' "$tmp/2.txt"        # «caido» no tiene respaldos en la carpeta
echo $(( $(date +%s) - 1000 )) > "$tmp/vigia-latido.txt"; touch -d '-20 min' "$tmp/vigia-latido.txt"
php "$tmp/vigia.php" --prueba > "$tmp/3.txt"; grep -q 'latido' "$tmp/3.txt"
