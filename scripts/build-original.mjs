// Original-build lanes: upstream `playcanvas` (src/index.js at the submodule tag) bundled and minified by
// Vite 8 (Rolldown + Oxc minifier), Rolldown alone, esbuild, Terser and Oxc, plus the shipped
// build/playcanvas.min.mjs from the npm package. Every lane starts from the same release-transformed source
// tree: upstream's own transform pipeline (utils/plugins/esbuild-transform-pipeline.mjs) with the release
// options of utils/esbuild-build-target.mjs (jscc rel values, Debug strip list, shader chunk compaction,
// doc-comment stripping). Console calls are kept (behaviour-preserving); the shipped min.mjs drops them.
//   node scripts/build-original.mjs     -> comparison/original/*.mjs + reports/original-lanes.json
//   node scripts/build-original.mjs --subset <build.mjs> [--name converted]
//        --externals-of <build.mjs>: the upstream modules that build imports (`../upstream/engine/src/...`) stay
//        external in every lane too, so both sides count the same code (the fair row while lanes keep externals)
//        same lanes for an entry re-exporting only the names <build.mjs> exports (tree-shaken from src/index.js)
//        -> comparison/original-<name>/*.mjs + reports/original-lanes-<name>.json (no shipped lane)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import { simple } from 'acorn-walk';

const root = resolve(new URL('..', import.meta.url).pathname);
const engine = join(root, 'upstream/engine');
const pkg = (p) => JSON.parse(readFileSync(join(root, 'node_modules', p, 'package.json'), 'utf8')).version;
const upstreamVersion = JSON.parse(readFileSync(join(engine, 'package.json'), 'utf8')).version;
// The embedded SDK revision is the submodule's commit (upstream's helper would read this repo's HEAD).
process.env.ENGINE_BUILD_REVISION ??= execFileSync('git', ['-C', engine, 'rev-parse', '--short=9', 'HEAD'], { encoding: 'utf8' }).trim();
process.chdir(engine); // upstream's version helper reads the submodule's package.json via git
const { applyTransforms, createStripTransform } = await import(pathToFileURL(join(engine, 'utils/plugins/esbuild-transform-pipeline.mjs')).href);
const { version, revision } = await import(pathToFileURL(join(engine, 'utils/rollup-version-revision.mjs')).href);
process.chdir(root);

const target = readFileSync(join(engine, 'utils/esbuild-build-target.mjs'), 'utf8');
const STRIP = [...target.match(/const STRIP_FUNCTIONS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const EXTERNAL = ['node:worker_threads', 'url'];
const TARGET = 'es2022';

// 1. Release source tree.
const tree = join(root, '.tmp/original-src');
rmSync(tree, { recursive: true, force: true });
const strip = createStripTransform(STRIP);
const opts = { jsccValues: { _CURRENT_SDK_VERSION: version, _CURRENT_SDK_REVISION: revision }, jsccKeepLines: false,
  strip, processShaders: true, dynamicImportLegacy: false, dynamicImportSuppress: true, stripComments: true, importMetaUrl: null };
const seen = new Set();
const stack = [join(engine, 'src/index.js')];
while (stack.length) {
  const f = stack.pop();
  if (seen.has(f)) continue;
  seen.add(f);
  const src = readFileSync(f, 'utf8');
  simple(parse(src, { ecmaVersion: 'latest', sourceType: 'module' }), Object.fromEntries(
    ['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].map((t) => [t, (n) => {
      const s = n.source?.value;
      if (typeof s === 'string' && s.startsWith('.')) stack.push(resolve(dirname(f), s));
    }])));
  const outFile = join(tree, relative(engine, f));
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, applyTransforms(src, opts, f));
}
const subsetIdx = process.argv.indexOf('--subset');
const subsetBuild = subsetIdx >= 0 ? resolve(root, process.argv[subsetIdx + 1]) : null;
const subsetName = process.argv.includes('--name') ? process.argv[process.argv.indexOf('--name') + 1] : 'converted';
// --subset-names <file.json>: the subset's names listed directly (a JSON array), for builds that can't be imported here.
const namesIdx = process.argv.indexOf('--subset-names');
const subsetNames = namesIdx >= 0 ? JSON.parse(readFileSync(resolve(root, process.argv[namesIdx + 1]), 'utf8')).sort()
  : subsetBuild ? Object.keys(await import(pathToFileURL(subsetBuild).href)).sort() : null;
let entry = join(tree, 'src/index.js');
if (subsetNames) {
  entry = join(tree, `subset-${subsetName}.js`);
  writeFileSync(entry, `export { ${subsetNames.join(', ')} } from './src/index.js';\n`);
}

// 2. Lanes.
const outDir = join(root, subsetNames ? `comparison/original-${subsetName}` : 'comparison/original');
const extIdx = process.argv.indexOf('--externals-of');
const extFiles = new Set(extIdx < 0 ? [] : [...readFileSync(resolve(root, process.argv[extIdx + 1]), 'utf8')
  .matchAll(/["'](?:\.\.\/)+upstream\/engine\/(src\/[^"']+\.js)["']/g)].map((m) => join(tree, m[1])));
// The external is spelled relative to the lane's output, pointing at the upstream module (so the artifact imports).
const extSpec = (p) => relative(outDir, join(engine, relative(tree, p)));
const extOf = (source, importer) => importer && source.startsWith('.') && extFiles.has(resolve(dirname(importer), source))
  ? extSpec(resolve(dirname(importer), source)) : null;
const esbuildPlugins = [{ name: 'externals-of', setup(b) { b.onResolve({ filter: /^\./ }, (a) => {
  const spec = extOf(a.path, a.importer); return spec ? { path: spec, external: true } : undefined; }); } }];
const rollPlugins = [{ name: 'externals-of', resolveId(source, importer) {
  const spec = extOf(source, importer); return spec ? { id: spec, external: 'relative' } : null; } }];
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const esbuild = await import('esbuild');
const link = async () => (await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', target: TARGET,
  external: EXTERNAL, plugins: esbuildPlugins, legalComments: 'none', logLevel: 'silent' })).outputFiles[0].text;

const lanes = {
  async vite(file) {
    const { build } = await import('vite');
    const dir = join(root, '.tmp/original-vite');
    await build({ configFile: false, logLevel: 'silent', root: tree, publicDir: false,
      build: { outDir: dir, emptyOutDir: true, target: TARGET, minify: 'oxc', modulePreload: false, reportCompressedSize: false,
        rolldownOptions: { input: entry, preserveEntrySignatures: 'strict', external: EXTERNAL, plugins: rollPlugins,
          output: { format: 'es', entryFileNames: 'vite.mjs', codeSplitting: false } } } });
    copyFileSync(join(dir, 'vite.mjs'), file);
  },
  async rolldown(file) {
    const { rolldown } = await import('rolldown');
    const b = await rolldown({ input: entry, external: EXTERNAL, plugins: rollPlugins, logLevel: 'silent' });
    const { output } = await b.generate({ format: 'es', minify: true, codeSplitting: false });
    writeFileSync(file, output[0].code);
  },
  async esbuild(file) {
    const r = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', target: TARGET,
      external: EXTERNAL, plugins: esbuildPlugins, legalComments: 'none', minify: true, logLevel: 'silent' });
    writeFileSync(file, r.outputFiles[0].text);
  },
  async terser(file) {
    const { minify } = await import('terser');
    const r = await minify(await link(), { module: true, ecma: 2020, compress: { passes: 2 }, mangle: true, format: { comments: false } });
    writeFileSync(file, r.code);
  },
  async oxc(file) {
    const { minify } = await import('oxc-minify');
    const r = await minify('playcanvas.mjs', await link(), { module: true, compress: { target: TARGET }, mangle: { toplevel: true }, codegen: { removeWhitespace: true } });
    if (r.errors?.length) throw new Error(JSON.stringify(r.errors[0]));
    writeFileSync(file, r.code);
  },
  async shipped(file) {
    copyFileSync(join(root, 'node_modules/playcanvas/build/playcanvas.min.mjs'), file);
  },
};
const tools = { vite: ['Vite (Rolldown + Oxc)', `vite ${pkg('vite')}`], rolldown: ['Rolldown', `rolldown ${pkg('rolldown')}`],
  esbuild: ['esbuild', `esbuild ${pkg('esbuild')}`], terser: ['Terser', `esbuild ${pkg('esbuild')} link + terser ${pkg('terser')}`],
  oxc: ['Oxc', `esbuild ${pkg('esbuild')} link + oxc-minify ${pkg('oxc-minify')}`],
  shipped: ['shipped playcanvas.min.mjs', `playcanvas@${pkg('playcanvas')} build/playcanvas.min.mjs (drops console)`] };

const expected = subsetNames ?? JSON.parse(readFileSync(join(root, 'test/upstream-exports.json'), 'utf8')).exports;
const sizes = (buf) => ({ raw: buf.length, gzip9: gzipSync(buf, { level: 9 }).length,
  brotli11: brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }).length });
const results = [];
if (subsetNames) delete lanes.shipped;
for (const [name, run] of Object.entries(lanes)) {
  const file = join(outDir, `${name}.mjs`);
  const t0 = performance.now();
  await run(file);
  const buildSeconds = (performance.now() - t0) / 1000;
  const buf = readFileSync(file);
  const keys = Object.keys(await import(pathToFileURL(file).href + '?v=' + Date.now())).sort();
  const missing = expected.filter((k) => !keys.includes(k));
  results.push({ lane: name, tool: tools[name][0], version: tools[name][1], artifact: relative(root, file),
    sizes: sizes(buf), sha256: createHash('sha256').update(buf).digest('hex'), buildSeconds: +buildSeconds.toFixed(3),
    exports: keys.length, missingExports: missing });
  const r = results.at(-1);
  console.log(`${name.padEnd(9)} raw ${r.sizes.raw} gzip ${r.sizes.gzip9} brotli ${r.sizes.brotli11} ${r.buildSeconds}s exports ${keys.length} missing ${missing.length}`);
}
const best = Object.fromEntries(['raw', 'gzip9', 'brotli11'].map((m) => {
  const r = results.reduce((a, b) => (b.sizes[m] < a.sizes[m] ? b : a));
  return [m, { lane: r.lane, bytes: r.sizes[m] }];
}));
mkdirSync(join(root, 'reports'), { recursive: true });
writeFileSync(join(root, subsetNames ? `reports/original-lanes-${subsetName}.json` : 'reports/original-lanes.json'), JSON.stringify({ measuredAt: new Date().toISOString(),
  upstream: `playcanvas@${upstreamVersion}`, revision, entry: subsetNames ? `export { ${subsetNames.length} names of ${subsetBuild ? relative(root, subsetBuild) : process.argv[namesIdx + 1]} } from src/index.js` : 'src/index.js', target: TARGET,
  ...(subsetNames ? { names: subsetNames } : {}),
  ...(extFiles.size ? { externalsOf: relative(root, resolve(root, process.argv[extIdx + 1])), externals: [...extFiles].map((f) => relative(tree, f)).sort() } : {}),
  transforms: 'upstream release pipeline (jscc rel, strip ' + STRIP.length + ' Debug functions, shader chunk compaction, doc-comment strip)',
  sourceFiles: seen.size, lanes: results, best }, null, 1) + '\n');
console.log('best', JSON.stringify(best));
