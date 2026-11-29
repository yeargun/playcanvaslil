// Slice size: upstream modules bundled and minified by esbuild (core imports external, the shared engine owns
// them) vs the lane build of the same public names. Raw, gzip -9 and brotli -11 bytes.
//   node scripts/lanes/scene/size.mjs <upstream entry.mjs> <lane module.mjs> [--bundle-core]
// --bundle-core bundles upstream core too, for a lane build that embeds the integrator's core (src/scene/lane.lil).
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';

const [entry, laneFile] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const bundleCore = process.argv.includes('--bundle-core');
const sizes = (buf) => ({
  raw: buf.length,
  gzip: gzipSync(buf, { level: 9 }).length,
  brotli: brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length
});
const out = await build({
  entryPoints: [entry], bundle: true, minify: true, format: 'esm', write: false, legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  // Upstream's release build strips Debug.* calls; mark them pure so the minifier drops them the same way.
  pure: ['Debug.assert', 'Debug.warn', 'Debug.warnOnce', 'Debug.error', 'Debug.log', 'Debug.deprecated', 'Debug.call', 'Debug.trace'],
  plugins: bundleCore ? [] : [{ name: 'core-external', setup(b) { b.onResolve({ filter: /\/core\// }, (a) => ({ path: a.path, external: true })); } }]
});
const upstream = sizes(Buffer.from(out.outputFiles[0].contents));
const lane = sizes(readFileSync(laneFile));
const row = (k) => `${k.padEnd(7)} upstream ${String(upstream[k]).padStart(7)}  lane ${String(lane[k]).padStart(7)}  ratio ${(lane[k] / upstream[k]).toFixed(3)}`;
console.log(['raw', 'gzip', 'brotli'].map(row).join('\n'));
console.log(JSON.stringify({ upstream, lane }));
