// Runs every test/differential/*.differential.mjs against a build (default dist/playcanvaslil.mjs).
//   node scripts/test-differential.mjs [--build <file.mjs>] [filter...]
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const pass = bi >= 0 ? ['--build', argv[bi + 1]] : [];
const only = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--build');
const dir = join(root, 'test/differential');
let failed = 0;
for (const f of readdirSync(dir).filter((n) => n.endsWith('.differential.mjs')).sort()) {
  if (only.length && !only.some((o) => f.includes(o))) continue;
  const r = spawnSync(process.execPath, [join(dir, f), ...pass], { cwd: root, encoding: 'utf8' });
  const last = (r.stdout.trim().split('\n').pop() ?? '');
  console.log(`${r.status ? 'FAIL' : 'ok  '} ${f}: ${last}`);
  if (r.status) { failed++; console.log(r.stderr.split('\n').filter((l) => l.startsWith('DIFF') || /Error/.test(l)).slice(0, 10).join('\n')); }
}
process.exitCode = failed ? 1 : 0;
