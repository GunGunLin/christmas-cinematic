#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -f node_modules/three/build/three.webgpu.js ]]; then
  npm ci
fi
exec node scripts/serve.mjs
