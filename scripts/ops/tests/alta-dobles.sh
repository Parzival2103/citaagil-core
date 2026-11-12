# shellcheck shell=bash
# Dobles de alta-remote.sh y dominio-remote.sh (ALTA_DOBLES): reemplazan todo lo que toca Docker, red,
# CloudPanel o el hosting. Las llamadas con efecto se anotan en $LLAMADAS, una por línea.
# Variables: RAM_MB (5000), SITIOS, DNS_MALO y FALLA_EN (listas separadas por espacio), SALUD_MALA (no vacío = falla).
# shellcheck disable=SC2034 # PUERTO, URL y VERSION son del script que carga este archivo
anota() { echo "$*" >> "$LLAMADAS"; }
falla_si() { if [[ " ${FALLA_EN:-} " == *" $1 "* ]]; then echo "doble: falla $1"; return 1; fi; }
ram_disponible_mb() { echo "${RAM_MB:-5000}"; }
swap_usado_pct() { echo 0; }
puertos_ocupados() { printf '3040\n3100\n'; }
dns_apunta() { if [[ " ${DNS_MALO:-} " == *" $1 "* ]]; then echo "$1: el registro A no es este VPS"; return 1; fi; }
imagen_disponible() { return 0; }
# SITIOS="dominio=url_proxy ..." simula sitios que ya existen en CloudPanel (por defecto, ninguno).
sitio_existe() { [[ " ${SITIOS:-} " == *" $1="* ]]; }
sitio_proxy() { local p; for p in ${SITIOS:-}; do [[ "${p%%=*}" == "$1" ]] && { echo "${p#*=}"; return; }; done; echo ""; }
instalar() {
  anota instalar; mkdir -p "$DIR"
  printf 'APP_URL=%s\nBETTER_AUTH_URL=%s\nWEB_PORT=%s\nAPP_VERSION=%s\n' "$URL" "$URL" "$PUERTO" "$VERSION" > "$DIR/.env"
}
# Las de salud anotan en $LLAMADAS.salud, aparte, para no mezclarse con el orden de los pasos.
salud_local() { echo "salud_local $*" >> "$LLAMADAS.salud"; [[ -f "$DIR/.env" ]]; }
salud_dominio() { echo "salud_dominio $*" >> "$LLAMADAS.salud"; [[ -z "${SALUD_MALA:-}" && -f "$DIR/.env" ]]; }
crear_propietario() { anota crear_propietario; falla_si crear_propietario; }
asegurar_sitio() { anota asegurar_sitio "$@"; falla_si asegurar_sitio; }
asegurar_certificado() { anota asegurar_certificado "$@"; falla_si asegurar_certificado; }
cuerpo_26mb_pasa() { anota cuerpo_26mb_pasa "$@"; falla_si cuerpo_26mb_pasa; }
asegurar_limites() { anota asegurar_limites "$@"; falla_si asegurar_limites; }
cuerpo_grande_rechazado() { anota cuerpo_grande_rechazado "$@"; falla_si cuerpo_grande_rechazado; }
asegurar_redireccion() { anota asegurar_redireccion "$@"; falla_si asegurar_redireccion; }
vigia_poner() { anota vigia_poner "$@"; falla_si vigia_poner; }
dc() { anota dc "$@"; }
# Un respaldo que sí subió toca ULTIMA_SUBIDA; con RESPALDO_NO_SUBE sale 0 pero no sube (como backup.sh sin hosting).
respaldo_final() { anota respaldo_final; falla_si respaldo_final || return 1; [[ -n "${RESPALDO_NO_SUBE:-}" ]] || { mkdir -p "$DIR/backups"; touch "$DIR/backups/ULTIMA_SUBIDA"; }; }
vigia_quitar() { anota vigia_quitar "$@"; falla_si vigia_quitar; }
sitio_borrar() { anota sitio_borrar "$@"; falla_si sitio_borrar; }
