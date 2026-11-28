// Upstream tests with the framework lane's converted files redirected to the lane build.
//   node scripts/lanes/framework/test-upstream.mjs [--build <lane.mjs>] [--redirect <src prefix>]... [filters...]
// Redirected files: every `converted`/`verified` entry of docs/lanes/framework.status.json, plus each upstream
// `src/` file under a --redirect prefix (to test candidates before they are marked). Bare `playcanvas` resolves
// to a wrapper that exports the lane build's names first and the rest of upstream's index after them.
// Results are compared with test/upstream-baseline.json for the selected test files.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'node:net';
import { parse } from 'acorn';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const argv = process.argv.slice(2);
const opt = (name) => argv.flatMap((a, i) => (a === name ? [argv[i + 1]] : []));
const build = resolve(root, opt('--build')[0] ?? '.tmp/lanes/framework/framework.mjs');
const prefixes = opt('--redirect');
const only = argv.filter((a, i) => !a.startsWith('--') && !['--build', '--redirect'].includes(argv[i - 1]));
const out = join(root, 'test-output');
mkdirSync(out, { recursive: true });

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [relative(engine, p)];
  });
}
let files = walk(join(engine, 'test')).filter((f) => f.endsWith('.test.mjs') && !f.startsWith('test/bundles/')).sort();
if (only.length) files = files.filter((f) => only.some((o) => f.includes(o)));

const status = JSON.parse(readFileSync(join(root, 'docs/lanes/framework.status.json'), 'utf8'));
const entries = status.files ?? status;
const redirected = new Set(Object.entries(entries).filter(([, v]) => ['converted', 'verified'].includes(v.status ?? v)).map(([f]) => f));
for (const f of walk(join(engine, 'src')).filter((f) => f.endsWith('.js'))) {
  if (prefixes.some((p) => f.startsWith(p) || f.startsWith('src/' + p))) redirected.add(f);
}

// Wrapper: lane names first (so they win and evaluate first), then everything else upstream exports.
const laneNames = [];
for (const n of parse(readFileSync(build, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' }).body) {
  if (n.type === 'ExportNamedDeclaration') for (const s of n.specifiers) laneNames.push(s.exported.name);
}
const wrapper = join(out, `framework-lane-wrapper-${process.pid}.mjs`);
writeFileSync(wrapper, `export { ${laneNames.join(', ')} } from ${JSON.stringify(pathToFileURL(build).href)};\n` +
  `export * from ${JSON.stringify(pathToFileURL(join(engine, 'src/index.js')).href)};\n`);
const cfg = join(out, `redirect-framework-${process.pid}.json`);
writeFileSync(cfg, JSON.stringify({ build: wrapper, files: [...redirected] }));

const report = join(out, `framework-lane-run-${process.pid}.json`);
const started = performance.now();
// Upstream's fixture server listens on the fixed port 3210, which other lanes' runs also take. Wait for it.
const portFree = () => new Promise((ok) => {
  const s = createServer().once('error', () => ok(false)).listen(3210, () => s.close(() => ok(true)));
});
for (let attempt = 0; ; attempt++) {
  while (!(await portFree())) await new Promise((ok) => setTimeout(ok, 1000));
  const r = spawnSync(process.execPath, ['--expose-gc', '--no-warnings', '--import', join(root, 'test/register-loader.mjs'),
    join(root, 'node_modules/mocha/bin/mocha.js'), '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
    '--reporter', 'json', '--reporter-option', `output=${report}`, ...files],
  { cwd: engine, env: { ...process.env, PLAYCANVASLIL_REDIRECT: cfg }, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8',
    maxBuffer: 1 << 28 });
  if (existsSync(report)) { process.stderr.write(r.stderr.slice(-4000)); break; }
  if (!r.stderr.includes('EADDRINUSE') || attempt >= 20) {
    process.stderr.write(r.stderr);
    throw new Error(`mocha produced no report (exit ${r.status})`);
  }
}
const run = JSON.parse(readFileSync(report, 'utf8'));
const results = new Map();
const key = (t) => t.fullTitle + ' @ ' + relative(engine, t.file ?? '');
for (const t of run.passes) results.set(key(t), 'passed');
for (const t of run.pending) results.set(key(t), 'pending');
for (const t of run.failures) results.set(key(t), 'failed');
const count = (s) => [...results.values()].filter((v) => v === s).length;
const base = JSON.parse(readFileSync(join(root, 'test/upstream-baseline.json'), 'utf8')).tests;
const selected = new Set(files);
const diffs = [];
for (const [name, s] of results) if (base[name] !== s) diffs.push({ name, upstream: base[name] ?? 'missing', lane: s });
for (const [name, s] of Object.entries(base)) {
  if (selected.has(name.slice(name.lastIndexOf(' @ ') + 3)) && !results.has(name)) diffs.push({ name, upstream: s, lane: 'missing' });
}
const failures = new Map(run.failures.map((t) => [key(t), t.err?.message?.slice(0, 200)]));
const summary = { testFiles: files.length, tests: results.size, passed: count('passed'), failed: count('failed'),
  pending: count('pending'), redirectedFiles: redirected.size, seconds: +((performance.now() - started) / 1000).toFixed(1) };
console.log(JSON.stringify(summary));
for (const d of diffs.slice(0, 40)) console.log(JSON.stringify({ ...d, error: failures.get(d.name) }));
console.log(diffs.length ? `${diffs.length} tests differ from upstream` : 'same pass/fail list as upstream');
writeFileSync(join(out, 'framework-lane-diff.json'), JSON.stringify({ summary, redirected: [...redirected].sort(), diffs }, null, 1));
process.exitCode = diffs.length ? 1 : 0;
