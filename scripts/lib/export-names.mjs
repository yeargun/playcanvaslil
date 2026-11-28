// Names exported by an ES module (static parse; `export *` sources are followed). Shared by the test redirect
// loader and scripts/test-upstream.mjs.
import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { parse } from 'acorn';

const exportCache = new Map();
export function exportNames(file) {
  if (exportCache.has(file)) return exportCache.get(file);
  const names = new Set();
  exportCache.set(file, names);
  const ast = parse(readFileSync(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
  for (const n of ast.body) {
    if (n.type === 'ExportNamedDeclaration') {
      if (n.declaration?.declarations) for (const d of n.declaration.declarations) names.add(d.id.name);
      else if (n.declaration) names.add(n.declaration.id.name);
      for (const sp of n.specifiers) names.add(sp.exported.name ?? sp.exported.value);
    } else if (n.type === 'ExportDefaultDeclaration') names.add('default');
    else if (n.type === 'ExportAllDeclaration') {
      if (n.exported) names.add(n.exported.name);
      else if (n.source.value.startsWith('.')) for (const x of exportNames(resolvePath(file, '..', n.source.value))) if (x !== 'default') names.add(x);
    }
  }
  return names;
}
