#!/usr/bin/env bash
# Alias con 301 en el archivo y en la plantilla de CloudPanel, y vigia.ini en el hosting (diseño V9 §6).
# shellcheck disable=SC2016 # $uri y $request_uri son de nginx, no de bash
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado" CLP_DB="$tmp/db.sq3" NGINX_SITIOS="$tmp/sitios" ALTA_VHOSTS_BAK="$tmp/bak"
export RCLONE_CONFIG="$tmp/rclone.conf" T="$tmp" NGINX_ESPERA=0
mkdir -p "$tmp/bin" "$NGINX_SITIOS"
# sudo: quita `-u clp` y ejecuta lo demás.
printf '#!/bin/sh\n[ "$1" = -u ] && shift 2\nexec "$@"\n' > "$tmp/bin/sudo"
# sqlite3 <db> "select …" imprime la plantilla; sin consulta, guarda el SQL de stdin.
printf '#!/bin/sh\nif [ -n "$2" ]; then cat "$T/plantilla"; else cat >> "$T/sql"; fi\n' > "$tmp/bin/sqlite3"
printf '#!/bin/sh\nexit "${NGINX_SALE:-0}"\n' > "$tmp/bin/nginx"
printf '#!/bin/sh\necho "systemctl $*" >> "$T/llamadas"\n' > "$tmp/bin/systemctl"
printf '#!/bin/sh\nprintf "%%s" "${CURL_RESP-301 https://nuevo.com/prueba?x=1}"\n' > "$tmp/bin/curl"
chmod +x "$tmp/bin/"*
PATH="$tmp/bin:$PATH"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"

vh='server {
  server_name viejo.com;
  add_header X '"'"'y'"'"';
  location ^~ /.well-known {
    try_files $uri @reverse_proxy;
  }
  location / {
    try_files $uri @reverse_proxy;
  }
}'
printf '%s\n' "$vh" > "$NGINX_SITIOS/viejo.com.conf"
printf '%s\n' "$vh" > "$tmp/plantilla"
recargas() { grep -c 'reload nginx' "$tmp/llamadas" 2>/dev/null || true; }

# 1. Archivo y plantilla quedan con el 301; el SQL duplica las comillas; hay respaldos y una recarga.
asegurar_redireccion viejo.com nuevo.com > /dev/null
grep -qF 'return 301 https://nuevo.com$request_uri;' "$NGINX_SITIOS/viejo.com.conf"
grep -qF 'return 301 https://nuevo.com$request_uri;' "$tmp/sql"
grep -qF "add_header X ''y'';" "$tmp/sql"
grep -q "^update site set vhost_template = '" "$tmp/sql"
grep -qF "where domain_name = 'viejo.com';" "$tmp/sql"
ls "$ALTA_VHOSTS_BAK"/viejo.com.conf.*Z > /dev/null && ls "$ALTA_VHOSTS_BAK"/viejo.com.conf.*.plantilla > /dev/null
cmp -s "$(ls "$ALTA_VHOSTS_BAK"/viejo.com.conf.*Z)" <(printf '%s\n' "$vh")
[[ "$(recargas)" == 1 ]]

# 2. Volver a correr no escribe nada.
rm -f "$tmp/sql"
asegurar_redireccion viejo.com nuevo.com > /dev/null
[[ ! -e "$tmp/sql" && "$(recargas)" == 1 ]]

# 3. nginx -t rechaza: el archivo vuelve a ser el original, sin update ni recarga.
printf '%s\n' "$vh" > "$NGINX_SITIOS/tercero.com.conf"
if NGINX_SALE=1 asegurar_redireccion tercero.com nuevo.com > /dev/null; then echo "debió fallar con nginx -t"; exit 1; fi
cmp -s "$NGINX_SITIOS/tercero.com.conf" <(printf '%s\n' "$vh")
[[ ! -e "$tmp/sql" && "$(recargas)" == 1 ]]

# 4. No redirige de verdad.
if out="$(CURL_RESP='200 ' asegurar_redireccion viejo.com nuevo.com)"; then echo "debió fallar sin 301"; exit 1; fi
[[ "$out" == *"no redirige"* ]]

# 5. Tope de cuerpo (revisión de seguridad M3): 2 MB en el server y 26 MB solo en /api/payment-proofs.
bloque='  client_max_body_size 2m;
  location = /api/payment-proofs {
    client_max_body_size 26m;
    try_files $uri @reverse_proxy;
  }
  location / {'
con="$(printf '%s\n' "$vh" | vhost_limites)"
[[ "$(grep -c 'client_max_body_size 2m;' <<< "$con")" == 1 ]]
[[ "$(grep -c 'client_max_body_size 26m;' <<< "$con")" == 1 ]]
[[ "$con" == *"$bloque"* ]]
# Lo demás no cambia: quitar las líneas nuevas devuelve el original.
[[ "$(sed '/client_max_body_size 2m;/,/^  }$/d' <<< "$con")" == "$vh" ]]
# Aplicarla dos veces da lo mismo que una.
[[ "$(vhost_limites <<< "$con")" == "$con" ]]
# Sin «location /»: sale 3.
set +e; printf 'server {\n  location /x {\n  }\n}\n' | vhost_limites > /dev/null; rc=$?; set -e
[[ $rc == 3 ]]

# 6. asegurar_limites: archivo y plantilla, respaldos y una recarga; idempotente; nginx -t vuelve atrás.
printf '%s\n' "$vh" > "$NGINX_SITIOS/limites.com.conf"
printf '%s\n' "$vh" > "$tmp/plantilla"
rm -f "$tmp/sql"; antes="$(recargas)"
asegurar_limites limites.com > /dev/null
grep -qF 'client_max_body_size 2m;' "$NGINX_SITIOS/limites.com.conf"
grep -qF 'location = /api/payment-proofs {' "$NGINX_SITIOS/limites.com.conf"
grep -qF 'client_max_body_size 26m;' "$tmp/sql"
grep -qF "where domain_name = 'limites.com';" "$tmp/sql"
ls "$ALTA_VHOSTS_BAK"/limites.com.conf.*Z > /dev/null && ls "$ALTA_VHOSTS_BAK"/limites.com.conf.*.plantilla > /dev/null
[[ "$(recargas)" == $(( antes + 1 )) ]]
rm -f "$tmp/sql"
asegurar_limites limites.com > /dev/null
[[ ! -e "$tmp/sql" && "$(recargas)" == $(( antes + 1 )) ]]
printf '%s\n' "$vh" > "$NGINX_SITIOS/limites2.com.conf"
if NGINX_SALE=1 asegurar_limites limites2.com > /dev/null; then echo "debió fallar con nginx -t"; exit 1; fi
cmp -s "$NGINX_SITIOS/limites2.com.conf" <(printf '%s\n' "$vh")
[[ ! -e "$tmp/sql" && "$(recargas)" == $(( antes + 1 )) ]]
printf 'server {\n}\n' > "$NGINX_SITIOS/sin.com.conf"
if out="$(asegurar_limites sin.com)"; then echo "debió fallar sin location /"; exit 1; fi
[[ "$out" == *"location /"* ]]

# 7. Un cuerpo de 3 MB en /api/auth debe recibir 413.
CURL_RESP=413 cuerpo_grande_rechazado x.com
if out="$(CURL_RESP=200 cuerpo_grande_rechazado x.com)"; then echo "debió fallar sin 413"; exit 1; fi
[[ "$out" == *413* ]]

# Salud real (lib/alta.sh) con el curl doble: db ok y, si se pide, la versión.
sano='{"status":"ok","db":"ok","version":"1.2.3"}'
CURL_RESP="$sano" salud_dominio x.com 1.2.3
CURL_RESP="$sano" salud_dominio x.com
CURL_RESP="$sano" salud_local 3101 1.2.3
if CURL_RESP="$sano" salud_dominio x.com 1.2.4; then echo "otra versión no está sana"; exit 1; fi
if CURL_RESP='{"status":"down","db":"down","version":"1.2.3"}' salud_dominio x.com; then echo "db caída no está sana"; exit 1; fi
if CURL_RESP='' salud_local 3101; then echo "sin respuesta no está sana"; exit 1; fi

# 8. vigia.ini en un remoto rclone local.
if command -v rclone > /dev/null; then
  printf '[hosting]\ntype = alias\nremote = %s/hosting\n' "$tmp" > "$RCLONE_CONFIG"
  mkdir -p "$tmp/hosting/vigia"
  printf '[vigia]\ntoken_latido = x\n[instalaciones]\nstaging-citaagil = https://staging.citaagil.com\n' > "$tmp/hosting/vigia/vigia.ini"
  respaldos() { find "$tmp/hosting/vigia" -name 'vigia.ini.bak-*' | wc -l | tr -d ' '; }
  vigia_poner salonpedro https://salonpedro.com > /dev/null
  [[ "$(ini_valor instalaciones salonpedro < "$tmp/hosting/vigia/vigia.ini")" == https://salonpedro.com ]]
  [[ "$(ini_valor instalaciones staging-citaagil < "$tmp/hosting/vigia/vigia.ini")" == https://staging.citaagil.com ]]
  [[ "$(respaldos)" == 1 ]]
  # Con 5 respaldos previos (y sin el de recién, que podría llevar el mismo segundo): quedan los 3 más recientes.
  find "$tmp/hosting/vigia" -name 'vigia.ini.bak-*' -delete
  for d in 01 02 03 04 05; do touch "$tmp/hosting/vigia/vigia.ini.bak-202501${d}T000000Z"; done
  vigia_poner c2 https://c2.mx > /dev/null
  [[ "$(respaldos)" == 3 && -e "$tmp/hosting/vigia/vigia.ini.bak-20250104T000000Z" && ! -e "$tmp/hosting/vigia/vigia.ini.bak-20250103T000000Z" ]]
  [[ "$(ini_valor instalaciones c2 < "$tmp/hosting/vigia/vigia.ini")" == https://c2.mx ]]
  antes="$(find "$tmp/hosting/vigia" -name 'vigia.ini.bak-*' | sort)"
  vigia_poner c2 https://c2.mx > /dev/null
  [[ "$(find "$tmp/hosting/vigia" -name 'vigia.ini.bak-*' | sort)" == "$antes" ]]
  [[ "$(grep -c '^c2 ' "$tmp/hosting/vigia/vigia.ini")" == 1 ]]
  # vigia_quitar: quita la línea, deja .bak, conserva el resto; sin la clave no escribe.
  find "$tmp/hosting/vigia" -name 'vigia.ini.bak-*' -delete
  for d in 01 02 03 04 05; do touch "$tmp/hosting/vigia/vigia.ini.bak-202501${d}T000000Z"; done
  vigia_quitar c2 > /dev/null
  [[ -z "$(ini_valor instalaciones c2 < "$tmp/hosting/vigia/vigia.ini")" ]]
  [[ "$(ini_valor instalaciones salonpedro < "$tmp/hosting/vigia/vigia.ini")" == https://salonpedro.com ]]
  [[ "$(ini_valor vigia token_latido < "$tmp/hosting/vigia/vigia.ini")" == x ]]
  [[ "$(respaldos)" == 3 ]]
  grep -q '^c2 = ' "$(find "$tmp/hosting/vigia" -name 'vigia.ini.bak-*' | sort | tail -n 1)"   # el respaldo más nuevo conserva la línea
  antes="$(find "$tmp/hosting/vigia" -name 'vigia.ini.bak-*' | sort)"
  vigia_quitar c2 > /dev/null                                                                   # ya no estaba
  [[ "$(find "$tmp/hosting/vigia" -name 'vigia.ini.bak-*' | sort)" == "$antes" ]]
else
  echo "sin rclone: se omite el caso de vigia.ini"
fi
