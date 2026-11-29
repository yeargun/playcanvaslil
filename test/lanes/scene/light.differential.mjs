// Differential test: upstream Light vs the lane test build (scripts/lanes/scene/test-entry.mjs). Seeded random
// sequences of setter writes and method calls go through both sides; after each step every observable field,
// getter and derived value (key, clustered flags and data, linear color, depth bias, bias uniforms, bounds) is
// compared, floats with Object.is.
//
//   node test/lanes/scene/light.differential.mjs [<lane test module>] [programs] [steps]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Light as UpLight } from '../../../upstream/engine/src/scene/light.js';
import { GraphNode as UpGraphNode } from '../../../upstream/engine/src/scene/graph-node.js';
import { Vec2 as UpVec2 } from '../../../upstream/engine/src/core/math/vec2.js';
import { Vec3 as UpVec3 } from '../../../upstream/engine/src/core/math/vec3.js';
import { Vec4 as UpVec4 } from '../../../upstream/engine/src/core/math/vec4.js';
import { BoundingBox as UpBoundingBox } from '../../../upstream/engine/src/core/shape/bounding-box.js';
import { BoundingSphere as UpBoundingSphere } from '../../../upstream/engine/src/core/shape/bounding-sphere.js';
import { Debug } from '../../../upstream/engine/src/core/debug.js';
import { NullGraphicsDevice } from '../../../upstream/engine/src/platform/graphics/null/null-graphics-device.js';

const lane = await import(pathToFileURL(resolve(process.argv[2] ?? '.tmp/lanes/scene-test.mjs')).href);
const PROGRAMS = Number(process.argv[3] ?? 300);
const STEPS = Number(process.argv[4] ?? 80);

const up = { Light: UpLight, GraphNode: UpGraphNode, Vec2: UpVec2, Vec3: UpVec3, Vec4: UpVec4,
    BoundingBox: UpBoundingBox, BoundingSphere: UpBoundingSphere };
const ln = { Light: lane.Light, GraphNode: lane.GraphNode, Vec2: lane.Vec2, Vec3: lane.Vec3, Vec4: lane.Vec4,
    BoundingBox: lane.BoundingBox, BoundingSphere: lane.BoundingSphere };

// the mask setter asserts on extra bits: count the calls on both sides
let asserts = 0;
Debug.assert = (cond) => { if (!cond) asserts++; };
// the lane's Light asserts through the native Debug the build exports
if (lane.Debug) lane.Debug.assert = Debug.assert;

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

let values = 0;
function eq(a, b, where) {
    if (typeof a === 'number' || typeof b === 'number') {
        if (!Object.is(a, b)) assert.fail(`${where}: upstream ${a} lane ${b}`);
    } else if (ArrayBuffer.isView(a) || Array.isArray(a)) {
        assert.equal(b?.length, a.length, `${where}: length`);
        for (let i = 0; i < a.length; i++) eq(a[i], b[i], `${where}[${i}]`);
        return;
    } else if (a === null || a === undefined || typeof a !== 'object') {
        assert.equal(b, a, where);
    } else {
        for (const k of ['x', 'y', 'z', 'w', 'r', 'g', 'b', 'a']) if (k in a) eq(a[k], b[k], `${where}.${k}`);
        return;
    }
    values++;
}

const devices = new Map();
function device(kind) {
    let d = devices.get(kind);
    if (!d) {
        d = new NullGraphicsDevice({});
        // vary the capabilities the shadow type fallbacks read
        d.textureFloatRenderable = (kind & 1) !== 0;
        d.textureFloatFilterable = (kind & 2) !== 0;
        d.textureHalfFloatRenderable = (kind & 4) !== 0;
        d.maxCubeMapSize = 2048;
        d.maxTextureSize = 4096;
        devices.set(kind, d);
    }
    return d;
}

const pick = (r, a) => a[Math.floor(r() * a.length)];
const num = (r) => pick(r, [0, 0, 1, -1, 0.5, 2, 30, 45, 46, 89, 0.25, 1e-3, -0.0005, 100, 1e5, r() * 90, r() * 4 - 2]);

// one operation: a function applied to (side classes, light, node), drawn once and run on both sides
function drawOp(r) {
    const n = num(r);
    const i = Math.floor(r() * 12) - 1;
    const b = r() < 0.5;
    const s = pick(r, ['r', 'g', 'b', 'a', 'rg', 'gb', 'ba', 'rgb', 'gbr', 'aaa', 'rrr', 'ggg', 'bbb', 'x', 'rgba']);
    const v = [r() * 4 - 2, r() * 4 - 2, r() * 4 - 2, r() * 4 - 2];
    const ops = [
        ['type', (C, l) => { l.type = pick(r, [0, 1, 2]); }],
        ['shape', (C, l) => { l.shape = Math.floor(n) & 3; }],
        ['shadowType', (C, l) => { l.shadowType = i; }],
        ['mask', (C, l) => { l.mask = i < 0 ? 0x81 : i & 7; }],
        ['castShadows', (C, l) => { l.castShadows = b; }],
        ['enabled', (C, l) => { l.enabled = b; }],
        ['intensity', (C, l) => { l.intensity = n; }],
        ['luminance', (C, l) => { l.luminance = n * 1000; }],
        ['usePhysicalUnits', (C, l) => { l.usePhysicalUnits = b; }],
        ['innerConeAngle', (C, l) => { l.innerConeAngle = n; }],
        ['outerConeAngle', (C, l) => { l.outerConeAngle = n; }],
        ['cookie', (C, l, node, shared) => { l.cookie = b ? shared.cookie : null; }],
        ['cookieFalloff', (C, l) => { l.cookieFalloff = b; }],
        ['cookieChannel', (C, l) => { l.cookieChannel = s; }],
        ['cookieTransform', (C, l) => { l.cookieTransform = b ? new C.Vec4(...v) : null; }],
        ['cookieOffset', (C, l) => { l.cookieOffset = b ? new C.Vec2(v[0], v[1]) : null; }],
        ['numCascades', (C, l) => { l.numCascades = 1 + (Math.abs(i) & 3); }],
        ['cascadeBlend', (C, l) => { l.cascadeBlend = b ? 0 : Math.abs(n); }],
        ['shadowBounds', (C, l) => {
            l.shadowBounds = b ? new C.BoundingBox(new C.Vec3(v[0], v[1], v[2]), new C.Vec3(1, 2, Math.abs(v[3]))) : null;
        }],
        ['shadowBoundsSame', (C, l) => { if (l.shadowBounds) l.shadowBounds = l.shadowBounds; }],
        ['normalOffsetBias', (C, l) => { l.normalOffsetBias = b ? 0 : n; }],
        ['shadowBias', (C, l) => { l.shadowBias = n; }],
        ['shadowResolution', (C, l) => { l.shadowResolution = pick(r, [256, 512, 1024, 2048, 4096, 8192]); }],
        ['vsmBlurSize', (C, l) => { l.vsmBlurSize = Math.abs(i) + 1; }],
        ['falloffMode', (C, l) => { l.falloffMode = b ? 1 : 0; }],
        ['affectSpecularity', (C, l) => { l.affectSpecularity = b; }],
        ['setColor1', (C, l) => { l.setColor({ r: Math.abs(v[0]), g: Math.abs(v[1]), b: Math.abs(v[2]) }); }],
        ['setColor3', (C, l) => { l.setColor(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])); }],
        ['shadowIntensity', (C, l) => { l.shadowIntensity = Math.abs(n) % 1.5; }],
        ['softShadow', (C, l) => {
            l.shadowSamples = Math.abs(i); l.shadowBlockerSamples = Math.abs(i) + 1; l.penumbraSize = n; l.penumbraFalloff = n / 2;
        }],
        ['shadowUpdateMode', (C, l) => { l.shadowUpdateMode = Math.abs(i) % 3; }],
        ['shadowUpdateOverrides', (C, l) => { l.shadowUpdateOverrides = b ? [0, 1, 2, 0] : null; }],
        ['shadowMap', (C, l) => { l.shadowMap = b ? { cached: r() < 0.5, destroy() {} } : null; }],
        ['onDeviceRestored', (C, l) => { l.onDeviceRestored(); }],
        ['beginFrame', (C, l) => { l.beginFrame(); }],
        ['attenuationEnd', (C, l) => { l.attenuationEnd = Math.abs(n) + 0.5; }],
        ['vsmBias', (C, l) => { l.vsmBias = n; }],
        ['node', (C, l, node) => { node.setLocalEulerAngles(v[0] * 90, v[1] * 90, v[2] * 90); node.setLocalPosition(v[1], v[2], v[3]); }]
    ];
    return pick(r, ops);
}

const rdFake = (far) => ({ shadowCamera: { _farClip: far } });

function observe(C, l, node) {
    const o = {};
    for (const k of ['key', 'clusteredFlags', '_type', '_shadowType', '_shape', '_falloffMode', '_mask', '_isVsm', '_isPcf',
        '_isPcss', '_shadowResolution', '_vsmBlurSize', '_shadowBias', '_normalOffsetBias', '_innerConeAngleCos',
        '_outerConeAngleCos', '_outerConeAngleSin', '_cookieChannel', '_cookieTransformSet', '_cookieOffsetSet',
        'shadowUpdateMode', '_shadowCascadesInvalidated', '_enabled', '_castShadows', 'visibleThisFrame',
        'atlasViewportAllocated', 'atlasSlotUpdated', 'maxScreenSize',
        'type', 'shape', 'shadowType', 'mask', 'castShadows', 'bakeShadows', 'enabled', 'intensity', 'luminance',
        'innerConeAngle', 'outerConeAngle', 'cookieFalloff', 'cookieChannel', 'numCascades', 'cascadeBlend',
        'shadowCascadeCount', 'usesCascadeBlend', 'numShadowFaces', 'normalOffsetBias', 'shadowBias',
        'shadowResolution', 'vsmBlurSize', 'falloffMode', 'affectSpecularity', 'shadowIntensity', 'shadowSamples',
        'shadowBlockerSamples', 'penumbraSize', 'penumbraFalloff']) o[k] = l[k];
    o.usePhysicalUnits = !!l.usePhysicalUnits;
    o.clusteredData = Array.from(l.clusteredData);
    o.colorLinear = Array.from(l._colorLinear);
    o.softShadowParams = Array.from(l._softShadowParams);
    o.depthBias = l.shadowDepthState.depthBias;
    o.depthBiasSlope = l.shadowDepthState.depthBiasSlope;
    o.cookieTransform = l.cookieTransform ? [l.cookieTransform.x, l.cookieTransform.y, l.cookieTransform.z, l.cookieTransform.w] : l.cookieTransform;
    o.cookieOffset = l.cookieOffset ? [l.cookieOffset.x, l.cookieOffset.y] : l.cookieOffset;
    o.shadowBounds = l.shadowBounds ? [l.shadowBounds.center, l.shadowBounds.halfExtents] : l.shadowBounds;
    o.shadowMap = l.shadowMap === null ? 'null' : typeof l.shadowMap;
    o.overrides = l.shadowUpdateOverrides ? l.shadowUpdateOverrides.slice() : l.shadowUpdateOverrides;
    o.cascades = l.cascades.map(c => [c.x, c.y, c.z, c.w]);
    o.renderDataLen = l._renderData?.length;
    o.clustered = [l.getClusteredFlags(true, true), l.getClusteredFlags(false, true), l.getClusteredFlags(true, false)];
    for (const far of [10, 1000]) {
        const b = l._getUniformBiasValues(rdFake(far));
        o[`bias${far}`] = [b.bias, b.normalBias];
    }
    o.color = l.getColor();
    const sphere = new C.BoundingSphere(new C.Vec3(), 0);
    l.getBoundingSphere(sphere);
    o.sphere = [sphere.center.x, sphere.center.y, sphere.center.z, sphere.radius];
    const box = new C.BoundingBox();
    l.getBoundingBox(box);
    o.box = [box.center, box.halfExtents];
    return o;
}

function compare(a, b, where) {
    for (const k of Object.keys(a)) eq(a[k], b[k], `${where} ${k}`);
}

const shared = { cookie: { name: 'cookie' } };
let ops = 0;
for (let p = 0; p < PROGRAMS; p++) {
    const r = rng(p + 1);
    const kind = Math.floor(r() * 8);
    const clustered = r() < 0.5;
    const sides = [up, ln].map((C) => {
        const l = new C.Light(device(kind), clustered);
        const node = new C.GraphNode('light');
        l._node = node;
        return { C, l, node };
    });
    let where = `program ${p} (device ${kind}, clustered ${clustered}) init`;
    compare(observe(up, sides[0].l, sides[0].node), observe(ln, sides[1].l, sides[1].node), where);
    for (let s = 0; s < STEPS; s++) {
        const state = r.toString();
        const [name, op] = drawOp(r);
        where = `program ${p} step ${s} ${name}`;
        const before = asserts;
        // draw the op's random values once: both sides replay the same generator state
        const seed = Math.floor(r() * 1e9);
        const results = sides.map(({ C, l, node }) => {
            const rr = rng(seed);
            const [, op2] = drawOp(rr);
            let err = null;
            try { op2(C, l, node, shared); } catch (e) { err = e.message; }
            return err;
        });
        eq(results[0], results[1], `${where} error`);
        const upAsserts = asserts - before;
        assert.ok(upAsserts % 2 === 0, `${where}: assert counts differ`);
        compare(observe(up, sides[0].l, sides[0].node), observe(ln, sides[1].l, sides[1].node), where);
        if (s % 20 === 19) {
            const c0 = sides[0].l.clone();
            const c1 = sides[1].l.clone();
            c0._node = sides[0].node;
            c1._node = sides[1].node;
            compare(observe(up, c0, sides[0].node), observe(ln, c1, sides[1].node), `${where} clone`);
            c0.destroy();
            c1.destroy();
        }
        ops++;
        void state; void op;
    }
    // render data identity per (camera, face)
    for (const { l } of sides) {
        const a = l.getRenderData(null, 0);
        assert.equal(l.getRenderData(null, 0), a);
        assert.notEqual(l.getRenderData(null, 1), a);
        assert.equal(a.face, 0);
        assert.equal(a.light, l);
        assert.equal(a.shadowCamera._farClip !== undefined, true);
        l.releaseRenderData();
        assert.equal(l._renderData.length, 0);
        l.destroy();
        assert.equal(l._renderData, null);
    }
}

for (const t of [0, 1, 2, 3, 'x', undefined]) {
    for (const [o, i] of [[undefined, undefined], [0.5, 0.1], [1.2, 0]]) {
        eq(UpLight.getLightUnitConversion(t, o, i), lane.Light.getLightUnitConversion(t, o, i), `getLightUnitConversion(${t}, ${o}, ${i})`);
    }
}

console.log(`light differential: ${PROGRAMS} programs x ${STEPS} steps (${ops} ops), ${values} values equal, ${asserts / 2} mask asserts on each side`);
