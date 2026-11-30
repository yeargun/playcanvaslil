// Differential test for src/extras/renderers/{wide-line,wire-renderer}.lil: upstream's classes and the lane's are
// driven by the same seeded scripts, each in a world of its own core math classes, and everything observable is
// compared bit-exactly (Object.is on every number):
// - WireRenderer: every property read and call on the fake app / scene / immediate / camera / light / entity
//   objects, in order, with their arguments; every vertex the shapes write through upstream's LineWriter (its
//   segment/vertex calls and the final position and color arrays); the debug asserts; thrown errors; the public
//   fields after each call. Random colors, transforms, segment counts, layers and depth modes between calls.
// - WideLine: every return value, thrown error (type and message), getter, packed array (and whether its storage
//   was reused) and _lineChanged notification, over random valid and invalid inputs.
// - The public surface: exports, constant values, constructor and method arity, prototype members and accessors,
//   instance fields and their order.
//   node test/lanes/extras/renderers-diff.mjs [--no-build]
// Builds test/lanes/extras/renderers-internal.lil (development profile, debug kept) into .tmp/lanes/renderers-internal/
// with LILSCRIPT_LANE_COMPILER (default ~/eddocu-work/playcanvaslil/lilc).
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const outDir = join(root, '.tmp/lanes/renderers-internal');
if (!process.argv.includes('--no-build')) {
  const lilc = process.env.LILSCRIPT_LANE_COMPILER ?? join(homedir(), 'eddocu-work/playcanvaslil/lilc');
  const r = spawnSync(lilc, ['test/lanes/extras/renderers-internal.lil', '--config', 'scripts/lanes/extras/dev.toml',
    '--target', 'js-module', '--out-dir', outDir], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) {
    process.stderr.write(r.stdout + r.stderr);
    process.exit(2);
  }
  if ((r.stderr ?? '').trim()) process.stderr.write(r.stderr);
}
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = {
  ...(await upSrc('extras/renderers/wide-line.js')), ...(await upSrc('extras/renderers/wire-renderer.js')),
  ...(await upSrc('core/math/color.js')), ...(await upSrc('core/math/mat4.js')), ...(await upSrc('core/math/quat.js')),
  ...(await upSrc('core/math/vec3.js')), ...(await upSrc('core/shape/bounding-box.js')),
  ...(await upSrc('core/shape/oriented-box.js'))
};
const lane = await import(pathToFileURL(join(outDir, 'extras.lane.js')).href);
// Both worlds write through upstream's LineWriter, the class the real immediate renderer hands out.
const { LineWriter } = await upSrc('scene/immediate/line-writer.js');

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
// Compares two logs entry by entry (a count of checks per number).
const noteLog = (what, a, b) => {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (!same(a[i], b[i])) { note(`${what}[${i}]`, a[i], b[i]); return; }
  }
  checks += n;
};

// ---------------------------------------------------------------------------------------------------------------
// The public surface.
const surface = (m) => {
  const out = {};
  for (const name of ['LINECAP_BUTT', 'LINECAP_ROUND', 'LINECAP_SQUARE', 'LINEJOIN_BEVEL', 'LINEJOIN_MITER', 'LINEJOIN_ROUND']) {
    out[name] = m[name];
  }
  for (const name of ['WideLine', 'WireRenderer']) {
    const C = m[name];
    const proto = {};
    for (const key of Object.getOwnPropertyNames(C.prototype).sort()) {
      if (key.startsWith('_')) continue;
      const d = Object.getOwnPropertyDescriptor(C.prototype, key);
      proto[key] = d.value ? `method/${d.value.length}/${d.value.name}/${d.enumerable}` :
        `accessor/${!!d.get}/${!!d.set}/${d.get?.name}/${d.set?.name ?? ''}/${d.enumerable}`;
    }
    const statics = Object.getOwnPropertyNames(C).filter((k) => !['length', 'name', 'prototype'].includes(k)).sort();
    out[name] = { length: C.length, name: C.name, proto, statics };
  }
  const line = new m.WideLine();
  out.wideLineFields = Object.keys(line);
  const wire = new m.WireRenderer({ scene: { immediate: {} } });
  out.wireFields = Object.keys(wire).filter((k) => !k.startsWith('_'));
  return out;
};
{
  const a = surface(up), b = surface(lane);
  for (const k of Object.keys(a)) note(`surface ${k}`, a[k], b[k]);
}

// ---------------------------------------------------------------------------------------------------------------
// WireRenderer.

// A recorder of property reads and calls on fake host objects. Values are logged as numbers, strings, booleans,
// or tags for the objects the world knows (`#name`), arrays copied.
const makeWorld = (m) => {
  const log = [];
  const tags = new Map();
  const tag = (obj, name) => { tags.set(obj, name); return obj; };
  const enc = (v) => {
    if (v === null || v === undefined || typeof v !== 'object' && typeof v !== 'function') return v === undefined ? '#undefined' : v;
    if (tags.has(v)) return `#${tags.get(v)}`;
    if (v instanceof m.Vec3) return { vec3: [v.x, v.y, v.z] };
    if (v instanceof m.Color) return { color: [v.r, v.g, v.b, v.a] };
    if (v instanceof m.Mat4) return { mat4: Array.from(v.data) };
    if (v instanceof m.Quat) return { quat: [v.x, v.y, v.z, v.w] };
    if (ArrayBuffer.isView(v)) return { typed: Array.from(v) };
    if (Array.isArray(v)) return v.map(enc);
    return `#object`;
  };
  // A proxy logging every read of an own or inherited property and every call of a function read from it.
  const watch = (target, name) => tag(new Proxy(target, {
    get(t, key, receiver) {
      const value = Reflect.get(t, key, receiver);
      if (typeof key === 'symbol') return value;
      log.push(['get', name, key, typeof value === 'function' ? '#function' : enc(value)]);
      if (typeof value !== 'function') return value;
      return function (...args) {
        log.push(['call', name, key, args.map(enc)]);
        return value.apply(this === receiver ? t : this, args);
      };
    },
    set(t, key, value) {
      log.push(['set', name, key, enc(value)]);
      t[key] = value;
      return true;
    }
  }), name);

  // The writer logs its calls (upstream's LineWriter does the writing).
  const writer = new LineWriter();
  const segment = writer.segment, vertex = writer.vertex;
  writer.segment = function (...args) { log.push(['segment', args]); return segment.apply(this, args); };
  writer.vertex = function (...args) { log.push(['vertex', args]); return vertex.apply(this, args); };
  tag(writer, 'writer');
  const batches = [];
  const layers = [tag({ id: 'layer0' }, 'layer0'), tag({ id: 'layer1' }, 'layer1'), tag({ id: 'default' }, 'defaultLayer')];
  const immediate = watch({
    allocateLines(count, color, depthTest, layer) {
      const positions = new Float32Array(count * 3 + 6).fill(-7);
      const colors = new Float32Array(count * 4 + 8).fill(-7);
      batches.push({ positions, colors, first: 1, count });
      writer.reset(positions, colors, 1, count, color);
      return writer;
    }
  }, 'immediate');
  const scene = watch({ immediate, defaultDrawLayer: layers[2] }, 'scene');
  const app = watch({
    scene,
    drawLines() {},
    drawLineArrays() {}
  }, 'app');
  return { m, log, enc, tag, watch, writer, batches, layers, app };
};

// The script: a list of operations of plain data, interpreted in each world.
const genWire = (seed, n) => {
  const r = rng(seed);
  const f = (s = 10) => {
    const x = r();
    if (x < 0.03) return 0;
    if (x < 0.04) return -0;
    if (x < 0.06) return Math.round((r() - 0.5) * s);
    return (r() - 0.5) * s;
  };
  const v3 = (s) => [f(s), f(s), f(s)];
  const dirv = () => (r() < 0.06 ? [0, 0, 0] : r() < 0.15 ? [[1, 0, 0], [0, 1, 0], [0, 0, -1], [0.3, -2, 0]][(r() * 4) | 0] : v3(2));
  const col = () => [r(), r(), r(), r() < 0.5 ? 1 : r()];
  const matSpec = () => {
    const k = r();
    if (k < 0.3) return { trs: [v3(20), [f(1), f(1), f(1), f(1)], [f(3) || 1, f(3) || 1, f(3) || 1]] };
    if (k < 0.5) return { persp: [20 + r() * 120, 0.5 + r() * 2, 0.1 + r(), 5 + r() * 100] };
    if (k < 0.6) return { ortho: [-1 - r() * 5, 1 + r() * 5, -1 - r() * 5, 1 + r() * 5, 0.1, 10 + r() * 50] };
    return { raw: Array.from({ length: 16 }, () => f(4)) };
  };
  const points = (count) => Array.from({ length: count }, () => v3(10));
  const ops = [];
  for (let i = 0; i < n; i++) {
    const k = r();
    if (k < 0.04) ops.push({ op: 'color', c: col() });
    else if (k < 0.07) ops.push({ op: 'transform', m: r() < 0.4 ? null : matSpec() });
    else if (k < 0.09) ops.push({ op: 'segments', s: r() < 0.2 ? Math.floor(r() * 5) : r() < 0.5 ? 3 + Math.floor(r() * 40) : 1 + r() * 30 });
    else if (k < 0.1) ops.push({ op: 'depthTest', b: r() < 0.5 });
    else if (k < 0.11) ops.push({ op: 'layer', l: r() < 0.4 ? null : (r() * 2) | 0 });
    else {
      const shapes = ['line', 'lines', 'linesPacked', 'polyline', 'loop', 'boxMinMax', 'box', 'sphere', 'circle',
        'cylinder', 'capsule', 'cone', 'plane', 'point', 'arrow', 'axes', 'frustum', 'light'];
      const op = shapes[(r() * shapes.length) | 0];
      switch (op) {
        case 'line': ops.push({ op, a: [v3(10), v3(10)] }); break;
        case 'lines': {
          const count = r() < 0.1 ? 3 : 2 * (1 + ((r() * 4) | 0));
          ops.push({ op, p: points(count), c: r() < 0.5 ? Array.from({ length: count }, col) : undefined });
          break;
        }
        case 'linesPacked': {
          const count = r() < 0.08 ? 3 : 2 * (1 + ((r() * 4) | 0));
          ops.push({ op, p: points(count).flat(), c: r() < 0.5 ? Array.from({ length: count }, col).flat() : undefined, typed: r() < 0.5 });
          break;
        }
        case 'polyline': case 'loop': {
          const count = (r() * 7) | 0;
          ops.push({ op, p: points(count), c: r() < 0.5 ? Array.from({ length: count }, col) : undefined });
          break;
        }
        case 'boxMinMax': ops.push({ op, a: [v3(10), v3(10)] }); break;
        case 'box': ops.push({ op, oriented: r() < 0.5, center: v3(10), he: v3(4), m: matSpec() }); break;
        case 'sphere': ops.push({ op, a: [v3(10), f(5)] }); break;
        case 'circle': case 'plane': ops.push({ op, a: [v3(10), dirv(), f(5)] }); break;
        case 'cylinder': case 'capsule': ops.push({ op, a: [v3(10), r() < 0.08 ? 'same' : v3(10), f(3)] }); break;
        case 'cone': ops.push({ op, a: [v3(10), dirv(), r() < 0.1 ? 89.95 + r() : r() * 90, f(10)] }); break;
        case 'point': ops.push({ op, a: [v3(10), f(2)] }); break;
        case 'arrow': ops.push({ op, a: [v3(10), r() < 0.06 ? 'same' : v3(10)] }); break;
        case 'axes': ops.push({ op, m: matSpec(), size: f(3) }); break;
        case 'frustum': ops.push({
          op, camera: r() < 0.6, m: r() < 0.5 ? { persp: [20 + r() * 120, 0.5 + r() * 2, 0.1 + r(), 5 + r() * 100] } : matSpec(),
          calcProjection: r() < 0.3, calcTransform: r() < 0.3, pos: v3(20), rot: [f(1), f(1), f(1), f(1)]
        }); break;
        case 'light': ops.push({
          op, type: ['omni', 'spot', 'directional', 'point', undefined][(r() * 5) | 0], c: col(), range: f(10),
          angle: r() * 100, pos: v3(10), up: dirv(), size: r() < 0.3 ? undefined : f(5)
        }); break;
      }
    }
  }
  return ops;
};

const buildMat = (m, spec) => {
  const mat = new m.Mat4();
  if (spec.trs) {
    const q = new m.Quat(...spec.trs[1]).normalize();
    mat.setTRS(new m.Vec3(...spec.trs[0]), q, new m.Vec3(...spec.trs[2]));
  } else if (spec.persp) mat.setPerspective(...spec.persp);
  else if (spec.ortho) mat.setOrtho(...spec.ortho);
  else mat.data.set(spec.raw);
  return mat;
};

// Runs one operation in a world; returns what it observed.
const runWire = (w, wire, o) => {
  const { m } = w;
  const V = (a) => new m.Vec3(...a);
  w.log.length = 0;
  w.batches.length = 0;
  const errors = [];
  const consoleError = console.error;
  console.error = (...args) => errors.push(args.map(w.enc));
  let thrown = null;
  try {
    switch (o.op) {
      case 'color': wire.color = new m.Color(...o.c); break;
      case 'transform': wire.transform = o.m ? buildMat(m, o.m) : null; break;
      case 'segments': wire.segments = o.s; break;
      case 'depthTest': wire.depthTest = o.b; break;
      case 'layer': wire.layer = o.l === null ? null : w.layers[o.l]; break;
      case 'line': case 'boxMinMax': wire[o.op](V(o.a[0]), V(o.a[1])); break;
      case 'lines': case 'polyline': case 'loop': {
        const positions = w.tag(o.p.map(V), 'inputPositions');
        const colors = o.c ? w.tag(o.c.map((c) => new m.Color(...c)), 'inputColors') : undefined;
        if (colors) wire[o.op](positions, colors);
        else wire[o.op](positions);
        break;
      }
      case 'linesPacked': {
        const positions = w.tag(o.typed ? new Float32Array(o.p) : o.p.slice(), 'inputPositions');
        const colors = o.c ? w.tag(o.typed ? new Float32Array(o.c) : o.c.slice(), 'inputColors') : undefined;
        wire.linesPacked(positions, colors);
        break;
      }
      case 'box': {
        let box;
        if (o.oriented) {
          box = new m.OrientedBox(buildMat(m, o.m));
          box.halfExtents.set(...o.he);
        } else box = new m.BoundingBox(V(o.center), V(o.he));
        wire.box(box);
        break;
      }
      case 'sphere': case 'point': wire[o.op](V(o.a[0]), o.a[1]); break;
      case 'circle': case 'plane': wire[o.op](V(o.a[0]), V(o.a[1]), o.a[2]); break;
      case 'cylinder': case 'capsule': {
        const start = V(o.a[0]);
        wire[o.op](start, o.a[1] === 'same' ? start : V(o.a[1]), o.a[2]);
        break;
      }
      case 'cone': wire.cone(V(o.a[0]), V(o.a[1]), o.a[2], o.a[3]); break;
      case 'arrow': {
        const from = V(o.a[0]);
        wire.arrow(from, o.a[1] === 'same' ? from.clone() : V(o.a[1]));
        break;
      }
      case 'axes': wire.axes(buildMat(m, o.m), o.size); break;
      case 'frustum': {
        const matrix = buildMat(m, o.m);
        if (!o.camera) { wire.frustum(matrix); break; }
        const entity = w.watch({
          getPosition: () => V(o.pos),
          getRotation: () => new m.Quat(...o.rot).normalize()
        }, 'cameraEntity');
        const camera = { projectionMatrix: matrix, entity };
        if (o.calcProjection) camera.calculateProjection = (mat, view) => { mat.data[0] *= 1.25; mat.data[9] += view + 0.5; };
        if (o.calcTransform) camera.calculateTransform = (mat, view) => { mat.setTRS(V(o.pos), new m.Quat(...o.rot).normalize(), V([1, 2, 3])); mat.data[12] += view; };
        wire.frustum(w.watch(camera, 'camera'));
        break;
      }
      case 'light': {
        const color = w.tag(new m.Color(...o.c), 'lightColor');
        const entity = w.watch({ getPosition: () => V(o.pos), up: V(o.up) }, 'lightEntity');
        const light = w.watch({ entity, color, type: o.type, range: o.range, outerConeAngle: o.angle }, 'light');
        if (o.size === undefined) wire.light(light);
        else wire.light(light, o.size);
        break;
      }
    }
  } catch (e) {
    thrown = e?.constructor?.name ?? String(e);
  } finally {
    console.error = consoleError;
  }
  const t = wire.transform;
  return {
    log: w.log.slice(),
    batches: w.batches.map((b) => ({ count: b.count, positions: Array.from(b.positions), colors: Array.from(b.colors) })),
    cursor: w.writer._cursor,
    errors,
    thrown,
    fields: {
      color: [wire.color.r, wire.color.g, wire.color.b, wire.color.a],
      layer: w.enc(wire.layer),
      depthTest: wire.depthTest,
      segments: wire.segments,
      transform: t ? Array.from(t.data) : t
    }
  };
};

const wireStats = { ops: 0, segments: 0 };
for (let seed = 1; seed <= 60; seed++) {
  const ops = genWire(seed, 120);
  const wu = makeWorld(up), wl = makeWorld(lane);
  wu.log.length = 0;
  wl.log.length = 0;
  const wireU = new up.WireRenderer(wu.app);
  const wireL = new lane.WireRenderer(wl.app);
  noteLog(`seed ${seed} constructor log`, wu.log, wl.log);
  for (let i = 0; i < ops.length; i++) {
    const a = runWire(wu, wireU, ops[i]), b = runWire(wl, wireL, ops[i]);
    const what = `seed ${seed} op ${i} ${ops[i].op}`;
    noteLog(`${what} log`, a.log, b.log);
    note(`${what} batches`, a.batches.length, b.batches.length);
    for (let j = 0; j < a.batches.length; j++) {
      note(`${what} batch ${j} count`, a.batches[j].count, b.batches[j]?.count);
      noteLog(`${what} batch ${j} positions`, a.batches[j].positions, b.batches[j]?.positions ?? []);
      noteLog(`${what} batch ${j} colors`, a.batches[j].colors, b.batches[j]?.colors ?? []);
      wireStats.segments += a.batches[j].count / 2;
    }
    note(`${what} cursor`, a.cursor, b.cursor);
    noteLog(`${what} asserts`, a.errors, b.errors);
    note(`${what} thrown`, a.thrown, b.thrown);
    note(`${what} fields`, a.fields, b.fields);
    wireStats.ops++;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// WideLine.

const genLine = (seed, n) => {
  const r = rng(seed);
  const num = () => {
    const k = r();
    if (k < 0.04) return [NaN, Infinity, -Infinity, -0, -1, '1', null, undefined, true][(r() * 9) | 0];
    return k < 0.2 ? Math.round(r() * 5) : r() * 4;
  };
  const arr = (len, gen) => Array.from({ length: len }, gen);
  const packed = (len, gen) => {
    const k = r();
    const a = arr(len, gen);
    return k < 0.4 ? { typed: a } : { array: a };
  };
  const ops = [];
  for (let i = 0; i < n; i++) {
    const k = r();
    const pts = r() < 0.08 ? (r() * 2) | 0 : 2 + ((r() * 5) | 0);
    const len = (c) => (r() < 0.06 ? pts * c + 1 : pts * c);
    const colors = () => {
      const x = r();
      if (x < 0.25) return undefined;
      if (x < 0.45) return { color: [r(), r(), r(), r()] };
      if (x < 0.5) return [null, 3, 'red'][(r() * 3) | 0];
      return packed(len(3), () => r());
    };
    const widths = () => {
      const x = r();
      if (x < 0.25) return undefined;
      if (x < 0.5) return num();
      return packed(len(1), () => (r() < 0.05 ? num() : r() * 3));
    };
    if (k < 0.3) ops.push({ op: 'set', p: r() < 0.05 ? [null, undefined, 5, 'abc'][(r() * 4) | 0] : packed(len(3), () => (r() - 0.5) * 10), c: colors(), w: widths() });
    else if (k < 0.4) ops.push({ op: 'setPositions', p: packed(len(3), () => (r() - 0.5) * 10) });
    else if (k < 0.5) ops.push({ op: 'setColors', c: colors() });
    else if (k < 0.6) ops.push({ op: 'setWidths', w: widths() });
    else if (k < 0.65) ops.push({ op: 'renderer', on: r() < 0.6 });
    else {
      const prop = ['join', 'cap', 'closed', 'dashLength', 'gapLength', 'dashOffset'][(r() * 6) | 0];
      let value;
      if (prop === 'join' || prop === 'cap') value = r() < 0.75 ? (r() * 3) | 0 : [3, -1, 1.5, NaN, '1', null, Infinity][(r() * 7) | 0];
      else if (prop === 'closed') value = [true, false, 0, 1, '', 'x', null, undefined, {}][(r() * 9) | 0];
      else value = r() < 0.15 ? [NaN, Infinity, -1, -0, '2', null][(r() * 6) | 0] : (r() - 0.2) * 5;
      ops.push({ op: 'style', prop, value });
    }
  }
  return ops;
};

const toInput = (m, v) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    if (v.color) return new m.Color(...v.color);
    if (v.typed) return new Float32Array(v.typed);
    if (v.array) return v.array.slice();
  }
  return v;
};

const runLine = (m, line, renderer, o) => {
  let result, thrown = null;
  const before = { p: line._positions, c: line._colors, w: line._widths };
  const calls = renderer.calls.length;
  try {
    switch (o.op) {
      case 'set': {
        const args = [toInput(m, o.p)];
        if (o.c !== undefined || o.w !== undefined) args.push(o.c === undefined ? undefined : toInput(m, o.c));
        if (o.w !== undefined) args.push(toInput(m, o.w));
        result = line.set(...args) === line;
        break;
      }
      case 'setPositions': result = line.setPositions(toInput(m, o.p)) === line; break;
      case 'setColors': result = line.setColors(toInput(m, o.c)) === line; break;
      case 'setWidths': result = line.setWidths(toInput(m, o.w)) === line; break;
      case 'renderer':
        line._renderer = o.on ? renderer : null;
        line._rendererIndex = o.on ? 4 : -1;
        break;
      case 'style': line[o.prop] = o.value; result = line[o.prop]; break;
    }
  } catch (e) {
    thrown = `${e.constructor.name}: ${e.message}`;
  }
  return {
    result, thrown,
    notified: renderer.calls.slice(calls).map((x) => x === line),
    reused: [line._positions === before.p, line._colors === before.c, line._widths === before.w],
    positions: Array.from(line._positions), colors: Array.from(line._colors), widths: Array.from(line._widths),
    state: [line.pointCount, line.renderer === renderer, line.renderer === null, line.join, line.cap, line.closed,
      line.dashLength, line.gapLength, line.dashOffset, line._rendererIndex]
  };
};

const lineStats = { ops: 0 };
for (let seed = 1; seed <= 200; seed++) {
  const ops = genLine(seed * 7919, 80);
  const lu = new up.WideLine(), ll = new lane.WideLine();
  const ru = { calls: [], _lineChanged(l) { this.calls.push(l); } };
  const rl = { calls: [], _lineChanged(l) { this.calls.push(l); } };
  for (let i = 0; i < ops.length; i++) {
    const a = runLine(up, lu, ru, ops[i]), b = runLine(lane, ll, rl, ops[i]);
    const what = `line seed ${seed} op ${i} ${ops[i].op}${ops[i].prop ? ' ' + ops[i].prop : ''}`;
    for (const k of Object.keys(a)) note(`${what} ${k}`, a[k], b[k]);
    lineStats.ops++;
  }
}

console.log(JSON.stringify({ wire: wireStats, wideLine: lineStats, checks, differences: diffs.length }));
for (const d of diffs.slice(0, 40)) console.log(d);
process.exit(diffs.length ? 1 : 0);
