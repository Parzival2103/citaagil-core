#!/usr/bin/env bash
# Respaldo de una instalación (§10 y diseño V9 §4). Orden: primero la base, después los archivos.
# Uso:
#   backup.sh <dir>                       diario: candado, local (3), subida cifrada al hosting, marcadores
#   backup.sh --ventana <destino> <dir>   dentro de upgrade-remote.sh: sin candado, solo <destino>/db.dump
#   backup.sh --todos                     todas las instalaciones, una tras otra (cron diario)
set -uo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
export RCLONE_CONFIG="${RCLONE_CONFIG:-/etc/citaagil/rclone.conf}"

retencion_remota() { # nombre
  local r="cifrado:$1" carpeta n f lista
  for carpeta in diarios:14 semanales:8; do
    n="${carpeta#*:}"; carpeta="${carpeta%%:*}"
    # La carpeta puede no existir todavía (semanales hasta el primer domingo): la retención es
    # best-effort y no debe tumbar la subida ni el marcador.
    if ! lista="$(rclone lsf "$r/$carpeta" 2>/dev/null | sobrantes "$n")"; then
      continue
    fi
    while IFS= read -r f; do
      [[ -n "$f" ]] || continue
      rclone deletefile "$r/$carpeta/$f" || echo "retención: no se pudo borrar $r/$carpeta/$f" >&2
    done <<< "$lista"
  done
  return 0
}
# La prueba de retención solo carga las funciones: `BACKUP_SOLO_FUNCIONES=1 source backup.sh`.
if [[ -n "${BACKUP_SOLO_FUNCIONES:-}" && "${BASH_SOURCE[0]}" != "$0" ]]; then return 0; fi

dump_verificado() { # destino
  dc exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$1" &&
  dc exec -T db pg_restore --list < "$1" > /dev/null
}

subir() { # dir nombre ts
  local dir="$1" nombre="$2" ts="$3" r="cifrado:$2" mp
  rclone copy "$dir/backups/diarios/db-$ts.dump" "$r/diarios/" || return 1
  rclone cryptcheck --one-way --include "db-$ts.dump" "$dir/backups/diarios" "$r/diarios" 2>/dev/null ||
    rclone check --one-way --size-only --include "db-$ts.dump" "$dir/backups/diarios" "$r/diarios" || return 1
  [[ "$(date -u +%u)" == 7 ]] && { rclone copy "$dir/backups/diarios/db-$ts.dump" "$r/semanales/" || return 1; }
  mp="$(docker volume inspect "$(envget COMPOSE_PROJECT_NAME)_files" -f '{{.Mountpoint}}')" || return 1
  # `rclone copy` no crea el destino si la fuente no tiene archivos: una instalación nueva (sin logo
  # ni comprobantes) dejaría el hosting sin `archivos/` y el ensayo de restauración no tendría qué bajar.
  rclone mkdir "$r/archivos" || return 1
  rclone copy "$mp" "$r/archivos" --exclude MAINTENANCE || return 1
  retencion_remota "$nombre" || true # un problema de retención no tumba la subida ni ULTIMA_SUBIDA
}

diario() { # dir
  local dir="$1" nombre ts d
  nombre="$(basename "$dir")"
  cd "$dir" || return 1
  set -a; # shellcheck source=/dev/null
  . ./.env; set +a
  exec 9>"$dir/.ops.lock"
  flock -w 1800 9 || { "$OPS/alerta.sh" "FALLA $nombre: el respaldo no obtuvo el candado en 30 min"; return 1; }
  ts="$(date -u +%Y%m%dT%H%M%SZ)"; d="$dir/backups/diarios"; mkdir -p "$d"
  if ! dump_verificado "$d/db-$ts.dump" || ! dc exec -T web tar -czf - -C /app files > "$d/files-$ts.tgz"; then
    "$OPS/alerta.sh" "FALLA $nombre: el respaldo local falló"; exec 9>&-; return 1
  fi
  touch "$dir/backups/ULTIMO_LOCAL"
  find "$d" -maxdepth 1 -type f -name 'db-*.dump' | sobrantes 3 | xargs -r rm -f
  find "$d" -maxdepth 1 -type f -name 'files-*.tgz' | sobrantes 3 | xargs -r rm -f
  if [[ -r "$RCLONE_CONFIG" ]]; then
    if subir "$dir" "$nombre" "$ts"; then touch "$dir/backups/ULTIMA_SUBIDA"
    else "$OPS/alerta.sh" "FALLA $nombre: la subida del respaldo al hosting falló"; fi
  fi
  exec 9>&-
  echo "respaldo $ts de $nombre listo"
}

case "${1:-}" in
  --ventana)
    dest="$2"; cd "$3" || exit 1; set -a; # shellcheck source=/dev/null
    . ./.env; set +a; mkdir -p "$dest"; dump_verificado "$dest/db.dump" ;;
  --todos)
    rc=0
    for dir in "${CITAAGIL_ROOT:-/srv/citaagil}"/* "${CITAAGIL_EXTRA:-/docker/staging-citaagil}"; do
      [[ -f "$dir/.env" && "$(basename "$dir")" != _ensayo-* ]] || continue
      ( diario "$dir" ) || rc=1
    done
    exit "$rc" ;;
  ''|-*) echo "Uso: backup.sh <dir> | --ventana <destino> <dir> | --todos" >&2; exit 2 ;;
  *) diario "$1" ;;
esac
