// Node micro benchmarks for src/core (math, events, tags): upstream release modules (npm playcanvas, build/playcanvas/src)
// vs playcanvaslil. Each case runs in alternating fresh processes, both sides warmed; the row is the minimum ms per
// batch over the runs (the Mac is shared, so the minimum is the least-disturbed run). Speed is measured on the raw
// objective's build (dist/playcanvaslil.raw.mjs); pass --build for another objective, and the row records it.
//   node benchmarks/core.mjs [--build dist/playcanvaslil.raw.mjs] [--rounds 7] [--json] [filter]
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const up = (f) => pathToFileURL(resolve(root, 'node_modules/playcanvas/build/playcanvas/src/core', f)).href;

// Each case: classes it needs, setup + body run `iters` times per batch.
export const cases = {
  'Vec3 add/mulScalar/dot/cross': { needs: ['Vec3'], iters: 200000, body: (pc) => {
    const a = new pc.Vec3(1, 2, 3), b = new pc.Vec3(0.5, -1, 2), c = new pc.Vec3(); let s = 0;
    return () => { for (let i = 0; i < 200000; i++) { c.cross(a, b).add(a).mulScalar(0.999); s += c.dot(b); a.lerp(a, c, 0.01); } return s; };
  } },
  'Vec3 normalize/length/distance': { needs: ['Vec3'], body: (pc) => {
    const a = new pc.Vec3(1, 2, 3), b = new pc.Vec3(4, -1, 2); let s = 0;
    return () => { for (let i = 0; i < 200000; i++) { a.set(i, 1, 2).normalize(); s += a.length() + a.distance(b); } return s; };
  } },
  'Mat4 mul2/invert': { needs: ['Mat4', 'Vec3', 'Quat'], body: (pc) => {
    const m = new pc.Mat4(), n = new pc.Mat4(), r = new pc.Mat4(); const q = new pc.Quat().setFromEulerAngles(10, 20, 30);
    m.setTRS(new pc.Vec3(1, 2, 3), q, new pc.Vec3(1, 2, 1)); n.setTRS(new pc.Vec3(-1, 0, 3), q, pc.Vec3.ONE);
    return () => { let s = 0; for (let i = 0; i < 100000; i++) { r.mul2(m, n).invert(); s += r.data[5]; } return s; };
  } },
  'Mat4 setTRS/transformPoint': { needs: ['Mat4', 'Vec3', 'Quat'], body: (pc) => {
    const m = new pc.Mat4(), q = new pc.Quat(), p = new pc.Vec3(), s3 = new pc.Vec3(1, 1, 1), o = new pc.Vec3();
    return () => { let s = 0; for (let i = 0; i < 100000; i++) { q.setFromEulerAngles(i % 360, 30, 60); p.set(i, 1, 2); m.setTRS(p, q, s3); m.transformPoint(p, o); s += o.x; } return s; };
  } },
  'Quat mul/slerp/transformVector': { needs: ['Quat', 'Vec3'], body: (pc) => {
    const a = new pc.Quat().setFromEulerAngles(10, 20, 30), b = new pc.Quat().setFromEulerAngles(-40, 5, 90), c = new pc.Quat(), v = new pc.Vec3(1, 2, 3), o = new pc.Vec3();
    return () => { let s = 0; for (let i = 0; i < 100000; i++) { c.mul2(a, b).slerp(a, c, 0.3); c.transformVector(v, o); s += o.y; } return s; };
  } },
  'Color lerp/toString': { needs: ['Color'], body: (pc) => {
    const a = new pc.Color(0.1, 0.2, 0.3, 1), b = new pc.Color(0.9, 0.5, 0.1, 0.5), c = new pc.Color(); let n = 0;
    return () => { for (let i = 0; i < 50000; i++) { c.lerp(a, b, (i % 100) / 100); n += c.toString(true).length; } return n; };
  } },
  'EventHandler fire (8 listeners, 2 args)': { needs: ['EventHandler'], body: (pc) => {
    const h = new pc.EventHandler(); let s = 0;
    for (let k = 0; k < 8; k++) h.on('tick', (a, b) => { s += a + b; });
    h.on('other', () => { s--; });
    return () => { for (let i = 0; i < 50000; i++) h.fire('tick', i, 1); return s; };
  } },
  'EventHandler on/off churn': { needs: ['EventHandler'], body: (pc) => {
    const h = new pc.EventHandler(), f = () => {}, scope = {};
    return () => { for (let i = 0; i < 20000; i++) { const e = h.on('a', f, scope); h.once('b', f); h.fire('b'); e.off(); h.off('a', f); } return h.hasEvent('a'); };
  } },
  'Tags add/has/remove': { needs: ['Tags'], body: (pc) => {
    const t = new pc.Tags({}); let n = 0;
    return () => { for (let i = 0; i < 20000; i++) { t.add('a', 'b', ['c', 'd']); n += t.has('x', ['a', 'c']) ? 1 : 0; n += t.has('q') ? 1 : 0; t.remove('b', 'c'); } t.clear(); return n; };
  } },
};

async function child(side, name, build) {
  let pc;
  if (side === 'upstream') {
    pc = {};
    for (const [f, n] of [['math/vec2.js', 'Vec2'], ['math/vec3.js', 'Vec3'], ['math/vec4.js', 'Vec4'], ['math/quat.js', 'Quat'], ['math/mat3.js', 'Mat3'], ['math/mat4.js', 'Mat4'], ['math/color.js', 'Color'], ['event-handler.js', 'EventHandler'], ['tags.js', 'Tags']]) pc[n] = (await import(up(f)))[n];
  } else pc = await import(pathToFileURL(resolve(root, build)).href);
  const run = cases[name].body(pc);
  for (let i = 0; i < 30; i++) run();
  const times = [];
  for (let i = 0; i < 15; i++) { const t = performance.now(); run(); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  console.log(JSON.stringify(times[7]));
}

if (process.env.PCL_BENCH_CHILD) {
  const [side, name, build] = JSON.parse(process.env.PCL_BENCH_CHILD);
  await child(side, name, build);
} else {
  const build = opt('--build', 'dist/playcanvaslil.raw.mjs'), rounds = +opt('--rounds', 5);
  const filter = argv.filter((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
  const lil = await import(pathToFileURL(resolve(root, build)).href);
  const rows = [];
  for (const [name, c] of Object.entries(cases)) {
    if (filter.length && !filter.some((f) => name.includes(f))) continue;
    if (!c.needs.every((n) => lil[n])) { rows.push({ case: name, skipped: 'not converted' }); continue; }
    const t = { upstream: [], playcanvaslil: [] };
    for (let r = 0; r < rounds; r++) for (const side of r % 2 ? ['playcanvaslil', 'upstream'] : ['upstream', 'playcanvaslil']) {
      const out = spawnSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, PCL_BENCH_CHILD: JSON.stringify([side, name, build]) }, encoding: 'utf8' });
      if (out.status) throw new Error(out.stderr);
      t[side].push(+out.stdout.trim());
    }
    const u = Math.min(...t.upstream), l = Math.min(...t.playcanvaslil);
    rows.push({ case: name, build, upstreamMs: +u.toFixed(3), playcanvaslilMs: +l.toFixed(3), ratio: +(l / u).toFixed(2) });
  }
  console.table(rows);
  if (argv.includes('--json')) console.log(JSON.stringify(rows));
}
