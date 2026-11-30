// Builds test/lanes/next/internals.lil (the lane barrel's internals plus core math) into test-output/next-barrel.mjs (development
// mode; --release for production). The package build drops the lane's internal names, so differentials of
// internal modules import this file. Runs the compiler through the lane's locking `lilc` wrapper.
//   node scripts/lanes/next/build-internals.mjs [--release] [--entry test/lanes/next/<slice>.lil --name <slice>]
// With --entry, builds that entry alone into test-output/<name>.mjs (an agent's slice, isolated from the others).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const compiler = process.env.LILSCRIPT_COMPILER ?? join(homedir(), 'eddocu-work/playcanvaslil/lilc');
const out = join(root, '.tmp', `next-internals-${process.pid}`);
const release = process.argv.includes('--release');
const arg = (flag) => { const i = process.argv.indexOf(flag); return i >= 0 ? process.argv[i + 1] : undefined; };
const entry = arg('--entry');
const name = arg('--name') ?? 'next-barrel';
const t0 = performance.now();
// A slice replaces the configured `public` entry (a second --entry of that name is refused), through a copy of the
// config written next to it so its relative paths still resolve.
const baseConfig = join(root, 'scripts/lanes/next/internals.toml');
let config = baseConfig;
if (entry) {
  config = join(root, 'scripts/lanes/next', `.slice-${process.pid}.toml`);
  writeFileSync(config, readFileSync(baseConfig, 'utf8')
    .replace(/^public = ".*"$/m, `public = ${JSON.stringify(resolve(root, entry))}`));
}
const r = spawnSync(compiler, ['--config', config, '--target', 'js-module',
  '--mode', release ? 'production' : 'development', '--out-dir', out], { cwd: root, stdio: 'inherit' });
if (entry) rmSync(config, { force: true });
if (r.status === 0) {
  mkdirSync(join(root, 'test-output'), { recursive: true });
  // Foreign imports come out relative to the config's directory (scripts/lanes/next); rebase them onto test-output.
  const code = readFileSync(join(out, 'next-barrel.mjs'), 'utf8').replaceAll('"../../../upstream/', '"../upstream/');
  writeFileSync(join(root, `test-output/${name}.mjs`), code);
}
rmSync(out, { recursive: true, force: true });
console.log(`${r.status === 0 ? 'built' : 'FAILED'} test-output/${name}.mjs in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
process.exit(r.status ?? 1);
