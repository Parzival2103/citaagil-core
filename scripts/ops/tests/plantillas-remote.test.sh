#!/usr/bin/env bash
# plantillas-remote.sh con un doble de docker (diseño plantillas-documentos §7): valida cliente, tipo y
# modo; copia la carpeta de trabajo a una corrida que se borra siempre; corre el CLI con `compose run`
# dentro del candado de `cli_web`; export y preview dejan sus archivos en la carpeta de trabajo; propaga
# el código del CLI; rechaza enlaces simbólicos; sin turno en el candado sale 75.
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/ops/lib" "$tmp/bin" "$tmp/srv/demo" "$tmp/work" "$tmp/corridas"
cp "$OPS/plantillas-remote.sh" "$tmp/ops/"
cp "$OPS/lib/comun.sh" "$tmp/ops/lib/"
: > "$tmp/srv/demo/.env"
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/sin-staging" CITAAGIL_ESTADO="$tmp/estado"
export PLANTILLAS_WORK_ROOT="$tmp/work" PLANTILLAS_ROOT="$tmp/corridas" TESTIGO="$tmp/testigo"
CANDADO="$tmp/estado/.cli-demo.lock"; export CANDADO
if [[ "$(id -u)" == 0 ]]; then
  export CONTENEDOR_UID=4242
else
  CONTENEDOR_UID="$(id -u)"; CONTENEDOR_GID="$(id -g)"; export CONTENEDOR_UID CONTENEDOR_GID
fi

# Doble de docker: anota cada argumento en su línea (`$TESTIGO.argv`), el dueño y modo de las carpetas
# montadas, si el candado de cli_web está tomado y qué había en /plantilla. Simula el CLI: `export`
# escribe en /salida, `preview` deja /salida/prueba.pdf; sale con DOCKER_SALIDA (0).
cat > "$tmp/bin/docker" <<'DOBLE'
#!/usr/bin/env bash
case " $* " in *" run "*) ;; *) exit 0 ;; esac
printf '%s\n' "$@" > "$TESTIGO.argv"
: > "$TESTIGO"
prev=""; entrada=""; salida=""
for a in "$@"; do
  if [[ "$prev" == -v ]]; then
    case "$a" in
      *:/plantilla:ro) entrada="${a%%:*}" ;;
      *:/salida) salida="${a%%:*}" ;;
      *) echo "montaje raro $a" >> "$TESTIGO" ;;
    esac
  fi
  prev="$a"
done
for m in "$entrada" "$salida"; do
  [[ -n "$m" ]] && echo "montada $(stat -c %u:%g "$m") $(stat -c %a "$m")" >> "$TESTIGO"
done
[[ -n "$entrada" ]] && echo "entrada $(cd "$entrada" && ls | tr '\n' ' ')" >> "$TESTIGO"
if flock -n "$CANDADO" true; then echo "candado libre" >> "$TESTIGO"; else echo "candado tomado" >> "$TESTIGO"; fi
if flock -n "$PWD/.ops.lock" true; then echo "ops libre" >> "$TESTIGO"; else echo "ops tomado" >> "$TESTIGO"; fi
code="${DOCKER_SALIDA:-0}"
case " $* " in
  *" templates export "*) if [[ "$code" == 0 ]]; then echo 'Hola {{cliente.nombre}}' > "$salida/plantilla.txt"; echo '{"titulo":"Contrato"}' > "$salida/datos.json"; fi ;;
  *" templates preview "*) if [[ "$code" == 0 ]]; then echo '%PDF-falso' > "$salida/prueba.pdf"; fi ;;
esac
[[ "$code" == 0 ]] || echo "Tu plan no incluye documentos"
exit "$code"
DOBLE
chmod +x "$tmp/bin/docker"
export PATH="$tmp/bin:$PATH"

correr() { # args… → rc, $tmp/out, $tmp/err
  rm -f "$TESTIGO" "$TESTIGO.argv"
  set +e; bash "$tmp/ops/plantillas-remote.sh" "$@" > "$tmp/out" 2> "$tmp/err"; rc=$?; set -e
}
sin_docker() { [[ ! -e "$TESTIGO.argv" ]] || { echo "docker corrió y no debía"; exit 1; }; }
sin_corridas() { # ninguna corrida queda en disco
  if [[ -n "$(find "$PLANTILLAS_ROOT" -mindepth 2 -print -quit 2>/dev/null)" ]]; then
    echo "quedó una corrida:"; find "$PLANTILLAS_ROOT"; exit 1
  fi
}
argv_tiene() { # línea esperada en el argv del doble (una por argumento)
  grep -qxF -- "$1" "$TESTIGO.argv" || { echo "falta «$1» en:"; cat "$TESTIGO.argv"; exit 1; }
}
cola() { # los argumentos del CLI, desde `node`, unidos por espacios
  sed -n '/^node$/,$p' "$TESTIGO.argv" | paste -sd' ' -
}
DUENO="montada $CONTENEDOR_UID:${CONTENEDOR_GID:-$CONTENEDOR_UID} 700"
W="$PLANTILLAS_WORK_ROOT/demo"

# 1. Uso: argumentos de menos, cliente, tipo o modo inválidos, instalación que no existe → 2, sin docker.
correr demo contrato export; [[ $rc == 2 ]]; sin_docker
correr 'Demo' contrato export op; [[ $rc == 2 ]]; sin_docker
correr ../x contrato export op; [[ $rc == 2 ]]; sin_docker
correr demo contract export op; [[ $rc == 2 ]]; sin_docker
correr demo ../contrato export op; [[ $rc == 2 ]]; sin_docker
correr demo contrato borrar op; [[ $rc == 2 ]]; sin_docker
correr demo contrato apply ''; [[ $rc == 2 ]]; sin_docker
correr nadie contrato export op; [[ $rc == 2 ]]; sin_docker
sin_corridas

# 2. export: crea la carpeta de trabajo (0700), copia de vuelta los dos archivos, candado tomado.
correr demo contrato export 'Ana Operadora'
[[ $rc == 0 ]] || { cat "$tmp/err"; exit 1; }
[[ "$(cola)" == 'node --import tsx src/cli/index.ts templates export --kind contract --dir /salida' ]] || { cola; exit 1; }
argv_tiene '--profile'; argv_tiene 'run'; argv_tiene '--rm'; argv_tiene '--no-deps'; argv_tiene 'web'
grep -qxF "$DUENO" "$TESTIGO"
grep -qxF 'candado tomado' "$TESTIGO"
[[ "$(cat "$W/contrato/plantilla.txt")" == 'Hola {{cliente.nombre}}' ]]
[[ "$(cat "$W/contrato/datos.json")" == '{"titulo":"Contrato"}' ]]
[[ "$(stat -c %a "$W/contrato")" == 700 && "$(stat -c %a "$W")" == 700 ]]
[[ "$(stat -c %a "$W/contrato/plantilla.txt")" == 600 ]]
sin_corridas

# 3. export que falla: el código del CLI pasa tal cual, la carpeta de trabajo no cambia.
DOCKER_SALIDA=3 correr demo contrato export op
[[ $rc == 3 ]]
[[ "$(cat "$W/contrato/plantilla.txt")" == 'Hola {{cliente.nombre}}' ]]
sin_corridas

# 4. preview: monta la copia de solo lectura y la salida; deja prueba.pdf en la carpeta de trabajo.
mkdir -p "$W/recibo"; echo 'Recibo {{folio}}' > "$W/recibo/plantilla.txt"; echo '{"titulo":"Recibo"}' > "$W/recibo/datos.json"
correr demo recibo preview op
[[ $rc == 0 ]] || { cat "$tmp/err"; exit 1; }
[[ "$(cola)" == 'node --import tsx src/cli/index.ts templates preview --kind receipt --dir /plantilla --out /salida/prueba.pdf' ]] || { cola; exit 1; }
grep -qxF 'entrada datos.json plantilla.txt ' "$TESTIGO"
[[ "$(grep -c "^$DUENO$" "$TESTIGO")" == 2 ]]
[[ "$(cat "$W/recibo/prueba.pdf")" == '%PDF-falso' ]]
[[ "$(cat "$W/recibo/plantilla.txt")" == 'Recibo {{folio}}' ]]
sin_corridas

# 5. preview que falla: sale con el código del CLI y no queda un PDF viejo que confunda.
DOCKER_SALIDA=1 correr demo recibo preview op
[[ $rc == 1 && ! -e "$W/recibo/prueba.pdf" ]]
grep -qF 'Tu plan no incluye documentos' "$tmp/out"
sin_corridas

# 6. dry-run y apply: `load` con el operador como un solo argumento; el rechazo del CLI (Starter) pasa.
mkdir -p "$W/estado-de-cuenta"; echo 'Estado' > "$W/estado-de-cuenta/plantilla.txt"; echo '{}' > "$W/estado-de-cuenta/datos.json"
correr demo estado-de-cuenta dry-run 'Ana Operadora'
[[ $rc == 0 ]]
grep -qxF 'ops libre' "$TESTIGO"
[[ "$(cola)" == 'node --import tsx src/cli/index.ts templates load --kind statement --dir /plantilla --dry-run --operator Ana Operadora' ]] || { cola; exit 1; }
argv_tiene 'Ana Operadora'
if grep -q ':/salida$' "$TESTIGO.argv"; then echo "dry-run montó /salida"; exit 1; fi
correr demo estado-de-cuenta apply 'Ana Operadora'
[[ $rc == 0 ]]
argv_tiene '--apply'; argv_tiene 'Ana Operadora'
# apply toma también `.ops.lock` (el de upgrade): un publish no cae en la ventana en que upgrade restaura.
grep -qxF 'candado tomado' "$TESTIGO"
grep -qxF 'ops tomado' "$TESTIGO"
DOCKER_SALIDA=1 correr demo estado-de-cuenta apply op
[[ $rc == 1 ]]
grep -qF 'Tu plan no incluye documentos' "$tmp/out"
sin_corridas

# 7. Sin plantilla.txt o datos.json, preview/dry-run/apply no corren: 1 con un mensaje claro.
rm "$W/estado-de-cuenta/datos.json"
for m in preview dry-run apply; do
  correr demo estado-de-cuenta "$m" op; [[ $rc == 1 ]]; sin_docker
  grep -qF 'datos.json' "$tmp/err"
done
rm -rf "$W/estado-de-cuenta"
correr demo estado-de-cuenta apply op; [[ $rc == 1 ]]; sin_docker
sin_corridas

# 8. Enlaces simbólicos: un archivo, la carpeta del tipo o la del cliente → 1, sin docker.
ln -s /etc/passwd "$W/recibo/otro.txt"
correr demo recibo dry-run op; [[ $rc == 1 ]]; sin_docker
grep -qF 'enlace simbólico' "$tmp/err"
correr demo recibo export op; [[ $rc == 1 ]]; sin_docker
rm "$W/recibo/otro.txt"
mkdir -p "$tmp/fuera"; echo x > "$tmp/fuera/plantilla.txt"; echo '{}' > "$tmp/fuera/datos.json"
ln -s "$tmp/fuera" "$W/estado-de-cuenta"
correr demo estado-de-cuenta export op; [[ $rc == 1 ]]; sin_docker
[[ ! -e "$tmp/fuera/prueba.pdf" && "$(cat "$tmp/fuera/plantilla.txt")" == x ]]
rm "$W/estado-de-cuenta"
mv "$W" "$tmp/demo-real"; ln -s "$tmp/demo-real" "$W"
correr demo recibo preview op; [[ $rc == 1 ]]; sin_docker
rm "$W"; mv "$tmp/demo-real" "$W"
sin_corridas

# 9. Candado de cli_web ocupado más allá de la espera → 75 con aviso, sin docker y sin corrida.
mkdir -p "$CITAAGIL_ESTADO"
flock "$CANDADO" sleep 3 & p1=$!
sleep 0.3
PLANTILLAS_ESPERA=1 correr demo recibo preview op
[[ $rc == 75 ]]; sin_docker
grep -qF 'sin turno' "$tmp/err"
wait "$p1"
# Una vista previa sin turno no borra el PDF anterior.
echo '%PDF-viejo' > "$W/recibo/prueba.pdf"
flock "$CANDADO" sleep 3 & p1=$!
sleep 0.3
PLANTILLAS_ESPERA=1 correr demo recibo preview op
[[ $rc == 75 && "$(cat "$W/recibo/prueba.pdf")" == '%PDF-viejo' ]]
wait "$p1"
rm "$W/recibo/prueba.pdf"
sin_corridas

# 9b. apply con `.ops.lock` tomado (un upgrade en curso) más allá de la espera → 1 con aviso, sin docker.
flock "$tmp/srv/demo/.ops.lock" sleep 3 & p1=$!
sleep 0.3
PLANTILLAS_ESPERA_OPS=1 correr demo recibo apply op
[[ $rc == 1 ]]; sin_docker
grep -qF 'candado de operaciones' "$tmp/err"
# dry-run no lo espera.
correr demo recibo dry-run op; [[ $rc == 0 ]]
wait "$p1"
sin_corridas

# 10. Con el candado libre otra vez, vuelve a correr.
correr demo recibo dry-run op; [[ $rc == 0 ]]
sin_corridas
echo "plantillas-remote.test.sh OK"
