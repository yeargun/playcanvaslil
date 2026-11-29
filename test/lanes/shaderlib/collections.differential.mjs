#!/usr/bin/env node
// Chunk-collection differential: the 8 objects the build exports (`shaderChunksGLSL`, `composeChunksWGSL`, ...)
// against upstream's collection modules. Keys in the same order (ShaderChunkMap#add iterates Object.entries, so
// the order shows in the map), values byte-identical, plain prototype, and `ShaderChunkMap#add` of each into a
// fresh map on both sides gives the same entries, size and key.
// Run after leaves.test.mjs (or point SHADERLIB_BUILD at a build that exports the collections).
import { ours, loadSrc, check, stats, report } from './diff-harness.mjs';

const names = ['shader', 'compose', 'gsplat', 'particle'];
const upChunkMap = (await loadSrc('scene/shader-lib/shader-chunk-map.js')).ShaderChunkMap;
for (const lang of ['glsl', 'wgsl']) {
    for (const name of names) {
        const exportName = `${name}Chunks${lang.toUpperCase()}`;
        const upstream = (await loadSrc(`scene/shader-lib/${lang}/collections/${name}-chunks-${lang}.js`))[exportName];
        const mine = ours[exportName];
        const area = `${lang} ${name}`;
        if (!mine) throw new Error(`the build does not export ${exportName}`);
        check(area, 'prototype', Object.getPrototypeOf(upstream) === Object.prototype, Object.getPrototypeOf(mine) === Object.prototype);
        check(area, 'keys', Object.keys(upstream).join('\n'), Object.keys(mine).join('\n'));
        for (const key of Object.keys(upstream)) check(area, key, upstream[key], mine[key]);
        const a = new upChunkMap().add(upstream), b = new ours.ShaderChunkMap().add(mine);
        check(area, 'map size', a.size, b.size);
        check(area, 'map entries', [...a].join('\n'), [...b].join('\n'));
        check(area, 'map key', a.key, b.key);
        const c = new upChunkMap().add(upstream, false).add(upstream, false), d = new ours.ShaderChunkMap().add(mine, false).add(mine, false);
        check(area, 'add without override', [...c].join('\n'), [...d].join('\n'));
    }
}
report('collections differential');
process.exit(stats.failures.length ? 1 : 0);
