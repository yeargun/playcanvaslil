// Differential test: upstream src/core/preprocessor.js vs the lane's native Preprocessor.
// Both run the same sequence of calls (so state kept between calls, like KEYWORD's lastIndex after an
// error, carries the same way) and must agree exactly: the returned string or null, the thrown error's
// type and message, and every console.error call with its arguments. Upstream's debug-only assertions
// ("ASSERT FAILED") are excluded; the release build has none.
// usage: node test/lanes/graphics/preprocessor.differential.mjs [--build file.mjs] [--cases N] [--seed S]
import { resolve, dirname } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const build = resolve(root, opt('--build', '.tmp/lane-graphics/graphics.mjs'));
const cases = Number(opt('--cases', '20000'));
let seed = Number(opt('--seed', '1'));

const upstreamFile = resolve(root, 'upstream/engine/src/core/preprocessor.js');
const upstream = (await import(upstreamFile)).Preprocessor;
// Upstream's processParentheses never terminates on some unbalanced inputs (`()((`: the deepest `(`
// moves past the recorded `)`, the swapped substring re-inserts text and the string doubles until it
// hits V8's length limit). A guarded copy of upstream screens those cases out; the lane follows the
// same growth (see docs/lanes/graphics.md).
const guardedFile = resolve(root, '.tmp/lane-graphics/preprocessor.guarded.mjs');
mkdirSync(dirname(guardedFile), { recursive: true });
writeFileSync(guardedFile, readFileSync(upstreamFile, 'utf8')
  .replace(/from '\.\//g, `from '${pathToFileURL(dirname(upstreamFile)).href}/`)
  .replace('// Keep processing until no more precedence parentheses exist', 'let guard = 0;')
  .replace(/( *)let foundParen = false;/, "$1if (++guard > 10000 || processed.length > 1e6) throw new Error('NONTERMINATING');\n$1let foundParen = false;"));
const guarded = (await import(guardedFile)).Preprocessor;
const lane = (await import(build)).Preprocessor;
const glsl = (await import(resolve(root, 'upstream/engine/src/scene/shader-lib/glsl/collections/shader-chunks-glsl.js'))).shaderChunksGLSL;
const wgsl = (await import(resolve(root, 'upstream/engine/src/scene/shader-lib/wgsl/collections/shader-chunks-wgsl.js'))).shaderChunksWGSL;

function random() {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (a) => a[Math.floor(random() * a.length)];
const chance = (p) => random() < p;

const names = ['A', 'B', 'C', 'FEATURE', 'N', 'COUNT', 'a-b', '_x1', '{X}', '{Y}', '{12}', '{N', 'M}', 'pcFragColor2', 'defined'];
const values = ['', '1', '0', '3', '2.5', '07', 'abc', 'true', '$&', '$$', "$'", '$`', '$1', ' 4 ', 'x + 1', '"s"', '1e2'];
const blanks = ['', ' ', '\t', '  ', ' \t'];
const ends = ['\n', '\n', '\n', '\r\n', '', '\n\n', '\n\n\n\n\n\n\n'];

function atom(depth) {
  const n = pick(names.filter((x) => !x.includes('{')));
  switch (Math.floor(random() * 9)) {
    case 0: return `defined(${n})`;
    case 1: return `!defined(${n})`;
    case 2: return `${n} ${pick(['==', '!=', '<', '<=', '>', '>='])} ${pick(['1', '3', 'abc', 'B', '"q"'])}`;
    case 3: return pick(['true', 'false', '0', '1', '2.0', '00']);
    case 4: return depth < 3 ? `(${expr(depth + 1)})` : n;
    case 5: return `defined (${n})`;
    case 6: if (clean) return n; return chance(0.5) ? `${n}+1` : `-${n}`;
    default: return n;
  }
}
function expr(depth = 0) {
  let e = atom(depth);
  const k = Math.floor(random() * 3);
  for (let i = 0; i < k; i++) e += pick([' && ', ' || ', '&&', '||', ' &| ']) + atom(depth);
  return e;
}

// Included sources never include (upstream recurses forever on a self-include, as C does).
let inInclude = false;
// Clean cases avoid the constructs that make upstream fail (+/- in expressions, unknown includes, malformed directives).
let clean = false;
function line() {
  const b = pick(blanks);
  const kind = Math.floor(random() * 22);
  switch ((inInclude && kind === 12) || (clean && kind === 14) ? 20 : kind) {
    case 0: case 1: return `${b}#define${pick([' ', '\t', '  '])}${pick(names)}${chance(0.7) ? ' ' + pick(values) : ''}`;
    case 2: return `${b}#undef ${pick(names)}`;
    case 3: case 4: return `${b}#ifdef ${pick(names)}`;
    case 5: return `${b}#ifndef ${pick(names)}`;
    case 6: case 7: return `${b}#if ${expr()}`;
    case 8: return `${b}#elif ${expr()}`;
    case 9: return `${b}#else`;
    case 10: case 11: return `${b}#endif`;
    case 12: return `${b}#include "${pick(clean ? ['inc1', 'inc2', 'loop', 'self'] : ['inc1', 'inc2', 'loop', 'missing', 'self'])}${chance(0.3) ? ', ' + pick(clean ? ['N', 'COUNT'] : ['N', 'COUNT', 'A', 'none']) : ''}"`;
    case 13: return `${b}#extension ${pick(['GL_OES_x', 'ext-a'])} : ${pick(['enable', 'require', 'warn'])}`;
    case 14: return pick(['#define', '#ifdef', '#elif', '#if', '#include foo', '#endifX', '#iffy A', '#elsewhere', '#version 300 es', '#']);
    case 15: return `out vec4 pcFragColor${Math.floor(random() * 9)};`;
    case 16: return `gl_FragColor = pcFragColor${Math.floor(random() * 9)}${pick(['', '.x', 'b'])};`;
    case 17: return `float w[${pick(names)}]; ${pick(['{X}', '{Y}', '{N', 'M}'])} = 1;`;
    case 18: return pick(['// comment', 'a = 1; // tail', 'x:// url', 'y\\// esc', '/* block */ z', '/* open', 'close */ w', '///', 'q /* a */ r /* b */']);
    case 19: return pick(['   ', '\t', '\u00a0', '', 'vec3 c = {i};', 'void main() {}']);
    default: return `code_${Math.floor(random() * 100)} ${pick(['', '# not directive', 'defined', 'undefined'])};`;
  }
}

function source(lines) {
  let s = '';
  for (let i = 0; i < lines; i++) s += line() + pick(ends);
  return s;
}

// Well-formed nesting: #if/#ifdef/#ifndef blocks with #elif/#else branches around plain lines.
function block(depth) {
  let s = '';
  for (let k = 1 + Math.floor(random() * 4); k > 0; k--) {
    if (depth < 4 && chance(0.35)) {
      const b = pick(blanks);
      s += pick([`${b}#ifdef ${pick(names)}`, `${b}#ifndef ${pick(names)}`, `${b}#if ${expr()}`]) + '\n' + block(depth + 1);
      for (let e = Math.floor(random() * 3); e > 0; e--) s += `${b}#elif ${expr()}\n` + block(depth + 1);
      if (chance(0.5)) s += `${b}#else\n` + block(depth + 1);
      s += `${b}#endif` + pick(['\n', '\n', '\r\n', ' // c\n']);
    } else {
      let l = line();
      while (/#(if|el|endif)/.test(l)) l = line();
      s += l + pick(ends.filter((e) => e !== ''));
    }
  }
  return s;
}

function includes() {
  const m = new Map();
  inInclude = true;
  m.set('inc1', source(3));
  inInclude = false;
  m.set('inc2', 'block2 {i}' + pick(ends));
  m.set('loop', `inserted{i}${pick(ends)}`);
  if (chance(0.2)) m.set('self', '#include "inc2"\n');
  return m;
}

function capture(preprocessor, args) {
  const errors = [];
  const saved = console.error;
  console.error = (...a) => { if (a[0] !== 'ASSERT FAILED: ') errors.push(a); };
  const savedLog = console.log;
  console.log = () => {};
  let result;
  try {
    result = { value: preprocessor.run(...args) };
  } catch (e) {
    result = { threw: `${e?.constructor?.name}: ${e?.message}` };
  } finally {
    console.error = saved;
    console.log = savedLog;
  }
  return { ...result, errors };
}

const chunkEntries = [...Object.entries(glsl), ...Object.entries(wgsl)];
const chunkIncludes = [new Map(Object.entries(glsl)), new Map(Object.entries(wgsl))];

let failures = 0;
const started = performance.now();
const total = { generated: 0, chunks: 0, nulls: 0, threw: 0, nonterminating: 0 };
for (let i = 0; i < cases; i++) {
  let args;
  if (i % 4 === 3) {
    const [name, chunk] = chunkEntries[i % chunkEntries.length];
    let header = '';
    for (let k = Math.floor(random() * 6); k > 0; k--) header += `#define ${pick(['A', 'B', 'LIT_SHADOWS', 'SKIN', 'MORPH', 'STD_DIFFUSE_TEXTURE', 'TONEMAP', 'GAMMA'])} ${pick(['', '1', '0', '{X}'])}\n`;
    args = [header + chunk, chunkIncludes[name.endsWith('PS') || name.endsWith('VS') ? 0 : 1], { stripDefines: chance(0.5), stripUnusedColorAttachments: chance(0.5), sourceName: name }];
    total.chunks++;
  } else {
    clean = chance(0.6);
    const header = clean ? '#define N 3\n#define COUNT 2\n' : '';
    args = [header + (chance(0.7) ? block(0) : source(1 + Math.floor(random() * 25))), chance(0.9) ? includes() : undefined,
      chance(0.9) ? { stripDefines: chance(0.4), stripUnusedColorAttachments: chance(0.5), sourceName: chance(0.8) ? `case ${i}` : undefined } : undefined];
    total.generated++;
  }
  if (argv.includes('--trace')) console.log(i, JSON.stringify(args[0]).slice(0, 200));
  if (capture(guarded, args).threw === 'Error: NONTERMINATING') {
    total.nonterminating++;
    continue;
  }
  const a = capture(upstream, args);
  const b = capture(lane, args);
  if (a.value === null) total.nulls++;
  if (a.threw) total.threw++;
  if (!isDeepStrictEqual(a, b)) {
    failures++;
    if (failures <= 5) console.log(JSON.stringify({ case: i, input: args[0], upstream: a, lane: b }, null, 1).slice(0, 4000));
  }
}
// stripComments alone against upstream's expression, on dense comment-syntax soup.
const laneStrip = (await import(build)).stripComments;
const COMMENTS = /\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm;
const soup = ['/', '/', '/', '*', '*', '\\', ':', '\n', '\r', '\u2028', 'a', ' ', '//', '/*', '*/'];
for (let i = 0; i < cases; i++) {
  let s = '';
  for (let k = Math.floor(random() * 40); k > 0; k--) s += pick(soup);
  const want = s.replace(COMMENTS, '$1');
  const got = laneStrip(s);
  if (want !== got) {
    failures++;
    if (failures <= 5) console.log(JSON.stringify({ stripComments: s, upstream: want, lane: got }));
  }
}
total.stripComments = cases;
console.log(JSON.stringify({ cases, ...total, failures, seconds: +((performance.now() - started) / 1000).toFixed(1) }));
process.exit(failures ? 1 : 0);
