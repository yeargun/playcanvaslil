// Unified splat sort: upstream UnifiedSortWorker vs the lane's UnifiedSplatSorter behind its message
// shell, same thread, same messages (the shell's flattening is included). Median ms per sort over
// alternating runs, both sides warmed first. Four placements over two resources, a quarter of the
// splats culled into intervals.
//
// PLAYCANVASLIL_LANE_NEXT_KERNEL=<built kernel> node benchmarks/lanes/next/unified-sort.bench.mjs [splats...]
import { GSplatSortBinWeights } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-sort-bin-weights.js';
import { UnifiedSortWorker as UpstreamWorker } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-unified-sort-worker.js';
import { UnifiedSortWorker as LaneWorker } from '../../../test/lanes/next/unified-sort-worker-shell.mjs';

globalThis.GSplatSortBinWeights = GSplatSortBinWeights;
const sizes = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [100_000, 1_000_000, 3_000_000];
const ROUNDS = 21;
const WARMUP = 10;
const MODES = [['binned', false, false], ['log depth', false, true], ['radial', true, false]];

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];

function port(Worker) {
    let listener;
    let result;
    Worker({ addEventListener: (_t, fn) => { listener = fn; }, postMessage: (m) => { result = m; } });
    return (data) => { listener({ data }); return result; };
}

const rows = [];
for (const total of sizes) {
    const random = rng(total);
    const perResource = total >> 1;
    const resources = [1, 2].map((id) => {
        const c = new Float32Array(perResource * 3);
        for (let i = 0; i < c.length; i++) c[i] = (random() - 0.5) * 50;
        return { id, c };
    });
    // four placements: two whole, two keeping three quarters in 64 intervals
    const placements = [0, 1, 0, 1].map((r, p) => {
        const intervals = [];
        if (p >= 2) {
            const step = perResource / 64;
            for (let k = 0; k < 64; k++) intervals.push(Math.floor(k * step), Math.floor(k * step + step * 0.75));
        }
        return { r, intervals };
    });
    let pixel = 0;
    const pixelOffsets = placements.map(({ intervals }) => {
        if (!intervals.length) { const o = [pixel]; pixel += perResource; return o; }
        const o = [];
        for (let k = 0; k < intervals.length; k += 2) { o.push(pixel); pixel += intervals[k + 1] - intervals[k]; }
        return o;
    });
    const layout = { command: 'intervals', ids: placements.map(p => resources[p.r].id), pixelOffsets, intervals: placements.map(p => p.intervals), totalActiveSplats: pixel, version: 1 };

    const sides = [port(UpstreamWorker), port(LaneWorker)];
    for (const send of sides) {
        for (const { id, c } of resources) send({ command: 'addCenters', id, centers: c.slice().buffer });
        send(structuredClone(layout));
    }
    const sortMsg = (k, radial, logDepth) => {
        const r2 = rng(k * 7 + 1);
        const d = [r2() - 0.5, r2() - 0.5, r2() - 0.5];
        const l = Math.hypot(...d);
        return {
            command: 'sort', radialSorting: radial, logDepthKeys: logDepth, nearClip: 0.1, order: new Uint32Array(pixel).buffer,
            sortParams: placements.map((_, p) => ({
                transformedDirection: { x: d[0] / l, y: d[1] / l, z: d[2] / l },
                transformedPosition: { x: r2() * 80 - 40, y: r2() * 80 - 40, z: r2() * 80 - 40 },
                offset: p * 3 - 4, scale: 1 + p * 0.25, aabbMin: [-25, -25, -25], aabbMax: [25, 25, 25]
            }))
        };
    };
    for (const [mode, radial, logDepth] of MODES) {
        const time = (side, k) => {
            const msg = sortMsg(k, radial, logDepth);
            const t = performance.now();
            sides[side](msg);
            return performance.now() - t;
        };
        for (let k = 0; k < WARMUP; k++) { time(0, k); time(1, k); }
        const ms = [[], []];
        for (let r = 0; r < ROUNDS; r++) {
            const first = r & 1;
            ms[first].push(time(first, WARMUP + r));
            ms[1 - first].push(time(1 - first, WARMUP + r));
        }
        const u = median(ms[0]);
        const o = median(ms[1]);
        rows.push({ splats: pixel, mode, upstreamMs: +u.toFixed(3), lilMs: +o.toFixed(3), ratio: +(o / u).toFixed(3) });
    }
}
console.table(rows);
console.log(JSON.stringify({ bench: 'unified-sort', node: process.version, rounds: ROUNDS, rows }));
