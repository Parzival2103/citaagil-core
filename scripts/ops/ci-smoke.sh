#!/usr/bin/env bash
# Humo de punta a punta: imagen, instalación, semilla, respaldo cifrado al hosting, ensayo de
# restauración desde el hosting y verify-restore (diseño V9 §4 y §5).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; WORK="$(mktemp -d)"
IMAGE="citaagil:ci"
# Si algo falla a medias, no dejar contenedores ni el volumen de la instalación de prueba.
cleanup() {
  local i
  for i in a r; do
    if [[ -f "$WORK/$i/docker-compose.yml" ]]; then
      ( cd "$WORK/$i" && docker compose --profile prod down -v >/dev/null 2>&1 ) || true
    fi
  done
}
trap cleanup EXIT
docker build -t "$IMAGE" --build-arg APP_VERSION=ci "$ROOT"
# 3000 lo ocupa el servidor de desarrollo de esta máquina; el humo usa puertos libres.
PLAN=max MAX_VENUES=5 MAX_USERS=20 "$ROOT/scripts/ops/install.sh" "$WORK/a" "$IMAGE" http://127.0.0.1:3100 rehearsal
( cd "$WORK/a" && docker compose --profile prod run --rm --no-deps -e OPERATOR=ci web pnpm cli create-owner --email ci@test.local --name CI --password ContraseñaLarga123 )
# En la imagen /pnpm/pnpm es un shim sin shebang: `sh -c` lo interpreta (run/exec directo no).
( cd "$WORK/a" && docker compose --profile prod run --rm --no-deps -e SEED_PASSWORD=ContraseñaLarga123 -e SEED_OWNER_EMAIL=ci@test.local web sh -c 'pnpm -s cli seed --profile smoke --i-know-this-is-staging' )
( cd "$WORK/a" && docker compose --profile prod run --rm --no-deps web sh -c 'pnpm -s cli render-pending' )
curl -fsS http://127.0.0.1:3100/api/health | tee /dev/stderr | grep -q '"db":"ok"'
# Topes por contenedor y restart en los tres servicios (revisión de seguridad A4 y M5).
for svc in db web worker; do
  id="$(cd "$WORK/a" && docker compose --profile prod ps -q "$svc")"
  [[ -n "$id" ]] || { echo "FALLA: $svc no está corriendo" >&2; exit 1; }
  read -r mem pids restart < <(docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.PidsLimit}} {{.HostConfig.RestartPolicy.Name}}' "$id")
  if ! [[ "$mem" =~ ^[0-9]+$ && "$mem" -gt 0 && "$pids" =~ ^[0-9]+$ && "$pids" -gt 0 && "$restart" == unless-stopped ]]; then
    echo "FALLA: $svc sin topes (memoria=$mem pids=$pids restart=$restart)" >&2; exit 1
  fi
done
export RCLONE_CONFIG="$WORK/rclone.conf" ALERTA_ARCHIVO="$WORK/alertas.log" CITAAGIL_ROOT="$WORK" CITAAGIL_EXTRA=/nonexistent CITAAGIL_LOG="$WORK/log"
cat > "$RCLONE_CONFIG" <<EOF
[hosting]
type = local
[cifrado]
type = crypt
remote = hosting:$WORK/hosting
filename_encryption = off
directory_name_encryption = false
password = $(rclone obscure ci-clave-de-prueba)
EOF
# Docker Desktop no expone el /var/lib/docker del VM dentro del contenedor de CI, así que el punto
# de montaje que backup.sh lee para espejar los archivos no existe aquí. Se materializa con los
# archivos reales del volumen; en Linux (CI) el directorio existe y este bloque no hace nada.
if docker info --format '{{.OperatingSystem}}' 2>/dev/null | grep -q 'Docker Desktop'; then
  VOL_MP="$(docker volume inspect a_files --format '{{.Mountpoint}}')"
  mkdir -p "$VOL_MP"
  ( cd "$WORK/a" && docker compose --profile prod exec -T web tar -cf - -C /app/files . ) | tar -xf - -C "$VOL_MP"
fi
sudo -E "$ROOT/scripts/ops/backup.sh" "$WORK/a"     # sudo: lee el volumen de Docker desde el host
test -f "$WORK/a/backups/ULTIMA_SUBIDA"
# El dump en el hosting debe estar cifrado. `pg_dump -Fc` empieza con PGDMP; el sobre de rclone
# crypt no, así que ver esos bytes en claro delata un remoto sin cifrar (es la única puerta de
# cifrado de la CI: `backup.sh` cae a `rclone check` si `cryptcheck` no aplica).
# backup.sh corre con umask 077 como root: el hosting local y la bitácora solo se leen con sudo.
dump_remoto="$(sudo find "$WORK/hosting/a/diarios" -maxdepth 1 -type f -name 'db-*.dump*' | sort | head -n 1)"
[[ -n "$dump_remoto" ]] || { echo "no llegó ningún respaldo al hosting" >&2; exit 1; }
if [[ "$(sudo head -c 5 "$dump_remoto")" == PGDMP ]]; then
  echo "FALLA: el dump remoto no está cifrado" >&2
  exit 1
fi
sudo -E "$ROOT/scripts/ops/ensayo-remote.sh" a
sudo grep -q 'bien' "$WORK/log/ensayos.log"
# Restauración desde el respaldo LOCAL de `a` (backups/diarios, solo de root por el umask 077) a una
# instalación nueva y vacía. El ensayo restaura desde el espejo del hosting; este paso prueba el
# files-*.tgz, que `web` (usuario node) no puede leer por un montaje.
PLAN=max MAX_VENUES=5 MAX_USERS=20 "$ROOT/scripts/ops/install.sh" "$WORK/r" "$IMAGE" http://127.0.0.1:3102 rehearsal
if ! sudo -E "$ROOT/scripts/ops/restore.sh" "$WORK/r" "$WORK/a/backups/diarios"; then   # incluye verify-restore
  echo "FALLA: no se pudo restaurar desde el respaldo local de a" >&2; exit 1
fi
archivos() { ( cd "$WORK/$1" && docker compose --profile prod exec -T web sh -c 'find /app/files -type f | wc -l' ) | tr -d '[:space:]'; }
na="$(archivos a)"; nr="$(archivos r)"
if [[ ! "$na" =~ ^[1-9][0-9]*$ || "$na" != "$nr" ]]; then
  echo "FALLA: la restauración local trajo $nr archivos y a tiene $na" >&2; exit 1
fi
( cd "$WORK/r" && docker compose --profile prod down -v >/dev/null 2>&1 ) || true
# §10 P-20: `docker stop` debe llegar a Node. Si la señal se pierde (p. ej. por la envoltura de
# pnpm), Docker espera el tope (60 s, como upgrade-remote.sh) y mata sin apagado ordenado.
detener_rapido() { # servicio
  local t0 s
  t0="$(date +%s)"
  ( cd "$WORK/a" && docker compose --profile prod stop -t 60 "$1" )
  s=$(( $(date +%s) - t0 ))
  (( s < 15 )) || { echo "FALLA: $1 tardó ${s} s en detenerse; no recibió SIGTERM" >&2; exit 1; }
}
detener_rapido worker
( cd "$WORK/a" && docker compose --profile prod logs --no-log-prefix worker ) | grep -q '"sig":"SIGTERM".*apagando worker' ||
  { echo "FALLA: el worker se detuvo sin su apagado ordenado" >&2; exit 1; }
detener_rapido web
echo "ci-smoke OK"
