#!/usr/bin/env bash
# baja-remote.sh con dobles: confirmación, orden de pasos, respaldo final, baja a medias y sin secretos (diseño §3.2).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/staging" CITAAGIL_ESTADO="$tmp/estado"
export ALTA_LOG="$tmp/altas.log" ALERTA_ARCHIVO="$tmp/alertas" LLAMADAS="$tmp/llamadas" ALTA_DOBLES="$OPS/tests/alta-dobles.sh"
mkdir -p "$CITAAGIL_ROOT" "$CITAAGIL_ESTADO"
baja() { : > "$LLAMADAS"; set +e; out="$(bash "$OPS/baja-remote.sh" "$@" 2>&1)"; rc=$?; set -e; }
ultima() { tail -n 1 <<< "$out"; }
llamo() { grep -qx "$1" "$LLAMADAS"; }
no() { if "$@"; then echo "debió fallar: $*"; exit 1; fi; }
alertas() { grep -c "$1" "$ALERTA_ARCHIVO" 2>/dev/null || true; }
# Instalación de prueba: .env con una contraseña falsa, dominios y estado.
crear() {
  mkdir -p "$CITAAGIL_ROOT/prueba/backups"
  printf 'APP_URL=https://vns.ejemplo.com\nWEB_PORT=3100\nCOMPOSE_PROJECT_NAME=prueba\nPOSTGRES_PASSWORD=secreto-de-prueba\n' > "$CITAAGIL_ROOT/prueba/.env"
  printf 'canonico vns.ejemplo.com\nalias www.vns.ejemplo.com\n' > "$CITAAGIL_ROOT/prueba/dominios.txt"
  : > "$CITAAGIL_ESTADO/prueba.app"
}
crear

# 1. Sin --confirmar, o con otro nombre: uso (2) y sin llamadas.
baja prueba; [[ $rc == 2 && ! -s "$LLAMADAS" ]]
baja --confirmar otra prueba; [[ $rc == 2 && ! -s "$LLAMADAS" ]]

# 2. Nombres reservados.
baja --confirmar staging staging; [[ $rc == 2 ]]
baja --confirmar staging-uno staging-uno; [[ $rc == 2 ]]
baja --confirmar citaagil-x citaagil-x; [[ $rc == 2 ]]

# 3. La carpeta no existe.
baja --confirmar fantasma fantasma; [[ $rc == 3 ]]; [[ ! -s "$LLAMADAS" ]]

# 4. Simulación: lista lo que se borraría y no llama a nada.
baja --dry-run --confirmar prueba prueba
[[ $rc == 0 && ! -s "$LLAMADAS" ]]
grep -q 'vns.ejemplo.com' <<< "$out"; grep -q 'www.vns.ejemplo.com' <<< "$out"
grep -q 'contenedores y volúmenes de prueba' <<< "$out"
grep -q 'último respaldo: nunca' <<< "$out"; grep -q 'respaldo final: sí' <<< "$out"
[[ -f "$CITAAGIL_ROOT/prueba/.env" && ! -e "$CITAAGIL_ROOT/prueba/.baja" ]]

# 9 (parte 1). La salida no trae el .env ni contraseñas (se revisa también tras la baja real).
no grep -q 'secreto-de-prueba' <<< "$out"

# 5. Baja real sin respaldos previos.
baja --confirmar prueba prueba
[[ $rc == 0 && "$(ultima)" == "RESULTADO: baja lista"* ]]
diff "$LLAMADAS" - <<'ESPERADO'
respaldo_final
vigia_quitar prueba
sitio_borrar vns.ejemplo.com
sitio_borrar www.vns.ejemplo.com
dc down -v --remove-orphans
ESPERADO
[[ ! -e "$CITAAGIL_ROOT/prueba" ]]; compgen -G "$CITAAGIL_ESTADO/prueba.*" > /dev/null && { echo "quedó estado"; exit 1; }
[[ "$(alertas 'BAJA prueba')" == 1 ]]
no grep -q 'secreto-de-prueba' <<< "$out"; no grep -q 'secreto-de-prueba' "$ALTA_LOG" "$ALERTA_ARCHIVO"

# 6. Con respaldos previos, si el final falla no se toca nada.
crear; touch -d '2020-01-01' "$CITAAGIL_ROOT/prueba/backups/ULTIMA_SUBIDA"
FALLA_EN=respaldo_final baja --confirmar prueba prueba
[[ $rc == 4 ]]
no llamo vigia_quitar prueba; no grep -q '^sitio_borrar' "$LLAMADAS"; no grep -q '^dc' "$LLAMADAS"
[[ -f "$CITAAGIL_ROOT/prueba/.env" && ! -e "$CITAAGIL_ROOT/prueba/.baja" ]]
grep -q 'FALLA baja prueba' "$ALERTA_ARCHIVO"

# 7. Sin respaldos previos, el final que falla no detiene la baja.
rm -rf "$CITAAGIL_ROOT/prueba"; crear
FALLA_EN=respaldo_final baja --confirmar prueba prueba
[[ $rc == 0 ]]; grep -q 'sin respaldo final' <<< "$out"; [[ ! -e "$CITAAGIL_ROOT/prueba" ]]

# 8. Baja a medias y reintento: no repite el respaldo final.
crear
FALLA_EN=sitio_borrar baja --confirmar prueba prueba
[[ $rc == 4 && -e "$CITAAGIL_ROOT/prueba/.baja" && -f "$CITAAGIL_ROOT/prueba/.env" ]]
baja --confirmar prueba prueba
[[ $rc == 0 && ! -e "$CITAAGIL_ROOT/prueba" ]]
no llamo respaldo_final; llamo 'vigia_quitar prueba'

# 9. Ni la bitácora ni las alertas llevan contraseñas.
no grep -q 'secreto-de-prueba' "$ALTA_LOG" "$ALERTA_ARCHIVO"

# 10. Con marcas previas, un respaldo que sale 0 pero no sube al hosting no cuenta: nada se toca.
crear; touch -d '2020-01-01' "$CITAAGIL_ROOT/prueba/backups/ULTIMA_SUBIDA"
RESPALDO_NO_SUBE=1 baja --confirmar prueba prueba
[[ $rc == 4 && "$out" == *"no llegó al hosting"* ]]
no llamo vigia_quitar prueba; no grep -q '^sitio_borrar' "$LLAMADAS"; no grep -q '^dc' "$LLAMADAS"
[[ -f "$CITAAGIL_ROOT/prueba/.env" && ! -e "$CITAAGIL_ROOT/prueba/.baja" ]]
rm -rf "$CITAAGIL_ROOT/prueba"

# 11. Carpeta con solo .baja (rm -rf a medias): sin WEB_PORT no se comprueba nada; vigía, sitios y dc ya se hicieron.
mkdir -p "$CITAAGIL_ROOT/prueba"; touch "$CITAAGIL_ROOT/prueba/.baja"
baja --confirmar prueba prueba
[[ $rc == 0 && ! -e "$CITAAGIL_ROOT/prueba" ]]; no grep -q '^dc' "$LLAMADAS"; no llamo respaldo_final
no grep -q '^vigia_quitar' "$LLAMADAS"; no grep -q '^sitio_borrar' "$LLAMADAS"

# 12. Sin dominios.txt, el sitio sale del host de APP_URL.
crear; rm "$CITAAGIL_ROOT/prueba/dominios.txt"; sed -i.b 's|^APP_URL=.*|APP_URL=https://vieja.ejemplo.com/|' "$CITAAGIL_ROOT/prueba/.env"
baja --confirmar prueba prueba
[[ $rc == 0 ]]; llamo 'sitio_borrar vieja.ejemplo.com'

# 13. Opción sin valor: uso (2).
baja prueba --confirmar; [[ $rc == 2 ]]
baja prueba --operador; [[ $rc == 2 ]]

# 14. Un sitio de CloudPanel con otro puerto no es de este cliente: alto (3), también en simulación.
sin_efectos() { no llamo vigia_quitar prueba; no grep -q '^sitio_borrar' "$LLAMADAS"; no grep -q '^dc' "$LLAMADAS"; no llamo respaldo_final; }
crear
SITIOS="www.vns.ejemplo.com=http://127.0.0.1:3100 vns.ejemplo.com=http://127.0.0.1:3999" baja --confirmar prueba prueba
[[ $rc == 3 && "$out" == *"vns.ejemplo.com es un sitio de CloudPanel que no es de prueba"* ]]; sin_efectos
[[ -f "$CITAAGIL_ROOT/prueba/.env" && ! -e "$CITAAGIL_ROOT/prueba/.baja" ]]
SITIOS="vns.ejemplo.com=http://127.0.0.1:3999" baja --dry-run --confirmar prueba prueba
[[ $rc == 3 ]]; sin_efectos
# Con el mismo puerto sí es suyo.
SITIOS="vns.ejemplo.com=http://127.0.0.1:3100 www.vns.ejemplo.com=http://127.0.0.1:3100" baja --confirmar prueba prueba
[[ $rc == 0 ]]; llamo 'sitio_borrar vns.ejemplo.com'

# 15. El proyecto de Docker del .env debe ser la carpeta.
crear; sed -i.b 's|^COMPOSE_PROJECT_NAME=.*|COMPOSE_PROJECT_NAME=otro|' "$CITAAGIL_ROOT/prueba/.env"
baja --confirmar prueba prueba
[[ $rc == 3 && "$out" == *"el proyecto de Docker de $CITAAGIL_ROOT/prueba es otro, no prueba"* ]]; sin_efectos
baja --dry-run --confirmar prueba prueba; [[ $rc == 3 ]]
sed -i.b '/^COMPOSE_PROJECT_NAME=/d' "$CITAAGIL_ROOT/prueba/.env"   # sin la variable, vale el nombre de la carpeta
baja --dry-run --confirmar prueba prueba; [[ $rc == 0 ]]

# 16. Un dominio inválido (APP_URL con puerto o ruta, sin dominios.txt) no se interpola en nada: alto (3).
crear; rm "$CITAAGIL_ROOT/prueba/dominios.txt"
sed -i.b 's|^APP_URL=.*|APP_URL=https://vns.ejemplo.com:8443|' "$CITAAGIL_ROOT/prueba/.env"
baja --confirmar prueba prueba; [[ $rc == 3 ]]; sin_efectos
sed -i.b "s|^APP_URL=.*|APP_URL=https://vns.ejemplo.com/ruta|" "$CITAAGIL_ROOT/prueba/.env"
baja --confirmar prueba prueba; [[ $rc == 3 ]]; sin_efectos
[[ -f "$CITAAGIL_ROOT/prueba/.env" ]]

# 17. Con el candado de altas y cambios de dominio tomado por otro, la baja se detiene sin tocar nada.
crear
exec 7>"$CITAAGIL_ESTADO/.alta.lock"; flock -n 7
baja --confirmar prueba prueba
exec 7>&-
[[ $rc == 3 && "$out" == *"otra alta o cambio de dominio en curso"* ]]
no llamo vigia_quitar prueba; no grep -q '^sitio_borrar' "$LLAMADAS"; no grep -q '^dc' "$LLAMADAS"
baja --confirmar prueba prueba; [[ $rc == 0 && ! -e "$CITAAGIL_ROOT/prueba" ]]
