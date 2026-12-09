#!/usr/bin/env bash
# vitrina-baja.sh: no toca un dominio ajeno; la baja quita el sitio y la carpeta de trabajo.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
SCRIPT="$ROOT/scripts/ops/vitrina-baja.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ROOT="$tmp/srv"
export CITAAGIL_ESTADO="$tmp/estado"
export VITRINA_WORK_ROOT="$tmp/work"
export TESTIGO="$tmp/testigo"
mkdir -p "$CITAAGIL_ESTADO" "$VITRINA_WORK_ROOT/luna" "$CITAAGIL_ROOT/vitrina"
printf 'WEB_PORT=3199\n' > "$CITAAGIL_ROOT/vitrina/.env"
printf '{}\n' > "$VITRINA_WORK_ROOT/luna/contenido.json"
cat > "$tmp/dobles.sh" <<'EOF'
tomar_candado() { return 0; }
sitio_existe() { [[ "$1" == "$SITIO" ]]; }
sitio_proxy() { printf '%s' "$PROXY"; }
sitio_borrar() { printf 'borrar %s\n' "$1" >> "$TESTIGO"; }
quitar_publicada() { printf 'archivos %s\n' "$DOMINIO" >> "$TESTIGO"; }
EOF
export VITRINA_DOBLES="$tmp/dobles.sh"
export SITIO=luna.prueba.test
export PROXY=http://127.0.0.1:3199

falla() { echo "FALLA: $*" >&2; exit 1; }

bash "$SCRIPT" >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 2 )) || falla "sin argumentos salió $rc"

# Cada caso que no debe borrar: sale 3 y deja el sitio, los archivos y la carpeta.
no_borra() { # nombre dominio
  : > "$TESTIGO"
  bash "$SCRIPT" luna "$2" apply consola >"$tmp/out" 2>"$tmp/err"; rc=$?
  (( rc == 3 )) || falla "$1 salió $rc: $(cat "$tmp/out")"
  [[ ! -s "$TESTIGO" ]] || falla "$1 igual borró: $(cat "$TESTIGO")"
  [[ -d "$VITRINA_WORK_ROOT/luna" ]] || falla "$1 borró la carpeta"
}

# Sin ficha no consta qué subdominio es el de «luna».
no_borra "sin ficha" luna.prueba.test

printf '{"dominio":"luna.prueba.test"}\n' > "$VITRINA_WORK_ROOT/luna/ficha.json"
export SITIO=sol.prueba.test
no_borra "subdominio de otra vitrina" sol.prueba.test
no_borra "subdominio mal escrito" lnua.prueba.test

# Dominio de otra instalación: no se borra nada.
export SITIO=luna.prueba.test
export PROXY=http://127.0.0.1:3100
: > "$TESTIGO"
bash "$SCRIPT" luna luna.prueba.test dry-run consola >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 3 )) || falla "dominio ajeno salió $rc: $(cat "$tmp/out")"
[[ ! -s "$TESTIGO" ]] || falla "dominio ajeno igual borró: $(cat "$TESTIGO")"
[[ -d "$VITRINA_WORK_ROOT/luna" ]] || falla "dominio ajeno borró la carpeta"

# Simulación del sitio propio: no borra.
export PROXY=http://127.0.0.1:3199
: > "$TESTIGO"
bash "$SCRIPT" luna luna.prueba.test dry-run consola >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 0 )) || falla "simulación salió $rc: $(cat "$tmp/out")"
grep -q 'se quitaría https://luna.prueba.test' "$tmp/out" || falla "falta el RESULTADO"
[[ ! -s "$TESTIGO" ]] || falla "la simulación borró: $(cat "$TESTIGO")"
[[ -f "$VITRINA_WORK_ROOT/luna/contenido.json" ]] || falla "la simulación borró el trabajo"

# Baja: sitio, archivos y carpeta, en ese orden.
: > "$TESTIGO"
bash "$SCRIPT" luna luna.prueba.test apply consola >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 0 )) || falla "baja salió $rc: $(cat "$tmp/out" "$tmp/err")"
grep -q 'baja lista: https://luna.prueba.test' "$tmp/out" || falla "falta el RESULTADO"
printf 'borrar luna.prueba.test\narchivos luna.prueba.test\n' > "$tmp/esperado"
cmp -s "$tmp/esperado" "$TESTIGO" || falla "orden: $(cat "$TESTIGO")"
[[ ! -d "$VITRINA_WORK_ROOT/luna" ]] || falla "quedó la carpeta de trabajo"

echo "vitrina-baja.test.sh OK"
