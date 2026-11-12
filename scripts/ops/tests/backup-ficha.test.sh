#!/usr/bin/env bash
# backup.sh --todos sube la ficha de clientes de la consola y marca `_consola.ficha` (diseño de la consola §5).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/srv"
# Doble de rclone: anota los argumentos y falla si existe $RCLONE_FALLA.
# shellcheck disable=SC2016 # las variables se expanden al correr el doble, no aquí
printf '%s\n' '#!/usr/bin/env bash' 'echo "$*" >> "$LLAMADAS"' '[[ ! -e "$RCLONE_FALLA" ]]' > "$tmp/bin/rclone"
chmod +x "$tmp/bin/rclone"
export PATH="$tmp/bin:$PATH" LLAMADAS="$tmp/llamadas" RCLONE_FALLA="$tmp/rclone-falla"
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/no-existe" CITAAGIL_ESTADO="$tmp/estado" CITAAGIL_OPS="$OPS"
export ALERTA_ARCHIVO="$tmp/alertas" RCLONE_CONFIG="$tmp/rclone.conf" CONSOLA_FICHAS="$tmp/consola/clientes.json"
touch "$RCLONE_CONFIG"
todos() { : > "$LLAMADAS"; set +e; bash "$OPS/backup.sh" --todos > /dev/null 2>&1; rc=$?; set -e; }
estado() { cut -d' ' -f1 "$CITAAGIL_ESTADO/_consola.ficha"; }
alertas() { if [[ -f "$ALERTA_ARCHIVO" ]]; then grep -c "$1" "$ALERTA_ARCHIVO" || true; else echo 0; fi; }

# 1. Sin ficha: no llama a rclone ni marca nada.
todos
[[ $rc == 0 && ! -s "$LLAMADAS" && ! -e "$CITAAGIL_ESTADO/_consola.ficha" ]]

# 2. Con ficha: la sube cifrada y marca ok, sin avisar.
mkdir -p "$tmp/consola"; echo '{}' > "$CONSOLA_FICHAS"
todos
[[ $rc == 0 && "$(cat "$LLAMADAS")" == "copyto $CONSOLA_FICHAS cifrado:_consola/clientes.json" && "$(estado)" == ok ]]
[[ "$(alertas consola)" == 0 ]]

# 3. Si la subida falla: estado falla, aviso y salida 1.
touch "$RCLONE_FALLA"
todos
[[ $rc == 1 && "$(estado)" == falla && "$(alertas 'FALLA consola: no se pudo subir la ficha de clientes')" == 1 ]]

# 4. Al recuperarse: ok, sin aviso (parche 2026-11-08); la recuperación queda en recuperadas.log.
rm "$RCLONE_FALLA"
todos
[[ $rc == 0 && "$(estado)" == ok && "$(alertas OK)" == 0 && "$(wc -l < "$ALERTA_ARCHIVO")" == 1 ]]
grep -qE '^_consola\.ficha [0-9]+ [0-9]+$' "$CITAAGIL_ESTADO/recuperadas.log"

# 5. Sin configuración de rclone no sube (igual que los respaldos de las instalaciones).
rm "$RCLONE_CONFIG"
todos
[[ $rc == 0 && ! -s "$LLAMADAS" ]]

# 6. Un respaldo diario que esperaba el candado mientras una baja marcaba (o borraba) la instalación no hace nada
# ni recrea la carpeta. La espera se simula: la baja ya marcó antes de que `diario` obtenga el candado.
(
  d="$CITAAGIL_ROOT/dada-de-baja"; mkdir -p "$d"; echo 'X=1' > "$d/.env"; touch "$d/.baja"
  bash "$OPS/backup.sh" "$d" > "$tmp/diario.out" 2>&1 || { cat "$tmp/diario.out"; exit 1; }
  grep -q 'dada-de-baja dada de baja; se omite' "$tmp/diario.out" || { cat "$tmp/diario.out"; exit 1; }
  [[ ! -d "$d/backups" ]]
  rm -f "$d/.baja" "$d/.env"   # y sin .env (carpeta ya borrada por rm a medias) tampoco
  bash "$OPS/backup.sh" "$d" > "$tmp/diario.out" 2>&1 || true
  [[ ! -d "$d/backups" ]]
)
