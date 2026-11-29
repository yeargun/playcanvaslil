#!/usr/bin/env node
// Differential test of the generated shader chunks: compiles every module under
// src/shaderlib/chunks with LilScript and checks that every chunk and every collection entry is
// byte-identical to the value of the upstream module it came from. `--release` builds with
// `SHADER_CHUNKS_RELEASE = true` and compares with upstream's release-transformed sources
// (scripts/lanes/shaderlib/upstream.mjs, upstreamReleaseShaderLib).
//
// Usage: LILSCRIPT_COMPILER=~/eddocu-work/playcanvaslil/lilc node test/lanes/shaderlib/chunks.differential.mjs [--effort N] [--release]

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { upstreamReleaseShaderLib, upstreamSrc as upstreamSrc_ } from '../../../scripts/lanes/shaderlib/upstream.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const chunksDir = path.join(root, 'src/shaderlib/chunks');
const release = process.argv.includes('--release');
const upstreamSrc = release ? path.dirname(path.dirname(await upstreamReleaseShaderLib())) : upstreamSrc_();
const compiler = process.env.LILSCRIPT_COMPILER;
if (!compiler) throw new Error('set LILSCRIPT_COMPILER (lanes use ~/eddocu-work/playcanvaslil/lilc)');
const effortArg = process.argv.indexOf('--effort');
const profile = effortArg > 0 ? ['--effort', process.argv[effortArg + 1]] : ['--profile', 'dev'];

const manifest = JSON.parse(fs.readFileSync(path.join(chunksDir, 'manifest.json'), 'utf8'));

// one entry re-exporting every chunk as <lang>__<name>, and every collection array
const work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'shaderlib-chunks-')));
const relFromWork = m => path.relative(work, path.join(chunksDir, m)).split(path.sep).join('/');
const byModule = new Map();
for (const { module, name } of Object.values(manifest)) {
    if (!byModule.has(module)) byModule.set(module, new Set());
    byModule.get(module).add(name);
}
const lines = [];
const exported = [];
for (const [module, names] of byModule) {
    const lang = module.split('/')[0];
    const list = [...names].map((n) => {
        exported.push(`${lang}__${n}`);
        return `${n} as ${lang}__${n}`;
    });
    lines.push(`import { ${list.join(', ')} } from "${relFromWork(module)}";`);
}
const collectionExports = {};
for (const lang of ['glsl', 'wgsl']) {
    const src = fs.readFileSync(path.join(chunksDir, lang, 'collections.lil'), 'utf8');
    const names = [...src.matchAll(/^export const string\[\] (\w+)/gm)].map(m => m[1]);
    collectionExports[lang] = names;
    lines.push(`import { ${names.join(', ')} } from "${relFromWork(`${lang}/collections`)}";`);
    exported.push(...names);
}
lines.push(`export { ${exported.join(', ')} };`);
const entry = path.join(work, 'chunks.lil');
fs.writeFileSync(entry, `${lines.join('\n')}\n`);
fs.writeFileSync(path.join(work, 'lilscript.toml'), `[execution]\njobs = 1\n${release ? '\n[defines]\nSHADER_CHUNKS_RELEASE = true\n' : ''}`);

const out = path.join(work, 'chunks.mjs');
const started = performance.now();
execFileSync(compiler, [entry, ...profile, '--target', 'js-module', '-o', out], { stdio: ['ignore', 'ignore', 'inherit'] });
const buildMs = performance.now() - started;
const ours = await import(pathToFileURL(out).href);

let checked = 0;
const failures = [];
for (const [key, { module, name }] of Object.entries(manifest)) {
    const [file, binding] = key.split('#');
    const upstream = (await import(pathToFileURL(path.join(upstreamSrc, file)).href))[binding];
    const lang = module.split('/')[0];
    const value = ours[`${lang}__${name}`];
    checked++;
    if (value !== upstream) failures.push(`${key} -> ${lang}__${name}`);
}

// collections: same keys in the same order, same values
const collectionFiles = {
    glsl: ['compose-chunks-glsl', 'gsplat-chunks-glsl', 'particle-chunks-glsl', 'shader-chunks-glsl'],
    wgsl: ['compose-chunks-wgsl', 'gsplat-chunks-wgsl', 'particle-chunks-wgsl', 'shader-chunks-wgsl']
};
let entries = 0;
for (const [lang, files] of Object.entries(collectionFiles)) {
    for (const f of files) {
        const mod = await import(pathToFileURL(path.join(upstreamSrc, `scene/shader-lib/${lang}/collections/${f}.js`)).href);
        for (const [exportName, object] of Object.entries(mod)) {
            const base = exportName.replace(/(GLSL|WGSL)$/, '').replace(/Chunks$/, 'Chunk');
            const suffix = exportName.match(/(GLSL|WGSL)$/)[0];
            const names = ours[`${base}Names${suffix}`];
            const code = ours[`${base}Code${suffix}`];
            const keys = Object.keys(object);
            if (!names || names.length !== keys.length || keys.some((k, i) => names[i] !== k)) {
                failures.push(`${exportName}: names differ`);
                continue;
            }
            keys.forEach((k, i) => {
                entries++;
                if (code[i] !== object[k]) failures.push(`${exportName}.${k}: code differs`);
            });
        }
    }
}

const bundleBytes = fs.statSync(out).size;
if (process.env.KEEP_WORK) console.log('work dir', work); else fs.rmSync(work, { recursive: true, force: true });
console.log(`chunks: ${checked} upstream bindings, ${entries} collection entries compared${release ? ' (release text)' : ''}; bundle ${bundleBytes} bytes, build ${(buildMs / 1000).toFixed(1)} s (${profile.join(' ')})`);
if (failures.length) {
    console.error(`${failures.length} mismatch(es):\n  ${failures.slice(0, 20).join('\n  ')}`);
    process.exit(1);
}
console.log('all identical');
