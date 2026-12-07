// Hot paths of the unified gsplat slice, upstream vs lane: the frustum culler's bounds and transform uploads over
// many octree placements (each side's own GSplatInfo writing the bounding spheres), the interval compaction's
// CPU side (interval metadata of a large world state, uploaded every frame), and GSplatInfo interval and
// sub-draw rebuilds. Same inputs on a fake device whose uploads cost nothing, both warmed; median milliseconds
// over alternating runs.
//
// node benchmarks/lanes/next/gsplat-u.bench.mjs [test-output/slice-gsplat-u.mjs]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { GSplatFrustumCuller } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-frustum-culler.js';
import { GSplatIntervalCompaction } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-interval-compaction.js';
import { GSplatHybridRendererScratch } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-hybrid-renderer-scratch.js';
import { GSplatInfo } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-info.js';
import { GSplatPlacement } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-placement.js';
import { GSplatOctreeNode } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-octree-node.js';
import { GraphNode } from '../../../upstream/engine/src/scene/graph-node.js';
import { BoundingBox } from '../../../upstream/engine/src/core/shape/bounding-box.js';
import { Vec2 } from '../../../upstream/engine/src/core/math/vec2.js';
import { Vec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import { ScopeSpace } from '../../../upstream/engine/src/platform/graphics/scope-space.js';

const lane = await import(pathToFileURL(resolve(process.argv[2] ?? 'test-output/slice-gsplat-u.mjs')).href);
const upstream = { GSplatFrustumCuller, GSplatIntervalCompaction, GSplatHybridRendererScratch, GSplatInfo, GSplatPlacement,
    GSplatOctreeNode, GraphNode, BoundingBox, Vec2, Vec3 };

function rng(seed) {
    return () => {
        seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

function device() {
    const impl = () => ({ allocate() {}, write() {}, destroy() {}, loseContext() {} });
    return {
        isWebGPU: true, supportsCompute: true, buffers: new Set(), shaders: [], textures: [], capsDefines: new Map(),
        limits: {}, _vram: { sb: 0, tex: 0, texShadow: 0, texAsset: 0, texLightmap: 0 }, scope: new ScopeSpace('bench'),
        maxTextureSize: 4096,
        createBufferImpl: impl, createShaderImpl: impl, createBindGroupFormatImpl: impl, createComputeImpl: impl,
        createTextureImpl: () => ({ ...impl(), uploadImmediate() {}, propertyChanged() {} }),
        onDestroyShader() {}, onTextureDestroyed() {}, on() {}, off() {}, computeDispatch() {}
    };
}

// `count` octree placements of `nodes` nodes each, as the world state groups them for the culler.
function octreeGroups(m, count, nodes) {
    const r = rng(3);
    const dev = device();
    const groups = [];
    let base = 0;
    for (let i = 0; i < count; i++) {
        const octreeNodes = Array.from({ length: nodes }, () => {
            const min = [r() * 100, r() * 10, r() * 100];
            return new m.GSplatOctreeNode([], { min, max: min.map(v => v + 1 + r() * 5) });
        });
        const resource = { numSplats: 100000, aabb: new m.BoundingBox(new m.Vec3(), new m.Vec3(50, 5, 50)) };
        const node = new m.GraphNode();
        node.setLocalPosition(r() * 100, 0, r() * 100);
        node.setLocalEulerAngles(0, r() * 360, 0);
        const placement = new m.GSplatPlacement(resource, node);
        octreeNodes.forEach((_, n) => placement.intervals.set(n, new m.Vec2(n * 100, n * 100 + 99)));
        const info = new m.GSplatInfo(dev, resource, placement, octreeNodes, octreeNodes.map((_, n) => ({ allocId: n })));
        groups.push({ splat: info, boundsBaseIndex: base, numBoundsEntries: nodes, placement });
        base += nodes;
    }
    return { dev, groups };
}

function cullerUpload(m) {
    const { dev, groups } = octreeGroups(m, 200, 128);
    const culler = new m.GSplatFrustumCuller(dev);
    return () => {
        culler.updateBoundsData(groups);
        culler.updateTransformsData(groups);
    };
}

function cullerTransforms(m) {
    const { dev, groups } = octreeGroups(m, 4000, 1);
    const culler = new m.GSplatFrustumCuller(dev);
    return () => {
        for (let i = 0; i < 10; i++) culler.updateTransformsData(groups);
    };
}

function compactionUpload(m) {
    const dev = device();
    const compaction = new m.GSplatIntervalCompaction(dev, new m.GSplatHybridRendererScratch(dev));
    const r = rng(7);
    const splats = [];
    let total = 0;
    let bounds = 0;
    let offset = 0;
    for (let i = 0; i < 300; i++) {
        const intervals = [];
        const offsets = [];
        const nodeIndices = [];
        let cursor = 0;
        for (let j = 0; j < 100; j++) {
            const start = cursor + Math.floor(r() * 10);
            const end = start + 1 + Math.floor(r() * 400);
            intervals.push(start, end);
            offsets.push(offset);
            nodeIndices.push(j);
            offset += end - start;
            cursor = end;
        }
        splats.push({ intervals, intervalOffsets: offsets, intervalNodeIndices: nodeIndices, activeSplats: 0, boundsBaseIndex: bounds });
        total += 100;
        bounds += 100;
    }
    let version = 0;
    return () => {
        compaction.uploadIntervals({ version: version++, splats, totalIntervals: total });
    };
}

function infoRebuild(m) {
    const { groups } = octreeGroups(m, 50, 256);
    const offsets = Array.from({ length: 256 }, (_, i) => i * 157);
    return () => {
        for (const { splat, placement } of groups) {
            splat.updateIntervals(placement.intervals);
            splat.setLayout(offsets);
            splat.ensureSubDrawTexture(2048);
        }
    };
}

const median = (xs) => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
function bench(name, make, runs = 60) {
    const fu = make(upstream), fl = make(lane);
    for (let i = 0; i < 10; i++) { fu(); fl(); }
    const tu = [], tl = [];
    for (let i = 0; i < runs; i++) {
        let t = performance.now(); fu(); tu.push(performance.now() - t);
        t = performance.now(); fl(); tl.push(performance.now() - t);
    }
    const mu = median(tu), ml = median(tl);
    console.log(`${name.padEnd(36)} upstream ${mu.toFixed(3)} ms   lane ${ml.toFixed(3)} ms   lane/upstream ${(ml / mu).toFixed(2)}`);
}

bench('culler bounds+transforms 200x128', cullerUpload);
bench('culler transforms 4000 groups x10', cullerTransforms);
bench('compaction upload 30k intervals', compactionUpload);
bench('info intervals+sub-draws 50x256', infoRebuild);
