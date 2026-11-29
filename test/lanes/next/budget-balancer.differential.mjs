// Differential test: upstream GSplatBudgetBalancer (scene/gsplat-unified/gsplat-budget-balancer.js)
// vs the lane's native one. Random leaf manifests (nested, several files, LOD ranges, camera
// placements, budgets in both modes) go through upstream's GSplatOctree and GSplatOctreeInstance;
// each balancer cuts its own copy of the same instances, and every per-node position (bit-exact),
// refinement stamp and the cut's stop must be equal.
//
// PLAYCANVASLIL_LANE_NEXT_BALANCER=<built budget-balancer.mjs> node test/lanes/next/budget-balancer.differential.mjs
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Vec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import { GSplatBudgetBalancer as UpstreamBalancer } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-budget-balancer.js';
import { GSplatOctreeInstance } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-octree-instance.js';
import { GSplatOctree } from '../../../upstream/engine/src/scene/gsplat-unified/gsplat-octree.js';

const kernel = process.env.PLAYCANVASLIL_LANE_NEXT_BALANCER ?? resolve(import.meta.dirname, '../../../.tmp/lane-next/budget-balancer.mjs');
const { GSplatBudgetBalancer: LaneBalancer } = await import(pathToFileURL(kernel).href);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// A leaf manifest: an octree of nested regions whose leaves hold every level, files per level
// with ranges laid out in tree order (so inner nodes can take levels over), some levels empty
// and some leaves in a file of their own (so some unions are spread).
function makeManifest(random, levels) {
    const filenames = Array.from({ length: levels }, (_, l) => `l${l}.sog`);
    const offsets = new Float64Array(levels);
    const region = (x, y, z, size, depth) => {
        if (depth === 0 || random() < 0.15) {
            const lods = {};
            const finest = 50 + Math.floor(random() * 6000);
            for (let l = 0; l < levels; l++) {
                if (random() < 0.05) continue;
                const count = Math.max(1, Math.round(finest * 0.5 ** l * (0.7 + random() * 0.6)));
                if (random() < 0.05) {
                    lods[l] = { file: filenames.length, offset: 0, count };
                    filenames.push(`own${filenames.length}.sog`);
                } else {
                    lods[l] = { file: l, offset: offsets[l], count };
                    offsets[l] += count;
                }
            }
            return { bound: { min: [x, y, z], max: [x + size, y + size, z + size] }, lods };
        }
        const half = size / 2;
        const children = [];
        for (let i = 0; i < 8; i++) {
            if (random() < 0.35) continue;
            children.push(region(x + (i & 1) * half, y + (i >> 1 & 1) * half, z + (i >> 2 & 1) * half, half, depth - 1));
        }
        if (children.length === 0) return region(x, y, z, size, 0);
        return { children };
    };
    return { lodLevels: levels, filenames, tree: region(-50 + random() * 20, -10, -50, 100, 2 + Math.floor(random() * 3)) };
}

function makeInstance(octree, options, camera) {
    const inst = Object.create(GSplatOctreeInstance.prototype);
    Object.assign(inst, {
        octree,
        rangeMin: options.rangeMin,
        rangeMax: options.rangeMax,
        placement: { lodBaseDistance: options.base, lodMultiplier: options.multiplier },
        nodeInfos: octree.nodes.map(() => ({ worldDistanceSq: 0 })),
        _cameraPos: new Vec3(camera[0], camera[1], camera[2]),
        _cameraFwd: new Vec3(camera[3], camera[4], camera[5]).normalize(),
        _distanceScaleSq: options.scaleSq,
        _penalty: options.penalty,
        treeStamp: 0,
        treeRefined: null,
        treePosition: null,
        treeStep: 1,
        treeOffset: 0,
        treeCutStop: Infinity
    });
    return inst;
}

const bits = (f64) => new Uint32Array(f64.buffer, f64.byteOffset, f64.length * 2);

let cuts = 0;
let refinedTotal = 0;
for (let scene = 0; scene < 60; scene++) {
    const random = rng(scene * 7919 + 1);
    const count = 1 + Math.floor(random() * 3);
    const specs = [];
    for (let i = 0; i < count; i++) {
        const levels = 2 + Math.floor(random() * 5);
        const octree = new GSplatOctree(`/s${scene}/${i}/lod-meta.json`, makeManifest(random, levels));
        const rangeMin = Math.floor(random() * levels);
        const rangeMax = rangeMin + Math.floor(random() * (levels - rangeMin));
        specs.push({ octree, options: {
            rangeMin, rangeMax,
            base: [0.5, 2, 5, 20, 80][Math.floor(random() * 5)],
            multiplier: [1.2, 2, 3, 10][Math.floor(random() * 4)],
            scaleSq: [1, 0.25, 4][Math.floor(random() * 3)],
            penalty: random() < 0.5 ? 0 : random() * 4
        } });
    }
    const upstream = new UpstreamBalancer();
    const lane = new LaneBalancer();
    const upInstances = specs.map(s => makeInstance(s.octree, s.options, [0, 0, 0, 1, 0, 0]));
    const laneInstances = specs.map(s => makeInstance(s.octree, s.options, [0, 0, 0, 1, 0, 0]));
    const upMap = new Map(upInstances.map(inst => [{}, inst]));
    const laneMap = new Map(laneInstances.map(inst => [{}, inst]));

    // a camera path, each frame with its own budget and mode, through the same balancer
    for (let frame = 0; frame < 12; frame++) {
        const camera = [random() * 200 - 100, random() * 40 - 20, random() * 200 - 100, random() - 0.5, random() - 0.5, random() - 0.5];
        const limit = random() < 0.5;
        const total = specs.reduce((sum, s) => sum + s.octree.nodeSplats.reduce((a, b) => a + b, 0), 0);
        const budget = [Infinity, 0, Math.round(total * random()), Math.round(total * random() * 0.1), 1e12][Math.floor(random() * 5)];
        for (const list of [upInstances, laneInstances]) {
            for (const inst of list) {
                inst._cameraPos.set(camera[0], camera[1], camera[2]);
                inst._cameraFwd.set(camera[3], camera[4], camera[5]).normalize();
            }
        }
        upstream.balance(upMap, budget, limit);
        lane.balance(laneMap, budget, limit);
        for (let i = 0; i < count; i++) {
            const a = upInstances[i];
            const b = laneInstances[i];
            const where = `scene ${scene} frame ${frame} instance ${i}`;
            assert.equal(b.treeStamp, a.treeStamp, `${where}: stamp`);
            assert.ok(Object.is(b.treeCutStop, a.treeCutStop), `${where}: stop ${b.treeCutStop} vs ${a.treeCutStop}`);
            assert.ok(Object.is(b.treeStep, a.treeStep) && Object.is(b.treeOffset, a.treeOffset), `${where}: axis`);
            assert.deepEqual(b.treeRefined, a.treeRefined, `${where}: refined`);
            assert.deepEqual(bits(b.treePosition), bits(a.treePosition), `${where}: positions`);
            for (let n = 0; n < a.treeRefined.length; n++) if (a.treeRefined[n] === a.treeStamp) refinedTotal++;
            cuts++;
        }
    }
}
console.log(`budget balancer: ${cuts} cuts identical (${refinedTotal} refinements)`);
