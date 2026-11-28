// Benchmark: Preprocessor.run over every GLSL and WGSL engine chunk with a few defines, upstream vs the
// lane build. Each side runs in its own process (no shared JIT state), warmed, then timed per round;
// the reported number is the median round in milliseconds.
// usage: node benchmarks/lanes/graphics/preprocessor.bench.mjs [--build file.mjs] [--rounds N] [--pairs P]
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const rounds = Number(opt('--rounds', '30'));

if (argv[0] === '--worker') {
  const module = argv[1];
  const { Preprocessor } = await import(module);
  const glsl = (await import(resolve(root, 'upstream/engine/src/scene/shader-lib/glsl/collections/shader-chunks-glsl.js'))).shaderChunksGLSL;
  const wgsl = (await import(resolve(root, 'upstream/engine/src/scene/shader-lib/wgsl/collections/shader-chunks-wgsl.js'))).shaderChunksWGSL;
  const jobs = [];
  for (const [chunks, header] of [[glsl, '#define LIT_SHADOWS\n#define SKIN\n#define N 4\n'], [wgsl, '#define MORPH\n#define N 2\n']]) {
    const includes = new Map(Object.entries(chunks));
    for (const source of Object.values(chunks)) jobs.push([header + source, includes]);
  }
  const silent = console.error;
  console.error = () => {};
  const pass = () => { let n = 0; for (const [s, inc] of jobs) n += Preprocessor.run(s, inc, { stripDefines: true })?.length ?? 0; return n; };
  for (let i = 0; i < 5; i++) pass();
  const times = [];
  let checksum = 0;
  for (let i = 0; i < Number(argv[2]); i++) {
    const t = performance.now();
    checksum = pass();
    times.push(performance.now() - t);
  }
  console.error = silent;
  times.sort((a, b) => a - b);
  console.log(JSON.stringify({ median: times[times.length >> 1], min: times[0], checksum, jobs: jobs.length }));
} else {
  const run = (module) => JSON.parse(spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--worker', module, String(rounds)],
    { encoding: 'utf8' }).stdout);
  // The machine is shared, so the two sides alternate over several process pairs and the median of the
  // per-process medians is reported.
  const pairs = Number(opt('--pairs', '5'));
  const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
  const up = [], lane = [];
  let jobs = 0;
  for (let i = 0; i < pairs; i++) {
    const a = run(resolve(root, 'upstream/engine/src/core/preprocessor.js'));
    const b = run(resolve(root, opt('--build', '.tmp/lane-graphics/graphics.mjs')));
    if (a.checksum !== b.checksum) throw new Error('outputs differ');
    up.push(a.median);
    lane.push(b.median);
    jobs = a.jobs;
  }
  const u = median(up), l = median(lane);
  console.log(JSON.stringify({ benchmark: 'preprocessor: all engine chunks', jobs, rounds, pairs,
    upstreamMs: +u.toFixed(2), laneMs: +l.toFixed(2), speedup: +(u / l).toFixed(2) }));
}
