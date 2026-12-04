#!/usr/bin/env bash
# Copia los scripts del servidor a /opt/citaagil/ops, instala su cron y el servicio de la consola
# (citaagil-consola). Se ejecuta DESDE TU MÁQUINA.
# Uso: scripts/ops/subir-ops.sh --host <alias_ssh>
set -euo pipefail
[[ "${1:-}" == --host && -n "${2:-}" ]] || { echo "Uso: subir-ops.sh --host <alias>" >&2; exit 2; }
HOST="$2"; ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# --exclude va ANTES de los operandos: bsdtar (macOS) trata lo que sigue a los operandos como rutas
# y falla con "Cannot stat: No such file or directory"; GNU tar acepta ambos órdenes.
# --no-xattrs: sin él, bsdtar mete los atributos de macOS y el tar GNU del VPS avisa por cada archivo.
# COPYFILE_DISABLE=1: sin él, bsdtar agrega un `._<archivo>` (AppleDouble) por cada archivo con atributos.
COPYFILE_DISABLE=1 tar -C "$ROOT" --no-xattrs --exclude='scripts/ops/hosting' --exclude='scripts/ops/tests' -czf - docker-compose.yml scripts/ops |
  ssh "$HOST" 'mkdir -p /opt/citaagil/ops && tar -xzf - -C /opt/citaagil/ops && mkdir -p /var/log/citaagil /var/lib/citaagil/estado && find /opt/citaagil/ops/scripts/ops -name "*.sh" -exec chmod 755 {} +'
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
# Consola del operador (D-29). Reiniciarla no corta un trabajo en curso (KillMode=process).
n="$(command -v node)" || { echo "falta node en el servidor: la consola no se instala" >&2; exit 1; }
sed "s|@NODE@|$n|" "$O/consola/citaagil-consola.service" > /etc/systemd/system/citaagil-consola.service
mkdir -p /etc/citaagil/consola /var/lib/citaagil/consola /var/log/citaagil/consola
chmod 700 /etc/citaagil/consola
systemctl daemon-reload && systemctl enable citaagil-consola > /dev/null 2>&1 && systemctl restart citaagil-consola
echo "consola en 127.0.0.1:3099"
EOF
echo "ábrela con: ssh -L 3099:localhost:3099 $HOST y luego http://localhost:3099"
