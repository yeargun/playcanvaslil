// Keyboard dispatch and polling: upstream vs the lane build, median of runs, same process, both warmed.
//   node benchmarks/lanes/extras/keyboard.mjs [--build dist/lanes/extras-input/extras.lane.js]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const bi = process.argv.indexOf('--build');
const build = resolve(root, bi > 0 ? process.argv[bi + 1] : 'dist/lanes/extras-input/extras.lane.js');

// Minimal DOM: listeners are recorded so the benchmark calls them directly.
const fakeTarget = () => {
  const listeners = {};
  return { listeners, addEventListener(t, f) { listeners[t] = f; }, removeEventListener(t) { delete listeners[t]; } };
};
globalThis.window = fakeTarget();
globalThis.document = Object.assign(fakeTarget(), { visibilityState: 'visible' });

const upstream = (await import(pathToFileURL(resolve(root, 'upstream/engine/src/platform/input/keyboard.js')).href)).Keyboard;
const lane = (await import(pathToFileURL(build).href)).Keyboard;

const EVENTS = 10000;
const codes = Array.from({ length: EVENTS }, (_, i) => 32 + ((i * 37) % 90));
const events = codes.map((keyCode) => ({ keyCode, charCode: 0, target: null, preventDefault() {}, stopPropagation() {} }));

function run(Keyboard) {
  const el = fakeTarget();
  const kb = new Keyboard(el);
  let fired = 0;
  kb.on('keydown', () => fired++);
  kb.on('keyup', () => fired++);
  const down = el.listeners.keydown, up = el.listeners.keyup;
  let pressed = 0;
  const t0 = performance.now();
  for (let i = 0; i < EVENTS; i++) {
    down(events[i]);
    if (kb.isPressed(codes[i])) pressed++;
    if (kb.wasPressed(codes[i])) pressed++;
    up(events[i]);
    if ((i & 63) === 0) kb.update();
  }
  const t = performance.now() - t0;
  kb.detach();
  return { t, check: fired + pressed };
}

const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const result = {};
for (const [name, K] of [['upstream', upstream], ['lane', lane]]) {
  for (let i = 0; i < 30; i++) run(K); // warm
  const times = [];
  let check = 0;
  for (let i = 0; i < 51; i++) { const r = run(K); times.push(r.t); check = r.check; }
  result[name] = { medianMs: +median(times).toFixed(4), check };
}
if (result.upstream.check !== result.lane.check) throw new Error(`results differ: ${JSON.stringify(result)}`);
result.speedup = +(result.upstream.medianMs / result.lane.medianMs).toFixed(2);
console.log(JSON.stringify({ bench: 'keyboard dispatch+poll, 10k events', ...result }));
