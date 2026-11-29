// Differential test: upstream WorldClusters / LightsBuffer vs the lane test build (scripts/lanes/scene/test-entry.mjs).
// Seeded random sets of omni and spot lights (punctual and area shapes, varied ranges, cones, masks, intensities,
// some disabled, invisible or directional; cookies off) are clustered frame after frame on both sides, with varied
// lighting params. After each frame the used light count, the cell counts, the cluster texture bytes, the light
// texture bytes, the bounds and every cluster uniform are compared exactly (floats with Object.is).
//
//   node test/lanes/scene/clusters.differential.mjs [<lane test module>] [programs] [frames]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Light as UpLight } from '../../../upstream/engine/src/scene/light.js';
import { GraphNode as UpGraphNode } from '../../../upstream/engine/src/scene/graph-node.js';
import { LightingParams as UpLightingParams } from '../../../upstream/engine/src/scene/lighting/lighting-params.js';
import { WorldClusters as UpWorldClusters } from '../../../upstream/engine/src/scene/lighting/world-clusters.js';
import { Debug } from '../../../upstream/engine/src/core/debug.js';
import { NullGraphicsDevice } from '../../../upstream/engine/src/platform/graphics/null/null-graphics-device.js';

const lane = await import(pathToFileURL(resolve(process.argv[2] ?? '.tmp/lanes/scene-test-lighting.mjs')).href);
const PROGRAMS = Number(process.argv[3] ?? 200);
const FRAMES = Number(process.argv[4] ?? 12);

const up = { Light: UpLight, GraphNode: UpGraphNode, LightingParams: UpLightingParams, WorldClusters: UpWorldClusters };
const ln = { Light: lane.Light, GraphNode: lane.GraphNode, LightingParams: lane.LightingParams,
    WorldClusters: lane.WorldClusters };

// the light-limit warning goes through Debug on upstream's side and console on ours: count neither
Debug.warnOnce = () => {};
const warn = console.warn;
console.warn = (...args) => { if (!String(args[0]).startsWith('Clustered lighting')) warn(...args); };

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
    if (ArrayBuffer.isView(a) || Array.isArray(a)) {
        assert.equal(b?.length, a.length, `${where}: length`);
        for (let i = 0; i < a.length; i++) {
            if (!Object.is(a[i], b[i])) assert.fail(`${where}[${i}]: upstream ${a[i]} lane ${b[i]}`);
        }
        values += a.length;
        return;
    }
    if (a !== null && typeof a === 'object') {
        for (const k of ['x', 'y', 'z']) eq(a[k], b[k], `${where}.${k}`);
        return;
    }
    if (!Object.is(a, b)) assert.fail(`${where}: upstream ${a} lane ${b}`);
    values++;
}

function device() {
    const d = new NullGraphicsDevice({});
    d.textureFloatRenderable = true;
    d.textureHalfFloatRenderable = true;
    d.maxTextureSize = 4096;
    return d;
}

const UNIFORMS = ['numClusteredLights', 'clusterMaxCells', 'clusterBoundsMin', 'clusterBoundsDelta',
    'clusterCellsCountByBoundsSize', 'clusterCellsDot', 'clusterCellsMax', 'clusterTextureWidth',
    'lightsTextureInvSize'];

function observe(dev, clusters, lightIndex) {
    const o = {};
    const used = clusters.usedLights;
    o.used = used.length;
    o.usedBounds = used.slice(1).flatMap(c => [c.min.x, c.min.y, c.min.z, c.max.x, c.max.y, c.max.z]);
    o.usedIndex = used.slice(1).map(c => lightIndex.get(c.light));
    o.maxLights = clusters.maxLights;
    o.maxCellLightCount = clusters.maxCellLightCount;
    o.cells = clusters.cells;
    o.counts = Array.from(clusters.counts);
    o.clusters = Array.from(clusters.clusters);
    o.clusterTexture = [clusters.clusterTexture.width, clusters.clusterTexture.height, clusters.clusterTexture.format];
    o.clusterLevel = Array.from(clusters.clusterTexture._levels[0]);
    o.boundsMin = clusters.boundsMin;
    o.boundsMax = clusters.boundsMax;
    o.boundsDelta = clusters.boundsDelta;
    const buffer = clusters.lightsBuffer;
    o.lightsTexture = [buffer.lightsTexture.width, buffer.lightsTexture.height, buffer.lightsTexture.format];
    // the light texture's bytes: compare the bit patterns, NaN payloads included
    o.lightsBits = Array.from(new Uint32Array(buffer.lightsFloat.buffer, buffer.lightsFloat.byteOffset,
        buffer.lightsFloat.length));
    o.lightsLevel = Array.from(new Uint32Array(buffer.lightsTexture._levels[0].buffer));
    for (const name of UNIFORMS) {
        const v = dev.scope.resolve(name).value;
        o[name] = ArrayBuffer.isView(v) ? Array.from(v) : (v && v.width !== undefined ? v.width : v);
    }
    return o;
}

function compare(a, b, where) {
    for (const k of Object.keys(a)) eq(a[k], b[k], `${where} ${k}`);
}

// one random light description, applied identically to both sides
function drawLight(r) {
    const kind = r();
    return {
        type: kind < 0.06 ? 0 : (kind < 0.5 ? 1 : 2),
        shape: r() < 0.6 ? 0 : 1 + Math.floor(r() * 3),
        range: r() < 0.1 ? 0 : (r() < 0.5 ? r() * 4 : 1 + r() * 40),
        inner: r() * 60,
        outer: r() < 0.05 ? 0 : r() * 90,
        intensity: r() < 0.08 ? 0 : r() * 5,
        enabled: r() > 0.07,
        visible: r() > 0.07,
        mask: r() < 0.1 ? 4 : (r() < 0.5 ? 1 : 3),
        falloff: r() < 0.5 ? 0 : 1,
        color: [r(), r(), r()],
        affectSpecularity: r() < 0.8,
        position: [(r() - 0.5) * 200, (r() - 0.5) * 60, (r() - 0.5) * 200],
        euler: [r() * 360, r() * 360, r() * 360],
        scale: [0.1 + r() * 3, 0.1 + r() * 3, 0.1 + r() * 3]
    };
}

function applyLight(C, light, node, d) {
    light.type = d.type;
    light.shape = d.shape;
    light.attenuationEnd = d.range;
    light.innerConeAngle = d.inner;
    light.outerConeAngle = d.outer;
    light.intensity = d.intensity;
    light.enabled = d.enabled;
    light.mask = d.mask;
    light.falloffMode = d.falloff;
    light.affectSpecularity = d.affectSpecularity;
    light.castShadows = false;
    light.cookie = null;
    light.setColor(d.color[0], d.color[1], d.color[2]);
    light.visibleThisFrame = d.visible;
    node.setLocalPosition(d.position[0], d.position[1], d.position[2]);
    node.setLocalEulerAngles(d.euler[0], d.euler[1], d.euler[2]);
    node.setLocalScale(d.scale[0], d.scale[1], d.scale[2]);
}

function drawParams(r) {
    return {
        cells: [1 + Math.floor(r() * 12), 1 + Math.floor(r() * 8), 1 + Math.floor(r() * 12)],
        maxLightsPerCell: 1 + Math.floor(r() * 20),
        maxLights: r() < 0.3 ? 8 + Math.floor(r() * 40) : (r() < 0.5 ? 255 : 256 + Math.floor(r() * 300)),
        areaLights: r() < 0.5,
        shadows: r() < 0.5,
        none: r() < 0.1
    };
}

function makeParams(C, p) {
    if (p.none) return null;
    const lp = new C.LightingParams(true, 4096, () => {});
    lp.cells = { x: p.cells[0], y: p.cells[1], z: p.cells[2] };
    lp.maxLightsPerCell = p.maxLightsPerCell;
    lp.maxLights = p.maxLights;
    lp.areaLightsEnabled = p.areaLights;
    lp.shadowsEnabled = p.shadows;
    lp.cookiesEnabled = false;
    return lp;
}

let frames = 0;
let lightsClustered = 0;
for (let p = 0; p < PROGRAMS; p++) {
    const r = rng(p + 1);
    const count = Math.floor(r() * (p % 10 === 0 ? 300 : 60));
    const descs = [];
    for (let i = 0; i < count; i++) descs.push(drawLight(r));
    const asSet = r() < 0.5;
    const sides = [up, ln].map((C) => {
        const dev = device();
        const lights = descs.map((d) => {
            const light = new C.Light(dev, true);
            const node = new C.GraphNode('light');
            light._node = node;
            applyLight(C, light, node, d);
            return { light, node };
        });
        const index = new Map(lights.map((l, i) => [l.light, i]));
        return { C, dev, lights, index, clusters: new C.WorldClusters(dev) };
    });
    for (let f = 0; f < FRAMES; f++) {
        const where = `program ${p} frame ${f}`;
        const params = drawParams(r);
        // move, retype or toggle some lights between frames
        const changes = [];
        for (let i = 0; i < descs.length; i++) {
            if (r() < 0.3) {
                descs[i] = drawLight(r);
                changes.push(i);
            }
        }
        for (const side of sides) {
            for (const i of changes) applyLight(side.C, side.lights[i].light, side.lights[i].node, descs[i]);
            const list = side.lights.map(l => l.light);
            side.clusters.update(asSet ? new Set(list) : list, makeParams(side.C, params));
            side.clusters.activate();
        }
        compare(observe(sides[0].dev, sides[0].clusters, sides[0].index), observe(sides[1].dev, sides[1].clusters, sides[1].index), where);
        lightsClustered += sides[0].clusters.usedLights.length - 1;
        frames++;
    }
    for (const side of sides) {
        side.clusters.destroy();
        for (const { light } of side.lights) light.destroy();
    }
}

console.log(`clusters differential: ${PROGRAMS} programs, ${frames} frames, ${lightsClustered} clustered lights, ` +
    `${values} values bit-exact`);
