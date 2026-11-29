#!/usr/bin/env node
// Materials program differential: the same seeded inputs through upstream and through the build, on
// one null device, for
//   - ShaderMaterial: random shader descriptions (GLSL, WGSL with --webgpu, deprecated fields),
//     defines, material chunk overrides, blend states, shader passes and object defines, through
//     getShaderVariant (shader-material.js, shader-generator-shader.js, shader-utils.getCoreDefines);
//   - Material: random sequences of render-state, parameter, define and chunk operations, with every
//     observable field, warning and dirty flag compared after each, plus copy and clone (material.js);
//   - LitMaterial: the option fields programs.differential leaves out, user chunks (and so
//     chunk-validation's warnings), updateUniforms parameters (lit-material.js);
//   - StandardMaterial user chunk overrides, renamed and removed chunk names, API versions
//     (chunk-validation.js through lit-shader);
//   - the particle generator as ParticleMaterial calls it (programs/particle.js);
//   - ShaderUtils.createShader, processShader, createShaderFromCode, the screen-depth helpers.
// Shaders compare byte for byte (definition, generation and processing keys); two inputs share a
// shader upstream exactly when they share one here; console output compares line for line.
//
// Usage: SHADERLIB_BUILD=<leaves.mjs> node test/lanes/shaderlib/materials.differential.mjs
//          [--iterations N] [--seed S] [--webgpu] [--verbose]

import {
    arg, flag, ours, loadSrc, rand, pick, chance, int, createTestApp, setupOurDevice, both, check, checkRun,
    area, report, describeShader, cacheClasses, showValue, upTracing, resetOnce
} from './diff-harness.mjs';

const iterations = arg('--iterations', 600);
const webgpu = flag('--webgpu');

const gc = await loadSrc('platform/graphics/constants.js');
const sc = await loadSrc('scene/constants.js');
const cc = await loadSrc('core/constants.js');
const { VertexFormat } = await loadSrc('platform/graphics/vertex-format.js');
const { ShaderProcessorOptions } = await loadSrc('platform/graphics/shader-processor-options.js');
const { BlendState } = await loadSrc('platform/graphics/blend-state.js');
const { DepthState } = await loadSrc('platform/graphics/depth-state.js');
const { StencilParameters } = await loadSrc('platform/graphics/stencil-parameters.js');
const { Texture } = await loadSrc('platform/graphics/texture.js');
const up = {
    ShaderMaterial: (await loadSrc('scene/materials/shader-material.js')).ShaderMaterial,
    LitMaterial: (await loadSrc('scene/materials/lit-material.js')).LitMaterial,
    StandardMaterial: (await loadSrc('scene/materials/standard-material.js')).StandardMaterial,
    CameraShaderParams: (await loadSrc('scene/camera-shader-params.js')).CameraShaderParams,
    ShaderPass: (await loadSrc('scene/shader-pass.js')).ShaderPass,
    getProgramLibrary: (await loadSrc('scene/shader-lib/get-program-library.js')).getProgramLibrary,
    particle: (await loadSrc('scene/shader-lib/programs/particle.js')).particle,
    ...(await loadSrc('scene/shader-lib/shader-utils.js'))
};

const { device, scene, teardown } = await createTestApp({ webgpu });
const syncChunks = await setupOurDevice(device);
const lang = webgpu ? gc.SHADERLANGUAGE_WGSL : gc.SHADERLANGUAGE_GLSL;

// the classes of the render states our Material builds (the graphics lane's)
const probe = new ours.ShaderMaterial();
const ourStates = { BlendState: probe.blendState.constructor, DepthState: probe.depthState.constructor };
const upStates = { BlendState, DepthState };

// ---- shared random inputs

const blendTypes = [sc.BLEND_SUBTRACTIVE, sc.BLEND_ADDITIVE, sc.BLEND_NORMAL, sc.BLEND_NONE, sc.BLEND_PREMULTIPLIED,
    sc.BLEND_MULTIPLICATIVE, sc.BLEND_ADDITIVEALPHA, sc.BLEND_MULTIPLICATIVE2X, sc.BLEND_SCREEN, sc.BLEND_MIN, sc.BLEND_MAX];
const blendFactors = [gc.BLENDMODE_ZERO, gc.BLENDMODE_ONE, gc.BLENDMODE_SRC_COLOR, gc.BLENDMODE_ONE_MINUS_SRC_COLOR,
    gc.BLENDMODE_DST_COLOR, gc.BLENDMODE_ONE_MINUS_DST_COLOR, gc.BLENDMODE_SRC_ALPHA, gc.BLENDMODE_SRC_ALPHA_SATURATE,
    gc.BLENDMODE_ONE_MINUS_SRC_ALPHA, gc.BLENDMODE_DST_ALPHA, gc.BLENDMODE_ONE_MINUS_DST_ALPHA,
    gc.BLENDMODE_SRC1_COLOR, gc.BLENDMODE_ONE_MINUS_SRC1_COLOR, gc.BLENDMODE_SRC1_ALPHA, gc.BLENDMODE_ONE_MINUS_SRC1_ALPHA];
const blendOps = [gc.BLENDEQUATION_ADD, gc.BLENDEQUATION_SUBTRACT, gc.BLENDEQUATION_REVERSE_SUBTRACT,
    gc.BLENDEQUATION_MIN, gc.BLENDEQUATION_MAX];
const funcs = [gc.FUNC_NEVER, gc.FUNC_LESS, gc.FUNC_EQUAL, gc.FUNC_LESSEQUAL, gc.FUNC_GREATER, gc.FUNC_NOTEQUAL,
    gc.FUNC_GREATEREQUAL, gc.FUNC_ALWAYS];
const culls = [gc.CULLFACE_NONE, gc.CULLFACE_BACK, gc.CULLFACE_FRONT, gc.CULLFACE_FRONTANDBACK];
const tonemaps = [sc.TONEMAP_LINEAR, sc.TONEMAP_FILMIC, sc.TONEMAP_HEJL, sc.TONEMAP_ACES, sc.TONEMAP_ACES2,
    sc.TONEMAP_NEUTRAL, sc.TONEMAP_NONE, sc.TONEMAP_AGX];
const fogs = [sc.FOG_NONE, sc.FOG_LINEAR, sc.FOG_EXP, sc.FOG_EXP2];
const dithers = [sc.DITHER_NONE, sc.DITHER_BAYER8, sc.DITHER_BLUENOISE, sc.DITHER_IGNNOISE];
const objDefBits = [sc.SHADERDEF_NOSHADOW, sc.SHADERDEF_SKIN, sc.SHADERDEF_UV0, sc.SHADERDEF_UV1, sc.SHADERDEF_VCOLOR,
    sc.SHADERDEF_INSTANCING, sc.SHADERDEF_SCREENSPACE, sc.SHADERDEF_TANGENTS, sc.SHADERDEF_MORPH_POSITION,
    sc.SHADERDEF_MORPH_NORMAL, sc.SHADERDEF_MORPH_TEXTURE_BASED_INT, sc.SHADERDEF_BATCH, sc.SHADERDEF_INSTANCEINDEX,
    sc.SHADERDEF_CLIP];

// user shader passes, allocated on both sides' registries
const customPasses = [];
for (const [name, options] of [['diffCustom', { isForward: true }], ['diffDepth', { isForward: false }], ['diffForward2', { isForward: true, lightType: 0 }]]) {
    const a = up.ShaderPass.get(device).allocate(name, options);
    const b = ours.ShaderPass.get(device).allocate(name, options);
    area('shader passes').cases++;
    check('shader passes', `allocate ${name}`, `${a.index} ${a.name} ${a.isForward} ${showValue(a.defines)}`, `${b.index} ${b.name} ${b.isForward} ${showValue(b.defines)}`);
    customPasses.push(a.index);
}
const randomPass = () => (chance(0.5) ? sc.SHADER_FORWARD : pick([sc.SHADER_PREPASS, sc.SHADER_SHADOW, sc.SHADER_PICK, sc.SHADER_DEPTH_PICK, ...customPasses]));

function randomObjDefs(p = 0.12) {
    let d = 0;
    for (const b of objDefBits) if (chance(p)) d |= b;
    return d;
}

function randomCamera() {
    const c = {};
    if (chance(0.5)) c.gammaCorrection = pick([sc.GAMMA_NONE, sc.GAMMA_SRGB]);
    if (chance(0.5)) c.toneMapping = pick(tonemaps);
    if (chance(0.3)) c.fog = pick(fogs);
    if (chance(0.15)) c.srgbRenderTarget = true;
    if (chance(0.1)) c.ssaoEnabled = true;
    if (chance(0.2)) c.sceneDepthMapLinear = true;
    if (chance(0.1)) c.sceneDepthMapPacked = true;
    if (chance(0.1)) c.sceneDepthMapReciprocal = true;
    return c;
}
function cameraParams(Ctor, c) {
    const p = new Ctor();
    for (const k of Object.keys(c)) p[k] = c[k];
    return p;
}

const formats = [];
for (const extras of [0, 1, 2]) {
    const elems = [
        { semantic: gc.SEMANTIC_POSITION, components: 3, type: gc.TYPE_FLOAT32 },
        { semantic: gc.SEMANTIC_NORMAL, components: 3, type: gc.TYPE_FLOAT32 },
        { semantic: gc.SEMANTIC_TEXCOORD0, components: 2, type: gc.TYPE_FLOAT32 }
    ];
    if (extras >= 1) elems.push({ semantic: gc.SEMANTIC_TANGENT, components: 4, type: gc.TYPE_FLOAT32 });
    if (extras >= 2) elems.push({ semantic: gc.SEMANTIC_COLOR, components: 4, type: gc.TYPE_FLOAT32 });
    formats.push(new VertexFormat(device, elems));
}
formats.push(undefined);

const defineNames = ['DIFFUSE_MAP', 'MY_DEFINE', 'COUNT', 'FLAT_SHADING', 'USE_FOG', 'LIT_X'];
const defineValues = [true, true, false, undefined, '', '2', 3, 'NONE'];

// ---- ShaderMaterial sources

const glslVS = () => {
    const lines = [];
    if (chance(0.6)) {
        lines.push('#include "transformCoreVS"');
        if (chance(0.5)) lines.push('#include "normalCoreVS"');
    } else {
        lines.push('attribute vec3 vertex_position;', 'uniform mat4 matrix_model;', 'uniform mat4 matrix_viewProjection;',
            'mat4 getModelMatrix() { return matrix_model; }', 'vec3 getLocalPosition(vec3 p) { return p; }');
    }
    lines.push('attribute vec2 aUv0;', 'uniform vec3 uLightDir;', 'varying vec2 uv0;');
    if (chance(0.5)) lines.push('#ifdef MY_DEFINE', 'varying float brightness;', '#endif');
    if (chance(0.4)) lines.push('#if INSTANCING', 'attribute vec3 aInstPosition;', 'mat4 getModelMatrix() { return mat4(1.0); }', '#endif');
    if (chance(0.3)) lines.push('#include "myChunkVS"');
    if (chance(0.3)) lines.push('#if COUNT == 2', 'uniform float uCount2;', '#else', 'uniform float uCount;', '#endif');
    if (chance(0.2)) lines.push('#ifdef SKIN', 'uniform float uSkinned;', '#endif', '#ifdef MORPHING', 'uniform float uMorph;', '#endif');
    lines.push('void main(void) {', '  vec4 worldPos = getModelMatrix() * vec4(getLocalPosition(vertex_position), 1.0);',
        '  uv0 = aUv0;', '  gl_Position = matrix_viewProjection * worldPos;', '}');
    return lines.join('\n') + '\n';
};
const glslFS = () => {
    const lines = [];
    if (chance(0.6)) lines.push('#include "gammaPS"');
    if (chance(0.5)) lines.push('#include "tonemappingPS"');
    if (chance(0.5)) lines.push('#include "fogPS"');
    if (chance(0.3)) lines.push('#include "myChunkPS"');
    lines.push('varying vec2 uv0;', 'uniform vec3 uColor;');
    if (chance(0.5)) lines.push('#ifdef DIFFUSE_MAP', 'uniform sampler2D uDiffuseMap;', '#endif');
    if (chance(0.3)) lines.push('#ifdef FLAT_SHADING', 'uniform float uFlat;', '#endif');
    lines.push('void main(void) {', '  vec3 c = uColor;');
    if (chance(0.5)) lines.push('  #ifdef DIFFUSE_MAP', '  c *= texture2D(uDiffuseMap, uv0).rgb;', '  #endif');
    lines.push('  gl_FragColor = vec4(c, 1.0);', '}');
    return lines.join('\n') + '\n';
};
const wgslVS = () => {
    const lines = [];
    if (chance(0.6)) {
        lines.push('#include "transformCoreVS"');
        if (chance(0.5)) lines.push('#include "normalCoreVS"');
    } else {
        lines.push('attribute vertex_position: vec3f;', 'uniform matrix_model: mat4x4f;', 'uniform matrix_viewProjection: mat4x4f;',
            'fn getModelMatrix() -> mat4x4f { return uniform.matrix_model; }', 'fn getLocalPosition(p: vec3f) -> vec3f { return p; }');
    }
    lines.push('attribute aUv0: vec2f;', 'uniform uLightDir: vec3f;', 'varying uv0: vec2f;');
    if (chance(0.5)) lines.push('#ifdef MY_DEFINE', 'varying brightness: f32;', '#endif');
    if (chance(0.3)) lines.push('#include "myChunkVS"');
    if (chance(0.3)) lines.push('#if COUNT == 2', 'uniform uCount2: f32;', '#endif');
    lines.push('@vertex', 'fn vertexMain(input: VertexInput) -> VertexOutput {', '  var output: VertexOutput;',
        '  let worldPos: vec4f = getModelMatrix() * vec4f(getLocalPosition(input.vertex_position.xyz), 1.0);',
        '  output.uv0 = input.aUv0;', '  output.position = uniform.matrix_viewProjection * worldPos;', '  return output;', '}');
    return lines.join('\n') + '\n';
};
const wgslFS = () => {
    const lines = [];
    if (chance(0.6)) lines.push('#include "gammaPS"');
    if (chance(0.5)) lines.push('#include "tonemappingPS"');
    if (chance(0.5)) lines.push('#include "fogPS"');
    if (chance(0.3)) lines.push('#include "myChunkPS"');
    lines.push('varying uv0: vec2f;', 'uniform uColor: vec3f;');
    if (chance(0.5)) lines.push('#ifdef DIFFUSE_MAP', 'var uDiffuseMap: texture_2d<f32>;', 'var uDiffuseMapSampler: sampler;', '#endif');
    lines.push('@fragment', 'fn fragmentMain(input: FragmentInput) -> FragmentOutput {', '  var output: FragmentOutput;',
        '  output.color = vec4f(uniform.uColor, 1.0);', '  return output;', '}');
    return lines.join('\n') + '\n';
};

const sourcePool = { glslVS: [], glslFS: [], wgslVS: [], wgslFS: [] };
const source = (kind, make) => {
    // reuse a source half the time, so equal shaders arise from different materials
    const pool = sourcePool[kind];
    if (pool.length && chance(0.5)) return pick(pool);
    const s = make();
    pool.push(s);
    return s;
};

function randomShaderDesc() {
    const desc = { uniqueName: pick(['diffA', 'diffB', 'gooch', 'hatch shader', '']) };
    if (chance(0.88)) {
        desc.attributes = { vertex_position: gc.SEMANTIC_POSITION, aUv0: gc.SEMANTIC_TEXCOORD0 };
        if (chance(0.4)) desc.attributes.vertex_normal = gc.SEMANTIC_NORMAL;
        if (chance(0.2)) desc.attributes.aInstPosition = gc.SEMANTIC_ATTR12;
    }
    if (chance(0.3)) desc.fragmentOutputTypes = pick(['vec4', ['vec4'], ['vec4', 'vec4'], ['uvec4']]);
    if (chance(0.08)) {
        // deprecated form
        desc.shaderLanguage = pick([undefined, gc.SHADERLANGUAGE_GLSL, gc.SHADERLANGUAGE_WGSL]);
        const wg = desc.shaderLanguage === gc.SHADERLANGUAGE_WGSL;
        desc.vertexCode = source(wg ? 'wgslVS' : 'glslVS', wg ? wgslVS : glslVS);
        desc.fragmentCode = source(wg ? 'wgslFS' : 'glslFS', wg ? wgslFS : glslFS);
        return desc;
    }
    if (chance(0.95)) desc.vertexGLSL = source('glslVS', glslVS);
    if (chance(0.95)) desc.fragmentGLSL = source('glslFS', glslFS);
    if (chance(0.6)) desc.vertexWGSL = source('wgslVS', wgslVS);
    if (chance(0.6)) desc.fragmentWGSL = source('wgslFS', wgslFS);
    if (chance(0.05)) desc.meshUniformBufferFormat = undefined;
    return desc;
}

const myChunks = {
    myChunkVS: ['uniform float uMyChunk;\n', 'uniform myChunk: f32;\n'],
    myChunkPS: ['vec3 myColor() { return vec3(1.0); }\n', 'fn myColor() -> vec3f { return vec3f(1.0); }\n'],
    gammaPS: ['vec3 gammaCorrectOutput(vec3 c) { return c; }\n', 'fn gammaCorrectOutput(c: vec3f) -> vec3f { return c; }\n'],
    fogPS: ['vec3 addFog(vec3 c) { return c; }\n', '']
};

// a recorded operation list on a material, replayed on each side (applyOp's `S` gives the side's
// state classes). Depth and stencil keys are interned ids, numbered per process, so they are not shown.
function randomMaterialOps(n, forShader) {
    const ops = [];
    for (let i = 0; i < n; i++) {
        const r = rand();
        if (r < 0.2) {
            ops.push(['setDefine', pick(defineNames), pick(defineValues)]);
        } else if (r < 0.3) {
            const name = pick(Object.keys(myChunks));
            const language = pick([gc.SHADERLANGUAGE_GLSL, gc.SHADERLANGUAGE_WGSL]);
            if (chance(0.15)) ops.push(['deleteChunk', language, name]);
            else ops.push(['setChunk', language, name, myChunks[name][language === gc.SHADERLANGUAGE_GLSL ? 0 : 1]]);
        } else if (r < 0.33) {
            ops.push(['set', 'shaderChunksVersion', pick(['', '2.6', '1.70', '2.24'])]);
        } else if (r < 0.45) {
            ops.push(['set', 'blendType', pick(blendTypes)]);
        } else if (r < 0.5) {
            const bf = () => pick(blendFactors);
            ops.push(['blendState', [chance(0.7), pick(blendOps), bf(), bf(), pick(blendOps), bf(), bf(), chance(0.8), chance(0.8), chance(0.8), chance(0.8)]]);
        } else if (r < 0.53) {
            ops.push(['depthState', [pick(funcs), chance(0.5)]]);
        } else if (r < 0.6 && !forShader) {
            const k = pick(['cull', 'frontFace', 'depthTest', 'depthWrite', 'depthFunc', 'depthBias', 'slopeDepthBias',
                'redWrite', 'greenWrite', 'blueWrite', 'alphaWrite', 'alphaToCoverage', 'alphaTest', 'name', 'userId',
                'sceneTexturesWrite', 'flatShading', 'blend']);
            const v = {
                cull: () => pick(culls), frontFace: () => pick([gc.FRONTFACE_CCW, gc.FRONTFACE_CW]), depthFunc: () => pick(funcs),
                depthBias: () => pick([0, 1, -2.5]), slopeDepthBias: () => pick([0, 1, 0.25]), alphaTest: () => pick([0, 0.5, 1]),
                name: () => pick(['m', 'Untitled', '']), userId: () => pick(['', 'u1']), sceneTexturesWrite: () => pick([true, false, undefined])
            }[k]?.() ?? chance(0.5);
            ops.push(['set', k, v]);
        } else if (r < 0.7 && !forShader) {
            const name = pick(['uColor', 'uLightDir', 'material_opacity', 'texture_x', 'uArr']);
            const data = pick([1, 0.5, [1, 2, 3], new Float32Array([0, 1]), undefined, null]);
            const form = int(4);
            if (form === 0) ops.push(['setParameter', name, data]);
            else if (form === 1) ops.push(['setParameterObject', name, data]);
            else if (form === 2) ops.push(['setParameterList', [[name, data], [pick(['uA', 'uB']), 2]]]);
            else ops.push(['deleteParameter', name]);
        } else if (r < 0.74 && !forShader) {
            ops.push(['stencil', chance(0.5) ? { func: pick(funcs), ref: int(4), readMask: 0xF0 } : null, int(3)]);
        } else if (r < 0.76 && !forShader) {
            ops.push(['chunks', { [pick(['myChunkPS', 'diffusePS'])]: 'void x() {}\n' }]);
        } else if (r < 0.78 && !forShader) {
            ops.push(['clearParameters']);
        } else if (r < 0.8 && !forShader) {
            ops.push(['clearVariants']);
        } else {
            ops.push(['update']);
        }
    }
    return ops;
}

function applyOp(m, op, S) {
    switch (op[0]) {
        case 'setDefine': return m.setDefine(op[1], op[2]);
        case 'setChunk': return m.getShaderChunks(op[1]).set(op[2], op[3]);
        case 'deleteChunk': return m.getShaderChunks(op[1]).delete(op[2]);
        case 'set': m[op[1]] = op[2]; return m[op[1]];
        case 'blendState': m.blendState = new S.BlendState(...op[1]); return undefined;
        case 'depthState': m.depthState = new S.DepthState(...op[1]); return undefined;
        case 'setParameter': return m.setParameter(op[1], op[2]);
        case 'setParameterObject': return m.setParameter({ name: op[1], value: op[2] });
        case 'setParameterList': return m.setParameter(op[1].map(([name, value]) => ({ name, value })));
        case 'deleteParameter': return m.deleteParameter(op[1]);
        case 'stencil': {
            const s = op[1] ? new StencilParameters(op[1]) : null;
            m.stencilFront = s;
            m.stencilBack = op[2] === 0 ? s : op[2] === 1 ? null : s?.clone() ?? null;
            return undefined;
        }
        case 'chunks': m.chunks = { ...op[1] }; return undefined;
        case 'clearParameters': return m.clearParameters();
        case 'clearVariants': return m.clearVariants();
        case 'update': return m.update();
    }
    throw new Error(`unknown op ${op[0]}`);
}

const showBlend = b => (b ? `${b.blend} ${b.colorOp} ${b.colorSrcFactor} ${b.colorDstFactor} ${b.alphaOp} ${b.alphaSrcFactor} ${b.alphaDstFactor} ${b.redWrite}${b.greenWrite}${b.blueWrite}${b.alphaWrite} dual=${b.usesDualSourceBlending} key=${b.key}` : String(b));
const showDepth = d => (d ? `${d.test} ${d.write} ${d.func} ${d.depthBias} ${d.depthBiasSlope}` : String(d));
const showStencil = s => (s ? `${s.func} ${s.ref} ${s.readMask} ${s.writeMask} ${s.fail} ${s.zfail} ${s.zpass}` : String(s));
const showParams = p => Object.keys(p).map(k => `${k}=${showValue(p[k]?.data)}${p[k]?.scopeId ? '*' : ''}`).join(';');

function materialState(m) {
    const chunks = m.hasShaderChunks ? `${m.shaderChunks.key} v${m.shaderChunks.version} dirty=${m.shaderChunks.isDirty()}` : 'none';
    return [
        `name=${m.name} userId=${m.userId}`,
        `alphaTest=${showValue(m.alphaTest)} a2c=${m.alphaToCoverage} blendType=${m.blendType} transparent=${m.transparent} blend=${m.blend}`,
        `blendState=${showBlend(m.blendState)}`,
        `depthState=${showDepth(m.depthState)} depthTest=${m.depthTest} depthWrite=${m.depthWrite} depthFunc=${m.depthFunc} bias=${m.depthBias}/${m.slopeDepthBias}`,
        `writes=${m.redWrite}${m.greenWrite}${m.blueWrite}${m.alphaWrite} cull=${m.cull} frontFace=${m.frontFace}`,
        `stencil=${showStencil(m.stencilFront)} / ${showStencil(m.stencilBack)} same=${m.stencilFront === m.stencilBack}`,
        `sceneTexturesWrite=${showValue(m.sceneTexturesWrite)} _sceneTexturesWrite=${showValue(m._sceneTexturesWrite)}`,
        `defines=${showValue(m.defines)} definesKey=${m.definesKey} flatShading=${m.flatShading} getDefine=${defineNames.map(n => +m.getDefine(n)).join('')}`,
        `params=${showParams(m.parameters)} getParameter=${showValue(m.getParameter('uColor')?.data)} same=${m.getParameters() === m.parameters}`,
        `chunks=${chunks}`,
        `_dirtyShader=${m._dirtyShader} _definesDirty=${m._definesDirty} variants=${m.variants.size} updateVersion=${m.updateVersion}`,
        `_oldChunks=${showValue(m._oldChunks)} propertyDescriptors=${m.propertyDescriptors} textureDescriptors=${showValue(m.textureDescriptors)}`,
        `getTextureSlot=${m.getTextureSlot('texture_diffuseMap')} layoutVersion=${m.layoutVersion} uniformBuffer=${m.uniformBuffer} uniformDataVersion=${m.uniformDataVersion}`
    ].join('\n');
}

// ---- Material base state

function materialStateArea() {
    const A = 'Material state';
    const iters = Math.max(1, Math.round(iterations * 0.8));
    for (let it = 0; it < iters; it++) {
        const lit = chance(0.25);
        const ops = randomMaterialOps(1 + int(10), false);
        const [mk] = both(() => 0, () => 0); // keeps the once-filters in step
        void mk;
        let a, b;
        const made = both(() => (a = lit ? new up.LitMaterial() : new up.ShaderMaterial()), () => (b = lit ? new ours.LitMaterial() : new ours.ShaderMaterial()));
        area(A).cases++;
        checkRun(A, `#${it} create`, made, () => '');
        check(A, `#${it} initial`, materialState(a), materialState(b));
        for (let i = 0; i < ops.length; i++) {
            const op = ops[i];
            const label = `#${it}.${i} ${showValue(op)}`;
            checkRun(A, label, both(() => applyOp(a, op, upStates), () => applyOp(b, op, ourStates)));
            check(A, `${label} state`, materialState(a), materialState(b));
        }
        // copy into a fresh material, clone, and copy into one with prior state
        const copies = both(() => [new up.ShaderMaterial().copy(a), a.clone()], () => [new ours.ShaderMaterial().copy(b), b.clone()]);
        if (checkRun(A, `#${it} copy/clone`, copies, () => '')) {
            const [ca, cla] = copies[0].value, [cb, clb] = copies[1].value;
            check(A, `#${it} copy`, materialState(ca), materialState(cb));
            check(A, `#${it} clone`, materialState(cla), materialState(clb));
            check(A, `#${it} clone class`, `${cla.constructor === a.constructor} ${cla instanceof up.ShaderMaterial} ${cla instanceof up.LitMaterial} shared=${cla.parameters === a.parameters} ${cla._blendState === a._blendState}`,
                `${clb.constructor === b.constructor} ${clb instanceof ours.ShaderMaterial} ${clb instanceof ours.LitMaterial} shared=${clb.parameters === b.parameters} ${clb._blendState === b._blendState}`);
        }
        // setParameters on the device scope: what each side writes to the shared scope
        const names = Object.keys(a.parameters);
        const restore = chance(0.5) ? names.slice(0, 1).map(name => ({ name })) : undefined;
        const scopeAfter = (m) => {
            m.setParameters(device, restore);
            return names.map(n => showValue(device.scope.resolve(n).value)).join(';') + ' ' + showParams(m.parameters);
        };
        for (const n of names) device.scope.resolve(n).setValue(-7);
        const ra = both(() => scopeAfter(a), () => {
            for (const n of names) device.scope.resolve(n).setValue(-7);
            return scopeAfter(b);
        });
        checkRun(A, `#${it} setParameters`, ra);
        // the removed and deprecated accessors
        if (chance(0.1)) {
            checkRun(A, `#${it} removed accessors`, both(() => [a.dirty, a.shader, (a.shader = 1)], () => [b.dirty, b.shader, (b.shader = 1)]));
        }
        if (chance(0.1)) {
            checkRun(A, `#${it} destroy`, both(() => { a.destroy(); return materialState(a); }, () => { b.destroy(); return materialState(b); }));
        }
        // unknown blend types, last: upstream throws partway through the setter, leaving a state of its own
        if (chance(0.05)) {
            const t = pick([11, -1, 2.5, undefined]);
            area('Material unknown blendType').cases++;
            checkRun('Material unknown blendType', `#${it} blendType=${t}`, both(() => { a.blendType = t; return showBlend(a.blendState); }, () => { b.blendType = t; return showBlend(b.blendState); }));
        }
    }
    check(A, 'Material base instantiation', showValue(both(() => { /* eslint-disable-line */ }, () => {})[0].logs), '[]');
}

// ---- ShaderMaterial programs

const shaderClasses = cacheClasses();
const generated = { up: [], ours: [] };
let recording = null;
device.on('shader:generate', (e) => {
    recording?.push(`${e.userMaterialId}|${e.shaderPassInfo?.name}|${e.definition.name}|${e.definition.vshader?.length}|${e.definition.fshader?.length}`);
});

function variant(material, params, Camera) {
    return material.getShaderVariant({ ...params, cameraShaderParams: cameraParams(Camera, params.cam) });
}

function shaderMaterialArea() {
    const A = 'ShaderMaterial programs';
    const history = [];
    for (let it = 0; it < iterations; it++) {
        let setting;
        if (history.length && chance(0.2)) {
            setting = pick(history);
        } else {
            setting = { desc: randomShaderDesc(), ops: randomMaterialOps(int(6), true), userId: pick(['', 'u7']),
                params: { device, scene, objDefs: randomObjDefs(), pass: randomPass(), vertexFormat: pick(formats), cam: randomCamera() } };
            history.push(setting);
        }
        const { desc, ops, params, userId } = setting;
        area(A).cases++;
        const label = `#${it} desc=${showValue(desc).slice(0, 200)} ops=${showValue(ops)} objDefs=${params.objDefs} pass=${params.pass} cam=${showValue(params.cam)}`;
        let a, b;
        if (!checkRun(A, `${label} create`, both(() => { a = new up.ShaderMaterial(desc); a.userId = userId; }, () => { b = new ours.ShaderMaterial(desc); b.userId = userId; }), () => '')) continue;
        check(A, `${label} shaderDesc`, showValue(a.shaderDesc), showValue(b.shaderDesc));
        check(A, `${label} shaderDesc copy`, String(a.shaderDesc === desc), String(b.shaderDesc === desc));
        for (const op of ops) checkRun(A, `${label} ${showValue(op)}`, both(() => applyOp(a, op, upStates), () => applyOp(b, op, ourStates)));
        if (chance(0.8)) checkRun(A, `${label} update`, both(() => a.update(), () => b.update()));

        const gen = { up: [], ours: [] };
        const run = both(() => {
            recording = gen.up;
            return variant(a, params, up.CameraShaderParams);
        }, () => {
            syncChunks();
            recording = gen.ours;
            return variant(b, params, ours.CameraShaderParams);
        });
        recording = null;
        if (checkRun(A, `${label} getShaderVariant`, run, describeShader)) {
            shaderClasses.check(A, label, run[0].value, run[1].value);
        }
        check(A, `${label} shader:generate`, gen.up.join('\n'), gen.ours.join('\n'));

        // replace the description, or copy into a fresh material, and generate again
        if (chance(0.15)) {
            const next = randomShaderDesc();
            const r2 = both(() => { a.shaderDesc = next; return variant(a, params, up.CameraShaderParams); },
                () => { b.shaderDesc = next; return variant(b, params, ours.CameraShaderParams); });
            if (checkRun(A, `${label} new shaderDesc`, r2, describeShader)) shaderClasses.check(A, `${label} new desc`, r2[0].value, r2[1].value);
        } else if (chance(0.15)) {
            const r3 = both(() => variant(new up.ShaderMaterial().copy(a), params, up.CameraShaderParams),
                () => variant(new ours.ShaderMaterial().copy(b), params, ours.CameraShaderParams));
            if (checkRun(A, `${label} copy variant`, r3, describeShader)) shaderClasses.check(A, `${label} copy`, r3[0].value, r3[1].value);
        }
    }
}

// ---- LitMaterial, beyond programs.differential

function litArea() {
    const A = 'LitMaterial';
    const classes = cacheClasses();
    const iters = Math.max(1, Math.round(iterations * 0.5));
    const frontend = webgpu
        ? ['fn evaluateFrontend() { litArgs_albedo = vec3f(1.0); }\n', 'fn evaluateFrontend() { litArgs_albedo = vec3f(0.5); litArgs_opacity = 0.5; }\n']
        : ['void evaluateFrontend() { litArgs_albedo = vec3(1.0); }\n', 'void evaluateFrontend() { litArgs_albedo = vec3(0.5); litArgs_opacity = 0.5; }\n'];
    for (let it = 0; it < iters; it++) {
        const w = [];
        const set = (k, v) => w.push([k, v]);
        for (const k of ['pixelSnap', 'twoSidedLighting', 'occludeDirect', 'ggxSpecular', 'dynamicRefraction', 'dirLightMap',
            'hasHeights', 'hasRefraction', 'hasDispersion', 'hasIridescence', 'hasDiffuseTransmission', 'hasAo', 'hasSpecular',
            'hasSpecularityFactor', 'hasLighting', 'hasNormals', 'hasSheen', 'hasMetalness', 'hasClearCoat',
            'hasClearCoatNormals', 'useLighting', 'useFog', 'useTonemap', 'useSkybox', 'opacityFadesSpecular', 'shadowCatcher',
            'alphaToCoverage']) {
            if (chance(0.15)) set(k, chance(0.5));
        }
        if (chance(0.3)) set('usedUvs', pick([[true], [true, true], [false, true], [true, false, true]]));
        if (chance(0.2)) set('nineSlicedMode', pick([null, sc.SPRITE_RENDERMODE_SLICED, sc.SPRITE_RENDERMODE_TILED]));
        if (chance(0.2)) set('occludeSpecular', pick([sc.SPECOCC_NONE, sc.SPECOCC_AO, sc.SPECOCC_GLOSSDEPENDENT]));
        if (chance(0.2)) set('occludeSpecularIntensity', pick([1, 0.5]));
        if (chance(0.2)) set('opacityDither', pick(dithers));
        if (chance(0.2)) set('opacityShadowDither', pick(dithers));
        if (chance(0.2)) set('fresnelModel', pick([sc.FRESNEL_NONE, sc.FRESNEL_SCHLICK]));
        if (chance(0.2)) set('blendType', pick(blendTypes));
        if (chance(0.15)) set('alphaTest', 0.5);
        set(webgpu ? 'shaderChunkWGSL' : 'shaderChunkGLSL', pick(frontend));
        if (chance(0.2)) set(webgpu ? 'shaderChunkGLSL' : 'shaderChunkWGSL', 'unused');
        const chunkOps = [];
        if (chance(0.3)) {
            for (let i = 0; i < 1 + int(3); i++) {
                chunkOps.push([pick(['diffusePS', 'endPS', 'fresnelSchlickPS', 'aoSpecOccPS', 'storeEVSMPS', 'fogExpPS', 'myLitChunkPS', 'reflectionEnvPS']),
                    webgpu ? '// user chunk\n' : '// user chunk\n']);
            }
        }
        const version = pick([undefined, '', '1.57', '1.65', '2.6', '2.23', '2.24']);
        const params = { device, scene, objDefs: randomObjDefs(0.08), pass: randomPass(), vertexFormat: pick(formats.slice(0, 3)), cam: randomCamera(), lightList: undefined };
        const label = `#${it} lit writes=${showValue(w)} chunks=${showValue(chunkOps)} v=${version} pass=${params.pass} objDefs=${params.objDefs}`;
        area(A).cases++;
        const build = (M) => {
            const m = new M();
            for (const [k, v] of w) m[k] = Array.isArray(v) ? v.slice() : v;
            for (const [k, v] of chunkOps) m.getShaderChunks(lang).set(k, v);
            if (version !== undefined) m.shaderChunksVersion = version;
            m.update();
            return m;
        };
        resetOnce();
        let a, b;
        checkRun(A, `${label} build`, both(() => { a = build(up.LitMaterial); }, () => { b = build(ours.LitMaterial); }), () => '');
        const run = both(() => variant(a, params, up.CameraShaderParams), () => { syncChunks(); return variant(b, params, ours.CameraShaderParams); });
        if (checkRun(A, `${label} getShaderVariant`, run, describeShader)) classes.check(A, label, run[0].value, run[1].value);
        const uni = both(() => { a.updateUniforms(device, scene); return showParams(a.parameters); }, () => { b.updateUniforms(device, scene); return showParams(b.parameters); });
        checkRun(A, `${label} updateUniforms`, uni);
        check(A, `${label} fields`, Object.keys(a).filter(k => !k.startsWith('_') && k !== 'id' && typeof a[k] !== 'object').map(k => `${k}=${showValue(a[k])}`).join(','),
            Object.keys(a).filter(k => !k.startsWith('_') && k !== 'id' && typeof a[k] !== 'object').map(k => `${k}=${showValue(b[k])}`).join(','));
    }
}

// ---- StandardMaterial user chunks: chunk-validation through the lit shader

function standardChunksArea() {
    const A = 'StandardMaterial chunks';
    const classes = cacheClasses();
    const iters = Math.max(1, Math.round(iterations * 0.4));
    // chunk names: current with API versions, removed in each era, unversioned, unknown
    const names = ['diffusePS', 'aoPS', 'glossPS', 'clearCoatGlossPS', 'normalVertexPS', 'aoSpecOccPS', 'endPS', 'reflectionCubePS',
        'reflectionEnvPS', 'twoSidedLightingPS', 'msdfPS', 'ambientPS', 'refractionCubePS', 'TBNPS', 'fresnelSchlickPS',
        'ambientPrefilteredCubePS', 'refractionPS', 'skyboxHDRPS', 'shadowVSM8PS', 'fogExpPS', 'gamma2_2PS', 'startVS', 'baseVS',
        'diffuseDetailMapPS', 'lightmapSinglePS', 'gsplatCustomizeVS', 'outputAlphaOpaque', 'litMainPS', 'myOwnChunkPS',
        'constructor', 'toString', 'hasOwnProperty'];
    const tex = new Texture(device, { name: 'chunkTex', width: 4, height: 4 });
    for (let it = 0; it < iters; it++) {
        const chunkOps = [];
        for (let i = 0; i < int(4); i++) chunkOps.push([pick(names), pick(['', '// user\n', 'void unused() {}\n'])]);
        const version = pick([undefined, '', '1.51', '1.57', '1.6', '1.62', '1.65', '2.6', '2.23', '2.24', '3.0', '2', 'abc', ' 2.6', '2.6.1', '-1.0', '+2.6', '10.0', '1e1.0']);
        const writes = [];
        if (chance(0.5)) writes.push(['diffuseMap', tex]);
        if (chance(0.3)) writes.push(['useMetalness', true]);
        if (chance(0.3)) writes.push(['blendType', pick(blendTypes)]);
        const pass = chance(0.8) ? sc.SHADER_FORWARD : pick([sc.SHADER_PICK, sc.SHADER_PREPASS]);
        const params = { device, scene, objDefs: randomObjDefs(0.05), pass, vertexFormat: formats[0], cam: randomCamera(), lightList: undefined };
        const label = `#${it} chunks=${showValue(chunkOps)} version=${showValue(version)} writes=${writes.map(w => w[0])}`;
        area(A).cases++;
        const build = (M) => {
            const m = new M();
            for (const [k, v] of writes) m[k] = v;
            for (const [k, v] of chunkOps) m.getShaderChunks(lang).set(k, v);
            if (version !== undefined) m.shaderChunksVersion = version;
            m.update();
            return m;
        };
        resetOnce();
        let a, b;
        checkRun(A, `${label} build`, both(() => { a = build(up.StandardMaterial); }, () => { b = build(ours.StandardMaterial); }), () => '');
        const run = both(() => variant(a, params, up.CameraShaderParams), () => { syncChunks(); return variant(b, params, ours.CameraShaderParams); });
        if (checkRun(A, `${label} getShaderVariant`, run, describeShader)) classes.check(A, label, run[0].value, run[1].value);
    }
}

// ---- particle generator, as ParticleMaterial calls it

function particleArea() {
    const A = 'particle programs';
    const classes = cacheClasses();
    const iters = Math.max(1, Math.round(iterations * 1.5));
    for (let it = 0; it < iters; it++) {
        const cam = randomCamera();
        const pass = sc.SHADER_FORWARD;
        // the defines ParticleMaterial merges: material, camera and pass defines, then the emitter's opt-outs
        const defines = new Map();
        if (chance(0.3)) defines.set(pick(defineNames), pick(['', '1', true]));
        for (const [k, v] of cameraParams(up.CameraShaderParams, cam).defines) defines.set(k, v);
        if (chance(0.2)) defines.set('FOG', 'NONE');
        if (chance(0.2)) defines.set('TONEMAP', 'NONE');
        const options = () => ({
            defines, pass,
            useCpu: o.useCpu, normal: o.normal, halflambert: o.halflambert, stretch: o.stretch, alignToMotion: o.alignToMotion,
            soft: o.soft, mesh: o.mesh, meshUv: o.meshUv, wrap: o.wrap, localSpace: o.localSpace, screenSpace: o.screenSpace,
            blend: o.blend, animTex: o.animTex, animTexLoop: o.animTexLoop, customFace: o.customFace
        });
        const o = {
            useCpu: chance(0.5), normal: pick([0, 1, 2]), halflambert: chance(0.3), stretch: pick([0, 0, 0.5]), alignToMotion: chance(0.2),
            soft: pick([0, 0, 1, 0.25]), mesh: chance(0.3), meshUv: pick([0, sc.SHADERDEF_UV0]), wrap: chance(0.2), localSpace: chance(0.3),
            screenSpace: chance(0.2), blend: pick([sc.BLEND_NORMAL, sc.BLEND_ADDITIVE, sc.BLEND_MULTIPLICATIVE, sc.BLEND_NONE, sc.BLEND_PREMULTIPLIED, sc.BLEND_SCREEN]),
            animTex: chance(0.3), animTexLoop: chance(0.5), customFace: chance(0.3)
        };
        const vf = pick(formats);
        const userId = pick(['', 'p1']);
        const label = `#${it} particle ${showValue(o)} defines=${showValue(defines)}`;
        area(A).cases++;
        const run = both(() => {
            const library = up.getProgramLibrary(device);
            library.register('particle', up.particle);
            return library.getProgram('particle', options(), new ShaderProcessorOptions(undefined, vf), userId);
        }, () => {
            syncChunks();
            const library = ours.getProgramLibrary(device);
            library.register('particle', ours.particle);
            return library.getProgram('particle', options(), new ShaderProcessorOptions(undefined, vf), userId);
        });
        if (checkRun(A, label, run, describeShader)) classes.check(A, label, run[0].value, run[1].value);
        if (it % 50 === 0) check(A, `#${it} generateKey`, up.particle.generateKey(options()), ours.particle.generateKey(options()));
    }
}

// ---- ShaderUtils

const chunkPrograms = [['quadVS', 'downsamplePS'], ['fullscreenQuadVS', 'blurVSMPS'], ['quadVS', 'ssaoPS'], ['fullscreenQuadVS', 'particle_simulationPS'],
    ['reprojectVS', 'reprojectPS'], ['quadVS', 'noSuchChunkPS']];

function shaderUtilsArea() {
    const A = 'ShaderUtils';
    const classes = cacheClasses();
    const iters = Math.max(1, iterations);
    for (let it = 0; it < iters; it++) {
        const o = { uniqueName: `su-${pick(['a', 'b', 'c', 'd'])}-${int(40)}` };
        if (chance(0.4)) {
            const [vs, fs] = pick(chunkPrograms);
            o.vertexChunk = vs;
            o.fragmentChunk = fs;
            if (chance(0.2)) delete o.vertexChunk;
        } else {
            if (chance(0.95)) o.vertexGLSL = source('glslVS', glslVS);
            if (chance(0.95)) o.fragmentGLSL = source('glslFS', glslFS);
            if (chance(0.6)) o.vertexWGSL = source('wgslVS', wgslVS);
            if (chance(0.6)) o.fragmentWGSL = source('wgslFS', wgslFS);
        }
        if (chance(0.8)) o.attributes = { vertex_position: gc.SEMANTIC_POSITION, aUv0: gc.SEMANTIC_TEXCOORD0 };
        if (chance(0.4)) o.vertexDefines = new Map([[pick(defineNames), pick(['', '2', true])]]);
        if (chance(0.4)) o.fragmentDefines = new Map([['DIFFUSE_MAP', ''], [pick(defineNames), pick(['', '2'])], ['BLUR_KERNEL_SIZE', '4'], ['SAMPLES', '8']]);
        if (chance(0.3)) o.fragmentIncludes = new Map([['myChunkPS', 'vec3 myColor() { return vec3(0.0); }\n'], ['gammaPS', '// user gamma\n']]);
        if (chance(0.3)) o.vertexIncludes = new Map([['myChunkVS', 'uniform float uOther;\n']]);
        if (chance(0.2)) o.fragmentOutputTypes = pick(['vec4', ['vec4', 'uvec4']]);
        if (chance(0.1)) o.useTransformFeedback = true;
        if (chance(0.1)) o.useDualSourceBlending = true;
        const label = `#${it} createShader ${showValue(o).slice(0, 300)}`;
        area(A).cases++;
        resetOnce();
        const run = both(() => up.ShaderUtils.createShader(device, o), () => { syncChunks(); return ours.ShaderUtils.createShader(device, o); });
        if (!checkRun(A, label, run, describeShader)) continue;
        classes.check(A, label, run[0].value, run[1].value);

        // the processed variant: the generation key carries the shader id, which differs by side
        if (chance(0.5)) {
            const vf = pick(formats);
            const [sa, sb] = [run[0].value, run[1].value];
            const p = both(() => up.ShaderUtils.processShader(sa, new ShaderProcessorOptions(undefined, vf)),
                () => ours.ShaderUtils.processShader(sb, new ShaderProcessorOptions(undefined, vf)));
            const show = (s, id) => describeShader(s).replaceAll(`-id-${id}`, '-id-#');
            checkRun(A, `${label} processShader`, [{ ...p[0], value: p[0].value && show(p[0].value, sa.id) }, { ...p[1], value: p[1].value && show(p[1].value, sb.id) }]);
            check(A, `${label} processShader unregistered`, String(up.getProgramLibrary(device).isRegistered('shader')), String(ours.getProgramLibrary(device).isRegistered('shader')));
            // a processShader that threw leaves its generator registered, and every later call would
            // get that shader's variant; start the next case clean
            up.getProgramLibrary(device).unregister('shader');
            ours.getProgramLibrary(device).unregister('shader');
        }
        if (chance(0.3)) {
            const cam = randomCamera();
            const r = both(() => {
                const d = new Map();
                return [up.ShaderUtils.addScreenDepthChunkDefines(cam, d), d, up.ShaderUtils.getScreenDepthChunkKey(cam)];
            }, () => {
                const d = new Map();
                return [ours.ShaderUtils.addScreenDepthChunkDefines(cam, d), d, ours.ShaderUtils.getScreenDepthChunkKey(cam)];
            });
            checkRun(A, `#${it} screenDepth ${showValue(cam)}`, r);
        }
        if (chance(0.3)) {
            // getCoreDefines with the mesh instance storage on and off
            const objDefs = randomObjDefs(0.2);
            const pass = randomPass();
            const storage = chance(0.5);
            const cam = randomCamera();
            const mat = { defines: new Map([[pick(defineNames), pick(['', '1'])], ['TONEMAP', 'X']]) };
            const saved = device.supportsMeshInstanceStorage;
            device.supportsMeshInstanceStorage = storage;
            const r = both(() => up.ShaderUtils.getCoreDefines(mat, { device, objDefs, pass, cameraShaderParams: cameraParams(up.CameraShaderParams, cam) }),
                () => ours.ShaderUtils.getCoreDefines(mat, { device, objDefs, pass, cameraShaderParams: cameraParams(ours.CameraShaderParams, cam) }));
            device.supportsMeshInstanceStorage = saved;
            checkRun(A, `#${it} getCoreDefines objDefs=${objDefs} pass=${pass} storage=${storage}`, r);
        }
    }

    // the deprecated and removed free functions
    for (let it = 0; it < Math.max(1, iterations / 4); it++) {
        const name = `cfc-${int(30)}`;
        const vs = source('glslVS', glslVS), fs = source('glslFS', glslFS);
        const attrs = chance(0.9) ? { vertex_position: gc.SEMANTIC_POSITION } : true;
        const tf = pick([undefined, false, true, { useTransformFeedback: true }, { fragmentOutputTypes: ['vec4'] }, null]);
        const extra = chance(0.5) ? { fragmentDefines: new Map([['DIFFUSE_MAP', '']]) } : undefined;
        area(A).cases++;
        resetOnce();
        const run = both(() => up.createShaderFromCode(device, vs, fs, name, attrs, tf, extra && { ...extra }),
            () => ours.createShaderFromCode(device, vs, fs, name, attrs, tf, extra && { ...extra }));
        if (checkRun(A, `#${it} createShaderFromCode ${name} tf=${showValue(tf)} extra=${!!extra}`, run, describeShader)) {
            classes.check(A, `cfc ${name}`, run[0].value, run[1].value);
        }
    }
    resetOnce();
    checkRun(A, 'createShader (removed)', both(() => up.createShader(device, 'a', 'b'), () => ours.createShader(device, 'a', 'b')));
}

// ---- run

upTracing.set(cc.TRACEID_MATERIAL_UPDATE, false);
const started = Date.now();
materialStateArea();
shaderMaterialArea();
litArea();
standardChunksArea();
particleArea();
shaderUtilsArea();
teardown();
console.log(`materials differential (${webgpu ? 'WGSL' : 'GLSL'}), ${iterations} iterations, ${shaderClasses.size} ShaderMaterial shaders, ${((Date.now() - started) / 1000).toFixed(1)} s`);
process.exit(report('materials differential'));
