#!/usr/bin/env node
// Differential for StandardMaterial: upstream's class and the build's, side by side in one process.
// Checks the accessor set, every default, then seeded random property writes: the value read back,
// the backing field, `_dirtyShader`, the uniforms marked modified, `_textureAssignmentVersion`, and
// `copy`. Run after leaves.test.mjs has built .tmp/shaderlib-leaves/out/leaves.mjs.
//
// Usage: node test/lanes/shaderlib/standard-material.differential.mjs [--iterations N]

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const engine = path.join(root, 'upstream/engine/src');
const ours = await import(pathToFileURL(path.join(root, '.tmp/shaderlib-leaves/out/leaves.mjs')).href);
const up = await import(pathToFileURL(path.join(engine, 'scene/materials/standard-material.js')).href);
const { Color } = await import(pathToFileURL(path.join(engine, 'core/math/color.js')).href);
const { Vec2 } = await import(pathToFileURL(path.join(engine, 'core/math/vec2.js')).href);
const { Vec3 } = await import(pathToFileURL(path.join(engine, 'core/math/vec3.js')).href);
const { Mat4 } = await import(pathToFileURL(path.join(engine, 'core/math/mat4.js')).href);
const { BoundingBox } = await import(pathToFileURL(path.join(engine, 'core/shape/bounding-box.js')).href);

const itArg = process.argv.indexOf('--iterations');
const iterations = itArg > 0 ? Number(process.argv[itArg + 1]) : 4000;

let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const pick = (xs) => xs[Math.floor(rand() * xs.length)];

let checks = 0;
const failures = [];
function eq(label, a, b) {
    checks++;
    const sa = show(a), sb = show(b);
    if (sa !== sb) failures.push(`${label}: upstream ${sa} vs ours ${sb}`);
}
function show(v) {
    if (v === null || v === undefined || typeof v !== 'object') return typeof v === 'number' ? (Object.is(v, -0) ? '-0' : String(v)) : String(v);
    if (Array.isArray(v)) return `[${v.map(show).join(',')}]`;
    if (v.fakeTexture) return `tex${v.id}`;
    if ('r' in v && 'a' in v) return `C(${v.r},${v.g},${v.b},${v.a})`;
    if ('x' in v && 'y' in v && !('z' in v)) return `V2(${v.x},${v.y})`;
    if (v.center && v.halfExtents) return `B(${show(v.center.x)},${v.center.y},${v.center.z};${v.halfExtents.x},${v.halfExtents.y},${v.halfExtents.z})`;
    if (v.data) return `M(${Array.from(v.data).join(',')})`;
    if (v instanceof Set) return `{${[...v].join(',')}}`;
    return Object.prototype.toString.call(v);
}

// StandardMaterial's own accessors (Material's are covered by the upstream suite).
function accessors(proto) {
    const names = new Set();
    for (const k of Object.getOwnPropertyNames(proto)) {
        const d = Object.getOwnPropertyDescriptor(proto, k);
        if (d.get || d.set) names.add(k);
    }
    return names;
}

const UpSM = up.StandardMaterial;
const OurSM = ours.StandardMaterial;
const upNames = [...accessors(UpSM.prototype)].sort();
const ourNames = [...accessors(OurSM.prototype)].sort();
eq('accessor names', upNames.join(' '), ourNames.join(' '));
eq('TEXTURE_PARAMETERS', UpSM.TEXTURE_PARAMETERS.join(','), OurSM.TEXTURE_PARAMETERS.join(','));
eq('CUBEMAP_PARAMETERS', UpSM.CUBEMAP_PARAMETERS.join(','), OurSM.CUBEMAP_PARAMETERS.join(','));

const quiet = new Set(['anisotropy', 'sheenTint', 'diffuseTint', 'emissiveTint', 'ambientTint', 'specularTint',
    'specularityFactorTint', 'aoMapVertexColor', 'diffuseMapVertexColor', 'specularMapVertexColor',
    'emissiveMapVertexColor', 'metalnessMapVertexColor', 'glossMapVertexColor', 'opacityMapVertexColor',
    'lightMapVertexColor', 'aoUvSet', 'sheenGlossiness', 'clearCoatGlossiness']);
const skip = new Set(['propertyDescriptors', 'textureDescriptors', 'textureIdentifiers', 'shaderChunks', 'chunks',
    'uniformBufferBindGroup', 'uniformBuffer', 'blendState', 'depthState', 'stencilFront', 'stencilBack',
    'shaderChunksVersion', 'hasShaderChunks', 'definesKey', 'prefilteredCubemaps']);
const props = upNames.filter((n) => !quiet.has(n) && !skip.has(n) && Object.getOwnPropertyDescriptor(UpSM.prototype, n).set);

const a0 = new UpSM(), b0 = new OurSM();
for (const n of props) eq(`default ${n}`, a0[n], b0[n]);
eq('default _dirtyShader', a0._dirtyShader, b0._dirtyShader);
eq('default modified', modified(a0), modified(b0));

function modified(m) {
    return [...(m._modifiedProperties ?? [])].map((p) => p.uniformName).join(',');
}

let texId = 0;
const textures = [null, undefined];
for (let i = 0; i < 4; i++) textures.push({ fakeTexture: true, id: ++texId, type: i & 1, format: i >> 1, encoding: i & 1 ? 'srgb' : 'linear' });

function valueFor(name, current) {
    if (current instanceof Color || name === 'diffuse' || name === 'emissive') {
        const r = pick([0, 0.5, 1]), g = pick([0, 1]), b = pick([0, 1]);
        return () => new Color(r, g, b);
    }
    if (current instanceof Vec2) {
        const x = pick([0, 1, 2]), y = pick([0, 1]);
        return () => new Vec2(x, y);
    }
    if (name === 'planarReflectionMatrix') {
        const t = pick([0, 1, 2]);
        return () => new Mat4().setTranslate(t, 1, 2);
    }
    if (name === 'cubeMapProjectionBox') {
        const v = pick([null, 1, 2]);
        return () => (v === null ? null : new BoundingBox(new Vec3(0, v, 0), new Vec3(v, 1, 1)));
    }
    if (/Map$/.test(name) || name === 'cubeMap' || name === 'sphereMap' || name === 'envAtlas' ||
        name === 'planarReflectionMap' || name === 'ambientSH') {
        const t = pick(textures);
        return () => t;
    }
    if (/Channel$/.test(name)) { const c = pick(['r', 'g', 'b', 'a', 'rgb', 'gb']); return () => c; }
    if (typeof current === 'boolean') { const b = rand() < 0.5; return () => b; }
    if (typeof current === 'string') { const s = pick(['none', 'bayer8', 'mul', 'add', 'offset', 'occlusion']); return () => s; }
    if (name === 'alphaDither') { const v = pick([null, 0, 0.5, 1]); return () => v; }
    const v = pick([0, 0, 0.25, 0.5, 1, 2, -1]);
    return () => v;
}

for (let it = 0; it < iterations; it++) {
    const a = new UpSM(), b = new OurSM();
    a._dirtyShader = false; b._dirtyShader = false;
    a._modifiedProperties?.clear(); b._modifiedProperties?.clear();
    const steps = 1 + Math.floor(rand() * 6);
    for (let s = 0; s < steps; s++) {
        const name = pick(props);
        const make = valueFor(name, a[name]);
        a[name] = make();
        b[name] = make();
        eq(`#${it} ${name} read`, a[name], b[name]);
        eq(`#${it} ${name} backing`, a[`_${name}`], b[`_${name}`]);
        eq(`#${it} after ${name} _dirtyShader`, !!a._dirtyShader, !!b._dirtyShader);
        eq(`#${it} after ${name} modified`, modified(a), modified(b));
        eq(`#${it} after ${name} textureVersion`, a._textureAssignmentVersion, b._textureAssignmentVersion);
    }
    if (it % 8 === 0) {
        const ca = new UpSM().copy(a), cb = new OurSM().copy(b);
        for (const n of props) eq(`#${it} copy ${n}`, ca[n], cb[n]);
        eq(`#${it} copy modified`, modified(ca), modified(cb));
    }
}

const shown = failures.slice(0, 20);
for (const f of shown) console.log(`DIFF ${f}`);
console.log(`standard-material differential: ${checks} checks, ${failures.length} differ (${props.length} properties, ${iterations} materials)`);
process.exit(failures.length ? 1 : 0);
