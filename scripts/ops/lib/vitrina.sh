#!/usr/bin/env bash
# Qué subdominio es de qué vitrina, según la ficha que guarda cada publicación.

# Subdominio de la ficha. No imprime nada si no hay ficha o no se puede leer.
ficha_dominio() { # carpeta
  [[ -f "$1/ficha.json" ]] || return 0
  node --input-type=module -e 'import {readFileSync} from "node:fs"; try { const d = JSON.parse(readFileSync(process.argv[1], "utf8")).dominio; if (typeof d === "string") process.stdout.write(d) } catch {}' "$1/ficha.json"
}

# Imprime la etiqueta de otra vitrina que ya tiene ese subdominio; falla si no hay ninguna.
dominio_de_otra() { # work etiqueta dominio
  local c
  for c in "$1"/*/; do
    c="${c%/}"
    [[ "${c##*/}" == "$2" ]] && continue
    [[ "$(ficha_dominio "$c")" == "$3" ]] && { echo "${c##*/}"; return 0; }
  done
  return 1
}
