// Upstream tests (unchanged) with some of this lane's upstream files redirected to a lane build, compared with
// test/upstream-baseline.json. Uses the integrator's redirect loader; stands in for
// `npm run test:upstream -- --lane components` until that option exists.
//
//   node scripts/lanes/components/test-lane.mjs --build <module.mjs> --redirect <src/...js>[,<src/...js>] [filters...]
//
// Filters select upstream test files by substring (default: every upstream test file). Exits 1 when any selected
// test's status differs from the baseline.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const argv = process.argv.slice(2);
const value = (flag) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : null; };
const build = value('--build') && resolve(value('--build'));
const redirect = (value('--redirect') ?? '').split(',').filter(Boolean);
const filters = argv.filter((a, i) => !a.startsWith('--') && !['--build', '--redirect'].includes(argv[i - 1]));
if (!build || !existsSync(build) || redirect.length === 0) {
    console.error('usage: test-lane.mjs --build <module.mjs> --redirect <src/...js>[,...] [filters...]');
    process.exit(2);
}

function walk(dir) {
    return readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : [relative(engine, p)];
    });
}
let files = walk(join(engine, 'test')).filter(f => f.endsWith('.test.mjs') && !f.startsWith('test/bundles/')).sort();
if (filters.length) files = files.filter(f => filters.some(o => f.includes(o)));

const out = join(root, 'test-output');
mkdirSync(out, { recursive: true });
const cfg = join(out, `lane-components-redirect-${process.pid}.json`);
writeFileSync(cfg, JSON.stringify({ build, files: redirect }));
// Upstream's mocha fixture listens on the fixed port 3210, which other lanes' runs share. Wait for the current
// listener to exit, run, and rerun when another run grabbed the port first (see the integrator request for a
// shared test lock).
function waitForPort() {
    for (let tries = 0; tries < 20; ++tries) {
        const pid = spawnSync('lsof', ['-t', '-iTCP:3210', '-sTCP:LISTEN'], { encoding: 'utf8' }).stdout.trim().split('\n')[0];
        if (!pid) return;
        spawnSync(process.execPath, [join(process.env.HOME, 'eddocu-full/scripts/agent/wait-for.mjs'), '--exit', pid,
            '--timeout', '600'], { stdio: 'ignore' });
    }
}
const report = join(out, `lane-components-run-${process.pid}.json`);
let r;
for (let attempt = 0; attempt < 10; ++attempt) {
    waitForPort();
    r = spawnSync(process.execPath, ['--expose-gc', '--no-warnings', '--import', join(root, 'test/register-loader.mjs'),
        join(root, 'node_modules/mocha/bin/mocha.js'), '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
        '--reporter', 'json', '--reporter-option', `output=${report}`, ...files],
    { cwd: engine, env: { ...process.env, PLAYCANVASLIL_REDIRECT: cfg }, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
    if (!r.stderr.includes('EADDRINUSE')) break;
}
process.stderr.write(r.stderr);
if (!existsSync(report)) throw new Error(`mocha produced no report (exit ${r.status})`);

const run = JSON.parse(readFileSync(report, 'utf8'));
const status = new Map();
for (const [list, s] of [[run.passes, 'passed'], [run.pending, 'pending'], [run.failures, 'failed']]) {
    for (const t of list) status.set(`${t.fullTitle} @ ${relative(engine, t.file ?? '')}`, s);
}
const baseline = JSON.parse(readFileSync(join(root, 'test/upstream-baseline.json'), 'utf8')).tests;
const selected = new Set(files);
const differences = [];
for (const [title, expected] of Object.entries(baseline)) {
    if (!selected.has(title.slice(title.lastIndexOf(' @ ') + 3))) continue;
    const actual = status.get(title) ?? 'missing';
    if (actual !== expected) differences.push({ title, expected, actual });
}
for (const [title, actual] of status) if (!(title in baseline)) differences.push({ title, expected: 'absent', actual });
const failures = new Map(run.failures.map(t => [`${t.fullTitle} @ ${relative(engine, t.file ?? '')}`, t.err?.message]));
const count = s => [...status.values()].filter(v => v === s).length;
console.log(JSON.stringify({ files: files.length, tests: status.size, passed: count('passed'), failed: count('failed'),
    pending: count('pending'), redirected: redirect, differences: differences.length }));
for (const d of differences.slice(0, 20)) {
    console.log(`  ${d.expected} -> ${d.actual}: ${d.title}${failures.get(d.title) ? `\n      ${failures.get(d.title)}` : ''}`);
}
process.exit(differences.length ? 1 : 0);
