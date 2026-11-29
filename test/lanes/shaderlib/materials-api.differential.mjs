#!/usr/bin/env node
// Materials API differential: the same seeded inputs through upstream and through the build for the
// material helpers that produce no shader:
//   - validateUserChunks called directly (chunk-validation.js);
//   - getMaterialLayout / getMaterialLayoutKey / MaterialUniformBufferLayout: keys, uniform offsets,
//     bind group formats, cache identity, the duplicate-name assert (material-uniform-buffer-layout.js);
//   - StandardMaterialValidator over random valid and invalid data (standard-material-validator.js);
//   - the ten material-debug helpers on stand-in materials and mesh instances, tracing on and off
//     (material-debug.js);
//   - getDefaultMaterial / setDefaultMaterial per device, and the device's destroy (default-material.js);
//   - MaterialProperty and its converters (material-property.js);
//   - the parameter tables (standard-material-parameters.js);
//   - texture identifiers, sharing and descriptors (standard-material-textures.js);
//   - StandardMaterialMapTransforms on stand-in materials (standard-material-map-transforms.js).
// Results, mutated inputs and console output compare exactly.
//
// Usage: SHADERLIB_BUILD=<leaves.mjs> node test/lanes/shaderlib/materials-api.differential.mjs
//          [--iterations N] [--seed S] [--verbose]

import {
    arg, ours, loadSrc, rand, pick, chance, int, createTestApp, both, check, checkRun, area, report, showValue,
    upTracing, resetOnce
} from './diff-harness.mjs';

const iterations = arg('--iterations', 2000);

const gc = await loadSrc('platform/graphics/constants.js');
const sc = await loadSrc('scene/constants.js');
const cc = await loadSrc('core/constants.js');
const { Texture } = await loadSrc('platform/graphics/texture.js');
const { Color } = await loadSrc('core/math/color.js');
const { Vec2 } = await loadSrc('core/math/vec2.js');
const up = {
    ...(await loadSrc('scene/shader-lib/glsl/chunks/chunk-validation.js')),
    ...(await loadSrc('scene/materials/material-uniform-buffer-layout.js')),
    ...(await loadSrc('scene/materials/material-property.js')),
    ...(await loadSrc('scene/materials/standard-material-validator.js')),
    ...(await loadSrc('scene/materials/material-debug.js')),
    ...(await loadSrc('scene/materials/default-material.js')),
    ...(await loadSrc('scene/materials/standard-material-parameters.js')),
    ...(await loadSrc('scene/materials/standard-material-textures.js')),
    ...(await loadSrc('scene/materials/standard-material-map-transforms.js')),
    _matTex2D: (await loadSrc('scene/shader-lib/programs/standard.js'))._matTex2D,
    // loads StandardMaterial, which fills _matTex2D (ours fills it as the build loads)
    StandardMaterial: (await loadSrc('scene/materials/standard-material.js')).StandardMaterial
};

const { device, teardown } = await createTestApp();
const n = share => Math.max(1, Math.round(iterations * share));

// own primitive fields of an object, in key order
const prims = o => (o ? Object.keys(o).filter(k => o[k] === null || typeof o[k] !== 'object' && typeof o[k] !== 'function')
    .map(k => `${k}=${showValue(o[k])}`).join(' ') : String(o));

// ---- module tables

{
    const A = 'tables';
    area(A).cases++;
    check(A, '_matTex2D', showValue(up._matTex2D), showValue(ours._matTex2D));
    for (const name of ['standardMaterialParameterTypes', 'standardMaterialCubemapParameters', 'standardMaterialTextureParameters', 'standardMaterialRemovedParameters']) {
        check(A, name, JSON.stringify(up[name]), JSON.stringify(ours[name]));
    }
}

// ---- chunk validation

const chunkNames = ['diffusePS', 'aoPS', 'glossPS', 'clearCoatGlossPS', 'normalVertexPS', 'aoSpecOccPS', 'endPS', 'reflectionCubePS',
    'twoSidedLightingPS', 'msdfPS', 'ambientPS', 'refractionCubePS', 'TBNPS', 'ambientPrefilteredCubePS', 'refractionPS', 'skyboxHDRPS',
    'fogExpPS', 'startVS', 'lightmapSinglePS', 'gsplatCustomizeVS', 'outputAlphaOpaque', 'myChunkPS', 'litMainPS',
    'constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty'];
const versions = [undefined, null, '', '1.51', '1.57', '1.6', '1.60', '1.62', '1.65', '1.70', '2.6', '2.23', '2.24', '3.0', '2', '2.', '.6',
    'abc', ' 2.6', '2.6.1', '-1.0', '+2.6', '10.0', '1e1.0', '2.x', '0x2.6', '02.06', '\t1.65', ' 2.24', '2.23 ', '1.7e', 2.6, true, 0];

function validationArea() {
    const A = 'validateUserChunks';
    for (let it = 0; it < n(0.5); it++) {
        const map = new Map();
        for (let i = 0; i < 1 + int(4); i++) map.set(pick(chunkNames), '');
        const version = pick(versions);
        area(A).cases++;
        resetOnce();
        checkRun(A, `#${it} ${showValue([...map.keys()])} version=${showValue(version)}`,
            both(() => up.validateUserChunks(map, version), () => ours.validateUserChunks(map, version)));
    }
}

// ---- material uniform buffer layout

// the element types material properties declare (arrays are `count`, never a raw *ARRAY type: with one, upstream's
// UniformFormat computes a NaN byteSize, the graphics lane's native one 0; that edge belongs to graphics)
const uniformTypes = [gc.UNIFORMTYPE_FLOAT, gc.UNIFORMTYPE_VEC2, gc.UNIFORMTYPE_VEC3, gc.UNIFORMTYPE_VEC4, gc.UNIFORMTYPE_INT,
    gc.UNIFORMTYPE_UINT, gc.UNIFORMTYPE_IVEC2, gc.UNIFORMTYPE_MAT4, gc.UNIFORMTYPE_MAT3];
// UniformFormat fields compared by name: the layout's formats come from upstream's class on one side and from the
// graphics lane's native class on the other, whose own-field order differs
const uniformFields = ['name', 'shortName', 'type', 'updateType', 'numComponents', 'count', 'byteSize', 'offset', 'invalid', 'isArrayType'];
// `invalid` is set only when true upstream, a typed bool natively: compared as truthiness
const uniformPrims = u => uniformFields.map(k => `${k}=${showValue(k === 'invalid' ? !!u[k] : u[k])}`).join(' ');
const uniformNames = ['material_diffuse', 'material_opacity', 'material_gloss', 'material_emissive', 'texture_diffuseMapTransform0',
    'texture_diffuseMapTransform1', 'material_alphaTest', 'uArr', 'material_specular', 'uZ', 'uA'];

function describeLayout(layout) {
    if (!layout) return String(layout);
    const ubf = layout.uniformBufferFormat;
    const bgf = layout.bindGroupFormat;
    return [
        `key=${layout.key} size=${ubf.byteSize}`,
        ...ubf.uniforms.map(u => `  ${uniformPrims(u)}`),
        `  map=${[...ubf.map.keys()].join(',')}`,
        `bind ubf=${bgf.uniformBufferFormats.map(prims).join(' | ')}`,
        `bind tex=${bgf.textureFormats.map(prims).join(' | ')}`,
        `bind storage=${bgf.storageTextureFormats.length}/${bgf.storageBufferFormats.length}`,
        `textures=${showValue(layout.textures)}`
    ].join('\n');
}

function layoutArea() {
    const A = 'material layout';
    const pool = [];
    for (let i = 0; i < 24; i++) {
        pool.push({ name: `p${i}`, uniformName: pick(uniformNames), type: pick(uniformTypes), count: pick([0, 0, 0, 2, 4]) });
    }
    const texPool = ['diffuse', 'normal', 'opacity', 'emissive', 'ao'].map(m => ({ name: `texture_${m}Map`, samplerName: `texture_${m}MapSampler`, mapName: `${m}Map` }));
    const upToOurs = new Map(), oursToUp = new Map();
    for (let it = 0; it < n(0.6); it++) {
        const specs = [];
        for (let i = 0; i < int(7); i++) specs.push(pick(pool));
        if (!chance(0.15)) {
            // unique uniform names, as material properties have
            const seen = new Set();
            for (let i = specs.length - 1; i >= 0; i--) {
                if (seen.has(specs[i].uniformName)) specs.splice(i, 1);
                else seen.add(specs[i].uniformName);
            }
        }
        const texForm = int(10);
        const textures = texForm === 0 ? undefined : texForm === 1 ? [] : texPool.filter(() => chance(0.4));
        const props = P => specs.map(s => new P(s.name, s.uniformName, s.type, () => {}, s.count));
        const label = `#${it} ${specs.map(s => `${s.uniformName}:${s.type}:${s.count}`).join(',')} textures=${textures ? textures.map(t => t.mapName) : textures}`;
        area(A).cases++;
        resetOnce();
        const run = both(() => {
            const ps = props(up.MaterialProperty);
            const before = ps.map(p => p.key).join(',');
            const key = textures === undefined ? up.getMaterialLayoutKey(ps) : up.getMaterialLayoutKey(ps, textures);
            const layout = textures === undefined ? up.getMaterialLayout(device, ps) : up.getMaterialLayout(device, ps, textures);
            return { key, layout, unsorted: before === ps.map(p => p.key).join(','), sameTextures: !textures || layout.textures === textures };
        }, () => {
            const ps = props(ours.MaterialProperty);
            const before = ps.map(p => p.key).join(',');
            const key = textures === undefined ? ours.getMaterialLayoutKey(ps) : ours.getMaterialLayoutKey(ps, textures);
            const layout = textures === undefined ? ours.getMaterialLayout(device, ps) : ours.getMaterialLayout(device, ps, textures);
            return { key, layout, unsorted: before === ps.map(p => p.key).join(','), sameTextures: !textures || layout.textures === textures };
        });
        const show = v => `${v.key} unsorted=${v.unsorted} sameTextures=${v.sameTextures}\n${describeLayout(v.layout)}`;
        if (checkRun(A, label, run, show)) {
            const [a, b] = [run[0].value.layout, run[1].value.layout];
            const ma = upToOurs.get(a), mb = oursToUp.get(b);
            check(A, `${label} cache class`, String(!!ma && ma !== b || !!mb && mb !== a), 'false');
            upToOurs.set(a, b);
            oursToUp.set(b, a);
        }
        if (it % 40 === 0) {
            // the constructor directly, and a null texture list
            const ps = specs.slice(0, 3);
            checkRun(A, `#${it} constructor`, both(() => new up.MaterialUniformBufferLayout(device, 'k', ps.map(s => new up.MaterialProperty(s.name, s.uniformName, s.type, null, s.count)), texPool.slice(0, 2)),
                () => new ours.MaterialUniformBufferLayout(device, 'k', ps.map(s => new ours.MaterialProperty(s.name, s.uniformName, s.type, null, s.count)), texPool.slice(0, 2))), describeLayout);
        }
    }
    resetOnce();
    checkRun('material layout null textures', 'getMaterialLayoutKey(props, null)', both(() => up.getMaterialLayoutKey([], null), () => ours.getMaterialLayoutKey([], null)));
    area('material layout null textures').cases++;
}

// ---- material property

function propertyArea() {
    const A = 'MaterialProperty';
    for (let it = 0; it < n(0.2); it++) {
        const args = [pick(['diffuse', 'opacity', 'x']), pick(uniformNames), pick(uniformTypes), null];
        if (chance(0.6)) args.push(pick([0, 2, 5]));
        area(A).cases++;
        // MaterialProperty is internal (not exported by upstream's index.js): ours may carry extra
        // fields (the Convert kind and typed reader slot), so compare upstream's own fields.
        const upKeys = Object.keys(new up.MaterialProperty(...args));
        const only = o => prims(Object.fromEntries(upKeys.map(k => [k, o[k]])));
        checkRun(A, `#${it} ${showValue(args)}`, both(() => only(new up.MaterialProperty(...args)), () => only(new ours.MaterialProperty(...args))));
        const v = pick([0, 1, 0.5, -0, true, false, null, undefined, 7.25]);
        const storage = () => new Float32Array(6).fill(9);
        checkRun(A, `#${it} convertFloat(${showValue(v)})`, both(() => { const s = storage(); up.convertFloat(v, s, 2); return s; }, () => { const s = storage(); ours.convertFloat(v, s, 2); return s; }));
        checkRun(A, `#${it} convertBoolean(${showValue(v)})`, both(() => { const s = storage(); up.convertBoolean(v, s, 1); return s; }, () => { const s = storage(); ours.convertBoolean(v, s, 1); return s; }));
        const rgb = [rand(), rand() * 2, pick([0, 1, 0.04045, 0.5])];
        const offset = 3 * int(2);
        checkRun(A, `#${it} convertColorToLinear(${rgb})`, both(() => { const s = storage(); up.convertColorToLinear(new Color(...rgb), s, offset); return s; },
            () => { const s = storage(); ours.convertColorToLinear(new ours.Color(...rgb), s, offset); return s; }));
    }
}

// ---- standard material validator

const types = up.standardMaterialParameterTypes;
const paramKeys = Object.keys(types);
const tex2d = new Texture(device, { name: 'v2d', width: 2, height: 2 });
const texCube = new Texture(device, { name: 'vcube', width: 2, height: 2, cubemap: true });
// our validator tests `instanceof` the Texture class the build binds (graphics' native one since round 9's merge);
// builds that export it get their own instances, as the package's redirected Texture gives them
const ourTex = ours.Texture && ours.Texture !== Texture ? new Map([
    [tex2d, new ours.Texture(device, { name: 'v2d', width: 2, height: 2 })],
    [texCube, new ours.Texture(device, { name: 'vcube', width: 2, height: 2, cubemap: true })]
]) : new Map();
function randomValue(type) {
    if (chance(0.35)) {
        return pick([1, 2.5, -0, NaN, '1', 'x', true, false, null, undefined, [1, 2], [1, 2, 3], [1, 2, 3, 4], new Float32Array(3), {}, tex2d, texCube, 2 ** 32 + 2, 1e9]);
    }
    if (type.startsWith('enum')) {
        const values = { cull: [0, 1, 2, 3], blendType: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], depthFunc: [0, 1, 2, 3, 4, 5, 6, 7, 8], occludeSpecular: [0, 1, 2, 3] }[type.split(':')[1]] ?? [0];
        return chance(0.8) ? pick(values) : pick([1.5, '1', -1, NaN, 2 ** 32 + 1]);
    }
    switch (type) {
        case 'number': return pick([0, 1, 0.5, -3]);
        case 'boolean': return chance(0.5);
        case 'string': return pick(['', 'a']);
        case 'vec2': return [rand(), rand()];
        case 'rgb': return [rand(), rand(), rand()];
        case 'texture': return pick([tex2d, 12, null, 'path/x.png', texCube]);
        case 'cubemap': return pick([texCube, 3, null, undefined, tex2d, 'p']);
        case 'boundingbox': return pick([{ center: [0, 0, 0], halfExtents: [1, 1, 1] }, { center: [0, 0], halfExtents: [1, 1, 1] }, { center: [0, 0, 0] }, { halfExtents: [1, 1, 1] }, {}]);
        case 'chunks': return pick([{ diffusePS: 'x' }, { diffusePS: 'x', aoPS: 3 }, { a: null }, {}]);
    }
    return undefined;
}

function validatorArea() {
    const A = 'StandardMaterialValidator';
    for (let it = 0; it < n(0.8); it++) {
        const entries = [];
        for (let i = 0; i < 1 + int(8); i++) {
            const r = rand();
            if (r < 0.8) {
                const k = pick(paramKeys);
                entries.push([k, randomValue(types[k])]);
            } else if (r < 0.9) {
                entries.push([pick(Object.keys(up.standardMaterialRemovedParameters)), 1]);
            } else {
                entries.push([pick(['unknownProp', 'diffuseMapTint2', 'validated']), 1]);
            }
        }
        if (chance(0.3)) entries.push(['mappingFormat', pick(['path', 'id', undefined])]);
        const removeInvalid = chance(0.6);
        const make = (mine) => {
            const d = {};
            for (const [k, v] of entries) d[k] = Array.isArray(v) ? v.slice() : v && v.constructor === Object ? structuredClone(v) : mine && ourTex.has(v) ? ourTex.get(v) : v;
            return d;
        };
        const label = `#${it} removeInvalid=${removeInvalid} ${showValue(entries)}`;
        area(A).cases++;
        resetOnce();
        const run = (V) => {
            const v = new V();
            v.removeInvalid = removeInvalid;
            const data = make(V === ours.StandardMaterialValidator);
            let result;
            try {
                result = v.validate(data);
            } finally {
                run.last = `data=${showValue(data)} valid=${v.valid}`;
            }
            const again = v.validate(make(V === ours.StandardMaterialValidator));
            return `result=${result} again=${again} ${run.last} enumValidators=${Object.keys(v.enumValidators)}`;
        };
        const res = both(() => run(up.StandardMaterialValidator), () => run(ours.StandardMaterialValidator));
        checkRun(A, label, res);
    }
}

// ---- material debug

const TRACE = cc.TRACEID_MATERIAL_UPDATE;
function setTracing(on) {
    upTracing.set(TRACE, on);
    ours.Tracing.set(TRACE, on);
}
const showStack = e => (e instanceof Error ? `Error(${e.message})` : String(e));

function randomMaterial() {
    const spec = {
        name: pick(['m', 'Untitled', 'gold']), id: int(100),
        nodes: Array.from({ length: int(6) }, () => (chance(0.85) ? { path: pick(['', 'Root/a', 'Root/b', 'c']), name: pick(['a', 'n']) } : null)),
        modified: Array.from({ length: int(4) }, () => pick(['diffuse', 'opacity', 'gloss', 'emissive'])),
        mutable: Array.from({ length: int(3) }, () => [pick(['diffuse', 'emissive', 'specular']), chance(0.5)]),
        collect: pick([0, 1, 2]), hasModified: chance(0.85), hasMutable: chance(0.85)
    };
    return () => {
        const m = { name: spec.name, id: spec.id, meshInstances: new Set(spec.nodes.map(node => ({ node }))) };
        if (spec.hasModified) m._modifiedProperties = new Set(spec.modified.map(name => ({ name })));
        if (spec.hasMutable) {
            m._mutableProperties = new Map(spec.mutable.map(([name, equal]) => {
                m[`_${name}`] = { v: 1 };
                return [{ equals: v => equal && v === m[`_${name}`] }, { name, backingName: `_${name}` }];
            }));
        }
        if (spec.collect === 1) m._collectUnappliedChanges = names => names.push('diffuseMapTiling');
        return m;
    };
}

function debugArea() {
    const A = 'material-debug';
    for (let it = 0; it < n(0.5); it++) {
        const tracing = chance(0.5);
        const changeTracing = chance(0.3);
        const makeMaterial = randomMaterial();
        area(A).cases++;
        resetOnce();
        const record = chance(0.5);
        const runFixed = lib => () => {
            setTracing(tracing);
            const m = makeMaterial();
            lib.initMaterialDebug(m);
            const init = `${showStack(m._debugCreationStack)} ${m._debugChangeStack} ${m._debugWarnedUnapplied}`;
            if (changeTracing) setTracing(!tracing);
            if (record) lib.recordMaterialChange(m);
            const names = lib.getUnappliedMaterialProperties(m);
            lib.warnUnappliedMaterialProperties(m, names.length ? names : ['x']);
            return `${init} change=${showStack(m._debugChangeStack)} names=${showValue(names)}`;
        };
        checkRun(A, `#${it} material tracing=${tracing}/${changeTracing} record=${record}`, both(runFixed(up), runFixed(ours)));

        // mesh instance overrides
        const overrides = Array.from({ length: int(5) }, (_, i) => ({
            name: `uP${i}`, data: pick([1, [1, 2, 3], new Float32Array([1, 2, 3, 4]), [1, 2, 3, 4, 5, 6, 7, 8], [5]]),
            numComponents: pick([1, 3, 4]), count: pick([0, 0, 2])
        }));
        const mutate = overrides.map(() => int(3));
        const node = pick([null, { path: 'Root/m', name: 'm' }, { path: '', name: 'nm' }]);
        const withView = chance(0.8);
        const meshRun = lib => () => {
            const mi = { node, material: { name: 'mat', id: 3 }, _scopeParameters: overrides.map(o => ({ name: o.name })) };
            lib.initMeshInstanceDebug(mi);
            const ovs = overrides.map(o => ({ name: o.name, data: typeof o.data === 'number' ? o.data : o.data.slice(), uniformFormat: { numComponents: o.numComponents, count: o.count } }));
            lib.recordAppliedOverrides(mi, ovs);
            lib.recordAppliedOverrides(mi, ovs);
            ovs.forEach((o, i) => {
                if (typeof o.data !== 'number') {
                    if (mutate[i] === 1) o.data[0] += 1;
                    if (mutate[i] === 2) o.data[o.data.length - 1] += 1;
                }
            });
            const names = lib.getMutatedOverrides(mi, ovs);
            if (names.length) lib.warnMutatedOverrides(mi, names);
            const view = { get: name => (name === 'uP1' || name === 'matrix_view' ? {} : undefined) };
            lib.warnViewUniformMeshInstanceParameters(mi, withView ? view : null);
            const mat = { parameters: { uP1: 1, matrix_view: 2, uQ: 3 } };
            lib.warnViewUniformMaterialParameters(mat, view);
            return `${mi._debugWarnedOverridesVersion} names=${showValue(names)} snapshots=${ovs.map(o => showValue(mi._debugOverrideSnapshots.get(o))).join(';')}`;
        };
        resetOnce();
        checkRun(A, `#${it} overrides ${showValue(overrides)} mutate=${mutate} node=${showValue(node)}`, both(meshRun(up), meshRun(ours)));
    }
    setTracing(false);
}

// ---- default material

function defaultMaterialArea() {
    const A = 'default-material';
    const fakeDevice = () => {
        const handlers = new Map();
        return {
            on: (name, fn) => { if (!handlers.has(name)) handlers.set(name, []); handlers.get(name).push(fn); },
            fire: name => (handlers.get(name) ?? []).forEach(fn => fn())
        };
    };
    for (let it = 0; it < n(0.1); it++) {
        const steps = Array.from({ length: 1 + int(5) }, () => pick(['get', 'set', 'set', 'setNull', 'destroy', 'lost']));
        area(A).cases++;
        resetOnce();
        const run = lib => () => {
            const d = fakeDevice();
            const log = [];
            const mats = [1, 2, 3, 4, 5, 6].map(i => ({ i, destroy: dev => log.push(`destroy ${i} ${dev === d}`), loseContext: () => log.push(`lost ${i}`) }));
            let k = 0;
            for (const s of steps) {
                try {
                    if (s === 'get') log.push(`get ${lib.getDefaultMaterial(d)?.i}`);
                    else if (s === 'set') lib.setDefaultMaterial(d, mats[k++]);
                    else if (s === 'setNull') lib.setDefaultMaterial(d, null);
                    else d.fire(s === 'destroy' ? 'destroy' : 'devicelost');
                } catch (e) {
                    log.push(`${e.constructor.name}`);
                }
            }
            return log.join(', ');
        };
        checkRun(A, `#${it} ${steps}`, both(run(up), run(ours)));
    }
}

// ---- texture identifiers, sharing, descriptors

function texturesArea() {
    const A = 'standard-material-textures';
    const maps = [...up._matTex2D.keys()];
    for (let it = 0; it < n(0.4); it++) {
        const ids = Array.from({ length: maps.length }, () => (chance(0.6) ? null : pick([0, 1, 2, 3, 'x'])));
        const extra = chance(0.2);
        area(A).cases++;
        const make = () => {
            const m = {};
            maps.forEach((p, i) => { m[`${p}Map`] = ids[i] === null ? pick([null, undefined, 0]) : { id: ids[i] }; });
            if (extra) m.unknownMap = { id: 1 };
            return m;
        };
        const mat = make();
        checkRun(A, `#${it} ${showValue(ids)}`, both(
            () => [showValue(up.getTextureIdentifiers(mat)), up.getTextureSharing(mat), showValue(up.getTextureDescriptors(mat))],
            () => [showValue(ours.getTextureIdentifiers(mat)), ours.getTextureSharing(mat), showValue(ours.getTextureDescriptors(mat))]));
    }
}

// ---- map transforms

function mapTransformsArea() {
    const A = 'StandardMaterialMapTransforms';
    const maps = [...up._matTex2D.keys()];
    for (let it = 0; it < n(0.4); it++) {
        // a sequence of edits to the maps' assignment and transforms, each followed by update()
        const edits = Array.from({ length: 1 + int(6) }, () => Array.from({ length: 1 + int(3) }, () => ({
            p: pick(maps), field: pick(['Map', 'Map', 'MapUv', 'MapTiling', 'MapOffset', 'MapRotation']),
            v: [chance(0.6), int(2), pick([[1, 1], [2, 1], [0.5, 3]]), pick([[0, 0], [0.25, 0.5]]), pick([0, 45, 90, 33.3])]
        })));
        const ops = Array.from({ length: edits.length }, () => pick(['update', 'update', 'mutable', 'dirty', 'reset']));
        area(A).cases++;
        const run = (lib, V2) => () => {
            const T = lib.StandardMaterialMapTransforms;
            const t = new T();
            const log = [];
            const m = { _mapTransforms: t, _markPropertyModified: p => log.push(`mod ${p.uniformName}`), _markLayoutDirty: () => log.push('layout') };
            for (const p of maps) {
                m[`_${p}Map`] = null;
                m[`_${p}MapUv`] = 0;
                m[`_${p}MapTiling`] = new V2(1, 1);
                m[`_${p}MapOffset`] = new V2(0, 0);
                m[`_${p}MapRotation`] = 0;
            }
            const base = [new lib.MaterialProperty('opacity', 'material_opacity', gc.UNIFORMTYPE_FLOAT, () => {})];
            edits.forEach((group, i) => {
                for (const { p, field, v } of group) {
                    if (field === 'Map') m[`_${p}Map`] = v[0] ? { id: 1 } : null;
                    else if (field === 'MapUv') m[`_${p}MapUv`] = v[1];
                    else if (field === 'MapTiling') m[`_${p}MapTiling`].set(...v[2]);
                    else if (field === 'MapOffset') m[`_${p}MapOffset`].set(...v[3]);
                    else m[`_${p}MapRotation`] = v[4];
                }
                const names = [];
                t.collectUnapplied(m, names);
                log.push(`unapplied ${names}`);
                if (ops[i] === 'mutable') t.markMutable();
                else if (ops[i] === 'dirty') t.markDirty();
                else if (ops[i] === 'reset') t.reset();
                log.push(`update ${t.update(m)} update2 ${t.update(m)}`);
                log.push(`ids ${maps.map(p => t.getId(p)).join('')}`);
                const descriptors = t.getDescriptors(base);
                log.push(`descriptors same=${descriptors === base} again=${t.getDescriptors(base) === descriptors} ${descriptors.map(d => `${d.name}/${d.uniformName}/${d.type}/${d.count}`).join(',')}`);
                for (const d of descriptors.slice(1)) {
                    const storage = new Float32Array(4);
                    d.convert(undefined, storage, 1, m);
                    log.push(`${d.uniformName}=${storage.join(',')} found=${t.getUniformProperty(d.uniformName) === d}`);
                }
                log.push(`lookup ${t.getUniformProperty('texture_diffuseMapTransform0')?.uniformName} ${t.getUniformProperty('nope')}`);
            });
            return log.join('\n');
        };
        checkRun(A, `#${it} edits=${showValue(edits)} ops=${ops}`, both(run(up, Vec2), run(ours, ours.Vec2)));
    }
}

const started = Date.now();
validationArea();
layoutArea();
propertyArea();
validatorArea();
debugArea();
defaultMaterialArea();
texturesArea();
mapTransformsArea();
teardown();
console.log(`materials API differential, ${iterations} iterations, ${((Date.now() - started) / 1000).toFixed(1)} s`);
process.exit(report('materials API differential'));
