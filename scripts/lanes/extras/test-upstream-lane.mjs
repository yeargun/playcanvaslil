// `scripts/test-upstream.mjs --lane extras` on a lane build whose external upstream imports are written relative to
// dist/ ("../upstream/..."): the build is copied to .tmp/extras-lane.mjs, where those paths resolve, and the suite
// runs with `--build` on the copy. Extra arguments pass through (test filters, --also).
import { copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const copy = join(root, '.tmp/extras-lane.mjs');
copyFileSync(join(root, '.tmp/lanes/extras.mjs'), copy);
const r = spawnSync(process.execPath, ['scripts/test-upstream.mjs', '--lane', 'extras', '--build', copy,
  ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
