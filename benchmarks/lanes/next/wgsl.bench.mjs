// WebgpuShaderProcessorWGSL, upstream vs lane: run over a material-sized vertex/fragment pair (many uniforms read
// through `uniform.`, view and material buffers, textures with samplers, view textures, varyings, attributes and
// built-ins), runCompute over a compute shader with loose uniforms and storage resources, and extract alone. Same
// inputs, both warmed; median milliseconds over alternating runs, each run on a fresh device (the view bind group
// format is cached per device).
//
// node benchmarks/lanes/next/wgsl.bench.mjs [test-output/slice-wgsl.mjs]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.GPUShaderStage = { VERTEX: 0x1, FRAGMENT: 0x2, COMPUTE: 0x4 };

const up = '../../../upstream/engine/src/platform/graphics';
const { WebgpuShaderProcessorWGSL } = await import(`${up}/webgpu/webgpu-shader-processor-wgsl.js`);
const { ShaderProcessorOptions } = await import(`${up}/shader-processor-options.js`);
const { UniformBufferFormat, UniformFormat } = await import(`${up}/uniform-buffer-format.js`);
const { ScopeSpace } = await import(`${up}/scope-space.js`);
const C = await import(`${up}/constants.js`);
const lane = await import(pathToFileURL(resolve(process.argv[2] ?? 'test-output/slice-wgsl.mjs')).href);
const U = WebgpuShaderProcessorWGSL;
const L = lane.WebgpuShaderProcessorWGSL;

const device = () => ({ scope: new ScopeSpace('bench'), createBindGroupFormatImpl: () => ({ destroy() {} }),
    on() {}, supportsPrimitiveIndex: true });

const types = ['f32', 'vec2f', 'vec3f', 'vec4f', 'mat4x4f', 'mat3x3f', 'i32', 'u32', 'vec4<f32>'];
const meshUniforms = Array.from({ length: 40 }, (_, i) => [`uParam${i}`, types[i % types.length]]);
const viewUniforms = [['matrix_viewProjection', C.UNIFORMTYPE_MAT4], ['view_position', C.UNIFORMTYPE_VEC3],
    ['camera_params', C.UNIFORMTYPE_VEC4], ['screen_size', C.UNIFORMTYPE_VEC4]];
const materialUniforms = Array.from({ length: 16 }, (_, i) => [`material_value${i}`, C.UNIFORMTYPE_VEC4]);
const textures = Array.from({ length: 10 }, (_, i) => `texture${i}`);

const declarations = [
    ...meshUniforms.map(([n, t]) => `uniform ${n}: ${t};`),
    'uniform uWeights: array<f32, 8>;',
    ...viewUniforms.map(([n]) => `uniform ${n}: ${n === 'view_position' ? 'vec3f' : n === 'matrix_viewProjection' ? 'mat4x4f' : 'vec4f'};`),
    ...materialUniforms.map(([n]) => `uniform ${n}: vec4f;`),
    ...textures.flatMap(t => [`var ${t}: texture_2d<f32>;`, `var ${t}Sampler: sampler;`]),
    'var uSceneDepthMap: texture_2d<uff>;', 'var uSceneDepthMapSampler: sampler;',
    'var shadowMap: texture_depth_2d;', 'var shadowMapSampler: sampler_comparison;',
    'var<storage, read> boneData: array<vec4f>;'
].join('\n');
const varyings = Array.from({ length: 10 }, (_, i) => `varying vVary${i}: vec${2 + i % 3}f;`).join('\n');
const reads = (k) => Array.from({ length: k }, (_, i) => `    acc += uniform.${meshUniforms[i % meshUniforms.length][0]}.x * uniform.material_value${i % 16}.y;`).join('\n');

const vshader = `
${declarations}
attribute vertex_position: vec3f;
attribute vertex_normal: vec3f;
attribute vertex_texCoord0: vec2f;
${varyings}
fn helper(x: f32) -> f32 { return x * uniform.uParam0; }
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
    var output: VertexOutput;
    var acc = 0.0;
${reads(120)}
    output.position = uniform.matrix_viewProjection * vec4f(input.vertex_position, 1.0) + f32(pcVertexIndex) * acc;
    output.vVary0 = input.vertex_texCoord0;
    return output;
}
`;
const fshader = `
${declarations}
${varyings}
@fragment
fn fragmentMain(input: FragmentInput) -> FragmentOutput {
    var output: FragmentOutput;
    var acc = 0.0;
${reads(200)}
${textures.map(t => `    acc += textureSample(${t}, ${t}Sampler, input.vVary0).x;`).join('\n')}
    output.color = vec4f(acc) + input.position * f32(pcFrontFacing);
    return output;
}
`;

const computeSource = `
${Array.from({ length: 12 }, (_, i) => `uniform uCompute${i}: ${types[i % 4]};`).join('\n')}
var<storage, read> inputData: array<f32>;
var<storage, read_write> outputData: array<f32>;
var outputTexture: texture_storage_2d<rgba8unorm, write>;
var inputTexture: texture_2d<f32>;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
${Array.from({ length: 80 }, (_, i) => `    outputData[id.x + ${i}u] = inputData[id.x] * uniform.uCompute${i % 12}.x;`).join('\n')}
}
`;

const options = (dev) => {
    const view = new UniformBufferFormat(dev, viewUniforms.map(([n, t]) => new UniformFormat(n, t)));
    const o = new ShaderProcessorOptions(view, undefined, new Set(['uSceneDepthMap']));
    o.uniformFormats[C.BINDGROUP_MATERIAL] = new UniformBufferFormat(dev, materialUniforms.map(([n, t]) => new UniformFormat(n, t)));
    return o;
};

const runShader = (P) => () => {
    const dev = device();
    const definition = { vshader, fshader, processingOptions: options(dev),
        attributes: { vertex_position: 'POSITION', vertex_normal: 'NORMAL', vertex_texCoord0: 'TEXCOORD0' } };
    return P.run(dev, definition, { failed: false, name: 'bench' });
};
const runCompute = (P) => () => P.runCompute(device(), computeSource, {}, { failed: false, name: 'bench' }, 0);
const extract = (P) => () => {
    for (let i = 0; i < 10; i++) P.extract(fshader);
};

// both sides must agree before timing
for (const make of [runShader, runCompute]) {
    const a = make(U)(), b = make(L)();
    const text = r => r.vshader ?? r.cshader;
    if (text(a) !== text(b) || a.fshader !== b.fshader) throw new Error('upstream and lane outputs differ');
}

const median = xs => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
function bench(name, make, runs = 200) {
    const fu = make(U), fl = make(L);
    for (let i = 0; i < 50; i++) { fu(); fl(); }
    const tu = [], tl = [];
    for (let i = 0; i < runs; i++) {
        let t = performance.now(); fu(); tu.push(performance.now() - t);
        t = performance.now(); fl(); tl.push(performance.now() - t);
    }
    const mu = median(tu), ml = median(tl);
    console.log(`${name.padEnd(30)} upstream ${mu.toFixed(3)} ms   lane ${ml.toFixed(3)} ms   lane/upstream ${(ml / mu).toFixed(2)}`);
}

bench('run vertex+fragment', runShader);
bench('runCompute', runCompute);
bench('extract fragment x10', extract);
