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

vhost_redireccion() { # canónico (vhost en stdin → stdout); sale 3 si no hay bloque «location /»
  awk -v dest="$1" '
    /^[ \t]*location \/ \{[ \t]*$/ { print; ind = $0; sub(/location.*/, "", ind); print ind "  return 301 https://" dest "$request_uri;"; salta = 1; hubo = 1; next }
    salta && /^[ \t]*\}[ \t]*$/ { salta = 0; print; next }
    salta { next }
    { print }
    END { if (!hubo) exit 3 }'
}

dominios_canonico() { awk '$1 == "canonico" { print $2 }' "$1/dominios.txt" 2>/dev/null; return 0; }
dominios_alias() { awk '$1 == "alias" { print $2 }' "$1/dominios.txt" 2>/dev/null; return 0; }
dominios_fijar() { # dir canónico [alias…]: reescribe dominios.txt sin repetidos ni el canónico entre los alias
  local dir="$1" c="$2" a; shift 2
  { echo "canonico $c"; for a in "$@"; do if [[ "$a" != "$c" ]]; then echo "alias $a"; fi; done; } | awk '!visto[$0]++' > "$dir/dominios.txt"
}
