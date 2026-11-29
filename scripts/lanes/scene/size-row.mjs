// The scene row of the integrator's size attribution (scripts/size-groups.mjs), built lane-side: that script's
// entry imports only shaderlib's externals first, and the scene group needs src/scene/upstream.lil first too
// (compiler issue 18). Same method: (core-math + scene) - core-math, ours vs the best original lane per codec.
//   LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node scripts/lanes/scene/size-row.mjs [--base-cached] [--no-original]
// Writes .tmp/lane-scene/size-row.json; reports/*.json written by build-original are restored afterwards.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const dir = join(root, '.tmp/lane-scene');
mkdirSync(dir, { recursive: true });
const args = process.argv.slice(2);
const lines = readFileSync(join(root, 'src/playcanvaslil.lil'), 'utf8').split('\n');

const base = [], scene = [], publish = [];
let section = null, lane = null;
for (const line of lines) {
  const open = line.match(/^\/\/ --- (?!end )(.+?) ---$/);
  if (open) { section = open[1].replace(/ \(.*$/, ""); continue; }
  if (!/^(import|export|publishNames)/.test(line) || /^import "\.\/[a-z]+\/upstream\.lil";$/.test(line)) continue;
  const l = section === 'lanes' && line.match(/^import .* from "\.\/([a-z]+)\/index\.lil"/)?.[1];
  if (l) lane = l;
  if (section === 'core/math' || section?.startsWith('group ')) base.push(line);
  else if (section === 'lanes' && lane === 'scene') scene.push(line);
  else if (line.startsWith('publishNames(')) publish.push(line);
}
const sizes = (buf) => ({ raw: buf.length, gzip9: gzipSync(buf, { level: 9 }).length,
  brotli11: brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: buf.length } }).length });
const names = (body) => [...new Set(body.filter((l) => l.startsWith('export {'))
  .flatMap((l) => l.match(/\{([^}]*)\}/)[1].split(',').map((s) => s.trim().split(/\s+as\s+/).pop())))];

function ours(name, body) {
  const imported = new Set(body.filter((l) => l.startsWith('import')).flatMap((l) => (l.match(/\{([^}]*)\}/)?.[1] ?? '').split(',').map((s) => s.trim())));
  const pub = publish.filter((l) => imported.has(l.slice(13, -2)));
  const text = [...(name === 'scene' ? ['import "./scene/upstream.lil";'] : []), 'import "./shaderlib/upstream.lil";', ...body,
    ...(pub.length ? ['import { publishNames } from "./host.lil";', ...pub] : [])].join('\n') + '\n';
  const entry = `src/.size-row-${name}.lil`, out = join(dir, `size-row-${name}.mjs`);
  writeFileSync(join(root, entry), text);
  try {
    execFileSync(process.execPath, ['scripts/build.mjs', '--engine', '--entry', entry, '--out', out, '--no-host'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  } finally { execFileSync('rm', ['-f', join(root, entry)]); }
  return sizes(readFileSync(out));
}
function best(name, body) {
  const list = join(dir, `size-row-${name}.names.json`);
  writeFileSync(list, JSON.stringify(names(body)));
  const keep = execFileSync('git', ['status', '--porcelain', 'reports'], { cwd: root, encoding: 'utf8' });
  execFileSync(process.execPath, ['scripts/build-original.mjs', '--subset-names', list, '--name', `lane-scene-row-${name}`], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const file = join(root, `reports/original-lanes-lane-scene-row-${name}.json`);
  const alt = join(root, `reports/original-lanes-group-lane-scene-row-${name}.json`);
  const report = JSON.parse(readFileSync(existsSync(file) ? file : alt, 'utf8'));
  execFileSync('rm', ['-rf', file, alt, join(root, `comparison/original-lane-scene-row-${name}`)]);
  if (!keep) execFileSync('git', ['checkout', '--', 'reports'], { cwd: root });
  return Object.fromEntries(Object.entries(report.best).map(([k, v]) => [k, v.bytes]));
}
const cacheFile = join(dir, 'size-row-base.json');
const baseRow = args.includes('--base-cached') && existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8'))
  : { ours: ours('base', base), best: args.includes('--no-original') ? null : best('base', base) };
writeFileSync(cacheFile, JSON.stringify(baseRow));
const prev = existsSync(join(dir, 'size-row.json')) ? JSON.parse(readFileSync(join(dir, 'size-row.json'), 'utf8')) : null;
const whole = { ours: ours('scene', [...base, ...scene]),
  best: args.includes('--no-original') && prev ? prev.whole.best : best('scene', [...base, ...scene]) };
const sub = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] - b[k]]));
const inc = { ours: sub(whole.ours, baseRow.ours), best: baseRow.best && whole.best ? sub(whole.best, baseRow.best) : null };
const ratio = inc.best ? Object.fromEntries(Object.keys(inc.ours).map((k) => [k, +(inc.ours[k] / inc.best[k]).toFixed(3)])) : null;
const row = { measuredAt: new Date().toISOString(), names: names(scene).length, base: baseRow, whole, increment: inc, ratio };
writeFileSync(join(dir, 'size-row.json'), JSON.stringify(row, null, 2) + '\n');
console.log(JSON.stringify({ names: row.names, increment: inc, ratio }));
