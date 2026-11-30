// Differential test: WebgpuShaderProcessorWGSL, upstream vs the lane's native port, same inputs.
//
// run (vertex and fragment shaders with every uniform type, uniform arrays and malformed uniforms, every texture
// base and component type with and without samplers, storage textures and buffers, the mesh instance storage,
// attributes with known, unknown and int vertex elements, varyings with interpolation, built-ins read through the
// input or the private globals, fragment outputs and dual-source blending, directives, CRLF; against view, material
// and supplied texture bind groups and view textures), runCompute and getWorkgroupSize over generated compute
// shaders, extract over generated sources and token soup, processVaryings and generateFragmentOutputStruct. The
// shaders of the upstream tests are in the corpus. Results, thrown errors, shader.failed and console output are
// compared exactly; one perturbed input per entry point must be reported.
//
// node test/lanes/next/wgsl.differential.mjs [--build <build>]   (default test-output/slice-wgsl.mjs, from
// node scripts/lanes/next/build-internals.mjs --entry test/lanes/next/slice-wgsl.lil --name slice-wgsl)
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.GPUShaderStage = { VERTEX: 0x1, FRAGMENT: 0x2, COMPUTE: 0x4 };

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/slice-wgsl.mjs');
const lane = await import(pathToFileURL(build).href);

const root = resolve(import.meta.dirname, '../../../upstream/engine');
const up = '../../../upstream/engine/src/platform/graphics';
const { WebgpuShaderProcessorWGSL } = await import(`${up}/webgpu/webgpu-shader-processor-wgsl.js`);
const { ShaderProcessorOptions } = await import(`${up}/shader-processor-options.js`);
const { UniformBufferFormat, UniformFormat } = await import(`${up}/uniform-buffer-format.js`);
const { BindGroupFormat, BindTextureFormat } = await import(`${up}/bind-group-format.js`);
const { ScopeSpace } = await import(`${up}/scope-space.js`);
const C = await import(`${up}/constants.js`);
const U = WebgpuShaderProcessorWGSL;
const L = lane.WebgpuShaderProcessorWGSL;
if (!L) throw new Error('lane build lacks WebgpuShaderProcessorWGSL');

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const bits = (v) => { f64[0] = v; return `${u32[1].toString(16)}:${u32[0].toString(16)}`; };

// Engine objects carry ids, scope ids and device links that differ between runs; formats are compared by content.
const skipKeys = new Set(['id', 'name', 'impl', 'device', 'scopeId', 'scope', 'bufferFormatsMap', 'textureFormatsMap',
    'storageTextureFormatsMap', 'storageBufferFormatsMap']);
const enc = (v) => {
    if (typeof v === 'number') return `n${bits(v)}`;
    if (typeof v === 'string') return JSON.stringify(v);
    if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`;
    if (v instanceof Map) return `Map[${[...v].map(enc).join(',')}]`;
    if (v instanceof Set) return `Set[${[...v].map(enc).join(',')}]`;
    if (v === undefined || v === null || typeof v !== 'object') return `${typeof v}:${String(v)}`;
    return `{${Object.keys(v).filter(k => !skipKeys.has(k)).map(k => `${k}=${enc(v[k])}`).join(',')}}`;
};

// The lane's uniform buffer format is native: its public fields are compared. Its UniformFormat keeps integer
// fields (src/graphics/uniform-buffer-format.lil, not this lane's), so for an invalid uniform (one of a type without
// components, or an unsized array; the shader has failed) it reads 0 where upstream's reads NaN, which upstream then
// carries into the offsets after it and the buffer size. An unsized count compares as 0, and the layout of a buffer
// holding a uniform without a size is not compared.
const sized = v => (Number.isNaN(v) ? 0 : v);
const uniformBufferFormat = (f) => {
    if (!f) return f;
    const laidOut = f.uniforms.every(u => u.byteSize > 0);
    return {
        byteSize: laidOut ? f.byteSize : 'invalid',
        key: f.key.replace(/:NaN(?=,|$)/g, ':0'),
        uniforms: f.uniforms.map(u => (laidOut ? [u.name, u.shortName, u.type, sized(u.count), u.offset, u.byteSize] : [u.name, u.shortName, u.type, sized(u.count)])),
        names: [...f.map.keys()]
    };
};

let failures = 0;
let total = 0;
const compare = (what, a, b, { expectDiff = false } = {}) => {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
        const ea = enc(a[i]);
        const eb = enc(b[i]);
        if (ea !== eb) {
            if (expectDiff) {
                console.log(`(expected) ${what}: entry ${i} differs`);
                return true;
            }
            failures++;
            console.log(`${what}: entry ${i} differs\n  upstream: ${ea.slice(0, 1500)}\n  lane:     ${eb.slice(0, 1500)}`);
            return true;
        }
    }
    if (expectDiff) {
        failures++;
        console.log(`${what}: perturbed input NOT detected`);
    }
    total += n;
    return false;
};

const consoleNames = ['error', 'warn', 'log'];
const capture = (log) => {
    const saved = consoleNames.map(n => console[n]);
    for (const n of consoleNames) console[n] = (...args) => log.push([`console.${n}`, ...args.map(a => (typeof a === 'object' && a !== null ? typeof a : a))]);
    return () => consoleNames.forEach((n, i) => { console[n] = saved[i]; });
};
// Upstream's declaration scan is a global regular expression whose lastIndex a throwing extract leaves set; an
// extract of an empty source resets it, so that each case starts from a clean state.
const guarded = (log, fn) => {
    U.extract('');
    const restore = capture(log);
    try {
        fn();
    } catch (e) {
        log.push(['threw', e.constructor.name, e.message]);
    } finally {
        restore();
    }
    return log;
};

const makeDevice = (r) => {
    const device = {
        scope: new ScopeSpace('test'),
        createBindGroupFormatImpl: () => ({ destroy() {} }),
        on() {}
    };
    if (r) {
        const max = [1, 2, 4, 8, undefined][Math.floor(r() * 5)];
        if (max !== undefined) device.maxColorAttachments = max;
        const prim = [true, false, undefined, 1][Math.floor(r() * 4)];
        if (prim !== undefined) device.supportsPrimitiveIndex = prim;
    }
    return device;
};

// ---- vocabulary ------------------------------------------------------------------------------------------------

const uniformTypeNames = C.uniformTypeToNameWGSL.flat();
const extraUniformTypes = ['foo', 'vec3< f32 >', 'mat4x4< f32 >'];
const uniformNames = ['uScale', 'uOffset', 'uTime', 'uData', 'a', 'material_diffuse', 'material_opacity',
    'matrix_viewProjection', 'view_position', 'uScreenSize', 'screen_size', 'uniformX', 'ub_thing', 'uColor2',
    'uniform', 'uTint'];
const viewPool = [['matrix_viewProjection', C.UNIFORMTYPE_MAT4], ['view_position', C.UNIFORMTYPE_VEC3],
    ['screen_size', C.UNIFORMTYPE_VEC4], ['uTime', C.UNIFORMTYPE_FLOAT], ['camera_params', C.UNIFORMTYPE_VEC4],
    ['uArr', C.UNIFORMTYPE_FLOAT, 4]];
const materialPool = [['material_diffuse', C.UNIFORMTYPE_VEC3], ['material_opacity', C.UNIFORMTYPE_FLOAT],
    ['uTint', C.UNIFORMTYPE_VEC4], ['uIds', C.UNIFORMTYPE_UVEC2, 3]];
const textureBases = ['texture_1d', 'texture_2d', 'texture_2d_array', 'texture_3d', 'texture_cube', 'texture_cube_array',
    'texture_multisampled_2d', 'texture_depth_2d', 'texture_depth_2d_array', 'texture_depth_cube',
    'texture_depth_cube_array', 'texture_depth_multisampled_2d'];
const components = ['', '<f32>', '<u32>', '<i32>', '<uff>', '<f16>'];
const textureNames = ['diffuseMap', 'normalMap', 'uSceneDepthMap', 'uSceneColorMap', 'shadowMap', 'lut', 'msColor', 'tex'];
const storageFormats = ['rgba8unorm', 'r32float', 'rgba16float', 'bgra8unorm', 'rgba32float', 'r32uint', 'foo'];
const semantics = ['POSITION', 'NORMAL', 'TEXCOORD0', 'COLOR', 'ATTR0', 'BLENDINDICES', 'TANGENT', 'UNKNOWN'];
const attributeNames = ['vertex_position', 'vertex_normal', 'vertex_texCoord0', 'aColor', 'aIndex', 'aWeight'];
const attributeTypes = ['vec3f', 'vec4f', 'vec2f', 'f32', 'vec4<f32>', 'vec3<f32>', 'vec2<f32>', 'u32', 'vec4u'];
const dataTypes = [C.TYPE_INT8, C.TYPE_UINT8, C.TYPE_INT16, C.TYPE_UINT16, C.TYPE_INT32, C.TYPE_UINT32, C.TYPE_FLOAT32, C.TYPE_FLOAT16];
const varyingNames = ['vUv0', 'vColor', 'vNormal', 'vId', 'vPos'];
const varyingTypes = ['vec2f', 'vec4f', 'vec3f', 'u32', 'vec4<f32>', 'f32'];
const interpolations = ['', '', '@interpolate(flat) ', '@interpolate(perspective, centroid) ', '@interpolate(flat, either) ', '@interpolate(linear)'];

const generator = (r) => {
    const pick = (...a) => a[Math.floor(r() * a.length)];
    const pickOf = a => a[Math.floor(r() * a.length)];
    const chance = p => r() < p;
    const ws = () => pick(' ', ' ', '  ', '\t', '');
    const ws1 = () => pick(' ', ' ', '  ', '\t');

    const uniformLine = () => {
        const name = pickOf(uniformNames);
        if (chance(0.05)) return pick('uniform x;', 'uniform ;', 'uniform a:b:c;', `uniform ${name}:;`, `uniform\t${name} :\tf32;;;`, 'uniform :f32;');
        let type = chance(0.9) ? pickOf(uniformTypeNames) : pickOf(extraUniformTypes);
        if (chance(0.25)) {
            const base = pick('f32', 'i32', 'u32', 'vec2f', 'vec2i', 'vec2u', 'vec4f', 'mat4x4f', 'vec3f', 'foo');
            const size = pick('4', '1', '16', '0x4', 'N', ' 3', '2 ', '', '1e1');
            type = pick(`array<${base}, ${size}>`, `array<${base},${size}>`, `array< ${base} , ${size} >`, `array<${base}>`);
        }
        return `${pick('', '    ', '\t')}uniform${ws1()}${name}${ws()}:${ws()}${type}${pick(';', ';', ';;')}`;
    };

    const resourceLines = (stage) => {
        const lines = [];
        const n = Math.floor(r() * 5);
        for (let i = 0; i < n; i++) {
            const kind = r();
            const name = pickOf(textureNames) + (chance(0.3) ? stage : '');
            if (kind < 0.45) {
                const base = chance(0.97) ? pickOf(textureBases) : pick('texture_foo', 'texture_external');
                const comp = base === 'texture_external' ? '<f32>' : pickOf(components);
                lines.push(`var ${name}${ws()}:${ws()}${base}${comp};`);
                if (chance(0.7)) lines.push(`var ${name}${pick('Sampler', '_sampler')}: ${pick('sampler', 'sampler', 'sampler_comparison')}${ws()};`);
            } else if (kind < 0.55) {
                lines.push(`var ${name}: texture_storage_2d${pick('', '_array')}<${pickOf(storageFormats)},${ws()}${pick('write', 'read', 'read_write')}>${ws()};`);
            } else if (kind < 0.75) {
                const access = pick('read', 'read_write', '');
                const bufferName = chance(0.15) ? 'meshInstanceStorage' : pick('particles', 'outBuf', 'inBuf', 'data');
                lines.push(`var<storage,${ws()}${access}>${ws()}${bufferName}${ws()}:${ws()}${pick('array<f32>', 'array<vec4f>', 'Particles', 'array<u32>  ', 'array<f32>;x')};`);
            } else if (kind < 0.85) {
                lines.push(`var${pick('<private>', '<workgroup>')} ${name}: ${pick('f32', 'array<f32, 64>')};`);
            } else if (kind < 0.9) {
                lines.push(pick(`var ${name}: texture_2d<f32> ;`, `var ${name}: sampler; // comment`, `var ${name} : external_texture;`, `var ${name}: storage_buffer;`, `var ${name}: texture_2d<vec4<f32>>;`));
            } else {
                lines.push(`var ${name}Sampler: ${pick('sampler', 'sampler_comparison')};`);
            }
        }
        return lines;
    };

    const shaderPair = () => {
        const nl = chance(0.1) ? '\r\n' : '\n';
        const indent = pick('', '    ', '\t');
        const header = chance(0.2) ? pick('enable f16;', 'requires readonly_and_readwrite_storage_textures;', 'enable dual_source_blending;\nenable f16;') + nl : '';
        const shared = [];
        for (let i = Math.floor(r() * 4); i > 0; i--) shared.push(uniformLine());
        const sharedResources = resourceLines('');
        const vin = pick('input', 'input', 'vin', 'i');
        const fin = pick('input', 'input', 'fin');

        // vertex
        const vertexLines = [...shared];
        for (let i = Math.floor(r() * 3); i > 0; i--) vertexLines.push(uniformLine());
        for (let i = Math.floor(r() * 4); i > 0; i--) {
            vertexLines.push(`attribute ${pickOf(attributeNames)}${ws()}:${ws()}${pickOf(attributeTypes)};`);
        }
        const varyings = [];
        for (let i = Math.floor(r() * 4); i > 0; i--) varyings.push(`${pickOf(interpolations)}${pickOf(varyingNames)}${ws()}:${ws()}${pickOf(varyingTypes)}`);
        for (const v of varyings) vertexLines.push(`varying ${v};`);
        if (chance(0.05)) vertexLines.push('varying x;');
        vertexLines.push(...sharedResources, ...resourceLines('V'));

        const uniformRefs = () => {
            const refs = [];
            for (let i = Math.floor(r() * 4); i > 0; i--) {
                const u = pickOf(uniformNames);
                refs.push(pick(`uniform.${u}`, `uniform.${u}X`, `myuniform.${u}`, `uniform ${u}`, `uniform.${u}.x`, `(uniform.${u})`));
            }
            return refs.join(' + ');
        };
        const vertexBody = [
            `var output: VertexOutput;`,
            `output.position = vec4f(${uniformRefs()});`
        ];
        for (let i = Math.floor(r() * 3); i > 0; i--) vertexBody.push(pick(`let a = ${vin}.vertexIndex;`, 'let b = pcInstanceIndex;', 'let c = pcVertexIndex;', `let d = ${vin}.instanceIndex;`, 'let e = xinput.vertexIndex;'));
        const vertexEntry = chance(0.05) ? '@vertex fn vertexMain() -> VertexOutput {' :
            `@vertex${pick(' ', nl)}fn vertexMain(${ws()}${vin}${ws()}:${ws()}VertexInput) -> VertexOutput {`;
        const vshader = `${header}${vertexLines.map(l => indent + l).join(nl)}${nl}${nl}fn helper() -> f32 { return 1.0; }${nl}${vertexEntry}${nl}${vertexBody.map(l => `    ${l}`).join(nl)}${nl}    return output;${nl}}${nl}`;

        // fragment
        const fragmentLines = [...shared];
        for (let i = Math.floor(r() * 3); i > 0; i--) fragmentLines.push(uniformLine());
        const fragmentVaryings = varyings.filter(() => chance(0.8));
        if (chance(0.1)) fragmentVaryings.push(`${pickOf(varyingNames)}Missing: vec2f`);
        for (const v of fragmentVaryings) fragmentLines.push(`varying ${v};`);
        fragmentLines.push(...sharedResources, ...resourceLines('F'));
        const fragmentBody = ['var output: FragmentOutput;'];
        for (let i = Math.floor(r() * 4); i > 0; i--) {
            fragmentBody.push(pick('output.color = vec4f(1.0);', 'output.color1 = vec4f(0.0);', 'output.color3 = vec4f(0.0);',
                'output.fragDepth = 0.5;', 'output.sampleMask = 1u;', `let m = ${fin}.sampleMask == 3u;`, 'output.colorSecondary = vec4f(0.5);',
                `let f = ${fin}.frontFacing;`, 'let p = pcPosition.xy;', `let q = ${fin}.primitiveIndex;`, 'let s = pcSampleIndex;',
                `let t = ${fin}.position;`, `output.color = vec4f(${uniformRefs()});`, 'output.color  =vec4f(2.0);'));
        }
        const fragmentEntry = chance(0.05) ? '@fragment fn fragmentMain() -> FragmentOutput {' :
            `@fragment fn fragmentMain(${fin}: FragmentInput) -> FragmentOutput {`;
        const fshader = `${header}${fragmentLines.map(l => indent + l).join(nl)}${nl}${fragmentEntry}${nl}${fragmentBody.map(l => `    ${l}`).join(nl)}${nl}    return output;${nl}}${nl}`;
        return { vshader, fshader };
    };

    // The processing options: uniform formats, supplied bind groups and view textures, built per side.
    const optionsPlan = () => ({
        view: chance(0.8) ? viewPool.filter(() => chance(0.6)) : null,
        material: chance(0.4) ? materialPool.filter(() => chance(0.7)) : null,
        viewTextures: chance(0.5) ? textureNames.filter(() => chance(0.4)) : null,
        supplied: chance(0.3) ? textureNames.filter(() => chance(0.3)).map(name => ({
            name,
            dimension: pick('2d', '2d', 'cube', '2d-array', '3d'),
            sampleType: pick(C.SAMPLETYPE_FLOAT, C.SAMPLETYPE_UNFILTERABLE_FLOAT, C.SAMPLETYPE_DEPTH, C.SAMPLETYPE_UINT),
            hasSampler: chance(0.7),
            samplerName: pick(`${name}Sampler`, `${name}_sampler`)
        })) : null,
        attributes: chance(0.1) ? undefined : Object.fromEntries(attributeNames.filter(() => chance(0.7)).map(n => [n, pickOf(semantics)])),
        elements: chance(0.5) ? semantics.filter(() => chance(0.5)).map(name => ({ name, dataType: pickOf(dataTypes), normalize: chance(0.3), asInt: chance(0.3) })) : null,
        dual: chance(0.1)
    });

    const computeShader = () => {
        const nl = '\n';
        const lines = [];
        for (let i = Math.floor(r() * 3); i > 0; i--) lines.push(uniformLine());
        lines.push(...resourceLines('C'));
        if (chance(0.3)) lines.push('@group(0) @binding(0) var<storage, read> explicitBuf: array<f32>;');
        const size = pick('64', '8, 8', '4,4,4', '64u', '16i', '0', 'WG', '1,2,3,4', ' 8 , 4 ', '8,', '(8)', '');
        const attr = chance(0.9) ? `@workgroup_size${ws()}(${size})` : '';
        const entry = pick('main', 'main', 'cs_main', 'computeMain');
        const body = `let v = uniform.${pickOf(uniformNames)} + uniform.${pickOf(uniformNames)};`;
        const comment = pick('', '// @workgroup_size(2)\n', '/* fn main( */\n');
        return {
            src: `${lines.join(nl)}${nl}fn other() {}${nl}${comment}@compute ${attr} fn ${entry}(@builtin(global_invocation_id) id: vec3u) {${nl}    ${body}${nl}}${nl}`,
            entry: pick(entry, entry, 'main', 'm.in', 'missing')
        };
    };

    const soupTokens = ['uniform', 'varying', 'attribute', 'var', ' ', ' ', '\t', '\n', '\n', '\r\n', ';', ';', ':', '<storage,',
        '<', '>', 'texture_2d', 'texture_', 'storage', 'storage_texture_x', 'external_texture', 'sampler', 'sampler_comparison',
        'x', 'ab', 'f32', '@vertex', 'fn', '(', ')', '{', '}', ',', 'read_write', 'read', ' ', ' ', 'enable', 'requires',
        'array<', '1', '_', '@@@', '$&', '$1', 'input', '.', '='];
    const soup = () => {
        let s = '';
        for (let i = Math.floor(r() * 60); i > 0; i--) s += pickOf(soupTokens);
        return s;
    };

    return { pick, pickOf, chance, shaderPair, optionsPlan, computeShader, soup, uniformLine };
};

const uniformFormats = (device, plan) => plan.map(([name, type, count]) => new UniformFormat(name, type, count));

const makeOptions = (device, plan) => {
    const view = plan.view ? new UniformBufferFormat(device, uniformFormats(device, plan.view)) : undefined;
    const vertexFormat = plan.elements ? { elements: plan.elements } : undefined;
    const options = new ShaderProcessorOptions(view, vertexFormat, plan.viewTextures ? new Set(plan.viewTextures) : undefined);
    if (plan.material) options.uniformFormats[C.BINDGROUP_MATERIAL] = new UniformBufferFormat(device, uniformFormats(device, plan.material));
    if (plan.supplied) {
        const formats = plan.supplied.map(t => new BindTextureFormat(t.name, C.SHADERSTAGE_FRAGMENT, t.dimension, t.sampleType, t.hasSampler, t.samplerName));
        options.bindGroupFormats[C.BINDGROUP_MATERIAL] = new BindGroupFormat(device, formats);
    }
    return options;
};

const runResult = (log, result, shader) => {
    log.push(['vshader', result.vshader], ['fshader', result.fshader], ['attributes', result.attributes],
        ['mesh ub', uniformBufferFormat(result.meshUniformBufferFormat)], ['mesh ub empty', result.meshUniformBufferEmpty],
        ['mesh bg', result.meshBindGroupFormat], ['view bg', result.viewBindGroupFormat],
        ['mesh instance storage', result.usesMeshInstanceStorage], ['failed', shader.failed]);
};

const runCase = (P, vshader, fshader, plan, seed) => {
    const r = rng(seed);
    const device = makeDevice(r);
    const definition = { vshader, fshader, processingOptions: makeOptions(device, plan) };
    if (plan.attributes !== undefined) definition.attributes = plan.attributes;
    if (plan.dual) definition.useDualSourceBlending = true;
    const shader = { failed: false, name: `s${seed}` };
    const log = [];
    return guarded(log, () => runResult(log, P.run(device, definition, shader), shader));
};

const computeCase = (P, src, group) => {
    const device = makeDevice(null);
    const shader = { failed: false, name: 'compute' };
    const log = [];
    return guarded(log, () => {
        const result = P.runCompute(device, src, {}, shader, group);
        log.push(['cshader', result.cshader], ['bg', result.computeBindGroupFormat],
            ['ub', uniformBufferFormat(result.computeUniformBufferFormat)], ['failed', shader.failed]);
    });
};

const extractCase = (P, src) => {
    const log = [];
    return guarded(log, () => log.push(P.extract(src)));
};

const workgroupCase = (P, src, entry) => {
    const log = [];
    return guarded(log, () => log.push(P.getWorkgroupSize(src, entry)));
};

// ---- the upstream tests' shaders ---------------------------------------------------------------------------------

const testFiles = ['test/platform/graphics/webgpu/webgpu-shader-processor-wgsl.test.mjs',
    'test/platform/graphics/webgpu/webgpu-shader-processor-wgsl-compute.test.mjs',
    'test/platform/graphics/shader-processor-material-uniforms.test.mjs',
    'test/platform/graphics/shader-processor-view-textures.test.mjs',
    'test/platform/graphics/shader-screen-size.test.mjs',
    'test/platform/graphics/compute-dispatch-threads.test.mjs'];
const testSources = [];
for (const file of testFiles) {
    const text = readFileSync(resolve(root, file), 'utf8');
    for (const m of text.matchAll(/`([^`]*)`/g)) {
        const s = m[1];
        if (!s.includes('${') && /var|uniform|varying|attribute|fn |@workgroup_size|output\./.test(s)) testSources.push(s);
    }
}
// the test helpers' templates, instantiated
const helperSource = (decl, vertex, ref) => `
    ${decl.join('\n')}
    uniform uMeshValue: f32;
    @${vertex ? 'vertex' : 'fragment'}
    fn ${vertex ? 'vertexMain(input: VertexInput) -> VertexOutput' : 'fragmentMain(input: FragmentInput) -> FragmentOutput'} {
        var output: ${vertex ? 'VertexOutput' : 'FragmentOutput'};
        output.${vertex ? 'position' : 'color'} = vec4f(${ref});
        return output;
    }
`;
const helperDeclarations = [[], ['uniform material_diffuse: vec3f;'], ['var uSceneDepthMap: texture_2d<uff>;', 'var uSceneDepthMapSampler: sampler;'],
    ['var uSceneColorMap: texture_2d<f32>;', 'var uSceneColorMapSampler: sampler;', 'var diffuseMap: texture_2d<f32>;', 'var diffuseMapSampler: sampler;'],
    ['uniform uScreenSize: vec4f;'], ['var shadowMap: texture_depth_2d;', 'var shadowMapSampler: sampler_comparison;']];
const helperPlans = [
    { view: viewPool, material: materialPool, viewTextures: ['uSceneDepthMap', 'uSceneColorMap'], supplied: null, attributes: { vertex_position: 'POSITION' }, elements: null },
    { view: viewPool, material: null, viewTextures: null, supplied: [{ name: 'diffuseMap', dimension: '2d', sampleType: C.SAMPLETYPE_FLOAT, hasSampler: true, samplerName: 'diffuseMapSampler' }], attributes: { vertex_position: 'POSITION' }, elements: null },
    { view: null, material: null, viewTextures: null, supplied: null, attributes: { vertex_position: 'POSITION' }, elements: null }
];

// ---- scenarios ---------------------------------------------------------------------------------------------------

let entries = 0;
const check = (what, a, b) => { entries++; compare(what, a, b); };

for (const s of testSources) {
    check('test source extract', extractCase(U, s), extractCase(L, s));
    check('test source compute', computeCase(U, s, 1), computeCase(L, s, 1));
    check('test source compute group 0', computeCase(U, s, 0), computeCase(L, s, 0));
    for (const entry of ['main', 'cs_main', 'computeMain']) check('test source workgroup', workgroupCase(U, s, entry), workgroupCase(L, s, entry));
    for (const plan of helperPlans) check('test source run', runCase(U, s, s, plan, 1), runCase(L, s, s, plan, 1));
}
for (const decl of helperDeclarations) {
    for (const plan of helperPlans) {
        for (const ref of ['uniform.uMeshValue', 'uniform.material_diffuse, uniform.uMeshValue', 'uniform.uScreenSize.x']) {
            const vs = helperSource(decl, true, ref);
            const fs = helperSource(decl, false, ref);
            check('test helper run', runCase(U, vs, fs, plan, 2), runCase(L, vs, fs, plan, 2));
        }
    }
}

for (let seed = 1; seed <= 2500; seed++) {
    const g = generator(rng(seed));
    const { vshader, fshader } = g.shaderPair();
    const plan = g.optionsPlan();
    check(`run seed ${seed}`, runCase(U, vshader, fshader, plan, seed), runCase(L, vshader, fshader, plan, seed));
    if (seed <= 600) check(`extract seed ${seed}`, extractCase(U, vshader), extractCase(L, vshader));
}

for (let seed = 1; seed <= 1500; seed++) {
    const g = generator(rng(seed * 7919));
    const { src, entry } = g.computeShader();
    const group = g.pick(0, 1, 2, 3);
    check(`compute seed ${seed}`, computeCase(U, src, group), computeCase(L, src, group));
    check(`workgroup seed ${seed}`, workgroupCase(U, src, entry), workgroupCase(L, src, entry));
}

for (let seed = 1; seed <= 4000; seed++) {
    const g = generator(rng(seed * 104729));
    const src = g.soup();
    check(`soup extract ${seed}`, extractCase(U, src), extractCase(L, src));
    if (seed <= 1500) {
        const fs = g.soup();
        const plan = g.optionsPlan();
        check(`soup run ${seed}`, runCase(U, src, fs, plan, seed), runCase(L, src, fs, plan, seed));
        check(`soup workgroup ${seed}`, workgroupCase(U, `@workgroup_size(${src}) fn main(`, 'main'), workgroupCase(L, `@workgroup_size(${src}) fn main(`, 'main'));
        check(`soup compute ${seed}`, computeCase(U, src, 1), computeCase(L, src, 1));
    }
}

// processVaryings and generateFragmentOutputStruct called directly, as the upstream tests do
const varyingsCase = (P, vertexLines, fragmentLines, device, source, inputName) => {
    const log = [];
    return guarded(log, () => {
        const map = new Map();
        log.push(P.processVaryings(vertexLines, map, true, device), map);
        log.push(P.processVaryings(fragmentLines, map, false, device, source, inputName), map);
    });
};
const outputCase = (P, src, targets, dual) => {
    const log = [];
    return guarded(log, () => log.push(P.generateFragmentOutputStruct(src, targets, dual)));
};
for (let seed = 1; seed <= 1000; seed++) {
    const r = rng(seed * 31);
    const g = generator(r);
    const vertexLines = [];
    for (let i = Math.floor(r() * 5); i > 0; i--) vertexLines.push(`${g.pickOf(interpolations)}${g.pickOf(varyingNames)}: ${g.pickOf(varyingTypes)}`);
    const fragmentLines = vertexLines.filter(() => g.chance(0.7));
    if (g.chance(0.2)) fragmentLines.push('vMissing: vec4f');
    const source = g.pick('let coverage = input.sampleMask;', 'let x = pcPosition.xy;', 'let f = input.frontFacing; let q = pcPrimitiveIndex;', '', g.soup());
    const device = makeDevice(r);
    const inputName = g.pick('input', 'fin', '', 'in.put', undefined);
    check(`varyings seed ${seed}`, varyingsCase(U, vertexLines, fragmentLines, device, source, inputName), varyingsCase(L, vertexLines, fragmentLines, device, source, inputName));
    const src = g.chance(0.5) ? g.shaderPair().fshader : g.soup();
    const targets = g.pick(1, 4, 8, 0, undefined, '3');
    const dual = g.pick(undefined, true, false);
    check(`fragment output seed ${seed}`, outputCase(U, src, targets, dual), outputCase(L, src, targets, dual));
}

// ---- mutation check ----------------------------------------------------------------------------------------------

const perturbations = [];
const perturbed = (what, a, b) => { perturbations.push(what); compare(`perturbed ${what}`, a, b, { expectDiff: true }); };
{
    const g = generator(rng(5));
    const { vshader, fshader } = g.shaderPair();
    const plan = g.optionsPlan();
    const vs = helperSource(helperDeclarations[1], true, 'uniform.material_diffuse, uniform.uMeshValue');
    const fs = helperSource(helperDeclarations[3], false, 'uniform.uMeshValue');
    perturbed('run', runCase(U, vs, fs, helperPlans[0], 5), runCase(L, vs.replace('uMeshValue: f32', 'uMeshValue: f16'), fs, helperPlans[0], 5));
    perturbed('run options', runCase(U, vs, fs, helperPlans[0], 5), runCase(L, vs, fs, helperPlans[1], 5));
    perturbed('extract', extractCase(U, vshader), extractCase(L, vshader.replace(/;/, ';;\nvar t: texture_2d<f32>;')));
    const { src } = g.computeShader();
    perturbed('compute', computeCase(U, `${src}\nvar<storage, read> extra: array<f32>;`, 1), computeCase(L, `${src}\nvar<storage, read_write> extra: array<f32>;`, 1));
    perturbed('workgroup', workgroupCase(U, '@compute @workgroup_size(8, 8) fn main() {}', 'main'), workgroupCase(L, '@compute @workgroup_size(8, 4) fn main() {}', 'main'));
    perturbed('varyings', varyingsCase(U, ['vUv0: vec2f'], ['vUv0: vec2f'], {}, '', 'input'), varyingsCase(L, ['vUv0: vec2f'], ['vUv0: vec2f'], {}, 'input.frontFacing', 'input'));
    perturbed('fragment output', outputCase(U, 'output.color1 = x;', 4), outputCase(L, 'output.color1 = x;', 1));
}

if (failures) {
    console.log(`wgsl: ${failures} FAILED`);
    process.exit(1);
}
console.log(`wgsl: upstream and lane agree (${entries} cases, ${total} entries, ${testSources.length} upstream test sources; perturbations caught: ${perturbations.join(', ')})`);
