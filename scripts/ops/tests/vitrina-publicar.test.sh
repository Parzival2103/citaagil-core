#!/usr/bin/env bash
# vitrina-publicar.sh: la simulación no abre el dominio; publicar sí, y solo si el DNS apunta.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
SCRIPT="$ROOT/scripts/ops/vitrina-publicar.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ROOT="$tmp/srv"
export CITAAGIL_ESTADO="$tmp/estado"
export VITRINA_WORK_ROOT="$tmp/work"
export VPS_IPV4=203.0.113.10
export VPS_IPV6=2001:db8::10
export TESTIGO="$tmp/testigo"
mkdir -p "$CITAAGIL_ESTADO" "$VITRINA_WORK_ROOT/luna" "$CITAAGIL_ROOT"
printf '{}\n' > "$VITRINA_WORK_ROOT/luna/contenido.json"
cat > "$tmp/dobles.sh" <<'EOF'
dns_apunta() { return 0; }
tomar_candado() { return 0; }
correr_cli() { printf 'cli %s\n' "$MODO" >> "$TESTIGO"; return "${CLI_RC:-0}"; }
levantar_web() { printf 'levantar\n' >> "$TESTIGO"; }
abrir_dominio() { printf 'abrir\n' >> "$TESTIGO"; }
asegurar_base() { printf 'base\n' >> "$TESTIGO"; }
EOF
export VITRINA_DOBLES="$tmp/dobles.sh"
img="ghcr.io/parzival2103/citaagil:main-26d6442"
args=(luna luna.prueba.test "Jardín de Luna" 80 America/Monterrey)

falla() { echo "FALLA: $*" >&2; exit 1; }

# Uso.
bash "$SCRIPT" >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 2 )) || falla "sin argumentos salió $rc"

# Sin contenido.
rm "$VITRINA_WORK_ROOT/luna/contenido.json"
bash "$SCRIPT" "${args[@]}" dry-run consola "$img" >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 3 )) || falla "sin contenido salió $rc"
grep -q 'contenido.json' "$tmp/out" || falla "no dijo que falta el contenido"
printf '{}\n' > "$VITRINA_WORK_ROOT/luna/contenido.json"

# Simulación: corre el CLI y no abre el dominio.
: > "$TESTIGO"
bash "$SCRIPT" "${args[@]}" dry-run consola "$img" >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 0 )) || falla "simulación salió $rc: $(cat "$tmp/out")"
grep -qx 'cli dry-run' "$TESTIGO" || falla "la simulación no corrió el CLI: $(cat "$TESTIGO")"
grep -q levantar "$TESTIGO" && falla "la simulación levantó la web"
grep -q abrir "$TESTIGO" && falla "la simulación abrió el dominio"
grep -q 'simulación: el dominio no se abrió' "$tmp/out" || falla "falta el RESULTADO de la simulación"
[[ ! -f "$VITRINA_WORK_ROOT/luna/ficha.json" ]] || falla "la simulación guardó la ficha"

# Publicar: prepara, levanta, carga y abre, en ese orden.
: > "$TESTIGO"
bash "$SCRIPT" "${args[@]}" apply consola "$img" >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 0 )) || falla "publicar salió $rc: $(cat "$tmp/out" "$tmp/err")"
grep -q 'publicada: https://luna.prueba.test' "$tmp/out" || falla "falta el RESULTADO"
grep -q '"dominio":"luna.prueba.test"' "$VITRINA_WORK_ROOT/luna/ficha.json" || falla "no guardó la ficha"
printf 'base\nlevantar\ncli apply\nabrir\n' > "$tmp/esperado"
cmp -s "$tmp/esperado" "$TESTIGO" || falla "orden: $(cat "$TESTIGO")"

# Un subdominio por vitrina. luna ya está en luna.prueba.test.
# shellcheck disable=SC2016  # se escribe literal en el doble
echo 'sitio_existe() { [[ "$1" == "${SITIO:-}" ]]; }' >> "$tmp/dobles.sh"
no_publica() { # nombre etiqueta dominio modo
  : > "$TESTIGO"
  bash "$SCRIPT" "$2" "$3" "Jardín" 80 America/Monterrey "$4" consola "$img" >"$tmp/out" 2>"$tmp/err"; rc=$?
  (( rc == 3 )) || falla "$1 salió $rc: $(cat "$tmp/out")"
  [[ ! -s "$TESTIGO" ]] || falla "$1 igual tocó: $(cat "$TESTIGO")"
}
export SITIO=luna.prueba.test
no_publica "cambiar de subdominio con el anterior en línea" luna nueva.prueba.test apply
no_publica "simular el cambio de subdominio" luna nueva.prueba.test dry-run
grep -q 'luna.prueba.test' "$tmp/out" || falla "no dijo cuál sigue en línea"

mkdir -p "$VITRINA_WORK_ROOT/sol"
printf '{}\n' > "$VITRINA_WORK_ROOT/sol/contenido.json"
no_publica "usar el subdominio de otra vitrina" sol luna.prueba.test apply
grep -q '«luna»' "$tmp/out" || falla "no dijo de quién es el subdominio"

# Si el anterior nunca llegó a abrirse, se puede corregir.
export SITIO=
bash "$SCRIPT" luna nueva.prueba.test "Jardín" 80 America/Monterrey apply consola "$img" >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 0 )) || falla "corregir un subdominio sin sitio salió $rc: $(cat "$tmp/out" "$tmp/err")"
grep -q '"dominio":"nueva.prueba.test"' "$VITRINA_WORK_ROOT/luna/ficha.json" || falla "no actualizó la ficha"

# Sin DNS no se toca la web.
cat > "$tmp/dobles.sh" <<'EOF'
dns_apunta() { echo "el registro A no apunta"; return 1; }
tomar_candado() { return 0; }
correr_cli() { printf 'cli %s\n' "$MODO" >> "$TESTIGO"; return 0; }
levantar_web() { printf 'levantar\n' >> "$TESTIGO"; }
abrir_dominio() { printf 'abrir\n' >> "$TESTIGO"; }
asegurar_base() { printf 'base\n' >> "$TESTIGO"; }
EOF
: > "$TESTIGO"
bash "$SCRIPT" "${args[@]}" apply consola "$img" >"$tmp/out" 2>"$tmp/err"; rc=$?
(( rc == 3 )) || falla "sin DNS salió $rc"
[[ ! -s "$TESTIGO" ]] || falla "sin DNS igual tocó la web: $(cat "$TESTIGO")"

echo "vitrina-publicar.test.sh OK"
