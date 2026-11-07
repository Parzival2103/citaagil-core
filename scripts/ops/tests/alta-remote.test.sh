#!/usr/bin/env bash
# alta-remote.sh con dobles: revisiones previas, orden de pasos, volver a correr y fallas (diseño V9 §6).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/staging" CITAAGIL_ESTADO="$tmp/estado"
export ALTA_LOG="$tmp/altas.log" ALERTA_ARCHIVO="$tmp/alertas" LLAMADAS="$tmp/llamadas"
export VPS_IPV4=2.24.197.198 VPS_IPV6=2a02:4780:75:43b2::1 ALTA_DOBLES="$OPS/tests/alta-dobles.sh"
mkdir -p "$CITAAGIL_ROOT"
IMG=ghcr.io/x/citaagil:1.2.3
alta() { : > "$LLAMADAS"; : > "$LLAMADAS.salud"; set +e; out="$(bash "$OPS/alta-remote.sh" "$@" 2>&1)"; rc=$?; set -e; }
ultima() { tail -n 1 <<< "$out"; }
llamo() { grep -qx "$1" "$LLAMADAS"; }
no() { if "$@"; then echo "debió fallar: $*"; exit 1; fi; }
alertas() { grep -c "$1" "$ALERTA_ARCHIVO" 2>/dev/null || true; }
base=(salonpedro salonpedro.com "$IMG" starter - pedro@ejemplo.com 'Pedro Pérez')

# 1. Simulación: nada cambia.
alta --dry-run "${base[@]}"
[[ $rc == 0 && "$(ultima)" == "RESULTADO: simulación"* && "$(ultima)" == *"puerto 3101"* ]]
no llamo instalar; [[ ! -e "$CITAAGIL_ROOT/salonpedro" ]]

# 2. DNS malo, del dominio o de un alias.
DNS_MALO=salonpedro.com alta "${base[@]}"; [[ $rc == 3 ]]; no llamo instalar
DNS_MALO=www.salonpedro.com alta --alias www.salonpedro.com "${base[@]}"; [[ $rc == 3 ]]; no llamo instalar

# El canónico no puede ser su propio alias.
alta --alias salonpedro.com "${base[@]}"; [[ $rc == 3 ]]; no llamo instalar

# 3. RAM.
RAM_MB=1000 alta "${base[@]}"; [[ $rc == 3 && "$(ultima)" == *RAM* ]]; no llamo instalar
RAM_MB=1000 alta --dry-run --forzar-ram "${base[@]}"; [[ $rc == 0 ]]; grep -q 'AVISO: RAM' "$ALTA_LOG"

# 4. Plan que no cuadra.
alta salonpedro salonpedro.com "$IMG" starter 2 pedro@ejemplo.com 'Pedro Pérez'; [[ $rc == 3 ]]
alta salonpedro salonpedro.com "$IMG" starter - no-es-correo 'Pedro Pérez'; [[ $rc == 3 ]]

# 5. Alta completa con un alias.
alta --alias www.salonpedro.com "${base[@]}"
[[ $rc == 0 && "$(ultima)" == "RESULTADO: alta lista: https://salonpedro.com en 1.2.3, puerto 3101" ]]
diff "$LLAMADAS" - <<'ESPERADO'
instalar
crear_propietario
asegurar_sitio salonpedro.com 3101 salonpedro
asegurar_certificado salonpedro.com
asegurar_limites salonpedro.com
cuerpo_26mb_pasa salonpedro.com
cuerpo_grande_rechazado salonpedro.com
asegurar_sitio www.salonpedro.com 3101 salonpedro
asegurar_certificado www.salonpedro.com
asegurar_redireccion www.salonpedro.com salonpedro.com
vigia_poner salonpedro https://salonpedro.com
ESPERADO
[[ "$(alertas 'ALTA salonpedro')" == 1 ]]
[[ "$(cat "$CITAAGIL_ROOT/salonpedro/dominios.txt")" == $'canonico salonpedro.com\nalias www.salonpedro.com' ]]
grep -qx 'salud_dominio salonpedro.com 1.2.3' "$LLAMADAS.salud"

# 6. Volver a correr: no reinstala, no repite el aviso, no duplica alias; ninguna contraseña a la vista.
alta --alias www.salonpedro.com "${base[@]}"
[[ $rc == 0 ]]; no llamo instalar
grep -qx 'salud_local 3101 1.2.3' "$LLAMADAS.salud"
[[ "$(alertas 'ALTA salonpedro')" == 1 ]]
[[ "$(cat "$CITAAGIL_ROOT/salonpedro/dominios.txt")" == $'canonico salonpedro.com\nalias www.salonpedro.com' ]]
no grep -q 'CITAAGIL_PW=.' "$ALTA_LOG" "$ALERTA_ARCHIVO"
no grep -qi 'password' "$ALTA_LOG" "$ALERTA_ARCHIVO"

# 7. Falla a medias y se retoma.
c7=(c7 c7.com "$IMG" plus - c7@ejemplo.com 'Siete')
FALLA_EN=asegurar_certificado alta "${c7[@]}"
[[ $rc == 4 && "$(alertas 'FALLA alta c7')" == 1 && "$(alertas 'ALTA c7')" == 0 ]]
alta "${c7[@]}"
[[ $rc == 0 && "$(alertas 'ALTA c7')" == 1 ]]; no llamo instalar
grep -q 'FALLA alta c7: .*Vuelve a correr alta-cliente.sh' "$ALERTA_ARCHIVO"

# 8. Ya existe con otra URL.
alta salonpedro pedro.mx "$IMG" starter - pedro@ejemplo.com 'Pedro Pérez'
[[ $rc == 3 && "$(ultima)" == *dominio-cliente.sh* ]]

# 9. El dominio ya es de otra instalación.
alta otro salonpedro.com "$IMG" starter - otro@ejemplo.com 'Otro'
[[ $rc == 3 && "$(ultima)" == *"ya es la URL de"* ]]; no llamo instalar

# 10. Otra alta en curso.
mkdir -p "$CITAAGIL_ESTADO"
exec 7>"$CITAAGIL_ESTADO/.alta.lock"; flock -n 7
alta --dry-run c10 c10.com "$IMG" starter - c10@ejemplo.com 'Diez'
[[ $rc == 3 && "$(ultima)" == *"en curso"* ]]
exec 7>&-

# Uso.
alta salonpedro; [[ $rc == 2 ]]
alta --rara "${base[@]}"; [[ $rc == 2 ]]

# enlace-propietario.sh: sin la instalación sale 2 sin llamar a Docker; sin correo, uso.
set +e; bash "$OPS/enlace-propietario.sh" no-existe a@b.co > /dev/null 2>&1; rc=$?; set -e; [[ $rc == 2 ]]
set +e; bash "$OPS/enlace-propietario.sh" salonpedro > /dev/null 2>&1; rc=$?; set -e; [[ $rc == 2 ]]
