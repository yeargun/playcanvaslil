// Differential test of the worker edge: upstream `SortWorker` (scene/gsplat/gsplat-sort-worker.js) vs
// the lane's compiled worker entry (src/next/gsplat/sort-worker.lil through sort-worker-shell.mjs).
// Both get the message sequences GSplatSorter sends (init with and without chunks, camera updates,
// the order buffer coming back, mapping on and off, repeated cameras), and every reply must match:
// same messages, same order bytes, same count. A last check runs both in real worker_threads
// workers through the `(${SortWorker.toString()})(parentPort)` source GSplatSorter builds.
//
// PLAYCANVASLIL_LANE_NEXT_WORKER=<built sort-worker.js> node test/lanes/next/sort-worker.differential.mjs
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { once } from 'node:events';
import { SortWorker as UpstreamWorker } from '../../../upstream/engine/src/scene/gsplat/gsplat-sort-worker.js';
import { SortWorker as LaneWorker } from './sort-worker-shell.mjs';

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// A synchronous in-thread port: send() returns the replies one message produced.
function port(workerFn) {
    let listener = null;
    let replies = [];
    workerFn({
        addEventListener: (_type, fn) => { listener = fn; },
        postMessage: (msg) => { replies.push(msg); }
    });
    return {
        send(data, wrap) {
            replies = [];
            listener(wrap ? { data } : data);
            return replies;
        }
    };
}

function scene(random, n, kind) {
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) c[i] = kind === 1 ? (random() < 0.02 ? 500 : 3) * (random() - 0.5) : (random() - 0.5) * 30;
    if (kind === 2) for (let i = 2; i < n * 3; i += 3) c[i] = 4;
    if (kind === 3 && n > 2) { c[1] = NaN; c[3] = Infinity; c[n * 3 - 1] = -Infinity; }
    return c;
}

function chunkBounds(centers) {
    const n = centers.length / 3;
    const out = new Float32Array(Math.ceil(n / 256) * 6);
    for (let k = 0; k < out.length / 6; k++) {
        const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (let i = k * 256; i < Math.min(n, k * 256 + 256); i++) {
            for (let a = 0; a < 3; a++) {
                b[a] = Math.min(b[a], centers[i * 3 + a]);
                b[a + 3] = Math.max(b[a + 3], centers[i * 3 + a]);
            }
        }
        out.set(b, k * 6);
    }
    return out;
}

function camera(random) {
    const d = [random() - 0.5, random() - 0.5, random() - 0.5];
    const l = Math.hypot(...d);
    return {
        cameraPosition: { x: (random() - 0.5) * 80, y: (random() - 0.5) * 80, z: (random() - 0.5) * 80 },
        cameraDirection: { x: d[0] / l, y: d[1] / l, z: d[2] / l }
    };
}

// The GSplatSorter-style message script for one seed; each entry builds fresh buffers per side.
function script(seed) {
    const random = rng(seed);
    const n = [1, 2, 7, 255, 256, 257, 3000, 20000][seed % 8];
    const kind = seed % 4;
    const centers = scene(random, n, kind);
    const chunks = seed % 2 === 0 && kind !== 3 ? chunkBounds(centers) : null;
    const steps = [];
    steps.push(() => ({ order: Uint32Array.from({ length: n }, (_, i) => i).buffer, centers: centers.slice().buffer, chunks: chunks?.slice().buffer }));
    let cam = camera(random);
    for (let s = 0; s < 14; s++) {
        const r = random();
        if (r < 0.35) cam = camera(random);
        if (r < 0.55) {
            const c = cam;
            steps.push(() => ({ cameraPosition: { ...c.cameraPosition }, cameraDirection: { ...c.cameraDirection } }));
        } else if (r < 0.8) {
            steps.push(() => ({ order: new ArrayBuffer(n * 4) }));
        } else if (r < 0.9) {
            const mapping = Uint32Array.from({ length: Math.max(1, n >> 1) }, () => Math.floor(random() * n));
            const mapped = new Float32Array(mapping.length * 3);
            for (let i = 0; i < mapping.length; i++) mapped.set(centers.subarray(mapping[i] * 3, mapping[i] * 3 + 3), i * 3);
            steps.push(() => ({ centers: mapped.slice().buffer, mapping: mapping.slice().buffer }));
        } else {
            steps.push(() => ({ centers: centers.slice().buffer, mapping: null }));
        }
    }
    return steps;
}

function same(a, b, where) {
    assert.equal(a.length, b.length, `${where}: reply count`);
    for (let i = 0; i < a.length; i++) {
        assert.deepEqual(Object.keys(a[i]).sort(), Object.keys(b[i]).sort(), `${where}: reply keys`);
        assert.equal(a[i].count, b[i].count, `${where}: count`);
        assert.deepEqual(new Uint32Array(a[i].order), new Uint32Array(b[i].order), `${where}: order`);
        assert.equal(typeof b[i].sortTime, 'number', `${where}: sortTime`);
    }
}

let messages = 0;
let replies = 0;
for (let seed = 1; seed <= 64; seed++) {
    const up = port(UpstreamWorker);
    const lane = port(LaneWorker);
    const wrap = seed % 2 === 1;
    script(seed).forEach((step, k) => {
        const a = up.send(step(), wrap);
        const b = lane.send(step(), wrap);
        same(a, b, `seed ${seed} step ${k}`);
        messages++;
        replies += a.length;
    });
}
console.log(`sort-worker differential: ${messages} messages, ${replies} sorted replies identical to upstream`);

// Real workers, through the source GSplatSorter builds in Node. Every step below produces one reply:
// init, then a new camera with the previous order buffer handed back each time.
async function realRun(workerFn, n, centers, cams) {
    const w = new Worker(`(${workerFn.toString()})(require("node:worker_threads").parentPort)`, { eval: true });
    const out = [];
    let order = Uint32Array.from({ length: n }, (_, i) => i).buffer;
    w.postMessage({ order, centers: centers.slice().buffer });
    for (const cam of cams) {
        w.postMessage(cam);
        const [reply] = await once(w, 'message');
        out.push({ ...reply, order: reply.order.slice(0) });
        w.postMessage({ order: reply.order }, [reply.order]);
    }
    await w.terminate();
    return out;
}
const random = rng(99);
const n = 50000;
const centers = scene(random, n, 0);
const cams = Array.from({ length: 8 }, () => camera(random));
const ra = await realRun(UpstreamWorker, n, centers, cams);
const rb = await realRun(LaneWorker, n, centers, cams);
same(ra, rb, 'worker_threads');
console.log(`sort-worker differential: ${ra.length} sorts of ${n} splats in real worker_threads workers identical`);
