// Differential test: upstream scene/geometry/* vs the lane build. Every procedural geometry over an
// option grid, plus calculateNormals/calculateTangents on random meshes; every element compared with
// Object.is, along with array kinds, lengths and which fields are undefined.
//
//   node test/lanes/scene/geometry.differential.mjs [<built geometry module>]
// Classes missing from the build are reported as skipped.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Vec2 } from '../../../upstream/engine/src/core/math/vec2.js';
import { Vec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import * as up from './upstream-geometry.mjs';

const lane = await import(pathToFileURL(resolve(process.argv[2] ?? '.tmp/lane-scene/geometry.mjs')).href);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const FIELDS = ['positions', 'normals', 'colors', 'uvs', 'uvs1', 'blendIndices', 'blendWeights', 'tangents', 'indices'];
let elements = 0;
function sameArray(a, b, where) {
    if (a === undefined || b === undefined) {
        assert.equal(a, b, `${where}: undefined vs defined`);
        return;
    }
    assert.equal(Object.getPrototypeOf(a), Object.getPrototypeOf(b), `${where}: array kind`);
    assert.equal(a.length, b.length, `${where}: length`);
    for (let i = 0; i < a.length; i++) {
        if (!Object.is(a[i], b[i])) assert.fail(`${where}[${i}]: upstream ${a[i]} lane ${b[i]}`);
    }
    elements += a.length;
}

// Option grids per class (undefined = constructed with no argument).
const grids = {
    BoxGeometry: [undefined, {}, { halfExtents: new Vec3(1, 2, 3), widthSegments: 3, lengthSegments: 2, heightSegments: 4, yOffset: 0.25 },
        { halfExtents: new Vec3(0.1, 0.7, 0.3), widthSegments: 5, calculateTangents: true }],
    PlaneGeometry: [undefined, { halfExtents: new Vec2(2, 3), widthSegments: 4, lengthSegments: 3, calculateTangents: true }],
    CircleGeometry: [undefined, { radius: 2, sectors: 7, rings: 3, ringExponent: 1.5, calculateTangents: true }, { sectors: 3, rings: 1 }],
    SphereGeometry: [undefined, { radius: 1.5, latitudeBands: 7, longitudeBands: 9, calculateTangents: true }, { latitudeBands: 2, longitudeBands: 3 }],
    DomeGeometry: [undefined, { latitudeBands: 5, longitudeBands: 11 }],
    TorusGeometry: [undefined, { tubeRadius: 0.1, ringRadius: 0.7, sectorAngle: 270, segments: 13, sides: 5, calculateTangents: true }],
    RoundedBoxGeometry: [undefined, { halfExtents: new Vec3(1, 0.5, 2), radius: 0.2, radiusSegments: 3, widthSegments: 2, lengthSegments: 3, heightSegments: 2, yOffset: 0.5 },
        { radius: 0, radiusSegments: 1, calculateTangents: true }],
    ConeGeometry: [undefined, { baseRadius: 1, peakRadius: 0.25, height: 2, heightSegments: 3, capSegments: 7, calculateTangents: true }, { peakRadius: 0, capSegments: 3 }],
    CylinderGeometry: [undefined, { radius: 0.75, height: 3, heightSegments: 4, capSegments: 9, calculateTangents: true }],
    CapsuleGeometry: [undefined, { radius: 0.4, height: 2.5, heightSegments: 3, sides: 11, calculateTangents: true }, { radius: 0.5, height: 1, sides: 4 }]
};

let configs = 0;
const skipped = [];
for (const [name, grid] of Object.entries(grids)) {
    if (!lane[name]) { skipped.push(name); continue; }
    assert.ok(new lane[name]() instanceof lane.Geometry, `${name} extends Geometry`);
    for (const opts of grid) {
        const a = opts === undefined ? new up[name]() : new up[name](opts);
        const b = opts === undefined ? new lane[name]() : new lane[name](opts);
        for (const f of FIELDS) sameArray(a[f], b[f], `${name}(${JSON.stringify(opts)}).${f}`);
        configs++;
    }
}

// calculateNormals / calculateTangents on random meshes, plain and typed inputs, with degenerate triangles.
const random = rng(1234);
for (let m = 0; m < 200; m++) {
    const vertexCount = 3 + Math.floor(random() * 60);
    const triangleCount = 1 + Math.floor(random() * 80);
    const positions = [], uvs = [], indices = [];
    for (let i = 0; i < vertexCount * 3; i++) positions.push(m % 7 === 0 ? Math.floor(random() * 3) : (random() - 0.5) * 10);
    for (let i = 0; i < vertexCount * 2; i++) uvs.push(m % 5 === 0 ? 0.5 : random());
    for (let i = 0; i < triangleCount * 3; i++) indices.push(Math.floor(random() * vertexCount));
    const typed = m % 2 === 1;
    const P = typed ? new Float32Array(positions) : positions;
    const U = typed ? new Float32Array(uvs) : uvs;
    const I = typed ? new Uint16Array(indices) : indices;
    const na = up.calculateNormals(P, I), nb = lane.calculateNormals(P, I);
    sameArray(na, nb, `calculateNormals#${m}`);
    sameArray(up.calculateTangents(P, na, U, I), lane.calculateTangents(P, nb, U, I), `calculateTangents#${m}`);
    configs++;

    const ga = new up.Geometry(), gb = new lane.Geometry();
    for (const g of [ga, gb]) { g.positions = P; g.uvs = U; g.indices = I; g.calculateNormals(); g.calculateTangents(); }
    for (const f of FIELDS) sameArray(ga[f], gb[f], `Geometry#${m}.${f}`);
}

console.log(JSON.stringify({ configs, elements, skipped }));
