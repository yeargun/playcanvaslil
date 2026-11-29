// Differential test for src/extras/gizmo/{color,pool,shaders}.lil, overlay/{icon-glyphs,icon-textures}.lil and
// shape/tri-data.lil against upstream, every observable compared bit-exactly (Object.is on every number):
// - color: the nine COLOR_* values and their frozen state, color4from3 over random colors and alphas.
// - pool: random sequences of next / hide / frame reset / destroy against upstream's Pool and an upstream subclass
//   that prepares each record the way ShapePool does (the created records, their order, count and items).
// - icon-glyphs and shaders: the exact strings, attribute maps and key order.
// - icon-textures: the Texture options (read back from the texture), the image, canvas and context calls
//   (`src`, `onload`, canvas size, `drawImage`) recorded by fake DOM globals and a fake device, the upload, the cache
//   per device and the destroy of the cached textures on the device's destroy event.
// - tri-data: the triangles of seeded random geometries and the transforms of seeded random TRS (and omitted) parts.
//   node test/lanes/extras/gizmo-leaves-diff.mjs [--no-build]
// Builds test/lanes/extras/gizmo-leaves-internal.lil (development profile) into .tmp/lanes/gizmo-leaves-internal/ with
// the shared-lock compiler (LILSCRIPT_LANE_COMPILER, default ~/eddocu-work/playcanvaslil/lilc).
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const outDir = join(root, '.tmp/lanes/gizmo-leaves-internal');
if (!process.argv.includes('--no-build')) {
  const lilc = process.env.LILSCRIPT_LANE_COMPILER ?? join(homedir(), 'eddocu-work/playcanvaslil/lilc');
  const r = spawnSync(lilc, ['test/lanes/extras/gizmo-leaves-internal.lil', '--config', 'scripts/lanes/extras/dev.toml',
    '--target', 'js-module', '--out-dir', outDir], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) {
    process.stderr.write(r.stdout + r.stderr);
    process.exit(2);
  }
  if ((r.stderr ?? '').trim()) process.stderr.write(r.stderr);
}
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const lane = await import(pathToFileURL(join(outDir, 'extras.lane.js')).href);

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

// ---------------------------------------------------------------------------------------------------------------
// color
const upColor = await upSrc('extras/gizmo/color.js');
const upMath = { ...(await upSrc('core/math/color.js')), ...(await upSrc('core/math/vec3.js')),
  ...(await upSrc('core/math/quat.js')), ...(await upSrc('core/math/mat4.js')) };
const rgba = (c) => [c.r, c.g, c.b, c.a];
for (const name of Object.keys(upColor)) {
  if (!name.startsWith('COLOR_')) continue;
  note(`${name} value`, rgba(upColor[name]), rgba(lane[name]));
  note(`${name} frozen`, Object.isFrozen(upColor[name]), Object.isFrozen(lane[name]));
  note(`${name} class`, lane[name] instanceof lane.Color, true);
}
note('color exports', Object.keys(upColor).filter(k => k.startsWith('COLOR_')).length, 9);
{
  const r = rng(11);
  for (let i = 0; i < 300; i++) {
    const [cr, cg, cb, ca, a] = [r(), r() * 4 - 2, r() < 0.1 ? 0 : r(), r(), r() * 3 - 1];
    const upIn = new upMath.Color(cr, cg, cb, ca), laneIn = new lane.Color(cr, cg, cb, ca);
    const u = upColor.color4from3(upIn, a), l = lane.color4from3(laneIn, a);
    note(`color4from3 ${i}`, rgba(u), rgba(l));
    note(`color4from3 ${i} class`, l instanceof lane.Color, true);
    note(`color4from3 ${i} fresh`, l !== laneIn, true);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// pool: upstream's Pool with a ShapePool-like subclass against the lane's pool of the same shape
const { Pool: UpPool } = await upSrc('extras/gizmo/pool.js');
class UpRecordPool extends UpPool {
  next() {
    const item = super.next();
    item.enabled = true;
    return item;
  }

  hide() {
    for (let i = this.count; i < this.items.length; i++) this.items[i].enabled = false;
  }
}
for (let seed = 1; seed <= 40; seed++) {
  const r = rng(seed * 101);
  let upMade = 0, laneMade = 0;
  const upPool = new UpRecordPool(() => ({ id: upMade++, enabled: false }));
  const lanePool = new lane.PoolRecordPool(() => new lane.PoolRecord(laneMade++));
  const state = (p, made) => ({ count: p.count, made, items: p.items.map(i => [i.id, i.enabled]) });
  note(`pool ${seed} fresh`, state(upPool, upMade), state(lanePool, laneMade));
  for (let step = 0; step < 60; step++) {
    const op = r();
    let what;
    let u, l;
    if (op < 0.6) { what = 'next'; u = upPool.next().id; l = lanePool.next().id; } else if (op < 0.75) {
      what = 'hide'; upPool.hide(); lanePool.hide();
    } else if (op < 0.9) { what = 'frame'; upPool.count = 0; lanePool.count = 0; } else if (op < 0.95) {
      what = 'destroy'; upPool.items.length = 0; lanePool.items.length = 0;
    } else { what = 'next x3'; u = [upPool.next().id, upPool.next().id, upPool.next().id];
      l = [lanePool.next().id, lanePool.next().id, lanePool.next().id]; }
    note(`pool ${seed} step ${step} ${what} result`, u, l);
    note(`pool ${seed} step ${step} ${what} state`, state(upPool, upMade), state(lanePool, laneMade));
  }
  // the same record comes back each frame
  upPool.count = 0; lanePool.count = 0;
  const a = lanePool.items.length ? lanePool.next() : null;
  note(`pool ${seed} reuse`, a === null || a === lanePool.items[0], true);
}

// ---------------------------------------------------------------------------------------------------------------
// icon glyphs and shaders
const upGlyphs = await upSrc('extras/gizmo/overlay/icon-glyphs.js');
const upShaders = await upSrc('extras/gizmo/shaders.js');
{
  const kinds = Object.keys(upGlyphs.ICON_GLYPHS);
  note('icon count', lane.ICON_COUNT, kinds.length);
  kinds.forEach((kind, i) => {
    note(`icon ${kind} name`, lane.iconNameAt(i), kind);
    note(`icon ${kind} abi`, lane.iconAbiAt(i), i);
    note(`icon ${kind} glyph`, lane.iconGlyphAt(i), upGlyphs.ICON_GLYPHS[kind]);
  });
  for (const key of ['unlitShader', 'lineBatchShader']) {
    note(`${key} desc`, lane[key], upShaders[key]);
    for (const field of Object.keys(upShaders[key])) note(`${key}.${field}`, lane[key][field], upShaders[key][field]);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// icon textures
const { getIconTextures: upGetIconTextures } = await upSrc('extras/gizmo/overlay/icon-textures.js');
const makeWorld = () => {
  const log = [];
  const images = [], canvases = [];
  globalThis.Image = class {
    constructor() { images.push(this); log.push(['new Image']); }
    set src(v) { log.push(['image.src', v]); this._src = v; }
    get src() { return this._src; }
    set onload(f) { log.push(['image.onload', typeof f]); this._onload = f; }
    get onload() { return this._onload; }
  };
  const world = { log, images, canvases, context: true };
  globalThis.document = {
    createElement(tag) {
      log.push(['createElement', tag]);
      const c = { tag, id: canvases.length };
      Object.defineProperty(c, 'width', { set(v) { log.push(['canvas.width', v]); this._w = v; }, get() { return this._w; } });
      Object.defineProperty(c, 'height', { set(v) { log.push(['canvas.height', v]); this._h = v; }, get() { return this._h; } });
      c.getContext = (kind) => {
        log.push(['getContext', kind]);
        return world.context ? { drawImage: (...a) => log.push(['drawImage', images.indexOf(a[0]), ...a.slice(1)]) } : undefined;
      };
      canvases.push(c);
      return c;
    }
  };
  return world;
};
const makeDevice = () => {
  const handlers = {};
  const base = {
    isWebGPU: false, supportsHtmlTextures: true, texturesToUpload: new Set(), createTextureImpl: () => ({ propertyChanged() {}, destroy() {}, loseContext() {}, initialize() {} }), isWebGL2: true, maxTextureSize: 4096, textureFloatRenderable: true,
    on(name, fn) { (handlers[name] ??= []).push(fn); },
    fire(name) { (handlers[name] ?? []).forEach(f => f()); }
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : (typeof k === 'string' && !/^(then|toJSON)$/.test(k) ? (() => undefined) : undefined)) });
};
const textureFields = (t) => ({
  name: t.name, width: t.width, height: t.height, format: t.format, mipmaps: t.mipmaps, minFilter: t.minFilter,
  magFilter: t.magFilter, addressU: t.addressU, addressV: t.addressV, hasDevice: !!t.device,
  level0: t._levels?.[0]?.id ?? null
});
for (const context of [true, false]) {
  const runs = {};
  for (const [which, get] of [['upstream', upGetIconTextures], ['lane', lane.getIconTextures]]) {
    const world = makeWorld();
    world.context = context;
    const dev = makeDevice(), dev2 = makeDevice();
    const out = { steps: [] };
    const textures = get(dev);
    const list = which === 'lane' ? Array.from(textures) : Object.values(textures);
    out.keys = which === 'lane' ? Array.from({ length: lane.ICON_COUNT }, (_, i) => lane.iconNameAt(i)) : Object.keys(textures);
    out.created = list.map(textureFields);
    out.log0 = world.log.slice();
    out.sameOnSecondCall = get(dev) === textures;
    out.otherDevice = get(dev2) !== textures;
    // decode a few glyphs, destroying one texture first
    list[2].destroy();
    world.images.forEach((im, i) => { if (i < 12) im.onload(); });
    out.afterLoad = list.map(textureFields);
    out.log1 = world.log.slice(out.log0.length);
    dev.fire('destroy');
    out.afterDestroy = list.map(textureFields);
    out.fresh = get(dev) !== textures;
    runs[which] = out;
  }
  for (const k of Object.keys(runs.upstream)) {
    if (k === 'steps') continue;
    note(`icon textures (context ${context}) ${k}`, runs.upstream[k], runs.lane[k]);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// tri data
const { Geometry: UpGeometry } = await upSrc('scene/geometry/geometry.js');
const { TriData: UpTriData } = await upSrc('extras/gizmo/shape/tri-data.js');
const flatTris = (td) => td.tris.flatMap(t => [t.v0.x, t.v0.y, t.v0.z, t.v1.x, t.v1.y, t.v1.z, t.v2.x, t.v2.y, t.v2.z]);
for (let seed = 1; seed <= 120; seed++) {
  const r = rng(seed * 977);
  const vertexCount = 3 + Math.floor(r() * 30);
  const positions = Array.from({ length: vertexCount * 3 }, () => (r() < 0.05 ? 0 : (r() - 0.5) * 20));
  const triCount = Math.floor(r() * 40);
  const indices = Array.from({ length: triCount * 3 }, () => Math.floor(r() * vertexCount));
  const mk = (G) => { const g = new G(); if (seed % 10 !== 0) g.positions = positions; if (seed % 13 !== 0) g.indices = indices; return g; };
  const priority = seed % 3 === 0 ? undefined : Math.floor(r() * 5);
  const u = new UpTriData(mk(UpGeometry), priority), l = new lane.TriData(mk(lane.Geometry), priority);
  note(`tri ${seed} tris`, flatTris(u), Array.from(l.tris.slice(0, l.triCount * 9)));
  note(`tri ${seed} count`, u.tris.length, l.triCount);
  note(`tri ${seed} priority`, u.priority, l.priority);
  note(`tri ${seed} identity transform`, Array.from(u.transform.data), Array.from(l.transform.data));
  for (let k = 0; k < 4; k++) {
    const v = () => [(r() - 0.5) * 10, (r() - 0.5) * 10, (r() - 0.5) * 10];
    const q = () => [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5];
    const [p, e, s] = [v(), q(), v()];
    const mode = k;
    const args = (M) => [mode & 1 ? undefined : new M.Vec3(...p), mode & 2 ? undefined : new M.Quat(...e),
      mode === 3 ? undefined : new M.Vec3(...s)];
    u.setTransform(...args(upMath));
    l.setTransform(...args(lane));
    note(`tri ${seed} transform ${k}`, Array.from(u.transform.data), Array.from(l.transform.data));
  }
  // refilled from another geometry
  const g2 = mk(UpGeometry), g2l = mk(lane.Geometry);
  u.fromGeometry(g2); l.fromGeometry(g2l);
  note(`tri ${seed} refill`, flatTris(u), Array.from(l.tris.slice(0, l.triCount * 9)));
}

console.log(JSON.stringify({ checks, differences: diffs.length }));
for (const d of diffs) console.log(d);
process.exit(diffs.length ? 1 : 0);
