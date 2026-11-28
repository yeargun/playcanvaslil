// Inventory of the components lane: upstream files, bytes, import depth inside the lane and
// cross-lane imports. `--write` (re)creates docs/lanes/components.status.json, keeping statuses.
import fs from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '../../..');
const src = path.join(repo, 'upstream/engine/src');
const base = path.join(src, 'framework/components');
const statusPath = path.join(repo, 'docs/lanes/components.status.json');

const files = [];
(function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'gsplat') walk(p); } else if (p.endsWith('.js')) files.push(p);
    }
})(base);

const info = {};
for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    const deps = [...text.matchAll(/^import\s+(?:[^'";]*?from\s+)?['"]([^'"]+)['"]/gm)]
        .map(m => path.relative(src, path.resolve(path.dirname(f), m[1])));
    info[path.relative(src, f)] = {
        bytes: fs.statSync(f).size,
        internal: deps.filter(d => d.startsWith('framework/components/')),
        external: deps.filter(d => !d.startsWith('framework/components/'))
    };
}
const depth = {};
const level = (f) => {
    if (depth[f] !== undefined) return depth[f];
    depth[f] = 0;
    let d = 0;
    for (const dep of info[f].internal) if (info[dep]) d = Math.max(d, level(dep) + 1);
    return (depth[f] = d);
};
const keys = Object.keys(info).sort((a, b) => level(a) - level(b) || a.localeCompare(b));

if (process.argv.includes('--write')) {
    const old = fs.existsSync(statusPath) ? JSON.parse(fs.readFileSync(statusPath, 'utf8')).files ?? {} : {};
    const out = { lane: 'components', upstream: 'playcanvas@2.24.2', files: {} };
    for (const k of keys) {
        const key = `src/${k}`;
        out.files[key] = { status: old[key]?.status ?? 'todo', evidence: old[key]?.evidence ?? [], bytes: info[k].bytes, depth: level(k) };
    }
    fs.writeFileSync(statusPath, JSON.stringify(out, null, 2) + '\n');
}
const total = keys.reduce((s, k) => s + info[k].bytes, 0);
console.log(`${keys.length} files, ${total} bytes`);
for (const k of keys) console.log(level(k), info[k].bytes, k);
if (process.argv.includes('--external')) {
    console.log([...new Set(keys.flatMap(k => info[k].external))].sort().join('\n'));
}
