// Byte-identity check of src/graphics/shader-chunks.lil against upstream's chunk modules. The chunk modules
// only have a default export, so the redirected upstream suite cannot route them to the build: this compares
// every string constant with the upstream default it replaces.
// usage: node test/lanes/graphics/shader-chunks.check.mjs
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const chunks = 'upstream/engine/src/platform/graphics/shader-chunks/';
const map = {
  dispatchThreadsCS: 'compute/dispatch-threads.js', sceneColorCS: 'compute/scene-color.js',
  sceneDepthCS: 'compute/scene-depth.js', gles3FS: 'frag/gles3.js', halfTypesFS: 'frag/half-types.js',
  sharedWgslFS: 'frag/shared-wgsl.js', sharedFS: 'frag/shared.js', webgpuClearFS: 'frag/webgpu-clear.js',
  webgpuDepthResolveFS: 'frag/webgpu-depth-resolve.js', webgpuMipmap3dFS: 'frag/webgpu-mipmap-3d.js',
  webgpuMipmapFS: 'frag/webgpu-mipmap.js', webgpuWgslFS: 'frag/webgpu-wgsl.js', webgpuFS: 'frag/webgpu.js',
  gles3VS: 'vert/gles3.js', webgpuWgslVS: 'vert/webgpu-wgsl.js', webgpuVS: 'vert/webgpu.js'
};
const source = readFileSync(resolve(root, 'src/graphics/shader-chunks.lil'), 'utf8');
const ours = new Map([...source.matchAll(/^export const string (\w+) = ("(?:[^"\\]|\\.)*");$/gm)].map((m) => [m[1], JSON.parse(m[2])]));
let failures = 0;
for (const [name, file] of Object.entries(map)) {
  const upstream = (await import(resolve(root, chunks + file))).default;
  if (ours.get(name) !== upstream) { failures++; console.log(`DIFFERS ${name} (${file})`); }
}
if (ours.size !== Object.keys(map).length) { failures++; console.log(`expected ${Object.keys(map).length} chunks, found ${ours.size}`); }
console.log(JSON.stringify({ chunks: Object.keys(map).length, failures }));
process.exit(failures ? 1 : 0);
