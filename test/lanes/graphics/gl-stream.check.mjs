// GL call-stream check: runs the scripted scenario (gl-scenario.mjs) on the recording WebGL2 context
// (gl-recorder.mjs) in child processes, once on plain upstream twice (the stream must be deterministic), and once
// with converted files redirected to a lane build, then diffs the streams exactly.
// usage: node test/lanes/graphics/gl-stream.check.mjs [--build file.mjs] [--files a.js,b.js | --add a.js,b.js]
//   [--scenario module.mjs] [--keep dir]
// Without --files, the redirected set is every `converted`/`verified` entry of docs/lanes/graphics.status.json,
// plus --add (files being converted), as scripts/lanes/graphics/test-lane.mjs picks them.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { createRecordingContext, describe } from './gl-recorder.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const opt = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : null;
};

// child: run the scenario, write the stream
if (opt('--child')) {
    const { gl, log } = createRecordingContext();
    const mark = label => log.push(`-- ${label}`);
    for (const level of ['log', 'warn', 'error']) {
        console[level] = (...args) => log.push(`console.${level}(${args.map(a => describe(a)).join(', ')})`);
    }
    const scenario = await import(pathToFileURL(resolve(opt('--scenario'))).href);
    try {
        await scenario.run(gl, mark);
    } catch (error) {
        log.push(`THROWN ${error?.stack ?? error}`);
    }
    writeFileSync(opt('--child'), JSON.stringify(log));
    process.exit(0);
}

const build = resolve(root, opt('--build') ?? '.tmp/lane-graphics/graphics.mjs');
const scenario = resolve(opt('--scenario') ?? join(root, 'test/lanes/graphics/gl-scenario.mjs'));
const statusFile = join(root, 'docs/lanes/graphics.status.json');
const files = opt('--files')?.split(',') ?? Object.entries(JSON.parse(readFileSync(statusFile, 'utf8')).files)
    .filter(([, v]) => (v.status === 'converted' || v.status === 'verified') && !(v.lil && !v.lil.startsWith('src/graphics/')))
    .map(([f]) => f); // files another owner converted (constants: integrator) are not in the lane barrel
for (const f of opt('--add')?.split(',') ?? []) if (!files.includes(f)) files.push(f);
// the lane build exports core `Debug` (build-lane.sh), so it is shared from the build too
if (!files.includes('src/core/debug.js')) files.push('src/core/debug.js');
if (!existsSync(build)) throw new Error(`missing build ${build}`);

const dir = opt('--keep') ? resolve(opt('--keep')) : mkdtempSync(join(tmpdir(), 'gl-stream-'));
mkdirSync(dir, { recursive: true });
const redirect = join(dir, 'redirect.json');
writeFileSync(redirect, JSON.stringify({ build, files }));

const runChild = (name, redirected) => {
    const out = join(dir, `${name}.json`);
    const args = ['--no-warnings', ...(redirected ? ['--import', join(root, 'test/register-loader.mjs')] : []),
        new URL(import.meta.url).pathname, '--child', out, '--scenario', scenario];
    const env = { ...process.env };
    if (redirected) env.PLAYCANVASLIL_REDIRECT = redirect;
    else delete env.PLAYCANVASLIL_REDIRECT;
    const r = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (r.status !== 0 || !existsSync(out)) throw new Error(`${name} run failed (exit ${r.status})\n${r.stderr.slice(-4000)}`);
    return JSON.parse(readFileSync(out, 'utf8'));
};

// index of the first differing entry, or -1
const firstDifference = (a, b) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return i;
    return -1;
};

const show = (label, stream, at) => {
    const clip = s => (s === undefined ? '<end of stream>' : s.length > 400 ? `${s.slice(0, 400)}...` : s);
    console.log(`  ${label}:`);
    for (let i = Math.max(0, at - 6); i <= Math.min(stream.length, at + 2); i++) {
        console.log(`  ${i === at ? '>' : ' '} ${i}: ${clip(stream[i])}`);
    }
};

const report = (nameA, a, nameB, b) => {
    const at = firstDifference(a, b);
    if (at < 0) return true;
    const section = a.slice(0, at).findLast(s => s.startsWith('-- ')) ?? '(start)';
    console.log(`first difference at call ${at} (section ${section}), ${nameA} ${a.length} entries, ${nameB} ${b.length}`);
    show(nameA, a, at);
    show(nameB, b, at);
    return false;
};

const upstream = runChild('upstream', false);
const again = runChild('upstream-again', false);
if (!report('upstream', upstream, 'upstream-again', again)) {
    console.log('FAIL: the upstream stream is not deterministic');
    process.exit(1);
}
const thrown = upstream.find(s => s.startsWith('THROWN '));
if (thrown) {
    console.log(`FAIL: the scenario throws on upstream\n${thrown}`);
    process.exit(1);
}
const lane = runChild('lane', true);
const calls = upstream.filter(s => !s.startsWith('-- ') && !s.startsWith('console.')).length;
const same = report('upstream', upstream, 'lane', lane);
console.log(JSON.stringify({ redirected: files.length, entries: upstream.length, glCalls: calls, identical: same, streams: dir }));
process.exit(same ? 0 : 1);
