#!/usr/bin/env bash
# Corre todas las pruebas de shell de scripts/import/tests.
set -euo pipefail
# macOS trae bash 3.2, que no aplica `set -e` a un `[[ ]]` que falla: la suite diría `ok` en falso.
(( BASH_VERSINFO[0] >= 4 )) || { echo "FALLA: esta suite necesita bash >= 4; en macOS, correla en el contenedor bash:5" >&2; exit 1; }
cd "$(dirname "$0")"
fail=0
for t in ./*.test.sh; do
  if bash "$t"; then echo "ok  $t"; else echo "FALLA $t"; fail=1; fi
done
exit "$fail"
