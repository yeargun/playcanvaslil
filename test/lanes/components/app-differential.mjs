// Shared driver for the components lane's whole-app differential tests (layout-group, screen).
//
// A differential script runs itself twice as a child process, with the same seed and case count: once on the
// unchanged upstream engine, once with the redirect loader of scripts/test-upstream.mjs serving the lane build for
// the integrator's converted files, the lane's converted files (docs/lanes/components.status.json) and the files
// named by --also. Each child prints one line per case, a JSON log in which every number is encoded exactly
// (`n:` + String(v), so -0, NaN and the last bit of a double count); the parent compares the two outputs line by
// line.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { laneStatus } from '../../../scripts/lib/lanes.mjs';
import { exportNames } from '../../../scripts/lib/export-names.mjs';

const root = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const engine = join(root, 'upstream/engine');

// The same redirect set as `node scripts/lanes/components/test.mjs --also <also>`: every converted file in
// PORT_STATUS.md (the lane imports other lanes' native classes) plus this lane's.
function redirectFiles(build, also) {
    const files = [];
    for (const line of readFileSync(join(root, 'PORT_STATUS.md'), 'utf8').split('\n')) {
        const m = line.match(/^\| `([^`]+)` \| \d \| [\d,]+ \| (converted|verified) \|/);
        if (m) files.push(m[1]);
    }
    for (const [f, v] of laneStatus(root, 'components')) if (v.status !== 'todo' && !files.includes(f)) files.push(f);
    const built = exportNames(build);
    const pub = new Set(JSON.parse(readFileSync(join(root, 'test/upstream-exports.json'), 'utf8')).exports ?? []);
    const wired = (f) => {
        const names = [...exportNames(join(engine, f))];
        const publicOnes = names.filter(n => pub.has(n));
        return publicOnes.length ? publicOnes.every(n => built.has(n)) : names.some(n => built.has(n));
    };
    const kept = files.filter(wired);
    for (const f of also) if (!kept.includes(f)) kept.push(f);
    return kept;
}

function runChild(script, args, redirect) {
    const env = { ...process.env };
    const nodeArgs = ['--no-warnings'];
    if (redirect) {
        env.PLAYCANVASLIL_REDIRECT = redirect;
        nodeArgs.push('--import', join(root, 'test/register-loader.mjs'));
    } else {
        delete env.PLAYCANVASLIL_REDIRECT;
    }
    const r = spawnSync(process.execPath, [...nodeArgs, script, '--child', ...args],
        { cwd: engine, env, encoding: 'utf8', maxBuffer: 1 << 30 });
    if (r.status !== 0) throw new Error(`${redirect ? 'lane' : 'upstream'} side failed (exit ${r.status})\n${r.stderr}`);
    return r.stdout.split('\n').filter(line => line.startsWith('['));
}

/**
 * Runs `script` on both sides and compares their case logs.
 *
 * @param {string} script - Absolute path of the differential script.
 * @param {string[]} args - Child arguments (seed, case count, ...).
 * @param {{ build?: string, also: string[] }} options - Lane build and work-in-progress upstream files.
 * @returns {string[]} The (identical) case lines.
 */
export function compareSides(script, args, { build = join(root, '.tmp/lanes/components.mjs'), also }) {
    if (!existsSync(build)) throw new Error(`lane build ${build} missing`);
    const dir = join(root, 'test-output');
    mkdirSync(dir, { recursive: true });
    const cfg = join(dir, `differential-redirect-${process.pid}.json`);
    writeFileSync(cfg, JSON.stringify({ build: resolve(build), files: redirectFiles(resolve(build), also) }));
    const upstream = runChild(script, args, null);
    const lane = runChild(script, args, cfg);
    if (upstream.length !== lane.length) throw new Error(`case count differs: upstream ${upstream.length}, lane ${lane.length}`);
    for (let i = 0; i < upstream.length; i++) {
        if (upstream[i] !== lane[i]) {
            const a = JSON.parse(upstream[i]);
            const b = JSON.parse(lane[i]);
            let k = 0;
            while (k < a.length && JSON.stringify(a[k]) === JSON.stringify(b[k])) k++;
            throw new Error(`case ${i} differs at entry ${k}\n  upstream ${JSON.stringify(a.slice(Math.max(0, k - 2), k + 2))}\n  lane     ${JSON.stringify(b.slice(Math.max(0, k - 2), k + 2))}`);
        }
    }
    return upstream;
}

/** Exact encoding of a log entry for the case line. */
export function encode(value) {
    return JSON.stringify(value, (key, v) => (typeof v === 'number' ? `n:${Object.is(v, -0) ? '-0' : String(v)}` : v === undefined ? 'undefined' : v));
}

export function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

export const pick = (random, values) => values[Math.floor(random() * values.length)];

export { root, engine };
