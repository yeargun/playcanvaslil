#!/usr/bin/env node
// Program-source differential: the same seeded StandardMaterial / LitMaterial settings, shader pass,
// object defines, vertex format, lights and camera parameters go through upstream's material and
// program library and through ours, on one null device. The processed shader definitions
// (vshader, fshader, attributes, name) must be byte-identical, and two settings share one shader
// upstream exactly when they share one here (the cache-key equality classes).
// Run after leaves.test.mjs has built .tmp/shaderlib-leaves/out/leaves.mjs.
//
// Usage: node test/lanes/shaderlib/programs.differential.mjs [--iterations N] [--seed S] [--clustered] [--webgpu] [--verbose]

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const engine = path.join(root, 'upstream/engine');
const load = p => import(pathToFileURL(path.join(engine, p)).href);

const arg = (name, fallback) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
const iterations = arg('--iterations', 1500);
const verbose = process.argv.includes('--verbose');
// The scene cannot turn clustered lighting back on once off, so it is a whole-run mode.
const clustered = process.argv.includes('--clustered');
// WGSL path: the null device reports itself as WebGPU, so the lit generator picks WGSL
const webgpu = process.argv.includes('--webgpu');

const { jsdomSetup, jsdomTeardown } = await load('test/jsdom.mjs');
const { createApp } = await load('test/app.mjs');
const ours = await import(pathToFileURL(path.join(root, '.tmp/shaderlib-leaves/out/leaves.mjs')).href);
const gc = await load('src/platform/graphics/constants.js');
const sc = await load('src/scene/constants.js');
const { Texture } = await load('src/platform/graphics/texture.js');
const { VertexFormat } = await load('src/platform/graphics/vertex-format.js');
const { Light } = await load('src/scene/light.js');
const up = {
    StandardMaterial: (await load('src/scene/materials/standard-material.js')).StandardMaterial,
    LitMaterial: (await load('src/scene/materials/lit-material.js')).LitMaterial,
    CameraShaderParams: (await load('src/scene/camera-shader-params.js')).CameraShaderParams
};
// our side registers the build's own collections (program generation then runs on our chunk data); builds
// from before round 9 do not export them and fall back to upstream's strings
const ownCollections = Boolean(ours.shaderChunksGLSL && ours.shaderChunksWGSL);
const { shaderChunksGLSL } = ownCollections ? ours : await load('src/scene/shader-lib/glsl/collections/shader-chunks-glsl.js');
const { shaderChunksWGSL } = ownCollections ? ours : await load('src/scene/shader-lib/wgsl/collections/shader-chunks-wgsl.js');

let seed = arg('--seed', 20261129) >>> 0;
const rand = () => { // mulberry32
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = xs => xs[Math.floor(rand() * xs.length)];
const chance = p => rand() < p;

jsdomSetup();
const app = createApp();
const device = app.graphicsDevice;
const scene = app.scene;
if (webgpu) device.isWebGPU = true;

// our side of the device setup the application does for upstream: chunk maps and the program library
ours.ShaderChunks.get(device, gc.SHADERLANGUAGE_GLSL).add(shaderChunksGLSL);
ours.ShaderChunks.get(device, gc.SHADERLANGUAGE_WGSL).add(shaderChunksWGSL);
ours.setProgramLibrary(device, new ours.ProgramLibrary(device));
// scene-lane code (lights-buffer) adds chunks to upstream's maps at runtime; mirror any new ones
const upChunks = (await load('src/scene/shader-lib/shader-chunks.js')).ShaderChunks;
function syncChunks() {
    for (const lang of [gc.SHADERLANGUAGE_GLSL, gc.SHADERLANGUAGE_WGSL]) {
        const from = upChunks.get(device, lang), to = ours.ShaderChunks.get(device, lang);
        if (from.size === to.size) continue;
        for (const [k, v] of from) if (!to.has(k)) to.set(k, v);
    }
}

const tex = (name, opts = {}) => new Texture(device, { name, width: 4, height: 4, ...opts });
const textures = Array.from({ length: 4 }, (_, i) => tex(`t${i}`));
const cubemap = tex('cube', { cubemap: true });
const envAtlas = tex('atlas', { projection: gc.TEXTUREPROJECTION_EQUIRECT, width: 16, height: 16 });
const sphere = tex('sphere');

const mapNames = ['diffuse', 'specular', 'emissive', 'thickness', 'specularityFactor', 'normal', 'metalness', 'gloss',
    'opacity', 'refraction', 'height', 'ao', 'light', 'diffuseDetail', 'normalDetail', 'aoDetail', 'clearCoat',
    'clearCoatGloss', 'clearCoatNormal', 'sheen', 'sheenGloss', 'iridescence', 'iridescenceThickness', 'anisotropy',
    'diffuseTransmission', 'diffuseTransmissionColor'];
const scalarChannel = ['r', 'g', 'b', 'a'];
const colorChannel = ['rgb', 'r', 'g', 'gb', 'rgba'.slice(0, 3)];
const vcMaps = ['diffuse', 'specular', 'emissive', 'metalness', 'gloss', 'opacity', 'ao', 'light', 'specularityFactor',
    'clearCoat', 'sheen', 'iridescence'];
const colorMaps = new Set(['diffuse', 'specular', 'emissive', 'sheen', 'diffuseDetail', 'light', 'diffuseTransmissionColor']);

const blends = [sc.BLEND_NONE, sc.BLEND_NORMAL, sc.BLEND_ADDITIVE, sc.BLEND_PREMULTIPLIED, sc.BLEND_MULTIPLICATIVE,
    sc.BLEND_ADDITIVEALPHA, sc.BLEND_SCREEN, sc.BLEND_MIN, sc.BLEND_MAX, sc.BLEND_SUBTRACTIVE, sc.BLEND_MULTIPLICATIVE2X];
const dithers = [sc.DITHER_NONE, sc.DITHER_BAYER8, sc.DITHER_BLUENOISE, sc.DITHER_IGNNOISE];
const tonemaps = [sc.TONEMAP_LINEAR, sc.TONEMAP_FILMIC, sc.TONEMAP_HEJL, sc.TONEMAP_ACES, sc.TONEMAP_ACES2,
    sc.TONEMAP_NEUTRAL, sc.TONEMAP_NONE, sc.TONEMAP_AGX];
const fogs = [sc.FOG_NONE, sc.FOG_LINEAR, sc.FOG_EXP, sc.FOG_EXP2];
const shadowTypes = [sc.SHADOW_PCF1_32F, sc.SHADOW_PCF3_32F, sc.SHADOW_PCF5_32F, sc.SHADOW_VSM_16F, sc.SHADOW_PCF3_16F];
const objDefBits = [sc.SHADERDEF_NOSHADOW, sc.SHADERDEF_SKIN, sc.SHADERDEF_UV0, sc.SHADERDEF_UV1, sc.SHADERDEF_VCOLOR,
    sc.SHADERDEF_INSTANCING, sc.SHADERDEF_LM, sc.SHADERDEF_DIRLM, sc.SHADERDEF_SCREENSPACE, sc.SHADERDEF_TANGENTS,
    sc.SHADERDEF_MORPH_POSITION, sc.SHADERDEF_MORPH_NORMAL, sc.SHADERDEF_LMAMBIENT, sc.SHADERDEF_BATCH];

// vertex formats: position + normal + some uv sets, optionally tangents and colors
const formats = [];
for (const uvs of [[0], [0, 1], [0, 1, 2, 3]]) {
    for (const extras of [0, 1, 2]) {
        const elems = [
            { semantic: gc.SEMANTIC_POSITION, components: 3, type: gc.TYPE_FLOAT32 },
            { semantic: gc.SEMANTIC_NORMAL, components: 3, type: gc.TYPE_FLOAT32 },
            ...uvs.map(set => ({ semantic: gc.SEMANTIC_TEXCOORD + set, components: 2, type: gc.TYPE_FLOAT32 }))
        ];
        if (extras >= 1) elems.push({ semantic: gc.SEMANTIC_TANGENT, components: 4, type: gc.TYPE_FLOAT32 });
        if (extras >= 2) elems.push({ semantic: gc.SEMANTIC_COLOR, components: 4, type: gc.TYPE_FLOAT32 });
        formats.push({ uvs, format: new VertexFormat(device, elems) });
    }
}

// light lists: shared upstream lights (Light belongs to the scene lane)
function makeLight(type) {
    const light = new Light(device, false);
    light.type = type;
    if (chance(0.5)) {
        light.castShadows = true;
        light.shadowType = pick(shadowTypes);
    }
    if (type === sc.LIGHTTYPE_DIRECTIONAL && chance(0.3)) light.numCascades = pick([1, 2, 4]);
    if (type !== sc.LIGHTTYPE_DIRECTIONAL && chance(0.3)) light.falloffMode = sc.LIGHTFALLOFF_INVERSESQUARED;
    if (type !== sc.LIGHTTYPE_DIRECTIONAL && chance(0.2)) light.shape = pick([sc.LIGHTSHAPE_RECT, sc.LIGHTSHAPE_DISK, sc.LIGHTSHAPE_SPHERE]);
    if (type === sc.LIGHTTYPE_SPOT && chance(0.2)) light.cookie = textures[0];
    if (chance(0.2)) light.affectSpecularity = false;
    if (chance(0.2)) light.mask = sc.MASK_AFFECT_LIGHTMAPPED | sc.MASK_AFFECT_DYNAMIC;
    return light;
}
const lightLists = [undefined, { slots: [] }];
for (let i = 0; i < 12; i++) {
    const n = 1 + Math.floor(rand() * 3);
    lightLists.push({ slots: Array.from({ length: n }, () => makeLight(pick([sc.LIGHTTYPE_DIRECTIONAL, sc.LIGHTTYPE_OMNI, sc.LIGHTTYPE_SPOT]))) });
}

// a recorded list of writes, replayed on each side's material
function randomStandardSettings(uvs) {
    const w = [];
    const set = (k, v) => w.push([k, v]);
    for (const name of mapNames) {
        if (!chance(0.18)) continue;
        set(`${name}Map`, pick(textures));
        if (chance(0.4)) set(`${name}MapUv`, pick(chance(0.8) ? uvs : [0, 1, 2, 3, 4, 5, 6, 7]));
        if (name !== 'normal' && name !== 'normalDetail' && name !== 'clearCoatNormal' && name !== 'anisotropy' && chance(0.3)) {
            set(`${name}MapChannel`, pick(colorMaps.has(name) ? colorChannel : scalarChannel));
        }
        if (chance(0.25)) set(`${name}MapRotation`, pick([0, 45, 90]));
        if (chance(0.25)) set(`${name}MapTiling`, { x: pick([1, 2]), y: pick([1, 3]) });
    }
    for (const name of vcMaps) {
        if (chance(0.08)) {
            set(`${name}VertexColor`, true);
            if (chance(0.4)) set(`${name}VertexColorChannel`, pick(colorMaps.has(name) ? colorChannel : scalarChannel));
        }
    }
    const flag = (k, p = 0.25) => chance(p) && set(k, !chance(0.5) ? true : false);
    ['useMetalness', 'useMetalnessSpecularColor', 'useSheen', 'enableGGXSpecular', 'opacityFadesSpecular',
        'useDynamicRefraction', 'useFog', 'useLighting', 'useTonemap', 'useSkybox', 'forceUv1', 'pixelSnap',
        'msdfTextAttribute', 'useIridescence', 'glossInvert', 'sheenGlossInvert', 'clearCoatGlossInvert',
        'shadowCatcher', 'vertexColorGamma', 'twoSidedLighting', 'alphaToCoverage', 'diffuseTint', 'emissiveTint',
        'specularTint', 'ambientTint', 'sheenTint'].forEach(k => flag(k));
    if (chance(0.2)) set('occludeSpecular', pick([sc.SPECOCC_NONE, sc.SPECOCC_AO, sc.SPECOCC_GLOSSDEPENDENT]));
    if (chance(0.15)) set('fresnelModel', pick([sc.FRESNEL_NONE, sc.FRESNEL_SCHLICK]));
    if (chance(0.15)) set('opacityDither', pick(dithers));
    if (chance(0.1)) set('opacityShadowDither', pick(dithers));
    if (chance(0.1)) set('parallaxMode', pick([sc.PARALLAX_OFFSET, sc.PARALLAX_OCCLUSION]));
    if (chance(0.1)) set('diffuseDetailMode', pick([sc.DETAILMODE_MUL, sc.DETAILMODE_ADD, sc.DETAILMODE_OVERLAY, sc.DETAILMODE_MAX]));
    if (chance(0.1)) set('aoDetailMode', pick([sc.DETAILMODE_MUL, sc.DETAILMODE_SCREEN, sc.DETAILMODE_MIN]));
    if (chance(0.3)) set('blendType', pick(blends));
    if (chance(0.15)) set('alphaTest', pick([0, 0.5]));
    if (chance(0.2)) set('opacity', pick([1, 0.5]));
    for (const [k, vals] of [['clearCoat', [0, 0.5]], ['refraction', [0, 0.5]], ['dispersion', [0, 1]],
        ['thickness', [0, 1]], ['anisotropyIntensity', [0, 0.5]], ['specularityFactor', [1, 0.5]],
        ['diffuseTransmission', [0, 0.5]], ['ambientOcclusionIntensity', [1, 0.5]], ['bumpiness', [1, 2]],
        ['heightMapFactor', [1, 0.5]], ['emissiveIntensity', [1, 2]], ['reflectivity', [1, 0.5]],
        ['occludeSpecularIntensity', [1, 0.5]], ['aoIntensity', [1, 0.5]]]) {
        if (chance(0.12)) set(k, pick(vals));
    }
    if (chance(0.2)) set('emissive', { r: 1, g: 0.5, b: 0 });
    if (chance(0.2)) set('specular', { r: 0, g: 0, b: 0 });
    if (chance(0.15)) set('cubeMap', cubemap);
    if (chance(0.1)) set('cubeMapProjection', pick([sc.CUBEPROJ_NONE, sc.CUBEPROJ_BOX]));
    if (chance(0.1)) set('sphereMap', sphere);
    if (chance(0.1)) set('envAtlas', envAtlas);
    if (chance(0.05)) set('nineSlicedMode', pick([1, 2]));
    if (chance(0.05)) set('depthWrite', false);
    return w;
}

function apply(material, writes, Color) {
    for (const [k, v] of writes) {
        if (v && typeof v === 'object' && 'r' in v) {
            material[k].set(v.r, v.g, v.b);
            material[k] = material[k];
        } else if (v && typeof v === 'object' && 'x' in v) {
            material[k].set(v.x, v.y);
            material[k] = material[k];
        } else {
            material[k] = v;
        }
    }
    material.update();
}

function randomCamera() {
    const c = {};
    if (chance(0.5)) c.gammaCorrection = pick([gc.GAMMA_NONE ?? 0, gc.GAMMA_SRGB ?? 1]);
    if (chance(0.5)) c.toneMapping = pick(tonemaps);
    if (chance(0.3)) c.fog = pick(fogs);
    if (chance(0.15)) c.srgbRenderTarget = true;
    if (chance(0.1)) c.ssaoEnabled = true;
    if (chance(0.1)) c.sceneDepthMapLinear = true;
    return c;
}

function cameraParams(Ctor, c) {
    const p = new Ctor();
    for (const k of Object.keys(c)) p[k] = c[k];
    return p;
}

function randomPass() {
    const r = rand();
    if (r < 0.6) return sc.SHADER_FORWARD;
    return pick([sc.SHADER_PREPASS, sc.SHADER_SHADOW, sc.SHADER_PICK, sc.SHADER_DEPTH_PICK]);
}

function randomObjDefs() {
    let d = 0;
    for (const b of objDefBits) if (chance(0.12)) d |= b;
    return d;
}

function describe(shader) {
    if (!shader) return 'null';
    const def = shader.definition;
    return JSON.stringify({ name: def.name, vshader: def.vshader, fshader: def.fshader, attributes: def.attributes, defines: def.defines ? [...def.defines] : undefined });
}

let checks = 0;
const failures = [];
const firstDiff = (a, b) => {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return `@${i}: upstream …${JSON.stringify(a.slice(Math.max(0, i - 60), i + 80))} vs ours …${JSON.stringify(b.slice(Math.max(0, i - 60), i + 80))}`;
};

// equality classes: upstream shader object -> our shader object, both directions
const upToOurs = new Map();
const oursToUp = new Map();

function generate(material, params) {
    try {
        return { shader: material.getShaderVariant(params) };
    } catch (e) {
        return { error: String(e && e.message || e) };
    }
}

scene.clusteredLightingEnabled = clustered;
let shadersCompared = 0;
let replays = 0;
const history = [];
const kinds = { standard: 0, lit: 0 };
for (let it = 0; it < iterations; it++) {
    // a quarter of the settings replay an earlier one on fresh materials, so cache hits are compared too
    let setting;
    if (history.length && chance(0.25)) {
        setting = pick(history);
        replays++;
    } else {
        const fmt = pick(formats);
        const lit = chance(0.15);
        setting = { fmt, cam: randomCamera(), objDefs: randomObjDefs(), pass: randomPass(), lightList: pick(lightLists),
            lit, writes: lit ? randomLitSettings() : randomStandardSettings(fmt.uvs) };
        history.push(setting);
    }
    const { fmt, cam, objDefs, pass, lightList, lit, writes } = setting;
    const upMat = lit ? new up.LitMaterial() : new up.StandardMaterial();
    const ourMat = lit ? new ours.LitMaterial() : new ours.StandardMaterial();
    apply(upMat, writes);
    apply(ourMat, writes);
    kinds[lit ? 'lit' : 'standard']++;

    const base = { device, scene, objDefs, pass, lightList, vertexFormat: fmt.format };
    const a = generate(upMat, { ...base, cameraShaderParams: cameraParams(up.CameraShaderParams, cam) });
    syncChunks();
    const b = generate(ourMat, { ...base, cameraShaderParams: cameraParams(ours.CameraShaderParams, cam) });
    checks++;
    const label = `#${it} ${lit ? 'lit' : 'std'} pass=${pass} objDefs=${objDefs} cam=${JSON.stringify(cam)} writes=${JSON.stringify(writes.map(([k, v]) => [k, v && v.name ? v.name : v]))}`;
    if (a.error || b.error) {
        if (a.error !== b.error) failures.push(`${label}\n  error: upstream ${a.error} vs ours ${b.error}`);
        continue;
    }
    const sa = describe(a.shader), sb = describe(b.shader);
    shadersCompared++;
    if (sa !== sb) {
        failures.push(`${label}\n  ${firstDiff(sa, sb)}`);
        continue;
    }
    checks++;
    const mappedOurs = upToOurs.get(a.shader);
    const mappedUp = oursToUp.get(b.shader);
    if ((mappedOurs && mappedOurs !== b.shader) || (mappedUp && mappedUp !== a.shader)) {
        failures.push(`${label}\n  cache classes differ (upstream reused: ${!!mappedOurs}, ours reused: ${!!mappedUp})`);
    }
    upToOurs.set(a.shader, b.shader);
    oursToUp.set(b.shader, a.shader);
    if (failures.length > 20) break;
}

function randomLitSettings() {
    const w = [];
    const set = (k, v) => w.push([k, v]);
    const flag = (k, p = 0.3) => chance(p) && set(k, chance(0.5));
    ['useLighting', 'useFog', 'useTonemap', 'useSkybox', 'useMetalness', 'useSheen', 'useIridescence',
        'useAmbientTint', 'twoSidedLighting', 'hasNormals', 'hasSpecular', 'hasMetalness', 'hasSheen',
        'hasClearCoat', 'hasClearCoatNormals', 'hasLighting', 'hasAo', 'hasSpecularityFactor', 'hasIrridescence',
        'hasAnisotropy', 'useSpecular', 'useSpecularityFactor', 'useClearCoat', 'useAnisotropy',
        'alphaToCoverage', 'shadowCatcher', 'opacityFadesSpecular'].forEach(k => flag(k));
    if (chance(0.3)) set('blendType', pick(blends));
    if (chance(0.2)) set('opacityDither', pick(dithers));
    if (chance(0.2)) set('occludeSpecular', pick([sc.SPECOCC_NONE, sc.SPECOCC_AO, sc.SPECOCC_GLOSSDEPENDENT]));
    if (chance(0.2)) set('fresnelModel', pick([sc.FRESNEL_NONE, sc.FRESNEL_SCHLICK]));
    if (chance(0.2)) set('alphaTest', 0.5);
    if (chance(0.5)) set('shaderChunkGLSL', 'void evaluateFrontend() { litArgs_albedo = vec3(1.0); }');
    return w;
}

const classes = upToOurs.size;
app.destroy();
jsdomTeardown();

console.log(`programs differential (${webgpu ? 'WGSL' : 'GLSL'}, ${clustered ? 'clustered' : 'non-clustered'}, ${ownCollections ? 'our chunk collections' : 'upstream chunk strings'}): ${iterations} settings (${kinds.standard} standard, ${kinds.lit} lit), ${shadersCompared} shaders compared (${replays} replays), ${classes} distinct shaders, ${checks} checks, ${failures.length} differ`);
if (failures.length) {
    for (const f of failures.slice(0, verbose ? 50 : 5)) console.log(f);
    process.exit(1);
}
