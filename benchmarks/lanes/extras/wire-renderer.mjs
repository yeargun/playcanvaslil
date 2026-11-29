// Benchmark of the per-frame WireRenderer shapes, upstream vs the lane: one frame draws 10k of a shape (spheres,
// circles under a transform, boxes, lines, capsules), each through upstream's LineWriter into one preallocated
// batch, as the real immediate renderer hands it out. Reports the median of 31 timed frames after 20 warm-ups,
// the two builds alternating.
//   node benchmarks/lanes/extras/wire-renderer.mjs
// Uses the build of test/lanes/extras/renderers-diff.mjs (.tmp/lanes/renderers-internal/extras.lane.js).
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const upSrc = (p) => import(pathToFileURL(join(root, 'upstream/engine/src', p)).href);
const up = {
  ...(await upSrc('extras/renderers/wire-renderer.js')), ...(await upSrc('core/math/color.js')),
  ...(await upSrc('core/math/mat4.js')), ...(await upSrc('core/math/vec3.js')), ...(await upSrc('core/math/quat.js'))
};
const lane = await import(pathToFileURL(join(root, '.tmp/lanes/renderers-internal/extras.lane.js')).href);
const { LineWriter } = await upSrc('scene/immediate/line-writer.js');

const N = 10000;
const CAPACITY = N * 200;

const setup = (m) => {
  const positions = new Float32Array(CAPACITY * 3);
  const colors = new Float32Array(CAPACITY * 4);
  const writer = new LineWriter();
  let used = 0;
  const immediate = {
    allocateLines(count, color) {
      writer.reset(positions, colors, used, count, color);
      used += count;
      return writer;
    }
  };
  const app = { scene: { immediate, defaultDrawLayer: {} }, drawLines() {}, drawLineArrays() {} };
  const wire = new m.WireRenderer(app);
  wire.color = new m.Color(0.2, 0.4, 0.6, 1);
  const centers = Array.from({ length: N }, (_, i) => new m.Vec3(i % 100, (i / 100) | 0, i * 0.001));
  const ends = centers.map((c) => new m.Vec3(c.x + 1, c.y + 2, c.z + 0.5));
  const transform = new m.Mat4().setTRS(new m.Vec3(1, 2, 3), new m.Quat().setFromEulerAngles(10, 20, 30), new m.Vec3(1, 1, 1));
  const normal = new m.Vec3(0.3, 1, 0.2);
  const frame = (fn) => () => { used = 0; fn(); };
  return {
    sphere: frame(() => { for (let i = 0; i < N; i++) wire.sphere(centers[i], 0.5); }),
    'circle+transform': frame(() => {
      wire.transform = transform;
      for (let i = 0; i < N; i++) wire.circle(centers[i], normal, 0.5);
      wire.transform = null;
    }),
    boxMinMax: frame(() => { for (let i = 0; i < N; i++) wire.boxMinMax(centers[i], ends[i]); }),
    line: frame(() => { for (let i = 0; i < N; i++) wire.line(centers[i], ends[i]); }),
    capsule: frame(() => { for (let i = 0; i < N; i++) wire.capsule(centers[i], ends[i], 0.25); }),
    arrow: frame(() => { for (let i = 0; i < N; i++) wire.arrow(centers[i], ends[i]); })
  };
};

const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const benches = { upstream: setup(up), lane: setup(lane) };
const results = {};
for (const name of Object.keys(benches.upstream)) {
  const times = { upstream: [], lane: [] };
  for (let i = 0; i < 20; i++) { benches.upstream[name](); benches.lane[name](); }
  for (let i = 0; i < 31; i++) {
    for (const side of i & 1 ? ['lane', 'upstream'] : ['upstream', 'lane']) {
      const t0 = performance.now();
      benches[side][name]();
      times[side].push(performance.now() - t0);
    }
  }
  const u = median(times.upstream), l = median(times.lane);
  results[name] = { upstreamMs: +u.toFixed(3), laneMs: +l.toFixed(3), speedup: +(u / l).toFixed(2) };
}
console.log(JSON.stringify(results, null, 1));
