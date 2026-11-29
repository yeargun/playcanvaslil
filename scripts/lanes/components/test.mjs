// Components-lane upstream test run shaped like the merged package's: everything PORT_STATUS.md lists as converted
// (all lanes; the lane code imports other lanes' native classes such as GraphNode, so `instanceof` needs them
// redirected too) plus this lane's converted files from docs/lanes/components.status.json, against the lane build.
//   node scripts/lanes/components/test.mjs [--build <file>] [test-file filters...] [other test-upstream flags]
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const status = JSON.parse(readFileSync(join(root, 'docs/lanes/components.status.json'), 'utf8'));
const also = Object.entries(status.files ?? status).filter(([, v]) => v.status !== 'todo').map(([f]) => f);
const args = process.argv.slice(2);
if (!args.includes('--build')) args.push('--build', '.lane-out/components.mjs');
const r = spawnSync(process.execPath, [join(root, 'scripts/test-upstream.mjs'), '--also', also.join(','), ...args],
  { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
