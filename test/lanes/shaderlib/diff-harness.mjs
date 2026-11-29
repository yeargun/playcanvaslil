// Shared setup of the materials differentials: upstream modules from upstream/engine/src, the build
// from `SHADERLIB_BUILD` (default .tmp/shaderlib-leaves/out/leaves.mjs; it imports upstream through
// ../../../upstream, so a copy must sit three levels below the repository root), one jsdom null-device
// app, a seeded mulberry32 PRNG, console capture with each side's Debug once-filter kept apart, and
// the failure list.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const engine = path.join(root, 'upstream/engine');
export const load = p => import(pathToFileURL(path.join(engine, p)).href);
export const loadSrc = p => load(`src/${p}`);

export const arg = (name, fallback) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
export const flag = name => process.argv.includes(name);
export const verbose = flag('--verbose');

const buildPath = path.resolve(root, process.env.SHADERLIB_BUILD || '.tmp/shaderlib-leaves/out/leaves.mjs');
export const buildFile = path.relative(root, buildPath);
export const ours = await import(pathToFileURL(buildPath).href);

// ---- seeded randomness

let seed = arg('--seed', 20261129) >>> 0;
export const rand = () => { // mulberry32
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const pick = xs => xs[Math.floor(rand() * xs.length)];
export const chance = p => rand() < p;
export const int = n => Math.floor(rand() * n);

// ---- app

export async function createTestApp({ webgpu = false } = {}) {
    const { jsdomSetup, jsdomTeardown } = await load('test/jsdom.mjs');
    const { createApp } = await load('test/app.mjs');
    jsdomSetup();
    const app = createApp();
    const device = app.graphicsDevice;
    if (webgpu) device.isWebGPU = true;
    return { app, device, scene: app.scene, teardown: () => { app.destroy(); jsdomTeardown(); } };
}

// The engine chunk collections our side registers: the build's own (generated `chunks/<lang>/collections.lil`,
// so program generation runs on our chunk data); builds from before round 9 fall back to upstream's strings.
export async function ourCollections() {
    if (ours.shaderChunksGLSL && ours.shaderChunksWGSL) return { shaderChunksGLSL: ours.shaderChunksGLSL, shaderChunksWGSL: ours.shaderChunksWGSL };
    const { shaderChunksGLSL } = await loadSrc('scene/shader-lib/glsl/collections/shader-chunks-glsl.js');
    const { shaderChunksWGSL } = await loadSrc('scene/shader-lib/wgsl/collections/shader-chunks-wgsl.js');
    return { shaderChunksGLSL, shaderChunksWGSL };
}

// our side of the device setup the application does for upstream: the chunk maps and the program library
export async function setupOurDevice(device) {
    const gc = await loadSrc('platform/graphics/constants.js');
    const { shaderChunksGLSL, shaderChunksWGSL } = await ourCollections();
    ours.ShaderChunks.get(device, gc.SHADERLANGUAGE_GLSL).add(shaderChunksGLSL);
    ours.ShaderChunks.get(device, gc.SHADERLANGUAGE_WGSL).add(shaderChunksWGSL);
    ours.setProgramLibrary(device, new ours.ProgramLibrary(device));
    // framework modules register chunk validations with upstream's ShaderChunks on load (gsplat's
    // removed gsplatCustomizeVS); register them with ours as the framework would
    const upChunks = (await loadSrc('scene/shader-lib/shader-chunks.js')).ShaderChunks;
    for (const [name, options] of upChunks._validations) ours.ShaderChunks.registerValidation(name, options);
    // scene-lane code adds chunks to upstream's maps at runtime; mirror any new ones
    return function syncChunks() {
        for (const lang of [gc.SHADERLANGUAGE_GLSL, gc.SHADERLANGUAGE_WGSL]) {
            const from = upChunks.get(device, lang), to = ours.ShaderChunks.get(device, lang);
            if (from.size === to.size) continue;
            for (const [k, v] of from) if (!to.has(k)) to.set(k, v);
        }
    };
}

// ---- console capture

const upDebug = (await loadSrc('core/debug.js')).Debug;
const upTracing = (await loadSrc('core/tracing.js')).Tracing;
export { upDebug, upTracing };

export function showValue(a, depth = 0) {
    if (a === null || a === undefined || typeof a === 'boolean') return String(a);
    if (typeof a === 'number') return Object.is(a, -0) ? '-0' : String(a);
    if (typeof a === 'string') return JSON.stringify(a);
    if (typeof a === 'function') return 'fn';
    if (a instanceof Error) return `Error(${a.message})`;
    if (depth > 2) return '…';
    if (Array.isArray(a) || ArrayBuffer.isView(a)) return `[${Array.from(a, v => showValue(v, depth + 1)).join(',')}]`;
    if (a instanceof Map) return `Map{${[...a].map(([k, v]) => `${showValue(k)}:${showValue(v, depth + 1)}`).join(',')}}`;
    if (a instanceof Set) return `Set{${[...a].map(v => showValue(v, depth + 1)).join(',')}}`;
    const proto = Object.getPrototypeOf(a);
    if (proto === Object.prototype || proto === null) {
        return `{${Object.keys(a).map(k => `${k}:${showValue(a[k], depth + 1)}`).join(',')}}`;
    }
    return '[object]';
}

// shader ids come from upstream's Shader counter, which both sides share
const logArg = a => (typeof a === 'string' ? a : showValue(a)).replace(/Shader Id \d+/g, 'Shader Id #');

// Upstream's Preprocessor leaves its global KEYWORD regex mid-source after a failed run (the loop
// tests `!error` after exec), so the next run starts there. A run over an empty source resets it, so
// each side starts from the state a fresh page would have.
const { Preprocessor } = await loadSrc('core/preprocessor.js');
const resetPreprocessor = () => Preprocessor.run('');

function capture(fn) {
    resetPreprocessor();
    const logs = [];
    const saved = {};
    for (const m of ['log', 'warn', 'error']) {
        saved[m] = console[m];
        console[m] = (...args) => logs.push(`${m}: ${args.map(logArg).join(' ')}`);
    }
    let value, error;
    try {
        value = fn();
    } catch (e) {
        // the receiver in "x.split is not a function" is a local name, which minification renames
        error = `${e?.constructor?.name}: ${String(e?.message).replace(/^[\w$.]*?([\w$]+) is not a function/, '….$1 is not a function')}`;
    } finally {
        Object.assign(console, saved);
    }
    return { value, error, logs };
}

/**
 * Runs `upFn` then `ourFn` with the console captured. Upstream modules both sides share (Shader,
 * ShaderProcessorOptions, ...) log through upstream's Debug, whose once-filter is restored between
 * the two runs, so a message the upstream side logged is not swallowed on our side.
 */
export function both(upFn, ourFn) {
    const set = upDebug._loggedMessages;
    const before = new Set(set);
    const a = capture(upFn);
    const after = new Set(set);
    set.clear();
    before.forEach(m => set.add(m));
    const b = capture(ourFn);
    set.clear();
    after.forEach(m => set.add(m));
    return [a, b];
}

/** Clears both once-filters, for checks of independent cases. */
export function resetOnce() {
    upDebug._loggedMessages.clear();
    ours.Debug._loggedMessages.clear();
}

// ---- results

export const stats = { checks: 0, failures: [], areas: new Map() };

export function area(name) {
    if (!stats.areas.has(name)) stats.areas.set(name, { cases: 0, checks: 0, failed: 0 });
    return stats.areas.get(name);
}

export function firstDiff(a, b) {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return `@${i}: upstream …${JSON.stringify(a.slice(Math.max(0, i - 60), i + 100))} vs ours …${JSON.stringify(b.slice(Math.max(0, i - 60), i + 100))}`;
}

/** Records one check: `a` and `b` are strings (or are shown with showValue). */
export function check(areaName, label, a, b) {
    const st = area(areaName);
    st.checks++;
    stats.checks++;
    const sa = typeof a === 'string' ? a : showValue(a);
    const sb = typeof b === 'string' ? b : showValue(b);
    if (sa !== sb) {
        st.failed++;
        stats.failures.push(`[${areaName}] ${label}\n  ${firstDiff(sa, sb)}`);
        return false;
    }
    return true;
}

/** Compares two captured runs: thrown error, logs, then the value through `show`. */
export function checkRun(areaName, label, [a, b], show = showValue) {
    let ok = check(areaName, `${label} error`, String(a.error), String(b.error));
    ok = check(areaName, `${label} logs`, a.logs.join('\n'), b.logs.join('\n')) && ok;
    if (!a.error && !b.error) ok = check(areaName, `${label} value`, show(a.value), show(b.value)) && ok;
    return ok;
}

export function report(title) {
    for (const [name, st] of stats.areas) {
        console.log(`  ${name.padEnd(28)} ${String(st.cases).padStart(6)} cases ${String(st.checks).padStart(8)} checks ${st.failed} differ`);
    }
    const failed = stats.failures.length;
    console.log(`${title}: ${stats.checks} checks, ${failed} differ (build ${buildFile})`);
    if (failed) {
        for (const f of stats.failures.slice(0, verbose ? arg('--show', 60) : 12)) console.log(f);
    }
    return failed ? 1 : 0;
}

/** The observable product of a shader: its definition, as the programs differential compares it. */
export function describeShader(shader) {
    if (!shader) return String(shader);
    const def = shader.definition;
    return JSON.stringify({
        name: def.name, generationKey: shader._generationKey, processingKey: shader._processingKey,
        vUnmodified: shader.vUnmodified, fUnmodified: shader.fUnmodified,
        shaderLanguage: def.shaderLanguage, vshader: def.vshader, fshader: def.fshader,
        attributes: def.attributes, useDualSourceBlending: def.useDualSourceBlending,
        fragmentOutputTypes: def.fragmentOutputTypes, defines: def.defines ? [...def.defines] : undefined
    });
}

/**
 * Pairs the shaders of the two sides: two inputs share a shader upstream exactly when they share
 * one here (the cache classes).
 */
export function cacheClasses() {
    const upToOurs = new Map(), oursToUp = new Map();
    return {
        get size() { return upToOurs.size; },
        check(areaName, label, a, b) {
            if (!a || !b) return true;
            const mo = upToOurs.get(a), mu = oursToUp.get(b);
            const ok = check(areaName, `${label} cache class`, String(!!mo && mo !== b || !!mu && mu !== a), 'false');
            upToOurs.set(a, b);
            oursToUp.set(b, a);
            return ok;
        }
    };
}
