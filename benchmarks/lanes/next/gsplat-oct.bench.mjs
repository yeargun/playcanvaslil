// Hot paths of the gsplat octree slice, upstream vs lane: building a GSplatOctree from a large flat manifest,
// a frame of request submission + flush, a GSplatWorldState rebuild, SOG iterator reads and SOG decompress.
// Same inputs, both warmed; median milliseconds over alternating runs.
//
// node benchmarks/lanes/next/gsplat-oct.bench.mjs [test-output/slice-gsplat-oct.mjs]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { GSplatOctree } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-octree.js';
import { GSplatWorldState } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-world-state.js';
import { GSplatSogData } from '../../../upstream/engine/src/scene/gsplat/gsplat-sog-data.js';
import { BlockAllocator } from '../../../upstream/engine/src/core/block-allocator.js';
import { Vec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import { Quat } from '../../../upstream/engine/src/core/math/quat.js';
import { Vec4 } from '../../../upstream/engine/src/core/math/vec4.js';

const lane = await import(pathToFileURL(resolve(process.argv[2] ?? 'test-output/slice-gsplat-oct.mjs')).href);
const upstream = { GSplatOctree, GSplatWorldState, GSplatSogData, BlockAllocator, Vec3, Quat, Vec4 };

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// ~4k leaves, 3 LOD levels, 64 files
function manifest() {
    const r = rng(7);
    const lodLevels = 3;
    const node = (depth) => {
        const bound = { min: [r(), r(), r()], max: [1 + r(), 1 + r(), 1 + r()] };
        if (depth === 0) return { bound, lods: Array.from({ length: lodLevels }, (_, l) => ({ file: Math.floor(r() * 64), offset: 0, count: 100 >> l })) };
        return { bound, children: Array.from({ length: 4 }, () => node(depth - 1)) };
    };
    return { lodLevels, tree: node(6), filenames: Array.from({ length: 64 }, (_, i) => `f${i}.sog`) };
}
const MANIFEST = manifest();
const loader = { load() {}, dequeue() { return 0; }, unload() {}, getResource() { return undefined; } };

function octreeBuild(m) {
    return () => new m.GSplatOctree('/a/lod-meta.json', structuredClone(MANIFEST));
}

function octreeRequests(m) {
    const octree = new m.GSplatOctree('/a/lod-meta.json', structuredClone(MANIFEST));
    octree.assetLoader = loader;
    const r = rng(3);
    const requesters = Array.from({ length: 8 }, (_, i) => ({ i }));
    const maps = requesters.map(() => new Map(Array.from({ length: 32 }, () => [Math.floor(r() * 64), r()])));
    return () => {
        for (let i = 0; i < requesters.length; i++) octree.submitRequests(requesters[i], maps[i]);
        octree.flushRequests();
        octree.updateCooldownTick(1);
    };
}

function worldState(m) {
    const r = rng(5);
    const splats = Array.from({ length: 2000 }, (_, i) => ({
        allocId: i + 1, activeSplats: 100 + Math.floor(r() * 1000), parentPlacementId: i % 50, numBoundsEntries: 4,
        boundsBaseIndex: -1, intervals: [], intervalAllocIds: [], setLayout() {}, destroy() {}
    }));
    let version = 0;
    return () => {
        const allocator = new m.BlockAllocator(0, 1.2);
        const map = new Map();
        new m.GSplatWorldState({ maxTextureSize: 1 << 20 }, version++, splats, allocator, map);
        for (let i = 0; i < 200; i++) splats[i].activeSplats++;
        new m.GSplatWorldState({ maxTextureSize: 1 << 20 }, version++, splats, allocator, map);
    };
}

const SOG_COUNT = 100000;
function sogTextures() {
    const r = rng(11);
    const tex = () => {
        const bytes = new Uint8Array(SOG_COUNT * 4);
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(r() * 256);
        return bytes;
    };
    const out = { means_l: tex(), means_u: tex(), quats: tex(), scales: tex(), sh0: tex() };
    for (let i = 3; i < out.quats.length; i += 4) out.quats[i] = 252 + (i & 3);
    return out;
}
const SOG = sogTextures();
const cb = Array.from({ length: 256 }, (_, i) => (i - 128) / 32);
const SOG_META = { version: 2, means: { mins: [-1, -1, -1], maxs: [1, 1, 1] }, scales: { codebook: cb }, sh0: { codebook: cb } };

function makeSog(m, readable) {
    const data = new m.GSplatSogData();
    data.meta = structuredClone(SOG_META);
    data.numSplats = SOG_COUNT;
    data.shBands = 0;
    for (const [k, bytes] of Object.entries(SOG)) {
        data[k] = readable ?
            { _levels: [null], width: 1000, height: 100, device: { isNull: false }, read: () => Promise.resolve(bytes.slice()) } :
            { _levels: [bytes], width: 1000, height: 100 };
    }
    return data;
}

function sogIter(m) {
    const data = makeSog(m, false);
    const p = new m.Vec3(), q = new m.Quat(), s = new m.Vec3(), c = new m.Vec4();
    const iter = data.createIter(p, q, s, c);
    return () => {
        for (let i = 0; i < SOG_COUNT; i++) iter.read(i);
    };
}

// Two SOG files loaded, as in any scene with more than one splat asset: upstream's per-iterator closure is no longer
// context-specialised by V8 once a second one exists.
function sogIterTwo(m) {
    const p = new m.Vec3(), q = new m.Quat(), s = new m.Vec3(), c = new m.Vec4();
    const a = makeSog(m, false).createIter(p, q, s, c), b = makeSog(m, false).createIter(p, q, s, c);
    return () => {
        for (let i = 0; i < SOG_COUNT; i += 2) { a.read(i); b.read(i + 1); }
    };
}

function sogDecompress(m) {
    return () => makeSog(m, true).decompress();
}

const median = (xs) => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
async function bench(name, make, runs = 30) {
    const fu = make(upstream), fl = make(lane);
    for (let i = 0; i < 5; i++) { await fu(); await fl(); }
    const tu = [], tl = [];
    for (let i = 0; i < runs; i++) {
        let t = performance.now(); await fu(); tu.push(performance.now() - t);
        t = performance.now(); await fl(); tl.push(performance.now() - t);
    }
    const mu = median(tu), ml = median(tl), nu = Math.min(...tu), nl = Math.min(...tl);
    console.log(`${name.padEnd(28)} upstream ${mu.toFixed(3)} ms   lane ${ml.toFixed(3)} ms   lane/upstream ${(ml / mu).toFixed(2)}   (min ${(nl / nu).toFixed(2)})`);
}

await bench('octree build (5461 nodes)', octreeBuild);
await bench('octree submit+flush', octreeRequests, 200);
await bench('world state 2000 splats', worldState);
await bench('sog iterator 100k reads', sogIter);
await bench('sog iterator, 2 files', sogIterTwo);
await bench('sog decompress 100k', sogDecompress);
