// GSplatData / GSplatCompressedData: upstream vs the lane's native classes, same thread, same inputs.
// Median ms over alternating runs after warm-up: calcMortonOrder, reorder (by that order), calcAabb, getCenters,
// shBands on uncompressed data; decompress and getCenters on compressed data.
//
// node benchmarks/lanes/next/gsplat-data.bench.mjs [--build <lane build .mjs>] [splats...]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { GSplatData as UpData } from '../../../upstream/engine/src/scene/gsplat/gsplat-data.js';
import { GSplatCompressedData as UpCompressed } from '../../../upstream/engine/src/scene/gsplat/gsplat-compressed-data.js';
import { BoundingBox as UpBox } from '../../../upstream/engine/src/core/shape/bounding-box.js';

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? argv[bi + 1] : 'test-output/lane-next.mjs';
const sizes = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--build').map(Number);
if (!sizes.length) sizes.push(100_000, 1_000_000);
const lane = await import(pathToFileURL(resolve(build)).href);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    return s[s.length >> 1];
};

const NAMES = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', ...Array.from({ length: 45 }, (_, i) => `f_rest_${i}`),
    'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3'];

function plyColumns(n, seed) {
    const random = rng(seed);
    return NAMES.map((name) => {
        const a = new Float32Array(n);
        for (let i = 0; i < n; i++) a[i] = name.startsWith('scale') ? -4 + random() * 2 : (random() - 0.5) * 100;
        return a;
    });
}

const makeData = (Cls, cols, n) => new Cls([{ name: 'vertex', count: n, properties: NAMES.map((name, k) => ({ type: 'float', name, storage: cols[k].slice(), byteSize: 4 })) }]);

function compressed(Cls, n, seed) {
    const random = rng(seed);
    const d = new Cls();
    const chunks = Math.ceil(n / 256);
    d.numSplats = n;
    d.comments = [];
    d.chunkData = new Float32Array(chunks * 18).map(() => random() * 10);
    d.vertexData = new Uint32Array(n * 4).map(() => Math.floor(random() * 4294967296));
    d.shData0 = new Uint8Array(n * 16).map(() => random() * 256);
    d.shData1 = d.shData0.slice();
    d.shData2 = d.shData0.slice();
    d.shBands = 3;
    return d;
}

const ROUNDS = 9;
function measure(label, n, setupUp, setupLane, run) {
    const t = { up: [], lane: [] };
    for (let k = 0; k < ROUNDS + 2; k++) {
        for (const side of k & 1 ? ['lane', 'up'] : ['up', 'lane']) {
            const arg = side === 'up' ? setupUp() : setupLane();
            const s = performance.now();
            run(arg);
            const ms = performance.now() - s;
            if (k >= 2) t[side].push(ms);
        }
    }
    const u = median(t.up), l = median(t.lane);
    console.log(`${label.padEnd(22)} ${String(n).padStart(9)}  upstream ${u.toFixed(2).padStart(8)} ms  lane ${l.toFixed(2).padStart(8)} ms  ratio ${(l / u).toFixed(3)}`);
}

for (const n of sizes) {
    const cols = plyColumns(n, n);
    const upData = makeData(UpData, cols, n);
    const laneData = makeData(lane.GSplatData, cols, n);
    measure('calcMortonOrder', n, () => upData, () => laneData, d => d.calcMortonOrder());
    const order = upData.calcMortonOrder();
    measure('reorder', n, () => makeData(UpData, cols, n), () => makeData(lane.GSplatData, cols, n), d => d.reorder(order));
    measure('reorderData', n, () => makeData(UpData, cols, n), () => makeData(lane.GSplatData, cols, n), d => d.reorderData());
    measure('calcAabb', n, () => [upData, new UpBox()], () => [laneData, new lane.BoundingBox()], ([d, b]) => d.calcAabb(b));
    measure('getCenters', n, () => upData, () => laneData, d => d.getCenters());
    measure('shBands x1000', n, () => upData, () => laneData, (d) => { for (let i = 0; i < 1000; i++) d.shBands; });
    const upC = compressed(UpCompressed, n, 3);
    const laneC = compressed(lane.GSplatCompressedData, n, 3);
    measure('compressed decompress', n, () => upC, () => laneC, d => d.decompress());
    measure('compressed getCenters', n, () => upC, () => laneC, d => d.getCenters());
}
