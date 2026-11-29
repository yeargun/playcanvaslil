// Builds the scene lane's test module: the test entry (src/playcanvaslil-internal.lil: package + core internals) plus the lane's internal modules
// listed in test/lanes/scene/all-entry.lil, in one build so a single copy of every class exists. Upstream tests that
// import internal files (immediate/line-writer.js, picker-id.js, ...) then run against the port instead of falling
// back to upstream through test/redirect-loader.mjs.
//   LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node scripts/lanes/scene/test-entry.mjs
//   node scripts/test-upstream.mjs --lane scene --build .tmp/lanes/scene-test.mjs
// An optional tag (`test-entry.mjs mesh`) writes .tmp/lanes/scene-test-mesh.mjs instead, so parallel work doesn't collide.
// An optional second argument names a work-in-progress entry (`test/lanes/scene/wip-mesh.lil`) appended after the
// lane internals: a slice exports its new files there until they are wired into src/scene/index.lil.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const dir = join(root, '.tmp/lane-scene');
mkdirSync(dir, { recursive: true });
const entry = readFileSync(join(root, 'src/playcanvaslil-internal.lil'), 'utf8').replace(/(from |import )"\.\//g, '$1"../../src/');
const internal = readFileSync(join(root, 'test/lanes/scene/all-entry.lil'), 'utf8').replaceAll('from "../../../src/', 'from "../../src/');
const tag = process.argv[2] ? `-${process.argv[2]}` : '';
const wip = process.argv[3]
  ? `\n// --- work in progress (${process.argv[3]}) ---\n` +
    readFileSync(join(root, process.argv[3]), 'utf8').replaceAll('from "../../../src/', 'from "../../src/')
  : '';
const file = join(dir, `test-entry${tag}.lil`);
// The lane's upstream externals evaluate before any source initializer (compiler issue 18), like shaderlib's.
const externals = ""; // the entry imports src/externs.lil first (scripts/lane-entry.mjs)
writeFileSync(file, `${externals}${entry}\n// --- scene lane internals (test/lanes/scene/all-entry.lil) ---\n${internal}${wip}`);
const r = spawnSync(process.execPath, ['scripts/build.mjs', '--dev', '--entry', file, '--out', `.tmp/lanes/scene-test${tag}.mjs`],
  { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
