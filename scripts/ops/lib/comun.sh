# shellcheck shell=bash
# Funciones comunes de los scripts del servidor. Se carga con `source`; no se ejecuta.
# Respaldos y estado solo para root (revisión de seguridad A3).
umask 077
CITAAGIL_OPS="${CITAAGIL_OPS:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
CITAAGIL_ESTADO="${CITAAGIL_ESTADO:-/var/lib/citaagil/estado}"
# Clientes en $CITAAGIL_ROOT/<cliente>; staging vive aparte, en $CITAAGIL_EXTRA.
CITAAGIL_ROOT="${CITAAGIL_ROOT:-/srv/citaagil}"
CITAAGIL_EXTRA="${CITAAGIL_EXTRA:-/docker/staging-citaagil}"

dc() { docker compose --profile prod "$@"; }
envget() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2-; }
envset() {
  if grep -qE "^$1=" .env; then sed -i.tmp "s|^$1=.*|$1=$2|" .env && rm -f .env.tmp
  else printf '%s=%s\n' "$1" "$2" >> .env; fi
}
# Directorio de cada instalación, uno por línea: los clientes y staging. Omite `_ensayo-*` y carpetas
# sin `.env`. Es la única lista: backup, healthcheck y el ensayo recorren las mismas instalaciones.
instalaciones() {
  local d
  for d in "$CITAAGIL_ROOT"/* "$CITAAGIL_EXTRA"; do
    [[ -f "$d/.env" && "$(basename "$d")" != _ensayo-* ]] && printf '%s\n' "$d"
  done
  return 0
}
# Nombre de la instalación en alertas y bitácoras: staging se llama «staging»; un cliente, su carpeta.
# La carpeta del hosting sigue siendo `basename` (respaldos y vigia.ini no cambian).
etiqueta() { if [[ "$1" == "$CITAAGIL_EXTRA" ]]; then echo staging; else basename "$1"; fi; }
# Directorio de una instalación por su carpeta o por «staging».
dir_de() {
  local d
  while read -r d; do
    [[ "$(basename "$d")" == "$1" || "$(etiqueta "$d")" == "$1" ]] && { echo "$d"; return 0; }
  done < <(instalaciones)
  return 1
}
# Nombres en stdin (ordenables por fecha en el nombre); escribe los que sobran para quedarse con los N mayores.
sobrantes() { sort | head -n "-$1"; }

# marcar CLAVE ok|falla "texto de falla" "texto de recuperación"
# Avisa al pasar a falla, recuerda cada 2 h mientras siga y avisa al recuperarse (diseño V9 §3).
marcar() {
  local f="$CITAAGIL_ESTADO/$1" now prev=ok since=0 last=0
  mkdir -p "$CITAAGIL_ESTADO"; now="$(date +%s)"
  [[ -f "$f" ]] && read -r prev since last < "$f"
  if [[ "$2" == falla ]]; then
    if [[ "$prev" != falla ]]; then
      "$CITAAGIL_OPS/alerta.sh" "$3" || true; echo "falla $now $now" > "$f"
    elif (( now - last >= 7200 )); then
      "$CITAAGIL_OPS/alerta.sh" "$3 (sigue desde $(date -u -d "@$since" +%H:%M) UTC)" || true
      echo "falla $since $now" > "$f"
    fi
  else
    [[ "$prev" == falla ]] && { "$CITAAGIL_OPS/alerta.sh" "$4" || true; }
    echo "ok $now $now" > "$f"
  fi
}
