#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "[agy-skins] Node.js 22+ is required." >&2
  exit 1
fi
need_build=0
if [ ! -f "sidecars/wallpaper_engine/dist/runtime.js" ]; then
  need_build=1
fi
for arg in "$@"; do
  if [ "$arg" = "--rebuild" ]; then
    need_build=1
  fi
done
if [ "$need_build" -eq 1 ] && [ ! -d "node_modules/esbuild" ]; then
  npm install --no-audit --no-fund
fi
node scripts/install.mjs "$@"
