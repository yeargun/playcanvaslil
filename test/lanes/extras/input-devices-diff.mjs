// Differential test for platform/input Keyboard, Mouse and TouchDevice: one seeded stream of DOM events (key, mouse,
// wheel, contextmenu, touch, blur, visibility) drives upstream's devices and the lane's, and every observable read is
// compared bit-exactly (Object.is on numbers): fired event names and order, console warnings, every own field of the event payloads
// (KeyboardEvent, MouseEvent, TouchEvent, Touch), preventDefault calls, and the polled state (isPressed, wasPressed,
// wasReleased, keysPressed..., getTouchTargetCoords).
//   node test/lanes/extras/input-devices-diff.mjs [build]   (default: .tmp/lanes/extras.mjs)
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { importLaneBuild } from './load-lane.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const dom = new JSDOM('<!DOCTYPE html><html><body><div id="host"></div></body></html>', { pretendToBeVisual: true });
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) {
  Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : dom.window[k], configurable: true, writable: true });
}

const up = {};
for (const m of ['keyboard', 'keyboard-event', 'mouse', 'mouse-event', 'touch-device', 'touch-event']) {
  Object.assign(up, await import(pathToFileURL(join(root, `upstream/engine/src/platform/input/${m}.js`)).href));
}
const lane = await importLaneBuild(process.argv[2]);
// Upstream's release build strips Debug.* calls, and the package matches the release build: stub them upstream so the
// console output compared is the release one.
const { Debug } = await import(pathToFileURL(join(root, 'upstream/engine/src/core/debug.js')).href);
for (const k of Object.getOwnPropertyNames(Debug)) if (typeof Debug[k] === 'function') Debug[k] = () => {};

const rng = (seed) => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

// A stable, comparable view of a payload: own fields, DOM nodes by id, native events by identity with the source.
function view(v, native, depth = 0) {
  if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Object.is(v, -0) ? '-0' : Number.isNaN(v) ? 'NaN' : v;
  if (typeof v === 'function') return 'fn';
  if (v === native) return 'native-event';
  if (v instanceof dom.window.Node) return `node#${v.id || v.nodeName}`;
  if (v === dom.window) return 'window';
  if (depth > 2) return 'deep';
  if (Array.isArray(v)) return v.map((x) => view(x, native, depth + 1));
  const out = {};
  for (const k of Object.keys(v).sort()) out[k] = view(v[k], native, depth + 1);
  return out;
}

function makeTouch(target, identifier, x, y) {
  return { identifier, target, pageX: x, pageY: y, clientX: x, clientY: y, screenX: x, screenY: y, radiusX: 1, radiusY: 1, force: 0.5 };
}

function touchEvent(type, target, touches, changed) {
  const e = new dom.window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(e, { touches: { value: touches }, changedTouches: { value: changed }, targetTouches: { value: touches } });
  return e;
}

// One scripted session against `pc`; returns the log of every observable read.
function session(pc, seed) {
  const r = rng(seed);
  const log = [];
  const saved = [console.warn, console.error, console.log];
  console.warn = (...a) => log.push(['warn', a.map(String)]);
  console.error = (...a) => log.push(['error', a.map(String)]);
  console.log = (...a) => log.push(['log', a.map(String)]);
  const host = document.getElementById('host');
  host.innerHTML = '<canvas id="c"></canvas><span id="s"></span>';
  const el = document.getElementById('c');
  const other = document.getElementById('s');
  const pick = (a) => a[Math.floor(r() * a.length)];

  const keyboard = new pc.Keyboard(el, { preventDefault: r() < 0.5, stopPropagation: r() < 0.5 });
  const mouse = new pc.Mouse(el);
  const touch = new pc.TouchDevice(el);
  for (const name of ['keydown', 'keyup', 'keypress']) keyboard.on(name, (e) => log.push([name, view(e, current)]));
  for (const name of ['mousedown', 'mouseup', 'mousemove', 'mousewheel']) mouse.on(name, (e) => log.push([name, view(e, current)]));
  for (const name of ['touchstart', 'touchend', 'touchmove', 'touchcancel']) touch.on(name, (e) => log.push([name, view(e, current)]));

  let current = null;
  const send = (target, e) => {
    current = e;
    const pd = e.preventDefault.bind(e);
    e.preventDefault = () => { log.push(['preventDefault', e.type]); pd(); };
    target.dispatchEvent(e);
    current = null;
  };
  const active = [];
  const codes = [8, 9, 13, 16, 17, 18, 32, 37, 38, 39, 40, 65, 66, 87, 90, 112, 186, 222];

  for (let step = 0; step < 1500; step++) {
    const kind = r();
    const target = r() < 0.85 ? el : other;
    if (kind < 0.3) {
      const type = pick(['keydown', 'keyup', 'keypress']);
      const e = new dom.window.KeyboardEvent(type, { bubbles: true, cancelable: true, key: 'k', repeat: r() < 0.2,
        ctrlKey: r() < 0.2, shiftKey: r() < 0.2, altKey: r() < 0.1, metaKey: r() < 0.1 });
      Object.defineProperty(e, 'keyCode', { value: pick(codes) });
      send(target, e);
    } else if (kind < 0.55) {
      const type = pick(['mousedown', 'mouseup', 'mousemove', 'mousemove']);
      const e = new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, button: Math.floor(r() * 3),
        clientX: Math.round(r() * 400), clientY: Math.round(r() * 300), ctrlKey: r() < 0.2, shiftKey: r() < 0.2 });
      if (r() < 0.5) Object.defineProperties(e, { movementX: { value: (r() - 0.5) * 20 }, movementY: { value: Math.round((r() - 0.5) * 20) } });
      send(r() < 0.8 ? target : dom.window, e);
    } else if (kind < 0.62) {
      const e = new dom.window.WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: pick([-120, -3, 0, 3, 120, 0.5]),
        deltaX: r() * 4, deltaMode: Math.floor(r() * 3), clientX: Math.round(r() * 400), clientY: Math.round(r() * 300) });
      send(target, e);
    } else if (kind < 0.65) {
      send(target, new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    } else if (kind < 0.85) {
      const type = active.length === 0 ? 'touchstart' : pick(['touchstart', 'touchmove', 'touchmove', 'touchend', 'touchcancel']);
      let changed;
      if (type === 'touchstart') {
        const t = makeTouch(target, step, Math.round(r() * 400), Math.round(r() * 300));
        active.push(t);
        changed = [t];
      } else if (type === 'touchmove') {
        changed = active.map((t) => { t.pageX += Math.round((r() - 0.5) * 30); t.pageY += Math.round((r() - 0.5) * 30); return t; });
      } else {
        changed = [active.splice(Math.floor(r() * active.length), 1)[0]];
      }
      send(target, touchEvent(type, target, active.slice(), changed));
    } else if (kind < 0.88) {
      dom.window.dispatchEvent(new dom.window.Event('blur'));
    } else if (kind < 0.9) {
      document.dispatchEvent(new dom.window.Event('visibilitychange'));
    } else if (kind < 0.95) {
      keyboard.update();
      mouse.update();
      log.push(['update']);
    } else if (kind < 0.97) {
      const c = pick([0, 1, 2]);
      mouse.detach(); keyboard.detach(); touch.detach();
      log.push(['detached', c]);
      if (c > 0) { mouse.attach(el); keyboard.attach(el); touch.attach(el); }
    } else {
      log.push(['enabled', mouse.enablePointerLock !== undefined]);
    }
    // Polled state after every step.
    const keys = codes.map((k) => [keyboard.isPressed(k), keyboard.wasPressed(k), keyboard.wasReleased(k)]);
    const buttons = [0, 1, 2].map((b) => [mouse.isPressed(b), mouse.wasPressed(b), mouse.wasReleased(b)]);
    log.push(['state', keys, buttons]);
  }
  if (active.length) log.push(['coords', view(pc.getTouchTargetCoords(active[0]))]);
  mouse.detach(); keyboard.detach(); touch.detach();
  mouse.off(); keyboard.off(); touch.off();
  [console.warn, console.error, console.log] = saved;
  return log;
}

let reads = 0, differences = 0;
for (const seed of [1, 2, 3, 42, 977]) {
  const a = session(up, seed), b = session(lane, seed);
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    reads++;
    const x = JSON.stringify(a[i]), y = JSON.stringify(b[i]);
    if (x !== y) {
      if (differences < 8) console.error(`seed ${seed} #${i}\n  upstream ${x?.slice(0, 600)}\n  lane     ${y?.slice(0, 600)}`);
      differences++;
    }
  }
}
console.log(JSON.stringify({ reads, differences }));
process.exit(differences ? 1 : 0);
