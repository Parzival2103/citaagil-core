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
zona = UTC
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
no() { if grep -q "$1" "$2"; then echo "$3" >&2; cat "$2" >&2; exit 1; fi; }
# shellcheck disable=SC2016 # el $argv es de PHP, no de bash
json() { php -r 'echo json_encode(json_decode(file_get_contents($argv[1]), true)[$argv[2]] ?? null);' "$tmp/$1" "$2"; }
# Instalaciones vistas hace 2 días: la regla de respaldos de siempre, sin la gracia de una alta nueva.
echo "{\"vista\":{\"sano\":$(( $(date +%s) - 172800 )),\"caido\":$(( $(date +%s) - 172800 ))}}" > "$tmp/vigia-estado.json"

php "$tmp/vigia.php" --prueba > "$tmp/1.txt"; no FALLA "$tmp/1.txt" 'corrida 1 avisó antes de la segunda falla'   # primera falla: espera la segunda
php "$tmp/vigia.php" --prueba > "$tmp/2.txt"
grep -q '\[Cita Ágil · caido · 127.0.0.1\] FALLA: no responde desde fuera' "$tmp/2.txt"   # cabecera con instalación y dominio
grep -q 'FALLA: sin respaldo' "$tmp/2.txt"                                                 # «caido» no tiene respaldos en la carpeta
no sano "$tmp/2.txt" 'corrida 2 habló de una instalación sana'
echo $(( $(date +%s) - 1000 )) > "$tmp/vigia-latido.txt"; touch -d '-20 min' "$tmp/vigia-latido.txt"
php "$tmp/vigia.php" --prueba > "$tmp/3.txt"; grep -q 'latido' "$tmp/3.txt"

# Recuperación: no manda nada y queda anotada para el resumen.
mkdir -p "$tmp/caido/api"; echo '{"status":"ok"}' > "$tmp/caido/api/health"
php "$tmp/vigia.php" --prueba > "$tmp/4.txt"; no OK "$tmp/4.txt" 'avisó OK al recuperarse'
json vigia-estado.json recuperadas | grep -q '"clave":"app.caido"'

# Instalación nueva, sin respaldos: 26 h de gracia desde que el vigía la ve.
echo 'nueva = http://127.0.0.1:8765/sano' >> "$tmp/vigia.ini"
php "$tmp/vigia.php" --prueba > "$tmp/5.txt"; php "$tmp/vigia.php" --prueba >> "$tmp/5.txt"
if grep 'nueva' "$tmp/5.txt" | grep -q 'sin respaldo'; then echo 'avisó de respaldos de una alta nueva' >&2; exit 1; fi

# Latido con datos: solo claves válidas; con token malo, 404 y nada cambia.
url='http://127.0.0.1:8765/vigia.php?latido=t&fallas=prueba.subida,mala..clave&recuperadas=prueba.resp:100:200'
[[ "$(curl -s -o /dev/null -w '%{http_code}' "$url")" == 204 ]]
[[ "$(json vigia-vps.json fallas)" == '["prueba.subida"]' ]]
[[ "$(json vigia-vps.json recuperadas)" == '[{"clave":"prueba.resp","desde":100,"hasta":200}]' ]]
cp "$tmp/vigia-vps.json" "$tmp/vps-antes.json"
[[ "$(curl -s -o /dev/null -w '%{http_code}' "${url/latido=t/latido=malo}")" == 404 ]]
cmp -s "$tmp/vigia-vps.json" "$tmp/vps-antes.json"

# Resumen único: fallas del vigía y del VPS, recuperaciones de 24 h y ningún OK; una vez al día.
sed -i "s/^resumen_hora = .*/resumen_hora = $(date -u +%H)/" "$tmp/vigia.ini"
php "$tmp/vigia.php" --prueba > "$tmp/6.txt"
[[ "$(grep -c 'Resumen:' "$tmp/6.txt")" == 1 ]]
grep 'Resumen:' "$tmp/6.txt" | grep 'prueba: subida al hosting atrasada' | grep -q 'Se recuperó en 24 h'
no OK "$tmp/6.txt" 'el resumen trae un OK'
php "$tmp/vigia.php" --prueba > "$tmp/7.txt"; no 'Resumen:' "$tmp/7.txt" 'repitió el resumen en el mismo día'

# Una instalación que sale de vigia.ini pierde su vista, sus cuentas y sus marcas.
sed -i '/^nueva = /d' "$tmp/vigia.ini"
php "$tmp/vigia.php" --prueba > /dev/null; no nueva "$tmp/vigia-estado.json" 'quedó el estado de una instalación retirada'
