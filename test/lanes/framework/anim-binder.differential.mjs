// AnimBinder.joinPath / splitPath / encode: random paths through upstream and the lane test build must agree.
//   node test/lanes/framework/anim-binder.differential.mjs [build=.tmp/framework-test.mjs] [seeds=2000]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const build = resolve(root, process.argv[2] ?? '.tmp/framework-test.mjs');
const seeds = +(process.argv[3] ?? 2000);
const { AnimBinder: Up } = await import(pathToFileURL(resolve(root, 'upstream/engine/src/framework/anim/binder/anim-binder.js')).href);
const { AnimBinder: Ours } = await import(pathToFileURL(build).href);

let state = 1;
const rand = (n) => { state = (state * 1103515245 + 12345) & 0x7fffffff; return state % n; };
const alphabet = ['a', 'b', '.', '/', '\\', '\\\\', 'x.y', '-', ''];
const word = () => Array.from({ length: rand(6) }, () => alphabet[rand(alphabet.length)]).join('');
const chars = [undefined, '', '.', '/', '\\', 'ab'];
let checks = 0;
for (let s = 0; s < seeds; s++) {
  const segs = Array.from({ length: rand(5) }, word);
  const ch = chars[rand(chars.length)];
  assert.equal(Ours.joinPath(segs, ch), Up.joinPath(segs, ch), `joinPath ${JSON.stringify(segs)} ${ch}`);
  const path = word() + word();
  assert.deepEqual(Ours.splitPath(path, ch), Up.splitPath(path, ch), `splitPath ${JSON.stringify(path)} ${ch}`);
  const e = rand(2) ? segs : word(), p = rand(2) ? segs : word(), c = word();
  assert.equal(Ours.encode(e, c, p), Up.encode(e, c, p));
  checks += 3;
}
console.log(`anim-binder differential: ${checks} checks equal`);
