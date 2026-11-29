// The scene size row with the same upstream modules external on both sides. Our build keeps unconverted upstream
// classes (graphics Texture, VertexBuffer, ...) as external imports; scripts/build-original.mjs bundles them into
// the original, which flatters us. This links the original subset with exactly the modules our build imports
// external, then minifies it like build-original's esbuild, terser and oxc lanes (same options).
//   node scripts/lanes/scene/size-fair.mjs      (after size-row.mjs; reads .tmp/lane-scene/size-row-{base,scene}.*)
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const dir = join(root, '.tmp/lane-scene'), tree = join(root, '.tmp/original-src');
const sizes = (s) => { const b = Buffer.from(s); return { raw: b.length, gzip9: gzipSync(b, { level: 9 }).length,
  brotli11: brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }).length }; };
const { minify: terser } = await import('terser');
const { minify: oxc } = await import('oxc-minify');

async function measure(name) {
  const ours = readFileSync(join(dir, `size-row-${name}.mjs`), 'utf8');
  const ext = [...ours.matchAll(/from"\.\.\/upstream\/engine\/(src\/[^"]+)"/g)].map((m) => m[1]);
  const names = JSON.parse(readFileSync(join(dir, `size-row-${name}.names.json`), 'utf8'));
  const entry = join(tree, `fair-${name}.js`);
  writeFileSync(entry, `export { ${names.join(', ')} } from './src/index.js';\n`);
  const external = { name: 'same-externals', setup(b) { b.onResolve({ filter: /^\./ }, (a) => {
    const p = resolve(a.resolveDir, a.path);
    return ext.some((e) => p.endsWith(e)) ? { path: a.path, external: true } : undefined; }); } };
  const opts = { entryPoints: [entry], bundle: true, write: false, format: 'esm', target: 'es2022', legalComments: 'none',
    logLevel: 'silent', external: ['node:worker_threads', 'url'], plugins: [external] };
  const linked = (await esbuild.build(opts)).outputFiles[0].text;
  const lanes = {
    esbuild: sizes((await esbuild.build({ ...opts, minify: true })).outputFiles[0].text),
    terser: sizes((await terser(linked, { module: true, ecma: 2020, compress: { passes: 2 }, mangle: true, format: { comments: false } })).code),
    oxc: sizes((await oxc('playcanvas.mjs', linked, { module: true, compress: { target: 'es2022' }, mangle: { toplevel: true }, codegen: { removeWhitespace: true } })).code),
  };
  const best = Object.fromEntries(['raw', 'gzip9', 'brotli11'].map((k) => [k, Math.min(...Object.values(lanes).map((l) => l[k]))]));
  return { externals: ext.length, ours: sizes(ours), lanes, best };
}
const base = await measure('base'), scene = await measure('scene');
const d = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] - b[k]]));
const ours = d(scene.ours, base.ours), best = d(scene.best, base.best);
const ratio = Object.fromEntries(Object.keys(ours).map((k) => [k, +(ours[k] / best[k]).toFixed(3)]));
const row = { measuredAt: new Date().toISOString(), method: '(base + scene) - base; originals linked with our externals', base, scene, increment: { ours, best }, ratio };
writeFileSync(join(dir, 'size-fair.json'), JSON.stringify(row, null, 2) + '\n');
console.log(JSON.stringify({ ours, best, ratio }));
