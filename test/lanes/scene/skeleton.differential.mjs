// Differential test: upstream Skeleton + Animation vs the lane test build. Seeded random node graphs and keyframe
// animations (duplicate and unknown node names, single-key nodes, unsorted-free monotonic times) are played with
// random addTime deltas (negative included), looping toggles, currentTime/animation sets, blends between two
// skeletons and updateGraph; after every step the target nodes' local transforms are compared with Object.is.
//
//   node test/lanes/scene/skeleton.differential.mjs [<lane test module>] [programs] [steps]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { GraphNode } from '../../../upstream/engine/src/scene/graph-node.js';
import { Vec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import { Quat } from '../../../upstream/engine/src/core/math/quat.js';
import { Animation, AnimationKey, AnimationNode } from '../../../upstream/engine/src/scene/animation/animation.js';
import { Skeleton } from '../../../upstream/engine/src/scene/animation/skeleton.js';

const lane = await import(pathToFileURL(resolve(process.argv[2] ?? '.tmp/lanes/scene-test.mjs')).href);
const up = { GraphNode, Vec3, Quat, Animation, AnimationKey, AnimationNode, Skeleton };
const PROGRAMS = Number(process.argv[3] ?? 300);
const STEPS = Number(process.argv[4] ?? 60);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// a description both sides build from: graph (parent index + name per node) and animations
function describe(r) {
    const nodeCount = 1 + Math.floor(r() * 12);
    const names = Array.from({ length: nodeCount }, (_, i) => `n${r() < 0.15 && i > 0 ? Math.floor(r() * i) : i}`);
    const parents = names.map((_, i) => (i === 0 ? -1 : Math.floor(r() * i)));
    const anims = Array.from({ length: 2 }, () => {
        const duration = 0.25 + r() * 3;
        const nodes = Array.from({ length: Math.floor(r() * (nodeCount + 2)) }, () => {
            const name = r() < 0.1 ? 'missing' : names[Math.floor(r() * nodeCount)];
            const keyCount = 1 + Math.floor(r() * 6);
            const times = Array.from({ length: keyCount }, () => r() * duration).sort((a, b) => a - b);
            if (keyCount > 1) { times[0] = 0; times[keyCount - 1] = duration; }
            const keys = times.map((t) => ({ t, p: [r() * 10 - 5, r() * 10 - 5, r() * 10 - 5],
                q: [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5], s: [r() * 3, r() * 3, r() * 3] }));
            return { name, keys };
        });
        return { duration, nodes };
    });
    return { names, parents, anims };
}

function graph(lib, d) {
    const nodes = d.names.map((n) => new lib.GraphNode(n));
    d.parents.forEach((p, i) => { if (p >= 0) nodes[p].addChild(nodes[i]); });
    return nodes;
}

function build(lib, d) {
    const nodes = graph(lib, d);
    const anims = d.anims.map((a) => {
        const anim = new lib.Animation();
        anim.duration = a.duration;
        for (const n of a.nodes) {
            const node = new lib.AnimationNode();
            node._name = n.name;
            for (const k of n.keys) {
                node._keys.push(new lib.AnimationKey(k.t, new lib.Vec3(...k.p), new lib.Quat(...k.q).normalize(), new lib.Vec3(...k.s)));
            }
            anim.addNode(node);
        }
        return anim;
    });
    const skels = [new lib.Skeleton(nodes[0]), new lib.Skeleton(nodes[0]), new lib.Skeleton(nodes[0])];
    // the skeletons drive a second copy of the graph
    const target = graph(lib, d)[0];
    return { nodes, anims, skels, target };
}

let floats = 0;
function read(s) {
    const out = [];
    const walk = (n) => {
        const p = n.getLocalPosition(), q = n.getLocalRotation(), sc = n.getLocalScale();
        out.push(p.x, p.y, p.z, q.x, q.y, q.z, q.w, sc.x, sc.y, sc.z);
        n.children.forEach(walk);
    };
    walk(s.target);
    for (const k of s.skels) out.push(k.currentTime, k.numNodes, k.looping ? 1 : 0);
    return out;
}

for (let p = 0; p < PROGRAMS; p++) {
    const r = rng(1000 + p);
    const d = describe(r);
    const ops = Array.from({ length: STEPS }, () => ({ kind: Math.floor(r() * 10), s: Math.floor(r() * 3),
        a: Math.floor(r() * 2), x: (r() - 0.3) * 1.5, alpha: r(), flag: r() < 0.5 }));
    const outs = [up, lane].map((lib) => {
        const s = build(lib, d);
        s.skels.forEach((k, i) => { k.setGraph(s.target); k.animation = s.anims[i % 2]; });
        const trace = [];
        for (const op of ops) {
            const k = s.skels[op.s];
            if (op.kind < 5) k.addTime(op.x);
            else if (op.kind === 5) k.looping = op.flag;
            else if (op.kind === 6) k.currentTime = Math.abs(op.x);
            else if (op.kind === 7) k.animation = s.anims[op.a];
            else if (op.kind === 8) s.skels[2].blend(s.skels[0], s.skels[1], op.alpha);
            else k.setGraph(op.flag ? s.target : null);
            k.updateGraph();
            trace.push(...read(s));
        }
        return trace;
    });
    assert.equal(outs[0].length, outs[1].length, `program ${p}: length`);
    for (let i = 0; i < outs[0].length; i++) {
        if (!Object.is(outs[0][i], outs[1][i])) { if (process.env.DBG) console.log(JSON.stringify(d), JSON.stringify(ops.slice(0, 2)), outs[0].slice(0, 40).join(" "), "\n", outs[1].slice(0, 40).join(" ")); assert.fail(`program ${p}[${i}]: upstream ${outs[0][i]} lane ${outs[1][i]}`); }
    }
    floats += outs[0].length;
}
console.log(`skeleton differential: ${PROGRAMS} programs x ${STEPS} steps, ${floats} values bit-exact`);
