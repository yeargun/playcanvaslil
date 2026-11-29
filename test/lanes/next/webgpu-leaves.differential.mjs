// Differential test: the WebGPU leaf modules, upstream vs the lane's native ports, same inputs.
//
// WebgpuUtils.shaderStage, getCanvasNavigatorGpu (canvas / window / worker cases), WebgpuDebug (scope sequences,
// lost devices, duplicate messages, shader compilation reports, skipValidation), WebgpuQuerySet (random 64-bit
// timestamps, out-of-order pairs, failed mappings, staging pool), WebgpuDrawCommands (allocate / add / update /
// primitive counts / recovery), WebgpuUploadStream (direct and staging uploads, failed and late mappings, device
// loss), WebgpuVertexBufferLayout (random vertex formats of every type, normalization, component count,
// interleaving and instancing; cache identity) and WebgpuBindGroupFormat (descriptors of every entry kind, the
// interned key, context loss). Every module runs against a fake GPUDevice that logs each call with its arguments;
// logs, results and console output are compared exactly (floats as bits, buffers as bytes). One perturbed input per
// module must be reported.
//
// node test/lanes/next/webgpu-leaves.differential.mjs [--build <internals build>]   (default
// test-output/next-barrel.mjs, from node scripts/lanes/next/build-internals.mjs)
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
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/next-barrel.mjs');
const lane = await import(pathToFileURL(build).href);

const up = '../../../upstream/engine/src/platform/graphics';
const upstream = {
    ...(await import(`${up}/webgpu/webgpu-utils.js`)),
    ...(await import(`${up}/webgpu/navigator-gpu.js`)),
    ...(await import(`${up}/webgpu/webgpu-debug.js`)),
    ...(await import(`${up}/webgpu/webgpu-query-set.js`)),
    ...(await import(`${up}/webgpu/webgpu-draw-commands.js`)),
    ...(await import(`${up}/webgpu/webgpu-upload-stream.js`)),
    ...(await import(`${up}/webgpu/webgpu-vertex-buffer-layout.js`)),
    ...(await import(`${up}/webgpu/webgpu-bind-group-format.js`)),
    ...(await import(`${up}/vertex-format.js`)),
    ...(await import(`${up}/debug-graphics.js`))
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
const enc = (v) => {
    if (typeof v === 'number') return `n${bits(v)}`;
    if (typeof v === 'bigint') return `b${v}`;
    if (v instanceof ArrayBuffer) return `AB[${v.byteLength}]${Buffer.from(v).toString('base64')}`;
    if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${v.length}]${Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')}`;
    if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`;
    if (v === undefined || v === null || typeof v !== 'object') return `${typeof v}:${String(v)}`;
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
    for (const n of consoleNames) console[n] = (...args) => log.push([`console.${n}`, ...args]);
    return () => consoleNames.forEach((n, i) => { console[n] = saved[i]; });
};
const run = async (log, fn) => {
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

// A fake GPU object: logged by id, with every call recorded.
const gpuObjects = (log) => {
    let next = 0;
    const objects = [];
    const make = (kind, props = {}) => {
        const o = { gpuId: `${kind}${next++}`, ...props };
        objects.push(o);
        return o;
    };
    // the final state of every object (labels, destruction)
    const snapshot = () => objects.map(o => [o.gpuId, o.label, o.destroyed ?? false, o.size]);
    return { make, snapshot, log };
};

// ---- WebgpuUtils --------------------------------------------------------------------------------------------

{
    const runUtils = m => Array.from({ length: 64 }, (_, s) => m.WebgpuUtils.shaderStage(s));
    compare('shaderStage', runUtils(upstream), runUtils(lane));
}

// ---- getCanvasNavigatorGpu ----------------------------------------------------------------------------------

function navigatorScenario(m, perturb) {
    const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const gpu = id => ({ gpuId: id });
    const canvases = [
        null, undefined, {}, { ownerDocument: null }, { ownerDocument: {} }, { ownerDocument: { defaultView: null } },
        { ownerDocument: { defaultView: {} } }, { ownerDocument: { defaultView: { navigator: null } } },
        { ownerDocument: { defaultView: { navigator: {} } } },
        { ownerDocument: { defaultView: { navigator: { gpu: gpu('canvasGpu') } } } },
        { ownerDocument: { defaultView: 0 } }, { ownerDocument: { defaultView: 1 } }
    ];
    const globals = [
        () => { delete globalThis.window; },
        () => { globalThis.window = { navigator: { gpu: gpu('windowGpu') } }; },
        () => { globalThis.window = { navigator: {} }; },
        () => { globalThis.window = {}; },
        () => { globalThis.window = undefined; },
        () => {
            delete globalThis.window;
            Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { gpu: gpu('globalGpu') } });
        },
        () => {
            delete globalThis.window;
            Object.defineProperty(globalThis, 'navigator', { configurable: true, value: undefined });
        }
    ];
    const log = [];
    for (const setGlobals of globals) {
        setGlobals();
        for (const canvas of canvases) {
            let result;
            try {
                result = m.getCanvasNavigatorGpu(canvas);
            } catch (e) {
                result = `threw ${e.constructor.name}`;
            }
            log.push(result);
        }
        if (perturb) log[3] = 'perturbed';
    }
    if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor);
    else delete globalThis.window;
    if (navigatorDescriptor) Object.defineProperty(globalThis, 'navigator', navigatorDescriptor);
    else delete globalThis.navigator;
    return log;
}
compare('getCanvasNavigatorGpu', navigatorScenario(upstream), navigatorScenario(lane));

// ---- WebgpuDebug --------------------------------------------------------------------------------------------

async function debugScenario(m, seed, perturb) {
    const r = rng(seed);
    const pick = (...vs) => vs[Math.floor(r() * vs.length)];
    const log = [];
    const messages = ['bad bind group', 'texture too large', 'out of memory'];
    const marker = { pushMarker: name => log.push(['pushMarker', name]), popMarker: () => log.push(['popMarker']) };
    const popResult = () => {
        const k = r();
        if (k < 0.35) return Promise.resolve(null);
        if (k < 0.85) return Promise.resolve({ message: pick(...messages) });
        return Promise.reject(new DOMException('Instance dropped in popErrorScope', 'OperationError'));
    };
    const device = {
        wgpu: {
            pushErrorScope: filter => log.push(['pushErrorScope', filter]),
            popErrorScope: () => {
                log.push(['popErrorScope']);
                return popResult();
            }
        }
    };
    const source = Array.from({ length: 1 + Math.floor(r() * 12) }, (_, i) => `line ${i} ${pick('a', 'b', 'c')}`).join('\n');
    const shaderModule = () => {
        const k = r();
        // a rejected promise is created only when asked for, so an unread one is never an unhandled rejection
        const lost = k < 0.2;
        const info = lost ? null : k < 0.35 ? Promise.resolve(null) :
            Promise.resolve({
                messages: Array.from({ length: Math.floor(r() * 4) }, () => ({
                    type: pick('error', 'warning', 'info'),
                    lineNum: Math.floor(r() * 16),
                    linePos: Math.floor(r() * 30),
                    message: pick('unexpected token', 'unknown identifier', 'unused variable')
                }))
            });
        return { getCompilationInfo: () => lost ? Promise.reject(new Error('lost')) : info };
    };
    await run(log, async () => {
        m.WebgpuDebug.skipValidation = false;
        for (let step = 0; step < 40; step++) {
            const k = r();
            if (k < 0.1) m.DebugGraphics.pushGpuMarker(marker, pick('Frame', 'Pass', 'Mesh'));
            else if (k < 0.15) m.DebugGraphics.popGpuMarker(marker);
            else if (k < 0.4) m.WebgpuDebug[pick('validate', 'memory', 'internal')](device);
            else if (k < 0.65) await m.WebgpuDebug.end(device, pick('Pass', 'Copy'), ...(r() < 0.5 ? [] : [{ step }, 'x']));
            else if (k < 0.85) {
                const contextLines = pick(undefined, 0, 1, 2, 3);
                const extra = r() < 0.5 ? [] : [{ shader: step }];
                await m.WebgpuDebug.endShader(device, shaderModule(), perturb && step === 5 ? `${source}!` : source,
                    contextLines, ...extra);
            } else if (k < 0.9) {
                m.WebgpuDebug.skipValidation = !m.WebgpuDebug.skipValidation;
                log.push(['skipValidation', m.WebgpuDebug.skipValidation]);
            }
        }
        // drain the scopes left open
        m.WebgpuDebug.skipValidation = false;
        for (let i = 0; i < 12; i++) await m.WebgpuDebug.end(device, 'drain');
        while (m.DebugGraphics.toString() !== '') m.DebugGraphics.popGpuMarker(marker);
    });
    return log;
}
// The duplicate-message counts persist across scenarios on both sides, in the same order.
for (let s = 1; s <= 60; s++) compare(`debug seed ${s}`, await debugScenario(upstream, s), await debugScenario(lane, s));

// ---- WebgpuQuerySet -----------------------------------------------------------------------------------------

// A 64-bit timestamp: mostly realistic nanosecond clocks, with out-of-order pairs, zeros, negative and huge
// values (differences beyond 2^53 test the rounding).
const timestamp = (r, base) => {
    const k = r();
    if (k < 0.05) return 0n;
    if (k < 0.08) return -BigInt(Math.floor(r() * 2 ** 40));
    if (k < 0.12) return BigInt.asIntN(64, BigInt(Math.floor(r() * 2 ** 32)) << 31n | BigInt(Math.floor(r() * 2 ** 31)));
    return base + BigInt(Math.floor((r() - 0.1) * 2 ** 24));
};

async function querySetScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const gpu = gpuObjects(log);
    const encoder = {
        resolveQuerySet: (...args) => log.push(['resolveQuerySet', ...args]),
        copyBufferToBuffer: (...args) => log.push(['copyBufferToBuffer', ...args])
    };
    const base = BigInt(Math.floor(r() * 2 ** 50)) * 1000n;
    const device = {
        wgpu: {
            createQuerySet: (desc) => {
                log.push(['createQuerySet', desc]);
                return gpu.make('querySet');
            },
            createBuffer: (desc) => {
                log.push(['createBuffer', desc]);
                const buffer = gpu.make('buffer', { size: desc.size });
                buffer.getMappedRange = () => buffer.range;
                buffer.unmap = () => log.push(['unmap', buffer]);
                buffer.destroy = () => {
                    buffer.destroyed = true;
                    log.push(['destroy', buffer]);
                };
                return buffer;
            }
        },
        getCommandEncoder: () => encoder,
        deferDestroy: o => log.push(['deferDestroy', o]),
        mapBufferAsync: (buffer, mode) => {
            log.push(['mapBufferAsync', buffer, mode]);
            const ok = r() < 0.85;
            if (ok) {
                const values = new BigInt64Array(buffer.size / 8);
                for (let i = 0; i < values.length; i++) values[i] = timestamp(r, base);
                if (perturb && values.length > 1) values[1] += 1n;
                buffer.range = values.buffer;
            }
            return Promise.resolve(ok);
        }
    };
    await run(log, async () => {
        const capacity = 2 * (1 + Math.floor(r() * 8));
        const set = new m.WebgpuQuerySet(device, true, capacity);
        log.push(['bytesPerSlot', set.bytesPerSlot, set.capacity]);
        const occlusion = new m.WebgpuQuerySet(device, false, 4);
        log.push(['bytesPerSlot', occlusion.bytesPerSlot]);
        for (let frame = 0; frame < 12; frame++) {
            const count = Math.floor(r() * (capacity / 2 + 1));
            set.resolve(count * 2);
            const result = await set.request(count, frame);
            log.push(['result', result]);
            log.push(['pool', set.stagingBuffers.length]);
        }
        set.resolve(2);
        set.destroy();
        occlusion.destroy();
        log.push(['destroyed', set.querySet, set.queryBuffer, set.stagingBuffers, set.activeStagingBuffer]);
    });
    log.push(gpu.snapshot());
    return log;
}
for (let s = 1; s <= 200; s++) compare(`query set seed ${s}`, await querySetScenario(upstream, s), await querySetScenario(lane, s));

// ---- WebgpuDrawCommands -------------------------------------------------------------------------------------

function drawCommandsScenario(m, seed, perturb) {
    const r = rng(seed);
    const pick = (...vs) => vs[Math.floor(r() * vs.length)];
    const log = [];
    let implId = 0;
    const device = {
        _drawCommands: new Set(),
        buffers: new Set(),
        _vram: { sb: 0 },
        createBufferImpl: (usage) => {
            const id = implId++;
            log.push(['createBufferImpl', id, usage]);
            return {
                allocate: (dev, size) => log.push(['allocate', id, dev === device, size]),
                write: (dev, offset, data, dataOffset, size) => log.push(['write', id, offset, data.slice(0, (dataOffset ?? 0) + size), dataOffset, size]),
                destroy: dev => log.push(['destroyImpl', id, dev === device]),
                loseContext: () => log.push(['loseContext', id])
            };
        }
    };
    const u32 = () => pick(0, 1, 3, 36, 65535, 2 ** 31 - 1, 2 ** 31, 2 ** 32 - 1, Math.floor(r() * 1e6));
    const i32 = () => pick(0, -1, -(2 ** 31), 2 ** 31 - 1, Math.floor((r() - 0.5) * 1e6));
    const commands = new m.WebgpuDrawCommands(device);
    log.push(['registered', device._drawCommands.has(commands), commands.gpuIndirect, commands.storage, commands.count]);
    let maxCount = 0;
    for (let step = 0; step < 30; step++) {
        const k = r();
        if (k < 0.15) {
            maxCount = pick(0, 1, 2, 5, 8, maxCount);
            commands.allocate(maxCount);
            log.push(['allocated', commands.gpuIndirect.length, commands.storage.name, commands.count, device.buffers.size, device._vram.sb]);
        } else if (k < 0.55 && maxCount > 0) {
            const args = [Math.floor(r() * maxCount), u32(), u32(), u32()];
            if (r() < 0.7) args.push(i32());
            if (r() < 0.5 && args.length === 5) args.push(u32());
            if (perturb) { args[1] ^= 1; args[2] ^= 1; perturb = false; } // first add of the run
            commands.add(...args);
        } else if (k < 0.75 && commands.gpuIndirect) {
            commands.update(Math.floor(r() * (maxCount + 1)));
        } else if (k < 0.9) {
            log.push(['primitives', commands.getPrimitiveCount(Math.floor(r() * (maxCount + 1)), Math.floor(r() * 7))]);
        } else {
            commands.restoreContext();
        }
        log.push(['state', commands.gpuIndirect, commands.gpuIndirectSigned, commands.count]);
    }
    commands.destroy();
    log.push(['destroyed', device._drawCommands.size, commands.storage, device.buffers.size, device._vram.sb]);
    return log;
}
for (let s = 1; s <= 200; s++) compare(`draw commands seed ${s}`, drawCommandsScenario(upstream, s), drawCommandsScenario(lane, s));

// ---- WebgpuUploadStream -------------------------------------------------------------------------------------

async function uploadStreamScenario(m, seed, perturb) {
    const r = rng(seed);
    const pick = (...vs) => vs[Math.floor(r() * vs.length)];
    const log = [];
    const gpu = gpuObjects(log);
    const encoder = { copyBufferToBuffer: (...args) => log.push(['copyBufferToBuffer', ...args]) };
    const createWgpu = () => gpu.make('device', {
        createBuffer: (desc) => {
            log.push(['createBuffer', desc]);
            const buffer = gpu.make('buffer', { size: desc.size, range: new ArrayBuffer(desc.size) });
            buffer.getMappedRange = () => buffer.range;
            buffer.unmap = () => log.push(['unmap', buffer, buffer.range]);
            buffer.destroy = () => {
                buffer.destroyed = true;
                log.push(['destroy', buffer]);
            };
            return buffer;
        }
    });
    const device = {
        wgpu: createWgpu(),
        contextLost: false,
        submitVersion: 0,
        getCommandEncoder: () => encoder,
        mapBufferAsync: (buffer, mode) => {
            log.push(['mapBufferAsync', buffer, mode]);
            const ok = r() < 0.85;
            const delay = r() < 0.3;
            return new Promise((res) => {
                const done = () => {
                    if (ok) buffer.range = new ArrayBuffer(buffer.size);
                    res(ok);
                };
                if (delay) setTimeout(done, 0);
                else done();
            });
        }
    };
    const target = { impl: { buffer: gpu.make('target') }, write: (...args) => log.push(['write', ...args]) };
    const arrays = [Uint8Array, Uint32Array, Float32Array];
    await run(log, async () => {
        const stream = new m.WebgpuUploadStream({ device, useSingleBuffer: r() < 0.25 });
        for (let step = 0; step < 25; step++) {
            const k = r();
            if (k < 0.65) {
                const Type = pick(...arrays);
                const unit = 4 / Type.BYTES_PER_ELEMENT;
                const size = unit * (1 + Math.floor(r() * 8));
                const data = new Type(size + unit * 2);
                for (let i = 0; i < data.length; i++) data[i] = Type === Float32Array ? r() * 100 - 50 : Math.floor(r() * 256);
                if (perturb) { data[unit] += 1; perturb = false; } // in every view, first upload of the run
                const view = r() < 0.3 ? data.subarray(unit) : data;
                stream.upload(view, target, unit * Math.floor(r() * 4), size);
                device.submitVersion++;
            } else if (k < 0.75) {
                stream.update(pick(0, 4, 16, 32, 64));
            } else if (k < 0.82) {
                stream._onDeviceLost();
                device.wgpu = createWgpu();
            } else if (k < 0.86) {
                device.contextLost = !device.contextLost;
            }
            if (r() < 0.6) await settle();
            log.push(['pools', stream.availableStagingBuffers.length, stream.pendingStagingBuffers.length, stream._lastUploadSubmitVersion]);
        }
        stream.destroy();
        await settle();
        log.push(['destroyed', stream.availableStagingBuffers.length, stream.pendingStagingBuffers.length, stream._lastUploadSubmitVersion]);
    });
    log.push(gpu.snapshot().map(([id, label, destroyed, size]) => [id, label?.replace(/\d+$/, ''), destroyed, size]));
    return log;
}
for (let s = 1; s <= 200; s++) compare(`upload stream seed ${s}`, await uploadStreamScenario(upstream, s), await uploadStreamScenario(lane, s));

// ---- WebgpuVertexBufferLayout -------------------------------------------------------------------------------

const semantics = ['POSITION', 'NORMAL', 'TANGENT', 'BLENDWEIGHT', 'BLENDINDICES', 'COLOR', 'TEXCOORD0', 'TEXCOORD1',
    'TEXCOORD2', 'TEXCOORD3', 'TEXCOORD4', 'TEXCOORD5', 'TEXCOORD6', 'TEXCOORD7', 'ATTR0', 'ATTR3', 'ATTR8', 'ATTR15'];

function vertexLayoutScenario(m, seed, perturb) {
    const r = rng(seed);
    const pick = (...vs) => vs[Math.floor(r() * vs.length)];
    const device = { isWebGPU: false };
    const descriptions = Array.from({ length: 6 }, () => {
        const pool = semantics.slice();
        const elements = Array.from({ length: 1 + Math.floor(r() * 5) }, () => ({
            semantic: pool.splice(Math.floor(r() * pool.length), 1)[0],
            components: 1 + Math.floor(r() * 4),
            type: Math.floor(r() * 8),
            normalize: pick(undefined, false, true)
        }));
        return { elements, vertexCount: r() < 0.5 ? undefined : 1 + Math.floor(r() * 100), instancing: r() < 0.3 };
    });
    // the same description twice gives equal rendering hashes, so cache hits are exercised
    const formats = descriptions.concat(descriptions.slice(0, 2)).map((d) => {
        const format = new m.VertexFormat(device, d.elements, d.vertexCount);
        format.instancing = d.instancing;
        return format;
    });
    const layouts = new m.WebgpuVertexBufferLayout();
    const results = [];
    const log = [];
    for (let i = 0; i < 30; i++) {
        const a = r() < 0.1 ? null : pick(...formats);
        const b = r() < 0.5 ? undefined : r() < 0.2 ? null : pick(...formats);
        const layout = b === undefined ? layouts.get(a) : layouts.get(a, b);
        let index = results.indexOf(layout);
        if (index < 0) {
            index = results.length;
            results.push(layout);
        }
        if (perturb && i === 4) index++;
        log.push(['layout', index, layout]);
    }
    return log;
}
for (let s = 1; s <= 300; s++) compare(`vertex layout seed ${s}`, vertexLayoutScenario(upstream, s), vertexLayoutScenario(lane, s));

// ---- WebgpuBindGroupFormat ----------------------------------------------------------------------------------

const dimensions = ['1d', '2d', '2d-array', 'cube', 'cube-array', '3d'];

function randomBindGroupFormat(r, device) {
    const pick = (...vs) => vs[Math.floor(r() * vs.length)];
    let slot = 0;
    const nextSlot = () => (slot += 1 + Math.floor(r() * 2));
    const count = () => Math.floor(r() * 4);
    return {
        device,
        name: pick('ViewFormat', 'MeshFormat', 'Compute'),
        uniformBufferFormats: Array.from({ length: count() }, () => ({ slot: nextSlot(), visibility: Math.floor(r() * 8) })),
        textureFormats: Array.from({ length: count() }, () => ({
            slot: nextSlot(),
            visibility: Math.floor(r() * 8),
            sampleType: Math.floor(r() * 5),
            textureDimension: pick(...dimensions),
            multisampled: pick(undefined, false, true, 0, 1),
            hasSampler: r() < 0.6
        })),
        storageTextureFormats: Array.from({ length: count() }, () => ({
            slot: nextSlot(),
            format: Math.floor(r() * 30),
            textureDimension: pick(...dimensions),
            read: r() < 0.5,
            write: r() < 0.7
        })),
        storageBufferFormats: Array.from({ length: count() }, () => ({
            slot: nextSlot(), visibility: Math.floor(r() * 8), readOnly: r() < 0.5
        }))
    };
}

function bindGroupDescriptorScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const restore = capture(log);
    try {
        for (let i = 0; i < 20; i++) {
            const format = randomBindGroupFormat(r, null);
            if (perturb && i === 3 && format.textureFormats.length) format.textureFormats[0].sampleType ^= 1;
            log.push(m.WebgpuBindGroupFormat.prototype.createDescriptor(format));
        }
    } finally {
        restore();
    }
    return log;
}
for (let s = 1; s <= 300; s++) compare(`bind group descriptor seed ${s}`, bindGroupDescriptorScenario(upstream, s), bindGroupDescriptorScenario(lane, s));

async function bindGroupFormatScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const gpu = gpuObjects(log);
    const createWgpu = () => gpu.make('device', {
        createBindGroupLayout: (desc) => {
            log.push(['createBindGroupLayout', desc]);
            return gpu.make('layout');
        },
        pushErrorScope: filter => log.push(['pushErrorScope', filter]),
        popErrorScope: () => {
            log.push(['popErrorScope']);
            return Promise.resolve(r() < 0.8 ? null : { message: 'layout error' });
        }
    });
    const device = { _bindGroupFormats: new Set(), wgpu: createWgpu() };
    await run(log, async () => {
        const formats = Array.from({ length: 6 }, () => randomBindGroupFormat(r, device));
        const impls = [];
        for (let step = 0; step < 20; step++) {
            const k = r();
            if (k < 0.5 || impls.length === 0) {
                const format = formats[Math.floor(r() * formats.length)];
                if (perturb && step === 2) format.name += '!';
                impls.push(new m.WebgpuBindGroupFormat(format));
            } else {
                const impl = impls[Math.floor(r() * impls.length)];
                if (k < 0.7) {
                    impl.loseContext();
                    if (r() < 0.5) device.wgpu = createWgpu();
                    impl.restoreContext();
                } else if (k < 0.85) {
                    impl.loseContext();
                } else {
                    impl.destroy();
                }
            }
            await settle();
            log.push(['state', impls.map(i => [i.key, i.bindGroupLayout, device._bindGroupFormats.has(i)])]);
        }
    });
    log.push(gpu.snapshot());
    return log;
}
for (let s = 1; s <= 100; s++) compare(`bind group format seed ${s}`, await bindGroupFormatScenario(upstream, s), await bindGroupFormatScenario(lane, s));

// ---- mutation check -----------------------------------------------------------------------------------------

compare('perturbed navigator', navigatorScenario(upstream), navigatorScenario(lane, true), { expectDiff: true });
compare('perturbed debug', await debugScenario(upstream, 200), await debugScenario(lane, 200, true), { expectDiff: true });
compare('perturbed query set', await querySetScenario(upstream, 3), await querySetScenario(lane, 3, true), { expectDiff: true });
compare('perturbed draw commands', drawCommandsScenario(upstream, 3), drawCommandsScenario(lane, 3, true), { expectDiff: true });
compare('perturbed upload stream', await uploadStreamScenario(upstream, 3), await uploadStreamScenario(lane, 3, true), { expectDiff: true });
compare('perturbed vertex layout', vertexLayoutScenario(upstream, 3), vertexLayoutScenario(lane, 3, true), { expectDiff: true });
compare('perturbed bind group descriptor', bindGroupDescriptorScenario(upstream, 3), bindGroupDescriptorScenario(lane, 3, true), { expectDiff: true });
compare('perturbed bind group format', await bindGroupFormatScenario(upstream, 3), await bindGroupFormatScenario(lane, 3, true), { expectDiff: true });

if (failures) {
    console.log(`webgpu leaves: ${failures} FAILED`);
    process.exit(1);
}
console.log(`webgpu leaves: upstream and lane agree (${total} entries)`);
