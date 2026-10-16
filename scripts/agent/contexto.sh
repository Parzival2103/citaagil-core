#!/usr/bin/env bash
# Estado corto para empezar una sesión de agente. No modifica nada.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

echo "rama: $(git branch --show-current)"
echo "HEAD: $(git rev-parse --short HEAD) $(git log -1 --format='%s')"
echo
echo "últimos commits:"
git log -5 --oneline
echo
if [[ -n "$(git status --porcelain)" ]]; then
  echo "árbol sucio:"
  git status --short
else
  echo "árbol limpio"
fi
echo
echo "lee: AGENTS.md · docs/status.md · docs/agent/compilacion.md"
echo "proceso: docs/agent/playbook.md"
