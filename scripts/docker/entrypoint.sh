#!/bin/sh
# Entrada de la imagen, debajo de tini (PID 1: reenvía las señales y recoge procesos huérfanos).
#
# `pnpm start` (web) y `pnpm worker` corren su script de package.json sin pasar por pnpm. La
# envoltura de pnpm (node pnpm.mjs → pnpm-native → sh) no reenvía SIGTERM: con ella, `docker stop`
# esperaba el tope y mataba el worker sin su apagado ordenado (§10 P-20). Aquí el `exec` deja a
# Node como hijo directo de tini, que le entrega la señal.
#
# Cualquier otro comando (`pnpm cli …`, `pnpm prisma …`, `sh -c …`) sigue igual que en la imagen
# de Node.
set -e
if [ "$#" -eq 2 ] && [ "$1" = pnpm ] && { [ "$2" = start ] || [ "$2" = worker ]; }; then
  script="$(node -p 'require("/app/package.json").scripts[process.argv[1]] ?? ""' "$2")"
  [ -n "$script" ] || { echo "entrypoint: package.json no tiene el script $2" >&2; exit 1; }
  PATH="/app/node_modules/.bin:$PATH"
  export PATH
  exec sh -c "exec $script"
fi
exec docker-entrypoint.sh "$@"
