#!/bin/sh
# Builds the lane barrel (src/graphics/index.lil, internals included) into .tmp/lane-graphics/graphics.mjs for
# the redirected upstream tests: `node scripts/lanes/graphics/test-lane.mjs` (add src/core/debug.js to --files
# when passing a file list). Development mode, effort 4; ~3 s plus the shared compiler lock's queue.
# The build entry is a generated copy of the barrel that also exports core `Debug`, so tests that stub
# Debug.assert see the build's calls (main's test entry does the same; the barrel itself must not export it).
# The copy sits two directories deep like the barrel, because extern paths resolve against the entry's
# directory (compiler issue G-C1) and the output is two levels down as well.
set -e
cd "$(dirname "$0")/../../.."
gen=.tmp/lane-graphics-entry
mkdir -p "$gen"
sed -E -e 's#(from |import )"\.\./#\1"../../src/#' -e 's#(from |import )"\./#\1"../../src/graphics/#' src/graphics/index.lil > "$gen/index.lil"
cat >> "$gen/index.lil" <<'LIL'
import { Debug } from "../../src/core/debug.lil";
export { Debug };
export constructor Debug;
LIL
sed 's#^public = .*#public = "../../../.tmp/lane-graphics-entry/index.lil"#' scripts/lanes/graphics/lane-build.toml \
  > scripts/lanes/graphics/.lane-build.generated.toml
rm -rf .tmp/lane-graphics-out
"${LILSCRIPT_COMPILER:-$HOME/eddocu-work/playcanvaslil/lilc}" --config scripts/lanes/graphics/.lane-build.generated.toml \
  --target js-module --mode development --out-dir .tmp/lane-graphics-out
rm -f scripts/lanes/graphics/.lane-build.generated.toml
mkdir -p .tmp/lane-graphics
cp .tmp/lane-graphics-out/playcanvaslil.mjs .tmp/lane-graphics/graphics.mjs
rm -rf .tmp/lane-graphics-out
