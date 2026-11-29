#!/usr/bin/env node
// Writes docs/lanes/shaderlib.status.json: every upstream file the shaderlib lane owns, with its
// bytes, status and evidence. Statuses already recorded as `converted` or `verified` are kept;
// generated chunk files get their generation and differential evidence from the chunk manifest.
//
// Usage: node scripts/lanes/shaderlib/status.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TARGET, upstreamSrc } from './upstream.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const src = upstreamSrc();
const statusPath = path.join(root, 'docs/lanes/shaderlib.status.json');
const manifestPath = path.join(root, 'src/shaderlib/chunks/manifest.json');

function walk(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (p.endsWith('.js')) out.push(p);
    }
    return out;
}

const files = [
    ...walk(path.join(src, 'scene/shader-lib')),
    ...walk(path.join(src, 'scene/materials')),
    path.join(src, 'scene/shader-pass.js'),
    path.join(src, 'scene/camera-shader-params.js')
];

const previous = fs.existsSync(statusPath) ? JSON.parse(fs.readFileSync(statusPath, 'utf8')).files : {};
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
const differential = 'test/lanes/shaderlib/chunks.differential.mjs byte-identical';

// hand-written ports and the tests that back them (test/lanes/shaderlib/leaves.test.mjs runs the
// differential and then the upstream suite with these files redirected, against the baseline)
const suite = 'upstream suite matches baseline with the file redirected (leaves.test.mjs)';
const ported = {
    'scene/shader-lib/chunk-utils.js': ['verified', `src/shaderlib/chunk-utils.lil; differential: every encoding, equal results; ${suite}`],
    'scene/shader-pass.js': ['verified', `src/shaderlib/shader-pass.lil; differential: pass tables, defines in order, per-device cache, user options; ${suite}`],
    'scene/shader-lib/shader-chunks.js': ['verified', `src/shaderlib/shader-chunks.lil (maps are the native ShaderChunkMap); differential: per-device/language maps, 60 random edit sequences of key/useWGSL/isDirty/version/entries, copy, registerValidation; ${suite}`],
    'scene/shader-lib/get-program-library.js': ['verified', `src/shaderlib/get-program-library.lil; differential: unset device throws as upstream, first library kept; ${suite}`],
    'scene/shader-lib/programs/shader-generator.js': ['verified', `src/shaderlib/shader-generator.lil; differential: definesHash of 400 random define maps (mixed value types, escapes) equal; ${suite}`],
    'scene/shader-lib/programs/lit-options-utils.js': ['verified', `src/shaderlib/lit-options-utils.lil; differential: generateKey/generateLightsKey of 300 randomly edited options (sparse lights, chunk keys, user props) equal; ${suite}`],
    'scene/shader-lib/programs/lit-shader-options.js': ['verified', `src/shaderlib/lit-shader-options.lil; differential: own keys in order, every default value and type equal; ${suite}`],
    'scene/camera-shader-params.js': ['converted', `src/shaderlib/camera-shader-params.lil; differential: 20 runs x 300 random setters, defines/getters/markDirty calls equal, hash equality classes equal (hash value is internal and differs); ${suite}`],
    'scene/shader-lib/program-library.js': ['converted', `src/shaderlib/program-library.lil; ${suite}; program-source differential pending`],
    'scene/shader-lib/shader-utils.js': ['converted', `src/shaderlib/shader-utils.lil; ${suite}; program-source differential pending`],
    'scene/shader-lib/shader-chunk-map.js': ['converted', `src/shaderlib/shader-chunk-map.lil; ${suite}; program-source differential pending`],
    'scene/shader-lib/glsl/chunks/chunk-validation.js': ['converted', `src/shaderlib/chunk-validation.lil; ${suite}; program-source differential pending`],
    'scene/shader-lib/programs/shader-generator-shader.js': ['converted', `src/shaderlib/shader-generator-shader.lil; ${suite}; program-source differential pending`],
    'scene/shader-lib/programs/lit-shader.js': ['converted', `src/shaderlib/lit-shader.lil; ${suite}; program-source differential pending`],
    'scene/shader-lib/programs/lit.js': ['converted', `src/shaderlib/lit.lil; ${suite}; program-source differential pending`],
    'scene/shader-lib/programs/particle.js': ['converted', `src/shaderlib/particle.lil; ${suite}; program-source differential pending`],
    'scene/shader-lib/programs/standard.js': ['converted', `src/shaderlib/standard.lil; ${suite}; program-source differential pending`],
    'scene/materials/standard-material-options.js': ['converted', `src/shaderlib/standard-material-options.lil; ${suite}; program-source differential pending`],
    'scene/materials/lit-material-options.js': ['converted', `src/shaderlib/lit-material-options.lil; ${suite}; program-source differential pending`],
    'scene/materials/material-property.js': ['converted', `src/shaderlib/material-property.lil; ${suite}; program-source differential pending`],
    'scene/materials/material-uniform-buffer-layout.js': ['converted', `src/shaderlib/material-uniform-buffer-layout.lil; ${suite}; program-source differential pending`],
    'scene/materials/default-material.js': ['converted', `src/shaderlib/default-material.lil; ${suite}; program-source differential pending`],
    'scene/materials/material-debug.js': ['converted', `src/shaderlib/material-debug.lil; ${suite}; program-source differential pending`],
    'scene/materials/material.js': ['converted', `src/shaderlib/material.lil; ${suite}; program-source differential pending`],
    'scene/materials/shader-material.js': ['converted', `src/shaderlib/shader-material.lil; ${suite}; program-source differential pending`],
    'scene/materials/lit-material.js': ['converted', `src/shaderlib/lit-material.lil; ${suite}; program-source differential pending`],
    'scene/materials/lit-material-options-builder.js': ['converted', `src/shaderlib/lit-material-options-builder.lil; ${suite}; program-source differential pending`],
    'scene/materials/standard-material-map-transforms.js': ['converted', `src/shaderlib/standard-material-map-transforms.lil; ${suite}; program-source differential pending`],
    'scene/materials/standard-material-options-builder.js': ['converted', `src/shaderlib/standard-material-options-builder.lil; ${suite}; program-source differential pending`],
    'scene/materials/standard-material-parameters.js': ['converted', `src/shaderlib/standard-material-parameters.lil; ${suite}; program-source differential pending`],
    'scene/materials/standard-material-textures.js': ['converted', `src/shaderlib/standard-material-textures.lil; ${suite}; program-source differential pending`],
    'scene/materials/standard-material-validator.js': ['converted', `src/shaderlib/standard-material-validator.lil; ${suite}; program-source differential pending`]
};

// Who imports each upstream module by path, outside the collection files: other upstream src (still upstream or
// owned by other lanes) and upstream tests. A chunk file nobody else imports is served, wherever tests reach it,
// by the redirected collections, i.e. by our generated data.
const engineRoot = path.dirname(src);
const importersOf = new Map();
const isCollection = f => /scene\/shader-lib\/(glsl|wgsl)\/collections\//.test(f);
for (const dir of ['src', 'test']) {
    const walkAll = (d, acc = []) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) walkAll(p, acc); else if (/\.m?js$/.test(p)) acc.push(p);
        }
        return acc;
    };
    for (const f of walkAll(path.join(engineRoot, dir))) {
        if (isCollection(f)) continue;
        for (const m of fs.readFileSync(f, 'utf8').matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
            const target = path.normalize(path.join(path.dirname(f), m[1]));
            if (!importersOf.has(target)) importersOf.set(target, []);
            importersOf.get(target).push(path.relative(engineRoot, f));
        }
    }
}
const collectionEvidence = 'src/shaderlib/chunks/<lang>/collections.lil (name/code tables + chunk-collection.lil objects); redirected in leaves.test.mjs, suite matches baseline; collections.differential.mjs (keys in order, values, ShaderChunkMap#add) and programs.differential.mjs run on our collections (GLSL, clustered, WGSL), 0 differ';

const out = {};
for (const file of files) {
    const rel = path.relative(src, file).split(path.sep).join('/');
    const entry = { bytes: fs.statSync(file).size, status: 'todo' };
    const generated = Object.entries(manifest).filter(([k]) => k.startsWith(`${rel}#`)).map(([, v]) => v);
    if (generated.length) {
        entry.evidence = `generated into src/shaderlib/chunks/${generated[0].module}.lil (${generated.map(g => g.name).join(', ')}); ${differential}`;
    } else if (/^scene\/shader-lib\/(glsl|wgsl)\/collections\//.test(rel)) {
        entry.evidence = `generated into src/shaderlib/chunks/${rel.split('/')[2]}/collections.lil; ${differential} (names, order, code)`;
    }
    const kept = previous[rel];
    // a status recorded with more evidence (verified over converted) is never downgraded by the table
    const rank = { todo: 0, converted: 1, verified: 2 };
    if (ported[rel]) [entry.status, entry.evidence] = ported[rel];
    if (isCollection(file)) [entry.status, entry.evidence] = ['verified', collectionEvidence.replace('<lang>', rel.split('/')[2])];
    else if (generated.length) {
        const others = importersOf.get(file) ?? [];
        if (!others.length) {
            entry.status = 'verified';
            entry.evidence += '; imported only by the collections, which tests reach redirected (our data); collections.differential.mjs equal';
        } else {
            entry.evidence += `; still loaded upstream by ${others.join(', ')} (default export: R7b, or the owning lane imports the native const)`;
        }
    }
    if (kept && rank[kept.status] > rank[entry.status]) Object.assign(entry, { status: kept.status, evidence: kept.evidence });
    out[rel] = entry;
}

fs.mkdirSync(path.dirname(statusPath), { recursive: true });
fs.writeFileSync(statusPath, `${JSON.stringify({ lane: 'shaderlib', upstream: TARGET, files: out }, null, 2)}\n`);

const all = Object.values(out);
const sum = list => list.reduce((n, e) => n + e.bytes, 0);
const by = s => all.filter(e => e.status === s);
const gen = all.filter(e => e.status === 'todo' && e.evidence);
console.log(`${all.length} files, ${sum(all)} bytes: verified ${by('verified').length}, converted ${by('converted').length}, ` +
    `todo ${by('todo').length} (of which generated + differential, awaiting redirect: ${gen.length} files, ${sum(gen)} bytes)`);
