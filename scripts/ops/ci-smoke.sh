#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; WORK="$(mktemp -d)"
IMAGE="citaagil:ci"
docker build -t "$IMAGE" --build-arg APP_VERSION=ci "$ROOT"
# 3000 lo ocupa el servidor de desarrollo de esta máquina; el humo usa puertos libres.
PLAN=max MAX_VENUES=5 MAX_USERS=20 "$ROOT/scripts/ops/install.sh" "$WORK/a" "$IMAGE" http://127.0.0.1:3100 rehearsal
( cd "$WORK/a" && docker compose --profile prod run --rm --no-deps -e OPERATOR=ci web pnpm cli create-owner --email ci@test.local --name CI --password ContraseñaLarga123 )
curl -fsS http://127.0.0.1:3100/api/health | tee /dev/stderr | grep -q '"db":"ok"'
"$ROOT/scripts/ops/backup.sh" "$WORK/a" "$WORK/backups"
( cd "$WORK/a" && docker compose --profile prod down -v )
sed -i.bak 's/^WEB_PORT=.*/WEB_PORT=3101/' "$WORK/a/.env" 2>/dev/null || true
PLAN=max MAX_VENUES=5 MAX_USERS=20 "$ROOT/scripts/ops/install.sh" "$WORK/b" "$IMAGE" http://127.0.0.1:3101 rehearsal
sed -i.bak 's/^WEB_PORT=.*/WEB_PORT=3101/' "$WORK/b/.env"; ( cd "$WORK/b" && docker compose --profile prod up -d web )
"$ROOT/scripts/ops/restore.sh" "$WORK/b" "$WORK/backups"
( cd "$WORK/b" && docker compose --profile prod run --rm --no-deps web pnpm cli verify-restore | grep -q '"ok": true' )
( cd "$WORK/b" && docker compose --profile prod down -v )
echo "ci-smoke OK"
