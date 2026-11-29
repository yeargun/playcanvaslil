// Differential test: the unified gsplat leaf modules, upstream vs the lane's native ports, same inputs.
//
// constants, GSplatOctreeNode (bounds and bounding sphere), buildGSplatIntervalData (octree and
// whole-splat intervals, short output arrays, negative values), GSplatSortBinWeights (compute sequences with
// repeats, NaN, fractional and out-of-range camera bins; the statics), the LOD debug colors, buildLodTree (random
// manifests: depth, empty and scattered levels, missing lods, nodeSplats) and GSplatPlacementStateTracker
// (placement sequences with missing resources, formats and modifiers, NaN). Every result is logged and compared
// exactly (floats as bits, typed arrays as bytes); one perturbed input per module must be reported.
//
// node test/lanes/next/gsplat-leaves.differential.mjs [--build <internals build>]   (default test-output/next-barrel.mjs,
// from node scripts/lanes/next/build-internals.mjs)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/next-barrel.mjs');
const lane = await import(pathToFileURL(build).href);

const up = '../../../upstream/engine/src/scene/gsplat-unified';
const upstream = {
    ...(await import(`${up}/constants.js`)),
    ...(await import(`${up}/gsplat-alloc-id.js`)),
    ...(await import(`${up}/gsplat-octree-node.js`)),
    ...(await import(`${up}/gsplat-interval-data.js`)),
    ...(await import(`${up}/gsplat-sort-bin-weights.js`)),
    ...(await import(`${up}/gsplat-lod-colors.js`)),
    ...(await import(`${up}/gsplat-lod-tree.js`)),
    ...(await import(`${up}/gsplat-placement-state-tracker.js`))
};
for (const k of Object.keys(upstream)) if (!(k in lane)) throw new Error(`lane build lacks ${k}`);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const bits = (v) => { f64[0] = v; return `${u32[1].toString(16)}:${u32[0].toString(16)}`; };
const enc = (v) => {
    if (typeof v === 'number') return `n${bits(v)}`;
    if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${v.length}]${Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')}`;
    if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`;
    if (v === undefined || v === null || typeof v !== 'object') return `${typeof v}:${String(v)}`;
    return `{${Object.keys(v).map(k => `${k}=${enc(v[k])}`).join(',')}}`;
};
const attempt = (fn) => {
    try {
        return ['ok', fn()];
    } catch (e) {
        return ['threw', e.constructor.name];
    }
};

let failures = 0;
let total = 0;
const compare = (what, a, b, { expectDiff = false } = {}) => {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
        const ea = enc(a[i]);
        const eb = enc(b[i]);
        if (ea !== eb) {
            if (expectDiff) {
                console.log(`(expected) ${what}: entry ${i} differs`);
                return true;
            }
            failures++;
            console.log(`${what}: entry ${i} differs\n  upstream: ${ea.slice(0, 600)}\n  lane:     ${eb.slice(0, 600)}`);
            return true;
        }
    }
    if (expectDiff) {
        failures++;
        console.log(`${what}: perturbed input NOT detected`);
    }
    total += n;
    return false;
};

// ---- constants and alloc id ---------------------------------------------------------------------------------

{
    // GsplatAllocId is not compared: core NumericIds is not a published class, so its `get` is mangled in the
    // internals build (lane doc); its callers (octree, placement) are not converted yet.
    const run = m => [m.ALPHA_VISIBILITY_THRESHOLD, m.SPLAT_BUDGET_DEFAULT, m.INTERVAL_STRIDE];
    compare('constants', run(upstream), run(lane));
}

// ---- octree node --------------------------------------------------------------------------------------------

const randCoord = (r) => {
    const k = r();
    if (k < 0.02) return 0;
    if (k < 0.03) return -0;
    if (k < 0.04) return 1e30;
    return (r() - 0.5) * 10 ** Math.floor(r() * 6 - 2);
};

function octreeNodeScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    for (let n = 0; n < 40; n++) {
        const a = [randCoord(r), randCoord(r), randCoord(r)];
        const b = a.map(v => (r() < 0.1 ? v : v + Math.abs(randCoord(r))));
        if (perturb && n === 7) b[1] = b[1] + 1e-3;
        const lods = [{ file: n, fileIndex: 0, offset: 0, count: n * 3 }];
        const node = new m.GSplatOctreeNode(lods, { min: a, max: b });
        log.push([node.lods === lods, [node.bounds.center.x, node.bounds.center.y, node.bounds.center.z],
            [node.bounds.halfExtents.x, node.bounds.halfExtents.y, node.bounds.halfExtents.z],
            [node.boundingSphere.x, node.boundingSphere.y, node.boundingSphere.z, node.boundingSphere.w]]);
    }
    return log;
}
for (let s = 1; s <= 20; s++) compare(`octree node seed ${s}`, octreeNodeScenario(upstream, s), octreeNodeScenario(lane, s));

// ---- interval data ------------------------------------------------------------------------------------------

function worldState(seed, perturb) {
    const r = rng(seed);
    const splats = [];
    let totalIntervals = 0;
    const count = 1 + Math.floor(r() * 6);
    for (let s = 0; s < count; s++) {
        const octree = r() < 0.6;
        const n = octree ? 1 + Math.floor(r() * 12) : 0;
        const intervals = [];
        const intervalOffsets = [];
        const intervalNodeIndices = [];
        let at = Math.floor(r() * 1000);
        for (let i = 0; i < n; i++) {
            const len = Math.floor(r() * 500);
            intervals.push(at, at + len);
            intervalOffsets.push(Math.floor(r() * 1e6));
            at += len + Math.floor(r() * 50);
        }
        if (octree && r() < 0.7) for (let i = 0; i < n; i++) intervalNodeIndices.push(Math.floor(r() * 300));
        if (!octree) intervalOffsets.push(Math.floor(r() * 1e6));
        const activeSplats = r() < 0.05 ? -5 : Math.floor(r() * 1e5);
        splats.push({ intervals, intervalOffsets, intervalNodeIndices, activeSplats, boundsBaseIndex: Math.floor(r() * 100) });
        totalIntervals += octree ? n : 1;
    }
    if (perturb) splats[0].boundsBaseIndex++;
    // a short total, so the tail writes fall off the end of the array
    if (r() < 0.1) totalIntervals = Math.max(0, totalIntervals - 2);
    return { splats, totalIntervals };
}
const intervalScenario = (m, seed, perturb) => [m.buildGSplatIntervalData(worldState(seed, perturb))];
for (let s = 1; s <= 200; s++) compare(`interval data seed ${s}`, intervalScenario(upstream, s), intervalScenario(lane, s));

// ---- sort bin weights ---------------------------------------------------------------------------------------

function binWeightsScenario(m, seed, perturb) {
    const r = rng(seed);
    const C = m.GSplatSortBinWeights;
    const log = [C.NUM_BINS, C.WEIGHT_TIERS, C.WEIGHT_TIERS !== C.WEIGHT_TIERS, C.name];
    const w = new C();
    log.push(w.weightByDistance, w.binWeights, w.bitsPerBin);
    let last = [0, 1024];
    for (let i = 0; i < 60; i++) {
        const k = r();
        let cameraBin = Math.floor(r() * 32);
        if (k < 0.05) cameraBin = NaN;
        else if (k < 0.1) cameraBin = r() * 31;
        else if (k < 0.13) cameraBin = 40;
        else if (k < 0.16) cameraBin = -3;
        const bucketCount = 2 ** (8 + Math.floor(r() * 12)) + (r() < 0.05 ? 0.5 : 0);
        const args = r() < 0.2 ? last : [cameraBin, bucketCount];
        if (perturb && i === 11) args[1] *= 2;
        last = args;
        const out = w.compute(args[0], args[1]);
        log.push([out === w.binWeights, out.slice()]);
        const minDist = (r() - 0.3) * 100;
        const range = r() < 0.05 ? 0 : r() * 100;
        log.push(C.computeCameraBin(minDist, range), C.computeCameraBin(r() < 0.5 ? minDist : 0, 0));
    }
    return log;
}
for (let s = 1; s <= 40; s++) compare(`bin weights seed ${s}`, binWeightsScenario(upstream, s), binWeightsScenario(lane, s));

// ---- lod colors ---------------------------------------------------------------------------------------------

function lodColorsScenario(m, perturb) {
    const colors = m.getLodDebugColors();
    const log = [m.LOD_DEBUG_COLORS, colors === m.getLodDebugColors(), colors.length,
        colors.map(c => [c.r, c.g, c.b, c.a, c.constructor.name])];
    for (const v of [0, 1, 2, 13, 14, 15, 100, -1, 2.5, NaN, Infinity]) log.push(m.lodDebugColorIndex(perturb && v === 2 ? 3 : v));
    return log;
}
compare('lod colors', lodColorsScenario(upstream), lodColorsScenario(lane));

// ---- lod tree -----------------------------------------------------------------------------------------------

function manifest(seed, perturb) {
    const r = rng(seed);
    const lodLevels = 1 + Math.floor(r() * 5);
    const files = 1 + Math.floor(r() * 3);
    const cursor = new Array(files * lodLevels).fill(0);
    const scatter = r() < 0.3;
    const node = (depth) => {
        const bound = { min: [r() * 10, r() * 10, r() * 10], max: [10 + r() * 10, 10 + r() * 10, 10 + r() * 10] };
        if (depth === 0 || r() < 0.2) {
            const lods = [];
            for (let level = 0; level < lodLevels; level++) {
                if (r() < 0.1) { lods.push(undefined); continue; }
                const file = Math.floor(r() * files);
                const count = r() < 0.1 ? 0 : Math.floor(r() * 3000 / (level + 1));
                const c = file * lodLevels + level;
                if (scatter && r() < 0.3) cursor[c] += 7;
                const lod = { file, offset: cursor[c], count };
                if (lod.offset === 0 && r() < 0.5) delete lod.offset;
                cursor[c] += count;
                lods.push(lod);
            }
            return { bound, lods };
        }
        const children = [];
        const n = 1 + Math.floor(r() * 4);
        for (let i = 0; i < n; i++) children.push(node(depth - 1));
        return r() < 0.05 ? { bound } : { bound, children };
    };
    const data = { lodLevels, tree: node(1 + Math.floor(r() * 4)), filenames: ['a.sog', 'b.sog', 'c.sog'] };
    let nodeSplats = r() < 0.3 ? undefined : 500 + Math.floor(r() * 8000);
    if (perturb) nodeSplats = 1;
    return { data, nodeSplats };
}
function lodTreeScenario(m, seed, perturb) {
    const { data, nodeSplats } = manifest(seed, perturb);
    return [attempt(() => {
        const out = nodeSplats === undefined ? m.buildLodTree(data) : m.buildLodTree(data, nodeSplats);
        return [out === data, out];
    })];
}
for (let s = 1; s <= 300; s++) compare(`lod tree seed ${s}`, lodTreeScenario(upstream, s), lodTreeScenario(lane, s));

// ---- placement state tracker --------------------------------------------------------------------------------

function placementScenario(m, seed, perturb) {
    const r = rng(seed);
    const pick = (...vs) => vs[Math.floor(r() * vs.length)];
    const placements = [];
    for (let i = 0; i < 6; i++) {
        placements.push({
            resource: r() < 0.1 ? null : {
                format: r() < 0.2 ? undefined : { extraStreamsVersion: pick(undefined, null, 0, 1, 2) },
                numSplats: pick(undefined, 0, 100, 2000),
                centersVersion: pick(undefined, 0, 1, 2),
                antiAlias: pick(undefined, false, true)
            },
            workBufferModifier: r() < 0.5 ? undefined : { hash: pick(undefined, 0, 12345, 99) }
        });
    }
    const tracker = new m.GSplatPlacementStateTracker();
    const log = [tracker.antiAliasChanged];
    for (let step = 0; step < 30; step++) {
        const p = placements[Math.floor(r() * placements.length)];
        const k = r();
        if (p.resource) {
            if (k < 0.15) p.resource.numSplats = pick(undefined, 0, 100, 2000, NaN);
            else if (k < 0.3) p.resource.antiAlias = pick(undefined, false, true);
            else if (k < 0.4) p.resource.centersVersion = pick(undefined, 0, 1, 2);
            else if (k < 0.5) p.resource.format = r() < 0.2 ? undefined : { extraStreamsVersion: pick(undefined, null, 0, 1, 2) };
        }
        if (k > 0.9) p.workBufferModifier = r() < 0.5 ? null : { hash: pick(undefined, 0, 12345, 99) };
        if (k > 0.95 && !p.resource) p.resource = { numSplats: 5, centersVersion: 1, antiAlias: false };
        if (perturb && step === 9 && p.resource) p.resource.antiAlias = !p.resource.antiAlias;
        const subset = placements.filter(() => r() < 0.7);
        if (r() < 0.1) tracker.antiAliasChanged = false;
        log.push(tracker.hasChanges(subset), tracker.antiAliasChanged);
    }
    return log;
}
for (let s = 1; s <= 100; s++) compare(`placement tracker seed ${s}`, placementScenario(upstream, s), placementScenario(lane, s));

// ---- mutation check -----------------------------------------------------------------------------------------

compare('perturbed octree node', octreeNodeScenario(upstream, 3), octreeNodeScenario(lane, 3, true), { expectDiff: true });
compare('perturbed interval data', intervalScenario(upstream, 3), intervalScenario(lane, 3, true), { expectDiff: true });
compare('perturbed bin weights', binWeightsScenario(upstream, 3), binWeightsScenario(lane, 3, true), { expectDiff: true });
compare('perturbed lod colors', lodColorsScenario(upstream), lodColorsScenario(lane, true), { expectDiff: true });
compare('perturbed lod tree', [1, 2, 3, 4, 5, 6].map(s => lodTreeScenario(upstream, s)),
    [1, 2, 3, 4, 5, 6].map(s => lodTreeScenario(lane, s, true)), { expectDiff: true });
compare('perturbed placement tracker', placementScenario(upstream, 4), placementScenario(lane, 4, true), { expectDiff: true });

if (failures) {
    console.log(`gsplat leaves: ${failures} FAILED`);
    process.exit(1);
}
console.log(`gsplat leaves: upstream and lane agree (${total} entries)`);
