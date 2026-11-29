// Differential test for Controller (no upstream test covers it): the same scripted keyboard, mouse and gamepad input
// drives upstream's Controller and the lane's, and every read (getAxis, isPressed, wasPressed, thrown errors, the
// caller's options after registerAxis) must be identical, upstream quirks included (mouse axes read the name slot,
// missing devices throw).
//   node test/lanes/extras/controller-diff.mjs [build]   (default: .tmp/lanes/extras.mjs, `node scripts/build.mjs --lane extras`)
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const dom = new JSDOM('<!DOCTYPE html><html><body><canvas id="c"></canvas></body></html>');
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) {
  Object.defineProperty(globalThis, k, { value: k === 'window' ? dom.window : dom.window[k], configurable: true, writable: true });
}

const up = {};
for (const [m, names] of [['controller', ['Controller']], ['keyboard', ['Keyboard']], ['mouse', ['Mouse']], ['game-pads', ['GamePads']]]) {
  Object.assign(up, await import(pathToFileURL(join(root, `upstream/engine/src/platform/input/${m}.js`)).href));
}
const lane = await import(pathToFileURL(resolve(process.argv[2] ?? join(root, '.tmp/lanes/extras.mjs'))).href);

let pads = [];
Object.defineProperty(navigator, 'getGamepads', { value: () => pads, configurable: true });
const device = (index, axes) => ({ id: `pad ${index}`, index, mapping: 'standard', connected: true, axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ value: i === 0 ? 1 : 0, pressed: i === 0, touched: i === 0 })) });

const key = (type, keyCode, el) => {
  const e = new dom.window.KeyboardEvent(type, { bubbles: true });
  Object.defineProperty(e, 'keyCode', { value: keyCode });
  el.dispatchEvent(e);
};
const move = (dx, dy) => {
  const e = new dom.window.MouseEvent('mousemove', { bubbles: true });
  Object.defineProperties(e, { movementX: { value: dx }, movementY: { value: dy } });
  dom.window.dispatchEvent(e);
};

// One scripted session; returns the log of every observable read.
function session(pc) {
  const log = [];
  pads = [];
  const tryLog = (label, fn) => {
    try { log.push([label, fn()]); } catch (err) { log.push([label, 'throws', err.constructor.name]); }
  };
  const el = document.getElementById('c');
  const keyboard = new pc.Keyboard(el);
  const mouse = new pc.Mouse(el);
  const gamepads = new pc.GamePads();
  pads = [device(0, [0.5, -0.9, 0.1, 0.3])];

  // Device-less controller: keyboard axes and pad axes throw on read, a mouse axis throws on registration.
  const bare = new pc.Controller(null);
  tryLog('bare mouse axis', () => bare.registerAxis({ name: 'm', positive: 'mousex' }));
  tryLog('bare unknown', () => bare.registerAxis({ name: 'u', positive: 'nope' }));
  tryLog('bare getAxis u', () => bare.getAxis('u'));

  const c = new pc.Controller(el, { keyboard, mouse, gamepads });
  const opts = { name: 'turn', positive: 'key', positiveKey: 39, negative: 'key', negativeKey: 37 };
  c.registerAxis(opts);
  log.push(['options.pad written', opts.pad]);
  tryLog('mousemove before update', () => { move(30, -20); return 'ok'; });
  // A missing `negative` differs from `positive`, so it is bound too and throws after the positive source bound.
  tryLog('look mousex', () => c.registerAxis({ name: 'look', positive: 'mousex' }));
  tryLog('look mousey', () => c.registerAxis({ name: 'look', positive: 'mousey', negative: 'padrx', pad: 0 }));
  tryLog('look mousex 2', () => c.registerAxis({ name: 'look', positive: 'mousex', negative: 'mousex' }));
  tryLog('stick', () => c.registerAxis({ name: 'stick', positive: 'padlx', negative: 'padly', pad: 0 }));
  c.registerKeys('jump', [32, 87]);
  c.registerMouse('fire', 0);
  c.registerPadButton('pad', 0, 0);
  c.appendAction('weird', { type: 'bogus' });
  tryLog('registerKeys weird', () => c.registerKeys('weird', 1));
  tryLog('registerKeys jump again', () => c.registerKeys('jump', 1));
  tryLog('registerKeys undefined', () => c.registerKeys('k2'));
  tryLog('registerMouse undefined', () => c.registerMouse('m2'));
  tryLog('registerPadButton undefined', () => c.registerPadButton('p2', 0));

  const read = (frame) => {
    for (const n of ['turn', 'look', 'stick', 'none']) tryLog(`${frame} getAxis ${n}`, () => c.getAxis(n));
    for (const n of ['jump', 'fire', 'pad', 'weird', 'none']) {
      tryLog(`${frame} isPressed ${n}`, () => c.isPressed(n));
      tryLog(`${frame} wasPressed ${n}`, () => c.wasPressed(n));
    }
  };
  read('f0');
  c.update(1 / 60);
  read('f1');
  key('keydown', 39, el);
  key('keydown', 32, el);
  move(25, 12);
  read('f2');
  c.update(1 / 60);
  move(-40, 3);
  move(7, 90);
  read('f3');
  key('keyup', 39, el);
  key('keydown', 37, el);
  pads = [device(0, [-0.2, 0.95, -0.6, 0.0])];
  c.update(1 / 60);
  read('f4');
  c.detach();
  keyboard.detach?.();
  mouse.detach();
  gamepads.destroy();
  return log;
}

const a = JSON.stringify(session(up));
const b = JSON.stringify(session(lane));
const la = JSON.parse(a), lb = JSON.parse(b);
const diffs = [];
for (let i = 0; i < Math.max(la.length, lb.length); i++) {
  if (JSON.stringify(la[i]) !== JSON.stringify(lb[i])) diffs.push({ upstream: la[i], lane: lb[i] });
}
for (const d of diffs.slice(0, 20)) console.log(JSON.stringify(d));
console.log(JSON.stringify({ reads: la.length, differ: diffs.length }));
process.exitCode = diffs.length ? 1 : 0;
