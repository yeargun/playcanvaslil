#!/usr/bin/env node
// Lane test for the converted shaderlib leaves (chunk-utils, shader-pass, camera-shader-params):
//   1. builds test/lanes/shaderlib/leaves.entry.lil;
//   2. differential: the same inputs through upstream and through the build give equal results
//      (defines in insertion order, getters, pass tables; hash equality classes);
//   3. the upstream suite, unchanged, with the three upstream files redirected to the build, must
//      give the pass list of test/upstream-baseline.json.
//
// Usage: LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node test/lanes/shaderlib/leaves.test.mjs [--effort N] [--no-suite]

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const engine = path.join(root, 'upstream/engine');
const compiler = process.env.LILSCRIPT_COMPILER;
if (!compiler) throw new Error('set LILSCRIPT_COMPILER (lanes use ~/eddocu-work/playcanvaslil/lilc)');
const effortArg = process.argv.indexOf('--effort');
const profile = effortArg > 0 ? ['--effort', process.argv[effortArg + 1]] : ['--profile', 'dev'];

export const REDIRECTED = [
    'src/scene/shader-lib/chunk-utils.js',
    'src/scene/shader-pass.js',
    'src/scene/camera-shader-params.js'
];

// The entry's external imports are rebased to its directory, so the build sits at the same depth.
const work = path.join(root, '.tmp/shaderlib-leaves/out');
fs.mkdirSync(work, { recursive: true });
const build = path.join(work, 'leaves.mjs');
const started = performance.now();
execFileSync(compiler, [path.join(root, 'test/lanes/shaderlib/leaves.entry.lil'), '--config', path.join(root, 'test/lanes/shaderlib/lilscript.toml'), ...profile, '--target', 'js-module', '-o', build],
    { stdio: ['ignore', 'ignore', 'inherit'] });
const buildMs = performance.now() - started;

const ours = await import(pathToFileURL(build).href);
const up = {
    ...(await import(pathToFileURL(path.join(engine, 'src/scene/shader-lib/chunk-utils.js')).href)),
    ...(await import(pathToFileURL(path.join(engine, 'src/scene/shader-pass.js')).href)),
    ...(await import(pathToFileURL(path.join(engine, 'src/scene/camera-shader-params.js')).href))
};

const failures = [];
let checks = 0;
const same = (label, a, b) => {
    checks++;
    const ja = JSON.stringify(a), jb = JSON.stringify(b);
    if (ja !== jb) failures.push(`${label}: upstream ${ja} vs ours ${jb}`);
};

// deterministic random
let seed = 0x2545f491;
const rand = (n) => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) % n;
};
const pick = list => list[rand(list.length)];

// ---- ChunkUtils
for (const e of ['linear', 'srgb', 'rgbm', 'rgbe', 'rgbp', 'xy', 'xyz', '', 'LINEAR', 'gamma', undefined]) {
    same(`decodeFunc(${e})`, up.ChunkUtils.decodeFunc(e), ours.ChunkUtils.decodeFunc(e));
    same(`encodeFunc(${e})`, up.ChunkUtils.encodeFunc(e), ours.ChunkUtils.encodeFunc(e));
}

// ---- ShaderPass
const device = () => ({ on() {} });
const passTable = sp => sp.passesIndexed.map(p => [p.index, p.name, !!p.isForward, !!p.isShadow, [...p.defines]]);
{
    const du = device(), dl = device();
    const a = up.ShaderPass.get(du), b = ours.ShaderPass.get(dl);
    same('ShaderPass.get caches per device', up.ShaderPass.get(du) === a, ours.ShaderPass.get(dl) === b);
    same('ShaderPass.get instanceof', a instanceof up.ShaderPass, b instanceof ours.ShaderPass);
    const requests = [['pcOutline', { isForward: true }], ['custom', undefined], ['custom', { isForward: true }], ['my_pass', {}]];
    for (const lightType of [0, 1, 2]) {
        for (const shadowType of [0, 2, 3, 4, 5, 6, 7, 8, 9]) requests.push([`shadow_${lightType}_${shadowType}`, { isShadow: true, lightType, shadowType }]);
    }
    requests.push(['shadowNoLight', { isShadow: true }], ['extra', { isForward: true, userValue: 42 }]);
    for (let i = requests.length - 1; i > 0; i--) {
        const j = rand(i + 1);
        [requests[i], requests[j]] = [requests[j], requests[i]];
    }
    for (const [name, options] of requests) {
        const pu = a.allocate(name, options), pl = b.allocate(name, options);
        same(`allocate(${name}) index`, pu.index, pl.index);
        same(`allocate(${name}) userValue`, pu.userValue, pl.userValue);
    }
    same('passes', passTable(a), passTable(b));
    same('getByName', a.getByName('pcOutline').index, b.getByName('pcOutline').index);
    same('getByName missing', a.getByName('nope'), b.getByName('nope'));
    same('getByIndex', a.getByIndex(3).name, b.getByIndex(3).name);
    same('nextIndex', a.nextIndex, b.nextIndex);
}

// ---- CameraShaderParams: random setter sequences, every observable after each step
const state = p => ({
    hashType: typeof p.hash, defines: [...p.defines], gammaCorrection: p.gammaCorrection, toneMapping: p.toneMapping,
    fog: p.fog, clipPlanes: p.clipPlanes, ssaoEnabled: p.ssaoEnabled, srgbRenderTarget: p.srgbRenderTarget,
    sceneDepthMapLinear: p.sceneDepthMapLinear, sceneDepthMapPacked: p.sceneDepthMapPacked,
    sceneDepthMapReciprocal: p.sceneDepthMapReciprocal, sceneTextures: p.sceneTextures, shaderOutputGamma: p.shaderOutputGamma
});
const ops = [
    ['gammaCorrection', [0, 1]], ['toneMapping', [0, 1, 2, 3, 4, 5, 6, 7, 8]], ['fog', ['none', 'linear', 'exp', 'exp2', 'dynamicSkyHaze', 'myFog']],
    ['clipPlanes', [false, true]], ['ssaoEnabled', [false, true]], ['srgbRenderTarget', [false, true]],
    ['sceneDepthMapLinear', [false, true]], ['sceneDepthMapPacked', [false, true]], ['sceneDepthMapReciprocal', [false, true]],
    ['sceneTextures', [[], ['depth'], ['depth', 'velocity'], ['velocity', 'depth'], ['my_texture'], undefined]]
];
const upHashToOurs = new Map(), ourHashToUp = new Map();
for (let run = 0; run < 20; run++) {
    const pu = new up.CameraShaderParams(), pl = new ours.CameraShaderParams();
    let dirtyU = 0, dirtyL = 0;
    const protoU = up.CameraShaderParams.prototype.markDirty, protoL = ours.CameraShaderParams.prototype.markDirty;
    pu.markDirty = function () { dirtyU++; protoU.call(this); };
    pl.markDirty = function () { dirtyL++; protoL.call(this); };
    same(`run ${run} initial`, state(pu), state(pl));
    for (let step = 0; step < 300; step++) {
        const [key, values] = pick(ops);
        const value = pick(values);
        pu[key] = Array.isArray(value) ? value.slice() : value;
        pl[key] = Array.isArray(value) ? value.slice() : value;
        if (rand(3) === 0) {
            same(`run ${run} step ${step} ${key}=${JSON.stringify(value)}`, state(pu), state(pl));
            same(`run ${run} step ${step} markDirty calls`, dirtyU, dirtyL);
            const hu = pu.hash, hl = pl.hash;
            if (upHashToOurs.has(hu) && upHashToOurs.get(hu) !== hl) failures.push(`hash classes differ at run ${run} step ${step}`);
            if (ourHashToUp.has(hl) && ourHashToUp.get(hl) !== hu) failures.push(`hash collision at run ${run} step ${step}`);
            upHashToOurs.set(hu, hl);
            ourHashToUp.set(hl, hu);
        }
    }
}

console.log(`leaves: ${checks} differential checks, ${upHashToOurs.size} hash classes; build ${(buildMs / 1000).toFixed(1)} s (${profile.join(' ')}), ${fs.statSync(build).size} bytes`);
if (failures.length) {
    console.error(`${failures.length} difference(s):\n  ${failures.slice(0, 20).join('\n  ')}`);
    process.exit(1);
}

// ---- upstream suite with the leaves redirected
if (!process.argv.includes('--no-suite')) {
    const baseline = JSON.parse(fs.readFileSync(path.join(root, 'test/upstream-baseline.json'), 'utf8'));
    const cfg = path.join(work, 'redirect.json');
    fs.writeFileSync(cfg, JSON.stringify({ build, files: REDIRECTED }));
    const report = path.join(work, 'suite.json');
    const files = baseline.summary.files;
    // upstream's fixtures serve assets on fixed port 3210, which other lanes' suites on this machine
    // also take: wait until it is free, and retry a run that lost the race
    const portFree = () => new Promise((done) => {
        const probe = net.createServer().once('error', () => done(false)).listen(3210, () => probe.close(() => done(true)));
    });
    const t0 = performance.now();
    for (let attempt = 0; ; attempt++) {
        while (!(await portFree())) await new Promise(r => setTimeout(r, 2000));
        fs.rmSync(report, { force: true });
        const r = spawnSync(process.execPath, ['--expose-gc', '--no-warnings', '--import', path.join(root, 'test/register-loader.mjs'),
            path.join(root, 'node_modules/mocha/bin/mocha.js'), '--require', 'test/fixtures.mjs', '--timeout', '5000', '--exit',
            '--reporter', 'json', '--reporter-option', `output=${report}`, 'test/**/*.test.mjs', '--ignore', 'test/bundles/**'],
        { cwd: engine, env: { ...process.env, PLAYCANVASLIL_REDIRECT: cfg }, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
        if (fs.existsSync(report)) break;
        if (!r.stderr.includes('EADDRINUSE') || attempt === 30) {
            process.stderr.write(r.stderr);
            throw new Error(`mocha produced no report (exit ${r.status})`);
        }
    }
    const run = JSON.parse(fs.readFileSync(report, 'utf8'));
    const got = new Map();
    for (const [list, s] of [[run.passes, 'passed'], [run.pending, 'pending'], [run.failures, 'failed']]) {
        for (const t of list) got.set(`${t.fullTitle} @ ${path.relative(engine, t.file ?? '')}`, s);
    }
    const diff = [];
    for (const [k, s] of Object.entries(baseline.tests)) if (got.get(k) !== s) diff.push(`${k}: baseline ${s}, got ${got.get(k) ?? 'missing'}`);
    for (const k of got.keys()) if (!(k in baseline.tests)) diff.push(`${k}: not in baseline`);
    const failed = run.failures.length;
    console.log(`upstream suite with ${REDIRECTED.length} files redirected: ${got.size} tests (baseline ${Object.keys(baseline.tests).length}, ${files} files), ${run.passes.length} passed, ${failed} failed, ${run.pending.length} pending; ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    if (diff.length) {
        console.error(`${diff.length} test(s) differ from the baseline:\n  ${diff.slice(0, 20).join('\n  ')}`);
        for (const f of run.failures.slice(0, 5)) console.error(`  ${f.fullTitle}: ${f.err?.message}`);
        process.exit(1);
    }
    console.log('suite matches the baseline');
}
