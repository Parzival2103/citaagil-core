#!/usr/bin/env bash
# importar-remote.sh con dobles de docker y backup.sh: borra la carpeta de la corrida salga bien o mal,
# separa el reporte del log, respalda antes del candado y no carga si el respaldo falla (diseño §1.1, §6).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
# backup.sh se llama como "$OPS/backup.sh": la prueba corre una copia del script desde un OPS temporal
# con lib/comun.sh y el doble de backup.sh. Los reales no se tocan.
mkdir -p "$tmp/ops/lib" "$tmp/bin" "$tmp/srv/demo" "$tmp/imp"
cp "$OPS/importar-remote.sh" "$tmp/ops/"
cp "$OPS/lib/comun.sh" "$tmp/ops/lib/"
: > "$tmp/srv/demo/.env"
export IMPORT_ROOT="$tmp/imp" CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/sin-staging" CITAAGIL_ESTADO="$tmp/estado"
export TESTIGO="$tmp/testigo"
# chown a otro uid solo funciona como root (el contenedor bash:5 y el VPS). Sin root (CI), el uid y el
# grupo propios: el grupo principal de `runner` no es su uid.
if [[ "$(id -u)" == 0 ]]; then
  export CONTENEDOR_UID=4242
else
  CONTENEDOR_UID="$(id -u)"; CONTENEDOR_GID="$(id -g)"; export CONTENEDOR_UID CONTENEDOR_GID
fi

# Doble de docker: en `compose … run` anota el dueño y el modo de la carpeta montada y si `.ops.lock`
# está tomado; con DOCKER_FALLA=1 sale con 1 sin imprimir nada.
cat > "$tmp/bin/docker" <<'DOBLE'
#!/usr/bin/env bash
case " $* " in *" run "*) ;; *) exit 0 ;; esac
: > "$TESTIGO.run"
[[ "${DOCKER_FALLA:-}" == 1 ]] && exit 1
prev=""; montada=""
for a in "$@"; do [[ "$prev" == -v ]] && montada="${a%%:*}"; prev="$a"; done
echo "dueño $(stat -c %u:%g "$montada") modo $(stat -c %a "$montada")" >> "$TESTIGO"
if flock -n "$PWD/.ops.lock" true; then echo "candado libre" >> "$TESTIGO"; else echo "candado tomado" >> "$TESTIGO"; fi
echo '{"level":40,"msg":"aviso"}'
echo '{"v":1,"runId":"r","conteos":{}}'
exit 3
DOBLE
# Doble de backup.sh: anota que corrió; falla si el candado ya está tomado o si BACKUP_FALLA=1.
cat > "$tmp/ops/backup.sh" <<'DOBLE'
#!/usr/bin/env bash
: > "$TESTIGO.backup"
flock -n "$1/.ops.lock" true || { echo "backup: candado tomado" >&2; exit 1; }
[[ "${BACKUP_FALLA:-}" == 1 ]] && exit 1
exit 0
DOBLE
chmod +x "$tmp/bin/docker" "$tmp/ops/backup.sh"
export PATH="$tmp/bin:$PATH"

n=0
corrida() { # modo → prepara una corrida nueva, la ejecuta y deja rc, out, err
  n=$((n + 1)); C="20261111T0000$(printf %02d "$n")Z"
  mkdir -p "$IMPORT_ROOT/demo/$C"; echo 'clave' > "$IMPORT_ROOT/demo/$C/eventos.csv"; echo '{}' > "$IMPORT_ROOT/demo/$C/mapa.json"
  rm -f "$TESTIGO" "$TESTIGO.run" "$TESTIGO.backup"
  set +e; bash "$tmp/ops/importar-remote.sh" demo "$C" "$1" 'Ana Operadora' > "$tmp/out" 2> "$tmp/err"; rc=$?; set -e
}
REP="$IMPORT_ROOT/demo/reportes"

# 1. dry-run: la carpeta se borra; el reporte es solo la línea {"v":1,…} en 600; el log va a stderr.
corrida dry-run
[[ $rc == 3 ]]
[[ ! -e "$IMPORT_ROOT/demo/$C" ]]
[[ "$(cat "$REP/$C.json")" == '{"v":1,"runId":"r","conteos":{}}' ]]
[[ "$(stat -c %a "$REP/$C.json")" == 600 ]]
[[ ! -e "$REP/$C.salida" ]]
grep -qxF '{"level":40,"msg":"aviso"}' "$tmp/err"
if grep -qF '"level"' "$tmp/out"; then echo "el log salió por stdout"; exit 1; fi
grep -qxF "reporte: $REP/$C.json" "$tmp/out"
[[ ! -e "$TESTIGO.backup" ]]

# 2. Durante el `compose run`, la carpeta era del uid del contenedor, en 0700, y el candado estaba tomado.
grep -qxF "dueño $CONTENEDOR_UID:${CONTENEDOR_GID:-$CONTENEDOR_UID} modo 700" "$TESTIGO"
grep -qxF 'candado tomado' "$TESTIGO"

# 3. docker falla sin imprimir: la carpeta también se borra, sale 1 y no queda reporte ni salida.
DOCKER_FALLA=1 corrida dry-run
[[ $rc == 1 ]]
[[ -e "$TESTIGO.run" ]]
[[ ! -e "$IMPORT_ROOT/demo/$C" ]]
grep -qF 'la corrida no dejó reporte' "$tmp/err"
[[ ! -e "$REP/$C.json" && ! -e "$REP/$C.salida" ]]

# 4. apply con respaldo fallido: no se invoca docker run y la carpeta se borra.
BACKUP_FALLA=1 corrida apply
[[ $rc == 1 ]]
[[ -e "$TESTIGO.backup" && ! -e "$TESTIGO.run" ]]
grep -qF 'el respaldo previo falló' "$tmp/err"
[[ ! -e "$IMPORT_ROOT/demo/$C" ]]

# 5. apply: el respaldo corre antes de que el script tome el candado (el doble falla si está tomado).
corrida apply
[[ $rc == 3 ]]
[[ -e "$TESTIGO.backup" && -e "$TESTIGO.run" ]]
grep -qxF 'candado tomado' "$TESTIGO"
[[ ! -e "$IMPORT_ROOT/demo/$C" ]]

# Argumentos: corrida con `..`, modo raro o instalación inexistente no llegan a docker.
set +e; bash "$tmp/ops/importar-remote.sh" demo .. dry-run op > /dev/null 2>&1; rc=$?; set -e
[[ $rc == 2 && -d "$IMPORT_ROOT/demo" ]]
# Con rutas válidas, un modo raro o argumentos de menos también borran la carpeta.
corrida otro; [[ $rc == 2 && ! -e "$TESTIGO.run" && ! -e "$IMPORT_ROOT/demo/$C" ]]
n=$((n + 1)); C="20261111T0000$(printf %02d "$n")Z"; mkdir -p "$IMPORT_ROOT/demo/$C"
set +e; bash "$tmp/ops/importar-remote.sh" demo "$C" > /dev/null 2>&1; rc=$?; set -e
[[ $rc == 2 && ! -e "$IMPORT_ROOT/demo/$C" ]]
n=$((n + 1)); C="20261111T0000$(printf %02d "$n")Z"; mkdir -p "$IMPORT_ROOT/nadie/$C"; rm -f "$TESTIGO.run"
set +e; bash "$tmp/ops/importar-remote.sh" nadie "$C" dry-run op > /dev/null 2>&1; rc=$?; set -e
[[ $rc == 2 && ! -e "$TESTIGO.run" && ! -e "$IMPORT_ROOT/nadie/$C" ]]
