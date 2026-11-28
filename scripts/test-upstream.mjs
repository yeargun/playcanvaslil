// Upstream engine tests (upstream/engine/test, mocha + chai + jsdom), unchanged, with upstream's own options.
//   node scripts/test-upstream.mjs --baseline        run against upstream src; writes test/upstream-baseline.json
//   node scripts/test-upstream.mjs [--build <file>]  redirect every converted/verified file in PORT_STATUS.md (and
//                                                    bare `playcanvas`) to the playcanvaslil build; compare with baseline
//   extra args filter test files by substring.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const argv = process.argv.slice(2);
const baselineMode = argv.includes('--baseline');
const buildIdx = argv.indexOf('--build');
const build = resolve(root, buildIdx >= 0 ? argv[buildIdx + 1] : 'dist/playcanvaslil.mjs');
// --also a.js,b.js: redirect these upstream files too (work in progress, not yet `converted` in the ledger).
const alsoIdx = argv.indexOf('--also');
const also = alsoIdx >= 0 ? argv[alsoIdx + 1].split(',').filter(Boolean) : [];
const only = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--build' && argv[i - 1] !== '--also');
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
  if (m) converted.push(m[1]);
}
for (const f of also) if (!converted.includes(f)) converted.push(f);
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
const started = performance.now();
const r = spawnSync(process.execPath, [...nodeArgs, join(root, 'node_modules/mocha/bin/mocha.js'),
  '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
  '--reporter', 'json', '--reporter-option', `output=${report}`, ...files], { cwd: engine, env, stdio: ['ignore', 'ignore', 'inherit'] });
const seconds = (performance.now() - started) / 1000;
if (!existsSync(report)) throw new Error(`mocha produced no report (exit ${r.status})`);
const run = JSON.parse(readFileSync(report, 'utf8'));
const status = new Map();
for (const t of run.passes) status.set(t.fullTitle + ' @ ' + relative(engine, t.file ?? ''), 'passed');
for (const t of run.pending) status.set(t.fullTitle + ' @ ' + relative(engine, t.file ?? ''), 'pending');
for (const t of run.failures) status.set(t.fullTitle + ' @ ' + relative(engine, t.file ?? ''), 'failed');
const count = (s) => [...status.values()].filter((v) => v === s).length;
const summary = { files: files.length, tests: status.size, passed: count('passed'), failed: count('failed'),
  pending: count('pending'), redirectedFiles: baselineMode ? 0 : converted.length, seconds: +seconds.toFixed(1) };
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
  for (const d of diffs.slice(0, 40)) console.log(JSON.stringify(d));
  console.log(diffs.length ? `${diffs.length} tests differ from upstream` : 'same pass/fail list as upstream');
  writeFileSync(join(out, 'upstream-diff.json'), JSON.stringify({ summary, diffs }, null, 1));
  process.exitCode = diffs.length ? 1 : 0;
}
