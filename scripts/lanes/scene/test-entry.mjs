// Builds the scene lane's test module: the test entry (src/playcanvaslil-internal.lil: package + core internals) plus the lane's internal modules
// listed in test/lanes/scene/all-entry.lil, in one build so a single copy of every class exists. Upstream tests that
// import internal files (immediate/line-writer.js, picker-id.js, ...) then run against the port instead of falling
// back to upstream through test/redirect-loader.mjs.
//   LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node scripts/lanes/scene/test-entry.mjs
//   node scripts/test-upstream.mjs --lane scene --build .tmp/lanes/scene-test.mjs
// An optional tag (`test-entry.mjs mesh`) writes .tmp/lanes/scene-test-mesh.mjs instead, so parallel work doesn't collide.
// An optional second argument names a work-in-progress entry (`test/lanes/scene/wip-mesh.lil`) appended after the
// lane internals: a slice exports its new files there until they are wired into src/scene/index.lil.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative, resolve } from 'node:path';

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
// Compiled here rather than through scripts/build.mjs: the lane test entry (internal entry, lane internals, work in
// progress) outgrew the compiler's default retained-bytes ceiling (`MemoryExhausted(Baseline)`), so this config is
// lilscript.toml with this entry, in development mode like `build.mjs --dev`, and the CLI gets a 4 GiB service
// ceiling (`--retained-bytes`; TOML can only lower the CLI's 256 MB default).
const outFile = join(root, `.tmp/lanes/scene-test${tag}.mjs`);
const outDir = join(dir, `out${tag}`);
const config = join(dir, `test-entry${tag}.toml`);
const toml = readFileSync(join(root, 'lilscript.toml'), 'utf8')
  .replace(/^public = ".*"$/m, `public = ${JSON.stringify(file)}`)
  // keeps `debug` declarations, like build.mjs does for the internal entry: upstream's tests check warnings and asserts
  .replace(/^strip_debug = true$/m, 'strip_debug = false');
  ;
writeFileSync(config, toml);
rmSync(outDir, { recursive: true, force: true });
const compiler = process.env.LILSCRIPT_COMPILER ?? 'lilscript';
const started = performance.now();
const r = spawnSync(compiler, ['--config', config, '--retained-bytes', '4294967296', '--target', 'js-module',
  '--mode', 'development', '--out-dir', outDir],
  { cwd: root, stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 28 });
const err = (r.stderr ?? '').split('\n').filter((l) => !/policy\.tactics/.test(l)).join('\n').trim();
if (err) console.error(err);
const seconds = ((performance.now() - started) / 1000).toFixed(2);
if (r.status === 0) {
  mkdirSync(dirname(outFile), { recursive: true });
  copyFileSync(join(outDir, 'playcanvaslil.mjs'), outFile);
  console.log(`built ${relative(root, outFile)} in ${seconds} s`);
} else console.error(`FAILED ${relative(root, outFile)} in ${seconds} s`);
rmSync(outDir, { recursive: true, force: true });
process.exit(r.status ?? 1);
