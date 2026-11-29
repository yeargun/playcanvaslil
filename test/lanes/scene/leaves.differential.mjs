// Differential test: upstream light-mask, ClipPlanes, MeshInstanceSorter and LineWriter vs the lane test build
// (scripts/lanes/scene/test-entry.mjs). Seeded random inputs go through both sides; every float is compared with
// Object.is, every sort order element by element.
//
//   node test/lanes/scene/leaves.differential.mjs [<lane test module>] [iterations]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Plane as UpPlane } from '../../../upstream/engine/src/core/shape/plane.js';
import { Vec3 as UpVec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import { lightMaskToShaderDefs, shaderDefsToLightMask } from '../../../upstream/engine/src/scene/light-mask.js';
import { ClipPlanes } from '../../../upstream/engine/src/scene/clip-planes.js';
import { MeshInstanceSorter } from '../../../upstream/engine/src/scene/renderer/mesh-instance-sorter.js';
import { LineWriter } from '../../../upstream/engine/src/scene/immediate/line-writer.js';

const lane = await import(pathToFileURL(resolve(process.argv[2] ?? '.tmp/lanes/scene-test.mjs')).href);
const ITER = Number(process.argv[3] ?? 2000);
const up = { Plane: UpPlane, Vec3: UpVec3, lightMaskToShaderDefs, shaderDefsToLightMask, ClipPlanes,
    MeshInstanceSorter, LineWriter };

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
let floats = 0;
function same(a, b, where) {
    assert.equal(a.length, b.length, `${where}: length`);
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) assert.fail(`${where}[${i}]: upstream ${a[i]} lane ${b[i]}`);
    floats += a.length;
}
const counts = {};
const tick = (k) => { counts[k] = (counts[k] ?? 0) + 1; };

// light-mask: every 32-bit pattern class (random ints, all small masks)
{
    const r = rng(1);
    const inputs = [...Array(1024).keys()];
    for (let i = 0; i < ITER; i++) inputs.push((r() * 2 ** 32) | 0);
    for (const m of inputs) {
        assert.equal(lane.lightMaskToShaderDefs(m), up.lightMaskToShaderDefs(m), `lightMaskToShaderDefs(${m})`);
        assert.equal(lane.shaderDefsToLightMask(m), up.shaderDefsToLightMask(m), `shaderDefsToLightMask(${m})`);
        tick('light-mask');
    }
}

// ClipPlanes: random set/copy sequences, including aliasing (setting from its own assigned/returned arrays)
{
    const r = rng(2);
    const f = () => (r() - 0.5) * 200;
    const planeData = (lib, d) => new lib.Plane(new lib.Vec3(d[0], d[1], d[2]), d[3]);
    const read = (cp) => {
        const out = [cp.assigned.length, cp.returned.length, cp.intersection ? 1 : 0];
        for (const p of cp.assigned) out.push(p.normal.x, p.normal.y, p.normal.z, p.distance);
        for (const p of cp.returned) out.push(p.normal.x, p.normal.y, p.normal.z, p.distance);
        cp.updateUniforms();
        out.push(...cp.planesData.subarray(0, cp.assigned.length * 4), ...cp.paramsData);
        return out;
    };
    for (let i = 0; i < ITER / 4; i++) {
        const sides = [up, lane].map((lib) => ({ lib, cps: [new lib.ClipPlanes(), new lib.ClipPlanes()] }));
        const steps = [];
        for (let s = 0; s < 12; s++) {
            const kind = Math.floor(r() * 5);
            const n = Math.floor(r() * 11);
            steps.push({ kind, n, a: Math.floor(r() * 2), b: Math.floor(r() * 2), max: Math.floor(r() * 10),
                inter: r() < 0.5, data: Array.from({ length: n }, () => [f(), f(), f(), f()]), perm: r() });
        }
        for (const side of sides) {
            side.out = [];
            for (const st of steps) {
                const cp = side.cps[st.a];
                if (st.kind === 0) cp.set(st.data.map((d) => planeData(side.lib, d)));
                else if (st.kind === 1) cp.set(st.data.map((d) => planeData(side.lib, d)), st.max);
                else if (st.kind === 2) cp.set(st.perm < 0.5 ? cp.returned.slice().reverse() : cp.assigned.slice());
                else if (st.kind === 3) { side.cps[st.b].intersection = st.inter; cp.copy(side.cps[st.b]); }
                else cp.copy(null);
                side.out.push(...read(side.cps[0]), ...read(side.cps[1]));
            }
        }
        same(sides[0].out, sides[1].out, `ClipPlanes program ${i}`);
        tick('clip-planes');
    }
}

// MeshInstanceSorter: random mesh ids / sort keys (many ties, full 32-bit range), sizes across growth boundaries
{
    const r = rng(3);
    const sorters = [new up.MeshInstanceSorter(), new lane.MeshInstanceSorter()];
    for (let i = 0; i < ITER / 4; i++) {
        const count = [0, 1, 2, 3, 63, 64, 65, 200, 1000, 5000][Math.floor(r() * 10)];
        const spread = [4, 256, 2 ** 32][Math.floor(r() * 3)];
        const items = Array.from({ length: count }, (_, k) => ({ k, mesh: { id: Math.floor(r() * spread) | 0 },
            _sortKeyForward: Math.floor(r() * spread) | 0 }));
        const orders = sorters.map((s) => { const a = items.slice(); s.sortMaterialMesh(a); return a.map((x) => x.k); });
        same(orders[0], orders[1], `sortMaterialMesh(${count}, spread ${spread})`);
        tick('mesh-instance-sorter');
    }
}

// LineWriter: random segment/vertex/color/cursor sequences into typed arrays
{
    const r = rng(4);
    for (let i = 0; i < ITER / 4; i++) {
        const n = 2 + Math.floor(r() * 64);
        const ops = [];
        let cursor = 0;
        while (cursor < n) {
            const kind = r();
            const vals = Array.from({ length: 7 }, () => (r() - 0.5) * 1e3);
            if (kind < 0.2) ops.push({ c: { r: r(), g: r(), b: r(), a: r() } });
            else if (kind < 0.6 && cursor + 2 <= n) { ops.push({ seg: vals }); cursor += 2; }
            else { ops.push({ v: vals }); cursor += 1; }
        }
        const outs = [up, lane].map((lib) => {
            const w = new lib.LineWriter();
            const pos = new Float32Array(n * 3 + 6), col = new Float32Array(n * 4 + 8);
            w.reset(pos, col, 1, n, { r: 0.25, g: 0.5, b: 0.75, a: 1 });
            const trace = [];
            for (const op of ops) {
                if (op.c) w.setColor(op.c);
                else if (op.seg) w.segment(...op.seg.slice(0, 6));
                else w.vertex(...op.v);
                trace.push(w.cursor, w.end, w.filled ? 1 : 0);
            }
            return [...trace, ...pos, ...col, w.positions === pos ? 1 : 0, w.colors === col ? 1 : 0];
        });
        same(outs[0], outs[1], `LineWriter program ${i}`);
        tick('line-writer');
    }
}

console.log(`leaves differential: ${JSON.stringify(counts)}, ${floats} values bit-exact`);
