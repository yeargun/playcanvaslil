// Runs upstream tests with the graphics lane's converted files redirected to the lane build, and compares
// each test's status with upstream's baseline (test/upstream-baseline.json).
// usage: node scripts/lanes/graphics/test-lane.mjs [--build file.mjs] [--files a.js,b.js | --add a.js,b.js] [test filters...]
// Without --files, the redirected set is every `converted`/`verified` entry of docs/lanes/graphics.status.json.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { createServer } from 'node:net';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const build = resolve(root, opt('--build') ?? '.tmp/lane-graphics/graphics.mjs');
const statusFile = join(root, 'docs/lanes/graphics.status.json');
const files = opt('--files')?.split(',') ?? Object.entries(JSON.parse(readFileSync(statusFile, 'utf8')).files)
  .filter(([, v]) => (v.status === 'converted' || v.status === 'verified') && !(v.lil && !v.lil.startsWith('src/graphics/')))
  .map(([f]) => f); // files another owner converted (constants: integrator) are not in the lane barrel
// --add a.js,b.js redirects these on top of the status file's set (files being converted).
for (const f of opt('--add')?.split(',') ?? []) if (!files.includes(f)) files.push(f);
// The lane build exports core `Debug` (build-lane.sh), so its upstream module is shared from the build too.
if (!files.includes('src/core/debug.js')) files.push('src/core/debug.js');
const filters = argv.filter((a, i) => !a.startsWith('--') && !['--build', '--files', '--add'].includes(argv[i - 1]));
if (!existsSync(build)) throw new Error(`missing build ${build}`);

const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [relative(engine, p)]; });
let tests = walk(join(engine, 'test')).filter((f) => f.endsWith('.test.mjs') && !f.startsWith('test/bundles/')).sort();
if (filters.length) tests = tests.filter((f) => filters.some((o) => f.includes(o)));

const out = join(root, 'test-output'); mkdirSync(out, { recursive: true });
const cfg = join(out, `lane-graphics-redirect-${process.pid}.json`);
writeFileSync(cfg, JSON.stringify({ build, files }));
const report = join(out, `lane-graphics-run-${process.pid}.json`);
const started = performance.now();
// Upstream's fixtures serve test assets on fixed port 3210, which every lane's test run shares: wait for
// it to be free (other lanes' runs take ~30 s) and retry when another run takes it first.
const portFree = () => new Promise((done) => {
  const server = createServer().once('error', () => done(false)).listen(3210, () => server.close(() => done(true)));
});
const waitForPort = async () => {
  for (let waited = 0; !(await portFree()); waited += 2) {
    if (waited > 900) throw new Error('port 3210 stayed busy for 15 minutes');
    await new Promise((done) => setTimeout(done, 2000));
  }
};
let r;
for (let attempt = 0; ; attempt++) {
  await waitForPort();
  r = spawnSync(process.execPath, ['--expose-gc', '--no-warnings', '--import', join(root, 'test/register-loader.mjs'),
    join(root, 'node_modules/mocha/bin/mocha.js'), '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
    '--reporter', 'json', '--reporter-option', `output=${report}`, ...tests],
  { cwd: engine, env: { ...process.env, PLAYCANVASLIL_REDIRECT: cfg }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'ignore', 'pipe'] });
  if (existsSync(report) || !r.stderr.includes('EADDRINUSE') || attempt === 20) break;
}
if (!existsSync(report)) throw new Error(`mocha produced no report (exit ${r.status})\n${r.stderr.slice(-2000)}`);
const run = JSON.parse(readFileSync(report, 'utf8'));
const key = (t) => t.fullTitle + ' @ ' + relative(engine, t.file ?? '');
const status = new Map();
for (const t of run.passes) status.set(key(t), 'passed');
for (const t of run.pending) status.set(key(t), 'pending');
for (const t of run.failures) status.set(key(t), 'failed');
const baseline = JSON.parse(readFileSync(join(root, 'test/upstream-baseline.json'), 'utf8')).tests;
const differences = [...status].filter(([k, v]) => baseline[k] !== v).map(([k, v]) => ({ test: k, lane: v, upstream: baseline[k] ?? 'absent',
  error: run.failures.find((t) => key(t) === k)?.err?.message?.slice(0, 300) }));
const count = (s) => [...status.values()].filter((v) => v === s).length;
console.log(JSON.stringify({ redirected: files, testFiles: tests.length, tests: status.size, passed: count('passed'), failed: count('failed'),
  pending: count('pending'), differences: differences.length, seconds: +((performance.now() - started) / 1000).toFixed(1) }));
for (const d of differences) console.log(JSON.stringify(d));
process.exit(differences.length ? 1 : 0);
