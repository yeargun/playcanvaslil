// node scripts/lanes/extras/set-status.mjs <upstream src path> <field>=<value>...   (module=…, status=…, evidence=a,b)
import { readFileSync, writeFileSync } from 'node:fs';
const path = new URL('../../../docs/lanes/extras.status.json', import.meta.url);
const status = JSON.parse(readFileSync(path, 'utf8'));
const [file, ...sets] = process.argv.slice(2);
const entry = status.files[file];
if (!entry) throw new Error(`not in lane: ${file}`);
for (const s of sets) {
  const [k, v] = s.split(/=(.*)/s);
  entry[k] = k === 'evidence' ? (v ? v.split(',') : []) : v;
}
writeFileSync(path, JSON.stringify(status, null, 2) + '\n');
