// Upstream modules the build still imports as externals, and the converted modules each one drags in a second copy
// of. Everything an external imports, transitively, is upstream's own file, so a converted module in that closure
// exists twice (two registries, two classes for `instanceof`).
//   node scripts/external-closure.mjs [build.mjs]   (default dist/playcanvaslil.mjs); exit 1 when any closure
//   holds a converted module.
import { readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const src = 'upstream/engine/src/';
const build = readFileSync(process.argv[2] ?? 'dist/playcanvaslil.mjs', 'utf8');
const externals = [...new Set([...build.matchAll(/from\s*"(?:\.\.\/)+upstream\/engine\/src\/([^"]+)"/g)].map((m) => m[1]))];
const ledger = readFileSync('PORT_STATUS.md', 'utf8');
const converted = new Set([...ledger.matchAll(/^\| `src\/([^`]+)` \|[^|]*\|[^|]*\| (?:converted|verified) /gm)].map((m) => m[1]));
const importsOf = (file) => {
  let text = '';
  try { text = readFileSync(src + file, 'utf8'); } catch { return []; }
  return [...text.matchAll(/^\s*(?:import|export)[^'"]*?from\s+['"](\.[^'"]+)['"]/gm)].map((m) => normalize(join(dirname(file), m[1])));
};
let duplicated = 0;
for (const external of externals) {
  const seen = new Set([external]);
  const stack = [external];
  while (stack.length) for (const next of importsOf(stack.pop())) if (!seen.has(next)) { seen.add(next); stack.push(next); }
  const dup = [...seen].filter((f) => converted.has(f)).sort();
  duplicated += dup.length;
  console.log(`${external}: closure ${seen.size}, converted copies ${dup.length}${dup.length ? `: ${dup.join(' ')}` : ''}`);
}
console.log(`${externals.length} externals, ${duplicated} converted copies`);
process.exitCode = duplicated ? 1 : 0;
