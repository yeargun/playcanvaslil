// Mouse dispatch (mousemove/mousedown/mouseup/wheel, one handler each) and polling: upstream vs the lane build, median
// of runs, both warmed. Run it alternately in fresh processes; the machine is loaded, so compare minima across runs.
//   node benchmarks/lanes/extras/mouse.mjs [--build .tmp/lanes/extras.mjs]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importLaneBuild } from '../../../test/lanes/extras/load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const bi = process.argv.indexOf('--build');

// Minimal DOM: listeners are recorded so the benchmark calls them directly.
const fakeTarget = () => {
  const listeners = {};
  return { listeners, addEventListener(t, f) { listeners[t] = f; }, removeEventListener(t) { delete listeners[t]; },
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 800, height: 600 }), clientLeft: 0, clientTop: 0 };
};
globalThis.window = fakeTarget();
globalThis.document = Object.assign(fakeTarget(), { visibilityState: 'visible', pointerLockElement: null });

const upstream = (await import(pathToFileURL(resolve(root, 'upstream/engine/src/platform/input/mouse.js')).href)).Mouse;
const lane = (await importLaneBuild(bi > 0 ? process.argv[bi + 1] : undefined)).Mouse;

const EVENTS = 10000;
const events = Array.from({ length: EVENTS }, (_, i) => ({ type: 'mousemove', button: i % 3, clientX: (i * 7) % 800,
  clientY: (i * 13) % 600, movementX: (i % 5) - 2, movementY: (i % 7) - 3, deltaY: (i % 3) - 1, buttons: 0,
  target: null, preventDefault() {}, stopPropagation() {} }));

function run(Mouse) {
  const el = fakeTarget();
  const m = new Mouse(el);
  let sum = 0;
  m.on('mousemove', (e) => { sum += e.dx + e.dy + e.x; });
  m.on('mousedown', (e) => { sum += e.button; });
  m.on('mouseup', (e) => { sum += e.button; });
  m.on('mousewheel', (e) => { sum += e.wheelDelta; });
  const w = globalThis.window.listeners;
  const t0 = performance.now();
  for (let i = 0; i < EVENTS; i++) {
    const e = events[i];
    w.mousemove(e);
    if ((i & 7) === 0) { w.mousedown(e); if (m.isPressed(e.button)) sum++; w.mouseup(e); }
    if ((i & 15) === 0) w.wheel(e);
    if (m.wasPressed(i % 3)) sum++;
    if ((i & 63) === 0) m.update();
  }
  const t = performance.now() - t0;
  m.detach();
  return { t, check: sum };
}

const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const result = {};
for (const [name, M] of [['upstream', upstream], ['lane', lane]]) {
  for (let i = 0; i < 30; i++) run(M);
  const times = [];
  let check = 0;
  for (let i = 0; i < 51; i++) { const r = run(M); times.push(r.t); check = r.check; }
  result[name] = { medianMs: +median(times).toFixed(4), check };
}
if (result.upstream.check !== result.lane.check) throw new Error(`results differ: ${JSON.stringify(result)}`);
result.speedup = +(result.upstream.medianMs / result.lane.medianMs).toFixed(2);
console.log(JSON.stringify({ bench: 'mouse dispatch+poll, 10k moves', ...result }));
