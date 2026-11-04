#!/usr/bin/env bash
# Corre todas las pruebas de shell de scripts/ops/tests.
set -euo pipefail
cd "$(dirname "$0")"
fail=0
for t in ./*.test.sh; do
  if bash "$t"; then echo "ok  $t"; else echo "FALLA $t"; fail=1; fi
done
exit "$fail"
