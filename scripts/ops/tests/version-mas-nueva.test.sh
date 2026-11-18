#!/usr/bin/env bash
# version_mas_nueva: X.Y.Z por orden de versión; main-<sha7> y mezclas por fecha de creación de la imagen.
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado"
mkdir "$tmp/bin"
# docker de mentira: `image inspect -f '{{.Created}}' <img>` responde desde la tabla; sin fila, falla.
cat > "$tmp/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
[[ "$1 $2 $3" == "image inspect -f" ]] || exit 99
[[ -n "$5" ]] && grep -F "$5 " "$FECHAS" | head -n 1 | cut -d' ' -f2- | grep .
DOCKER
chmod +x "$tmp/bin/docker"
export PATH="$tmp/bin:$PATH" FECHAS="$tmp/fechas"
cat > "$FECHAS" <<'F'
img:cac5838 2026-11-14T10:00:00.123456789Z
img:4d01a2c 2026-11-14T12:00:00.987654321Z
img:1.1.3 2026-11-13T09:00:00Z
img:1.1.2 2026-11-01T09:00:00Z
img:rara abc-no-es-fecha
F
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
rc() { local r=0; version_mas_nueva "$@" || r=$?; echo "$r"; }

[[ "$(rc 1.1.2 1.1.3 x y)" == 0 ]]                              # semver: mayor
[[ "$(rc 1.1.3 1.1.2 x y)" == 1 ]]                              # semver: menor
[[ "$(rc 1.1.9 1.1.10 x y)" == 0 ]]                             # semver numérico, no de texto
[[ "$(rc 1.1.3 1.1.3 img:1.1.3 img:1.1.3)" == 1 ]]              # igual
[[ "$(rc main-cac5838 main-cac5838 img:cac5838 img:cac5838)" == 1 ]]
[[ "$(rc main-cac5838 main-4d01a2c img:cac5838 img:4d01a2c)" == 0 ]]  # imagen nueva más reciente
[[ "$(rc main-4d01a2c main-cac5838 img:4d01a2c img:cac5838)" == 1 ]]  # imagen nueva más vieja
[[ "$(rc main-cac5838 main-4d01a2c img:cac5838 img:cac5838)" == 1 ]]  # misma fecha: no es estrictamente posterior
[[ "$(rc main-cac5838 1.1.3 img:cac5838 img:1.1.3)" == 1 ]]           # mezcla: manda la fecha (1.1.3 es más vieja)
[[ "$(rc main-cac5838 1.1.3 img:1.1.2 img:4d01a2c)" == 0 ]]
[[ "$(rc 1.1.2 main-4d01a2c img:1.1.2 img:4d01a2c)" == 0 ]]
[[ "$(rc 1.1.3 main-cac5838 img:4d01a2c img:cac5838)" == 1 ]]
[[ "$(rc main-cac5838 main-4d01a2c img:falta img:4d01a2c)" == 2 ]]    # imagen actual ausente
[[ "$(rc main-cac5838 main-4d01a2c img:cac5838 img:falta)" == 2 ]]    # imagen nueva ausente
[[ "$(rc main-cac5838 main-4d01a2c '' img:4d01a2c)" == 2 ]]           # .env sin CITAAGIL_IMAGE
[[ "$(rc main-cac5838 main-4d01a2c img:rara img:4d01a2c)" == 2 ]]     # fecha ilegible
