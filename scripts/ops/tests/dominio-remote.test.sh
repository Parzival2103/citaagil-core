#!/usr/bin/env bash
# dominio-remote.sh con dobles: cambio de canónico, vuelta atrás, alias y sin cambios (diseño V9 §6).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/staging" CITAAGIL_ESTADO="$tmp/estado"
export ALTA_LOG="$tmp/altas.log" ALERTA_ARCHIVO="$tmp/alertas" LLAMADAS="$tmp/llamadas" ALTA_ESPERA=0
export VPS_IPV4=2.24.197.198 VPS_IPV6=2a02:4780:75:43b2::1 ALTA_DOBLES="$OPS/tests/alta-dobles.sh"
D="$CITAAGIL_ROOT/salonpedro"
fresca() {
  rm -rf "$D"; mkdir -p "$D" "$CITAAGIL_EXTRA"
  printf 'APP_URL=https://salonpedro.citaagil.com\nBETTER_AUTH_URL=https://salonpedro.citaagil.com\nWEB_PORT=3101\nAPP_VERSION=1.2.3\n' > "$D/.env"
  printf 'canonico salonpedro.citaagil.com\nalias viejo-alias.com\n' > "$D/dominios.txt"
  printf 'APP_URL=https://staging.citaagil.com\nWEB_PORT=3040\n' > "$CITAAGIL_EXTRA/.env"
}
dom() { : > "$LLAMADAS"; : > "$LLAMADAS.salud"; set +e; out="$(bash "$OPS/dominio-remote.sh" "$@" 2>&1)"; rc=$?; set -e; }
no() { if "$@"; then echo "debió fallar: $*"; exit 1; fi; }
llamo() { grep -qx "$1" "$LLAMADAS"; }
recreaciones() { grep -c '^dc up -d --force-recreate web worker$' "$LLAMADAS" || true; }
alertas() { grep -c "$1" "$ALERTA_ARCHIVO" 2>/dev/null || true; }

# 1. Cambio de canónico.
fresca
dom salonpedro salonpedro.com
[[ $rc == 0 && "$(tail -n 1 <<< "$out")" == "RESULTADO: https://salonpedro.com es el canónico de salonpedro" ]]
grep -qx 'APP_URL=https://salonpedro.com' "$D/.env" && grep -qx 'BETTER_AUTH_URL=https://salonpedro.com' "$D/.env"
ls "$D"/.env.dominio-*.bak > /dev/null
[[ "$(recreaciones)" == 1 ]]
llamo 'asegurar_sitio salonpedro.com 3101 salonpedro'
# El canónico lleva el tope de cuerpo y se comprueba antes de cambiar la URL.
[[ "$(grep -nE '^(asegurar_certificado|asegurar_limites|cuerpo_26mb_pasa|cuerpo_grande_rechazado) salonpedro.com$' "$LLAMADAS" | cut -d' ' -f1 | cut -d: -f2 | tr '\n' ' ')" == 'asegurar_certificado asegurar_limites cuerpo_26mb_pasa cuerpo_grande_rechazado ' ]]
llamo 'asegurar_redireccion salonpedro.citaagil.com salonpedro.com'
llamo 'asegurar_redireccion viejo-alias.com salonpedro.com'
llamo 'vigia_poner salonpedro https://salonpedro.com'
grep -qx 'salud_dominio salonpedro.com 1.2.3' "$LLAMADAS.salud"
[[ "$(cat "$D/dominios.txt")" == $'canonico salonpedro.com\nalias salonpedro.citaagil.com\nalias viejo-alias.com' ]]
[[ "$(alertas 'DOMINIO salonpedro')" == 1 ]]

# 2. Volver a correr: no recrea ni repite el aviso.
dom salonpedro salonpedro.com
[[ $rc == 0 && "$(recreaciones)" == 0 && "$(alertas 'DOMINIO salonpedro')" == 1 ]]
llamo 'asegurar_redireccion salonpedro.citaagil.com salonpedro.com'

# 3. La app no responde en el dominio nuevo: vuelve al .env anterior.
fresca
SALUD_MALA=1 dom salonpedro salonpedro.com
[[ $rc == 5 && "$(recreaciones)" == 2 ]]
grep -qx 'APP_URL=https://salonpedro.citaagil.com' "$D/.env" && grep -qx 'BETTER_AUTH_URL=https://salonpedro.citaagil.com' "$D/.env"
[[ "$(cat "$D/dominios.txt")" == $'canonico salonpedro.citaagil.com\nalias viejo-alias.com' ]]
[[ "$(alertas 'FALLA dominio salonpedro')" == 1 ]]
no llamo 'vigia_poner salonpedro https://salonpedro.com'

# 4. Alias: no toca el .env ni recrea.
cp "$D/.env" "$tmp/env-antes"
dom --alias salonpedro www.salonpedro.com
[[ $rc == 0 && "$(recreaciones)" == 0 ]]; cmp -s "$D/.env" "$tmp/env-antes"
llamo 'asegurar_redireccion www.salonpedro.com salonpedro.citaagil.com'
# Un alias redirige: no lleva el tope de cuerpo.
if grep -qE '^(asegurar_limites|cuerpo_grande_rechazado) ' "$LLAMADAS"; then echo "un alias no lleva el tope"; exit 1; fi
[[ "$(cat "$D/dominios.txt")" == $'canonico salonpedro.citaagil.com\nalias viejo-alias.com\nalias www.salonpedro.com' ]]

# 5. Sin cambios.
dom nadie nadie.com; [[ $rc == 3 ]]
dom staging otro.com; [[ $rc == 3 ]]
DNS_MALO=pedro.mx dom salonpedro pedro.mx; [[ $rc == 3 ]]; no llamo 'asegurar_sitio pedro.mx 3101 salonpedro'
dom --alias salonpedro salonpedro.citaagil.com; [[ $rc == 3 ]]                     # el canónico no es alias de sí mismo
dom salonpedro viejo-alias.com; [[ $rc == 3 && "$out" == *"alias"* ]]; [[ "$(recreaciones)" == 0 ]]   # un alias no se promueve
dom salonpedro staging.citaagil.com; [[ $rc == 3 ]]                                 # reservado
cmp -s "$D/.env" "$tmp/env-antes"

# Uso.
dom salonpedro; [[ $rc == 2 ]]
dom --rara salonpedro x.com; [[ $rc == 2 ]]

# Vuelta atrás sin dominios.txt previo: no deja uno vacío.
fresca; rm "$D/dominios.txt"
SALUD_MALA=1 dom salonpedro salonpedro.com; [[ $rc == 5 && ! -e "$D/dominios.txt" ]]
