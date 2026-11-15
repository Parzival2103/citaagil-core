#!/usr/bin/env bash
# cli_web: node directo (sin pnpm) y un solo CLI a la vez por instalación; sin turno, sale 75 con aviso.
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export CITAAGIL_ESTADO="$tmp/estado" CITAAGIL_OPS="$OPS" CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/staging"
mkdir -p "$tmp/bin" "$tmp/srv/c1"
# docker de mentira: anota los argumentos y duerme lo que diga FAKE_SLEEP.
cat > "$tmp/bin/docker" <<'D'
#!/usr/bin/env bash
echo "$*" >> "$FAKE_LOG"
sleep "${FAKE_SLEEP:-0}"
D
chmod +x "$tmp/bin/docker"
export PATH="$tmp/bin:$PATH" FAKE_LOG="$tmp/docker.log"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
cd "$tmp/srv/c1"

# Node directo, sin pnpm, con los argumentos tal cual.
cli_web check --json
[[ "$(cat "$FAKE_LOG")" == "compose --profile prod exec -T web node --import tsx src/cli/index.ts check --json" ]]
if grep -q pnpm "$FAKE_LOG"; then exit 1; fi

# Dos a la vez en la misma instalación: la segunda espera y corren en serie (≥ 2 s en total).
: > "$FAKE_LOG"; ini=$SECONDS
FAKE_SLEEP=1 cli_web stats --json & p1=$!
sleep 0.3
FAKE_SLEEP=1 cli_web landing status & p2=$!
wait "$p1"; wait "$p2"
(( SECONDS - ini >= 2 ))

# Candado ocupado más allá de la espera: falla con 75 y avisa.
FAKE_SLEEP=3 cli_web check & p1=$!
sleep 0.3
rc=0; err="$(CLI_ESPERA=1 cli_web stats 2>&1)" || rc=$?
[[ "$rc" == 75 ]]; [[ "$err" == *"sin turno"* ]]
wait "$p1"

# Otra instalación no espera por esta.
mkdir -p "$tmp/srv/c2"
FAKE_SLEEP=2 cli_web check & p1=$!
sleep 0.3
ini=$SECONDS; ( cd "$tmp/srv/c2" && cli_web check ); (( SECONDS - ini < 2 ))
wait "$p1"

# CLI_TOPE corta un comando colgado (necesita `timeout`; sin él, se omite).
if command -v timeout >/dev/null; then
  rc=0; FAKE_SLEEP=5 CLI_TOPE=1 cli_web check || rc=$?
  [[ "$rc" == 124 ]]
fi
echo ok
