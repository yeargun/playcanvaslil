// Regenerates PORT_STATUS.md: every upstream src/**/*.js file reachable from src/index.js, its phase,
// bytes, status and evidence. Statuses and evidence already in the ledger are kept across runs.
// Also writes test/upstream-exports.json (the sorted export names of upstream src/index.js).
//   node scripts/port-status.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname, relative, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import { simple } from 'acorn-walk';

const root = resolve(new URL('..', import.meta.url).pathname);
const up = join(root, 'upstream/engine');
const ledger = join(root, 'PORT_STATUS.md');
const upstreamVersion = JSON.parse(readFileSync(join(up, 'package.json'), 'utf8')).version;

function graph(entry) {
  const seen = new Set();
  const stack = [entry];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const ast = parse(readFileSync(f, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
    const add = (src) => { if (typeof src === 'string' && src.startsWith('.')) stack.push(resolve(dirname(f), src)); };
    simple(ast, {
      ImportDeclaration: (n) => add(n.source.value),
      ExportNamedDeclaration: (n) => add(n.source?.value),
      ExportAllDeclaration: (n) => add(n.source.value),
      ImportExpression: (n) => add(n.source.value)
    });
  }
  return [...seen].map((f) => relative(up, f)).sort();
}

export function phaseOf(file) {
  if (file.startsWith('src/platform/graphics/webgpu/')) return 2;
  if (/gsplat/.test(file) || file.startsWith('src/framework/xr/')) return 3;
  return 1;
}

const files = graph(join(up, 'src/index.js'));
const old = new Map();
if (existsSync(ledger)) {
  for (const line of readFileSync(ledger, 'utf8').split('\n')) {
    const m = line.match(/^\| `([^`]+)` \| \d \| [\d,]+ \| (\w+) \| (.*) \|$/);
    if (m) old.set(m[1], { status: m[2], evidence: m[3] });
  }
}

const exportsList = Object.keys(await import(pathToFileURL(join(up, 'src/index.js')).href)).sort();
writeFileSync(join(root, 'test/upstream-exports.json'),
  JSON.stringify({ upstream: `playcanvas@${upstreamVersion}`, count: exportsList.length, exports: exportsList }, null, 1) + '\n');

const rows = files.map((f) => ({ f, phase: phaseOf(f), bytes: readFileSync(join(up, f)).length,
  ...(old.get(f) ?? { status: 'todo', evidence: '' }) }));
const fmt = (n) => n.toLocaleString('en-US');
const sum = (rs) => fmt(rs.reduce((a, r) => a + r.bytes, 0));
const statuses = ['verified', 'converted', 'todo'];
const table = [1, 2, 3, 'all'].map((p) => {
  const rs = p === 'all' ? rows : rows.filter((r) => r.phase === p);
  const cells = statuses.map((s) => { const x = rs.filter((r) => r.status === s); return `${x.length} / ${sum(x)}`; });
  return `| ${p === 'all' ? 'total' : p} | ${cells.join(' | ')} | ${rs.length} / ${sum(rs)} |`;
}).join('\n');

const out = `# playcanvaslil port status

Upstream: \`playcanvas@${upstreamVersion}\` (\`playcanvas/engine\` tag \`v${upstreamVersion}\`), submodule \`upstream/engine\`.
Scope: every \`src/**/*.js\` file reachable from \`src/index.js\` (${fmt(exportsList.length)} exports, listed in
\`test/upstream-exports.json\`). Regenerate with \`npm run status\`; statuses and evidence are kept across runs.

Phases: 1 = core runtime + WebGL2 + framework + extras + deprecated; 2 = \`src/platform/graphics/webgpu\`;
3 = gaussian splatting (\`*gsplat*\`) and XR (\`src/framework/xr\`).
Statuses: \`todo\` (upstream JS), \`converted\` (LilScript, upstream tests redirected and green),
\`verified\` (converted + differential tests + rendering suite).

| Phase | verified (files / bytes) | converted | todo | total |
| --- | ---: | ---: | ---: | ---: |
${table}

| Upstream file | Phase | Source bytes | Status | Evidence |
| --- | ---: | ---: | --- | --- |
${rows.map((r) => `| \`${r.f}\` | ${r.phase} | ${fmt(r.bytes)} | ${r.status} | ${r.evidence} |`).join('\n')}
`;
writeFileSync(ledger, out);
const conv = rows.filter((r) => r.status !== 'todo');
console.log(`${rows.length} files, ${sum(rows)} bytes; converted+verified ${conv.length} (${sum(conv)} bytes); exports ${exportsList.length}`);
