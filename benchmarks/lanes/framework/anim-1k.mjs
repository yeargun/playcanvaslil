// anim-1k: 1,000 characters × 60 bones × 3 blended clips (linear position + linear rotation curves,
// 30 keys), one AnimEvaluator per character, 3 layers of blend weight. Reports ms per frame.
//   node benchmarks/lanes/framework/anim-1k.mjs [--build <lane.mjs>] [--runs 15] [--characters 1000]
// Each side runs in its own child process, alternating, so neither shares JIT state with the other.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const arg = (n, d) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : d; };
const build = resolve(root, arg('--build', '.tmp/lanes/framework/framework.mjs'));
const characters = Number(arg('--characters', 1000));
const bones = 60;
const frames = 60;

async function load(side) {
  if (side === 'lane') return import(pathToFileURL(build).href);
  const up = `${pathToFileURL(resolve(root, 'upstream/engine/src/framework/anim/evaluator')).href}/`;
  const pc = {};
  for (const [f, n] of [['anim-data', 'AnimData'], ['anim-curve', 'AnimCurve'], ['anim-events', 'AnimEvents'], ['anim-track', 'AnimTrack'],
    ['anim-clip', 'AnimClip'], ['anim-target', 'AnimTarget'], ['anim-evaluator', 'AnimEvaluator']]) pc[n] = (await import(`${up}${f}.js`))[n];
  return pc;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function makeTrack(pc, r, name) {
  const keys = Array.from({ length: 30 }, (_, i) => i / 29);
  const inputs = [new pc.AnimData(1, Float32Array.from(keys))];
  const outputs = [];
  const curves = [];
  for (let b = 0; b < bones; b++) {
    outputs.push(new pc.AnimData(3, Float32Array.from({ length: 90 }, () => r() * 2 - 1)));
    curves.push(new pc.AnimCurve([`bone${b}/localPosition`], 0, outputs.length - 1, 1));
    const q = [];
    for (let k = 0; k < 30; k++) { const x = r() - 0.5, y = r() - 0.5, z = r() - 0.5, w = 1; const l = Math.hypot(x, y, z, w); q.push(x / l, y / l, z / l, w / l); }
    outputs.push(new pc.AnimData(4, Float32Array.from(q)));
    curves.push(new pc.AnimCurve([`bone${b}/localRotation`], 0, outputs.length - 1, 1));
  }
  return new pc.AnimTrack(name, 1, inputs, outputs, curves);
}

async function child(side) {
  const pc = await load(side);
  const r = rng(42);
  const tracks = [makeTrack(pc, r, 'idle'), makeTrack(pc, r, 'walk'), makeTrack(pc, r, 'run')];
  const sink = new Float64Array(characters * bones * 7);
  const evaluators = [];
  for (let c = 0; c < characters; c++) {
    const targets = new Map();
    const binder = {
      resolve(path) {
        let t = targets.get(path);
        if (!t) {
          const b = Number(path.slice(4, path.indexOf('/')));
          const rot = path.endsWith('localRotation');
          const o = (c * bones + b) * 7 + (rot ? 3 : 0);
          t = new pc.AnimTarget((v) => { sink[o] = v[0]; sink[o + 1] = v[1]; sink[o + 2] = v[2]; if (rot) sink[o + 3] = v[3]; },
            rot ? 'quaternion' : 'vector', rot ? 4 : 3, path);
          targets.set(path, t);
        }
        return t;
      },
      unresolve() {}, update() {}
    };
    const evaluator = new pc.AnimEvaluator(binder);
    [0.5, 0.3, 0.2].forEach((w, i) => {
      const clip = new pc.AnimClip(tracks[i], r(), 0.8 + r() * 0.4, true, true, null);
      clip.blendWeight = w;
      clip.blendOrder = i;
      evaluator.addClip(clip);
    });
    evaluators.push(evaluator);
  }
  const frame = () => { for (let i = 0; i < evaluators.length; i++) evaluators[i].update(1 / 60); };
  for (let i = 0; i < 30; i++) frame();                 // warm
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) frame();
  const ms = (performance.now() - t0) / frames;
  let check = 0;
  for (let i = 0; i < sink.length; i++) check += sink[i];
  process.stdout.write(JSON.stringify({ side, ms, check }));
}

if (process.argv.includes('--child')) {
  await child(arg('--child'));
} else {
  const runs = Number(arg('--runs', 15));
  const res = { upstream: [], lane: [] };
  const checks = {};
  for (let i = 0; i < runs; i++) {
    for (const side of i % 2 ? ['lane', 'upstream'] : ['upstream', 'lane']) {
      const p = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--child', side, '--build', build, '--characters', String(characters)], { encoding: 'utf8' });
      if (p.status !== 0) throw new Error(p.stderr);
      const o = JSON.parse(p.stdout);
      res[side].push(o.ms);
      checks[side] = o.check;
    }
  }
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  const u = median(res.upstream), l = median(res.lane);
  console.log(JSON.stringify({ benchmark: 'anim-1k', characters, bones, clips: 3, runs, node: process.version,
    upstreamMsPerFrame: +u.toFixed(3), laneMsPerFrame: +l.toFixed(3), ratio: +(l / u).toFixed(3), sameOutput: Object.is(checks.upstream, checks.lane) }));
}
