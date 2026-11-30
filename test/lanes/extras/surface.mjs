// Open-world surface check: every name a ported upstream file exports, and every public (non-underscore)
// prototype member, static member and constructed instance field of its classes, exists in the lane build.
//   node test/lanes/extras/surface.mjs [--group <name>] [--build <file>]   (--build: e.g. .tmp/lane-extras.mjs)
// Module exports upstream's index.js does not publish are internal and not required.
// Upstream members that are private by convention (`_x`) are not public behaviour and are not required.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const gi = argv.indexOf('--group');
const group = gi >= 0 ? argv[gi + 1] : null;
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : join(root, group ? `dist/lanes/extras-${group}` : 'dist/lanes/extras', 'extras.lane.js');
const status = JSON.parse(readFileSync(join(root, 'docs/lanes/extras.status.json'), 'utf8'));
const files = Object.entries(status.files)
  .filter(([, v]) => v.module && (!group || v.module.startsWith(`src/extras/${group}/`))).map(([k]) => k);

// Constructors may touch the DOM.
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node']) globalThis[k] ??= k === 'window' ? dom.window : dom.window[k];

const lane = await import(pathToFileURL(build).href);
const problems = [];
const memberNames = (obj, stop) => {
  const names = new Set();
  for (let p = obj; p && p !== stop && p !== Object.prototype && p !== Function.prototype; p = Object.getPrototypeOf(p)) {
    for (const n of Object.getOwnPropertyNames(p)) if (!n.startsWith('_') && n !== 'constructor' && n !== 'prototype' && n !== 'length' && n !== 'name') names.add(n);
  }
  return names;
};
const instanceKeys = (C) => {
  try { return new Set(Object.keys(new C()).filter((n) => !n.startsWith('_'))); } catch { return null; }
};
// Module exports that upstream src/index.js does not publish are internals: the lane imports them natively.
const publicNames = new Set(JSON.parse(readFileSync(join(root, 'test/upstream-exports.json'), 'utf8')).exports ?? []);
let checked = 0;
for (const file of files) {
  const up = await import(pathToFileURL(join(root, 'upstream/engine', file)).href);
  for (const [name, value] of Object.entries(up)) {
    if (!(name in lane) && !publicNames.has(name)) continue;
    checked++;
    if (!(name in lane)) { problems.push(`${file}: export ${name} missing`); continue; }
    const mine = lane[name];
    if (typeof value !== 'function') {
      if (!Object.is(value, mine) && JSON.stringify(value) !== JSON.stringify(mine)) problems.push(`${file}: ${name} = ${JSON.stringify(mine)}, upstream ${JSON.stringify(value)}`);
      continue;
    }
    if (typeof mine !== 'function') { problems.push(`${file}: ${name} is not a function`); continue; }
    if (mine.length !== value.length) problems.push(`${file}: ${name}.length ${mine.length}, upstream ${value.length}`);
    if (!value.prototype) continue;
    // Members inherited from a shared upstream base are compared too (they come from the same class).
    const upProto = memberNames(value.prototype), myProto = memberNames(mine.prototype);
    for (const n of upProto) if (!myProto.has(n)) problems.push(`${file}: ${name}.prototype.${n} missing`);
    const upStatic = memberNames(value, Function.prototype), myStatic = memberNames(mine, Function.prototype);
    for (const n of upStatic) {
      if (!myStatic.has(n)) problems.push(`${file}: static ${name}.${n} missing`);
      else if (typeof value[n] !== 'function' && !Object.is(value[n], mine[n]) && JSON.stringify(value[n]) !== JSON.stringify(mine[n])) problems.push(`${file}: static ${name}.${n} = ${mine[n]}, upstream ${value[n]}`);
    }
    const upInst = instanceKeys(value), myInst = instanceKeys(mine);
    if (upInst && myInst) for (const n of upInst) if (!myInst.has(n) && !myProto.has(n)) problems.push(`${file}: new ${name}().${n} missing`);
  }
}
for (const p of problems) console.log(p);
console.log(JSON.stringify({ files: files.length, exports: checked, problems: problems.length }));
process.exitCode = problems.length ? 1 : 0;
