// Differential test for src/extras/render-passes/camera-frame-effect.lil and the effects in src/extras/effects/
// (cas, color-enhance, color-lut, fringing, grading, vignette): upstream's classes and the lane's are driven by the
// same seeded scripts, each on a NullGraphicsDevice of its own world, and everything observable is compared
// exactly (Object.is on every number):
// - the declarations and derived names (id, slot, glsl, wgsl, debugViews, chunkName, entryPoint, defineName,
//   requires, getChunk for both languages) of the built-in effects and of base effects with random ids (acronyms,
//   digits, mixed case) and random options;
// - after random parameters and update(): active, cameraJitter, rendersSky, cameraExposureScale, _ownsPasses,
//   buildKey, every _defines entry in order, _definesVersion, and every ScopeId#setValue made by _bindUniforms
//   (name and value, typed arrays element by element);
// - setDefine sequences, the colorLUT texture warnings (Debug.warnOnce arguments), the constructor asserts,
//   JavaScript subclasses overriding the getters and createPasses/destroyPasses, destroy and _attach/_detach.
//   node test/lanes/extras/effects-diff.mjs [build]   (default .tmp/lane-extras.mjs)
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const lane = await importLaneBuild(process.argv[2] ?? join(root, '.tmp/lane-extras.mjs'));
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = {
  ...(await upSrc('extras/render-passes/camera-frame-effect.js')),
  ...(await upSrc('extras/effects/cas/cas-effect.js')),
  ...(await upSrc('extras/effects/color-enhance/color-enhance-effect.js')),
  ...(await upSrc('extras/effects/color-lut/color-lut-effect.js')),
  ...(await upSrc('extras/effects/fringing/fringing-effect.js')),
  ...(await upSrc('extras/effects/grading/grading-effect.js')),
  ...(await upSrc('extras/effects/vignette/vignette-effect.js')),
  ...(await upSrc('platform/graphics/null/null-graphics-device.js')),
  ...(await upSrc('core/debug.js'))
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
// Runs `fn` in both worlds and compares what it returns.
const both = (what, fn) => note(what, fn(up, 0), fn(lane, 1));
const attempt = (fn) => {
  try {
    return fn();
  } catch (e) {
    return { threw: e.constructor.name };
  }
};

// User objects shared by both worlds (textures, camera frames) are told apart by a label.
const snapshot = (v) => {
  if (ArrayBuffer.isView(v)) return { typed: v.constructor.name, values: Array.from(v) };
  if (v && typeof v === 'object') return { object: v.label ?? '?' };
  return v;
};

// Every device a world creates, its ScopeId#setValue calls logged.
const logs = [[], []];
const devices = worlds.map((w, i) => {
  const device = new w.NullGraphicsDevice({ width: 64, height: 64 });
  const scopeIdProto = Object.getPrototypeOf(device.scope.resolve('probe'));
  const setValue = scopeIdProto.setValue;
  scopeIdProto.setValue = function (value) {
    logs[i].push([this.name, snapshot(value)]);
    return setValue.call(this, value);
  };
  return device;
});

// Debug.assert and Debug.warnOnce, logged per world.
const debugLogs = [[], []];
worlds.forEach((w, i) => {
  for (const name of ['assert', 'warnOnce']) {
    w.Debug[name] = (...args) => debugLogs[i].push([name, ...args.map(snapshot)]);
  }
});
const takeDebug = (i) => debugLogs[i].splice(0);

const state = (effect, i) => {
  logs[i].length = 0;
  effect._bindUniforms();
  return {
    active: effect.active,
    cameraJitter: effect.cameraJitter,
    rendersSky: effect.rendersSky,
    cameraExposureScale: effect.cameraExposureScale,
    ownsPasses: effect._ownsPasses,
    buildKey: effect.buildKey(),
    defines: [...effect._defines.entries()].map(([k, v]) => [k, snapshot(v)]),
    definesVersion: effect._definesVersion,
    uniforms: logs[i].splice(0),
    debug: takeDebug(i)
  };
};

// Private names (`_foo`) are internal and redesigned, except the ones upstream's CameraFrame and compose pass read.
const sharedPrivate = new Set(['_defines', '_definesVersion', '_uid', '_ownsPasses', '_bindUniforms', '_attach', '_detach']);
const publicKey = (k) => !k.startsWith('_') || sharedPrivate.has(k);

const declarations = (effect) => ({
  id: effect.id,
  slot: effect.slot,
  glsl: effect.glsl,
  wgsl: effect.wgsl,
  debugViews: effect.debugViews,
  chunkName: effect.chunkName,
  entryPoint: effect.entryPoint,
  defineName: effect.defineName,
  requires: effect.requires,
  chunkGlsl: effect.getChunk('glsl'),
  chunkWgsl: effect.getChunk('wgsl'),
  keys: Object.keys(effect).filter(publicKey)
});

// ---------------------------------------------------------------------------------------------------------------
// Surface: arity and prototype members.
for (const name of ['CameraFrameEffect', 'CasEffect', 'ColorEnhanceEffect', 'ColorLutEffect', 'FringingEffect', 'GradingEffect', 'VignetteEffect']) {
  both(`${name}.length`, (w) => w[name].length);
  both(`${name}.prototype`, (w) => Object.getOwnPropertyNames(w[name].prototype).filter(publicKey).sort());
  both(`${name}.prototype descriptors`, (w) => Object.getOwnPropertyNames(w[name].prototype).filter(publicKey).sort().map((n) => {
    const d = Object.getOwnPropertyDescriptor(w[name].prototype, n);
    return [n, typeof d.get, typeof d.set, typeof d.value];
  }));
}

// ---------------------------------------------------------------------------------------------------------------
// Built-in effects with random parameters.
const random = rng(1234);
const pick = (list) => list[Math.floor(random() * list.length)];
const num = (lo, hi) => (random() < 0.1 ? pick([0, -0, lo, hi]) : lo + (hi - lo) * random());
const texture = (n) => (random() < 0.3 ? pick([null, undefined]) : {
  label: `tex${n}`, name: random() < 0.2 ? undefined : `lut${n}`,
  width: pick([256, 64]), height: pick([16, 64]), srgb: random() < 0.7, mipmaps: random() < 0.3,
  minFilter: pick([0, 1, 2]), magFilter: pick([0, 1])
});
const cameraFrame = () => pick([null, undefined, {}, { hdrFormat: 7 }, { hdrFormat: 12 }, { hdrFormat: undefined }]);

const scripts = {
  CasEffect: (p) => ({ sharpness: num(0, 1), cameraFrame: p.cameraFrame }),
  ColorEnhanceEffect: () => ({ shadows: num(-3, 3), highlights: num(-3, 3), vibrance: num(-1, 1), midtones: num(-1, 1), dehaze: num(-1, 1) }),
  ColorLutEffect: (p) => ({ texture: p.tex1, texture2: p.tex2, intensity: num(0, 1), intensity2: num(0, 1), blend: num(0, 1) }),
  FringingEffect: () => ({ intensity: num(0, 100) }),
  GradingEffect: () => ({ brightness: num(0, 3), contrast: num(0.5, 1.5), saturation: num(0, 2) }),
  VignetteEffect: () => ({ intensity: num(0, 1), inner: num(0, 3), outer: num(0, 3), curvature: num(0.01, 10) })
};
for (const [name, script] of Object.entries(scripts)) {
  const effects = worlds.map((w, i) => new w[name](devices[i]));
  both(`${name} declarations`, (w, i) => declarations(effects[i]));
  both(`${name} initial`, (w, i) => state(effects[i], i));
  for (let round = 0; round < 200; round++) {
    const shared = { cameraFrame: cameraFrame(), tex1: texture(round), tex2: texture(round + 1000) };
    const params = script(shared);
    params.enabled = random() < 0.8;
    const color = [num(0, 1), num(0, 1), num(0, 1)];
    const mixer = [0, 1, 2].map(() => [num(-2, 2), num(-2, 2), num(-2, 2)]);
    effects.forEach((effect) => {
      Object.assign(effect, params);
      if (name === 'GradingEffect') {
        effect.tint.set(...color);
        effect.mixerRed.set(...mixer[0]);
        effect.mixerGreen.set(...mixer[1]);
        effect.mixerBlue.set(...mixer[2]);
      } else if (name === 'VignetteEffect') {
        effect.color.set(...color);
      }
    });
    both(`${name} round ${round}`, (w, i) => {
      const r = attempt(() => effects[i].update());
      return { r, ...state(effects[i], i) };
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Base effects: random ids and options, derived names, setDefine and setUniform sequences.
const idChars = 'abcxyzABCXYZ019_';
const randomId = () => {
  if (random() < 0.15) return pick(['colorEnhance', 'colorLUT', 'ssao', 'dynamicSky', 'HDRBloom', 'a1B', 'aBcD', 'ABC', 'x', 'lensFlare2D']);
  let s = '';
  const n = 1 + Math.floor(random() * 10);
  for (let k = 0; k < n; k++) s += pick(idChars);
  return s;
};
const values = [true, false, null, undefined, 0, 1, '', 'x', 2.5, -0, NaN];
for (let round = 0; round < 500; round++) {
  const id = randomId();
  const options = random() < 0.2 ? undefined : {};
  if (options) {
    if (random() < 0.7) options.slot = pick(['scene', 'hdr', 'ldr', null, undefined]);
    if (random() < 0.6) options.glsl = pick(['g', '', null]);
    if (random() < 0.6) options.wgsl = pick(['w', '', null]);
    if (random() < 0.3) options.debugViews = pick([[], ['a'], ['a', 'b']]);
    if (random() < 0.3) options.chunkName = pick(['myChunkPS', null]);
    if (random() < 0.3) options.entryPoint = pick(['myEntry', null]);
    if (random() < 0.3) options.requires = pick([[], ['depth'], ['sceneColorHalf', 'prepassDepth']]);
  }
  const effects = worlds.map((w, i) => new w.CameraFrameEffect(devices[i], id, options && { ...options }));
  both(`base ${round} declarations`, (w, i) => ({ ...declarations(effects[i]), debug: takeDebug(i) }));
  const ops = [];
  for (let k = 0; k < 20; k++) {
    ops.push(random() < 0.6 ? ['define', pick(['A', 'B', 'C']), pick(values)] : ['uniform', pick(['u0', 'u1', 'u2', 'u3']), pick([1, 2.5, new Float32Array([random(), random()])])]);
  }
  both(`base ${round} ops`, (w, i) => {
    for (const [op, name, value] of ops) {
      if (op === 'define') effects[i].setDefine(name, value);
      else effects[i].setUniform(name, value);
    }
    return state(effects[i], i);
  });
}

// Constructor asserts and missing arguments.
both('asserts', (w, i) => {
  const a = new w.CameraFrameEffect(devices[i]);
  const b = new w.CameraFrameEffect(null, 'x');
  const c = new w.CameraFrameEffect(devices[i], '');
  return { a: a.id, b: b.device, c: c.id, debug: takeDebug(i).map((call) => [call[0], !!call[1], call[2]]) };
});

// Read-only declarations.
both('read-only', (w, i) => {
  const effect = new w.CameraFrameEffect(devices[i], 'grain');
  return ['id', 'slot', 'glsl', 'wgsl', 'debugViews', 'chunkName', 'entryPoint', 'defineName', 'requires', 'active', '_ownsPasses']
    .map((n) => attempt(() => { effect[n] = 'x'; return 'ok'; }));
});

// JavaScript subclasses: getter overrides, pass ownership, destroy order, attach/detach.
both('subclass', (w, i) => {
  const events = [];
  class Custom extends w.CameraFrameEffect {
    lighting = false;

    constructor() {
      super(devices[i], 'custom', { slot: 'hdr' });
    }

    get requires() {
      return [this.lighting ? 'prepassDepth' : 'depth'];
    }

    get active() {
      return this.enabled && this.lighting;
    }

    get cameraJitter() {
      return 0.5;
    }

    createPasses() {
      events.push('create');
    }

    destroyPasses() {
      events.push('destroyPasses');
    }
  }
  class Plain extends w.CameraFrameEffect {}
  const effect = new Custom();
  const out = { requires: effect.requires, active: effect.active, jitter: effect.cameraJitter, owns: effect._ownsPasses };
  effect.lighting = true;
  out.requires2 = effect.requires;
  out.active2 = effect.active;
  out.plainOwns = new Plain(devices[i], 'plain')._ownsPasses;
  const frame = { removeEffect: (e) => events.push(['remove', e === effect]) };
  effect._attach(frame);
  out.attached = effect.cameraFrame === frame;
  effect.destroy();
  out.device = effect.device;
  out.attachedAfter = effect.cameraFrame === frame;
  effect._detach();
  out.detached = effect.cameraFrame;
  out.uidStep = new Plain(devices[i], 'u2')._uid - new Plain(devices[i], 'u1')._uid;
  out.events = events;
  takeDebug(i);
  return out;
});

console.log(JSON.stringify({ checks, differences: diffs.length }));
for (const d of diffs) console.log(d);
process.exit(diffs.length ? 1 : 0);
