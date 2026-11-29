#!/bin/sh
# Builds the lane barrel (src/graphics/index.lil, internals included) into .tmp/lane-graphics/graphics.mjs for
# the redirected upstream tests: `node scripts/test-upstream.mjs --lane graphics --build .tmp/lane-graphics/graphics.mjs`.
# Development mode, effort 4; ~3 s, for iterating on graphics tests. It does not export core internals (Debug):
# tests that stub Debug.assert need the official `npm run build:lane graphics` (test entry, ~280 s).
set -e
cd "$(dirname "$0")/../../.."
rm -rf .tmp/lane-graphics-out
"${LILSCRIPT_COMPILER:-$HOME/eddocu-work/playcanvaslil/lilc}" --config scripts/lanes/graphics/lane-build.toml \
  --target js-module --mode development --out-dir .tmp/lane-graphics-out
mkdir -p .tmp/lane-graphics
cp .tmp/lane-graphics-out/playcanvaslil.mjs .tmp/lane-graphics/graphics.mjs
rm -rf .tmp/lane-graphics-out
