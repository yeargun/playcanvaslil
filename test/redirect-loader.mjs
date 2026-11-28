// Redirects upstream engine modules to playcanvaslil's public build while upstream tests run unchanged.
// PLAYCANVASLIL_REDIRECT names a JSON file: { "build": "<abs path to built module>", "files": ["src/...js", ...] }.
// Every import (from tests or from still-upstream src files) that resolves to a listed upstream file,
// and every bare `playcanvas` import, is served by a generated module re-exporting the build, so a single
// copy of each converted class exists. Unlisted files load from upstream unchanged.
import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const root = resolvePath(new URL('..', import.meta.url).pathname);
const config = process.env.PLAYCANVASLIL_REDIRECT ? JSON.parse(readFileSync(process.env.PLAYCANVASLIL_REDIRECT, 'utf8')) : null;
const upstreamSrc = pathToFileURL(resolvePath(root, 'upstream/engine')).href + '/';
const redirected = new Set((config?.files ?? []).map((f) => upstreamSrc + f));
const buildUrl = config?.build ? pathToFileURL(config.build).href : null;
const SHIM = 'playcanvaslil-shim:';

// Names exported by an ES module (static parse; `export *` sources are followed).
const exportCache = new Map();
function exportNames(file) {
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
const buildNames = config?.build ? exportNames(config.build) : new Set();
// Public `playcanvas` names must come from the build: a redirected file may fall back to upstream only for internals.
const publicNames = new Set(JSON.parse(readFileSync(resolvePath(root, 'test/upstream-exports.json'), 'utf8')).exports ?? []);

export async function resolve(specifier, context, nextResolve) {
  if (buildUrl) {
    if (specifier === 'playcanvas') return { url: `${SHIM}playcanvas`, shortCircuit: true };
    if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
      const url = new URL(specifier, context.parentURL).href;
      if (redirected.has(url)) return { url: `${SHIM}${url.slice(upstreamSrc.length)}`, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith(SHIM)) {
    const rel = url.slice(SHIM.length);
    let source = `export * from ${JSON.stringify(buildUrl)};\n`;
    if (rel !== 'playcanvas') {
      // Internal names the build does not export come from the upstream original (loaded unredirected).
      const missing = [...exportNames(fileURLToPath(upstreamSrc + rel))].filter((n) => !buildNames.has(n));
      const publicMissing = missing.filter((n) => publicNames.has(n));
      if (publicMissing.length) throw new Error(`playcanvaslil build lacks public ${publicMissing.join(', ')} of redirected ${rel}`);
      if (missing.length) source += `export { ${missing.join(', ')} } from ${JSON.stringify(upstreamSrc + rel + '?upstream')};\n`;
    }
    return { format: 'module', source, shortCircuit: true };
  }
  return nextLoad(url, context);
}
