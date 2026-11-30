#!/usr/bin/env bash
# Seed env files (idempotent) and install frontend + backend dependencies.
set -euo pipefail

cd "$(dirname "$0")/.."

WEB=frontend/web
TRANSLATOR=backend/translator

for dir in "$WEB" "$TRANSLATOR"; do
  if [[ ! -f "$dir/.env.local" ]]; then
    cp "$dir/.env.example" "$dir/.env.local"
    echo "→ Created $dir/.env.local — fill in your credentials"
  fi
done

echo "→ Installing frontend deps (pnpm)…"
(cd "$WEB" && pnpm install)

echo "→ Installing translator deps (uv sync)…"
(cd "$TRANSLATOR" && uv sync)

cat <<MSG

✓ Setup complete.

Next steps:
  1. Fill in $WEB/.env.local (LiveKit) and $TRANSLATOR/.env.local (LiveKit + engine keys).
  2. Run: pnpm run dev   (from the repo root)

MSG
