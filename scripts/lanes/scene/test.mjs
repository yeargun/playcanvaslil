// Scene-lane upstream test gate: runs upstream test files unchanged with the lane's converted files
// (docs/lanes/scene.status.json, status converted|verified, or --files) redirected to a lane build,
// and compares each test's outcome with test/upstream-baseline.json.
//   node scripts/lanes/scene/test.mjs --build .tmp/lane-scene/geometry.mjs [--files a.js,b.js] [test filters...]
// Exit code 0 only when every selected test has its baseline outcome.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { createServer } from 'node:net';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const build = resolve(root, opt('--build') ?? '.tmp/lane-scene/scene.mjs');
const only = argv.filter((a, i) => !a.startsWith('--') && !['--build', '--files'].includes(argv[i - 1]));

let redirected = opt('--files')?.split(',').map((f) => f.startsWith('src/') ? f : `src/scene/${f}`);
if (!redirected) {
  const status = JSON.parse(readFileSync(join(root, 'docs/lanes/scene.status.json'), 'utf8'));
  redirected = Object.entries(status.files).filter(([, v]) => v.status !== 'todo').map(([f]) => f);
}
if (!existsSync(build)) throw new Error(`build ${relative(root, build)} missing`);

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [relative(engine, p)];
  });
}
let files = walk(join(engine, 'test')).filter((f) => f.endsWith('.test.mjs') && !f.startsWith('test/bundles/')).sort();
if (only.length) files = files.filter((f) => only.some((o) => f.includes(o)));

const out = join(root, 'test-output');
mkdirSync(out, { recursive: true });
const cfg = join(out, `lane-scene-redirect-${process.pid}.json`);
writeFileSync(cfg, JSON.stringify({ build, files: redirected }));
// Upstream's fixtures serve assets on the fixed port 3210, so lanes running the suite at once collide:
// wait until the port is free, and retry when another run takes it between the check and mocha's listen.
const portFree = () => new Promise((ok) => {
  const s = createServer().once('error', () => ok(false)).once('listening', () => s.close(() => ok(true))).listen(3210);
});
const report = join(out, `lane-scene-run-${process.pid}.json`);
let r;
for (let attempt = 0, waited = 0; ; attempt++) {
  for (; !(await portFree()); waited += 2) {
    if (waited >= 1200) throw new Error('port 3210 stayed busy for 20 minutes');
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  r = spawnSync(process.execPath, ['--expose-gc', '--no-warnings', '--import', join(root, 'test/register-loader.mjs'),
    join(root, 'node_modules/mocha/bin/mocha.js'), '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
    '--reporter', 'json', '--reporter-option', `output=${report}`, ...files],
  { cwd: engine, env: { ...process.env, PLAYCANVASLIL_REDIRECT: cfg }, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
  if (existsSync(report) || !r.stderr.includes('EADDRINUSE') || attempt >= 20) break;
}
if (!existsSync(report)) process.stderr.write(r.stderr);
if (!existsSync(report)) throw new Error(`mocha produced no report (exit ${r.status})`);

const run = JSON.parse(readFileSync(report, 'utf8'));
const key = (t) => t.fullTitle + ' @ ' + relative(engine, t.file ?? '');
const got = new Map();
for (const t of run.passes) got.set(key(t), 'passed');
for (const t of run.pending) got.set(key(t), 'pending');
for (const t of run.failures) got.set(key(t), 'failed');
const baseline = JSON.parse(readFileSync(join(root, 'test/upstream-baseline.json'), 'utf8')).tests;
const mismatches = [];
for (const [k, v] of got) if (baseline[k] !== v) mismatches.push(`${v} (baseline ${baseline[k] ?? 'absent'}): ${k}`);
const fileSet = new Set(files);
for (const [k, v] of Object.entries(baseline)) {
  if (fileSet.has(k.slice(k.lastIndexOf(' @ ') + 3)) && !got.has(k)) mismatches.push(`missing (baseline ${v}): ${k}`);
}
const count = (s) => [...got.values()].filter((v) => v === s).length;
console.log(JSON.stringify({ files: files.length, redirectedFiles: redirected.length, passed: count('passed'),
  failed: count('failed'), pending: count('pending'), mismatches: mismatches.length }));
for (const m of mismatches.slice(0, 40)) console.log('  ' + m);
for (const f of run.failures.slice(0, 5)) console.log(`\n${f.fullTitle}\n  ${f.err?.message}`);
process.exit(mismatches.length ? 1 : 0);
