#!/usr/bin/env bash
# Funciones puras del alta de clientes (diseño V9 §6): sin red ni Docker.
# shellcheck disable=SC2016 # $uri y $request_uri son de nginx, no de bash
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"
no() { if "$@" > /dev/null; then echo "debió fallar: $*"; exit 1; fi; }

# nombres
validar_cliente salonpedro; validar_cliente s2; validar_cliente salon-pedro
no validar_cliente S; no validar_cliente -x; no validar_cliente x-; no validar_cliente citaagil-x
no validar_cliente staging2; no validar_cliente _ensayo-x; no validar_cliente "$(printf 'a%.0s' {1..25})"
# dominios
validar_dominio salonpedro.com; validar_dominio salonpedro.citaagil.com; validar_dominio www.salon-pedro.com.mx
no validar_dominio https://x.com; no validar_dominio x.com/; no validar_dominio X.com; no validar_dominio localhost
no validar_dominio app.citaagil.com; no validar_dominio citaagil.com; no validar_dominio staging.citaagil.com
# planes (planMismatch)
[[ "$(limites_de_plan starter)" == "1 3" && "$(limites_de_plan plus)" == "3 8" ]]
[[ "$(limites_de_plan max)" == "5 20" && "$(limites_de_plan max 7)" == "7 32" ]]
no limites_de_plan starter 2; no limites_de_plan max 4; no limites_de_plan oro
# puertos
[[ "$(printf '3010\n3040\n' | elegir_puerto 3100)" == 3100 ]]
[[ "$(printf '3100\n3101\n3103\n' | elegir_puerto 3100)" == 3102 ]]
[[ "$(printf '' | elegir_puerto 3100)" == 3100 ]]
no elegir_puerto 4000 < /dev/null
# DNS con dig doble: el registro de cada resolvedor sale de $tmp/dns/<resolvedor>/<tipo>-<dominio>
mkdir -p "$tmp/bin" "$tmp/dns/1.1.1.1" "$tmp/dns/8.8.8.8"
cat > "$tmp/bin/dig" <<EOF
#!/bin/sh
# dig +short +time=3 +tries=2 <tipo> <dominio> @<resolvedor>  → \$4 tipo, \$5 dominio, \$6 @resolvedor
f="$tmp/dns/\${6#@}/\$4-\$5"; [ -f "\$f" ] && cat "\$f"; exit 0
EOF
chmod +x "$tmp/bin/dig"; PATH="$tmp/bin:$PATH"
for r in 1.1.1.1 8.8.8.8; do echo 2.24.197.198 > "$tmp/dns/$r/A-bien.com"; done
for r in 1.1.1.1 8.8.8.8; do printf 'bien.com.\n2.24.197.198\n' > "$tmp/dns/$r/A-cname.com"; done
echo 2.24.197.198 > "$tmp/dns/1.1.1.1/A-medio.com"; echo 9.9.9.9 > "$tmp/dns/8.8.8.8/A-medio.com"
for r in 1.1.1.1 8.8.8.8; do echo 2.24.197.198 > "$tmp/dns/$r/A-v6.com"; echo 2001:db8::1 > "$tmp/dns/$r/AAAA-v6.com"; done
for r in 1.1.1.1 8.8.8.8; do echo 2.24.197.198 > "$tmp/dns/$r/A-v6bien.com"; echo 2a02:4780:75:43b2::1 > "$tmp/dns/$r/AAAA-v6bien.com"; done
dns_apunta bien.com 2.24.197.198 2a02:4780:75:43b2::1
dns_apunta cname.com 2.24.197.198
dns_apunta v6bien.com 2.24.197.198 2a02:4780:75:43b2::1
no dns_apunta medio.com 2.24.197.198            # un resolvedor todavía ve otra IP
no dns_apunta v6.com 2.24.197.198 2a02:4780:75:43b2::1   # AAAA ajeno
no dns_apunta nada.com 2.24.197.198
[[ "$(dns_apunta v6.com 2.24.197.198 x)" == *AAAA* ]]
# RAM
printf 'MemTotal: 8130560 kB\nMemAvailable: 5449728 kB\nSwapTotal: 2097148 kB\nSwapFree: 497664 kB\n' > "$tmp/meminfo"
ALTA_MEMINFO="$tmp/meminfo"
[[ "$(ram_disponible_mb)" == 5322 && "$(swap_usado_pct)" == 76 ]]
ram_alcanza 5322; ram_alcanza 1434; no ram_alcanza 1433
# INI
ini='; vigía
[vigia]
token_latido = x
[instalaciones]
; comentario = no
staging-citaagil = https://staging.citaagil.com
[otra]
a = b'
[[ "$(ini_valor instalaciones staging-citaagil <<< "$ini")" == https://staging.citaagil.com ]]
[[ -z "$(ini_valor instalaciones comentario <<< "$ini")" ]]
n="$(ini_poner instalaciones salonpedro https://salonpedro.com <<< "$ini")"
[[ "$(ini_valor instalaciones salonpedro <<< "$n")" == https://salonpedro.com ]]
[[ "$(ini_valor instalaciones staging-citaagil <<< "$n")" == https://staging.citaagil.com ]]
[[ "$(ini_valor otra a <<< "$n")" == b && "$(ini_valor vigia token_latido <<< "$n")" == x ]]
n2="$(ini_poner instalaciones salonpedro https://pedro.mx <<< "$n")"
[[ "$(ini_valor instalaciones salonpedro <<< "$n2")" == https://pedro.mx && "$(grep -c '^salonpedro' <<< "$n2")" == 1 ]]
[[ "$(ini_poner instalaciones salonpedro https://pedro.mx <<< "$n2")" == "$n2" ]]     # idempotente
n3="$(ini_poner instalaciones c1 https://c1.mx <<< '[vigia]
a = b')"
[[ "$(ini_valor instalaciones c1 <<< "$n3")" == https://c1.mx ]]
# ini_quitar: solo esa línea, en esa sección
ini2='[vigia]
prueba = no-tocar
[instalaciones]
; comentario
prueba = https://prueba.mx
otro = https://otro.mx
[otra]
a = b'
q="$(ini_quitar instalaciones prueba <<< "$ini2")"
[[ -z "$(ini_valor instalaciones prueba <<< "$q")" && "$(ini_valor instalaciones otro <<< "$q")" == https://otro.mx ]]
[[ "$(ini_valor vigia prueba <<< "$q")" == no-tocar && "$(ini_valor otra a <<< "$q")" == b ]]   # otra sección intacta
[[ "$q" == "$(grep -vxF 'prueba = https://prueba.mx' <<< "$ini2")" ]]                          # orden y resto iguales
[[ "$(ini_quitar instalaciones nada <<< "$ini2")" == "$ini2" ]]                                # no estaba: igual
[[ "$(ini_quitar instalaciones prueba <<< "$q")" == "$q" ]]                                    # idempotente
# vhost
vh='server {
  server_name viejo.com;
  location ^~ /.well-known {
    try_files $uri @reverse_proxy;
  }
  location / {
    try_files $uri @reverse_proxy;
  }
}'
r="$(vhost_redireccion nuevo.com <<< "$vh")"
grep -qF 'return 301 https://nuevo.com$request_uri;' <<< "$r"
[[ "$(grep -c 'try_files' <<< "$r")" == 1 ]]            # /.well-known sigue sirviendo
[[ "$(vhost_redireccion otro.com <<< "$r" | grep -c 'return 301')" == 1 ]]   # reapuntar no duplica
grep -qF 'https://otro.com$request_uri' <<< "$(vhost_redireccion otro.com <<< "$r")"
set +e; vhost_redireccion x.com <<< 'server { }' > /dev/null; rc=$?; set -e; [[ $rc == 3 ]]
# dominios.txt
mkdir "$tmp/c"; dominios_fijar "$tmp/c" a.com b.com a.com c.com b.com
[[ "$(dominios_canonico "$tmp/c")" == a.com && "$(dominios_alias "$tmp/c" | tr '\n' ' ')" == 'b.com c.com ' ]]
