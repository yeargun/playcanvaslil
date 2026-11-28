// Orientation for a round: branch and sync state, ledger totals, lane branches, locks, dist size.
// Usage: node scripts/agent/whereami.mjs
import { execSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { gzipSync, brotliCompressSync } from 'node:zlib';

const root = resolve(new URL('../..', import.meta.url).pathname);
const sh = (c, cwd = root) => { try { return execSync(c, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
console.log(`checkout ${root} on ${sh('git rev-parse --abbrev-ref HEAD')}`);
const ab = sh('git rev-list --left-right --count HEAD...origin/main');
if (ab) { const [ahead, behind] = ab.split(/\s+/); console.log(`vs origin/main (last fetch): ${ahead} ahead, ${behind} behind`); }
const dirty = sh('git status --porcelain');
console.log(dirty ? `working tree: ${dirty.split('\n').length} changed paths` : 'working tree: clean');
console.log('recent:\n' + sh('git log --oneline -5').replace(/^/gm, '  '));

const status = readFileSync(resolve(root, 'PORT_STATUS.md'), 'utf8');
const total = status.match(/^\| total \| (.*) \|$/m);
if (total) console.log('ledger (verified | converted | todo | total): ' + total[1]);

for (const l of ['graphics', 'shaderlib', 'scene', 'components', 'framework', 'extras', 'next']) {
  const head = sh(`git log --oneline -1 lane/${l}`);
  const unmerged = sh(`git rev-list --count HEAD..lane/${l}`);
  const behind = sh(`git rev-list --count lane/${l}..HEAD`);
  const wt = resolve(homedir(), 'playcanvaslil-lanes', l);
  const ch = existsSync(wt) ? sh('git status --porcelain', wt) : '';
  console.log(`lane ${l.padEnd(10)} ${head.slice(0, 64)} (+${unmerged || 0} unmerged, ${behind || 0} behind main)${ch ? ` [${ch.split('\n').length} dirty]` : ''}`);
}
for (const kind of ['compiler', 'test']) {
  const job = resolve(homedir(), 'eddocu-work/playcanvaslil', `${kind}.lock`);
  const lock = existsSync(resolve(homedir(), 'eddocu-work/playcanvaslil')) ? job : resolve(tmpdir(), `playcanvaslil-${kind}.lock`);
  if (existsSync(lock)) {
    let pid = ''; try { pid = readFileSync(resolve(lock, 'pid'), 'utf8').trim(); } catch {}
    console.log(`${kind} lock held by pid ${pid || '?'} (${sh(`ps -o args= -p ${pid}`).slice(0, 80) || 'not running'})`);
  } else console.log(`${kind} lock free`);
}
const dist = resolve(root, 'dist/playcanvaslil.mjs');
if (existsSync(dist)) {
  const b = readFileSync(dist);
  console.log(`dist/playcanvaslil.mjs ${b.length} raw / ${gzipSync(b, { level: 9 }).length} gz / ${brotliCompressSync(b).length} br, built ${statSync(dist).mtime.toISOString()}`);
}
