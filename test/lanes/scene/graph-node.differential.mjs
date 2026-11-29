// Differential test: upstream scene/graph-node.js vs the lane build. Seeded random programs build forests and
// run every mutating GraphNode method (hierarchy edits, local/world setters, translate/rotate/lookAt,
// scale compensation, enable toggles, clone/copy, destroy); after each program step both sides are read in full
// (world/local matrices, normal matrix, position/rotation/scale/euler getters, right/up/forward, dirty flags,
// _aabbVer, graph depth, enabled state, path) and every float is compared with Object.is. Hierarchy events are
// logged per node and compared as sequences. Exceptions must match (message included).
//
//   node test/lanes/scene/graph-node.differential.mjs [<lane module>] [programs] [steps]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as upMath from './upstream-core.mjs';

const lane = await import(pathToFileURL(resolve(process.argv[2] ?? '.tmp/lane-scene/lane.mjs')).href);
const PROGRAMS = Number(process.argv[3] ?? 300);
const STEPS = Number(process.argv[4] ?? 120);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const EVENTS = ['insert', 'inserthierarchy', 'remove', 'removehierarchy', 'childinsert', 'childremove', 'destroy'];

// One side of the program: a node table and an event log, over one implementation.
function side(lib) {
    const nodes = [];
    const log = [];
    const make = (name) => {
        const n = new lib.GraphNode(name);
        const id = nodes.length;
        for (const e of EVENTS) n.on(e, (arg) => log.push(`${id}:${e}:${arg?.name ?? arg}`));
        nodes.push(n);
        return n;
    };
    return { lib, nodes, log, make };
}

let floats = 0;
function sameFloats(a, b, where) {
    assert.equal(a.length, b.length, `${where}: length`);
    for (let i = 0; i < a.length; i++) {
        if (!Object.is(a[i], b[i])) assert.fail(`${where}[${i}]: upstream ${a[i]} lane ${b[i]}`);
    }
    floats += a.length;
}
const v3 = (v) => [v.x, v.y, v.z];
const q4 = (q) => [q.x, q.y, q.z, q.w];

// Reads everything observable on node i; the order of reads matters (getters sync), so both sides use this one.
function snapshot(s, i) {
    const n = s.nodes[i];
    const flags = [n._dirtyLocal, n._dirtyWorld, n._dirtyNormal, n._frozen, n._enabled, n._enabledInHierarchy,
        n._aabbVer, n._graphDepth, n.enabled, n.path, n.parent ? s.nodes.indexOf(n.parent) : -1,
        n.children.map((c) => s.nodes.indexOf(c)).join(','), n.root === n, n.scaleCompensation, n.name];
    const f = [
        ...n.getLocalTransform().data, ...n.getWorldTransform().data, ...n.normalMatrix.data,
        ...v3(n.getPosition()), ...q4(n.getRotation()), ...v3(n.getScale()), ...v3(n.getEulerAngles()),
        ...v3(n.getLocalEulerAngles()), ...v3(n.right), ...v3(n.up), ...v3(n.forward), n.worldScaleSign,
        ...v3(n.localPosition), ...q4(n.localRotation), ...v3(n.localScale)
    ];
    return { flags, f, after: [n._dirtyLocal, n._dirtyWorld, n._dirtyNormal, n._aabbVer] };
}

function attempt(fn) {
    try { fn(); return null; } catch (e) { return `${e.constructor.name}: ${e.message}`; }
}

let steps = 0;
let errors = 0;
for (let p = 0; p < PROGRAMS; p++) {
    const sides = [side(upMath), side(lane)];
    const r = rng(1000 + p);
    const pick = (n) => Math.floor(r() * n);
    const num = () => (r() < 0.1 ? [0, 1, -1, 0.5][pick(4)] : (r() - 0.5) * 20);
    const angle = () => (r() < 0.1 ? [0, 90, 180, -90][pick(4)] : (r() - 0.5) * 720);
    // Root count, then random ops.
    for (const s of sides) for (let i = 0; i < 4; i++) s.make(`n${i}`);
    for (let step = 0; step < STEPS; step++) {
        const count = sides[0].nodes.length;
        const a = pick(count);
        const b = pick(count);
        const op = pick(24);
        const args = [num(), num(), num(), num()];
        const angles = [angle(), angle(), angle()];
        const idx = pick(4) - 1;
        const flag = r() < 0.5;
        const vecForm = r() < 0.5;
        const destroyIt = r() < 0.2;
        const outcomes = sides.map((s) => attempt(() => {
            const { lib, nodes } = s;
            const na = nodes[a];
            const nb = nodes[b];
            const V = (x, y, z) => new lib.Vec3(x, y, z);
            switch (op) {
                case 0: s.make(`n${count}`); break;
                case 1: if (na !== nb && !nb.isDescendantOf(na)) nb.addChild(na); break;
                case 2: if (na !== nb && !nb.isDescendantOf(na)) nb.insertChild(na, idx < 0 ? 0 : Math.min(idx, nb.children.length)); break;
                case 3: if (na !== nb && !nb.isDescendantOf(na)) na.reparent(nb, idx); break;
                case 4: na.remove(); break;
                case 5: if (na !== nb && !nb.isDescendantOf(na)) nb.addChildAndSaveTransform(na); break;
                case 6: vecForm ? na.setLocalPosition(V(args[0], args[1], args[2])) : na.setLocalPosition(args[0], args[1], args[2]); break;
                case 7: {
                    const q = new lib.Quat().setFromEulerAngles(angles[0], angles[1], angles[2]);
                    vecForm ? na.setLocalRotation(q) : na.setLocalRotation(q.x, q.y, q.z, q.w);
                    break;
                }
                case 8: vecForm ? na.setLocalScale(V(args[0], args[1], args[2])) : na.setLocalScale(args[0], args[1], args[2]); break;
                case 9: na.setLocalEulerAngles(angles[0], angles[1], angles[2]); break;
                case 10: vecForm ? na.setPosition(V(args[0], args[1], args[2])) : na.setPosition(args[0], args[1], args[2]); break;
                case 11: na.setRotation(new lib.Quat().setFromEulerAngles(angles[0], angles[1], angles[2])); break;
                case 12: vecForm ? na.setEulerAngles(V(angles[0], angles[1], angles[2])) : na.setEulerAngles(angles[0], angles[1], angles[2]); break;
                case 13: vecForm ? na.translate(V(args[0], args[1], args[2])) : na.translate(args[0], args[1], args[2]); break;
                case 14: na.translateLocal(args[0], args[1], args[2]); break;
                case 15: na.rotate(angles[0], angles[1], angles[2]); break;
                case 16: na.rotateLocal(angles[0], angles[1], angles[2]); break;
                case 17: vecForm ? na.lookAt(V(args[0], args[1], args[2])) : na.lookAt(args[0], args[1], args[2], 0, 1, 0); break;
                case 18: na.scaleCompensation = flag; na._dirtifyLocal(); break;
                case 19: na.enabled = flag; break;
                case 20: nodes[0].syncHierarchy(); nb.syncHierarchy(); break;
                case 21: na.setPositionAndRotation(V(args[0], args[1], args[2]), new lib.Quat().setFromEulerAngles(angles[0], angles[1], angles[2])); break;
                case 22: { const c = na.clone(); s.make('clone').copy(c); break; }
                case 23: if (destroyIt) { na.destroy(); } else { na._enabledInHierarchy = true; na.enabled = !flag; } break;
            }
        }));
        if (process.env.GN_TRACE) console.log(p, step, op, a, b, idx, flag, vecForm, outcomes[0]);
        assert.equal(outcomes[1], outcomes[0], `program ${p} step ${step} op ${op}: exception`);
        if (outcomes[0]) errors++;
        // Read every node on both sides, in the same order.
        const readNodes = step % 7 === 6 ? sides[0].nodes.map((_, i) => i) : [a, b];
        for (const i of readNodes) {
            const [u, l] = sides.map((s) => { try { return snapshot(s, i); } catch (e) { return { err: `${e.constructor.name}: ${e.message}` }; } });
            assert.equal(l.err, u.err, `program ${p} step ${step} node ${i}: exception while reading`);
            if (u.err) { errors++; continue; }
            assert.deepEqual(l.flags, u.flags, `program ${p} step ${step} node ${i}: state`);
            sameFloats(u.f, l.f, `program ${p} step ${step} node ${i}`);
            assert.deepEqual(l.after, u.after, `program ${p} step ${step} node ${i}: state after reads`);
        }
        assert.deepEqual(sides[1].log, sides[0].log, `program ${p} step ${step}: events`);
        steps++;
    }
}
// find / findOne / findByTag / findByPath / forEach on a fixed tree.
const out = new Map([[upMath, []], [lane, []]]);
for (const lib of [upMath, lane]) {
    const root = new lib.GraphNode('root');
    const names = ['a', 'b', 'c', 'a', 'd'];
    let parent = root;
    names.forEach((n, i) => {
        const c = new lib.GraphNode(n);
        c.tags.add(i % 2 ? 'odd' : 'even', 't');
        (i === 2 ? root : parent).addChild(c);
        parent = c;
    });
    const nm = (x) => (Array.isArray(x) ? x.map((y) => y.name + y.graphDepth) : x ? x.name + x.graphDepth : x);
    out.get(lib).push(nm(root.find('name', 'a')), nm(root.find((n) => n.name > 'b')), nm(root.findOne('name', 'd')),
        nm(root.findByName('c')), nm(root.findByName('zz')), nm(root.findByTag('odd')), nm(root.findByTag(['odd', 't'], 'even')),
        nm(root.findByPath('a/b')), nm(root.findByPath(['a', 'b', 'x'])), attempt(() => root.find('getName', 'a')));
    const seen = [];
    root.forEach(function (n) { seen.push(n.name + (this === lib ? '!' : '')); }, lib);
    out.get(lib).push(seen.join(''));
}
assert.deepEqual(out.get(lane), out.get(upMath), 'find family');

console.log(JSON.stringify({ programs: PROGRAMS, steps, floats, exceptions: errors, events: 'equal', find: 'equal' }));
