// Benchmark: upstream GSplatBudgetBalancer vs the lane's native one, one balance() per frame over
// large streamed octrees (upstream GSplatOctree / GSplatOctreeInstance, so node measuring is the
// same code on both sides), the camera moving each frame. Median of rounds, sides alternated.
//
// PLAYCANVASLIL_LANE_NEXT_BALANCER=<built budget-balancer.mjs> node --expose-gc benchmarks/lanes/next/budget-balancer.bench.mjs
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
        seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// A full leaf octree of the given depth; every leaf holds `levels` levels laid out in tree order.
function manifest(depth, levels, random) {
    const offsets = new Float64Array(levels);
    const region = (x, z, size, d) => {
        if (d === 0) {
            const lods = {};
            const finest = 500 + Math.floor(random() * 3000);
            for (let l = 0; l < levels; l++) {
                const count = Math.round(finest * 0.5 ** l);
                lods[l] = { file: l, offset: offsets[l], count };
                offsets[l] += count;
            }
            return { bound: { min: [x, 0, z], max: [x + size, size / 4, z + size] }, lods };
        }
        const h = size / 2;
        return { children: [region(x, z, h, d - 1), region(x + h, z, h, d - 1), region(x, z + h, h, d - 1), region(x + h, z + h, h, d - 1)] };
    };
    return { lodLevels: levels, filenames: Array.from({ length: levels }, (_, l) => `l${l}.sog`), tree: region(-500, -500, 1000, depth) };
}

function instance(octree) {
    const inst = Object.create(GSplatOctreeInstance.prototype);
    Object.assign(inst, {
        octree, rangeMin: 0, rangeMax: octree.lodLevels - 1,
        placement: { lodBaseDistance: 5, lodMultiplier: 2 },
        nodeInfos: octree.nodes.map(() => ({ worldDistanceSq: 0 })),
        _cameraPos: new Vec3(), _cameraFwd: new Vec3(1, 0, 0), _distanceScaleSq: 1, _penalty: 1,
        treeStamp: 0, treeRefined: null, treePosition: null, treeStep: 1, treeOffset: 0, treeCutStop: Infinity
    });
    return inst;
}

const cases = [
    { name: 'one scene, 4^6 leaves, 1M budget', depth: 6, scenes: 1, budget: 1e6, limit: false },
    { name: 'one scene, 4^7 leaves, 3M budget', depth: 7, scenes: 1, budget: 3e6, limit: false },
    { name: 'four scenes, 4^6 leaves, 2M limit', depth: 6, scenes: 4, budget: 2e6, limit: true }
];
const FRAMES = Number(process.env.FRAMES ?? 200);
const ROUNDS = Number(process.env.ROUNDS ?? 11);

for (const c of cases) {
    const random = rng(c.depth * 31 + c.scenes);
    const octrees = Array.from({ length: c.scenes }, () => new GSplatOctree('/b/lod-meta.json', manifest(c.depth, 6, random)));
    const sides = [['upstream', UpstreamBalancer], ['lane', LaneBalancer]].map(([name, Balancer]) => {
        const insts = octrees.map(instance);
        return { name, balancer: new Balancer(), insts, map: new Map(insts.map(i => [{}, i])), times: [] };
    });
    const frame = (side, f) => {
        const a = f * 0.15;
        for (const inst of side.insts) {
            inst._cameraPos.set(Math.cos(a) * 300, 20, Math.sin(a) * 300);
            inst._cameraFwd.set(-Math.cos(a), 0, -Math.sin(a));
        }
        side.balancer.balance(side.map, c.budget, c.limit);
    };
    for (const side of sides) for (let f = 0; f < FRAMES; f++) frame(side, f);
    for (let r = 0; r < ROUNDS; r++) {
        for (const side of (r & 1 ? [...sides].reverse() : sides)) {
            globalThis.gc?.();
            const t0 = performance.now();
            for (let f = 0; f < FRAMES; f++) frame(side, f);
            side.times.push((performance.now() - t0) / FRAMES);
        }
    }
    const median = t => [...t].sort((x, y) => x - y)[t.length >> 1];
    const [up, lane] = sides.map(s => median(s.times));
    const nodes = octrees.reduce((s, o) => s + o.nodes.length, 0);
    console.log(`${c.name} (${nodes} nodes): upstream ${up.toFixed(3)} ms, lane ${lane.toFixed(3)} ms per balance, ratio ${(lane / up).toFixed(3)}`);
}
