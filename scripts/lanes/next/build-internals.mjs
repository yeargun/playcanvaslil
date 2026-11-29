// Builds test/lanes/next/internals.lil (the lane barrel's internals plus core math) into test-output/next-barrel.mjs (development
// mode; --release for production). The package build drops the lane's internal names, so differentials of
// internal modules import this file. Runs the compiler through the lane's locking `lilc` wrapper.
//   node scripts/lanes/next/build-internals.mjs [--release]
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const compiler = process.env.LILSCRIPT_COMPILER ?? join(homedir(), 'eddocu-work/playcanvaslil/lilc');
const out = join(root, '.tmp', `next-internals-${process.pid}`);
const release = process.argv.includes('--release');
const t0 = performance.now();
const r = spawnSync(compiler, ['--config', join(root, 'scripts/lanes/next/internals.toml'), '--target', 'js-module',
  '--mode', release ? 'production' : 'development', '--out-dir', out], { cwd: root, stdio: 'inherit' });
if (r.status === 0) {
  mkdirSync(join(root, 'test-output'), { recursive: true });
  copyFileSync(join(out, 'next-barrel.mjs'), join(root, 'test-output/next-barrel.mjs'));
}
rmSync(out, { recursive: true, force: true });
console.log(`${r.status === 0 ? 'built' : 'FAILED'} test-output/next-barrel.mjs in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
process.exit(r.status ?? 1);
