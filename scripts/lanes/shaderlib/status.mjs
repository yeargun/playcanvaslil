#!/usr/bin/env node
// Writes docs/lanes/shaderlib.status.json: every upstream file the shaderlib lane owns, with its
// bytes, status and evidence. Statuses already recorded as `converted` or `verified` are kept;
// generated chunk files get their generation and differential evidence from the chunk manifest.
//
// Usage: node scripts/lanes/shaderlib/status.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const src = path.join(root, 'upstream/engine/src');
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
    if (kept && kept.status !== 'todo') Object.assign(entry, { status: kept.status, evidence: kept.evidence });
    out[rel] = entry;
}

fs.mkdirSync(path.dirname(statusPath), { recursive: true });
fs.writeFileSync(statusPath, `${JSON.stringify({ lane: 'shaderlib', upstream: 'v2.24.2', files: out }, null, 2)}\n`);

const all = Object.values(out);
const sum = list => list.reduce((n, e) => n + e.bytes, 0);
const by = s => all.filter(e => e.status === s);
const gen = all.filter(e => e.status === 'todo' && e.evidence);
console.log(`${all.length} files, ${sum(all)} bytes: verified ${by('verified').length}, converted ${by('converted').length}, ` +
    `todo ${by('todo').length} (of which generated + differential, awaiting redirect: ${gen.length} files, ${sum(gen)} bytes)`);
