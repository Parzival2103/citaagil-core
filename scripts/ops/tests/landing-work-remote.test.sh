#!/usr/bin/env bash
# landing-work-remote.sh: copia work → corrida y llama landing-remote (doble).
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/ops/lib" "$tmp/srv/demo" "$tmp/work/demo/fotos" "$tmp/land" "$tmp/llamadas"
cp "$OPS/landing-work-remote.sh" "$tmp/ops/"
cp "$OPS/lib/comun.sh" "$tmp/ops/lib/"
: > "$tmp/srv/demo/.env"
echo '{"v":1}' > "$tmp/work/demo/contenido.json"
echo foto > "$tmp/work/demo/fotos/a.jpg"
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/sin-staging" CITAAGIL_ESTADO="$tmp/estado"
export LANDING_WORK_ROOT="$tmp/work" LANDING_ROOT="$tmp/land" LLAMADAS="$tmp/llamadas"

# Doble de landing-remote: anota args y sale 0 (no borra la corrida aquí; el real sí).
cat > "$tmp/ops/landing-remote.sh" <<'DOBLE'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$LLAMADAS/landing-remote.sh"
exit 0
DOBLE
chmod +x "$tmp/ops/landing-work-remote.sh" "$tmp/ops/landing-remote.sh"

run() {
  set +e
  bash "$tmp/ops/landing-work-remote.sh" "$@" >"$tmp/out" 2>"$tmp/err"
  rc=$?
  set -e
}

# 1. Uso incompleto → 2
run; [[ $rc == 2 ]]
run demo; [[ $rc == 2 ]]
run demo dry-run; [[ $rc == 2 ]]

# 2. Cliente inválido → 2
run 'Bad' dry-run op; [[ $rc == 2 ]]
[[ ! -e "$LLAMADAS/landing-remote.sh" ]]

# 3. Sin contenido.json → 1, sin remote
rm -f "$tmp/work/demo/contenido.json"
run demo dry-run op; [[ $rc == 1 ]]
[[ ! -e "$LLAMADAS/landing-remote.sh" ]]
echo '{"v":1}' > "$tmp/work/demo/contenido.json"

# 4. dry-run: copia, llama remote, work intacto
run demo dry-run 'Ana'
[[ $rc == 0 ]]
args="$(cat "$LLAMADAS/landing-remote.sh")"
[[ "$args" =~ ^demo\ [0-9]{8}T[0-9]{6}Z\ dry-run\ Ana$ ]] || { echo "args: $args"; exit 1; }
corrida="$(echo "$args" | awk '{print $2}')"
[[ -f "$LANDING_ROOT/demo/$corrida/contenido.json" ]]
[[ -f "$LANDING_ROOT/demo/$corrida/fotos/a.jpg" ]]
[[ -f "$LANDING_WORK_ROOT/demo/contenido.json" ]]
[[ "$(cat "$LANDING_WORK_ROOT/demo/fotos/a.jpg")" == foto ]]

# 5. apply
: > "$LLAMADAS/landing-remote.sh"
run demo apply op
[[ $rc == 0 ]]
grep -qxE 'demo [0-9]{8}T[0-9]{6}Z apply op' "$LLAMADAS/landing-remote.sh"

# 6. symlink → 1, sin remote
: > "$LLAMADAS/landing-remote.sh"
ln -s a.jpg "$tmp/work/demo/fotos/link.jpg"
run demo dry-run op
[[ $rc == 1 ]]
[[ ! -s "$LLAMADAS/landing-remote.sh" ]]

echo "landing-work-remote.test.sh OK"
