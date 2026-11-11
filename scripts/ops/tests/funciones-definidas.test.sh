#!/usr/bin/env bash
# Sin ALTA_DOBLES, cada función que llaman alta-remote.sh y dominio-remote.sh existe de verdad: definida en
# lib/comun.sh, lib/alta.sh o en el propio script. Las pruebas con dobles no lo ven, porque el doble la define.
# Llamadas: las funciones que reemplaza tests/alta-dobles.sh y todo nombre con guion bajo en posición de
# comando (el estilo de las funciones de scripts/ops; ningún programa externo que usan lo lleva).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
CITAAGIL_ESTADO="$(mktemp -d)"; export CITAAGIL_ESTADO; trap 'rm -rf "$CITAAGIL_ESTADO"' EXIT
unset ALTA_DOBLES
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
# shellcheck source=scripts/ops/lib/alta.sh
source "$OPS/lib/alta.sh"
dobles="$(sed -n 's/^\([a-z_][a-z0-9_]*\)() {.*/\1/p' "$OPS/tests/alta-dobles.sh" | grep -vxE 'anota|falla_si' | sort -u)"
[[ -n "$dobles" ]]
llamadas() { # script → nombres en posición de comando (sin comentarios de línea completa)
  grep -vE '^[[:space:]]*#' "$1" |
    grep -oE '(^|[;&|({!]|\$\()[[:space:]]*((then|do|else|if|elif|while|until|!)[[:space:]]+)*[a-z_][a-z0-9_]*' |
    sed -E 's/.*[^a-z0-9_]([a-z_][a-z0-9_]*)$/\1/; s/^[[:space:]]*//' | sort -u
}
definidas_en() { sed -n 's/^[[:space:]]*\([a-z_][a-z0-9_]*\)() {.*/\1/p' "$1" | sort -u; }
fallas=0
for s in alta-remote.sh dominio-remote.sh baja-remote.sh; do
  propias="$(definidas_en "$OPS/$s")"
  revisadas=0; minimo=10; [[ "$s" != baja-remote.sh ]] || minimo=3
  while read -r f; do
    [[ -n "$f" ]] || continue
    grep -qxF "$f" <<< "$dobles" || [[ "$f" =~ ^[a-z][a-z0-9]*(_[a-z0-9]+)+$ ]] || continue
    revisadas=$(( revisadas + 1 ))
    if ! declare -F "$f" > /dev/null && ! grep -qxF "$f" <<< "$propias"; then
      echo "FALLA: $s llama a $f, que no está definida sin dobles"; fallas=1
    fi
  done < <(llamadas "$OPS/$s")
  # La extracción no puede quedar vacía: cada script llama al menos a estas.
  case "$s" in baja-remote.sh) esperadas="respaldo_final vigia_quitar sitio_borrar" ;; *) esperadas="asegurar_sitio vigia_poner salud_dominio" ;; esac
  for f in $esperadas; do llamadas "$OPS/$s" | grep -qxF "$f" || { echo "FALLA: no se vio $f en $s"; fallas=1; }; done
  (( revisadas >= minimo )) || { echo "FALLA: solo $revisadas funciones revisadas en $s"; fallas=1; }
done
exit "$fallas"
