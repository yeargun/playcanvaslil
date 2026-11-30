// Differential test for the camera input core (no upstream test covers these files): upstream's
// src/extras/input/{math,utils,pose,input,sources/virtual-joystick}.js and the lane's src/extras/xinput/ are driven by
// the same seeded script, and every read (fields, return values, return identity, thrown errors, event payloads,
// override dispatch from JavaScript subclasses) is compared bit-exactly (Object.is on every number).
//   node test/lanes/extras/xinput-diff.mjs [build]   (default: .tmp/lanes/extras.mjs, `node scripts/build.mjs --lane extras`)
// The internal names (damp, isTouchPointer, MovementState, VirtualJoystick, appendDelta) are not in the package; the
// test builds test/lanes/extras/xinput-internal.lil into .tmp/lanes/xinput-internal/ first (LILSCRIPT_LANE_COMPILER,
// default ~/eddocu-work/playcanvaslil/lilc; `--no-build` reuses the last one).
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const args = process.argv.slice(2);
const noBuild = args.includes('--no-build');
const buildArg = args.find((a) => !a.startsWith('--'));
const internalDir = join(root, '.tmp/lanes/xinput-internal');
if (!noBuild) {
  const lilc = process.env.LILSCRIPT_LANE_COMPILER ?? join(homedir(), 'eddocu-work/playcanvaslil/lilc');
  const r = spawnSync(lilc, ['test/lanes/extras/xinput-internal.lil', '--config', 'scripts/lanes/extras/dev.toml',
    '--target', 'js-module', '--out-dir', internalDir], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(2); }
  if ((r.stderr ?? '').trim()) console.error(r.stderr.trim());
}

const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = {
  ...(await upSrc('extras/input/input.js')), ...(await upSrc('extras/input/pose.js')),
  ...(await upSrc('extras/input/math.js')), ...(await upSrc('extras/input/utils.js')),
  ...(await upSrc('extras/input/sources/virtual-joystick.js')), ...(await upSrc('core/math/vec3.js'))
};
const lane = { ...(await import(pathToFileURL(join(internalDir, 'extras.lane.js')).href)) };
const pkg = await importLaneBuild(buildArg);
for (const n of ['InputDelta', 'InputFrame', 'InputSource', 'InputConsumer', 'InputController', 'Pose', 'Vec3']) lane[n] = pkg[n];
lane.InternalInputDelta = lane.InputDelta;

// Seeded PRNG (mulberry32) so both sides see the same inputs.
const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const SPECIAL = [0, -0, 1, -1, 360, -360, 720.5, 180, -180, 1e-7, -1e-7, NaN, Infinity, -Infinity, 1e300, 5e-324];
const numFrom = (r) => {
  const k = r();
  if (k < 0.12) return SPECIAL[Math.floor(r() * SPECIAL.length)];
  if (k < 0.5) return (r() - 0.5) * 20;
  if (k < 0.8) return (r() - 0.5) * 1000;
  return Math.round((r() - 0.5) * 100);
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
// Runs `script(pc, log)` on both sides and compares the logs entry by entry.
const both = (name, script) => {
  const run = (pc) => {
    const log = [];
    const rec = (label, fn) => {
      try { log.push([label, fn()]); } catch (err) { log.push([label, 'throws', err.constructor.name]); }
    };
    script(pc, rec);
    return log;
  };
  const a = run(up), b = run(lane);
  if (a.length !== b.length) diffs.push(`${name}: ${a.length} upstream reads, ${b.length} lane reads`);
  for (let i = 0; i < Math.min(a.length, b.length); i++) compare(`${name} ${a[i][0]}`, a[i], b[i]);
};

const vec = (v) => [v.x, v.y, v.z];
const pose = (p) => ({ position: vec(p.position), angles: vec(p.angles), distance: p.distance,
  ranges: [p.pitchRange, p.yawRange, p.xRange, p.yRange, p.zRange].map((r) => [r.x, r.y]) });

// --- damp, isTouchPointer
both('damp', (pc, rec) => {
  const r = rng(1);
  for (let i = 0; i < 2000; i++) {
    const damping = i % 5 ? r() : numFrom(r), dt = i % 7 ? r() * 0.1 : numFrom(r);
    rec(`damp ${i}`, () => pc.damp(damping, dt));
  }
});
both('isTouchPointer', (pc, rec) => {
  for (const t of ['touch', 'pen', 'mouse', '', 'Touch']) rec(t, () => pc.isTouchPointer(t));
});

// --- movementState (upstream: closures over a Map; lane: MovementState with moveX/moveY)
{
  const r = rng(2);
  const script = [];
  for (let i = 0; i < 3000; i++) {
    const k = r();
    script.push([k < 0.25 ? 'down' : k < 0.85 ? 'move' : 'up', Math.floor(r() * 6), numFrom(r), numFrom(r)]);
  }
  const ups = up.movementState(), mine = new lane.MovementState(), down = new Set();
  for (const [i, [op, pointerId, screenX, screenY]] of script.entries()) {
    const event = { pointerId, screenX, screenY };
    if (op === 'down') { ups.down(event); mine.down(pointerId, screenX, screenY); down.add(pointerId); }
    else if (op === 'up') { ups.up(event); mine.up(pointerId); down.delete(pointerId); }
    else {
      const a = ups.move(event);
      const known = mine.move(pointerId, screenX, screenY);
      compare(`movement ${i} ${op} ${pointerId}`, a, [mine.moveX, mine.moveY]);
      compare(`movement ${i} known`, down.has(pointerId), known);
    }
  }
}

// --- VirtualJoystick
both('VirtualJoystick', (pc, rec) => {
  const r = rng(3);
  rec('ctor length', () => pc.VirtualJoystick.length);
  rec('null options', () => new pc.VirtualJoystick(null));
  const sticks = [new pc.VirtualJoystick(), new pc.VirtualJoystick({}), new pc.VirtualJoystick({ range: 30 }),
    new pc.VirtualJoystick({ range: null }), new pc.VirtualJoystick({ range: 0 })];
  for (let i = 0; i < 3000; i++) {
    const j = sticks[i % sticks.length];
    const k = r();
    const x = numFrom(r), y = numFrom(r);
    const out = k < 0.2 ? j.down(x, y) : k < 0.9 ? j.move(x, y) : j.up();
    rec(`stick ${i}`, () => [out, j.value.x, j.value.y, j.value === j.value]);
  }
});

// --- Pose
both('Pose', (pc, rec) => {
  const r = rng(4);
  const V = () => new pc.Vec3(numFrom(r), numFrom(r), numFrom(r));
  rec('ctor length', () => pc.Pose.length);
  rec('method lengths', () => ['copy', 'clone', 'equalsApprox', 'lerp', 'move', 'rotate', 'set', 'look', 'getFocus']
    .map((m) => pc.Pose.prototype[m].length));
  rec('default', () => pose(new pc.Pose()));
  rec('keys', () => Object.keys(new pc.Pose()));
  rec('ctor', () => pose(new pc.Pose(new pc.Vec3(1, 2, 3), new pc.Vec3(10, 20, 30), 5)));
  rec('ctor undefined', () => pose(new pc.Pose(undefined, undefined, undefined)));
  rec('ctor copies', () => { const p = new pc.Vec3(1, 2, 3); const q = new pc.Pose(p); return q.position !== p; });
  const poses = [new pc.Pose(), new pc.Pose(V(), V(), numFrom(r)), new pc.Pose(V(), V(), 3)];
  for (let i = 0; i < 4000; i++) {
    const p = poses[i % poses.length];
    const o = poses[(i + 1) % poses.length];
    const k = Math.floor(r() * 12);
    let ret;
    switch (k) {
      case 0: ret = p.set(V(), V(), numFrom(r)); break;
      case 1: ret = p.copy(o); break;
      case 2: { const c = p.clone(); rec(`clone ${i}`, () => [pose(c), c instanceof pc.Pose, c !== p, c.position !== p.position]); ret = p; break; }
      case 3: rec(`equalsApprox ${i}`, () => [p.equalsApprox(o), p.equalsApprox(p.clone()), p.equalsApprox(o, Math.abs(numFrom(r)))]); ret = p; break;
      case 4: ret = p.lerp(o, poses[(i + 2) % poses.length], r() * 1.4 - 0.2); break;
      case 5: ret = p.lerp(o, poses[(i + 2) % poses.length], r(), r(), numFrom(r)); break;
      case 6: ret = p.move(V()); break;
      case 7: ret = p.rotate(V()); break;
      case 8: ret = p.look(V(), V()); break;
      case 9: { const out = new pc.Vec3(); const f = p.getFocus(out); rec(`getFocus ${i}`, () => [vec(f), f === out, vec(p.getFocus())]); ret = p; break; }
      case 10: { // ranges
        const lo = numFrom(r), hi = numFrom(r);
        [p.pitchRange, p.yawRange, p.xRange, p.yRange, p.zRange][Math.floor(r() * 5)].set(Math.min(lo, hi), Math.max(lo, hi));
        ret = p; break;
      }
      default: ret = p.look(new pc.Vec3(numFrom(r), 0, 0), new pc.Vec3(numFrom(r), numFrom(r), 0)); break;
    }
    rec(`pose ${i} op ${k}`, () => [pose(p), ret === p]);
  }
  // Angles from normal-range inputs too (the special values above saturate quickly to NaN).
  const p = new pc.Pose();
  for (let i = 0; i < 2000; i++) {
    p.rotate(new pc.Vec3((r() - 0.5) * 50, (r() - 0.5) * 50, (r() - 0.5) * 50));
    p.move(new pc.Vec3(r() - 0.5, r() - 0.5, r() - 0.5));
    p.distance = r() * 10;
    if (i % 3 === 0) p.lerp(p, new pc.Pose(new pc.Vec3(r(), r(), r()), new pc.Vec3(r() * 360, r() * 360, r() * 360), r()), r());
    if (i % 5 === 0) p.look(new pc.Vec3(r(), r(), r()), new pc.Vec3(r() * 9, r() * 9, r() * 9));
    rec(`walk ${i}`, () => [pose(p), vec(p.getFocus())]);
  }
});

// --- InputDelta
both('InputDelta', (pc, rec) => {
  const r = rng(5);
  rec('ctor length', () => pc.InputDelta.length);
  rec('bad size', () => new pc.InputDelta(-1));
  rec('string size', () => new pc.InputDelta('3')._value);
  rec('array copy', () => { const a = [1, 2]; const d = new pc.InputDelta(a); return [d._value !== a, d._value]; });
  const deltas = [new pc.InputDelta(3), new pc.InputDelta([0, 0]), new pc.InputDelta(1), new pc.InputDelta([1, -0, NaN, 4])];
  const arr = () => Array.from({ length: Math.floor(r() * 5) }, () => numFrom(r));
  for (let i = 0; i < 5000; i++) {
    const d = deltas[i % deltas.length];
    const o = deltas[Math.floor(r() * deltas.length)];
    const k = Math.floor(r() * 6);
    let ret;
    if (k === 0) ret = d.add(o);
    else if (k === 1) ret = d.append(arr());
    else if (k === 2) ret = d.copy(o);
    else if (k === 3) { rec(`length ${i}`, () => d.length()); ret = d; }
    else if (k === 4) { const v = d.read(); rec(`read ${i}`, () => [v, v !== d._value, Array.isArray(v)]); ret = d; }
    else ret = d.append([numFrom(r), numFrom(r), numFrom(r)]);
    rec(`delta ${i} op ${k}`, () => [d._value, ret === d]);
  }
});
// appendDelta (lane-internal) against upstream's append of the same array.
{
  const r = rng(6);
  for (let n = 1; n <= 4; n++) {
    const a = new up.InputDelta(n), b = new lane.InternalInputDelta(n);
    for (let i = 0; i < 1000; i++) {
      const len = Math.floor(r() * 4);
      const vals = Array.from({ length: len }, () => numFrom(r));
      a.append(vals);
      lane.appendDelta(b, ...vals.map((v) => v), ...Array(3 - Math.min(3, len)).fill(0)).length;
      compare(`appendDelta n=${n} ${i}`, a._value, b._value);
    }
  }
}

// --- InputFrame, InputSource, InputConsumer, InputController
both('InputFrame', (pc, rec) => {
  rec('ctor length', () => pc.InputFrame.length);
  const f = new pc.InputFrame({ move: [0, 0, 0], rotate: 3, one: [5], zero: 0 });
  rec('keys', () => [Object.keys(f), Object.keys(f.deltas), f.deltas.move instanceof pc.InputDelta]);
  f.deltas.move.append([1, 2, 3]);
  f.deltas.rotate.append([-0, NaN, 4]);
  rec('read 1', () => f.read());
  rec('read 2', () => f.read());
  rec('read undefined data', () => Object.keys(new pc.InputFrame().deltas));
});
both('InputSource', (pc, rec) => {
  rec('ctor length', () => pc.InputSource.length);
  rec('method lengths', () => ['on', 'off', 'fire', 'attach', 'detach', 'destroy'].map((m) => pc.InputSource.prototype[m].length));
  const s = new pc.InputSource({ a: [0, 0] });
  rec('instance', () => [s instanceof pc.InputFrame, s._element, Object.keys(s), typeof s._events.on]);
  const got = [];
  const cb = (...xs) => got.push(xs);
  rec('on', () => s.on('x', cb));
  rec('fire', () => s.fire('x', 1, 'two', [3], undefined, 5, 6, 7, 8, 9));
  rec('fire none', () => s.fire('x'));
  rec('got', () => got.map((g) => g.length === 8 ? g : ['len', g.length, g]));
  rec('off', () => s.off('x', cb));
  s.fire('x', 1);
  rec('after off', () => got.length);
  s.on('y', cb);
  const el = { id: 'el' };
  s.deltas.a.append([1, 2]);
  rec('attach', () => [s.attach(el), s._element === el, s.deltas.a._value]);
  rec('reattach (detach reads)', () => [s.attach({ id: 2 }), s.deltas.a._value]);
  s.deltas.a.append([3, 4]);
  rec('detach', () => [s.detach(), s._element, s.deltas.a._value]);
  rec('detach again', () => s.detach());
  rec('destroy', () => [s.destroy(), s._events.hasEvent('y')]);

  // JavaScript subclass overrides are the dispatch targets of attach/detach/destroy.
  const calls = [];
  class Src extends pc.InputSource {
    constructor() { super({ v: [0] }); }
    attach(e) { calls.push('attach'); super.attach(e); }
    detach() { calls.push('detach'); super.detach(); }
    read() { calls.push('read'); return super.read(); }
  }
  const t = new Src();
  t.attach({}); t.attach({}); t.destroy();
  rec('subclass calls', () => calls);
});
both('InputController', (pc, rec) => {
  rec('lengths', () => [pc.InputConsumer.length, pc.InputController.length,
    ['attach', 'detach', 'update', 'destroy'].map((m) => pc.InputController.prototype[m].length),
    pc.InputConsumer.prototype.update.length]);
  const f = new pc.InputFrame({ move: [0, 0, 0] });
  f.deltas.move.append([1, 2, 3]);
  const consumer = new pc.InputConsumer();
  rec('consumer update', () => [consumer.update(f, 0.016), f.deltas.move._value]);
  const c = new pc.InputController();
  rec('controller', () => [c instanceof pc.InputConsumer, c._pose instanceof pc.Pose, Object.keys(c)]);
  f.deltas.move.append([4, 5, 6]);
  rec('controller update', () => { const p = c.update(f, 0.016); return [p === c._pose, f.deltas.move._value]; });
  rec('attach/detach/destroy', () => [c.attach(new pc.Pose()), c.attach(new pc.Pose(), false), c.detach(), c.destroy()]);
  // update() discards through the frame's (overridable) read; destroy() calls the subclass's detach.
  const calls = [];
  class Ctl extends pc.InputController {
    detach() { calls.push('detach'); }
    update(frame, dt) { calls.push('update'); return super.update(frame, dt); }
  }
  const frame = { read: () => { calls.push('frame.read'); return {}; } };
  const k = new Ctl();
  rec('subclass update', () => k.update(frame, 1) === k._pose);
  k.destroy();
  rec('subclass calls', () => calls);
});

for (const d of diffs) console.log(d);
console.log(JSON.stringify({ reads, differences: diffs.length }));
process.exitCode = diffs.length ? 1 : 0;
