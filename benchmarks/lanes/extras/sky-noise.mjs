// Benchmark of the dynamic sky noise generation, upstream vs the lane: each run builds one map (the 256^2 cloud
// noise, the 64^3 shape volume or the 32^3 detail volume) for a fresh fake device, Texture construction included.
// Reports the median of 15 timed runs after 5 warm-ups, the two builds alternating.
//   node benchmarks/lanes/extras/sky-noise.mjs
// Uses the build of test/lanes/extras/effect-leaves-diff.mjs (.tmp/lanes/effect-leaves-internal/extras.lane.js).
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const { getDynamicSkyNoise } = await import(pathToFileURL(join(root,
  'upstream/engine/src/extras/effects/dynamic-sky/dynamic-sky-noise.js')).href);
const lane = await import(pathToFileURL(join(root, '.tmp/lanes/effect-leaves-internal/extras.lane.js')).href);

const device = () => ({
  maxAnisotropy: 16,
  renderVersion: 0,
  _vram: { tex: 0 },
  createTextureImpl: () => ({ destroy() {}, uploadImmediate() {}, propertyChanged() {}, loseContext() {} }),
  onTextureDestroyed() {},
  on() {}
});
const maps = ['cloudMap', 'shapeMap', 'detailMap'];
const run = {
  upstream: (map) => getDynamicSkyNoise(device())[map],
  lane: (map) => lane.skyNoise(device())[map]()
};

const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const results = {};
for (const map of maps) {
  const times = { upstream: [], lane: [] };
  for (let i = 0; i < 20; i++) {
    for (const world of ['upstream', 'lane']) {
      const start = performance.now();
      run[world](map);
      const ms = performance.now() - start;
      if (i >= 5) times[world].push(ms);
    }
  }
  const up = median(times.upstream), ln = median(times.lane);
  results[map] = { upstreamMs: +up.toFixed(2), laneMs: +ln.toFixed(2), ratio: +(ln / up).toFixed(3) };
}
console.log(JSON.stringify(results, null, 1));
