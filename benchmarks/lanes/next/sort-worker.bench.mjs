// Whole worker message path: upstream `SortWorker` vs the lane's compiled worker entry, on an
// in-thread port (no structured clone, so the sort and the edge are what is timed). Each sample is one
// camera message plus the order buffer coming back, as GSplatSorter does per frame. Median of
// alternating runs after warm-up.
//
// PLAYCANVASLIL_LANE_NEXT_WORKER=<built sort-worker.js> node benchmarks/lanes/next/sort-worker.bench.mjs [splats...]
import { SortWorker as UpstreamWorker } from '../../../upstream/engine/src/scene/gsplat/gsplat-sort-worker.js';
import { SortWorker as LaneWorker } from '../../../test/lanes/next/sort-worker-shell.mjs';

const sizes = process.argv.slice(2).map(Number);
if (!sizes.length) sizes.push(100000, 1000000, 3000000);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function setup(workerFn, n, centers) {
    let listener = null;
    let reply = null;
    workerFn({ addEventListener: (_t, fn) => { listener = fn; }, postMessage: (m) => { reply = m; } });
    listener({ data: { order: new ArrayBuffer(n * 4), centers: centers.slice().buffer } });
    let k = 0;
    return () => {
        k++;
        const a = k * 0.37;
        listener({ data: { cameraPosition: { x: Math.cos(a) * 40, y: 3, z: Math.sin(a) * 40 }, cameraDirection: { x: -Math.cos(a), y: 0, z: -Math.sin(a) } } });
        const order = reply.order;
        reply = null;
        listener({ data: { order } });
    };
}

const median = (xs) => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
for (const n of sizes) {
    const random = rng(n);
    const centers = new Float32Array(n * 3);
    for (let i = 0; i < centers.length; i++) centers[i] = (random() - 0.5) * 50;
    const up = setup(UpstreamWorker, n, centers);
    const lane = setup(LaneWorker, n, centers);
    for (let i = 0; i < 8; i++) { up(); lane(); }
    const tu = [], tl = [];
    const runs = n >= 3000000 ? 11 : 21;
    for (let i = 0; i < runs; i++) {
        let t = performance.now(); up(); tu.push(performance.now() - t);
        t = performance.now(); lane(); tl.push(performance.now() - t);
    }
    const mu = median(tu), ml = median(tl);
    console.log(`${String(n).padStart(9)} splats: upstream ${mu.toFixed(3)} ms, lane ${ml.toFixed(3)} ms, ratio ${(ml / mu).toFixed(3)}`);
}
