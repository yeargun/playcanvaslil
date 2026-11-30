// Differential test for src/extras/deprecated/deprecated.lil (upstream src/deprecated/deprecated.js): upstream's
// module and the lane build are compared exactly:
// - every export of upstream's module exists in the lane build with the same value (constants with Object.is, the
//   class aliases by identity with their world's class);
// - the create* helpers on random options: the mesh's vertex count, primitive, aabb, and the vertex and index
//   buffer bytes (each world on its own NullGraphicsDevice);
// - drawFullscreenQuad: the viewport and scissor it sets on the device, with and without a target and a rect;
// - shaderChunks: reads and writes reach the application device's GLSL chunk map;
// - the deprecation warnings (console.warn text, once per message).
//   node test/lanes/extras/deprecated-diff.mjs [build]   (default .tmp/lane-extras.mjs)
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const lane = await importLaneBuild(process.argv[2] ?? join(root, '.tmp/lane-extras.mjs'));
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const deprecated = await upSrc('deprecated/deprecated.js');
const up = {
  ...deprecated,
  ...(await upSrc('scene/animation/animation.js')),
  ...(await upSrc('scene/shader-lib/programs/lit-shader-options.js')),
  ...(await upSrc('scene/shader-lib/shader-chunks.js')),
  ...(await upSrc('framework/globals.js')),
  ...(await upSrc('platform/graphics/null/null-graphics-device.js')),
  ...(await upSrc('platform/graphics/shader.js')),
  ...(await upSrc('core/math/vec4.js'))
};
const worlds = [up, lane];

// Seeded PRNG (mulberry32).
const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

let checks = 0;
const diffs = [];
const fmt = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' && (Object.is(x, -0) || !Number.isFinite(x)) ? `#${Object.is(x, -0) ? '-0' : x}` : x));
const same = (a, b) => {
  if (typeof a === 'number' || typeof b === 'number') return Object.is(a, b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a), kb = Object.keys(b);
    return same(ka, kb) && ka.every((k) => same(a[k], b[k]));
  }
  return a === b;
};
const note = (what, a, b) => {
  checks++;
  if (!same(a, b) && diffs.length < 200) diffs.push(`${what}: upstream ${fmt(a)}, lane ${fmt(b)}`);
};
const both = (what, fn) => note(what, fn(up, 0), fn(lane, 1));
const attempt = (fn) => {
  try {
    return fn();
  } catch (e) {
    return { threw: e.constructor.name };
  }
};

// Warnings, per world: each world has its own once-cache, so the sequences compare directly.
const warnings = [[], []];
let world = 0;
const warn = console.warn;
console.warn = (...args) => warnings[world].push(args.map(String));
const inWorld = (i, fn) => {
  world = i;
  try {
    return fn();
  } finally {
    world = 0;
  }
};
const bothLogged = (what, fn) => {
  const a = inWorld(0, () => attempt(() => fn(up, 0)));
  const b = inWorld(1, () => attempt(() => fn(lane, 1)));
  note(what, a, b);
  note(`${what} warnings`, warnings[0].splice(0), warnings[1].splice(0));
};

// ---------------------------------------------------------------------------------------------------------------
// Exports.
const classAliases = { Key: 'AnimationKey', Node: 'AnimationNode', LitOptions: 'LitShaderOptions' };
for (const name of Object.keys(deprecated).sort()) {
  const value = deprecated[name];
  if (name in classAliases) {
    both(`${name} is its class`, (w) => w[name] === w[classAliases[name]]);
  } else if (typeof value === 'function') {
    both(`${name} type and arity`, (w) => [typeof w[name], w[name]?.length]);
  } else if (value && typeof value === 'object') {
    both(`${name} type`, (w) => typeof w[name]);
  } else {
    both(`${name} value`, (w) => w[name]);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Mesh helpers.
const devices = worlds.map((w) => new w.NullGraphicsDevice({ width: 64, height: 48 }));
const bytes = (buffer) => (buffer ? Array.from(new Uint8Array(buffer.storage ?? buffer.lock())) : null);
const meshState = (mesh) => ({
  vertices: mesh.vertexBuffer?.numVertices,
  primitive: mesh.primitive.map((p) => ({ ...p })),
  center: [mesh.aabb.center.x, mesh.aabb.center.y, mesh.aabb.center.z],
  halfExtents: [mesh.aabb.halfExtents.x, mesh.aabb.halfExtents.y, mesh.aabb.halfExtents.z],
  vertexBytes: bytes(mesh.vertexBuffer),
  indexBytes: bytes(mesh.indexBuffer[0])
});

const random = rng(77);
const pick = (list) => list[Math.floor(random() * list.length)];
const num = (lo, hi) => lo + (hi - lo) * random();
const int = (lo, hi) => lo + Math.floor((hi - lo + 1) * random());
const optionSets = {
  createSphere: () => ({ radius: num(0.1, 3), latitudeBands: int(2, 12), longitudeBands: int(2, 12), calculateTangents: random() < 0.3 }),
  createPlane: () => ({ widthSegments: int(1, 6), lengthSegments: int(1, 6), calculateTangents: random() < 0.3 }),
  createBox: () => ({ widthSegments: int(1, 4), lengthSegments: int(1, 4), heightSegments: int(1, 4), yOffset: num(-1, 1) }),
  createTorus: () => ({ tubeRadius: num(0.05, 0.5), ringRadius: num(0.5, 2), segments: int(3, 16), sides: int(3, 12) }),
  createCapsule: () => ({ radius: num(0.1, 1), height: num(1, 3), heightSegments: int(1, 4), sides: int(3, 12) }),
  createCone: () => ({ baseRadius: num(0.1, 1), peakRadius: num(0, 0.5), height: num(0.5, 2), heightSegments: int(1, 4), capSegments: int(3, 12) }),
  createCylinder: () => ({ radius: num(0.1, 1), height: num(0.5, 2), heightSegments: int(1, 4), capSegments: int(3, 12) })
};
for (const [name, options] of Object.entries(optionSets)) {
  bothLogged(`${name} default`, (w, i) => meshState(w[name](devices[i])));
  for (let round = 0; round < 25; round++) {
    const opts = options();
    bothLogged(`${name} ${round}`, (w, i) => meshState(w[name](devices[i], { ...opts })));
  }
}

for (let round = 0; round < 40; round++) {
  const count = int(3, 30);
  const positions = Array.from({ length: count * 3 }, () => num(-5, 5));
  const opts = {};
  if (random() < 0.6) opts.normals = Array.from({ length: count * 3 }, () => num(-1, 1));
  if (random() < 0.5) opts.uvs = Array.from({ length: count * 2 }, () => num(0, 1));
  if (random() < 0.3) opts.uvs1 = Array.from({ length: count * 2 }, () => num(0, 1));
  if (random() < 0.3) opts.colors = Array.from({ length: count * 4 }, () => int(0, 255));
  if (random() < 0.6) opts.indices = Array.from({ length: int(1, 10) * 3 }, () => int(0, count - 1));
  const withOpts = random() < 0.9;
  bothLogged(`createMesh ${round}`, (w, i) => meshState(withOpts ? w.createMesh(devices[i], positions.slice(), { ...opts }) : w.createMesh(devices[i], positions.slice())));
}

// ---------------------------------------------------------------------------------------------------------------
// drawFullscreenQuad: the viewport and scissor of the quad, logged on each device.
const viewports = [[], []];
devices.forEach((device, i) => {
  const setViewport = device.setViewport;
  device.setViewport = function (...args) {
    viewports[i].push(['viewport', ...args]);
    return setViewport.apply(this, args);
  };
  const setScissor = device.setScissor;
  device.setScissor = function (...args) {
    viewports[i].push(['scissor', ...args]);
    return setScissor.apply(this, args);
  };
});
const shaders = worlds.map((w, i) => new w.Shader(devices[i], {
  name: 'quadShader',
  attributes: { vertex_position: 'POSITION' },
  vshader: 'attribute vec2 vertex_position; void main(void) { gl_Position = vec4(vertex_position, 0.0, 1.0); }',
  fshader: 'void main(void) { gl_FragColor = vec4(1.0); }'
}));
for (let round = 0; round < 30; round++) {
  const rect = random() < 0.3 ? pick([undefined, null]) : [num(0, 1), num(0, 1), num(0, 1), num(0, 1)];
  const target = random() < 0.4 ? { width: int(1, 512), height: int(1, 512) } : null;
  bothLogged(`drawFullscreenQuad ${round}`, (w, i) => {
    viewports[i].length = 0;
    const r = rect ? new w.Vec4(...rect) : rect;
    w.drawFullscreenQuad(devices[i], target ? { ...target } : target, null, shaders[i], r);
    // the quad's own viewport and scissor; the restore after it reads the device's previous state
    return viewports[i].splice(0).slice(0, 2);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// shaderChunks, on an application whose device is the world's own.
worlds.forEach((w, i) => w.setApplication({ graphicsDevice: devices[i] }));
bothLogged('shaderChunks read builtin', (w) => w.shaderChunks.litMainPS ?? null);
bothLogged('shaderChunks write', (w, i) => {
  w.shaderChunks.myChunkPS = 'void myChunk() {}';
  return [w.shaderChunks.myChunkPS, w.ShaderChunks.get(devices[i], 'glsl').get('myChunkPS')];
});
bothLogged('shaderChunks read missing', (w) => w.shaderChunks.notAChunk ?? null);

console.warn = warn;
console.log(JSON.stringify({ checks, differences: diffs.length }));
for (const d of diffs) console.log(d);
process.exit(diffs.length ? 1 : 0);
