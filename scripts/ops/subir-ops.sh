#!/usr/bin/env bash
# Copia los scripts del servidor a /opt/citaagil/ops e instala su cron. Se ejecuta DESDE TU MÁQUINA.
# Uso: scripts/ops/subir-ops.sh --host <alias_ssh>
set -euo pipefail
[[ "${1:-}" == --host && -n "${2:-}" ]] || { echo "Uso: subir-ops.sh --host <alias>" >&2; exit 2; }
HOST="$2"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# --exclude va ANTES de los operandos: bsdtar (macOS) trata lo que sigue a los operandos como rutas
# y falla con "Cannot stat: No such file or directory"; GNU tar acepta ambos órdenes.
# --no-xattrs: sin él, bsdtar mete los atributos de macOS y el tar GNU del VPS avisa por cada archivo.
tar -C "$ROOT" --no-xattrs --exclude='scripts/ops/hosting' --exclude='scripts/ops/tests' -czf - docker-compose.yml scripts/ops |
  ssh "$HOST" 'mkdir -p /opt/citaagil/ops && tar -xzf - -C /opt/citaagil/ops && mkdir -p /var/log/citaagil /var/lib/citaagil/estado'
ssh "$HOST" 'bash -s' <<'EOF'
set -euo pipefail
O=/opt/citaagil/ops/scripts/ops
bloque="# >>> citaagil (scripts/ops/subir-ops.sh; no editar a mano)
*/5 * * * * $O/healthcheck.sh >> /var/log/citaagil/healthcheck.log 2>&1
15 3 * * * $O/backup.sh --todos >> /var/log/citaagil/backup.log 2>&1
30 4 1 * * $O/ensayo-remote.sh --todos >> /var/log/citaagil/ensayo.log 2>&1
# <<< citaagil"
# `crontab -l` falla si el usuario todavía no tiene crontab; con pipefail eso no debe impedir darlo de alta.
{ crontab -l 2>/dev/null | sed '/^# >>> citaagil/,/^# <<< citaagil/d' || true; echo "$bloque"; } | crontab -
echo "scripts y cron de Cita Ágil al día en $(hostname)"
EOF
