// The framework lane's test build: the package entry plus the lane's internals. The package exports upstream's
// public names only (scripts/lane-entry.mjs), so internal classes the upstream tests import by path (AnimState,
// AnimCache, getLang...) would otherwise load from upstream and test nothing of ours. This entry adds the
// barrel's internal names, so the test redirect reaches them. It never ships.
//   node scripts/lanes/framework/test-build.mjs   -> .tmp/framework-test.mjs (development build)
// Run the tests with: node scripts/test-upstream.mjs --lane framework --build .tmp/framework-test.mjs
// Parallel work: --extra <file.lil> appends that file's lines (imports/exports of modules not yet in the barrel,
// paths relative to .tmp/) and --out <file.mjs> picks the output, so several agents never share files.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { barrelExports, updateEntry } from '../../lane-entry.mjs';

const root = resolve(new URL('../../..', import.meta.url).pathname);
updateEntry();
const pkg = readFileSync(join(root, 'src/playcanvaslil.lil'), 'utf8').replace(/(from |import )"\.\//g, '$1"../src/');
const publicNames = new Set(JSON.parse(readFileSync(join(root, 'test/upstream-exports.json'), 'utf8')).exports);
const barrel = barrelExports(readFileSync(join(root, 'src/framework/index.lil'), 'utf8'));
const internal = barrel.names.filter((n) => !publicNames.has(n));
const ctors = barrel.ctors.filter((n) => !publicNames.has(n));
const lines = [pkg.trimEnd(), '', '// framework internals, for the upstream tests only'];
if (internal.length) lines.push(`import { ${internal.join(', ')} } from "../src/framework/index.lil";`, `export { ${internal.join(', ')} };`);
for (const c of ctors) lines.push(`export constructor ${c};`);
const opt = (name, dflt) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : dflt; };
const extra = opt('--extra', null);
if (extra) lines.push('', readFileSync(resolve(root, extra), 'utf8').trimEnd());
const outFile = opt('--out', '.tmp/framework-test.mjs');
const entryFile = outFile.replace(/\.mjs$/, '') + '-entry.lil';
mkdirSync(join(root, '.tmp'), { recursive: true });
writeFileSync(join(root, entryFile), lines.join('\n') + '\n');
const r = spawnSync(process.execPath, ['scripts/build.mjs', '--lane', 'framework', '--entry', entryFile, '--out', outFile],
  { cwd: root, stdio: 'inherit', env: { ...process.env, LILSCRIPT_COMPILER: process.env.LILSCRIPT_COMPILER ?? `${process.env.HOME}/eddocu-work/playcanvaslil/lilc` } });
process.exit(r.status ?? 1);
