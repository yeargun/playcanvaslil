// Machine-wide locks shared with ~/eddocu-work/playcanvaslil/with-lock and the lanes' `lilc` wrapper.
//   compiler: one LilScript compiler job at a time.
//   test:     one upstream mocha run at a time (upstream test/fixtures.mjs listens on the fixed port 3210).
// A lock held by one of our ancestors (`with-lock npm run build`) counts as ours.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const jobDir = resolve(homedir(), 'eddocu-work/playcanvaslil');
const pause = new Int32Array(new SharedArrayBuffer(4));

function ancestors() {
  const seen = new Set();
  for (let p = process.ppid; p > 1 && !seen.has(p);) {
    seen.add(p);
    p = Number(spawnSync('ps', ['-o', 'ppid=', '-p', String(p)], { encoding: 'utf8' }).stdout.trim()) || 0;
  }
  return seen;
}

// Blocks until the lock is held; returns { waitedMs, release() }.
export function acquire(kind) {
  const dir = existsSync(jobDir) ? resolve(jobDir, `${kind}.lock`) : resolve(tmpdir(), `playcanvaslil-${kind}.lock`);
  const mine = ancestors();
  const t0 = performance.now();
  for (;;) {
    try { mkdirSync(dir); writeFileSync(resolve(dir, 'pid'), String(process.pid)); break } catch {
      let owner = 0;
      try { owner = Number(readFileSync(resolve(dir, 'pid'), 'utf8')) } catch {}
      if (mine.has(owner)) return { waitedMs: performance.now() - t0, release() {} };
      let alive = false;
      try { if (owner) { process.kill(owner, 0); alive = true } } catch {}
      if (owner && !alive) { rmSync(dir, { recursive: true, force: true }); continue }
      if (!owner) { try { if (Date.now() - statSync(dir).mtimeMs > 10000) rmSync(dir, { recursive: true, force: true }) } catch {} }
      Atomics.wait(pause, 0, 0, 250);
    }
  }
  const release = () => rmSync(dir, { recursive: true, force: true });
  process.once('exit', release);
  return { waitedMs: performance.now() - t0, release };
}
