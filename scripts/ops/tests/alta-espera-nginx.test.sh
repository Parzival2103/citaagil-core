#!/usr/bin/env bash
# Después de cada cambio que recarga nginx (sitio nuevo, certificado, vhost), el alta espera antes de
# comprobar: `systemctl reload nginx` y `clpctl` vuelven antes de que los procesos nuevos de nginx tomen
# la configuración, y una comprobación inmediata ve la vieja (alta de prueba del 2026-11-08).
# shellcheck disable=SC2016 # los $ son de los dobles y de nginx, no de esta prueba
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado" CLP_DB="$tmp/db.sq3" NGINX_SITIOS="$tmp/sitios" ALTA_VHOSTS_BAK="$tmp/bak" T="$tmp"
mkdir -p "$tmp/bin" "$NGINX_SITIOS"
# Cada doble anota su llamada en orden.
for c in clpctl systemctl sleep; do printf '#!/bin/sh\necho "%s $*" >> "$T/llamadas"\n' "$c" > "$tmp/bin/$c"; done
printf '#!/bin/sh\n[ "$1" = -u ] && shift 2\nexec "$@"\n' > "$tmp/bin/sudo"
printf '#!/bin/sh\nif [ -n "$2" ]; then cat "$T/plantilla"; else cat >> "$T/sql"; fi\n' > "$tmp/bin/sqlite3"
printf '#!/bin/sh\nexit 0\n' > "$tmp/bin/nginx"
printf '#!/bin/sh\necho clave\n' > "$tmp/bin/openssl"
chmod +x "$tmp/bin/"*
PATH="$tmp/bin:$PATH"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"

falla() { echo "FALLA: $1" >&2; cat "$tmp/llamadas" >&2 2>/dev/null || true; exit 1; }
# ¿La última línea que empieza con $1 va seguida de «sleep $2»?
espera_tras() { awk -v a="$1" -v s="sleep $2" 'index($0, a) == 1 { n = NR } n && NR == n + 1 { ok = ($0 == s) } END { exit !ok }' "$tmp/llamadas"; }
# Una comprobación pasa solo si ya hubo una espera después del último cambio de nginx.
ya_espero() { [[ "$(tail -n 1 "$tmp/llamadas" 2>/dev/null)" == sleep* ]]; }

# 1. Sitio nuevo: espera tras `clpctl site:add:reverse-proxy`, con 5 s si no se dice otra cosa.
unset NGINX_ESPERA
: > "$tmp/llamadas"
sitio_existe() { return 1; }
sitio_proxy() { echo http://127.0.0.1:3100; }
usuario_libre() { echo ca-prueba; }
asegurar_sitio prueba.com 3100 prueba > /dev/null || falla "asegurar_sitio falló"
espera_tras 'clpctl site:add:reverse-proxy' 5 || falla "sin espera de 5 s tras crear el sitio"

# 2. Certificado: espera tras `clpctl lets-encrypt` y solo después lo comprueba.
export NGINX_ESPERA=7
: > "$tmp/llamadas"
primera=1
cert_valido() { if (( primera )); then primera=0; return 1; fi; ya_espero; }
asegurar_certificado prueba.com > /dev/null || falla "comprobó el certificado sin esperar a nginx"
espera_tras 'clpctl lets-encrypt:install:certificate' 7 || falla "sin espera tras emitir el certificado"

# 3. Certificado que ya era válido: no emite ni espera.
: > "$tmp/llamadas"
cert_valido() { return 0; }
asegurar_certificado prueba.com > /dev/null || falla "asegurar_certificado con certificado válido"
[[ ! -s "$tmp/llamadas" ]] || falla "con certificado válido no debe llamar a nada"

# 4. Vhost (tope de cuerpo): espera tras `systemctl reload nginx`.
: > "$tmp/llamadas"
vh='server {
  location / {
    try_files $uri @reverse_proxy;
  }
}'
printf '%s\n' "$vh" > "$NGINX_SITIOS/prueba.com.conf"
printf '%s\n' "$vh" > "$tmp/plantilla"
asegurar_limites prueba.com > /dev/null || falla "asegurar_limites falló"
espera_tras 'systemctl reload nginx' 7 || falla "sin espera tras recargar nginx"

# 4. Baja del sitio: clpctl site:delete sin pregunta, espera a nginx y comprueba que ya no exista.
export NGINX_ESPERA=3
: > "$tmp/llamadas"
# Existe hasta que clpctl lo borra y nginx ya tuvo su espera.
sitio_existe() { ! ya_espero; }
sitio_borrar prueba.com > /dev/null || falla "sitio_borrar falló"
grep -qxF 'clpctl site:delete --domainName=prueba.com --force' "$tmp/llamadas" || falla "no corrió clpctl site:delete --force"
espera_tras 'clpctl site:delete' 3 || falla "sin espera tras borrar el sitio"

# 5. Sitio que ya no existe: sale 0 sin llamar a clpctl.
: > "$tmp/llamadas"
sitio_existe() { return 1; }
sitio_borrar prueba.com > /dev/null || falla "sitio_borrar sin sitio debe salir 0"
[[ ! -s "$tmp/llamadas" ]] || falla "llamó a algo sin que el sitio existiera"

# 6. clpctl no lo borra: falla con motivo.
sitio_existe() { return 0; }
if out="$(sitio_borrar prueba.com)"; then falla "debió fallar si el sitio sigue"; fi
[[ "$out" == *prueba.com* ]] || falla "el motivo no nombra el dominio"
