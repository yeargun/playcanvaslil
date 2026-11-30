// Upstream engine tests (upstream/engine/test, mocha + chai + jsdom), unchanged, with upstream's own options.
//   node scripts/test-upstream.mjs --baseline        run against upstream src; writes test/upstream-baseline.json
//   node scripts/test-upstream.mjs [--build <file>]  redirect every converted/verified file in PORT_STATUS.md (and
//                                                    bare `playcanvas`) to the playcanvaslil test build
//                                                    (dist/playcanvaslil-internal.mjs); compare with baseline
//   node scripts/test-upstream.mjs --lane <lane>     redirect the integrator's converted files (PORT_STATUS.md) plus the
//                                                    lane's converted/verified files (docs/lanes/<lane>.status.json) to
//                                                    .tmp/lane-<lane>.mjs (`node scripts/build.mjs --lane <lane>`)
//   --also a.js,b.js  redirect these upstream files too (work in progress). --except a.js,b.js keeps these upstream (test/redirect-hold.json too, unless --no-hold).  Extra args filter test files by substring.
// Exit code 0 means the same pass/fail list as the upstream baseline. Runs hold the machine-wide test lock
// (upstream test/fixtures.mjs listens on the fixed port 3210, so two runs at once collide).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve, join, relative } from 'node:path';
import { laneOf, laneStatus } from './lib/lanes.mjs';
import { acquire } from './lib/lock.mjs';
import { exportNames } from './lib/export-names.mjs';

const root = resolve(new URL('..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const argv = process.argv.slice(2);
const baselineMode = argv.includes('--baseline');
const buildIdx = argv.indexOf('--build');
const laneIdx = argv.indexOf('--lane');
const lane = laneIdx >= 0 ? argv[laneIdx + 1] : null;
// Default: the test build (package + internals, scripts/lane-entry.mjs), so redirected files find their internals.
const defaultBuild = existsSync(join(root, 'dist/playcanvaslil-internal.mjs')) ? 'dist/playcanvaslil-internal.mjs' : 'dist/playcanvaslil.mjs';
const build = resolve(root, buildIdx >= 0 ? argv[buildIdx + 1] : lane ? `.tmp/lane-${lane}.mjs` : defaultBuild);
// --also a.js,b.js: redirect these upstream files too (work in progress, not yet `converted` in the ledger).
const alsoIdx = argv.indexOf('--also');
const also = alsoIdx >= 0 ? argv[alsoIdx + 1].split(',').filter(Boolean) : [];
// --except a.js,b.js: keep these upstream (bisecting which converted file breaks a test).
const exceptIdx = argv.indexOf('--except');
const except = exceptIdx >= 0 ? argv[exceptIdx + 1].split(',').filter(Boolean) : [];
const only = argv.filter((a, i) => !a.startsWith('--') && !['--build', '--also', '--lane', '--except'].includes(argv[i - 1]));
const out = join(root, 'test-output');
mkdirSync(out, { recursive: true });

// Same selection as upstream's `npm test` (package.json): test/**/*.test.mjs minus bundles and webgpu helpers.
function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [relative(engine, p)];
  });
}
let files = walk(join(engine, 'test')).filter((f) => f.endsWith('.test.mjs') && !f.startsWith('test/bundles/')).sort();
if (only.length) files = files.filter((f) => only.some((o) => f.includes(o)));

const converted = [];
for (const line of readFileSync(join(root, 'PORT_STATUS.md'), 'utf8').split('\n')) {
  const m = line.match(/^\| `([^`]+)` \| \d \| [\d,]+ \| (converted|verified) \|/);
  if (m && (!lane || laneOf(m[1]) === 'integrator')) converted.push(m[1]);
}
if (lane) for (const [f, v] of laneStatus(root, lane)) if (v.status !== 'todo' && !converted.includes(f)) converted.push(f);
for (const f of also) if (!converted.includes(f)) converted.push(f);
for (const f of except) if (converted.includes(f)) converted.splice(converted.indexOf(f), 1);
// test/redirect-hold.json: converted files that fail in the merged package, kept upstream until their lane fixes them
// (each with its failing tests; the lane doc's integrator notes say why). --no-hold redirects them anyway.
const holdPath = join(root, 'test/redirect-hold.json');
const hold = !argv.includes('--no-hold') && existsSync(holdPath) ? Object.keys(JSON.parse(readFileSync(holdPath, 'utf8')).files ?? {}) : [];
const held = hold.filter((f) => converted.includes(f));
for (const f of held) converted.splice(converted.indexOf(f), 1);
if (held.length) console.log(`held upstream (test/redirect-hold.json): ${held.length}`);
// A lane may mark a file converted before its barrel publishes it (the lane build still uses a lane-local entry).
// Such a file is not in the package yet: it stays upstream here and is listed, instead of failing the whole run.
const notInPackage = [];
if (!baselineMode && existsSync(build)) {
  const built = exportNames(build);
  const pub = new Set(JSON.parse(readFileSync(join(root, 'test/upstream-exports.json'), 'utf8')).exports ?? []);
  for (const f of [...converted]) {
    if (also.includes(f)) continue;
    const names = [...exportNames(join(engine, f))];
    const publicOnes = names.filter((n) => pub.has(n));
    const wired = publicOnes.length ? publicOnes.every((n) => built.has(n)) : names.some((n) => built.has(n));
    if (!wired) { notInPackage.push(f); converted.splice(converted.indexOf(f), 1); }
  }
  if (notInPackage.length) console.log(`not in the package yet (lane-converted, barrel does not export them; kept upstream): ${notInPackage.length}\n  ${notInPackage.join('\n  ')}`);
}
const env = { ...process.env };
const nodeArgs = ['--expose-gc', '--no-warnings'];
if (!baselineMode && converted.length) {
  if (!existsSync(build)) throw new Error(`build ${relative(root, build)} missing; run npm run build`);
  const cfg = join(out, `redirect-${process.pid}.json`);
  writeFileSync(cfg, JSON.stringify({ build, files: converted }));
  env.PLAYCANVASLIL_REDIRECT = cfg;
  nodeArgs.push('--import', join(root, 'test/register-loader.mjs'));
}
const report = join(out, baselineMode ? 'upstream-baseline-run.json' : `upstream-run-${process.pid}.json`);
const lock = acquire('test');
// Runners that predate the lock (lanes not yet on main's runner) may still hold the port: wait until it is free.
const portFree = () => new Promise((ok) => {
  const srv = createServer().once('error', () => ok(false)).once('listening', () => srv.close(() => ok(true))).listen(3210);
});
const waitPort = async () => {
  for (let t = 0; !(await portFree()); t++) {
    if (t === 600) throw new Error('port 3210 busy for 10 minutes');
    await new Promise((ok) => setTimeout(ok, 1000));
  }
};
let r, started;
// Another runner can still take the port between the check and mocha's listen: mocha then dies without a report
// (EADDRINUSE), and the run is repeated.
for (let attempt = 1; ; attempt++) {
  await waitPort();
  rmSync(report, { force: true });
  started = performance.now();
  r = spawnSync(process.execPath, [...nodeArgs, join(root, 'node_modules/mocha/bin/mocha.js'),
    '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
    '--reporter', 'json', '--reporter-option', `output=${report}`, ...files],
    { cwd: engine, env, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8', maxBuffer: 1 << 28 });
  const portLost = !existsSync(report) && /EADDRINUSE[^\n]*3210/.test(r.stderr ?? '');
  if (!portLost || attempt === 20) { process.stderr.write(r.stderr ?? ''); break; }
  console.error(`port 3210 taken by another runner; retrying (${attempt})`);
}
const seconds = (performance.now() - started) / 1000;
lock.release();
if (!existsSync(report)) throw new Error(`mocha produced no report (exit ${r.status})`);
if (r.status === null || (r.status !== 0 && !readFileSync(report, 'utf8').trim())) throw new Error(`mocha crashed (exit ${r.status})`);
const run = JSON.parse(readFileSync(report, 'utf8'));
const status = new Map();
for (const t of run.passes) status.set(t.fullTitle + ' @ ' + relative(engine, t.file ?? ''), 'passed');
for (const t of run.pending) status.set(t.fullTitle + ' @ ' + relative(engine, t.file ?? ''), 'pending');
for (const t of run.failures) status.set(t.fullTitle + ' @ ' + relative(engine, t.file ?? ''), 'failed');
const count = (s) => [...status.values()].filter((v) => v === s).length;
const summary = { files: files.length, tests: status.size, passed: count('passed'), failed: count('failed'),
  pending: count('pending'), redirectedFiles: baselineMode ? 0 : converted.length, notInPackage: notInPackage.length, seconds: +seconds.toFixed(1) };
console.log(JSON.stringify(summary));

const baselinePath = join(root, 'test/upstream-baseline.json');
if (baselineMode) {
  const upstream = JSON.parse(readFileSync(join(engine, 'package.json'), 'utf8')).version;
  const failures = Object.fromEntries(run.failures.map((t) => [t.fullTitle + ' @ ' + relative(engine, t.file ?? ''), t.err?.message?.slice(0, 300)]));
  writeFileSync(baselinePath, JSON.stringify({ upstream: `playcanvas@${upstream}`, runner: 'mocha 12.0.2 + chai 6.2.2 + jsdom 30.1.0 + sinon 22.1.0, node ' + process.version,
    summary, failingUpstream: failures, tests: Object.fromEntries([...status].sort()) }, null, 1) + '\n');
  console.log('wrote', relative(root, baselinePath));
} else {
  const base = JSON.parse(readFileSync(baselinePath, 'utf8')).tests;
  const diffs = [];
  for (const [name, s] of status) if (base[name] !== s) diffs.push({ name, upstream: base[name] ?? 'missing', playcanvaslil: s });
  if (!only.length) for (const name of Object.keys(base)) if (!status.has(name)) diffs.push({ name, upstream: base[name], playcanvaslil: 'missing' });
  writeFileSync(join(root, 'reports/upstream-diffs.json'), JSON.stringify(diffs, null, 1) + '\n');
  const byFile = new Map();
  for (const d of diffs) { const f = d.name.slice(d.name.lastIndexOf(' @ ') + 3); byFile.set(f, (byFile.get(f) ?? 0) + 1); }
  for (const [f, n] of [...byFile].sort((a, b) => b[1] - a[1])) console.log(`  ${n}\t${f}`);
  for (const d of diffs.slice(0, 40)) console.log(JSON.stringify(d));
  console.log(diffs.length ? `${diffs.length} tests differ from upstream` : 'same pass/fail list as upstream');
  writeFileSync(join(out, 'upstream-diff.json'), JSON.stringify({ summary, diffs }, null, 1));
  // The last full run's receipt (scripts/write-comparison.mjs publishes it as the validation record).
  if (!only.length && !lane) writeFileSync(join(root, 'reports/upstream-run.json'), JSON.stringify({ at: new Date().toISOString(),
    build: relative(root, build), buildSha256: createHash('sha256').update(readFileSync(build)).digest('hex'), summary, diffs: diffs.length }, null, 1) + '\n');
  process.exitCode = diffs.length ? 1 : 0;
}
