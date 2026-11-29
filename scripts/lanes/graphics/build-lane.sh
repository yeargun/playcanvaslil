#!/bin/sh
# Builds the lane barrel (src/graphics/index.lil, internals included) into .tmp/lane-graphics/graphics.mjs for
# the redirected upstream tests: `node scripts/lanes/graphics/test-lane.mjs` (add src/core/debug.js to --files
# when passing a file list). Development mode, effort 4; ~3 s plus the shared compiler lock's queue.
# The build entry is a generated copy of the barrel that also exports core `Debug`, so tests that stub
# Debug.assert see the build's calls (main's test entry does the same; the barrel itself must not export it).
# The copy sits two directories deep like the barrel, because extern paths resolve against the entry's
# directory (compiler issue G-C1) and the output is two levels down as well.
# Parallel work: BARREL=src/graphics/index-<tag>.lil OUT=.tmp/lane-graphics-<tag>/graphics.mjs builds a private
# barrel (it must sit in src/graphics/ so the path rewrite below holds) without touching the shared output.
set -e
cd "$(dirname "$0")/../../.."
barrel=${BARREL:-src/graphics/index.lil}
out=${OUT:-.tmp/lane-graphics/graphics.mjs}
tag=$(basename "$barrel" .lil)
gen=.tmp/lane-graphics-entry-$tag
cfg=scripts/lanes/graphics/.lane-build-$tag.generated.toml
work=.tmp/lane-graphics-out-$tag
mkdir -p "$gen"
sed -E -e 's#(from |import )"\.\./#\1"../../src/#' -e 's#(from |import )"\./#\1"../../src/graphics/#' "$barrel" > "$gen/index.lil"
cat >> "$gen/index.lil" <<'LIL'
import { Debug } from "../../src/core/debug.lil";
export { Debug };
export constructor Debug;
LIL
sed "s#^public = .*#public = \"../../../$gen/index.lil\"#" scripts/lanes/graphics/lane-build.toml \
  > "$cfg"
rm -rf "$work"
"${LILSCRIPT_COMPILER:-$HOME/eddocu-work/playcanvaslil/lilc}" --config "$cfg" \
  --target js-module --mode development --out-dir "$work"
rm -f "$cfg"
mkdir -p "$(dirname "$out")"
cp "$work/playcanvaslil.mjs" "$out"
rm -rf "$work"
