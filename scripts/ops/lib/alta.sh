# shellcheck shell=bash
# Alta de clientes y dominios (diseño V9 §6). Se carga con `source` después de lib/comun.sh; no se ejecuta.
# Las funciones que fallan escriben el motivo en stdout, en una línea, para quien las llama.
ALTA_PUERTO_DESDE="${ALTA_PUERTO_DESDE:-3100}"
ALTA_RAM_INSTALACION_MB="${ALTA_RAM_INSTALACION_MB:-410}"
ALTA_RAM_RESERVA_MB="${ALTA_RAM_RESERVA_MB:-1024}"
ALTA_MEMINFO="${ALTA_MEMINFO:-/proc/meminfo}"
ALTA_RESOLVEDORES="${ALTA_RESOLVEDORES:-1.1.1.1 8.8.8.8}"
# Dominios que no son de ninguna instalación: el sitio público, el sistema anterior y staging.
ALTA_RESERVADOS="citaagil.com www.citaagil.com app.citaagil.com portal.citaagil.com api.citaagil.com staging.citaagil.com demo.citaagil.com"

validar_cliente() { # nombre de la carpeta (y de la instalación en vigia.ini y en el hosting)
  [[ "$1" =~ ^[a-z0-9][a-z0-9-]{0,22}[a-z0-9]$ ]] || { echo "nombre inválido: «$1» (minúsculas, números y guiones; 2 a 24)"; return 1; }
  case "$1" in citaagil*|staging*) echo "nombre reservado: $1"; return 1 ;; esac
}

validar_dominio() { # dominio sin esquema
  local r
  [[ "$1" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$ ]] || { echo "dominio inválido: «$1» (sin https:// ni barra, en minúsculas)"; return 1; }
  for r in $ALTA_RESERVADOS; do [[ "$1" == "$r" ]] && { echo "dominio reservado: $1"; return 1; }; done
  return 0
}

limites_de_plan() { # plan [salones] → "MAX_VENUES MAX_USERS" (mismas reglas que planMismatch en src/lib/config.ts)
  local v="${2:-}"
  case "$1" in
    starter) [[ -z "$v" || "$v" == 1 ]] || return 1; echo "1 3" ;;
    plus) [[ -z "$v" || "$v" == 3 ]] || return 1; echo "3 8" ;;
    max) v="${v:-5}"; [[ "$v" =~ ^[0-9]+$ ]] && (( v >= 5 )) || return 1; echo "$v $(( 20 + (v - 5) * 6 ))" ;;
    *) return 1 ;;
  esac
}

elegir_puerto() { # desde; puertos ocupados en stdin
  local p="$1" x; local -A usado=()
  while read -r x; do [[ "$x" =~ ^[0-9]+$ ]] && usado[$x]=1; done
  while [[ -n "${usado[$p]:-}" ]]; do p=$(( p + 1 )); done
  (( p <= 3999 )) || { echo "no hay puertos libres entre $1 y 3999"; return 1; }
  echo "$p"
}

ips_publicas() { # A|AAAA dominio → IPs únicas según los resolvedores públicos (sin los CNAME)
  local r patron='^[0-9]+(\.[0-9]+){3}$'
  [[ "$1" == AAAA ]] && patron='^[0-9a-fA-F]*:[0-9a-fA-F:]*$'
  for r in $ALTA_RESOLVEDORES; do dig +short +time=3 +tries=2 "$1" "$2" "@$r" 2>/dev/null; done | grep -E "$patron" | sort -u
  return 0
}

dns_apunta() { # dominio ipv4 [ipv6]: el A es solo este VPS y el AAAA está vacío o es este VPS
  local a aaaa
  a="$(ips_publicas A "$1")"; aaaa="$(ips_publicas AAAA "$1")"
  [[ "$a" == "$2" ]] || { echo "$1: el registro A es «${a//$'\n'/ }»; debe ser solo $2 (en 1.1.1.1 y 8.8.8.8)"; return 1; }
  [[ -z "$aaaa" || ( -n "${3:-}" && "$aaaa" == "$3" ) ]] ||
    { echo "$1: tiene AAAA «${aaaa//$'\n'/ }», que no es este VPS; bórralo o apúntalo a ${3:-(este VPS no tiene IPv6)}"; return 1; }
}

ram_disponible_mb() { awk '/^MemAvailable:/ { print int($2 / 1024) }' "$ALTA_MEMINFO"; }
swap_usado_pct() { awk '/^SwapTotal:/ { t = $2 } /^SwapFree:/ { f = $2 } END { print (t > 0) ? int((t - f) * 100 / t) : 0 }' "$ALTA_MEMINFO"; }
ram_alcanza() { # disponible_mb
  local queda=$(( $1 - ALTA_RAM_INSTALACION_MB ))
  (( queda >= ALTA_RAM_RESERVA_MB )) ||
    { echo "RAM: hay $1 MB disponibles; con otra instalación (${ALTA_RAM_INSTALACION_MB} MB) quedarían $queda MB, menos que la reserva de ${ALTA_RAM_RESERVA_MB} MB"; return 1; }
}

ini_valor() { # sección clave (INI en stdin)
  awk -v s="[$1]" -v k="$2" '
    { t = $0; gsub(/^[ \t]+|[ \t]+$/, "", t) }
    t ~ /^\[.*\]$/ { d = (t == s); next }
    d && t !~ /^;/ { c = t; sub(/[ \t]*=.*/, "", c); if (c == k) { v = t; sub(/^[^=]*=[ \t]*/, "", v); print v; exit } }'
}

ini_poner() { # sección clave valor (INI en stdin → stdout)
  awk -v s="[$1]" -v k="$2" -v v="$3" '
    function poner() { if (!hecho) { print k " = " v; hecho = 1 } }
    { t = $0; gsub(/^[ \t]+|[ \t]+$/, "", t) }
    t ~ /^\[.*\]$/ { if (dentro) poner(); dentro = (t == s); if (dentro) visto = 1; print; next }
    dentro && t !~ /^;/ { c = t; sub(/[ \t]*=.*/, "", c); if (c == k) { poner(); next } }
    { print }
    END { if (dentro) poner(); else if (!visto) { print ""; print s; poner() } }'
}

ini_quitar() { # sección clave (INI en stdin → stdout): quita solo esa línea, en esa sección
  awk -v s="[$1]" -v k="$2" '
    { t = $0; gsub(/^[ \t]+|[ \t]+$/, "", t) }
    t ~ /^\[.*\]$/ { d = (t == s); print; next }
    d && t !~ /^;/ { c = t; sub(/[ \t]*=.*/, "", c); if (c == k) next }
    { print }'
}

vhost_redireccion() { # canónico (vhost en stdin → stdout); sale 3 si no hay bloque «location /»
  awk -v dest="$1" '
    /^[ \t]*location \/ \{[ \t]*$/ { print; ind = $0; sub(/location.*/, "", ind); print ind "  return 301 https://" dest "$request_uri;"; salta = 1; hubo = 1; next }
    salta && /^[ \t]*\}[ \t]*$/ { salta = 0; print; next }
    salta { next }
    { print }
    END { if (!hubo) exit 3 }'
}

# Tope de cuerpo (spec §10 «Seguridad»; revisión de seguridad M3): 2 MB en el server, que cubre a las
# Server Actions (1 MB) y corta los 64 MB globales; 26 MB solo en /api/payment-proofs. Va antes del
# primer «location /», una sola vez. vhost en stdin → stdout; sale 3 si no hay bloque «location /».
vhost_limites() {
  awk '
    { linea[++n] = $0 }
    /^[ \t]*location = \/api\/payment-proofs \{/ { ya = 1 }
    END {
      for (i = 1; i <= n; i++) {
        if (linea[i] ~ /^[ \t]*location \/ \{[ \t]*$/) {
          if (!ya && !hubo) {
            ind = linea[i]; sub(/location.*/, "", ind)
            print ind "client_max_body_size 2m;"
            print ind "location = /api/payment-proofs {"
            print ind "  client_max_body_size 26m;"
            print ind "  try_files $uri @reverse_proxy;"
            print ind "}"
          }
          hubo = 1
        }
        print linea[i]
      }
      if (!hubo) exit 3
    }'
}

dominios_canonico() { awk '$1 == "canonico" { print $2 }' "$1/dominios.txt" 2>/dev/null; return 0; }
dominios_alias() { awk '$1 == "alias" { print $2 }' "$1/dominios.txt" 2>/dev/null; return 0; }
dominios_fijar() { # dir canónico [alias…]: reescribe dominios.txt sin repetidos ni el canónico entre los alias
  local dir="$1" c="$2" a; shift 2
  { echo "canonico $c"; for a in "$@"; do if [[ "$a" != "$c" ]]; then echo "alias $a"; fi; done; } | awk '!visto[$0]++' > "$dir/dominios.txt"
}

# --- Con efecto: CloudPanel, certificado, límite de cuerpo y vigía (las pruebas las reemplazan con dobles) ---
CLP_DB="${CLP_DB:-/home/clp/htdocs/app/data/db.sq3}"
NGINX_SITIOS="${NGINX_SITIOS:-/etc/nginx/sites-enabled}"
ALTA_VHOSTS_BAK="${ALTA_VHOSTS_BAK:-/var/lib/citaagil/vhosts}"
VIGIA_REMOTO="${VIGIA_REMOTO:-hosting:vigia/vigia.ini}"
export RCLONE_CONFIG="${RCLONE_CONFIG:-/etc/citaagil/rclone.conf}"

vps_ipv4() { ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1; }
vps_ipv6() { ip -6 route get 2606:4700:4700::1111 2>/dev/null | sed -n 's/.* src \([0-9a-f:]*\).*/\1/p' | head -n 1; }

# El sqlite de CloudPanel se toca como `clp`: un diario creado por root le impediría escribir después.
# Los dominios y usuarios que se interpolan ya pasaron por validar_dominio/validar_cliente.
clp_sql() { sudo -u clp sqlite3 "$CLP_DB" "$@"; }
sitio_existe() { [[ "$(clp_sql "select count(*) from site where domain_name = '$1'")" != 0 ]]; }
sitio_proxy() { clp_sql "select reverse_proxy_url from site where domain_name = '$1'"; }
# `systemctl reload nginx` y `clpctl` vuelven antes de que los procesos nuevos de nginx tomen la
# configuración: una comprobación inmediata ve la vieja (el certificado provisional, o 400 en vez de 413).
# Tras cada cambio se esperan NGINX_ESPERA segundos (5 por defecto; las pruebas ponen 0).
nginx_asentar() { sleep "${NGINX_ESPERA:-5}"; }
usuario_libre() { # cliente
  local u="ca-$1" n=2
  while id -u "$u" > /dev/null 2>&1 || [[ "$(clp_sql "select count(*) from site where user = '$u'")" != 0 ]]; do u="ca-$1-$n"; n=$(( n + 1 )); done
  echo "$u"
}
puertos_ocupados() {
  local f
  ss -ltnH 2>/dev/null | awk '{ print $4 }' | sed -n 's/.*:\([0-9][0-9]*\)$/\1/p'
  for f in "$CITAAGIL_ROOT"/*/.env "$CITAAGIL_EXTRA/.env"; do [[ -f "$f" ]] && sed -n 's/^WEB_PORT=//p' "$f"; done
  clp_sql "select reverse_proxy_url from site where reverse_proxy_url is not null" 2>/dev/null | sed -n 's|.*:\([0-9][0-9]*\)/\{0,1\}$|\1|p'
  return 0
}

asegurar_sitio() { # dominio puerto cliente
  local url="http://127.0.0.1:$2" actual pw
  if sitio_existe "$1"; then
    actual="$(sitio_proxy "$1")"
    [[ "$actual" == "$url" ]] && return 0
    echo "$1 ya es un sitio de CloudPanel (${actual:-sin proxy}), no de $url"; return 1
  fi
  # La contraseña del usuario de sitio no se usa: nadie entra por SSH/SFTP a estos sitios. No se guarda.
  pw="$(openssl rand -base64 24 | tr -d '/+=\n')-Aa1"
  clpctl site:add:reverse-proxy --domainName="$1" --reverseProxyUrl="$url" --siteUser="$(usuario_libre "$3")" --siteUserPassword="$pw" > /dev/null 2>&1
  nginx_asentar
  [[ "$(sitio_proxy "$1")" == "$url" ]] || { echo "clpctl no creó el proxy de $1"; return 1; }
}

# Borra el sitio de CloudPanel (la baja de una instalación). La opción --force, que evita la pregunta
# interactiva, se confirma en el VPS con `clpctl site:delete --help` (pendiente del coordinador).
sitio_borrar() { # dominio
  sitio_existe "$1" || return 0
  clpctl site:delete --domainName="$1" --force > /dev/null 2>&1
  nginx_asentar
  ! sitio_existe "$1" || { echo "clpctl no borró el sitio $1"; return 1; }
}

cert_valido() { # dominio
  # Sin -f: cualquier código HTTP sirve; lo que importa es que curl confíe en el certificado para ese nombre.
  curl -sS -o /dev/null --max-time 10 --resolve "$1:443:127.0.0.1" "https://$1/.well-known/citaagil" 2>/dev/null || return 1
  echo | openssl s_client -connect 127.0.0.1:443 -servername "$1" 2>/dev/null | openssl x509 -noout -checkend 604800 > /dev/null 2>&1
}
asegurar_certificado() { # dominio
  cert_valido "$1" && return 0
  clpctl lets-encrypt:install:certificate --domainName="$1" > /dev/null 2>&1
  nginx_asentar
  cert_valido "$1" || { echo "no se pudo emitir el certificado de $1 (Let's Encrypt; revisa el DNS)"; return 1; }
}

# Salud de una instalación: "db":"ok" y, si se da la versión, que sea esa. Sin -f: un 503 trae el cuerpo.
salud_con() { # cuerpo [versión]
  [[ "$1" == *'"db":"ok"'* && ( -z "${2:-}" || "$1" == *"\"version\":\"$2\""* ) ]]
}
salud_local() { # puerto [versión]: directo al contenedor, sin nginx
  salud_con "$(curl -sS --max-time 5 "http://127.0.0.1:$1/api/health" 2>/dev/null)" "${2:-}"
}
salud_dominio() { # dominio [versión]: por nginx y el certificado de ese dominio
  salud_con "$(curl -sS --max-time 10 --resolve "$1:443:127.0.0.1" "https://$1/api/health" 2>/dev/null)" "${2:-}"
}

cuerpo_26mb_pasa() { # dominio: 26 MiB por nginx no reciben 413 (docs/tecnica/operacion.md, Proxy inverso)
  local code
  code="$(head -c 27262976 /dev/zero | curl -sS -o /dev/null -w '%{http_code}' --max-time 120 --resolve "$1:443:127.0.0.1" \
    -H 'Content-Type: application/octet-stream' --data-binary @- "https://$1/api/payment-proofs" 2>/dev/null)"
  [[ -n "$code" && "$code" != 000 && "$code" != 413 ]] || { echo "$1: un cuerpo de 26 MB en /api/payment-proofs recibe ${code:-nada}; el proxy debe permitir al menos 26 MB"; return 1; }
}

# Cambia el vhost de un dominio, en el archivo y en la plantilla de CloudPanel, con un filtro puro
# (vhost en stdin → stdout; sale distinto de 0 sin «location /»). Respalda los dos en ALTA_VHOSTS_BAK,
# vuelve atrás si nginx -t o el sqlite fallan, y recarga nginx.
vhost_cambiar() { # dominio filtro [argumentos del filtro]
  local d="$1" f="$NGINX_SITIOS/$1.conf" tmp bak; shift
  [[ -f "$f" ]] || { echo "no existe $f"; return 1; }
  tmp="$(mktemp -d)"; mkdir -p "$ALTA_VHOSTS_BAK"; bak="$ALTA_VHOSTS_BAK/$d.conf.$(date -u +%Y%m%dT%H%M%SZ)"
  cp "$f" "$bak"
  clp_sql "select vhost_template from site where domain_name = '$d'" > "$tmp/plantilla" && cp "$tmp/plantilla" "$bak.plantilla"
  if ! "$@" < "$f" > "$tmp/conf" || ! "$@" < "$tmp/plantilla" > "$tmp/plantilla.n"; then
    rm -rf "$tmp"; echo "el vhost de $d no tiene el bloque «location /» esperado; no se tocó"; return 1
  fi
  cp "$tmp/conf" "$f"
  if ! nginx -t > /dev/null 2>&1; then cp "$bak" "$f"; rm -rf "$tmp"; echo "nginx -t rechazó el vhost de $d; quedó como estaba"; return 1; fi
  if ! printf "update site set vhost_template = '%s' where domain_name = '%s';\n" "$(sed "s/'/''/g" "$tmp/plantilla.n")" "$d" | clp_sql; then
    cp "$bak" "$f"; rm -rf "$tmp"; echo "no se pudo guardar la plantilla de $d en CloudPanel; quedó como estaba"; return 1
  fi
  rm -rf "$tmp"
  systemctl reload nginx || { echo "nginx no recargó"; return 1; }
  nginx_asentar
}

asegurar_redireccion() { # alias canónico
  local linea="return 301 https://$2\$request_uri;"
  [[ -f "$NGINX_SITIOS/$1.conf" ]] || { echo "no existe $NGINX_SITIOS/$1.conf"; return 1; }
  if ! grep -qF "$linea" "$NGINX_SITIOS/$1.conf"; then vhost_cambiar "$1" vhost_redireccion "$2" || return 1; fi
  [[ "$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 10 --resolve "$1:443:127.0.0.1" "https://$1/prueba?x=1" 2>/dev/null)" == "301 https://$2/prueba?x=1" ]] ||
    { echo "$1 no redirige a $2"; return 1; }
}

asegurar_limites() { # dominio canónico: tope de cuerpo del vhost (vhost_limites)
  [[ -f "$NGINX_SITIOS/$1.conf" ]] || { echo "no existe $NGINX_SITIOS/$1.conf"; return 1; }
  grep -qF 'location = /api/payment-proofs {' "$NGINX_SITIOS/$1.conf" || vhost_cambiar "$1" vhost_limites
}

cuerpo_grande_rechazado() { # dominio: 3 MiB en /api/auth reciben 413 (tope de 2 MB del vhost)
  local code
  code="$(head -c 3145728 /dev/zero | curl -sS -o /dev/null -w '%{http_code}' --max-time 60 --resolve "$1:443:127.0.0.1" \
    -H 'Content-Type: application/json' --data-binary @- "https://$1/api/auth/sign-in/email" 2>/dev/null)" || true
  [[ "$code" == 413 ]] || { echo "$1: un cuerpo de 3 MB en /api/auth/sign-in/email recibe ${code:-nada}; el vhost debe cortarlo con 413 (tope de 2 MB)"; return 1; }
}

vigia_poner() { # nombre url
  local tmp rc=0 dir="${VIGIA_REMOTO%/*}"
  tmp="$(mktemp -d)"
  if ! rclone cat "$VIGIA_REMOTO" > "$tmp/ini" 2>/dev/null || [[ ! -s "$tmp/ini" ]]; then rm -rf "$tmp"; echo "no se pudo leer $VIGIA_REMOTO"; return 1; fi
  if [[ "$(ini_valor instalaciones "$1" < "$tmp/ini")" != "$2" ]]; then
    { ini_poner instalaciones "$1" "$2" < "$tmp/ini" > "$tmp/nuevo" &&
      rclone copyto "$tmp/ini" "$VIGIA_REMOTO.bak-$(date -u +%Y%m%dT%H%M%SZ)" &&
      rclone copyto "$tmp/nuevo" "$VIGIA_REMOTO"; } || rc=1
    rclone lsf "$dir" --include 'vigia.ini.bak-*' 2>/dev/null | sobrantes 3 | while read -r b; do rclone deletefile "$dir/$b" || true; done
  fi
  [[ $rc == 0 && "$(rclone cat "$VIGIA_REMOTO" 2>/dev/null | ini_valor instalaciones "$1")" == "$2" ]] || rc=1
  rm -rf "$tmp"
  (( rc == 0 )) || echo "vigia.ini no quedó con $1 = $2"
  return "$rc"
}

vigia_quitar() { # nombre: espejo de vigia_poner; si la clave no estaba, sale 0 sin escribir
  local tmp rc=0 dir="${VIGIA_REMOTO%/*}"
  tmp="$(mktemp -d)"
  if ! rclone cat "$VIGIA_REMOTO" > "$tmp/ini" 2>/dev/null || [[ ! -s "$tmp/ini" ]]; then rm -rf "$tmp"; echo "no se pudo leer $VIGIA_REMOTO"; return 1; fi
  if [[ -n "$(ini_valor instalaciones "$1" < "$tmp/ini")" ]]; then
    { ini_quitar instalaciones "$1" < "$tmp/ini" > "$tmp/nuevo" &&
      rclone copyto "$tmp/ini" "$VIGIA_REMOTO.bak-$(date -u +%Y%m%dT%H%M%SZ)" &&
      rclone copyto "$tmp/nuevo" "$VIGIA_REMOTO"; } || rc=1
    rclone lsf "$dir" --include 'vigia.ini.bak-*' 2>/dev/null | sobrantes 3 | while read -r b; do rclone deletefile "$dir/$b" || true; done
  fi
  [[ $rc == 0 && -z "$(rclone cat "$VIGIA_REMOTO" 2>/dev/null | ini_valor instalaciones "$1")" ]] || rc=1
  rm -rf "$tmp"
  (( rc == 0 )) || echo "vigia.ini sigue con $1"
  return "$rc"
}
