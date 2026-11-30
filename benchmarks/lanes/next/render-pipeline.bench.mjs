// WebgpuRenderPipeline#get, upstream vs lane: lookups that hit the cache (the per-draw path) and lookups that miss it
// (each making a pipeline layout, a vertex buffer layout and a pipeline descriptor). Same inputs, both warmed; median
// milliseconds over alternating runs. Upstream's Debug checks and WebgpuDebug error scopes are made no-ops, as
// in its release build; the lane's are switched off with WebgpuDebug.skipValidation.
//
// node benchmarks/lanes/next/render-pipeline.bench.mjs [test-output/slice-webgpu-d-prod.mjs]
// (node scripts/lanes/next/build-internals.mjs --release --entry test/lanes/next/slice-webgpu-d.lil --name slice-webgpu-d-prod)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.GPUColorWrite = { RED: 0x1, GREEN: 0x2, BLUE: 0x4, ALPHA: 0x8 };

const { Debug } = await import('../../../upstream/engine/src/core/debug.js');
Debug.call = () => {};
Debug.assert = () => {};
Debug.trace = () => {};
const { WebgpuDebug } = await import('../../../upstream/engine/src/platform/graphics/webgpu/webgpu-debug.js');
WebgpuDebug.validate = () => {};
WebgpuDebug.end = () => {};

const up = '../../../upstream/engine/src/platform/graphics';
const upstream = {
    ...(await import(`${up}/webgpu/webgpu-render-pipeline.js`)),
    ...(await import(`${up}/blend-state.js`)),
    ...(await import(`${up}/depth-state.js`)),
    ...(await import(`${up}/stencil-parameters.js`)),
    VertexFormat: (await import(`${up}/vertex-format.js`)).VertexFormat
};
const lane = await import(pathToFileURL(resolve(process.argv[2] ?? 'test-output/slice-webgpu-d-prod.mjs')).href);
lane.WebgpuDebug.skipValidation = true;

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

const device = {
    textureFloatBlendable: true,
    wgpu: {
        createRenderPipeline: () => ({}),
        createPipelineLayout: () => ({})
    }
};

// `count` distinct draws of a scene: a few shaders, targets, formats and states.
function draws(m, count, seed) {
    const r = rng(seed);
    const pick = list => list[Math.floor(r() * list.length)];
    const module = {};
    const shaders = Array.from({ length: count }, (_, id) => ({
        id,
        impl: {
            vertexEntryPoint: 'vs', fragmentEntryPoint: 'fs',
            getVertexShaderModule: () => module, getFragmentShaderModule: () => module
        }
    }));
    const renderTargets = Array.from({ length: 4 }, (_, key) => ({
        samples: key & 1 ? 4 : 1, depth: true, stencil: key > 1,
        impl: { key, colorAttachments: [{ format: 'rgba8unorm' }], depthAttachment: { format: 'depth24plus-stencil8' } }
    }));
    const vertexFormats = [1, 2, 3, 4].map(components => new m.VertexFormat({ isWebGPU: false }, [
        { semantic: 'POSITION', components: 3, type: 6 }, { semantic: 'TEXCOORD0', components, type: 6 }
    ]));
    const formats = Array.from({ length: 4 }, (_, key) => ({ key: key + 1, bindGroupLayout: {} }));
    const blends = [new m.BlendState(), new m.BlendState(true, 0, 6, 8)];
    const depths = [new m.DepthState(), new m.DepthState(3, false)];
    const stencil = new m.StencilParameters();
    return shaders.map(shader => [
        { type: 4 }, pick(vertexFormats), undefined, 1, shader, pick(renderTargets), formats, pick(blends), pick(depths),
        1, r() < 0.2, stencil, stencil, 0, false
    ]);
}

function hits(m) {
    const pipelines = new m.WebgpuRenderPipeline(device);
    const list = draws(m, 64, 1);
    for (const draw of list) pipelines.get(...draw);
    return () => {
        let found = 0;
        for (let i = 0; i < 100000; i++) if (pipelines.get(...list[i & 63])) found++;
        return found;
    };
}

function misses(m) {
    const list = draws(m, 2000, 2);
    return () => {
        const pipelines = new m.WebgpuRenderPipeline(device);
        for (const draw of list) pipelines.get(...draw);
        return pipelines.cache.size;
    };
}

const median = (xs) => xs.slice().sort((a, b) => a - b)[xs.length >> 1];
function bench(name, make, runs = 30) {
    const fu = make(upstream), fl = make(lane);
    for (let i = 0; i < 5; i++) { fu(); fl(); }
    const tu = [], tl = [];
    for (let i = 0; i < runs; i++) {
        let t = performance.now(); fu(); tu.push(performance.now() - t);
        t = performance.now(); fl(); tl.push(performance.now() - t);
    }
    const mu = median(tu), ml = median(tl);
    console.log(`${name.padEnd(28)} upstream ${mu.toFixed(3)} ms   lane ${ml.toFixed(3)} ms   lane/upstream ${(ml / mu).toFixed(2)}`);
}

bench('get hit x100k', hits);
bench('get miss x2000', misses);
