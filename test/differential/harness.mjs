// Differential testing: the same random operation sequences through upstream and playcanvaslil, every
// number compared with Object.is after every step (floats bit-for-bit), plus the public class surface.
//   node test/differential/<name>.differential.mjs [--build <file.mjs>]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(new URL('../..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
export const buildPath = resolve(root, bi >= 0 ? argv[bi + 1] : 'dist/playcanvaslil.mjs');
export const lil = await import(pathToFileURL(buildPath).href);
export const upstream = (rel) => import(pathToFileURL(resolve(root, 'upstream/engine/src', rel)).href);

// Deterministic xorshift; floats include specials so edge behaviour is compared too.
let seed = 0x9e3779b9;
export function reseed(s) { seed = s >>> 0 || 1; }
export function rand() { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }
export const int = (n) => Math.floor(rand() * n);
const specials = [0, -0, 1, -1, 0.5, 1e-7, -1e-7, 1e30, -1e30, NaN, Infinity, -Infinity, 180, 360, 90];
export function float() { const r = rand(); return r < 0.08 ? specials[int(specials.length)] : (rand() - 0.5) * (r < 0.5 ? 4 : 2000); }
export const pick = (a) => a[int(a.length)];

let failures = 0, checks = 0;
export function same(a, b, where) {
  checks++;
  const ok = deepSame(a, b);
  if (!ok) { failures++; if (failures <= 20) console.error(`DIFF ${where}: upstream=${fmt(a)} playcanvaslil=${fmt(b)}`); }
  return ok;
}
function deepSame(a, b) {
  if (typeof a === 'number' || typeof b === 'number') return Object.is(a, b);
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return a === b;
  if (Array.isArray(a) !== Array.isArray(b) || ArrayBuffer.isView(a) !== ArrayBuffer.isView(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepSame(a[k], b[k]));
}
const fmt = (v) => { try { return JSON.stringify(v, (k, x) => typeof x === 'number' && !Number.isFinite(x) ? String(x) : x); } catch { return String(v); } };

// Public surface of a class: own prototype names, method arity, static own names and values.
// `dropped`: upstream private (`_x`) prototype members the port keeps as module functions (docs/design.md).
export function surface(U, L, name, { dropped = [] } = {}) {
  const names = (o) => Object.getOwnPropertyNames(o).sort();
  for (const d of dropped) if (!d.startsWith('_')) throw new Error(`only private members may be dropped: ${d}`);
  same(names(U.prototype).filter((k) => !dropped.includes(k)), names(L.prototype), `${name}.prototype names`);
  for (const k of Object.getOwnPropertyNames(U.prototype)) {
    const du = Object.getOwnPropertyDescriptor(U.prototype, k), dl = Object.getOwnPropertyDescriptor(L.prototype, k);
    if (!dl) continue;
    same([du.enumerable, du.writable, du.configurable, typeof du.value, typeof du.get, typeof du.set],
      [dl.enumerable, dl.writable, dl.configurable, typeof dl.value, typeof dl.get, typeof dl.set], `${name}.prototype.${k} descriptor`);
    if (typeof du.value === 'function') same([du.value.length, du.value.name], [dl.value.length, dl.value?.name], `${name}.prototype.${k} length/name`);
    if (du.get) same(du.get.name, dl.get?.name, `${name}.prototype.${k} getter name`);
    if (du.set) same(du.set.name, dl.set?.name, `${name}.prototype.${k} setter name`);
  }
  same(U.length, L.length, `${name}.length`);
  same(U.name, L.name, `${name}.name`);
  const statics = (C) => names(C).filter((k) => !['length', 'name', 'prototype'].includes(k));
  same(statics(U), statics(L), `${name} statics`);
  for (const k of statics(U)) {
    const du = Object.getOwnPropertyDescriptor(U, k), dl = Object.getOwnPropertyDescriptor(L, k);
    if (!dl) continue;
    same([du.enumerable, du.writable, du.configurable], [dl.enumerable, dl.writable, dl.configurable], `${name}.${k} descriptor`);
    if (typeof du.value === 'object' && du.value) same(Object.isFrozen(du.value), Object.isFrozen(dl.value), `${name}.${k} frozen`);
    if (typeof du.value !== 'function') same(du.value, dl.value, `${name}.${k}`);
    else same([du.value.length, du.value.name], [dl.value.length, dl.value.name], `${name}.${k} length/name`);
  }
}

// Runs `steps` random calls on paired instances. ops: { name: (side) => args } where side is 'u' or 'l'
// and args are built by calling make(side) for paired objects. state(obj) returns the compared state.
export function sequence({ name, steps, make, ops, state }) {
  const pairs = [make()];
  for (let i = 0; i < steps; i++) {
    const [u, l] = pick(pairs);
    const op = pick(Object.keys(ops));
    const [au, al] = ops[op](pairs);
    let ru, rl, eu, el;
    try { ru = u[op](...au); } catch (e) { eu = e; }
    try { rl = l[op](...al); } catch (e) { el = e; }
    const where = `${name} step ${i} ${op}`;
    if (eu || el) { same(eu?.constructor?.name + ':' + eu?.message, el?.constructor?.name + ':' + el?.message, where + ' throws'); continue; }
    if (ru === u) same(rl === l, true, where + ' returns this');
    else if (ru && typeof ru === 'object' && ru.constructor?.name === name) { same(state(ru), state(rl), where + ' result'); pairs.push([ru, rl]); }
    else same(ru, rl, where + ' result');
    same(state(u), state(l), where + ' state');
    if (pairs.length < 6 && rand() < 0.05) pairs.push(make());
  }
}

export function report(name) {
  console.log(`${name}: ${checks} checks, ${failures} differences`);
  if (failures) process.exitCode = 1;
}
