// Differential test: upstream SortWorker (scene/gsplat/gsplat-sort-worker.js) vs the
// lane's SplatSorter. Every sort must give the same order (bit-for-bit) and count.
//
// node test/lanes/next/splat-sorter.differential.mjs <built splat-sorter.mjs>
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { SortWorker } from '../../../upstream/engine/src/scene/gsplat/gsplat-sort-worker.js';

const modulePath = process.argv[2] ?? '.tmp/lane-next/splat-sorter.mjs';
const { SplatSorter } = await import(pathToFileURL(resolve(modulePath)).href);

// Small deterministic PRNG (mulberry32).
function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

export function makeUpstream() {
    let listener = null;
    let result = null;
    const port = {
        addEventListener: (_type, fn) => { listener = fn; },
        postMessage: (msg) => { result = msg; }
    };
    SortWorker(port);
    return {
        send(data) {
            result = null;
            listener({ data });
            return result;
        }
    };
}

function scene(random, n, kind) {
    const centers = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
        let x, y, z;
        if (kind === 0) {
            x = (random() - 0.5) * 20; y = (random() - 0.5) * 20; z = (random() - 0.5) * 20;
        } else if (kind === 1) {
            // clusters with a far outlier shell
            const c = Math.floor(random() * 4);
            x = c * 7 + random(); y = random() * 0.5; z = -c * 3 + random();
            if (random() < 0.01) { x *= 40; z *= 40; }
        } else {
            // flat: everything on one plane perpendicular to the view
            x = random() * 10; y = random() * 10; z = 5;
        }
        centers[i * 3] = x; centers[i * 3 + 1] = y; centers[i * 3 + 2] = z;
    }
    if (kind === 3 && n > 3) {
        centers[0] = NaN; centers[4] = Infinity; centers[8] = -Infinity;
    }
    return centers;
}

function chunkBounds(centers) {
    const n = centers.length / 3;
    const numChunks = Math.ceil(n / 256);
    const out = new Float32Array(numChunks * 6);
    for (let c = 0; c < numChunks; c++) {
        let mx = Infinity, my = Infinity, mz = Infinity, Mx = -Infinity, My = -Infinity, Mz = -Infinity;
        for (let i = c * 256; i < Math.min(n, (c + 1) * 256); i++) {
            const x = centers[i * 3], y = centers[i * 3 + 1], z = centers[i * 3 + 2];
            mx = Math.min(mx, x); my = Math.min(my, y); mz = Math.min(mz, z);
            Mx = Math.max(Mx, x); My = Math.max(My, y); Mz = Math.max(Mz, z);
        }
        out.set([mx, my, mz, Mx, My, Mz], c * 6);
    }
    return out;
}

function camera(random) {
    const p = { x: (random() - 0.5) * 60, y: (random() - 0.5) * 60, z: (random() - 0.5) * 60 };
    let dx = random() - 0.5, dy = random() - 0.5, dz = random() - 0.5;
    const l = Math.hypot(dx, dy, dz);
    return { p, d: { x: dx / l, y: dy / l, z: dz / l } };
}

let sorts = 0;
let skips = 0;
for (let seed = 1; seed <= 60; seed++) {
    const random = rng(seed);
    const n = [1, 2, 3, 255, 256, 257, 1000, 4096, 50000][seed % 9];
    const kind = seed % 4;
    const centers = scene(random, n, kind);
    const withChunks = seed % 2 === 0 && kind !== 3;
    const bounds = withChunks ? chunkBounds(centers) : null;
    const mapping = seed % 3 === 0 ? Uint32Array.from({ length: n }, (_, i) => (i * 7919) % n) : null;

    const up = makeUpstream();
    const ours = new SplatSorter();
    const initMsg = { centers: centers.slice().buffer };
    if (bounds) initMsg.chunks = bounds.slice().buffer;
    up.send(initMsg);
    ours.setCenters(centers.slice(), bounds ? bounds.slice() : new Float32Array(0));
    if (mapping) {
        up.send({ mapping: mapping.slice().buffer });
        ours.setMapping(mapping.slice());
    }

    for (let frame = 0; frame < 6; frame++) {
        const cam = frame === 3 ? null : camera(random);
        const { p, d } = cam ?? lastCam;
        const upOrder = new Uint32Array(n);
        const res = up.send({ order: upOrder.buffer, cameraPosition: p, cameraDirection: d });
        const ourOrder = new Uint32Array(n);
        const count = ours.sort(ourOrder, p.x, p.y, p.z, d.x, d.y, d.z);
        if (res === null) {
            assert.equal(count, -1, `seed ${seed} frame ${frame}: upstream skipped, ours sorted`);
            skips++;
        } else {
            assert.equal(count, res.count, `seed ${seed} frame ${frame}: count`);
            assert.deepEqual(ourOrder, new Uint32Array(res.order), `seed ${seed} frame ${frame}: order`);
            sorts++;
        }
        var lastCam = { p, d };
    }
}
console.log(`splat-sorter differential: ${sorts} sorts and ${skips} skipped sorts identical to upstream`);
