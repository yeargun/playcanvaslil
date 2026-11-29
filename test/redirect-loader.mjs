// Redirects upstream engine modules to playcanvaslil's public build while upstream tests run unchanged.
// PLAYCANVASLIL_REDIRECT names a JSON file: { "build": "<abs path to built module>", "files": ["src/...js", ...] }.
// Every import (from tests or from still-upstream src files) that resolves to a listed upstream file,
// and every bare `playcanvas` import, is served by a generated module re-exporting the build, so a single
// copy of each converted class exists. Unlisted files load from upstream unchanged.
// The build's own upstream externals (scaffolding until their owner lane converts them) are the exception: what
// they import, transitively, resolves to the upstream originals. Redirecting those back into the build would form
// an ESM cycle the half-evaluated build cannot satisfy (TDZ on its constants). They import only leaf modules.
import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { exportNames } from '../scripts/lib/export-names.mjs';

const root = resolvePath(new URL('..', import.meta.url).pathname);
const config = process.env.PLAYCANVASLIL_REDIRECT ? JSON.parse(readFileSync(process.env.PLAYCANVASLIL_REDIRECT, 'utf8')) : null;
const upstreamSrc = pathToFileURL(resolvePath(root, 'upstream/engine')).href + '/';
const redirected = new Set((config?.files ?? []).map((f) => upstreamSrc + f));
const buildUrl = config?.build ? pathToFileURL(config.build).href : null;
const SHIM = 'playcanvaslil-shim:';
const externalClosure = new Set();
// Converted modules with identity (state tests patch, e.g. sinon stubs on `Debug.assert`) that upstream externals use
// only at call time: these resolve to the build even inside an external's closure, so one copy exists. Every other
// converted module stays the upstream original there (top-level reads during the build's own evaluation would hit
// the half-evaluated bundle: TDZ).
// The shader utilities are shared too: an external's own copy would read a second shader-pass registry, whose
// pass indices the build's renderer never allocated.
const SHARED_FROM_BUILD = new Set([
  'src/core/debug.js', 'src/scene/shader-lib/shader-utils.js',
  // graphics-device.js reaches these only at call time; one copy keeps its getResourceCounts instanceof checks true
  'src/platform/graphics/vertex-buffer.js', 'src/platform/graphics/index-buffer.js',
  'src/platform/graphics/uniform-buffer.js', 'src/platform/graphics/storage-buffer.js', 'src/platform/graphics/texture.js',
].map((f) => upstreamSrc + f));

const buildNames = config?.build ? exportNames(config.build) : new Set();
// Public `playcanvas` names must come from the build: a redirected file may fall back to upstream only for internals.
const publicNames = new Set(JSON.parse(readFileSync(resolvePath(root, 'test/upstream-exports.json'), 'utf8')).exports ?? []);

export async function resolve(specifier, context, nextResolve) {
  if (buildUrl) {
    if (specifier === 'playcanvas') return { url: `${SHIM}playcanvas`, shortCircuit: true };
    if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
      const url = new URL(specifier, context.parentURL).href;
      const parent = context.parentURL.replace(/\?upstream$/, '');
      if (parent === buildUrl || externalClosure.has(parent)) {
        if (redirected.has(url) && SHARED_FROM_BUILD.has(url)) return { url: `${SHIM}${url.slice(upstreamSrc.length)}`, shortCircuit: true };
        externalClosure.add(url);
        if (redirected.has(url)) return { url: url + '?upstream', shortCircuit: true };
        return nextResolve(specifier, context);
      }
      if (redirected.has(url)) return { url: `${SHIM}${url.slice(upstreamSrc.length)}`, shortCircuit: true };
    }
    // User module scripts (script handler tests) import upstream files by absolute file: URL.
    if (specifier.startsWith('file:') && context.parentURL !== buildUrl && !(context.parentURL ?? '').startsWith(upstreamSrc)) {
      if (redirected.has(specifier)) return { url: `${SHIM}${specifier.slice(upstreamSrc.length)}`, shortCircuit: true };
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
