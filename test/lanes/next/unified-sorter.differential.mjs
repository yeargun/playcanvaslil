// Differential test: upstream UnifiedSortWorker (scene/gsplat-unified/gsplat-unified-sort-worker.js)
// vs the lane's UnifiedSplatSorter behind its message shell. Every sort must give the same order
// buffer (bit-for-bit), count and version, and the same overflow warnings.
//
// PLAYCANVASLIL_LANE_NEXT_KERNEL=<built unified-splat-sorter.mjs> node test/lanes/next/unified-sorter.differential.mjs
import assert from 'node:assert/strict';
import { GSplatSortBinWeights } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-sort-bin-weights.js';
import { UnifiedSortWorker as UpstreamWorker } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-unified-sort-worker.js';
import { UnifiedSortWorker as LaneWorker } from './unified-sort-worker-shell.mjs';

globalThis.GSplatSortBinWeights = GSplatSortBinWeights;

const warnings = [];
console.warn = (msg) => warnings.push(msg);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function port(Worker) {
    let listener = null;
    let result = null;
    Worker({ addEventListener: (_t, fn) => { listener = fn; }, postMessage: (m) => { result = m; } });
    return (data) => { result = null; listener({ data }); return result; };
}

function centersFor(random, n, kind) {
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
        if (kind === 0) {
            c[i * 3] = (random() - 0.5) * 20; c[i * 3 + 1] = (random() - 0.5) * 20; c[i * 3 + 2] = (random() - 0.5) * 20;
        } else if (kind === 1) {
            // dense clusters plus a far outlier shell
            const k = Math.floor(random() * 4);
            c[i * 3] = k * 7 + random(); c[i * 3 + 1] = random() * 0.5; c[i * 3 + 2] = -k * 3 + random();
            if (random() < 0.01) { c[i * 3] *= 400; c[i * 3 + 2] *= 400; }
        } else {
            // a thin slab, so several splats share keys
            c[i * 3] = random() * 10; c[i * 3 + 1] = random() * 10; c[i * 3 + 2] = 5 + random() * 1e-4;
        }
    }
    return c;
}

function bounds(c, pad) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < c.length; i += 3) {
        for (let a = 0; a < 3; a++) {
            if (Number.isFinite(c[i + a])) { min[a] = Math.min(min[a], c[i + a]); max[a] = Math.max(max[a], c[i + a]); }
        }
    }
    // pad < 0 shrinks the bound, so some splats fall outside it (the overflow path)
    return { min: min.map(v => v - pad), max: max.map(v => v + pad) };
}

function intervalsFor(random, n) {
    if (random() < 0.4) return [];
    const out = [];
    let s = 0;
    while (s < n) {
        const start = s + Math.floor(random() * 50);
        const end = Math.min(n, start + 1 + Math.floor(random() * 400));
        if (start >= n) break;
        out.push(start, end);
        s = end + 1;
    }
    return out;
}

const unit = (random) => {
    const v = [random() - 0.5, random() - 0.5, random() - 0.5];
    const l = Math.hypot(...v);
    return { x: v[0] / l, y: v[1] / l, z: v[2] / l };
};

let sorts = 0;
let lostSorts = 0;
for (let seed = 1; seed <= 80; seed++) {
    const random = rng(seed);
    warnings.length = 0;
    const up = port(UpstreamWorker);
    const lane = port(LaneWorker);
    const send = (data) => [up(structuredClone(data)), lane(structuredClone(data))];

    const numResources = 1 + (seed % 3);
    const resources = [];
    for (let r = 0; r < numResources; r++) {
        const n = [1, 7, 256, 1000, 5000, 20000][(seed + r) % 6];
        const centers = centersFor(random, n, (seed + r) % 3);
        if (seed % 11 === 0 && n > 3) centers[3] = NaN;
        const id = 100 + r * 13;
        resources.push({ id, n, centers, bound: bounds(centers, seed % 7 === 0 ? -0.5 : 0) });
        send({ command: 'addCenters', id, centers: centers.slice().buffer });
    }
    if (seed % 5 === 0) {
        send({ command: 'addCenters', id: 999, centers: new Float32Array(9).buffer });
        send({ command: 'removeCenters', id: 999 });
    }

    // placements: each picks a resource, intervals and a pixel offset per interval
    const placements = [];
    let pixel = 0;
    let total = 0;
    for (let p = 0; p < 1 + (seed % 4); p++) {
        const res = resources[p % numResources];
        const intervals = intervalsFor(random, res.n);
        const offsets = [];
        if (intervals.length === 0) { offsets.push(pixel); pixel += res.n; total += res.n; } else {
            for (let k = 0; k < intervals.length; k += 2) {
                offsets.push(pixel);
                const cnt = intervals[k + 1] - intervals[k];
                pixel += cnt + Math.floor(random() * 3);
                total += cnt;
            }
        }
        placements.push({ res, intervals, offsets, scale: (random() < 0.2 ? -1 : 1) * (0.5 + random() * 2), offset: (random() - 0.5) * 30 });
    }
    send({ command: 'intervals', ids: placements.map(p => p.res.id), pixelOffsets: placements.map(p => p.offsets), intervals: placements.map(p => p.intervals), totalActiveSplats: total, version: seed });

    for (let frame = 0; frame < 6; frame++) {
        const mode = (seed + frame) % 3; // 0 binned, 1 log depth, 2 radial
        const dir = unit(random);
        const sortParams = placements.map(p => ({
            transformedDirection: dir,
            transformedPosition: { x: (random() - 0.5) * 40, y: (random() - 0.5) * 40, z: (random() - 0.5) * 40 },
            offset: p.offset,
            scale: p.scale,
            aabbMin: p.res.bound.min,
            aabbMax: p.res.bound.max
        }));
        const nearClip = [0.1, 0.01, 0, -1, 2][frame % 5];
        const msg = { command: 'sort', sortParams, radialSorting: mode === 2, logDepthKeys: mode === 1, nearClip, order: new Uint32Array(pixel + 4).buffer };
        const before = warnings.length;
        const [u, l] = send(msg);
        const upWarnings = warnings.slice(before, before + (warnings.length - before) / 2);
        assert.equal(l.count, u.count, `seed ${seed} frame ${frame}: count`);
        assert.equal(l.version, u.version, `seed ${seed} frame ${frame}: version`);
        assert.deepEqual(new Uint32Array(l.order), new Uint32Array(u.order), `seed ${seed} frame ${frame} mode ${mode}: order`);
        if (upWarnings.length) lostSorts++;
        sorts++;
    }
    // each worker warns at most once and both warn alike
    assert.equal(warnings.length % 2, 0, `seed ${seed}: warning count`);
    for (let i = 0; i < warnings.length; i += 2) assert.equal(warnings[i + 1], warnings[i], `seed ${seed}: warning text`);
}
console.log(`unified-sorter differential: ${sorts} sorts identical to upstream (${lostSorts} with overflow warnings)`);
