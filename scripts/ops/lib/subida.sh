# shellcheck shell=bash
# Antes de subir los scripts al VPS (subir-ops.sh) desde la Mac: solo código revisado llega al servidor.
# Se carga con `source` desde alta-cliente.sh y dominio-cliente.sh; corre en bash 3.2.
# subida_permitida <raíz del repo>: 0 si la carpeta está en main, sin cambios sin commitear (tampoco archivos
# nuevos) e igual a origin/main después de `git fetch`. Si no, escribe el motivo en stdout y devuelve 1.
subida_permitida() {
  local raiz="$1" rama
  rama="$(git -C "$raiz" rev-parse --abbrev-ref HEAD 2>/dev/null)" || { echo "$raiz no es un repositorio git"; return 1; }
  [[ "$rama" == main ]] || { echo "la carpeta local está en la rama «$rama», no en main"; return 1; }
  [[ -z "$(git -C "$raiz" status --porcelain 2>/dev/null)" ]] || { echo "hay cambios sin commitear en $raiz"; return 1; }
  git -C "$raiz" fetch -q origin main 2>/dev/null || { echo "no se pudo traer origin/main (git fetch)"; return 1; }
  [[ "$(git -C "$raiz" rev-parse HEAD)" == "$(git -C "$raiz" rev-parse origin/main 2>/dev/null)" ]] ||
    { echo "main local no es igual a origin/main (haz git pull, o integra tus commits por un PR)"; return 1; }
}
