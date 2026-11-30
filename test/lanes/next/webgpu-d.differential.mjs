// Differential test: the WebGPU backend's render pipeline cache, compute and XR bridge, upstream vs the lane's native
// ports, same inputs.
//
// WebgpuRenderPipeline (random draws over pools of primitives, vertex formats, index formats, shaders, render
// targets, bind group formats, blend states with per-attachment overrides, depth states with biases, stencil states,
// cull modes, front faces and alpha to coverage, so that lookups hit and miss; a crafted FNV-1a hash collision; the
// cache's size, buckets, set and clear; the public getBlend, getDepthStencil, getAlphaToCoverage and
// stripIndexFormat), WebgpuCompute (caller and reflected bind groups with uniform buffers, parameters set, changed,
// deleted and missing, scene map and dispatch hints, direct dispatches and indirect ones from the built-in and a custom
// buffer, a second dispatch in a submit, context loss and restore, destroy) and WebgpuXrBridge (a fake XRGPUBinding
// whose layers, sub-images, view descriptors and depth textures vary per frame, failures in a row with the retries,
// bindings and layers that cannot be made, viewports, framebuffer sizes, camera images, device loss and restore).
// Every module runs against a fake device that logs each call with its arguments; logs, results and console output
// are compared exactly (floats as bits). One perturbed input per module must be reported.
//
// node test/lanes/next/webgpu-d.differential.mjs [--build <build>]   (default test-output/slice-webgpu-d.mjs, from
// node scripts/lanes/next/build-internals.mjs --entry test/lanes/next/slice-webgpu-d.lil --name slice-webgpu-d)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Upstream reads the WebGPU enums from globals; the values are the specification's.
globalThis.GPUShaderStage = { VERTEX: 0x1, FRAGMENT: 0x2, COMPUTE: 0x4 };
globalThis.GPUBufferUsage = {
    MAP_READ: 0x1, MAP_WRITE: 0x2, COPY_SRC: 0x4, COPY_DST: 0x8, INDEX: 0x10, VERTEX: 0x20, UNIFORM: 0x40,
    STORAGE: 0x80, INDIRECT: 0x100, QUERY_RESOLVE: 0x200
};
globalThis.GPUColorWrite = { RED: 0x1, GREEN: 0x2, BLUE: 0x4, ALPHA: 0x8 };

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/slice-webgpu-d.mjs');
const lane = await import(pathToFileURL(build).href);
// --only render|compute|xr runs one module
const oi = argv.indexOf('--only');
const only = oi >= 0 ? argv[oi + 1] : null;
const runs = name => only === null || only === name;

const src = '../../../upstream/engine/src';
const up = `${src}/platform/graphics`;
const upstream = {
    ...(await import(`${up}/webgpu/webgpu-render-pipeline.js`)),
    ...(await import(`${up}/webgpu/webgpu-compute.js`)),
    ...(await import(`${up}/webgpu/webgpu-xr-bridge.js`)),
    ...(await import(`${up}/blend-state.js`)),
    ...(await import(`${up}/depth-state.js`)),
    ...(await import(`${up}/stencil-parameters.js`)),
    ...(await import(`${up}/uniform-buffer-format.js`)),
    ...(await import(`${up}/scope-space.js`)),
    VertexFormat: (await import(`${up}/vertex-format.js`)).VertexFormat,
    Compute: (await import(`${up}/compute.js`)).Compute,
    Vec2: (await import(`${src}/core/math/vec2.js`)).Vec2
};
for (const k of Object.keys(upstream)) if (!(k in lane)) throw new Error(`lane build lacks ${k}`);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const bits = (v) => { f64[0] = v; return `${u32[1].toString(16)}:${u32[0].toString(16)}`; };
// Objects of the module under test (whose field names are the lane's) are logged by their creation tag.
const tags = new WeakMap();
let tagCount = 0;
const tag = (o, name) => { if (!tags.has(o)) tags.set(o, `${name}#${tagCount++}`); return o; };
const enc = (v) => {
    if (typeof v === 'number') return `n${bits(v)}`;
    if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${v.length}]${Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')}`;
    if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`;
    if (v === undefined || v === null || typeof v !== 'object') return `${typeof v}:${String(v)}`;
    if (tags.has(v)) return `<${tags.get(v)}>`;
    if (v.gpuId !== undefined) return `<${v.gpuId}>`;
    return `{${Object.keys(v).map(k => `${k}=${enc(v[k])}`).join(',')}}`;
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
            console.log(`${what}: entry ${i} differs\n  upstream: ${ea.slice(0, 800)}\n  lane:     ${eb.slice(0, 800)}`);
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

// console.error / console.warn / console.log land in the scenario's log, except the reports of upstream's Debug.call
// blocks, which the lane declares `debug` and the build strips (strip_debug).
const debugCallReports = [/which has no value\./, /dispatched more than once in the same frame/, /^BindGroup with index \d+ \[\w+\] is not set\.$/];
const isDebugCallReport = args => args.some(a => typeof a === 'string' && debugCallReports.some(re => re.test(a)));
const consoleNames = ['error', 'warn', 'log'];
const capture = (log) => {
    const saved = consoleNames.map(n => console[n]);
    for (const n of consoleNames) console[n] = (...args) => isDebugCallReport(args) || log.push([`console.${n}`, ...args.map(a => (typeof a === 'object' && a !== null && !tags.has(a) && a.gpuId === undefined ? typeof a : a))]);
    return () => consoleNames.forEach((n, i) => { console[n] = saved[i]; });
};
const run = async (log, fn) => {
    tagCount = 0;
    const restore = capture(log);
    try {
        await fn();
    } catch (e) {
        log.push(['threw', e.constructor.name, e.message]);
    } finally {
        restore();
    }
    return log;
};
const settle = () => new Promise(res => setTimeout(res, 0));

// GPU objects, by id.
function maker() {
    let next = 0;
    const objects = [];
    const make = (kind, props = {}) => {
        const o = { gpuId: `${kind}${next++}`, ...props };
        objects.push(o);
        return o;
    };
    const snapshot = () => objects.map(o => [o.gpuId, o.label]);
    return { make, snapshot };
}

// ---- render pipeline ------------------------------------------------------------------------------------------

// FNV-1a of a pipeline key, as upstream hashes it (unsigned).
const fnv = (words, count) => {
    let hash = 2166136261;
    for (let i = 0; i < count; i++) hash = Math.imul(hash ^ words[i], 16777619);
    return hash >>> 0;
};

// The draw of the collision (without vertex formats, whose rendering hashes are the lane's own ids): two depth states differing only in their biases, whose keys hash the same.
const COLLISION = { shaderId: 11, renderTargetKey: 21, formatKey: 31, cullMode: 1, func: 3 };
const collisionSlopes = (() => {
    const blendKey = new upstream.BlendState().key;
    const key = new Uint32Array(20);
    const keyFloat = new Float32Array(key.buffer);
    const words = (bias, slope) => {
        key.set([4, COLLISION.shaderId, COLLISION.cullMode, COLLISION.func, blendKey, 0, 0,
            COLLISION.renderTargetKey, COLLISION.formatKey, 0, 0, 0, 0, 0, 0, 0, 0, 1, bias]);
        keyFloat[19] = slope;
        return key.slice();
    };
    for (let slope = 0.5; ; slope += 0.25) {
        const a = words(1, slope);
        const b = words(2, 0);
        // the hash after word 18 differs; the slope word of b cancels the difference
        b[19] = (fnv(a, 19) ^ a[19] ^ fnv(b, 19)) >>> 0;
        const slopeB = new Float32Array(b.buffer)[19];
        if (Number.isFinite(slopeB) && fnv(a, 20) === fnv(words(2, slopeB), 20)) return [slope, slopeB];
    }
})();

function renderDevice(log, make, r) {
    return {
        textureFloatBlendable: r() < 0.5,
        wgpu: {
            createRenderPipeline: (desc) => { log.push(['createRenderPipeline', desc]); return make('pipeline'); },
            createPipelineLayout: (desc) => { log.push(['createPipelineLayout', desc]); return make('layout'); },
            pushErrorScope: filter => log.push(['pushErrorScope', filter]),
            popErrorScope: () => { log.push(['popErrorScope']); return Promise.resolve(null); }
        }
    };
}

async function renderPipelineScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { make, snapshot } = maker();
    const device = renderDevice(log, make, r);
    await run(log, async () => {
        const rp = tag(new m.WebgpuRenderPipeline(device), 'renderPipeline');
        log.push(['device', rp.device === device, rp.cache.size]);
        log.push(['strip', [0, 1, 2, 3, 4, 5, 6].map(t => m.WebgpuRenderPipeline.stripIndexFormat(t, 2))]);

        const shaders = [COLLISION.shaderId, 12, 13, 0x7fffffff].map(id => ({
            id,
            definition: { useDualSourceBlending: r() < 0.5 },
            impl: {
                vertexEntryPoint: `vs${id}`,
                fragmentEntryPoint: `fs${id}`,
                getVertexShaderModule: () => make('vertexModule'),
                getFragmentShaderModule: () => make('fragmentModule')
            }
        }));
        const colorFormats = ['rgba8unorm', 'bgra8unorm-srgb', 'rgba16float', 'rgba32float', 'rg8unorm', 'r32float'];
        const depthFormats = ['depth24plus', 'depth24plus-stencil8', 'depth32float'];
        const renderTarget = (key, samples) => ({
            samples,
            depth: r() < 0.7,
            stencil: r() < 0.4,
            impl: {
                key,
                colorAttachments: Array.from({ length: Math.floor(r() * 4) }, () => ({ format: pick(r, colorFormats) })),
                depthAttachment: { format: pick(r, depthFormats) }
            }
        });
        const renderTargets = [renderTarget(COLLISION.renderTargetKey, 1), renderTarget(22, 4), renderTarget(23, 4),
            renderTarget(0xffffffff | 0, 1)];
        renderTargets[0].depth = true;
        renderTargets[1].impl.colorAttachments = [{ format: pick(r, colorFormats) }];
        const formats = [COLLISION.formatKey, 32, 33, 0x80000000 | 0].map(key => ({ key, bindGroupLayout: make('bindGroupLayout') }));
        const semantics = ['POSITION', 'NORMAL', 'TEXCOORD0', 'COLOR', 'ATTR3'];
        const vertexFormat = (count) => {
            const format = new m.VertexFormat({ isWebGPU: false }, semantics.slice(0, count).map(semantic => ({
                semantic, components: 1 + Math.floor(r() * 4), type: pick(r, [1, 3, 6, 6]), normalize: r() < 0.3
            })), r() < 0.5 ? undefined : 64);
            format.instancing = r() < 0.3;
            return format;
        };
        const vertexFormats = [vertexFormat(2), vertexFormat(1), vertexFormat(3)];
        const blendState = () => {
            const b = new m.BlendState(r() < 0.6, Math.floor(r() * 5), Math.floor(r() * 17), Math.floor(r() * 17),
                Math.floor(r() * 5), Math.floor(r() * 17), Math.floor(r() * 17), r() < 0.8, r() < 0.8, r() < 0.8, r() < 0.8);
            if (r() < 0.3) b.setAttachment(1 + Math.floor(r() * 3), new m.BlendState(true, 1, 6, 8));
            return b;
        };
        const blendStates = [new m.BlendState(), blendState(), blendState(), blendState()];
        const depthState = (func, write, bias, slope) => {
            const d = new m.DepthState(func, write);
            d.depthBias = bias;
            d.depthBiasSlope = slope;
            return d;
        };
        const depthStates = [depthState(COLLISION.func, true, 1, collisionSlopes[0]),
            depthState(1, false, 0, 0), depthState(7, true, 1.7, 0.5), depthState(4, true, -2.3, -1.25),
            depthState(3, true, 1.2, collisionSlopes[0])];
        const stencil = () => new m.StencilParameters({
            func: Math.floor(r() * 8), ref: Math.floor(r() * 256), fail: Math.floor(r() * 8), zfail: Math.floor(r() * 8),
            zpass: Math.floor(r() * 8), readMask: Math.floor(r() * 256), writeMask: Math.floor(r() * 256)
        });
        const stencils = [stencil(), stencil(), stencil()];

        const draw = (i) => {
            const types = [0, 1, 3, 4, 4, 4, 5, 5];
            if (r() < 0.02) types.push(2);
            const formatCount = 1 + Math.floor(r() * 4);
            const call = [
                { type: pick(r, types) },
                r() < 0.15 ? undefined : pick(r, vertexFormats),
                r() < 0.7 ? undefined : pick(r, vertexFormats),
                pick(r, [undefined, 0, 1, 2]),
                pick(r, shaders),
                pick(r, renderTargets),
                formats.slice(0, formatCount),
                pick(r, blendStates),
                pick(r, depthStates),
                Math.floor(r() * 3),
                r() < 0.3,
                pick(r, stencils),
                pick(r, stencils),
                Math.floor(r() * 2),
                r() < 0.4
            ];
            if (perturb && i === 7) call[9] = (call[9] + 1) % 3;
            return call;
        };
        // a small pool of draws, repeated, so that lookups hit
        const draws = Array.from({ length: 24 }, (_, i) => draw(i));
        for (let i = 0; i < 90; i++) {
            const call = draws[Math.floor(r() * (i < 24 ? i + 1 : draws.length))];
            log.push(['get', rp.get(...call)]);
            log.push(['cache', rp.cache.size, [...rp.cache.values()].map(b => b.length)]);
        }

        // the collision: different keys of one hash share a bucket, and each finds its own pipeline
        const collide = slope => [{ type: 4 }, undefined, undefined, undefined, shaders[0], renderTargets[0],
            [formats[0]], blendStates[0], depthState(COLLISION.func, true, slope === collisionSlopes[0] ? 1 : 2, slope),
            COLLISION.cullMode, false, stencils[0], stencils[0], 0, false];
        const first = rp.get(...collide(collisionSlopes[0]));
        const second = rp.get(...collide(collisionSlopes[1]));
        log.push(['collision', first, second, first !== second, rp.get(...collide(collisionSlopes[0])) === first,
            rp.get(...collide(collisionSlopes[1])) === second, rp.cache.size,
            [...rp.cache.values()].map(b => b.length)]);

        // the public parts of a pipeline descriptor
        for (const b of blendStates) log.push(['getBlend', rp.getBlend(b)]);
        for (const rt of renderTargets) {
            for (const d of depthStates) {
                for (const topology of ['triangle-list', 'line-list', 'triangle-strip', 'point-list']) {
                    log.push(['getDepthStencil', topology, rp.getDepthStencil(d, rt, r() < 0.5, stencils[0], stencils[1], topology)]);
                }
            }
            log.push(['getAlphaToCoverage', rp.getAlphaToCoverage(true, rt), rp.getAlphaToCoverage(false, rt)]);
        }

        // the device reads the size and buckets, sets and clears the cache
        rp.cache.set(12345, ['stored']);
        log.push(['set', rp.cache.size, [...rp.cache.values()].map(b => b.length)]);
        rp.cache.clear();
        log.push(['clear', rp.cache.size, [...rp.cache.values()].length]);
        const again = rp.get(...draws[0]);
        log.push(['after clear', again, rp.get(...draws[0]) === again, rp.cache.size]);
    });
    await settle();
    log.push(snapshot());
    return log;
}

// ---- compute --------------------------------------------------------------------------------------------------

function computeDevice(m, log, make, r) {
    const device = {
        supportsCompute: true,
        renderVersion: 1,
        submitVersion: 1,
        buffers: new Set(),
        _computes: new Set(),
        _vram: { ub: 0 },
        scope: new m.ScopeSpace('device'),
        builtInTextures: { white: make('white'), black: make('black') },
        indirectDispatchBuffer: { impl: { buffer: make('indirectDispatchBuffer') } },
        computePipeline: {
            get: (shader, formats) => {
                log.push(['computePipeline.get', shader.name, formats.length, formats.map(f => f.label)]);
                return make('computePipeline');
            }
        },
        passEncoder: {
            setPipeline: p => log.push(['setPipeline', p]),
            dispatchWorkgroups: (...a) => log.push(['dispatchWorkgroups', ...a]),
            dispatchWorkgroupsIndirect: (...a) => log.push(['dispatchWorkgroupsIndirect', ...a])
        },
        setBindGroup: (index, bindGroup) => log.push(['setBindGroup', index, bindGroup]),
        pushMarker: name => log.push(['pushMarker', name]),
        popMarker: () => log.push(['popMarker']),
        createComputeImpl: compute => tag(new m.WebgpuCompute(compute), 'compute'),
        createBindGroupImpl: bindGroup => {
            tag(bindGroup, 'bindGroup');
            return {
                update: bg => log.push(['bindGroup.update', bg, bg.textures, bg.storageTextures, bg.storageBuffers,
                    bg.uniformBuffers, bg.uniformBufferOffsets]),
                destroy: () => log.push(['bindGroup.destroy'])
            };
        },
        createUniformBufferImpl: uniformBuffer => {
            tag(uniformBuffer, 'uniformBuffer');
            return {
                unlock: ub => log.push(['uniformBuffer.unlock', ub, new Uint8Array(ub.storageInt32.buffer).slice()]),
                destroy: () => log.push(['uniformBuffer.destroy']),
                loseContext: () => log.push(['uniformBuffer.loseContext'])
            };
        }
    };
    return device;
}

// A bind group format of named slots.
function bindGroupFormat(label, uniformBuffers, textures, storageTextures, storageBuffers) {
    const map = names => new Map(names.map((name, i) => [name, i]));
    return {
        label,
        uniformBufferFormats: uniformBuffers.map(name => ({ name })),
        bufferFormatsMap: map(uniformBuffers),
        textureFormats: textures.map(([name, substituteTexture]) => ({ name, substituteTexture })),
        textureFormatsMap: map(textures.map(t => t[0])),
        storageTextureFormats: storageTextures.map(name => ({ name })),
        storageTextureFormatsMap: map(storageTextures),
        storageBufferFormats: storageBuffers.map(name => ({ name })),
        storageBufferFormatsMap: map(storageBuffers)
    };
}

async function computeScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { make, snapshot } = maker();
    const device = computeDevice(m, log, make, r);
    await run(log, async () => {
        const uniforms = () => [
            new m.UniformFormat('uTime', 2),
            new m.UniformFormat('uColor', 5),
            new m.UniformFormat('uCount', 1),
            new m.UniformFormat('computeDispatchSize', 1)
        ].slice(0, 1 + Math.floor(r() * 4));
        const hasCaller = r() < 0.7;
        const callerFormat = hasCaller ? bindGroupFormat('caller', ['ub_a', 'ub_b'].slice(0, 1 + Math.floor(r() * 2)),
            [['tex0', 'white'], ['uSceneDepthMap', 'black']].slice(0, Math.floor(r() * 3)),
            ['outTex', 'computeSceneColorMap'].slice(0, Math.floor(r() * 3)),
            ['data', 'computeSceneDepthBuffer'].slice(0, Math.floor(r() * 3))) : undefined;
        const callerBuffers = hasCaller ? Object.fromEntries(callerFormat.uniformBufferFormats.map(f =>
            [f.name, new m.UniformBufferFormat(device, uniforms())])) : undefined;
        const hasReflected = !hasCaller || r() < 0.6;
        const reflectedFormat = hasReflected ? bindGroupFormat('reflected', r() < 0.7 ? ['ub_compute'] : [],
            [['refTex', 'black']].slice(0, Math.floor(r() * 2)), [], ['particles'].slice(0, Math.floor(r() * 2))) : undefined;
        const reflectedBuffer = reflectedFormat?.uniformBufferFormats.length ?
            new m.UniformBufferFormat(device, uniforms()) : undefined;
        const shader = {
            name: `shader${seed}`,
            impl: {
                computeBindGroupFormat: callerFormat,
                computeUniformBufferFormats: callerBuffers,
                computeReflectedBindGroupFormat: reflectedFormat,
                computeReflectedUniformBufferFormat: reflectedBuffer,
                computeReflectedGroupIndex: hasCaller ? 1 : 0
            }
        };

        const compute = new m.Compute(device, shader, `compute${seed}`);
        const impl = compute.impl;
        log.push(['created', impl, device._computes.size, device._computes.has(impl), device._vram.ub, device.buffers.size]);

        const texture = () => make('texture', { renderVersionDirty: Math.floor(r() * 4), impl: make('textureImpl') });
        const values = {
            uTime: () => r() * 100 - 50,
            uColor: () => new Float32Array([r(), r(), r(), r()]),
            uCount: () => Math.floor(r() * 1000) - 500,
            computeDispatchSize: () => Math.floor(r() * 64),
            tex0: texture,
            refTex: texture,
            outTex: texture,
            data: () => make('storageBuffer'),
            particles: () => make('storageBuffer')
        };
        const names = Object.keys(values);
        const customIndirect = { id: 77, name: 'customIndirect', bufferUsage: r() < 0.5 ? 0x100 : 0x80, impl: { buffer: make('customIndirectBuffer') } };

        for (let frame = 0; frame < 30; frame++) {
            const changes = Math.floor(r() * 4);
            for (let c = 0; c < changes; c++) {
                const name = pick(r, names);
                if (r() < 0.15) {
                    compute.deleteParameter(name);
                } else {
                    compute.setParameter(name, perturb && frame === 3 && c === 0 ? values.uCount() + 0.5 : values[name]());
                }
            }
            if (r() < 0.7) device.renderVersion++;
            if (r() < 0.8) device.submitVersion++;

            const mode = r();
            if (mode < 0.2) {
                compute.setupIndirectDispatch(Math.floor(r() * 8));
                if (r() < 0.2) device.renderVersion++;
            } else if (mode < 0.35) {
                compute.setupIndirectDispatch(Math.floor(r() * 8), customIndirect);
            } else {
                compute.setupDispatch(1 + Math.floor(r() * 64), 1 + Math.floor(r() * 4), r() < 0.5 ? undefined : 2);
            }
            impl.updateBindGroup();
            impl.dispatch(compute.countX, compute.countY, compute.countZ);

            if (r() < 0.08) {
                impl.loseContext();
                log.push(['lost', impl.pipeline]);
                impl.restoreContext();
                log.push(['restored', impl.pipeline]);
            }
        }
        impl.destroy();
        log.push(['destroyed', device._computes.size, impl.pipeline, impl.uniformBuffers.length, impl.bindGroups.length,
            device._vram.ub, device.buffers.size]);
    });
    await settle();
    log.push(snapshot());
    return log;
}

// ---- XR bridge ------------------------------------------------------------------------------------------------

async function xrScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { make, snapshot } = maker();
    await run(log, async () => {
        const encoder = {
            gpuId: 'encoder',
            beginRenderPass: (desc) => {
                log.push(['beginRenderPass', desc]);
                return make('pass', { end: () => log.push(['pass.end']) });
            },
            copyTextureToTexture: (...a) => log.push(['copyTextureToTexture', ...a])
        };
        const device = {
            wgpu: make('wgpu'),
            xrSubImages: [],
            xrColorTexture: null,
            xrColorTextureViewFormat: null,
            _clearXrState() {
                log.push(['_clearXrState']);
                this.xrSubImages.length = 0;
                this.xrColorTexture = null;
                this.xrColorTextureViewFormat = null;
            },
            setXrBackBufferFormat: format => log.push(['setXrBackBufferFormat', format]),
            getCommandEncoder: () => encoder
        };

        // the binding breaks for runs of frames, during which every sub-image fails to acquire
        let broken = 0;
        let ctorFails = false;
        class FakeBinding {
            constructor(session, wgpu) {
                log.push(['new XRGPUBinding', session.gpuId, wgpu]);
                if (ctorFails) throw new Error('no binding');
                this.gpuId = make('binding').gpuId;
                if (r() < 0.6) this.getCameraImage = cam => (r() < 0.8 ? make('cameraImage', { cam: cam.gpuId }) : null);
            }

            getPreferredColorFormat() { return pick(r, ['bgra8unorm', 'rgba8unorm']); }

            createProjectionLayer(options) {
                log.push(['createProjectionLayer', options]);
                if (options.textureType === 'texture-array' && r() < 0.3) throw new Error('no arrays');
                if (r() < 0.05) throw new Error('no layer');
                const props = {};
                if (r() < 0.6) {
                    props.textureWidth = pick(r, [0, 1832, 2048]);
                    props.textureHeight = pick(r, [0, 1920, 2048]);
                } else if (r() < 0.5) {
                    props.width = 1024;
                    props.height = pick(r, [0, 1024]);
                }
                if (r() < 0.5) props.fixedFoveation = r() < 0.2 ? null : r();
                if (r() < 0.7) props.destroy = function() { log.push(['layer.destroy', this.gpuId]); };
                return make('layer', props);
            }

            getViewSubImage(layer, view) {
                if (broken > 0 || r() < 0.04) throw new Error(`lost ${view.eye}`);
                if (r() < 0.05) return null;
                const colorTexture = r() < 0.05 ? null : make('color', {
                    format: pick(r, ['bgra8unorm', 'rgba8unorm']), width: pick(r, [1832, 2048]), height: 1920
                });
                const sub = make('sub', {
                    colorTexture,
                    viewport: r() < 0.1 ? null : { x: view.eye * 100, y: 0, width: 100, height: 200 }
                });
                if (r() < 0.6) {
                    const f = r();
                    sub.getViewDescriptor = () => {
                        if (f < 0.1) throw new Error('no descriptor');
                        if (f < 0.2) return null;
                        const desc = { dimension: '2d-array', arrayLayerCount: 1 };
                        if (f < 0.7) desc.baseArrayLayer = view.eye;
                        if (f < 0.5) desc.format = 'bgra8unorm-srgb';
                        return desc;
                    };
                }
                if (r() < 0.4) {
                    sub.depthStencilTexture = make('depth', {
                        format: pick(r, ['depth24plus', 'depth24plus-stencil8']),
                        createView: desc => { log.push(['createView', desc]); return make('depthView'); }
                    });
                }
                return sub;
            }
        }

        const session = make('session', {
            renderState: { depthNear: 0.1, depthFar: 1000 },
            updateRenderState: state => log.push(['updateRenderState', state])
        });
        const bridge = {
            device,
            _session: session,
            _framebufferScaleFactor: 0.75,
            eventHandler: { fire: (name, e) => log.push(['fire', name, e.message]) },
            _onBindingError(e) { log.push(['onBindingError', this === bridge, e.message]); },
            attachPresentation(s, options) {
                log.push(['bridge.attachPresentation', s.gpuId, options, options.onBindingError === bridge._onBindingError]);
                if (r() < 0.04) throw new Error('attach failed');
                impl.attachPresentation(s, options);
            }
        };
        const impl = tag(new m.WebgpuXrBridge(bridge), 'xrBridge');
        const state = () => log.push(['state', impl.presentationLayer, impl.graphicsBinding, impl._acquireFailures,
            device.xrSubImages.length, device.xrColorTexture, device.xrColorTextureViewFormat]);

        // without XRGPUBinding
        delete globalThis.XRGPUBinding;
        impl.attachPresentation(session, { framebufferScaleFactor: 1 });
        state();
        globalThis.XRGPUBinding = FakeBinding;
        ctorFails = true;
        impl.attachPresentation(session, { framebufferScaleFactor: 1 });
        ctorFails = false;
        impl.attachPresentation(session, { framebufferScaleFactor: 0.5, depthNear: 0.2, depthFar: 50 });
        state();

        const referenceSpace = make('referenceSpace');
        const views = [make('view', { eye: 0 }), make('view', { eye: 1 })];
        const size = new m.Vec2();
        for (let frame = 0; frame < 220; frame++) {
            if (broken > 0) broken--;
            else if (r() < 0.04) broken = pick(r, [1, 2, 3, 63, 125]);
            ctorFails = r() < 0.03;

            const poseKind = r();
            const pose = poseKind < 0.05 ? null : poseKind < 0.1 ? { views: [] } : { views: poseKind < 0.3 ? views.slice(0, 1) : views };
            const frameObject = { getViewerPose: space => { log.push(['getViewerPose', space]); return pose; } };
            const space = (r() < 0.03) !== (perturb === true && frame === 6) ? null : referenceSpace;
            impl.beginFrame(frameObject, space);
            state();
            log.push(['subImages', device.xrSubImages.map(s => [s.colorTexture, s.viewDescriptor, s.viewport, s.viewFormat])]);

            impl.getFramebufferSize(frameObject, size);
            log.push(['framebufferSize', size.x, size.y]);
            if (r() < 0.3) log.push(['viewport', impl.getViewport(frameObject, pick(r, views))]);
            if (r() < 0.2) {
                const target = r() < 0.2 ? {} : { impl: r() < 0.2 ? {} : { gpuTexture: make('cameraTexture') } };
                impl.syncCameraColorTexture(make('camera', { width: 640, height: 480 }), target);
            }
            if (r() < 0.1) impl.syncCameraDepthTexture(r() < 0.5 ? { texture: make('depthInfo') } : null, null, 0);
            impl.endFrame();

            const event = r();
            if (event < 0.02) {
                impl.onGraphicsDeviceLost();
                state();
                impl.onGraphicsDeviceRestored();
                await settle();
                state();
            } else if (event < 0.03) {
                impl.releasePresentation();
            } else if (event < 0.035) {
                bridge._session = null;
                impl.onGraphicsDeviceLost();
                impl.onGraphicsDeviceRestored();
                bridge._session = session;
            }
        }

        // the session ends while a restore is pending
        impl.onGraphicsDeviceRestored();
        bridge._session = null;
        await settle();
        bridge._session = session;
        impl.destroy(device);
        state();
        impl.getFramebufferSize(null, size);
        log.push(['framebufferSize', size.x, size.y, impl.getViewport(null, views[0])]);
        impl.endFrame();
    });
    await settle();
    log.push(snapshot());
    return log;
}

const scenarios = [['render', 'render pipeline', renderPipelineScenario, 60], ['compute', 'compute', computeScenario, 80],
    ['xr', 'xr bridge', xrScenario, 60]].filter(([name]) => runs(name));
for (const [, what, scenario, seeds] of scenarios) {
    for (let s = 1; s <= seeds; s++) compare(`${what} seed ${s}`, await scenario(upstream, s), await scenario(lane, s));
}

// the collision must be one: two pipelines in one bucket
const collision = runs('render') ? (await renderPipelineScenario(upstream, 1)).find(e => e[0] === 'collision') : [];
if (!runs('render')) {
    // not run
} else if (!collision || !collision[3] || !collision[4] || !collision[5]) {
    failures++;
    console.log('render pipeline: the crafted collision does not give two pipelines');
} else if (!collision[7].includes(2)) {
    failures++;
    console.log('render pipeline: the crafted keys do not share a bucket');
}

// ---- mutation check -------------------------------------------------------------------------------------------

for (const [, what, scenario] of scenarios) {
    compare(`perturbed ${what}`, await scenario(upstream, 5), await scenario(lane, 5, true), { expectDiff: true });
}

if (failures) {
    console.log(`webgpu d: ${failures} FAILED`);
    process.exit(1);
}
console.log(`webgpu d: upstream and lane agree (${total} entries)`);
