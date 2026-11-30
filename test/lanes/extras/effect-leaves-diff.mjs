// Differential test for src/extras/effects/dynamic-sky/dynamic-sky-noise.lil, src/extras/effects/smaa/smaa-lookup.lil
// and src/extras/renderers/texture-renderer-shaders.lil: upstream's modules and the lane's are driven by the same
// scripts and everything observable is compared bit-exactly (Object.is on every number):
// - the noise primitives (2D value/fractal/cellular noise, the 2D and 3D hashes, 3D cellular and gradient noise) on
//   random inputs, upstream's module-private functions read from a copy of the module that exports them;
// - every texel byte of the cloud noise at several sizes and equalized channel sets, and of the shape and detail
//   volumes at several sizes (with their value ranges);
// - getDynamicSkyNoise on fake devices: every Texture constructed (its public state and level bytes), every call
//   on the device and the texture impls, in order, caching per device, and destruction with the device;
// - the SMAA lookup data bytes, promise caching, the lookup textures (state, lock/unlock, filled bytes), a texture
//   destroyed before decoding, and the path where DecompressionStream is missing (warning, textures left empty);
// - the texture renderer shader descriptors (deep, with the shared attributes object).
//   node test/lanes/extras/effect-leaves-diff.mjs [--no-build]
// Builds test/lanes/extras/effect-leaves-internal.lil (development profile, debug kept) into
// .tmp/lanes/effect-leaves-internal/ with LILSCRIPT_LANE_COMPILER (default ~/eddocu-work/playcanvaslil/lilc).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const outDir = join(root, '.tmp/lanes/effect-leaves-internal');
if (!process.argv.includes('--no-build')) {
  const lilc = process.env.LILSCRIPT_LANE_COMPILER ?? join(homedir(), 'eddocu-work/playcanvaslil/lilc');
  const r = spawnSync(lilc, ['test/lanes/extras/effect-leaves-internal.lil', '--config', 'scripts/lanes/extras/dev.toml',
    '--target', 'js-module', '--out-dir', outDir], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) {
    process.stderr.write(r.stdout + r.stderr);
    process.exit(2);
  }
  if ((r.stderr ?? '').trim()) process.stderr.write(r.stderr);
}
const engineSrc = join(root, 'upstream/engine/src');
const upSrc = (p, query = '') => import(pathToFileURL(join(engineSrc, p)).href + query);
const laneUrl = pathToFileURL(join(outDir, 'extras.lane.js')).href;
const lane = await import(laneUrl);

// Upstream's noise module with its private functions exported, its imports pointing back into upstream/engine/src.
export async function upstreamNoise() {
  const file = 'extras/effects/dynamic-sky/dynamic-sky-noise.js';
  const src = readFileSync(join(engineSrc, file), 'utf8')
    .replace(/from '(\.[^']+)'/g, (m, p) => `from '${pathToFileURL(resolve(dirname(join(engineSrc, file)), p)).href}'`);
  const copy = join(root, '.tmp/lanes/effect-leaves-upstream/dynamic-sky-noise.mjs');
  mkdirSync(dirname(copy), { recursive: true });
  writeFileSync(copy, `${src}\nexport { noiseHash, valueNoise, fractalNoise, cellularNoise, stretchNoise, noiseHash3, ` +
    'cellularNoise3D, gradientNoise3D, createNoiseTexture, createNoiseVolume };\n');
  return import(pathToFileURL(copy).href);
}
const upNoise = await upstreamNoise();
const { Texture: UpTexture } = await upSrc('platform/graphics/texture.js');

// Seeded PRNG (mulberry32).
const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

let checks = 0;
const diffs = [];
// What the upstream side produced, printed with the summary so an empty run cannot pass unnoticed.
const observed = {};
const fmt = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' && (Object.is(x, -0) || !Number.isFinite(x)) ? `#${Object.is(x, -0) ? '-0' : x}` : x));
const same = (a, b) => {
  if (typeof a === 'number' || typeof b === 'number') return Object.is(a, b);
  if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) {
    return a.constructor.name === b.constructor.name && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  }
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a), kb = Object.keys(b);
    return same(ka, kb) && ka.every((k) => same(a[k], b[k]));
  }
  return a === b;
};
const short = (v) => (ArrayBuffer.isView(v) ? `${v.constructor.name}(${v.length})` : v);
const note = (what, a, b) => {
  checks++;
  if (!same(a, b) && diffs.length < 200) diffs.push(`${what}: upstream ${fmt(short(a))}, lane ${fmt(short(b))}`);
};
// Compares two byte arrays, reporting the first differing index (a check per byte).
const noteBytes = (what, a, b) => {
  if (a.length !== b.length) { note(`${what}.length`, a.length, b.length); return; }
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) { note(`${what}[${i}]`, a[i], b[i]); return; }
  }
  checks += a.length;
};
const noteLog = (what, a, b) => {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (!same(a[i], b[i])) { note(`${what}[${i}]`, a[i], b[i]); return; }
  }
  checks += n;
};

// ---------------------------------------------------------------------------------------------------------------
// Noise primitives.
{
  const r = rng(1);
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  for (let k = 0; k < 20000; k++) {
    const big = k % 4 === 0;
    const x = big ? int(-(2 ** 31), 2 ** 31 - 1) : int(-300, 300);
    const y = big ? int(-(2 ** 31), 2 ** 31 - 1) : int(-300, 300);
    const z = big ? int(-(2 ** 31), 2 ** 31 - 1) : int(-300, 300);
    const seed = big ? int(-(2 ** 31), 2 ** 31 - 1) : int(0, 100);
    if (!big) note(`noiseHash(${x},${y},${seed})`, upNoise.noiseHash(x, y, seed), lane.noiseHash(x, y, seed));
    note(`noiseHash3(${x},${y},${z},${seed})`, upNoise.noiseHash3(x, y, z, seed), lane.noiseHash3(x, y, z, seed));
  }
  for (let k = 0; k < 20000; k++) {
    const u = k % 50 === 0 ? int(0, 7) / 8 : r();
    const v = k % 70 === 0 ? int(0, 7) / 8 : r();
    const px = int(1, 32), py = int(1, 32), seed = int(0, 60), octaves = int(1, 5), period = int(1, 24);
    note(`valueNoise(${u},${v},${px},${py},${seed})`, upNoise.valueNoise(u, v, px, py, seed), lane.valueNoise(u, v, px, py, seed));
    note(`fractalNoise(${u},${v},${px},${py},${octaves},${seed})`, upNoise.fractalNoise(u, v, px, py, octaves, seed),
      lane.fractalNoise(u, v, px, py, octaves, seed));
    note(`cellularNoise(${u},${v},${period},${seed})`, upNoise.cellularNoise(u, v, period, seed), lane.cellularNoise(u, v, period, seed));
  }
  for (const period of [1, 2, 3, 4, 5, 8, 16, 32]) {
    const seed = int(0, 100);
    const upCell = upNoise.cellularNoise3D(period, seed), upGrad = upNoise.gradientNoise3D(period, seed);
    const laneCell = lane.cellularLattice(period, seed), laneGrad = lane.gradientLattice(period, seed);
    for (let k = 0; k < 3000; k++) {
      const u = r(), v = r(), w = k % 10 === 0 ? int(0, 3) / 4 : r();
      note(`cellularNoise3D(${period},${seed})(${u},${v},${w})`, upCell(u, v, w), lane.cellularNoise3(laneCell, period, u, v, w));
      note(`gradientNoise3D(${period},${seed})(${u},${v},${w})`, upGrad(u, v, w), lane.gradientNoise3(laneGrad, period, u, v, w));
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Fake graphics device: logs the calls the textures make on it and on their impls, and every Texture constructed.
const fakeDevice = (log, maxAnisotropy) => {
  const handlers = new Map();
  const device = {
    maxAnisotropy,
    renderVersion: 0,
    _vram: { tex: 0, texShadow: 0, texAsset: 0, texLightmap: 0 },
    textures: [],
    createTextureImpl(texture) {
      device.textures.push(texture);
      log.push(['createTextureImpl', texture.name]);
      return new Proxy({}, {
        get: (t, name) => (typeof name === 'string' ? (...args) => {
          log.push([`impl.${name}`, texture.name, ...args.map((a) => (a === device ? 'device' : a === texture ? 'texture' : typeof a))]);
        } : undefined)
      });
    },
    onTextureDestroyed(texture) { log.push(['onTextureDestroyed', texture.name]); },
    on(name, fn) { log.push(['on', name]); handlers.set(name, [...(handlers.get(name) ?? []), fn]); },
    fire(name) { for (const fn of handlers.get(name) ?? []) fn(); }
  };
  return device;
};
// The public state of a texture and its level data.
const levelsOf = (levels) => levels.map((l) => (Array.isArray(l) ? l.map((x) => (x ? Array.from(x) : x)) : (l ? Array.from(l) : l)));
const textureState = (t) => ({
  name: t.name, width: t.width, height: t.height, depth: t.depth, arrayLength: t.arrayLength, array: t.array,
  format: t.format, mipmaps: t.mipmaps, numLevels: t.numLevels, minFilter: t.minFilter, magFilter: t.magFilter,
  addressU: t.addressU, addressV: t.addressV, addressW: t.addressW, anisotropy: t.anisotropy, volume: t.volume,
  cubemap: t.cubemap, type: t.type, lockedMode: t.lockedMode, levelCount: t._levels?.length
});
const noteTexture = (what, a, b) => {
  note(`${what} state`, textureState(a), textureState(b));
  const la = levelsOf(a._levels ?? []), lb = levelsOf(b._levels ?? []);
  note(`${what} levels shape`, la.map((l) => (Array.isArray(l) && Array.isArray(l[0]) ? l.map((x) => x.length) : l?.length)),
    lb.map((l) => (Array.isArray(l) && Array.isArray(l[0]) ? l.map((x) => x.length) : l?.length)));
  noteBytes(`${what} levels`, la.flat(2), lb.flat(2));
};

// ---------------------------------------------------------------------------------------------------------------
// The cloud noise and the volumes at other sizes, through upstream's generic creators.
{
  const cloudFill = (u, v, out) => {
    out[0] = upNoise.stretchNoise(upNoise.fractalNoise(u, v, 4, 4, 5, 1));
    out[1] = upNoise.cellularNoise(u, v, 6, 11) * 0.65 + upNoise.cellularNoise(u, v, 12, 23) * 0.35;
    out[2] = upNoise.fractalNoise(u, v, 16, 16, 4, 31);
    out[3] = upNoise.fractalNoise(u, v, 4, 4, 3, 41);
  };
  const device = fakeDevice([], 16);
  for (const [size, mask] of [[1, 0xc], [2, 0xf], [7, 0xc], [16, 0x5], [33, 0xa], [64, 0xc], [100, 0xf], [128, 0x3], [256, 0xf]]) {
    const equalize = [0, 1, 2, 3].map((c) => (mask & (1 << c)) !== 0);
    const up = upNoise.createNoiseTexture(device, 'n', size, cloudFill, equalize);
    noteBytes(`cloud texels ${size} mask ${mask}`, up._levels[0], lane.cloudTexels(size, mask));
  }
  const shapeFill = (size) => {
    const gradients = [4, 8, 16, 32].map((period, i) => upNoise.gradientNoise3D(period, 51 + i));
    const c4 = upNoise.cellularNoise3D(4, 61), c8 = upNoise.cellularNoise3D(8, 62), c16 = upNoise.cellularNoise3D(16, 63);
    let min = Infinity, max = -Infinity;
    const fill = (u, v, w) => {
      let perlin = 0;
      let amplitude = 1;
      for (let o = 0; o < gradients.length; o++) {
        perlin += gradients[o](u, v, w) * amplitude;
        amplitude *= 0.5;
      }
      perlin = Math.min(Math.max(perlin * 0.5 + 0.5, 0), 1);
      const worley = c4(u, v, w) * 0.625 + c8(u, v, w) * 0.25 + c16(u, v, w) * 0.125;
      const perlinWorley = (perlin - (worley - 1)) / (2 - worley);
      const value = (perlinWorley + 1 - worley) / (2 - worley);
      min = Math.min(min, value); max = Math.max(max, value);
      return value;
    };
    return { fill, range: () => ({ min, max }) };
  };
  const detailFill = () => {
    const c4 = upNoise.cellularNoise3D(4, 71), c8 = upNoise.cellularNoise3D(8, 72), c16 = upNoise.cellularNoise3D(16, 73);
    let min = Infinity, max = -Infinity;
    const fill = (u, v, w) => {
      const value = c4(u, v, w) * 0.625 + c8(u, v, w) * 0.25 + c16(u, v, w) * 0.125;
      min = Math.min(min, value); max = Math.max(max, value);
      return value;
    };
    return { fill, range: () => ({ min, max }) };
  };
  for (const shape of [true, false]) {
    for (const size of [1, 3, 8, 13, 24, shape ? 40 : 48]) {
      const { fill, range } = shape ? shapeFill(size) : detailFill();
      const up = upNoise.createNoiseVolume(device, 'v', size, fill);
      const got = lane.volumeTexels(shape, size);
      const what = `${shape ? 'shape' : 'detail'} volume ${size}`;
      note(`${what} range`, range(), { min: got.min, max: got.max });
      note(`${what} layers`, up._levels[0].length, got.layers.length);
      noteBytes(`${what} texels`, up._levels[0].flatMap((l) => Array.from(l)), got.layers.flatMap((l) => Array.from(l)));
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// getDynamicSkyNoise on fake devices.
const skyRun = async (world) => {
  const log = [];
  const textures = [];
  const snapshots = [];
  const take = (t) => {
    textures.push(t);
    snapshots.push({ state: textureState(t), bytes: levelsOf(t._levels ?? []).flat(2) });
  };
  const devices = [16, 4, undefined].map((a) => fakeDevice(log, a));
  const get = world === 'up' ? (await upSrc('extras/effects/dynamic-sky/dynamic-sky-noise.js')).getDynamicSkyNoise : null;
  const noiseOf = (device) => {
    if (get) {
      const n = get(device);
      return { cloudMap: () => n.cloudMap, shapeMap: () => n.shapeMap, detailMap: () => n.detailMap, raw: n };
    }
    return lane.skyNoise(device);
  };
  const [d0, d1, d2] = devices;
  log.push('cloud d0'); take(noiseOf(d0).cloudMap());
  log.push('cloud d0 again'); log.push(noiseOf(d0).cloudMap() === textures[0]);
  log.push('cloud d1'); take(noiseOf(d1).cloudMap());
  log.push('cloud d2'); take(noiseOf(d2).cloudMap());
  log.push('detail d0'); take(noiseOf(d0).detailMap());
  log.push('detail d0 again'); log.push(noiseOf(d0).detailMap() === textures[3]);
  log.push('shape d0'); take(noiseOf(d0).shapeMap());
  log.push('shape d0 again'); log.push(noiseOf(d0).shapeMap() === textures[4]);
  log.push('destroy d0'); d0.fire('destroy');
  log.push('cloud d0 after destroy'); take(noiseOf(d0).cloudMap());
  log.push('device lost d1'); d1.fire('devicelost');
  log.push('destroy d1'); d1.fire('destroy');
  log.push('destroy d1 twice'); d1.fire('destroy');
  return { log, textures, snapshots, created: devices.map((d) => d.textures.length) };
};
{
  const up = await skyRun('up');
  const ln = await skyRun('lane');
  observed.skyLog = up.log.length;
  observed.skyTextureBytes = up.snapshots.map((t) => t.bytes.length);
  for (let i = 0; i < up.snapshots.length; i++) {
    note(`sky noise texture ${i} at creation`, up.snapshots[i].state, ln.snapshots[i].state);
    noteBytes(`sky noise texture ${i} bytes at creation`, up.snapshots[i].bytes, ln.snapshots[i].bytes);
  }
  noteLog('sky noise log', up.log, ln.log);
  note('sky noise textures created per device', up.created, ln.created);
  for (let i = 0; i < up.textures.length; i++) noteTexture(`sky noise texture ${i}`, up.textures[i], ln.textures[i]);
}

// ---------------------------------------------------------------------------------------------------------------
// SMAA lookup.
const warnings = [];
const consoleWarn = console.warn;
console.warn = (...args) => { warnings.push(args.map(String).join(' ')); };
const smaaRun = async (world, query) => {
  const log = [];
  const m = world === 'up' ? await upSrc('extras/effects/smaa/smaa-lookup.js', query) : await import(laneUrl + query);
  const getData = world === 'up' ? m.getSmaaLookupData : m.smaaLookupData;
  const create = world === 'up' ? m.createSmaaLookupTextures : m.smaaLookupTextures;
  const device = fakeDevice(log, 8);
  const spy = (t) => {
    const lock = t.lock, unlock = t.unlock;
    t.lock = function (...a) { log.push(['lock', t.name, a.length]); return lock.apply(this, a); };
    t.unlock = function (...a) { log.push(['unlock', t.name, a.length]); return unlock.apply(this, a); };
  };
  const first = create(device);
  log.push(['keys', Object.keys(first)]);
  spy(first.area); spy(first.search);
  const destroyed = create(device);
  spy(destroyed.area); spy(destroyed.search);
  destroyed.area.destroy(); destroyed.search.destroy();
  const p1 = getData(), p2 = getData();
  log.push(['data cached', p1 === p2, p1 instanceof Promise, first.ready instanceof Promise]);
  const order = [];
  p1.then(() => order.push('data'));
  first.ready.then(() => order.push('ready'));
  destroyed.ready.then(() => order.push('destroyed ready'));
  let data = null, error = null;
  try { data = await p1; } catch (e) { error = String(e); }
  const results = await Promise.allSettled([first.ready, destroyed.ready]);
  log.push(['settled', results.map((r) => [r.status, r.value, r.reason && String(r.reason)])]);
  return { log, order, data, error, textures: [first.area, first.search, destroyed.area, destroyed.search] };
};
const noteSmaa = async (what, query) => {
  warnings.length = 0;
  const up = await smaaRun('up', query);
  const upWarnings = warnings.splice(0);
  const ln = await smaaRun('lane', query);
  const laneWarnings = warnings.splice(0);
  observed[what] = { log: up.log.length, warnings: upWarnings.length, area: up.data?.area.length ?? null };
  noteLog(`${what} log`, up.log, ln.log);
  note(`${what} settle order`, up.order, ln.order);
  note(`${what} error`, up.error, ln.error);
  note(`${what} warnings`, upWarnings, laneWarnings);
  note(`${what} data keys`, up.data && Object.keys(up.data), ln.data && Object.keys(ln.data));
  if (up.data && ln.data) {
    noteBytes(`${what} area`, up.data.area, ln.data.area);
    noteBytes(`${what} search`, up.data.search, ln.data.search);
    note(`${what} data types`, [up.data.area.constructor.name, up.data.search.constructor.name],
      [ln.data.area.constructor.name, ln.data.search.constructor.name]);
  }
  for (let i = 0; i < up.textures.length; i++) noteTexture(`${what} texture ${i}`, up.textures[i], ln.textures[i]);
};
await noteSmaa('smaa', '');
{
  const saved = globalThis.DecompressionStream;
  delete globalThis.DecompressionStream;
  await noteSmaa('smaa without DecompressionStream', '?no-decompression');
  globalThis.DecompressionStream = saved;
}
console.warn = consoleWarn;

// ---------------------------------------------------------------------------------------------------------------
// Texture renderer shaders.
{
  const up = await upSrc('extras/renderers/texture-renderer-shaders.js');
  for (const name of ['textureShaderDesc', 'sceneDepthShaderDesc']) note(name, up[name], lane[name]);
  note('shared attributes', up.textureShaderDesc.attributes === up.sceneDepthShaderDesc.attributes,
    lane.textureShaderDesc.attributes === lane.sceneDepthShaderDesc.attributes);
}

console.log(JSON.stringify({ checks, observed, differences: diffs.length, diffs: diffs.slice(0, 40) }, null, 1));
process.exit(diffs.length ? 1 : 0);
