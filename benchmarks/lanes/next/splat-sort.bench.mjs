// Splat sort: upstream SortWorker body vs the lane's SplatSorter, same thread, same inputs.
// Median ms per sort over alternating runs; both sides warmed first.
//
// node benchmarks/lanes/next/splat-sort.bench.mjs <built splat-sorter.mjs> [splats...]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { SortWorker } from '../../../upstream/engine/src/scene/gsplat/gsplat-sort-worker.js';

const modulePath = process.argv[2] ?? '.tmp/lane-next/splat-sorter.mjs';
const sizes = process.argv.length > 3 ? process.argv.slice(3).map(Number) : [100_000, 1_000_000, 3_000_000];
const { SplatSorter } = await import(pathToFileURL(resolve(modulePath)).href);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function median(xs) {
    const s = [...xs].sort((a, b) => a - b);
    return s[s.length >> 1];
}

const ROUNDS = 15;
const rows = [];
for (const n of sizes) {
    const random = rng(n);
    const centers = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) centers[i] = (random() - 0.5) * 50;
    const cams = Array.from({ length: ROUNDS * 2 + 4 }, () => {
        const d = [random() - 0.5, random() - 0.5, random() - 0.5];
        const l = Math.hypot(...d);
        return { p: { x: random() * 80 - 40, y: random() * 80 - 40, z: random() * 80 - 40 }, d: { x: d[0] / l, y: d[1] / l, z: d[2] / l } };
    });

    let listener;
    let last;
    const port = { addEventListener: (_t, fn) => { listener = fn; }, postMessage: (m) => { last = m; } };
    SortWorker(port);
    listener({ data: { centers: centers.slice().buffer } });
    const ours = new SplatSorter();
    ours.setCenters(centers.slice(), new Float32Array(0));

    const upOrder = [new Uint32Array(n), new Uint32Array(n)];
    const ourOrder = new Uint32Array(n);
    const runUp = (k) => {
        const order = upOrder[k & 1];
        const t = performance.now();
        listener({ data: { order: order.buffer, cameraPosition: cams[k].p, cameraDirection: cams[k].d } });
        return performance.now() - t;
    };
    const runOurs = (k) => {
        const c = cams[k];
        const t = performance.now();
        ours.sort(ourOrder, c.p.x, c.p.y, c.p.z, c.d.x, c.d.y, c.d.z);
        return performance.now() - t;
    };
    for (let k = 0; k < 4; k++) { runUp(k); runOurs(k); }
    const up = [];
    const lil = [];
    for (let r = 0; r < ROUNDS; r++) {
        const k = 4 + r * 2;
        if (r & 1) { lil.push(runOurs(k)); up.push(runUp(k)); } else { up.push(runUp(k)); lil.push(runOurs(k)); }
    }
    void last;
    const u = median(up);
    const o = median(lil);
    rows.push({ splats: n, upstreamMs: +u.toFixed(3), lilMs: +o.toFixed(3), ratio: +(o / u).toFixed(3) });
}
console.table(rows);
console.log(JSON.stringify({ bench: 'splat-sort', node: process.version, rounds: ROUNDS, rows }));
