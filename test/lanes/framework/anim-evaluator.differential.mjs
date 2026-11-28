// Differential test: upstream's anim evaluator vs the framework lane build on seeded random input.
// Every float is compared with Object.is (bit-exact up to NaN payloads); event logs compare name and payload.
//   node test/lanes/framework/anim-evaluator.differential.mjs [--build <lane.mjs>] [--seeds N]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const lane = await import(pathToFileURL(resolve(root, arg('--build', '.tmp/lanes/framework/framework.mjs'))).href);
const up = `${pathToFileURL(resolve(root, 'upstream/engine/src/framework/anim/evaluator')).href}/`;
const upstream = {};
for (const [file, name] of [['anim-data', 'AnimData'], ['anim-curve', 'AnimCurve'], ['anim-cache', 'AnimCache'],
  ['anim-events', 'AnimEvents'], ['anim-snapshot', 'AnimSnapshot'], ['anim-track', 'AnimTrack'], ['anim-clip', 'AnimClip'],
  ['anim-target', 'AnimTarget'], ['anim-target-value', 'AnimTargetValue'], ['anim-evaluator', 'AnimEvaluator']]) {
  upstream[name] = (await import(`${up}${file}.js`))[name];
}
const seeds = Number(arg('--seeds', 300));

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let checks = 0;
function same(a, b, where) {
  checks++;
  if (Array.isArray(a) || ArrayBuffer.isView(a)) {
    if (a.length !== b.length) throw new Error(`${where}: length ${a.length} vs ${b.length}`);
    for (let i = 0; i < a.length; i++) same(a[i], b[i], `${where}[${i}]`);
  } else if (a && typeof a === 'object') {
    same(Object.keys(a).sort().join(), Object.keys(b).sort().join(), `${where} keys`);
    for (const k of Object.keys(a)) if (k !== 'track') same(a[k], b[k], `${where}.${k}`);
  } else if (!Object.is(a, b)) throw new Error(`${where}: ${a} vs ${b}`);
}

// A random track description, built identically on both sides.
function randomTrack(r) {
  const nInputs = 1 + Math.floor(r() * 3);
  const inputs = [];
  for (let i = 0; i < nInputs; i++) {
    const n = Math.floor(r() * 6);
    const keys = [];
    let t = r() < 0.2 ? -r() : 0;
    for (let k = 0; k < n; k++) { keys.push(t); t += r() < 0.15 ? 0 : r() * 0.7; }
    inputs.push(r() < 0.5 ? keys : Float32Array.from(keys));
  }
  const curves = [];
  const outputs = [];
  const nCurves = 1 + Math.floor(r() * 4);
  for (let c = 0; c < nCurves; c++) {
    const input = Math.floor(r() * nInputs);
    const interp = Math.floor(r() * 3);
    const comp = [1, 3, 4][Math.floor(r() * 3)];
    const keys = Math.max(inputs[input].length, 1);
    const values = [];
    for (let i = 0; i < keys * comp * (interp === 2 ? 3 : 1); i++) values.push(r() * 4 - 2);
    outputs.push({ comp, values: r() < 0.5 ? values : Float32Array.from(values) });
    curves.push({ paths: [`node${c % 3}/graph/${comp === 4 ? 'localRotation' : 'localPosition'}`], input, output: c, interp });
  }
  const duration = r() < 0.1 ? 0 : 0.5 + r() * 3;
  const events = [];
  for (let e = Math.floor(r() * 5); e > 0; e--) events.push({ name: `ev${e}`, time: r() * duration, extra: e });
  return { inputs, outputs, curves, duration, events };
}
function buildTrack(pc, d) {
  return new pc.AnimTrack('track', d.duration, d.inputs.map((k) => new pc.AnimData(1, k)),
    d.outputs.map((o) => new pc.AnimData(o.comp, o.values)),
    d.curves.map((c) => new pc.AnimCurve(c.paths, c.input, c.output, c.interp)), new pc.AnimEvents(d.events));
}

// 1. AnimCache: segment search and every interpolation at random times.
for (let seed = 0; seed < seeds; seed++) {
  const r = rng(seed);
  const d = randomTrack(r);
  const caches = [new upstream.AnimCache(), new lane.AnimCache()];
  for (let step = 0; step < 40; step++) {
    const time = r() < 0.05 ? NaN : r() * 5 - 1;
    const input = d.inputs[Math.floor(r() * d.inputs.length)];
    for (const c of caches) c.update(time, input);
    same(caches[0]._t, caches[1]._t, `cache seed ${seed} t`);
    for (const [ci, curve] of d.curves.entries()) {
      if (d.inputs[curve.input] !== input) continue;
      const results = [[], []];
      const out = [new upstream.AnimData(d.outputs[ci].comp, d.outputs[ci].values), new lane.AnimData(d.outputs[ci].comp, d.outputs[ci].values)];
      caches[0].eval(results[0], curve.interp, out[0]);
      caches[1].eval(results[1], curve.interp, out[1]);
      same(results[0], results[1], `cache seed ${seed} step ${step} curve ${ci}`);
    }
  }
}

// 2. AnimClip playback: time, looping, reversing, events and snapshot rows.
for (let seed = 0; seed < seeds; seed++) {
  const r = rng(1000 + seed);
  const d = randomTrack(r);
  const logs = [[], []];
  const start = r() * d.duration;
  const speed = r() * 4 - 2;
  const loop = r() < 0.7;
  const clips = [upstream, lane].map((pc, side) => new pc.AnimClip(buildTrack(pc, d), start, speed,
    true, loop, { fire: (name, event) => logs[side].push([name, event]) }));
  const ops = [];
  for (let step = 0; step < 60; step++) ops.push([r(), r(), r()]);
  for (const [side, clip] of clips.entries()) {
    for (const [a, b, c] of ops) {
      if (a < 0.05) clip.speed = b * 4 - 2;
      else if (a < 0.08) clip.time = b * d.duration;
      else if (a < 0.1) clip.play();
      else if (a < 0.11) clip.pause();
      else if (a < 0.12) clip.resume();
      clip._update(c * 0.4);
      logs[side].push(['state', { time: clip.time, cursor: clip.eventCursor, results: clip.snapshot._results.map((x) => [...x]) }]);
    }
  }
  same(logs[0].length, logs[1].length, `clip seed ${seed} log length`);
  for (let i = 0; i < logs[0].length; i++) {
    same(logs[0][i][0], logs[1][i][0], `clip seed ${seed} log ${i} name`);
    same(logs[0][i][1], logs[1][i][1], `clip seed ${seed} log ${i}`);
  }
}

// 3. AnimEvaluator over a recording binder, with and without an anim component's layer blending.
function makeBinder(pc, log, component, layerIndex) {
  const targets = new Map();
  return {
    animComponent: component, layerIndex,
    resolve(path) {
      if (path.startsWith('node2')) return null;   // an unresolved path
      if (!targets.has(path)) {
        const quat = path.endsWith('localRotation');
        const base = quat ? [0, 0, 0, 1] : [0.5, -0.25, 1];
        targets.set(path, new pc.AnimTarget({ set: (v) => log.push([path, [...v]]), get: () => base }, quat ? 'quaternion' : 'vector', quat ? 4 : 3, path));
      }
      return targets.get(path);
    },
    unresolve() {}, rebind() { targets.clear(); }, assignMask() { return false; }, update() {}
  };
}
for (let seed = 0; seed < seeds; seed++) {
  const r = rng(2000 + seed);
  const nClips = 1 + Math.floor(r() * 4);
  const tracks = [];
  for (let c = 0; c < nClips; c++) {
    const d = randomTrack(r);
    for (const o of d.outputs) {
      if (o.comp === 1) o.comp = 3;
      const keys = Math.max(d.inputs[d.curves[d.outputs.indexOf(o)].input].length, 1);
      const n = keys * o.comp * (d.curves[d.outputs.indexOf(o)].interp === 2 ? 3 : 1);
      o.values = Array.from({ length: n }, () => r() * 2 - 1);
    }
    tracks.push({ d, weight: r() < 0.2 ? 1 : r() * 1.2, order: Math.floor(r() * 3), speed: r() * 2 });
  }
  const layered = r() < 0.6;
  const layers = [{ weight: r(), blendType: r() < 0.5 ? 'ADDITIVE' : 'OVERWRITE' }, { weight: r(), blendType: r() < 0.5 ? 'ADDITIVE' : 'OVERWRITE' }];
  const normalizeWeights = r() < 0.4;
  const logs = [[], []];
  const frames = Array.from({ length: 30 }, () => r() * 0.1);
  for (const [side, pc] of [upstream, lane].entries()) {
    const component = layered ? { layers, normalizeWeights, targets: {} } : null;
    const evaluator = new pc.AnimEvaluator(makeBinder(pc, logs[side], component, layered ? 1 : 0));
    for (const t of tracks) {
      const clip = new pc.AnimClip(buildTrack(pc, t.d), 0, t.speed, true, true, null);
      clip.blendWeight = t.weight;
      clip.blendOrder = t.order;
      evaluator.addClip(clip);
    }
    for (const [i, dt] of frames.entries()) {
      evaluator.update(dt, i !== 7);
      if (i === 15) evaluator.removeClip(0);
      if (i === 20 && evaluator.clips.length) evaluator.rebind();
    }
    if (component) for (const k of Object.keys(component.targets).sort()) logs[side].push([k, [...component.targets[k].value], component.targets[k].counter, component.targets[k].layerCounter]);
  }
  same(logs[0].length, logs[1].length, `evaluator seed ${seed} log length`);
  for (let i = 0; i < logs[0].length; i++) same(logs[0][i], logs[1][i], `evaluator seed ${seed} entry ${i}`);
}

console.log(JSON.stringify({ test: 'anim-evaluator differential', seeds, checks, result: 'bit-exact' }));
