// Differential test: the WebGPU backend's buffers, pipelines, bind group, GPU profiler, clear renderer and resolver,
// upstream vs the lane's native ports, same inputs.
//
// WebgpuDynamicBuffer / WebgpuDynamicBuffers (allocations across buffer boundaries, submits, staging buffers mapped
// again or lost, destroy with active and pending buffers), WebgpuBuffer / WebgpuVertexBuffer / WebgpuIndexBuffer / WebgpuUniformBuffer (first and partial uploads of
// ArrayBuffers and offset views of every length, padding, storage usage, destroy, context loss, storage reads and
// writes), WebgpuPipeline and WebgpuComputePipeline (layouts, the pipeline cache over random shader and format keys
// with absent groups), WebgpuBindGroup (sparse uniform buffers, textures and texture views with samplers, storage
// textures and buffers; context loss and destroy), WebgpuGpuProfiler (enable requests, slots, resolves, random
// timestamps, lost mappings), WebgpuClearRenderer (every flag combination, render targets with and without color,
// depth and stencil, default options) and WebgpuResolver (every mode, formats, layers, the caches). Every module runs
// against a fake GPUDevice that logs each call with its arguments; logs, results and console output are compared
// exactly (floats as bits, buffers as bytes). One perturbed input per module must be reported.
//
// node test/lanes/next/webgpu-b.differential.mjs [--build <build>]   (default test-output/slice-webgpu-b.mjs, from
// node scripts/lanes/next/build-internals.mjs --entry test/lanes/next/slice-webgpu-b.lil --name slice-webgpu-b)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Upstream reads the WebGPU enums from globals; the values are the specification's.
globalThis.GPUShaderStage = { VERTEX: 0x1, FRAGMENT: 0x2, COMPUTE: 0x4 };
globalThis.GPUBufferUsage = {
    MAP_READ: 0x1, MAP_WRITE: 0x2, COPY_SRC: 0x4, COPY_DST: 0x8, INDEX: 0x10, VERTEX: 0x20, UNIFORM: 0x40,
    STORAGE: 0x80, INDIRECT: 0x100, QUERY_RESOLVE: 0x200
};
globalThis.GPUMapMode = { READ: 0x1, WRITE: 0x2 };

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/slice-webgpu-b.mjs');
const lane = await import(pathToFileURL(build).href);

const up = '../../../upstream/engine/src/platform/graphics';
const upstream = {
    ...(await import(`${up}/webgpu/webgpu-buffer.js`)),
    ...(await import(`${up}/webgpu/webgpu-vertex-buffer.js`)),
    ...(await import(`${up}/webgpu/webgpu-index-buffer.js`)),
    ...(await import(`${up}/webgpu/webgpu-uniform-buffer.js`)),
    ...(await import(`${up}/webgpu/webgpu-pipeline.js`)),
    ...(await import(`${up}/webgpu/webgpu-compute-pipeline.js`)),
    ...(await import(`${up}/webgpu/webgpu-gpu-profiler.js`)),
    ...(await import(`${up}/webgpu/webgpu-bind-group.js`)),
    ...(await import(`${up}/webgpu/webgpu-clear-renderer.js`)),
    ...(await import(`${up}/webgpu/webgpu-resolver.js`)),
    ...(await import(`${up}/webgpu/webgpu-dynamic-buffer.js`)),
    ...(await import(`${up}/webgpu/webgpu-dynamic-buffers.js`)),
    ...(await import(`${up}/scope-space.js`)),
    DynamicBufferAllocation: (await import(`${up}/dynamic-buffers.js`)).DynamicBufferAllocation,
    ...(await import(`${up}/texture-view.js`)),
    ...(await import(`${up}/stencil-parameters.js`))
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

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const bits = (v) => { f64[0] = v; return `${u32[1].toString(16)}:${u32[0].toString(16)}`; };
// Objects of the module under test (whose field names are the lane's) are logged by their creation tag.
// Never cleared: logs are encoded after both runs, so upstream's objects must keep their tags; numbered per run.
const tags = new WeakMap();
let tagCount = 0;
const tag = (o, name) => { if (!tags.has(o)) tags.set(o, `${name}#${tagCount++}`); return o; };
const enc = (v) => {
    if (typeof v === 'number') return `n${bits(v)}`;
    if (typeof v === 'bigint') return `b${v}`;
    if (v instanceof ArrayBuffer) return `AB[${v.byteLength}]${Buffer.from(v).toString('base64')}`;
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

// console.error / console.warn / console.log land in the scenario's log.
const consoleNames = ['error', 'warn', 'log'];
const capture = (log) => {
    const saved = consoleNames.map(n => console[n]);
    for (const n of consoleNames) console[n] = (...args) => log.push([`console.${n}`, ...args.map(a => (typeof a === 'object' && a !== null && !tags.has(a) && a.gpuId === undefined ? typeof a : a))]);
    return () => consoleNames.forEach((n, i) => { console[n] = saved[i]; });
};
const run = async (log, fn) => {
    tagCount = 0;
    const restore = capture(log);
    try {
        await fn();
    } catch (e) {
        log.push(['threw', e.constructor.name]);
    } finally {
        restore();
    }
    return log;
};
const settle = () => new Promise(res => setTimeout(res, 0));

// A fake WebgpuGraphicsDevice over a fake GPUDevice; every call is logged, GPU objects by id.
function fakeDevice(m, log, r, options = {}) {
    let next = 0;
    const objects = [];
    const make = (kind, props = {}) => {
        const o = { gpuId: `${kind}${next++}`, ...props };
        objects.push(o);
        return o;
    };
    const commandEncoder = {
        gpuId: 'encoder',
        finish: () => { log.push(['finish']); return make('commandBuffer'); },
        resolveQuerySet: (...a) => log.push(['resolveQuerySet', ...a]),
        copyBufferToBuffer: (...a) => log.push(['copyBufferToBuffer', ...a]),
        beginRenderPass: (desc) => {
            log.push(['beginRenderPass', desc]);
            return make('pass', {
                setPipeline: p => log.push(['pass.setPipeline', p]),
                setBindGroup: (...a) => log.push(['pass.setBindGroup', a.length, ...a]),
                draw: (...a) => log.push(['pass.draw', ...a]),
                end: () => log.push(['pass.end'])
            });
        }
    };
    const timestamps = (size) => {
        const words = new Uint32Array(size / 4);
        for (let i = 0; i < words.length; i++) words[i] = r() < 0.9 ? Math.floor(r() * 4) : Math.floor(r() * 4294967296);
        return words.buffer;
    };
    const wgpu = {
        queue: {
            writeBuffer: (buffer, offset, data, dataOffset, size) => {
                // the bytes written, as the call sees them
                const bytes = new Uint8Array(data.buffer ?? data, (data.byteOffset ?? 0) + dataOffset, size);
                log.push(['writeBuffer', buffer, offset, data.constructor.name, dataOffset, size, bytes.slice()]);
            }
        },
        createBuffer: (desc) => {
            log.push(['createBuffer', desc]);
            return make('buffer', {
                size: desc.size,
                getMappedRange: () => timestamps(desc.size),
                unmap: () => log.push(['unmap']),
                destroy: () => log.push(['destroyBuffer'])
            });
        },
        createCommandEncoder: () => { log.push(['createCommandEncoder']); return commandEncoder; },
        createQuerySet: (desc) => { log.push(['createQuerySet', desc]); return make('querySet'); },
        createPipelineLayout: (desc) => { log.push(['createPipelineLayout', desc]); return make('layout'); },
        createComputePipeline: (desc) => { log.push(['createComputePipeline', desc]); return make('compute'); },
        createRenderPipeline: (desc) => {
            log.push(['createRenderPipeline', desc]);
            return make('pipeline', { getBindGroupLayout: (i) => { log.push(['getBindGroupLayout', i]); return make('bgl'); } });
        },
        createBindGroup: (desc) => { log.push(['createBindGroup', desc]); return make('bindGroup'); },
        pushErrorScope: filter => log.push(['pushErrorScope', filter]),
        popErrorScope: () => { log.push(['popErrorScope']); return Promise.resolve(null); }
    };
    const device = {
        wgpu,
        renderVersion: 0,
        supportsTimestampQuery: options.timestamps ?? true,
        textureFloatFilterable: true,
        isWebGL2: false,
        pipeline: make('currentPipeline'),
        emptyBindGroup: make('emptyBindGroup'),
        shaders: [],
        buffers: new Set(),
        _bindGroups: new Set(),
        _vram: { ub: 0 },
        scope: new m.ScopeSpace('device'),
        createBindGroupFormatImpl: () => ({ destroy: () => log.push(['bindGroupFormatImpl.destroy']) }),
        addCommandBuffer: (cb, first) => log.push(['addCommandBuffer', cb, first]),
        dynamicBuffers: {
            alloc: (allocation, size) => {
                log.push(['dynamicBuffers.alloc', size]);
                const storage = new ArrayBuffer(256);
                allocation.storageBuffer = {
                    storageInt32: new Int32Array(storage),
                    storageUint32: new Uint32Array(storage),
                    storageFloat32: new Float32Array(storage)
                };
                allocation.storageOffset = 0;
                allocation.offset = 256 * Math.floor(r() * 8);
                allocation.gpuBuffer = {
                    getBindGroup: () => make('ubBindGroup'),
                    upload: () => log.push(['upload', new Uint8Array(storage, 0, size).slice()])
                };
            }
        },
        createShaderImpl: (shader) => {
            log.push(['createShaderImpl', shader.name, shader.definition.vshader, shader.definition.fshader]);
            return {
                vertexEntryPoint: 'vertexMain',
                fragmentEntryPoint: 'fragmentMain',
                getVertexShaderModule: () => make('vertexModule'),
                getFragmentShaderModule: () => make('fragmentModule'),
                destroy: () => log.push(['shaderImpl.destroy', shader.name])
            };
        },
        onDestroyShader: shader => log.push(['onDestroyShader', shader.name]),
        pushMarker: name => log.push(['pushMarker', name]),
        popMarker: () => log.push(['popMarker']),
        getCommandEncoder: () => commandEncoder,
        mapBufferAsync: (buffer, mode) => {
            log.push(['mapBufferAsync', buffer, mode]);
            return Promise.resolve(r() < 0.85);
        },
        deferDestroy: o => log.push(['deferDestroy', o]),
        readStorageBuffer: (...a) => { log.push(['readStorageBuffer', ...a]); return 'read'; },
        writeStorageBuffer: (...a) => log.push(['writeStorageBuffer', ...a]),
        clearStorageBuffer: (...a) => log.push(['clearStorageBuffer', ...a]),
        setBindGroup: (...a) => log.push(['setBindGroup', a.length, ...a]),
        setShader: shader => log.push(['setShader', shader.name]),
        draw: primitive => log.push(['draw', primitive]),
        setDrawStates: (blend, depth, cull, front, stencilFront, stencilBack) => log.push(['setDrawStates',
            blend && [blend.blend, blend.redWrite, blend.alphaWrite], depth && [depth.func, depth.write], cull, front,
            stencilFront && [stencilFront.func, stencilFront.zpass, stencilFront.ref], stencilFront === stencilBack])
    };
    const snapshot = () => objects.map(o => [o.gpuId, o.label]);
    return { device, make, snapshot };
}

// ---- dynamic buffers ---------------------------------------------------------------------------------------

async function dynamicBuffersScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { device, snapshot } = fakeDevice(m, log, r);
    await run(log, async () => {
        const buffers = tag(new m.WebgpuDynamicBuffers(device, 1024, 256), 'dynamicBuffers');
        const state = () => [buffers.bufferCount, buffers.gpuBuffers?.length, buffers.stagingBuffers?.length,
            buffers.usedBuffers?.length, buffers.pendingStagingBuffers.length, buffers.activeBuffer?.offset,
            buffers.activeBuffer?.size, device._vram.ub];
        for (let frame = 0; frame < 8; frame++) {
            const allocations = 1 + Math.floor(r() * 10);
            for (let i = 0; i < allocations; i++) {
                const allocation = new m.DynamicBufferAllocation();
                const size = 16 * (1 + Math.floor(r() * (perturb && frame === 2 ? 30 : 24)));
                buffers.alloc(allocation, size);
                const storage = allocation.storageBuffer;
                storage.storageInt32[allocation.storageOffset] = Math.floor(r() * 1000);
                log.push(['alloc', size, allocation.offset, allocation.storageOffset, tag(allocation.gpuBuffer, 'gpu').buffer,
                    tag(storage, 'staging').buffer, storage.mappedRange?.byteLength, storage.storageFloat32?.length]);
            }
            buffers.submit();
            log.push(['submitted', ...state()]);
            buffers.onCommandBuffersSubmitted();
            await settle();
            log.push(['recycled', ...state()]);
        }
        if (r() < 0.5) {
            buffers.alloc(new m.DynamicBufferAllocation(), 64);
            buffers.submit();
        }
        if (r() < 0.5) buffers.alloc(new m.DynamicBufferAllocation(), 64);
        buffers.destroy();
        log.push(['destroyed', ...state()]);
    });
    await settle();
    log.push(snapshot());
    return log;
}
for (let s = 1; s <= 100; s++) compare(`dynamic buffers seed ${s}`, await dynamicBuffersScenario(upstream, s), await dynamicBuffersScenario(lane, s));

// ---- buffers ------------------------------------------------------------------------------------------------

// An ArrayBuffer, or a byte view at an offset into a larger one, of random content.
function randomStorage(r, length) {
    const pad = r() < 0.5 ? 0 : 1 + Math.floor(r() * 12);
    const backing = new Uint8Array(length + pad + Math.floor(r() * 8));
    for (let i = 0; i < backing.length; i++) backing[i] = Math.floor(r() * 256);
    if (pad === 0 && r() < 0.7) return backing.buffer.slice(0, length);
    return new Uint8Array(backing.buffer, pad, length);
}

async function bufferScenario(m, seed, perturb) {
    const r = rng(seed);
    const pick = (...vs) => vs[Math.floor(r() * vs.length)];
    const log = [];
    const { device, snapshot } = fakeDevice(m, log, r);
    let perturbed = false;
    await run(log, async () => {
        const items = [];
        for (let step = 0; step < 40; step++) {
            const k = r();
            if (k < 0.25 || items.length === 0) {
                const kind = pick('base', 'vertex', 'index', 'uniform');
                const options = pick(undefined, null, {}, { storage: true }, { storage: 0 }, { storage: 'yes' });
                const length = 1 + Math.floor(r() * 64);
                let impl;
                let owner;
                if (kind === 'base') {
                    impl = new m.WebgpuBuffer(pick(undefined, 0x20, 0x10 | 0x80, 0x40, 0x80, 0));
                    owner = { storage: randomStorage(r, length) };
                } else if (kind === 'vertex') {
                    owner = { device, storage: randomStorage(r, length) };
                    impl = new m.WebgpuVertexBuffer(owner, {}, options);
                } else if (kind === 'index') {
                    owner = { device, storage: randomStorage(r, length), format: pick(1, 2) };
                    impl = new m.WebgpuIndexBuffer(owner, options);
                } else {
                    const words = 1 + Math.floor(r() * 16);
                    const storageInt32 = new Int32Array(words);
                    for (let i = 0; i < words; i++) storageInt32[i] = Math.floor(r() * 4294967296);
                    owner = { device, storageInt32 };
                    impl = new m.WebgpuUniformBuffer(owner);
                }
                tag(impl, kind);
                items.push({ kind, impl, owner });
                log.push(['created', kind, impl.usageFlags, impl.format, impl.buffer, impl.initialized]);
                continue;
            }
            const { kind, impl, owner } = items[Math.floor(r() * items.length)];
            const op = r();
            if (op < 0.5) {
                // the first upload of the run goes out with other content
                if (perturb && !perturbed && owner.storage) { perturbed = true; owner.storage = randomStorage(r, 3); }
                const storage = owner.storage;
                const length = storage ? storage.byteLength : 0;
                const offset = r() < 0.4 ? undefined : 4 * Math.floor(r() * (length / 4));
                const size = r() < 0.4 || offset === undefined ? undefined : Math.floor(r() * (length - offset + 1));
                if (kind === 'base') impl.unlock(device, storage, offset, size);
                else if (kind === 'uniform') impl.unlock(owner);
                else impl.unlock(owner, offset, size);
            } else if (op < 0.6) {
                impl.destroy(device);
            } else if (op < 0.7) {
                impl.loseContext();
            } else if (op < 0.8) {
                log.push(['read', impl.read(device, 4, 8, null, r() < 0.5)]);
            } else if (op < 0.9) {
                impl.write(device, 0, new Float32Array(2), 0, 2);
            } else {
                impl.clear(device, 0, 16);
            }
            log.push(['state', kind, impl.usageFlags, impl.buffer, impl.initialized]);
        }
    });
    await settle();
    log.push(snapshot());
    return log;
}
for (let s = 1; s <= 200; s++) compare(`buffers seed ${s}`, await bufferScenario(upstream, s), await bufferScenario(lane, s));

// ---- pipelines ----------------------------------------------------------------------------------------------

async function pipelineScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { device, make, snapshot } = fakeDevice(m, log, r);
    await run(log, async () => {
        log.push(['keysEqual', m.WebgpuPipeline.keysEqual(new Uint32Array([1, 2, 3]), new Uint32Array([1, 2, 3])),
            m.WebgpuPipeline.keysEqual(new Uint32Array([1, 2, 3]), new Uint32Array([1, 5, 3]))]);
        const base = tag(new m.WebgpuPipeline(device), 'pipeline');
        log.push(['device', base.device === device]);
        const layouts = Array.from({ length: 4 }, () => make('bindGroupLayout'));
        log.push(['layout', base.getPipelineLayout(layouts.slice(0, 1 + Math.floor(r() * 4)).map(l => ({ bindGroupLayout: l })))]);

        const compute = tag(new m.WebgpuComputePipeline(device), 'compute');
        const keys = [0, 1, 2, 7, 0x7fffffff, 0x80000000, 0xffffffff];
        const shaders = keys.map(key => ({
            impl: { computeKey: key, computeEntryPoint: `main${key}`, getComputeShaderModule: () => make('computeModule') }
        }));
        const formats = keys.map(key => ({ impl: { key, bindGroupLayout: make('bindGroupLayout') } }));
        const pickFormat = () => (r() < 0.25 ? undefined : formats[Math.floor(r() * formats.length)]);
        for (let i = 0; i < 40; i++) {
            const shader = shaders[Math.floor(r() * shaders.length)];
            const n = Math.floor(r() * 3);
            const list = [];
            for (let j = 0; j < n; j++) list.push(pickFormat());
            if (perturb && i === 5) list[0] = formats[3];
            log.push(['get', compute.get(shader, list)]);
            log.push(['cache', compute.cache.size, [...compute.cache.values()].map(b => b.length)]);
        }
    });
    await settle();
    log.push(snapshot());
    return log;
}
for (let s = 1; s <= 100; s++) compare(`pipelines seed ${s}`, await pipelineScenario(upstream, s), await pipelineScenario(lane, s));

// ---- bind group ---------------------------------------------------------------------------------------------

async function bindGroupScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { device, make, snapshot } = fakeDevice(m, log, r);
    const texture = (name) => ({
        name,
        format: Math.floor(r() * 20),
        impl: {
            getView: (dev, view) => {
                log.push(['getView', name, dev === device, view === undefined ? 'texture' : [view.baseMipLevel, view.mipLevelCount]]);
                return make('view');
            },
            getSampler: (dev, sampleType) => { log.push(['getSampler', name, sampleType]); return make('sampler', { label: `sampler-${name}` }); }
        }
    });
    await run(log, async () => {
        const groups = [];
        for (let step = 0; step < 20; step++) {
            const k = r();
            if (k < 0.6 || groups.length === 0) {
                const sparse = (n, f) => { const a = []; for (let i = 0; i < n; i++) if (r() < 0.8) a[i] = f(i); return a; };
                const nu = Math.floor(r() * 3);
                const nt = Math.floor(r() * 4);
                const ns = Math.floor(r() * 2);
                const nb = Math.floor(r() * 3);
                let slot = 0;
                const format = {
                    uniformBufferFormats: Array.from({ length: nu }, () => ({ slot: slot++ })),
                    textureFormats: Array.from({ length: nt }, (_, i) => {
                        const f = { slot, name: `tex${i}`, sampleType: Math.floor(r() * 4), hasSampler: r() < 0.6 };
                        slot += f.hasSampler ? 2 : 1;
                        return f;
                    }),
                    storageTextureFormats: Array.from({ length: ns }, (_, i) => ({ slot: slot++, name: `st${i}` })),
                    storageBufferFormats: Array.from({ length: nb }, (_, i) => ({ slot: slot++, name: `sb${i}` })),
                    impl: { bindGroupLayout: make('bindGroupLayout') }
                };
                const owner = {
                    device,
                    format,
                    dirty: false,
                    id: step,
                    name: r() < 0.5 ? `group${step}` : undefined,
                    uniformBuffers: sparse(nu, () => (r() < 0.5 ?
                        { persistent: true, impl: { buffer: make('ub') }, format: { byteSize: 16 * (1 + Math.floor(r() * 8)) } } :
                        { persistent: false, allocation: { gpuBuffer: { buffer: make('dynamicUb') } }, format: { byteSize: 256 } })),
                    textures: sparse(nt, (i) => {
                        const t = texture(`t${step}-${i}`);
                        return r() < 0.4 ? new m.TextureView(t, Math.floor(r() * 3), 1 + Math.floor(r() * 2)) : t;
                    }),
                    storageTextures: sparse(ns, (i) => {
                        const t = texture(`s${step}-${i}`);
                        return r() < 0.4 ? new m.TextureView(t, 0, 1, Math.floor(r() * 4)) : t;
                    }),
                    storageBuffers: sparse(nb, () => ({ impl: { buffer: make('sb'), usageFlags: 0x80 }, id: 1, byteSize: 64 }))
                };
                if (perturb && step === 3) owner.uniformBuffers = [];
                const group = tag(new m.WebgpuBindGroup(owner), 'bindGroup');
                groups.push(group);
                group.update(owner);
                log.push(['updated', group.bindGroup, device._bindGroups.has(group)]);
            } else {
                const group = groups[Math.floor(r() * groups.length)];
                if (k < 0.8) group.loseContext();
                else group.destroy();
                log.push(['state', group.bindGroup, group.owner.dirty, device._bindGroups.has(group)]);
            }
        }
    });
    await settle();
    log.push(snapshot());
    return log;
}
for (let s = 1; s <= 200; s++) compare(`bind group seed ${s}`, await bindGroupScenario(upstream, s), await bindGroupScenario(lane, s));

// ---- GPU profiler -------------------------------------------------------------------------------------------

async function profilerScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { device, snapshot } = fakeDevice(m, log, r, { timestamps: r() < 0.85 });
    await run(log, async () => {
        const profiler = tag(new m.WebgpuGpuProfiler(device), 'profiler');
        log.push(['created', profiler.maxCount, profiler.timestampQueriesSet === null, profiler._enabled]);
        for (let frame = 0; frame < 12; frame++) {
            device.renderVersion = frame;
            if (r() < 0.3) profiler.enabled = r() < 0.8;
            profiler.frameStart();
            const passes = Math.floor(r() * 4);
            for (let i = 0; i < passes; i++) log.push(['slot', profiler.getSlot(`RenderPass${perturb && frame === 4 ? 'X' : ''}${i}`)]);
            profiler.frameEnd();
            profiler.request();
            await settle();
            await settle();
            log.push(['frame', profiler._enabled, profiler.slotCount, profiler.frameTime, profiler.renderVersion,
                [...profiler.passTimings]]);
        }
        if (r() < 0.5) profiler.loseContext();
        profiler.destroy();
        log.push(['destroyed', profiler.timestampQueriesSet]);
    });
    await settle();
    log.push(snapshot());
    return log;
}
for (let s = 1; s <= 100; s++) compare(`gpu profiler seed ${s}`, await profilerScenario(upstream, s), await profilerScenario(lane, s));

// ---- clear renderer -----------------------------------------------------------------------------------------

async function clearScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { device, snapshot } = fakeDevice(m, log, r);
    await run(log, async () => {
        const renderer = tag(new m.WebgpuClearRenderer(device), 'clearRenderer');
        log.push(['created', renderer.shader.name, renderer.colorData, renderer.stencilState.func,
            renderer.stencilState.zpass, renderer.uniformBuffer.format.byteSize]);
        const defaults = { flags: 7, color: [0.1, 0.2, 0.3, 1], depth: 1, stencil: 0 };
        for (let i = 0; i < 30; i++) {
            const target = {
                colorBuffer: r() < 0.5 ? {} : null,
                impl: { assignedColorTexture: r() < 0.3 ? {} : undefined },
                depth: r() < 0.7,
                stencil: r() < 0.5
            };
            const options = r() < 0.2 ? undefined : {
                flags: r() < 0.15 ? undefined : Math.floor(r() * 8),
                color: r() < 0.3 ? undefined : [r(), r(), r(), r()],
                depth: r() < 0.3 ? undefined : r(),
                stencil: r() < 0.3 ? undefined : Math.floor(r() * 256)
            };
            if (perturb && i === 4) target.depth = !target.depth;
            renderer.clear(device, target, options, defaults);
            log.push(['cleared', renderer.colorData, renderer.stencilState.ref]);
        }
        renderer.destroy();
        log.push(['destroyed', renderer.shader, renderer.uniformBuffer]);
    });
    await settle();
    log.push(snapshot());
    return log;
}
for (let s = 1; s <= 100; s++) compare(`clear renderer seed ${s}`, await clearScenario(upstream, s), await clearScenario(lane, s));

// ---- resolver -----------------------------------------------------------------------------------------------

async function resolverScenario(m, seed, perturb) {
    const r = rng(seed);
    const pick = (...vs) => vs[Math.floor(r() * vs.length)];
    const log = [];
    const { device, make, snapshot } = fakeDevice(m, log, r);
    const texture = (sampleCount, layers, format) => make('texture', {
        sampleCount,
        depthOrArrayLayers: layers,
        format,
        createView: (desc) => { log.push(['createView', desc]); return make('textureView'); }
    });
    await run(log, async () => {
        const resolver = tag(new m.WebgpuResolver(device), 'resolver');
        for (let i = 0; i < 16; i++) {
            const layers = 1 + Math.floor(r() * 3);
            const format = pick('depth24plus', 'depth32float', 'depth16unorm');
            const source = texture(4, layers, format);
            const destination = texture(1, layers + Math.floor(r() * 3), perturb && i === 3 ? 'depth32float-x' : format);
            const mode = pick(undefined, 'sample0', 'min', 'max');
            const layer = r() < 0.3 ? undefined : Math.floor(r() * (destination.depthOrArrayLayers - layers + 1));
            device.pipeline = make('currentPipeline');
            resolver.resolveDepth(device.getCommandEncoder(), source, destination, mode, layer);
            log.push(['resolved', device.pipeline]);
        }
        resolver.destroy();
    });
    await settle();
    log.push(snapshot());
    return log;
}
for (let s = 1; s <= 100; s++) compare(`resolver seed ${s}`, await resolverScenario(upstream, s), await resolverScenario(lane, s));

// ---- mutation check -----------------------------------------------------------------------------------------

compare('perturbed dynamic buffers', await dynamicBuffersScenario(upstream, 5), await dynamicBuffersScenario(lane, 5, true), { expectDiff: true });
compare('perturbed buffers', await bufferScenario(upstream, 5), await bufferScenario(lane, 5, true), { expectDiff: true });
compare('perturbed pipelines', await pipelineScenario(upstream, 5), await pipelineScenario(lane, 5, true), { expectDiff: true });
compare('perturbed bind group', await bindGroupScenario(upstream, 5), await bindGroupScenario(lane, 5, true), { expectDiff: true });
compare('perturbed gpu profiler', await profilerScenario(upstream, 5), await profilerScenario(lane, 5, true), { expectDiff: true });
compare('perturbed clear renderer', await clearScenario(upstream, 5), await clearScenario(lane, 5, true), { expectDiff: true });
compare('perturbed resolver', await resolverScenario(upstream, 5), await resolverScenario(lane, 5, true), { expectDiff: true });

if (failures) {
    console.log(`webgpu b: ${failures} FAILED`);
    process.exit(1);
}
console.log(`webgpu b: upstream and lane agree (${total} entries)`);
