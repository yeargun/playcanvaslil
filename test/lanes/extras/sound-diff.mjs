// Differential test for platform/sound (SoundManager, Sound, SoundInstance, SoundInstance3d, Listener): one seeded
// script drives upstream's classes and the lane's against a recording fake Web Audio API. Every observable read is
// compared bit-exactly (Object.is on numbers): each node created, every method call and AudioParam/field write on it,
// in order, the instance getters after every step (volume, pitch, loop, currentTime, duration, startTime, the play
// state flags, 3D distances and model), the events fired (play, pause, resume, stop, end) and the callbacks.
// The fake context's clock advances with the script, `onended` is fired by the script, and the context's resume and
// suspend promises settle between steps.
//   node test/lanes/extras/sound-diff.mjs [build]   (default: .tmp/lanes/extras.mjs)
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
for (const k of ['window', 'document', 'navigator']) {
  Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : dom.window[k], configurable: true, writable: true });
}

let log = [];
let ids = 0;
let ctx = null;
const num = (v) => (typeof v === 'number' ? (Object.is(v, -0) ? '-0' : Number.isNaN(v) ? 'NaN' : v) : v);
const tag = (v) => (v && typeof v === 'object' && '_id' in v ? `#${v._id}` : num(v));

// A recording object: plain fields log their writes, methods log their calls.
function recorder(kind, fields, methods) {
  const o = { _id: ids++, _kind: kind };
  log.push(['create', kind, o._id]);
  for (const [k, init] of Object.entries(fields)) {
    let v = init;
    Object.defineProperty(o, k, { enumerable: true, get: () => v, set: (x) => { log.push(['set', o._id, k, tag(x)]); v = x; } });
  }
  for (const [k, impl] of Object.entries(methods)) {
    o[k] = (...args) => { log.push(['call', o._id, k, ...args.map(tag)]); return impl ? impl(...args) : undefined; };
  }
  return o;
}
const param = (name, value) => recorder(`param:${name}`, { value }, { setValueAtTime: null, linearRampToValueAtTime: null });
const node = (kind, fields = {}, methods = {}) => recorder(kind, fields, { connect: null, disconnect: null, ...methods });

class FakeAudioContext {
  constructor() {
    Object.assign(this, recorder('context', {}, {}));
    this.state = ctx?.initialState ?? 'running';
    this.sampleRate = 44100;
    this.currentTime = 0;
    this.destination = node('destination');
    const l = node('listener', {}, { setPosition: null, setOrientation: null });
    for (const k of ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ']) l[k] = param(k, 0);
    this.listener = l;
    ctx.instance = this;
  }
  createGain() { log.push(['createGain']); const g = node('gain'); g.gain = param('gain', 1); return g; }
  createPanner() {
    log.push(['createPanner']);
    const p = node('panner', { maxDistance: 10000, refDistance: 1, rolloffFactor: 1, distanceModel: 'inverse' }, { setPosition: null });
    for (const k of ['positionX', 'positionY', 'positionZ']) p[k] = param(k, 0);
    return p;
  }
  createBufferSource() {
    log.push(['createBufferSource']);
    const s = node('source', { buffer: null, loop: false, loopStart: 0, loopEnd: 0, onended: null }, { start: null, stop: null });
    s.playbackRate = param('playbackRate', 1);
    ctx.sources.push(s);
    return s;
  }
  createBuffer(c, l, r) { log.push(['createBuffer', c, l, r]); return { _id: ids++, duration: l / r }; }
  resume() { log.push(['context.resume']); return Promise.resolve().then(() => { this.state = 'running'; }); }
  suspend() { log.push(['context.suspend']); return Promise.resolve().then(() => { this.state = 'suspended'; }); }
  close() { log.push(['context.close']); return Promise.resolve(); }
}
globalThis.AudioContext = FakeAudioContext;

const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = { ...(await upSrc('platform/sound/manager.js')), ...(await upSrc('platform/sound/sound.js')),
  ...(await upSrc('platform/sound/instance.js')), ...(await upSrc('platform/sound/instance3d.js')),
  ...(await upSrc('core/math/vec3.js')), ...(await upSrc('core/math/mat4.js')) };
const lane = await importLaneBuild(process.argv[2]);
const { Debug } = await upSrc('core/debug.js');
for (const k of Object.getOwnPropertyNames(Debug)) if (typeof Debug[k] === 'function') Debug[k] = () => {};

const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

const read = (inst) => {
  const out = {};
  for (const k of ['volume', 'pitch', 'loop', 'currentTime', 'duration', 'startTime', 'isPlaying', 'isPaused',
    'isStopped', 'isSuspended']) out[k] = num(inst[k]);
  if ('maxDistance' in inst) {
    for (const k of ['maxDistance', 'refDistance', 'rollOffFactor', 'distanceModel']) out[k] = num(inst[k]);
    out.position = [inst.position.x, inst.position.y, inst.position.z].map(num);
    out.velocity = [inst.velocity.x, inst.velocity.y, inst.velocity.z].map(num);
  }
  return out;
};

async function session(pc, seed) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  log = []; ids = 0;
  ctx = { sources: [], initialState: r() < 0.3 ? 'suspended' : 'running' };
  const manager = new pc.SoundManager();
  log.push(['manager', manager.volume, manager.suspended]);
  const sounds = [new pc.Sound({ duration: 2.5 }), new pc.Sound({ duration: 0.75 }), new pc.Sound(null)];
  log.push(['sounds', ...sounds.map((s) => num(s.duration))]);
  const instances = [];
  const settle = async () => { for (let i = 0; i < 4; i++) await null; };

  for (let step = 0; step < 600; step++) {
    const k = r();
    if (manager.context) manager.context.currentTime += r() * 0.4;
    try {
      if (k < 0.08 || instances.length === 0) {
        const opts = {};
        if (r() < 0.5) opts.volume = pick([0, 0.5, 1, 2]);
        if (r() < 0.5) opts.pitch = pick([0.5, 1, 1.5]);
        if (r() < 0.4) opts.loop = r() < 0.5;
        if (r() < 0.3) opts.startTime = pick([0, 0.2, 1.1]);
        if (r() < 0.3) opts.duration = pick([0.3, 1, 5]);
        const three = r() < 0.5;
        if (three) {
          if (r() < 0.5) opts.position = new pc.Vec3(r() * 10, 1, -2);
          if (r() < 0.4) opts.maxDistance = pick([5, 100]);
          if (r() < 0.4) opts.refDistance = pick([0.5, 2]);
          if (r() < 0.4) opts.rollOffFactor = pick([0, 3]);
          if (r() < 0.4) opts.distanceModel = pick(['linear', 'inverse', 'exponential']);
        }
        const n = instances.length;
        for (const ev of ['onPlay', 'onPause', 'onResume', 'onStop', 'onEnd']) if (r() < 0.5) opts[ev] = () => log.push([ev, n]);
        const inst = three ? new pc.SoundInstance3d(manager, pick(sounds), opts) : new pc.SoundInstance(manager, pick(sounds), opts);
        for (const ev of ['play', 'pause', 'resume', 'stop', 'end']) inst.on(ev, () => log.push(['event', ev, n]));
        instances.push(inst);
      } else {
        const inst = pick(instances);
        const op = pick(['play', 'play', 'pause', 'resume', 'stop', 'volume', 'pitch', 'loop', 'currentTime', 'startTime',
          'duration', 'sound', 'ended', 'ended', 'external', 'clearExternal', 'pos', 'vel', 'dist', 'model', 'mvol',
          'suspend', 'mresume', 'listener']);
        if (op === 'play' || op === 'pause' || op === 'resume' || op === 'stop') log.push([op, inst[op]()]);
        else if (op === 'volume') inst.volume = pick([0, 0.25, 1, -1, 3]);
        else if (op === 'pitch') inst.pitch = pick([0.01, 0.5, 2]);
        else if (op === 'loop') inst.loop = r() < 0.5;
        else if (op === 'currentTime') inst.currentTime = pick([0, 0.4, 1.7, 9]);
        else if (op === 'startTime') inst.startTime = pick([0, 0.3]);
        else if (op === 'duration') inst.duration = pick([0.2, 1.5, 10]);
        else if (op === 'sound') inst.sound = pick(sounds);
        else if (op === 'ended') { const s = pick(ctx.sources.length ? ctx.sources : [null]); s?.onended?.({ target: s }); }
        else if (op === 'external') { const a = node('extA'), b = node('extB'); inst.setExternalNodes(a, r() < 0.5 ? b : undefined); log.push(['ext', inst.getExternalNodes().map(tag)]); }
        else if (op === 'clearExternal') inst.clearExternalNodes();
        else if (op === 'pos' && 'position' in inst && 'maxDistance' in inst) inst.position = new pc.Vec3(r(), -r(), 3);
        else if (op === 'vel' && 'maxDistance' in inst) inst.velocity = new pc.Vec3(1, 2, 3);
        else if (op === 'dist' && 'maxDistance' in inst) { inst.maxDistance = pick([1, 50]); inst.refDistance = pick([0.1, 4]); inst.rollOffFactor = pick([0.5, 2]); }
        else if (op === 'model' && 'maxDistance' in inst) inst.distanceModel = pick(['linear', 'inverse', 'exponential', 'bogus']);
        else if (op === 'mvol') manager.volume = pick([0, 0.5, 1, 1.5]);
        else if (op === 'suspend') manager.suspend();
        else if (op === 'mresume') manager.resume();
        else if (op === 'listener') {
          manager.listener.setPosition(new pc.Vec3(r(), 2, r()));
          const m = new pc.Mat4().setFromEulerAngles(r() * 90, r() * 90, 0);
          manager.listener.setOrientation(m);
          log.push(['listener', manager.listener.getPosition().x, manager.listener.getOrientation().data[0]].map(num));
        }
      }
    } catch (e) {
      log.push(['throws', e.constructor.name, e.message]);
    }
    await settle();
    log.push(['manager', num(manager.volume), manager.suspended]);
    log.push(['read', ...instances.map(read)]);
  }
  manager.destroy();
  await settle();
  return log;
}

let reads = 0, differences = 0;
if (process.env.SOUND_DIFF_STATS) { const a = await session(up, 1); const c = {}; for (const e of a) { const k = e[0] === "call" ? `call.${e[2]}` : e[0]; c[k] = (c[k] ?? 0) + 1; } console.log(c); }
for (const seed of [1, 5, 77, 500, 4242]) {
  const a = await session(up, seed), b = await session(lane, seed);
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    reads++;
    const x = JSON.stringify(a[i]), y = JSON.stringify(b[i]);
    if (x !== y) {
      if (differences < 8) console.error(`seed ${seed} #${i}\n  upstream ${x?.slice(0, 700)}\n  lane     ${y?.slice(0, 700)}`);
      differences++;
    }
  }
}
console.log(JSON.stringify({ reads, differences }));
process.exit(differences ? 1 : 0);
