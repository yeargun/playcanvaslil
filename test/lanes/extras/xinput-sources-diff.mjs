// Differential test for the camera input sources and controllers (upstream tests cover only two cases of two
// sources): upstream's src/extras/input/{sources,controllers}/*.js and the lane's src/extras/xinput/ are driven by the
// same seeded script, and every observation is compared bit-exactly (Object.is on every number): read() frames, the
// raw delta values, fired events and their payloads, every call the sources make on the element, the window and the
// events (listener type, argument count, options, identity on removal, pointer capture and lock, preventDefault,
// stopPropagation), public getters, thrown errors, Pose results of the controllers frame by frame, and the dispatch to
// JavaScript subclass overrides.
//   node test/lanes/extras/xinput-sources-diff.mjs [build]   (default: .tmp/lanes/extras.mjs, `node scripts/build.mjs --lane extras`)
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = {};
for (const p of ['sources/keyboard-mouse-source', 'sources/multi-touch-source', 'sources/single-gesture-source',
  'sources/dual-gesture-source', 'sources/gamepad-source', 'controllers/fly-controller', 'controllers/focus-controller',
  'controllers/orbit-controller', 'input', 'pose']) Object.assign(up, await upSrc(`extras/input/${p}.js`));
Object.assign(up, await upSrc('core/math/vec2.js'), await upSrc('core/math/vec3.js'));
const pkg = await importLaneBuild(process.argv[2]);
const NAMES = ['KeyboardMouseSource', 'MultiTouchSource', 'SingleGestureSource', 'DualGestureSource', 'GamepadSource',
  'FlyController', 'FocusController', 'OrbitController', 'InputFrame', 'InputSource', 'InputController', 'Pose', 'Vec2', 'Vec3'];
const lane = {};
for (const n of NAMES) {
  if (!pkg[n]) throw new Error(`lane build has no ${n}`);
  lane[n] = pkg[n];
}

// Seeded PRNG (mulberry32) so both sides see the same inputs.
const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const SPECIAL = [0, -0, 1, -1, 0.5, -0.5, 360, -180, 1e-7, NaN, Infinity, -Infinity, 1e300, 5e-324];
const pick = (r, xs) => xs[Math.floor(r() * xs.length)];
const numFrom = (r, special = 0.08) => {
  const k = r();
  if (k < special) return pick(r, SPECIAL);
  if (k < 0.6) return Math.round(r() * 1000) - 100;
  return (r() - 0.5) * 2000;
};

// Structural, bit-exact comparison.
const same = (a, b, seen = new Map()) => {
  if (typeof a === 'number' || typeof b === 'number') return Object.is(a, b);
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (seen.get(a) === b) return true;
  seen.set(a, b);
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return ka.every((k) => same(a[k], b[k], seen));
};
const show = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' && !Number.isFinite(x)) || Object.is(x, -0) ? String(Object.is(x, -0) ? '-0' : x) : x);

let reads = 0;
const diffs = [];
const compare = (label, a, b) => {
  reads++;
  if (!same(a, b) && diffs.length < 40) diffs.push(`${label}: upstream ${show(a)}, lane ${show(b)}`);
};

// --- A scripted DOM: elements, the window and the document record every call the sources make on them.
const capOf = (o) => typeof o === 'object' && o !== null ? !!o.capture : !!o;
class FakeTarget {
  constructor(name, log) { this.name = name; this.log = log; this.listeners = []; }
  addEventListener(type, fn, ...rest) {
    this.log.push(['add', this.name, type, typeof fn, arguments.length, show(rest)]);
    this.listeners.push({ type, fn, capture: capOf(rest[0]) });
  }
  removeEventListener(type, fn, ...rest) {
    this.log.push(['remove', this.name, type, typeof fn, arguments.length, show(rest)]);
    const i = this.listeners.findIndex((x) => x.type === type && x.fn === fn && x.capture === capOf(rest[0]));
    if (i < 0) this.log.push(['remove misses', this.name, type]);
    else this.listeners.splice(i, 1);
  }
  dispatch(type, event) {
    for (const x of this.listeners.filter((l) => l.type === type)) x.fn(event);
  }
}
class FakeElement extends FakeTarget {
  setPointerCapture(...a) { this.log.push(['setPointerCapture', this.name, ...a]); }
  releasePointerCapture(...a) { this.log.push(['releasePointerCapture', this.name, ...a]); }
  requestPointerLock(...a) { this.log.push(['requestPointerLock', this.name, a.length]); }
}

const POINTER_TYPES = ['mouse', 'touch', 'pen', 'touch', 'mouse', 'touch', '', undefined];
const POINTER_EVENTS = ['pointerdown', 'pointermove', 'pointermove', 'pointermove', 'pointerup', 'pointercancel',
  'pointerleave', 'lostpointercapture'];
const KEY_CODES = ['KeyA', 'KeyZ', 'KeyM', 'KeyW', 'KeyS', 'Digit0', 'Digit9', 'Digit5', 'ArrowUp', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Keya', 'Key',
  'KeyAA', 'Digit', 'DigitX', 'Digit10', 'Enter', '', undefined, 'AltLeft', 'Numpad1', 'Key[', 'Key@', 'Digit/'];
const LAYOUTS = {
  SingleGestureSource: ['joystick', 'touch', 'touch', 'joystick', 'joystick-touch'],
  DualGestureSource: ['joystick-touch', 'touch-joystick', 'joystick-joystick', 'touch-touch', 'joystick',
    'touchjoystick', 'joy', 'foo']
};

// Installs the scripted globals for one side's run and returns the environment.
const makeEnv = (log) => {
  const win = new FakeTarget('window', log);
  win.innerWidth = 800;
  const doc = { pointerLockElement: null };
  let time = 1e6;
  globalThis.window = win;
  globalThis.document = doc;
  Date.now = () => time;
  return {
    win, doc,
    advance: (dt) => { time += dt; },
    element: (name) => new FakeElement(name, log),
    event: (type, fields) => ({
      type, ...fields,
      preventDefault: () => log.push(['preventDefault', type]),
      stopPropagation: () => log.push(['stopPropagation', type])
    })
  };
};
const realNow = Date.now;
const savedGlobals = { window: globalThis.window, document: globalThis.document };
// GamepadSource polls `navigator.getGamepads()`; no pads unless a test installs some.
let pads = [];
const nav = globalThis.navigator;
const navDesc = Object.getOwnPropertyDescriptor(nav, 'getGamepads');
Object.defineProperty(nav, 'getGamepads', { value: () => pads, configurable: true });

// Runs `script(pc, rec, env, log)` on both sides and compares the logs entry by entry. `rec` records a value (or the
// error it throws); the environment records the calls made on it into the same log.
const both = (name, script) => {
  const run = (pc) => {
    const log = [];
    const env = makeEnv(log);
    const rec = (label, fn) => {
      try { log.push([label, fn()]); } catch (err) { log.push([label, 'throws', err.constructor.name]); }
    };
    try { script(pc, rec, env, log); } catch (err) { log.push(['script throws', err.constructor.name, err.message]); }
    return log;
  };
  const a = run(up), b = run(lane);
  if (a.length !== b.length) diffs.push(`${name}: ${a.length} upstream log entries, ${b.length} lane`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) compare(`${name} #${i} ${a[i][0]}`, a[i], b[i]);
};

const vec2 = (v) => [v.x, v.y];
const vec = (v) => [v.x, v.y, v.z];
const pose = (p) => ({ position: vec(p.position), angles: vec(p.angles), distance: p.distance,
  ranges: [p.pitchRange, p.yawRange, p.xRange, p.yRange, p.zRange].map(vec2) });
const deltaValues = (s) => Object.fromEntries(Object.entries(s.deltas).map(([k, d]) => [k, d._value.slice()]));
const publicKeys = (o) => Object.keys(o).filter((k) => !k.startsWith('_'));
const protoMembers = (C) => Object.getOwnPropertyNames(C.prototype).filter((n) => !n.startsWith('_')).sort()
  .map((n) => {
    const d = Object.getOwnPropertyDescriptor(C.prototype, n);
    return [n, typeof d.value, d.value?.length ?? null, typeof d.get, typeof d.set, d.enumerable];
  });

// --- Surface: arity, prototype members, statics, public instance fields.
both('surface', (pc, rec) => {
  for (const n of NAMES.slice(0, 8)) {
    const C = pc[n];
    rec(`${n} length`, () => C.length);
    rec(`${n} proto`, () => protoMembers(C));
    rec(`${n} statics`, () => Object.keys(C));
    rec(`${n} instance`, () => { const x = new C(); return [publicKeys(x), x instanceof pc.InputSource, x instanceof pc.InputController]; });
  }
  rec('keyCode', () => [pc.KeyboardMouseSource.keyCode, Object.keys(pc.KeyboardMouseSource.keyCode)]);
  rec('keyCode frozen', () => Object.isFrozen(pc.KeyboardMouseSource.keyCode));
  rec('buttonCode', () => [pc.GamepadSource.buttonCode, Object.keys(pc.GamepadSource.buttonCode)]);
  rec('deltas', () => ['KeyboardMouseSource', 'MultiTouchSource', 'SingleGestureSource', 'DualGestureSource', 'GamepadSource']
    .map((n) => deltaValues(new pc[n]())));
});

// --- Constructors and options.
both('constructors', (pc, rec) => {
  rec('kms null options', () => new pc.KeyboardMouseSource(null));
  rec('kms {}', () => typeof new pc.KeyboardMouseSource({}));
  rec('kms pointerLock', () => typeof new pc.KeyboardMouseSource({ pointerLock: 1 }));
  for (const layout of [undefined, null, '', 0, 'joystick-touch', 'touch-touch', 'touch-joystick', 'foo', 5, {}]) {
    rec(`dual ${show(layout)}`, () => { const d = new pc.DualGestureSource(layout); return [d.layout, deltaValues(d)]; });
  }
  // A subclass whose read() does not reach the joysticks constructs with any layout.
  class Dual extends pc.DualGestureSource { read() { return { sub: true }; } }
  rec('dual subclass', () => new Dual('touch-touch').layout);
  rec('single layout', () => { const s = new pc.SingleGestureSource(); return [s.layout, s.joystick === s.joystick, vec2(s.joystick.value)]; });
});

// --- Pointer, wheel, key, blur and context menu events on each source, with reads, attach/detach and layouts.
const driveSource = (name, seed, steps, opts = {}) => both(`${name} ${seed}`, (pc, rec, env, log) => {
  const r = rng(seed);
  const C = pc[name];
  const s = opts.make ? opts.make(pc) : new C(opts.args);
  const els = [env.element('el1'), env.element('el2')];
  const other = env.element('other');
  let el = els[0];
  for (const ev of ['joystick:position', 'joystick:position:left', 'joystick:position:right']) {
    s.on(ev, (...args) => log.push(['fired', ev, args.length, args[0], args[0]?.length]));
  }
  rec('attach', () => s.attach(el));
  const P = () => r() < 0.85 ? Math.round(r() * 900) - 50 : numFrom(r);
  for (let i = 0; i < steps; i++) {
    env.advance(r() < 0.7 ? Math.floor(r() * 400) : Math.floor(r() * 3000));
    const k = r();
    if (k < 0.55) {
      const type = pick(r, POINTER_EVENTS);
      const target = r() < 0.9 ? el : other;
      const fields = {
        pointerId: Math.floor(r() * 4), pointerType: pick(r, opts.pointerTypes ?? POINTER_TYPES),
        button: Math.floor(r() * 6) - 1, clientX: P(), clientY: P(), screenX: P(), screenY: P(),
        movementX: numFrom(r), movementY: numFrom(r), target
      };
      // mostly the attached element; sometimes an element the source is no longer attached to
      const at = r() < 0.95 ? el : pick(r, els);
      rec(`${type} ${i}`, () => at.dispatch(type, env.event(type, fields)));
    } else if (k < 0.6) {
      rec(`wheel ${i}`, () => el.dispatch('wheel', env.event('wheel', { deltaY: numFrom(r) })));
    } else if (k < 0.62) {
      rec(`contextmenu ${i}`, () => el.dispatch('contextmenu', env.event('contextmenu', {})));
    } else if (k < 0.72) {
      const kk = r();
      if (kk < 0.1) rec(`blur ${i}`, () => env.win.dispatch('blur', env.event('blur', {})));
      else {
        const type = kk < 0.6 ? 'keydown' : 'keyup';
        rec(`${type} ${i}`, () => env.win.dispatch(type, env.event(type, { code: pick(r, KEY_CODES) })));
      }
    } else if (k < 0.84) {
      rec(`read ${i}`, () => s.read());
    } else if (k < 0.87) {
      env.doc.pointerLockElement = pick(r, [el, null, other]);
    } else if (k < 0.89) {
      const kk = r();
      if (kk < 0.4) rec(`detach ${i}`, () => [s.detach(), deltaValues(s)]);
      else { el = pick(r, els); rec(`attach ${i}`, () => s.attach(el)); }
    } else if (k < 0.92 && LAYOUTS[name]) {
      const layout = pick(r, LAYOUTS[name]);
      rec(`layout ${i}`, () => { s.layout = layout; return [s.layout, deltaValues(s)]; });
    } else if (k < 0.94) {
      env.win.innerWidth = pick(r, [800, 300, 1600, 0]);
    } else {
      rec(`deltas ${i}`, () => deltaValues(s));
    }
    if (i % 50 === 0) {
      rec(`state ${i}`, () => [deltaValues(s), s._element?.name ?? s._element, ...(opts.state ? opts.state(s) : [])]);
    }
  }
  rec('listeners before destroy', () => [...els, other].map((e) => e.listeners.length));
  rec('destroy', () => s.destroy());
  rec('after destroy', () => [deltaValues(s), s._element, [...els, other].map((e) => e.listeners.length),
    env.win.listeners.length, ...(opts.state ? opts.state(s) : [])]);
  rec('fire after destroy', () => s.fire('joystick:position', [1, 2, 3, 4]));
});

const joystickState = (s) => [s.layout, vec2(s.joystick.value)];
const dualState = (s) => [s.layout, vec2(s.leftJoystick.value), vec2(s.rightJoystick.value)];
for (const seed of [11, 12, 13]) driveSource('KeyboardMouseSource', seed, 3000);
driveSource('KeyboardMouseSource', 14, 3000, { args: { pointerLock: true } });
driveSource('KeyboardMouseSource', 15, 2000, { args: { pointerLock: false } });
for (const seed of [21, 22, 23]) driveSource('MultiTouchSource', seed, 3000);
driveSource('MultiTouchSource', 24, 3000, { pointerTypes: ['touch', 'touch', 'pen', 'touch', 'mouse'] });
for (const seed of [31, 32, 33]) driveSource('SingleGestureSource', seed, 3000, { state: joystickState });
driveSource('SingleGestureSource', 34, 3000, { state: joystickState, pointerTypes: ['touch', 'pen', 'touch'] });
for (const seed of [41, 42, 43]) driveSource('DualGestureSource', seed, 3000, { state: dualState });
driveSource('DualGestureSource', 44, 3000, { state: dualState, pointerTypes: ['touch', 'touch', 'pen'] });
driveSource('DualGestureSource', 45, 2000, { state: dualState, args: 'joystick-touch' });

// Double taps at the edges of DOUBLE_TAP_VARIANCE (100 px²) and DOUBLE_TAP_THRESHOLD (250 ms).
both('double taps', (pc, rec, env) => {
  const r = rng(46);
  for (const n of ['SingleGestureSource', 'DualGestureSource']) {
    const s = new pc[n]();
    const el = env.element(n);
    s.attach(el);
    let x = 100, y = 100;
    for (let i = 0; i < 600; i++) {
      env.advance(pick(r, [0, 1, 249, 250, 251, 100, 400]));
      [x, y] = r() < 0.2 ? [Math.round(r() * 900), Math.round(r() * 900)] :
        pick(r, [[x, y], [x + 6, y + 8], [x + 10, y], [x + 9.99, y], [x, y - 10.01], [x + 7, y + 7], [x + 8, y + 6.5]]);
      const f = { pointerId: i % 3, pointerType: 'touch', clientX: x, clientY: y, screenX: x, screenY: y, target: el };
      el.dispatch('pointerdown', env.event('pointerdown', f));
      el.dispatch('pointerup', env.event('pointerup', f));
      if (r() < 0.3) rec(`${n} read ${i}`, () => s.read());
    }
    rec(`${n} final`, () => s.read());
  }
});

// A layout that is not a string: upstream tests it with indexOf on every event (and throws).
both('dual non-string layout', (pc, rec, env) => {
  const s = new pc.DualGestureSource();
  const el = env.element('el');
  s.attach(el);
  for (const layout of [5, null, { indexOf: (x, from) => (from === undefined ? 0 : -1), length: 3 }, ['joystick'], 'touch-joystick']) {
    rec(`set ${show(layout)}`, () => { s.layout = layout; return s.layout === layout; });
    for (const [i, x] of [[1, 100], [2, 700]].entries()) {
      const f = { pointerId: x[0], pointerType: 'touch', clientX: x[1], clientY: 10, screenX: x[1], screenY: 10, target: el };
      rec(`down ${i}`, () => el.dispatch('pointerdown', env.event('pointerdown', f)));
      rec(`move ${i}`, () => el.dispatch('pointermove', env.event('pointermove', { ...f, clientX: x[1] + 30, screenX: x[1] + 30 })));
      rec(`up ${i}`, () => el.dispatch('pointerup', env.event('pointerup', f)));
    }
    rec('read', () => s.read());
  }
});

// --- JavaScript subclasses: attach/detach/read/fire/destroy overrides are the dispatch targets.
both('source subclasses', (pc, rec, env, log) => {
  const make = (Base, args) => class extends Base {
    constructor() { super(args); }
    attach(e) { log.push(['sub attach', e.name]); super.attach(e); }
    detach() { log.push(['sub detach']); super.detach(); }
    read() { const v = super.read(); log.push(['sub read', v]); return v; }
    fire(...a) { log.push(['sub fire', a]); super.fire(...a); }
  };
  for (const n of ['KeyboardMouseSource', 'MultiTouchSource', 'SingleGestureSource', 'DualGestureSource', 'GamepadSource']) {
    const S = make(pc[n]);
    const s = new S();
    const el = env.element(n);
    s.attach(el);
    s.attach(el);
    const f = { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100, screenX: 100, screenY: 100, target: el };
    el.dispatch('pointerdown', env.event('pointerdown', f));
    el.dispatch('pointermove', env.event('pointermove', { ...f, clientX: 150, screenX: 150 }));
    el.dispatch('pointerup', env.event('pointerup', f));
    if ('layout' in s) s.layout = 'touch-touch';
    rec(`${n} read`, () => s.read());
    rec(`${n} destroy`, () => s.destroy());
  }
});

// --- GamepadSource over a stubbed navigator.getGamepads (the button deltas land on the InputDelta object).
both('GamepadSource', (pc, rec) => {
  const r = rng(51);
  try {
    const s = new pc.GamepadSource();
    const pad = (mapping, nAxes, nButtons) => ({
      mapping,
      axes: Array.from({ length: nAxes }, () => r() < 0.9 ? r() * 2 - 1 : numFrom(r)),
      buttons: Array.from({ length: nButtons }, () => ({ pressed: r() < 0.9 ? r() < 0.4 : pick(r, [undefined, 1, 0, 'x', null]) }))
    });
    for (let i = 0; i < 3000; i++) {
      const k = r();
      if (k < 0.7) {
        pads = Array.from({ length: Math.floor(r() * 4) }, () => {
          const kk = r();
          if (kk < 0.1) return null;
          if (kk < 0.15) return pad('', 4, 17);
          if (kk < 0.2) return pad('standard', 3, 17);
          if (kk < 0.25) return pad('standard', 4, 11);
          return pad('standard', 4 + Math.floor(r() * 3), 12 + Math.floor(r() * 6));
        });
      }
      rec(`read ${i}`, () => [s.read(), Object.entries(s.deltas.buttons).filter(([key]) => key !== '_value'), deltaValues(s)]);
    }
    rec('destroy', () => s.destroy());
  } finally {
    pads = [];
  }
});

// --- Controllers: attach/update/detach over many seeded frames.
const driveController = (name, seed, frames, special) => both(`${name} ${seed}`, (pc, rec) => {
  const r = rng(seed);
  const n = () => special ? numFrom(r, 0.03) : (r() - 0.5) * 20;
  const V = () => new pc.Vec3(n(), n(), n());
  const c = new pc[name]();
  const frame = new pc.InputFrame({ move: [0, 0, 0], rotate: [0, 0] });
  const start = new pc.Pose(V(), new pc.Vec3(r() * 90 - 45, r() * 360 - 180, 0), Math.abs(n()) + 1);
  rec('attach', () => c.attach(start, r() < 0.5));
  rec('first', () => pose(c._pose));
  for (let i = 0; i < frames; i++) {
    const k = r();
    frame.deltas.move.append([n() * 0.1, n() * 0.1, (r() - 0.5) * 0.2]);
    frame.deltas.rotate.append([n(), n()]);
    if (k < 0.85) {
      const dt = r() < 0.95 ? r() * 0.05 : pick(r, [0, -0.01, 1, 10, NaN]);
      rec(`update ${i}`, () => { const p = c.update(frame, dt); return [pose(p), p === c._pose]; });
    } else if (k < 0.88) {
      rec(`detach ${i}`, () => [c.detach(), pose(c._pose)]);
      const p = new pc.Pose(V(), new pc.Vec3(r() * 180 - 90, r() * 720 - 360, r() * 10), Math.abs(n()));
      if (r() < 0.3) p.look(V(), V());
      rec(`reattach ${i}`, () => [c.attach(p, r() < 0.5), pose(c._pose)]);
    } else if (k < 0.92 && 'pitchRange' in c) {
      const lo = -r() * 90, hi = r() * 90;
      const which = pick(r, name === 'OrbitController' ? ['pitchRange', 'yawRange', 'zoomRange'] : ['pitchRange', 'yawRange']);
      rec(`set ${which} ${i}`, () => {
        c[which] = which === 'zoomRange' ? new pc.Vec2(r() * 2, 5 + r() * 20) : new pc.Vec2(lo, hi);
        return [vec2(c[which]), pose(c._pose), c[which] === c[which]];
      });
    } else if (k < 0.94) {
      for (const d of ['rotateDamping', 'moveDamping', 'zoomDamping', 'focusDamping']) {
        if (d in c) c[d] = pick(r, [0.98, 0.9, 0, 0.5, 0.999, 1]);
      }
      if ('horizontalPan' in c) c.horizontalPan = r() < 0.5;
    } else {
      rec(`frame read ${i}`, () => frame.read());
    }
    if ('complete' in c) rec(`complete ${i}`, () => c.complete());
    if (i % 100 === 0) {
      rec(`getters ${i}`, () => ['pitchRange', 'yawRange', 'zoomRange'].filter((g) => g in c).map((g) => vec2(c[g])));
    }
  }
  rec('destroy', () => [c.destroy(), pose(c._pose)]);
});
for (const name of ['FlyController', 'OrbitController', 'FocusController']) {
  driveController(name, 61, 4000, false);
  driveController(name, 62, 4000, false);
  driveController(name, 63, 2000, true);
}
both('OrbitController horizontalPan', (pc, rec) => {
  const r = rng(64);
  const c = new pc.OrbitController();
  c.horizontalPan = true;
  c.attach(new pc.Pose(new pc.Vec3(1, 2, 3), new pc.Vec3(-30, 45, 0), 10), false);
  const frame = new pc.InputFrame({ move: [0, 0, 0], rotate: [0, 0] });
  for (let i = 0; i < 2000; i++) {
    frame.deltas.move.append([r() - 0.5, r() - 0.5, (r() - 0.5) * 0.1]);
    frame.deltas.rotate.append([(r() - 0.5) * 10, (r() - 0.5) * 10]);
    if (i % 300 === 0) c.horizontalPan = !c.horizontalPan;
    rec(`update ${i}`, () => pose(c.update(frame, r() * 0.03)));
  }
});

// Controllers subclassed from JavaScript, and fed a plain frame object.
both('controller subclasses', (pc, rec, env, log) => {
  for (const n of ['FlyController', 'OrbitController', 'FocusController']) {
    class Ctl extends pc[n] {
      attach(p, s) { log.push(['sub attach', s]); super.attach(p, s); }
      detach() { log.push(['sub detach']); super.detach(); }
      update(frame, dt) { log.push(['sub update', dt]); return super.update(frame, dt); }
    }
    const c = new Ctl();
    c.attach(new pc.Pose(new pc.Vec3(0, 1, 5), new pc.Vec3(10, 20, 0), 4));
    const frame = { read: () => { log.push(['frame read']); return { move: [0.1, 0.2, 0.05], rotate: [3, -2] }; } };
    for (let i = 0; i < 20; i++) rec(`${n} update ${i}`, () => { const p = c.update(frame, 0.016); return [pose(p), p === c._pose]; });
    rec(`${n} missing deltas`, () => c.update({ read: () => ({}) }, 0.016));
    rec(`${n} destroy`, () => c.destroy());
    rec(`${n} attach smooth=undefined`, () => [c.attach(new pc.Pose(), undefined), pose(c._pose)]);
    rec(`${n} attach smooth=0`, () => [c.attach(new pc.Pose(new pc.Vec3(1, 1, 1)), 0), pose(c._pose)]);
  }
});

Date.now = realNow;
if (navDesc) Object.defineProperty(nav, 'getGamepads', navDesc); else delete nav.getGamepads;
globalThis.window = savedGlobals.window;
globalThis.document = savedGlobals.document;
for (const d of diffs) console.log(d);
console.log(JSON.stringify({ reads, differences: diffs.length }));
process.exitCode = diffs.length ? 1 : 0;
