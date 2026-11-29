// Regenerates docs/lanes/next.status.json from the upstream files in the lane's scope,
// keeping the status and evidence already recorded for each file.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = new URL('../../..', import.meta.url).pathname;
const src = join(root, 'upstream/engine/src');
const out = join(root, 'docs/lanes/next.status.json');
const scope = [
  'platform/graphics/webgpu', 'scene/gsplat', 'scene/gsplat-unified',
  'framework/gsplat', 'framework/components/gsplat', 'framework/xr'
];

function walk(dir, files) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, files);
    else if (name.endsWith('.js')) files.push(p);
  }
  return files;
}

const previous = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')).files : {};
const files = {};
let bytes = 0;
for (const dir of scope) {
  for (const p of walk(join(src, dir), [])) {
    const key = 'src/' + relative(src, p);
    if (key === 'src/framework/xr/constants.js') continue; // the integrator's (src/constants/xr.lil)
    const size = statSync(p).size;
    bytes += size;
    files[key] = { bytes: size, status: previous[key]?.status ?? 'todo', evidence: previous[key]?.evidence ?? [] };
  }
}
const counts = { todo: 0, converted: 0, verified: 0 };
for (const f of Object.values(files)) counts[f.status]++;
writeFileSync(out, JSON.stringify({ lane: 'next', upstream: execFileSync('git', ['-C', join(root, 'upstream/engine'), 'describe', '--tags'], { encoding: 'utf8' }).trim(), totalFiles: Object.keys(files).length, totalBytes: bytes, counts, files }, null, 2) + '\n');
console.log(`next: ${Object.keys(files).length} files, ${bytes} bytes`, counts);
