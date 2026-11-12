#!/usr/bin/env bash
# landing-remote.sh con un doble de docker: borra la carpeta de la corrida salga bien o mal, le da el uid
# del contenedor y toma `.ops.lock` mientras corre `compose run`; `unpublish` no exige carpeta (diseño §6).
# shellcheck disable=SC2016 # los $1 y $2 son del `sh -c` que registra el doble, no de esta prueba
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/ops/lib" "$tmp/bin" "$tmp/srv/demo" "$tmp/land"
cp "$OPS/landing-remote.sh" "$tmp/ops/"
cp "$OPS/lib/comun.sh" "$tmp/ops/lib/"
: > "$tmp/srv/demo/.env"
export LANDING_ROOT="$tmp/land" CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/sin-staging" CITAAGIL_ESTADO="$tmp/estado"
export TESTIGO="$tmp/testigo"
# chown a otro uid solo funciona como root (el contenedor bash:5 y el VPS). Sin root (CI), el uid y el
# grupo propios: el grupo principal de `runner` no es su uid.
if [[ "$(id -u)" == 0 ]]; then
  export CONTENEDOR_UID=4242
else
  CONTENEDOR_UID="$(id -u)"; CONTENEDOR_GID="$(id -g)"; export CONTENEDOR_UID CONTENEDOR_GID
fi

# Doble de docker: en `compose … run` anota los argumentos, el dueño y el modo de la carpeta montada (si
# hay) y si `.ops.lock` está tomado; con DOCKER_FALLA=1 sale con 1.
cat > "$tmp/bin/docker" <<'DOBLE'
#!/usr/bin/env bash
case " $* " in *" run "*) ;; *) exit 0 ;; esac
: > "$TESTIGO.run"
echo "args $*" >> "$TESTIGO.args"
[[ "${DOCKER_FALLA:-}" == 1 ]] && exit 1
prev=""; montada=""
for a in "$@"; do [[ "$prev" == -v ]] && montada="${a%%:*}"; prev="$a"; done
if [[ -n "$montada" ]]; then echo "dueño $(stat -c %u:%g "$montada") modo $(stat -c %a "$montada")" >> "$TESTIGO"; fi
if flock -n "$PWD/.ops.lock" true; then echo "candado libre" >> "$TESTIGO"; else echo "candado tomado" >> "$TESTIGO"; fi
exit 0
DOBLE
chmod +x "$tmp/bin/docker"
export PATH="$tmp/bin:$PATH"

n=0
corrida() { # modo → prepara una corrida nueva (salvo unpublish), la ejecuta y deja rc y C
  n=$((n + 1)); C="20261111T0000$(printf %02d "$n")Z"
  mkdir -p "$LANDING_ROOT/demo/$C/fotos"; echo '{}' > "$LANDING_ROOT/demo/$C/contenido.json"
  rm -f "$TESTIGO" "$TESTIGO.run" "$TESTIGO.args"
  local arg="$C"; [[ "$1" != unpublish ]] || arg=-
  set +e; bash "$tmp/ops/landing-remote.sh" demo "$arg" "$1" 'Ana Operadora' > "$tmp/out" 2> "$tmp/err"; rc=$?; set -e
}
DUENO="dueño $CONTENEDOR_UID:${CONTENEDOR_GID:-$CONTENEDOR_UID} modo 700"

# 1. dry-run: la carpeta se borra al terminar; era del uid del contenedor, en 0700, y el candado estaba tomado.
corrida dry-run
[[ $rc == 0 ]]
[[ ! -e "$LANDING_ROOT/demo/$C" ]]
grep -qxF "$DUENO" "$TESTIGO"
grep -qxF 'candado tomado' "$TESTIGO"
grep -qF 'landing load --dir /landing "--$1" --operator "$2" _ dry-run Ana Operadora' "$TESTIGO.args"

# 2. docker falla: la carpeta también se borra y el código no es 0.
DOCKER_FALLA=1 corrida apply
[[ $rc != 0 ]]
[[ -e "$TESTIGO.run" ]]
[[ ! -e "$LANDING_ROOT/demo/$C" ]]

# 3. unpublish no exige carpeta, toma el candado y no monta nada.
corrida unpublish
rm -rf "$LANDING_ROOT/demo"
rm -f "$TESTIGO" "$TESTIGO.run" "$TESTIGO.args"
set +e; bash "$tmp/ops/landing-remote.sh" demo - unpublish 'Ana Operadora' > /dev/null 2>&1; rc=$?; set -e
[[ $rc == 0 && -e "$TESTIGO.run" ]]
grep -qxF 'candado tomado' "$TESTIGO"
if grep -q 'dueño' "$TESTIGO"; then echo "unpublish montó una carpeta"; exit 1; fi
grep -qF 'landing unpublish --operator "$1" _ Ana Operadora' "$TESTIGO.args"

# 4. Argumentos: corrida con `..` o modo raro no llegan a docker; con rutas válidas se borra la carpeta.
rm -f "$TESTIGO.run"; mkdir -p "$LANDING_ROOT/demo"
set +e; bash "$tmp/ops/landing-remote.sh" demo .. dry-run op > /dev/null 2>&1; rc=$?; set -e
[[ $rc == 2 && -d "$LANDING_ROOT/demo" && ! -e "$TESTIGO.run" ]]
corrida otro; [[ $rc == 2 && ! -e "$TESTIGO.run" && ! -e "$LANDING_ROOT/demo/$C" ]]
n=$((n + 1)); C="20261111T0000$(printf %02d "$n")Z"; mkdir -p "$LANDING_ROOT/nadie/$C"
set +e; bash "$tmp/ops/landing-remote.sh" nadie "$C" dry-run op > /dev/null 2>&1; rc=$?; set -e
[[ $rc == 2 && ! -e "$TESTIGO.run" && ! -e "$LANDING_ROOT/nadie/$C" ]]
