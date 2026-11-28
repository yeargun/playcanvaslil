// Upstream tests with only this lane's ported files redirected to the lane build.
//   node scripts/lanes/extras/test-lane.mjs [--group <name>] [--build] [--all] [filter...]
// --group builds src/extras/<name>/index.lil into dist/lanes/extras-<name> and redirects only that group's files,
// so parallel work on separate groups never shares a build.
// The redirect list is every file of docs/lanes/extras.status.json whose `module` is set (ported), so a file is
// tested before it is marked `converted`. --build compiles first (through the shared compiler lock). Without
// filters it runs the upstream test files that import a redirected file; --all runs the whole upstream suite.
// The pass/fail list is compared with test/upstream-baseline.json, as scripts/test-upstream.mjs does.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, join, relative, dirname } from 'node:path';
import { homedir } from 'node:os';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const argv = process.argv.slice(2);
const gi = argv.indexOf('--group');
const group = gi >= 0 ? argv[gi + 1] : null;
const entry = group ? `src/extras/${group}/index.lil` : 'src/extras/index.lil';
const outDir = group ? `dist/lanes/extras-${group}` : 'dist/lanes/extras';
const build = join(root, outDir, 'extras.lane.js');
const status = JSON.parse(readFileSync(join(root, 'docs/lanes/extras.status.json'), 'utf8'));
const ported = Object.entries(status.files)
  .filter(([, v]) => v.module && (!group || v.module.startsWith(`src/extras/${group}/`))).map(([k]) => k);

if (argv.includes('--build')) {
  const lilc = process.env.LILSCRIPT_COMPILER ?? join(homedir(), 'eddocu-work/playcanvaslil/lilc');
  const r = spawnSync(lilc, [entry, '--config', 'scripts/lanes/extras/dev.toml', '--target', 'js-module', '--out-dir', outDir],
    { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
if (!existsSync(build)) throw new Error('lane build missing; pass --build');

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [relative(engine, p)];
  });
}
const only = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--group');
let files = walk(join(engine, 'test')).filter((f) => f.endsWith('.test.mjs') && !f.startsWith('test/bundles/')).sort();
if (only.length) files = files.filter((f) => only.some((o) => f.includes(o)));
else if (!argv.includes('--all')) {
  // Test files whose static import closure reaches a redirected file.
  const importRe = /(?:import|export)[^'"]*?from\s*['"](\.[^'"]+)['"]|import\s*['"](\.[^'"]+)['"]/g;
  const seen = new Map();
  const reaches = (file) => {
    if (seen.has(file)) return seen.get(file);
    seen.set(file, false);
    let hit = ported.includes(relative(engine, file));
    if (!hit && existsSync(file)) {
      for (const m of readFileSync(file, 'utf8').matchAll(importRe)) {
        if (reaches(resolve(dirname(file), m[1] ?? m[2]))) { hit = true; break; }
      }
    }
    seen.set(file, hit);
    return hit;
  };
  files = files.filter((f) => reaches(join(engine, f)));
}

const out = join(root, 'test-output');
mkdirSync(out, { recursive: true });
const cfg = join(out, `lane-extras-redirect-${group ?? 'all'}-${process.pid}.json`);
writeFileSync(cfg, JSON.stringify({ build, files: ported }));
const report = join(out, `lane-extras-run-${group ?? 'all'}-${process.pid}.json`);
const started = performance.now();
// upstream/engine/test/fixtures.mjs listens on the fixed port 3210, which other lanes' runs on this machine share:
// a run that finds it busy waits and retries.
for (let attempt = 0; ; attempt++) {
  const r = spawnSync(process.execPath, ['--expose-gc', '--no-warnings', '--import', join(root, 'test/register-loader.mjs'),
    join(root, 'node_modules/mocha/bin/mocha.js'), '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
    '--reporter', 'json', '--reporter-option', `output=${report}`, ...files],
    { cwd: engine, env: { ...process.env, PLAYCANVASLIL_REDIRECT: cfg }, stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 1 << 28 });
  const stderr = r.stderr.toString();
  if (existsSync(report) || !stderr.includes('EADDRINUSE') || attempt >= 120) {
    if (argv.includes('--verbose') || !existsSync(report)) process.stderr.write(stderr);
    break;
  }
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
}
if (!existsSync(report)) throw new Error('mocha produced no report');
const run = JSON.parse(readFileSync(report, 'utf8'));
const got = new Map();
const key = (t) => t.fullTitle + ' @ ' + relative(engine, t.file ?? '');
for (const t of run.passes) got.set(key(t), 'passed');
for (const t of run.pending) got.set(key(t), 'pending');
for (const t of run.failures) got.set(key(t), 'failed');
const base = JSON.parse(readFileSync(join(root, 'test/upstream-baseline.json'), 'utf8')).tests;
const diffs = [];
for (const [name, s] of got) if (base[name] !== s) diffs.push({ name, upstream: base[name] ?? 'missing', lane: s });
const ranFiles = new Set(files);
for (const name of Object.keys(base)) if (ranFiles.has(name.split(' @ ').pop()) && !got.has(name)) diffs.push({ name, upstream: base[name], lane: 'missing' });
const errors = new Map(run.failures.map((t) => [key(t), t.err?.message]));
for (const d of diffs.slice(0, 30)) console.log(JSON.stringify({ ...d, error: errors.get(d.name)?.slice(0, 200) }));
const count = (s) => [...got.values()].filter((v) => v === s).length;
console.log(JSON.stringify({ redirected: ported.length, files: files.length, tests: got.size, passed: count('passed'),
  failed: count('failed'), pending: count('pending'), differ: diffs.length, seconds: +((performance.now() - started) / 1000).toFixed(1) }));
writeFileSync(join(out, `lane-extras-diff-${group ?? 'all'}.json`), JSON.stringify({ files, diffs }, null, 1));
process.exitCode = diffs.length ? 1 : 0;
