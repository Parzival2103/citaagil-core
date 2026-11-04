#!/usr/bin/env bash
# Tabla de instalaciones del VPS: versión, migración, mantenimiento, respaldos y salud. DESDE TU MÁQUINA.
# Uso: scripts/ops/versiones.sh --host <alias>
set -euo pipefail
[[ "${1:-}" == --host && -n "${2:-}" ]] || { echo "Uso: versiones.sh --host <alias>" >&2; exit 2; }
ssh "$2" 'bash -s' <<'EOF'
printf '%-22s %-14s %-40s %-5s %-17s %-17s %s\n' INSTALACIÓN VERSIÓN MIGRACIÓN MANT RESPALDO SUBIDA ESTADO
for dir in /srv/citaagil/* /docker/staging-citaagil; do
  [[ -f "$dir/.env" && "$(basename "$dir")" != _ensayo-* ]] || continue
  port="$(grep -E '^WEB_PORT=' "$dir/.env" | cut -d= -f2)"
  # Sin -f: /api/health contesta 503 cuando está degradado y su cuerpo es justo lo que hay que ver.
  h="$(curl -sS --max-time 5 "http://127.0.0.1:$port/api/health" 2>/dev/null || true)"
  if [[ -z "$h" ]]; then
    # Sin respuesta (instalación caída): que la fila lo diga, y conservar la versión que declara el .env.
    ver="$(grep -E '^APP_VERSION=' "$dir/.env" | cut -d= -f2)"
    h="{\"status\":\"falla\",\"version\":\"${ver:-—}\"}"
  fi
  v() { sed -n "s/.*\"$1\":\"\\{0,1\\}\\([^\",}]*\\).*/\\1/p" <<< "$h"; }
  f() { [[ -f "$dir/backups/$1" ]] && date -u -r "$dir/backups/$1" '+%Y-%m-%d %H:%M' || echo '—'; }
  printf '%-22s %-14s %-40s %-5s %-17s %-17s %s\n' "$(basename "$dir")" "$(v version)" "$(v migration)" "$(v maintenance)" "$(f ULTIMO_LOCAL)" "$(f ULTIMA_SUBIDA)" "$(v status)"
done
EOF
