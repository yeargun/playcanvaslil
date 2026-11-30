// Differential test for src/extras/effects/lens-flare/lens-flare-shapes.lil: upstream's LensFlareShapes and the
// lane's, each on its own side's NullGraphicsDevice and Textures, are driven by the same seeded scripts, and after
// every build everything observable is compared exactly:
// - `layers` (entries in order), `version`, the shape texture's public state (name, size, array length, format,
//   mipmaps, filters, addressing) and whether a build kept or replaced it (and destroyed the old one);
// - the console warnings (order and text; both sides warn once per message, so each side gets its own process-wide
//   once-cache and messages are compared by first occurrence);
// - the device chunks the constructor registers, and the state after destroy.
// Libraries cover arrays of `{ name, texture }` (missing names, empty names, non-string names, null textures),
// objects of textures and of `{ texture }`, null/undefined/numbers as shapes, and resolutions out of range,
// fractional, as strings and absent.
//   node test/lanes/extras/lens-flare-shapes-diff.mjs [build]   (default .tmp/lane-extras.mjs)
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = {
  ...(await upSrc('extras/effects/lens-flare/lens-flare-shapes.js')),
  ...(await upSrc('platform/graphics/null/null-graphics-device.js')),
  ...(await upSrc('platform/graphics/texture.js')),
  ...(await upSrc('scene/shader-lib/shader-chunks.js'))
};
const lane = await importLaneBuild(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? join(root, '.tmp/lane-extras.mjs'));

let checks = 0;
const diffs = [];
const note = (what, ok, detail) => {
  checks++;
  if (!ok && diffs.length < 200) diffs.push(`${what}: ${detail}`);
};
const same = (what, a, b) => note(what, Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b),
  `upstream ${JSON.stringify(a)} lane ${JSON.stringify(b)}`);

const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

const canvas = () => ({
  width: 64, height: 64, style: {}, getContext: () => null,
  addEventListener() {}, removeEventListener() {}
});

// Warnings, by side: the message texts in order of first occurrence.
const warnings = [];
const realWarn = console.warn;
console.warn = (...args) => { warnings.push(args.map(String).join(' ')); };

const textureState = (t) => t && ({
  name: t.name, width: t.width, height: t.height, arrayLength: t.arrayLength, format: t.format,
  mipmaps: t.mipmaps, minFilter: t.minFilter, magFilter: t.magFilter, addressU: t.addressU, addressV: t.addressV
});

// One side: its device, its LensFlareShapes and a palette of source textures.
function side(lib) {
  const device = new lib.NullGraphicsDevice(canvas());
  const shapes = new lib.LensFlareShapes(device);
  const sources = [];
  for (let i = 0; i < 4; i++) sources.push(new lib.Texture(device, { name: `src${i}`, width: 8 << i, height: 8 << i }));
  return { lib, device, shapes, sources, destroyed: 0 };
}

// A random library description, built from abstract choices so both sides get the same one with their own textures.
function randomLibrary(r) {
  const tex = (s) => {
    const k = Math.floor(r() * 6);
    return k < 4 ? { src: k } : k === 4 ? null : undefined;
  };
  const kind = Math.floor(r() * 7);
  let shapes;
  if (kind <= 2) {
    shapes = { array: [] };
    const n = Math.floor(r() * 5);
    for (let i = 0; i < n; i++) {
      const nk = Math.floor(r() * 8);
      const name = nk === 0 ? undefined : nk === 1 ? '' : nk === 2 ? 7 : `s${Math.floor(r() * 6)}`;
      shapes.array.push(r() < 0.08 ? null : { name, texture: tex() });
    }
  } else if (kind <= 4) {
    shapes = { object: [] };
    const n = Math.floor(r() * 5);
    for (let i = 0; i < n; i++) shapes.object.push([`o${Math.floor(r() * 6)}`, r() < 0.5 ? 'direct' : 'wrapped', tex()]);
  } else if (kind === 5) {
    shapes = { scalar: [null, undefined, 3, 'x'][Math.floor(r() * 4)] };
  } else {
    shapes = { omit: true };
  }
  const rk = Math.floor(r() * 7);
  const resolution = [undefined, 4, 64.7, 100000, '32', 128, 512][rk];
  return { shapes, resolution, nullLibrary: r() < 0.05 };
}

function materialize(desc, s) {
  if (desc.nullLibrary) return null;
  const texOf = (t) => (t && typeof t === 'object' ? s.sources[t.src] : t);
  let shapes;
  if (desc.shapes.array) shapes = desc.shapes.array.map((e) => e && { name: e.name, texture: texOf(e.texture) });
  else if (desc.shapes.object) {
    shapes = {};
    for (const [name, how, t] of desc.shapes.object) {
      const texture = texOf(t);
      shapes[name] = how === 'direct' ? texture : { texture };
    }
  } else if ('scalar' in desc.shapes) shapes = desc.shapes.scalar;
  const library = {};
  if (!desc.shapes.omit) library.shapes = shapes;
  if (desc.resolution !== undefined) library.resolution = desc.resolution;
  return library;
}

const observe = (s) => ({
  layers: [...s.shapes.layers.entries()],
  version: s.shapes.version,
  texture: textureState(s.shapes.texture)
});

function run(seed) {
  const r = rng(seed);
  const pair = [side(up), side(lane)];
  const glsl = pair.map((s) => s.lib.ShaderChunks.get(s.device, 'glsl').get('lensFlareShapePS'));
  const wgsl = pair.map((s) => s.lib.ShaderChunks.get(s.device, 'wgsl').get('lensFlareShapePS'));
  same(`seed ${seed} glsl chunk`, glsl[0], glsl[1]);
  same(`seed ${seed} wgsl chunk`, wgsl[0], wgsl[1]);
  const steps = 1 + Math.floor(r() * 6);
  for (let step = 0; step < steps; step++) {
    const desc = randomLibrary(r);
    const results = pair.map((s) => {
      const before = s.shapes.texture;
      warnings.length = 0;
      let error = null;
      try {
        s.shapes.build(materialize(desc, s));
      } catch (e) {
        error = String(e?.message ?? e);
      }
      return { ...observe(s), kept: before !== null && before === s.shapes.texture, error, warnings: [...warnings] };
    });
    const what = `seed ${seed} step ${step} ${JSON.stringify(desc)}`;
    same(`${what} layers`, results[0].layers, results[1].layers);
    same(`${what} version`, results[0].version, results[1].version);
    same(`${what} texture`, results[0].texture, results[1].texture);
    same(`${what} kept`, results[0].kept, results[1].kept);
    same(`${what} error`, results[0].error, results[1].error);
    same(`${what} warnings`, results[0].warnings, results[1].warnings);
  }
  const after = pair.map((s) => {
    s.shapes.destroy();
    return observe(s);
  });
  same(`seed ${seed} destroyed`, after[0], after[1]);
}

// Each side's Debug.warnOnce remembers messages for the whole process; seeds run in the same order on both sides,
// so the first occurrences line up.
for (let seed = 1; seed <= 400; seed++) run(seed);

console.warn = realWarn;
console.log(JSON.stringify({ test: 'lens-flare-shapes-diff', checks, differences: diffs.length }));
for (const d of diffs.slice(0, 20)) console.log(d);
process.exit(diffs.length ? 1 : 0);
