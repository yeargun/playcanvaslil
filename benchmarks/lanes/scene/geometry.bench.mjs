// Upstream vs lane: geometry-utils and procedural geometry construction.
// Each case runs alternately on both sides, in the same process, after warm-up; reports the median of rounds.
//   node benchmarks/lanes/scene/geometry.bench.mjs [<built geometry module>] [--rounds N]
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Vec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import * as up from '../../../test/lanes/scene/upstream-geometry.mjs';

const args = process.argv.slice(2);
const roundsAt = args.indexOf('--rounds');
const rounds = roundsAt >= 0 ? +args[roundsAt + 1] : 15;
const modulePath = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--rounds') ?? '.tmp/lane-scene/geometry.mjs';
const lane = await import(pathToFileURL(resolve(modulePath)).href);

// A 256x256 grid mesh (65,536 vertices, 130,050 triangles) with gently perturbed heights.
const N = 256;
const positions = new Float32Array(N * N * 3), uvs = new Float32Array(N * N * 2), idx = [];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = y * N + x;
    positions.set([x, Math.sin(x * 0.1) * Math.cos(y * 0.07), y], v * 3);
    uvs.set([x / (N - 1), y / (N - 1)], v * 2);
    if (x < N - 1 && y < N - 1) idx.push(v, v + N, v + 1, v + 1, v + N, v + N + 1);
}
const indices = new Uint32Array(idx);
const normals = up.calculateNormals(positions, indices);

const cases = {
    'calculateNormals 65k verts': (m) => m.calculateNormals(positions, indices),
    'calculateTangents 65k verts': (m) => m.calculateTangents(positions, normals, uvs, indices),
    'BoxGeometry 32 segments x50': (m) => {
        for (let i = 0; i < 50; i++) new m.BoxGeometry({ halfExtents: new Vec3(1, 2, 3), widthSegments: 32, lengthSegments: 32, heightSegments: 32 });
    },
    'SphereGeometry 64x64 x50': (m) => { for (let i = 0; i < 50; i++) new m.SphereGeometry({ latitudeBands: 64, longitudeBands: 64 }); },
    'CapsuleGeometry 40 sides x50': (m) => { for (let i = 0; i < 50; i++) new m.CapsuleGeometry({ sides: 40, heightSegments: 10 }); },
    'RoundedBoxGeometry x50': (m) => { for (let i = 0; i < 50; i++) new m.RoundedBoxGeometry({ radiusSegments: 8, widthSegments: 8, lengthSegments: 8, heightSegments: 8 }); }
};

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const time = (fn, m) => { const t = performance.now(); fn(m); return performance.now() - t; };
const rows = [];
for (const [name, fn] of Object.entries(cases)) {
    if (!name.startsWith('calculate') && !lane[name.split(' ')[0]]) continue;
    for (let i = 0; i < 3; i++) { fn(up); fn(lane); }
    const a = [], b = [];
    for (let r = 0; r < rounds; r++) {
        if (r % 2) { b.push(time(fn, lane)); a.push(time(fn, up)); } else { a.push(time(fn, up)); b.push(time(fn, lane)); }
    }
    const u = median(a), l = median(b);
    rows.push({ case: name, upstreamMs: +u.toFixed(3), laneMs: +l.toFixed(3), ratio: +(l / u).toFixed(3) });
}
console.table(rows);
console.log(JSON.stringify({ node: process.version, rounds, rows }));
