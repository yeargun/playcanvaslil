// Differential test: the WebGPU backend's textures, render targets, mipmap renderer and shaders, upstream vs the
// lane's native ports, same inputs.
//
// WebgpuTexture (every supported format: plain, float, integer, depth, compressed with and without the unaligned
// feature; 2D, cubemap, array and volume dimensions with mip chains, storage and multi-sampled textures; uploads of
// typed arrays, images, canvases and HTML elements with missing levels, faces and layers; dimension changes; views of
// TextureViews and custom descriptors; samplers of every sample type, filter, address mode and anisotropy; read back
// of layers, faces and slices; copies; property changes, context loss and destroy), WebgpuMipmapRenderer (every
// variant: box, Gaussian, unfilterable, volume; one layer or all, cubemaps and arrays), WebgpuRenderTarget (back
// buffers with and without MSAA and WebXR views, color buffers of every dimension, explicit multi-sampled color and
// depth with resolve buffers, automatic, provided and multi-sampled depth through the shared cache, transient
// attachments, per-pass ops, keys, destroy) and WebgpuShader (WGSL as given or processed, compute with and without a
// caller format, GLSL with and without transpilers, failing transpiles, modules, keys, workgroup sizes, destroy).
// Every module runs against a fake GPUDevice that logs each call with its arguments; logs, results and console output
// are compared exactly (floats as bits, buffers as bytes). One perturbed input per module must be reported.
//
// Upstream's Debug checks and labels are disabled: the lane build strips them (strip_debug), and labels are debug
// output that the GPU call stream does not depend on.
//
// node test/lanes/next/webgpu-c.differential.mjs [--build <build>]   (default test-output/slice-webgpu-c.mjs, from
// node scripts/lanes/next/build-internals.mjs --entry test/lanes/next/slice-webgpu-c.lil --name slice-webgpu-c)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Upstream reads the WebGPU enums from globals; the values are the specification's.
globalThis.GPUShaderStage = { VERTEX: 0x1, FRAGMENT: 0x2, COMPUTE: 0x4 };
globalThis.GPUBufferUsage = {
    MAP_READ: 0x1, MAP_WRITE: 0x2, COPY_SRC: 0x4, COPY_DST: 0x8, INDEX: 0x10, VERTEX: 0x20, UNIFORM: 0x40,
    STORAGE: 0x80, INDIRECT: 0x100, QUERY_RESOLVE: 0x200
};
globalThis.GPUMapMode = { READ: 0x1, WRITE: 0x2 };
globalThis.GPUTextureUsage = {
    COPY_SRC: 0x1, COPY_DST: 0x2, TEXTURE_BINDING: 0x4, STORAGE_BINDING: 0x8, RENDER_ATTACHMENT: 0x10,
    TRANSIENT_ATTACHMENT: 0x20
};
// Image sources: copyExternalImageToTexture takes these; a canvas is made current by getContext.
class FakeImageBitmap {
    constructor(id) { this.gpuId = `bitmap${id}`; }
    close() { this.closed = true; }
}
class FakeCanvas {
    constructor(id, log) { this.gpuId = `canvas${id}`; this.log = log; }
    getContext(kind) { this.log.push(['getContext', this.gpuId, kind]); return null; }
}
class FakeElement { constructor(id) { this.gpuId = `element${id}`; } }
globalThis.ImageBitmap = FakeImageBitmap;
globalThis.HTMLCanvasElement = FakeCanvas;

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/slice-webgpu-c.mjs');
const lane = await import(pathToFileURL(build).href);

const up = '../../../upstream/engine/src';
const { Debug, DebugHelper } = await import(`${up}/core/debug.js`);
for (const name of ['assert', 'warn', 'warnOnce', 'error', 'errorOnce', 'call', 'trace', 'log', 'deprecated']) Debug[name] = () => {};
DebugHelper.setLabel = () => {};

const upstream = {
    ...(await import(`${up}/platform/graphics/webgpu/webgpu-texture.js`)),
    ...(await import(`${up}/platform/graphics/webgpu/webgpu-render-target.js`)),
    ...(await import(`${up}/platform/graphics/webgpu/webgpu-mipmap-renderer.js`)),
    ...(await import(`${up}/platform/graphics/webgpu/webgpu-shader.js`))
};
for (const k of Object.keys(upstream)) if (!(k in lane)) throw new Error(`lane build lacks ${k}`);
// Shared by both runs: the Texture whose backend is tested, and the TextureView keys.
const { Texture } = await import(`${up}/platform/graphics/texture.js`);
const { TextureView } = await import(`${up}/platform/graphics/texture-view.js`);
const { TextureUtils } = await import(`${up}/platform/graphics/texture-utils.js`);
const C = await import(`${up}/platform/graphics/constants.js`);
const { WebgpuShaderProcessorWGSL } = await import(`${up}/platform/graphics/webgpu/webgpu-shader-processor-wgsl.js`);
const { ShaderProcessorGLSL } = await import(`${up}/platform/graphics/shader-processor-glsl.js`);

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
// Objects of the module under test are logged by their creation tag (their field names are the lane's); GPU objects
// by id. Numbered per run.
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
            console.log(`${what}: entry ${i} differs\n  upstream: ${ea.slice(0, 1200)}\n  lane:     ${eb.slice(0, 1200)}`);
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
    for (const n of consoleNames) console[n] = (...args) => log.push([`console.${n}`, ...args.map(a => (typeof a === 'object' && a !== null && !tags.has(a) && a.gpuId === undefined ? Object.keys(a) : a))]);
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
    const make = (kind, props = {}) => ({ gpuId: `${kind}${next++}`, ...props });
    const gpuTexture = (desc) => make('texture', {
        createView: (...a) => { log.push(['createView', ...a]); return make('view'); },
        destroy: () => log.push(['texture.destroy'])
    });
    const commandEncoder = {
        gpuId: 'encoder',
        beginRenderPass: (desc) => {
            log.push(['beginRenderPass', desc]);
            return make('pass', {
                setPipeline: p => log.push(['pass.setPipeline', p]),
                setBindGroup: (...a) => log.push(['pass.setBindGroup', a.length, ...a]),
                draw: (...a) => log.push(['pass.draw', a.length, ...a]),
                end: () => log.push(['pass.end'])
            });
        },
        copyTextureToBuffer: (...a) => log.push(['copyTextureToBuffer', ...a]),
        copyTextureToTexture: (...a) => log.push(['copyTextureToTexture', ...a])
    };
    const queue = {
        writeTexture: (...a) => log.push(['writeTexture', ...a]),
        copyExternalImageToTexture: (...a) => log.push(['copyExternalImageToTexture', ...a])
    };
    if (options.drawElement) queue.drawElementImageToTexture = (...a) => log.push(['drawElementImageToTexture', ...a]);
    else queue.copyElementImageToTexture = (...a) => log.push(['copyElementImageToTexture', ...a]);
    const wgpu = {
        queue,
        createTexture: (desc) => { log.push(['createTexture', desc]); return gpuTexture(desc); },
        createSampler: (desc) => { log.push(['createSampler', desc]); return make('sampler'); },
        createRenderPipeline: (desc) => {
            log.push(['createRenderPipeline', desc]);
            return make('pipeline', { getBindGroupLayout: (i) => { log.push(['getBindGroupLayout', i]); return make('bgl'); } });
        },
        createBindGroup: (desc) => { log.push(['createBindGroup', desc]); return make('bindGroup'); },
        createShaderModule: (desc) => {
            log.push(['createShaderModule', desc]);
            return make('module', { getCompilationInfo: () => Promise.resolve({ messages: [] }) });
        },
        pushErrorScope: filter => log.push(['pushErrorScope', filter]),
        popErrorScope: () => { log.push(['popErrorScope']); return Promise.resolve(null); }
    };
    const device = {
        wgpu,
        isWebGPU: true,
        maxSamples: 4,
        renderVersion: 3,
        contextLost: false,
        _destroyed: false,
        insideRenderPass: false,
        extCompressedTextureUnaligned: options.unaligned ?? false,
        textureFloatFilterable: options.floatFilterable ?? true,
        supportsHtmlTextures: options.htmlTextures ?? false,
        maxTextureAnisotropy: options.maxAnisotropy ?? 16,
        backBufferViewFormat: 'bgra8unorm',
        _vram: { tex: 0, texShadow: 0, texAsset: 0, texLightmap: 0 },
        textures: [],
        shaders: [],
        pipeline: make('currentPipeline'),
        createTextureImpl: texture => tag(new m.WebgpuTexture(texture), 'webgpuTexture'),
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
        // the multi-sampled depth cache is per device, dropped on its destroy event
        on: (name) => log.push(['device.on', name]),
        onDestroyShader: shader => log.push(['onDestroyShader', shader.name]),
        onTextureDestroyed: texture => log.push(['onTextureDestroyed', texture.name]),
        pushMarker: name => log.push(['pushMarker', name]),
        popMarker: () => log.push(['popMarker']),
        getCommandEncoder: () => { log.push(['getCommandEncoder']); return commandEncoder; },
        deferDestroy: o => log.push(['deferDestroy', o]),
        submit: () => log.push(['submit']),
        _isHTMLElementInterface: o => o instanceof FakeElement,
        _isBrowserInterface: o => o instanceof FakeImageBitmap || o instanceof FakeCanvas || o instanceof FakeElement,
        _uploadDirtyTextures: () => log.push(['uploadDirtyTextures']),
        createBufferImpl: (usage) => {
            log.push(['createBufferImpl', usage]);
            return { buffer: make('stagingBuffer'), allocate: (d, size) => log.push(['allocate', d === device, size]) };
        },
        readBuffer: (staging, size, data, immediate) => {
            log.push(['readBuffer', staging.buffer, size, data, immediate]);
            const bytes = new Uint8Array(size);
            for (let i = 0; i < size; i++) bytes[i] = Math.floor(r() * 256);
            return Promise.resolve(bytes);
        }
    };
    return { device, make };
}

const pick = (r, ...vs) => vs[Math.floor(r() * vs.length)];

// ---- textures -----------------------------------------------------------------------------------------------

const textureFormats = [
    C.PIXELFORMAT_RGBA8, C.PIXELFORMAT_RGB8, C.PIXELFORMAT_SRGBA8, C.PIXELFORMAT_BGRA8, C.PIXELFORMAT_RG8,
    C.PIXELFORMAT_RGBA16F, C.PIXELFORMAT_R16F, C.PIXELFORMAT_RGBA32F, C.PIXELFORMAT_R32F, C.PIXELFORMAT_RG32F,
    C.PIXELFORMAT_DEPTH, C.PIXELFORMAT_DEPTHSTENCIL, C.PIXELFORMAT_R8I, C.PIXELFORMAT_RGBA32U,
    C.PIXELFORMAT_DXT1, C.PIXELFORMAT_DXT5, C.PIXELFORMAT_ETC2_RGBA, C.PIXELFORMAT_ASTC_4x4, C.PIXELFORMAT_BC7
];
const filters = [C.FILTER_NEAREST, C.FILTER_LINEAR, C.FILTER_NEAREST_MIPMAP_NEAREST, C.FILTER_NEAREST_MIPMAP_LINEAR,
    C.FILTER_LINEAR_MIPMAP_NEAREST, C.FILTER_LINEAR_MIPMAP_LINEAR];
const addresses = [C.ADDRESS_REPEAT, C.ADDRESS_CLAMP_TO_EDGE, C.ADDRESS_MIRRORED_REPEAT];

// The bytes of one level of a texture (all slices of a volume level).
const levelData = (r, texture, mip) => {
    const w = TextureUtils.calcLevelDimension(texture.width, mip);
    const h = TextureUtils.calcLevelDimension(texture.height, mip);
    const d = texture.volume ? TextureUtils.calcLevelDimension(texture.depth, mip) : 1;
    const bytes = new Uint8Array(TextureUtils.calcLevelGpuSize(w, h, d, texture.format));
    for (let i = 0; i < bytes.length; i += 7) bytes[i] = Math.floor(r() * 256);
    return bytes;
};

// One source of a level: mostly typed arrays, some images; null for a missing one.
let sourceId = 0;
const levelSource = (r, log, texture, mip, allowElement) => {
    const k = r();
    if (k < 0.12) return null;
    if (k < 0.2) return new FakeImageBitmap(sourceId++);
    if (k < 0.26) return new FakeCanvas(sourceId++, log);
    if (k < 0.3 && allowElement) return new FakeElement(sourceId++);
    if (k < 0.32) return { unsupported: true };
    return levelData(r, texture, mip);
};

const textureState = (texture) => [texture._width, texture._height, texture._gpuSize, texture.renderVersionDirty,
    texture._needsUpload, texture._needsMipmapsUpload, texture.impl?.gpuTexture, texture.impl?.view];

async function textureScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    sourceId = 0;
    const { device } = fakeDevice(m, log, r, {
        unaligned: r() < 0.3, floatFilterable: r() < 0.5, htmlTextures: r() < 0.5, drawElement: r() < 0.5,
        maxAnisotropy: pick(r, 1, 4, 16)
    });
    await run(log, async () => {
        device.mipmapRenderer = tag(new m.WebgpuMipmapRenderer(device), 'mipmapRenderer');
        for (let i = 0; i < 6; i++) {
            const format = pick(r, ...textureFormats);
            const kind = pick(r, '2d', '2d', 'cube', 'array', 'volume');
            const compressed = C.isCompressedPixelFormat(format);
            const size = () => (compressed && r() < 0.5 ? 4 * (1 + Math.floor(r() * 8)) : 1 + Math.floor(r() * 40));
            const width = size();
            const height = kind === 'cube' ? width : size();
            const mipmaps = r() < 0.6;
            const options = {
                name: `tex${i}`,
                width,
                height,
                format,
                mipmaps,
                cubemap: kind === 'cube',
                volume: kind === 'volume',
                depth: kind === 'volume' ? 1 + Math.floor(r() * 6) : 1,
                arrayLength: kind === 'array' ? 1 + Math.floor(r() * 4) : undefined,
                storage: !compressed && r() < 0.2,
                minFilter: pick(r, ...filters),
                magFilter: pick(r, C.FILTER_NEAREST, C.FILTER_LINEAR),
                addressU: pick(r, ...addresses),
                addressV: pick(r, ...addresses),
                addressW: pick(r, ...addresses),
                anisotropy: pick(r, 1, 2.4, 2.5, 8, 30),
                compareOnRead: r() < 0.2,
                premultiplyAlpha: r() < 0.3,
                samples: kind === '2d' && !compressed && r() < 0.1 ? 4 : 1
            };
            if (perturb && i === 0) options.width = width + 1;
            const texture = new Texture(device, options);
            const impl = texture.impl;
            log.push(['created', texture.numLevels, impl.format, impl.desc, ...textureState(texture)]);

            // levels with gaps: missing mips, faces and array layers
            const levels = [];
            for (let mip = 0; mip < texture.numLevels; mip++) {
                if (mip > 0 && r() < 0.3) continue;
                if (kind === 'cube') {
                    levels[mip] = [0, 1, 2, 3, 4, 5].map(() => levelSource(r, log, texture, mip, false));
                } else if (kind === 'array') {
                    const count = r() < 0.85 ? texture.arrayLength : texture.arrayLength + 1;
                    levels[mip] = Array.from({ length: count }, () => levelSource(r, log, texture, mip, false));
                } else if (kind === 'volume') {
                    levels[mip] = r() < 0.9 ? levelData(r, texture, mip) : new FakeImageBitmap(sourceId++);
                } else {
                    levels[mip] = levelSource(r, log, texture, mip, true);
                }
            }
            texture._levels = levels;
            texture.releaseSourceAfterUpload = r() < 0.2;
            texture.upload();
            log.push(['uploaded', ...textureState(texture)]);

            // a dimension change recreates the GPU texture on the next upload
            if (r() < 0.25 && kind === '2d') {
                texture._width = width + 4;
                texture._levels = [levelData(r, texture, 0)];
                texture.upload();
                log.push(['resized', impl.desc, ...textureState(texture)]);
            }

            // views of TextureViews (cached by key) and of custom descriptors
            log.push(['view', impl.getView(device)]);
            for (let v = 0; v < 3; v++) {
                const mip = Math.floor(r() * texture.numLevels);
                const view = new TextureView(texture, mip, r() < 0.5 ? 1 : texture.numLevels - mip,
                    0, r() < 0.5 ? 1 : undefined);
                log.push(['textureView', impl.getView(device, view), impl.getView(device, view)]);
            }
            const custom = {};
            if (r() < 0.5) custom.dimension = '2d';
            if (r() < 0.5) custom.baseMipLevel = Math.floor(r() * texture.numLevels);
            if (r() < 0.5) custom.mipLevelCount = 1;
            if (r() < 0.5) custom.baseArrayLayer = 0;
            if (r() < 0.3) custom.arrayLayerCount = 1;
            if (r() < 0.3) custom.format = 'rgba8unorm-srgb';
            if (r() < 0.3) custom.aspect = 'depth-only';
            log.push(['customView', impl.createView(custom), impl.createView()]);

            // samplers per sample type, cached until a property changes
            for (let s = 0; s < 6; s++) {
                const sampleType = pick(r, undefined, C.SAMPLETYPE_FLOAT, C.SAMPLETYPE_UNFILTERABLE_FLOAT,
                    C.SAMPLETYPE_DEPTH, C.SAMPLETYPE_INT, C.SAMPLETYPE_UINT);
                log.push(['sampler', sampleType, impl.getSampler(device, sampleType ?? 0)]);
                if (r() < 0.3) texture.minFilter = pick(r, ...filters);
                if (r() < 0.2) texture.anisotropy = pick(r, 1, 3.5, 12);
            }

            // read back of a layer, a face, a slice or all slices
            if (texture.samples === 1 && !compressed) {
                const w = 1 + Math.floor(r() * Math.min(5, texture.width));
                const h = 1 + Math.floor(r() * Math.min(5, texture.height));
                const opts = {};
                if (r() < 0.3) opts.mipLevel = 0;
                if (kind === 'volume' && r() < 0.5) opts.slice = Math.floor(r() * texture.depth);
                if (kind === 'cube' && r() < 0.5) opts.face = Math.floor(r() * 6);
                if (kind === 'array' && r() < 0.5) opts.layer = 0;
                if (r() < 0.3) opts.immediate = true;
                if (r() < 0.3) opts.data = new Uint8Array(w * h * 64 * texture.depth);
                const data = await impl.read(0, 0, w, h, opts);
                log.push(['read', data, opts.data === undefined || data === opts.data]);
            }

            // a copy from another texture of the same format
            if (r() < 0.4) {
                const source = new Texture(device, { name: `src${i}`, width, height, format, volume: kind === 'volume',
                    depth: options.depth, cubemap: kind === 'cube', arrayLength: options.arrayLength, mipmaps });
                const opts = {};
                if (r() < 0.5) opts.width = 1;
                if (r() < 0.5) opts.destX = 1;
                if (r() < 0.3) opts.sourceMipLevel = 0;
                if (kind === 'volume' && r() < 0.5) opts.slice = 0;
                if (kind === 'cube' && r() < 0.5) opts.face = 5;
                log.push(['copy', impl.copy(source, opts)]);
            }

            if (r() < 0.2) {
                impl.loseContext();
                log.push(['lost', ...textureState(texture)]);
            }
            texture.destroy();
            log.push(['destroyed', impl.gpuTexture, impl.view, impl.samplers.length, impl.viewCache.size]);
        }
    });
    await settle();
    return log;
}
for (let s = 1; s <= 150; s++) compare(`texture seed ${s}`, await textureScenario(upstream, s), await textureScenario(lane, s));

// ---- mipmap renderer ------------------------------------------------------------------------------------------

async function mipmapScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const { device } = fakeDevice(m, log, r, { floatFilterable: r() < 0.5 });
    await run(log, async () => {
        const renderer = tag(new m.WebgpuMipmapRenderer(device), 'mipmapRenderer');
        device.mipmapRenderer = renderer;
        for (let i = 0; i < 8; i++) {
            const kind = pick(r, '2d', 'cube', 'array', 'volume');
            const format = pick(r, C.PIXELFORMAT_RGBA8, C.PIXELFORMAT_RGBA16F, C.PIXELFORMAT_RGBA32F, C.PIXELFORMAT_R32F,
                C.PIXELFORMAT_RG32F, C.PIXELFORMAT_SRGBA8);
            const size = 1 + Math.floor(r() * 70);
            const texture = new Texture(device, {
                name: `mip${i}`, width: size, height: kind === 'cube' ? size : 1 + Math.floor(r() * 70), format,
                mipmaps: r() < 0.9, cubemap: kind === 'cube', volume: kind === 'volume',
                depth: kind === 'volume' ? 1 + Math.floor(r() * 9) : 1,
                arrayLength: kind === 'array' ? 1 + Math.floor(r() * 3) : undefined
            });
            const layers = kind === 'cube' ? 6 : kind === 'array' ? texture.arrayLength : 1;
            const layer = pick(r, undefined, undefined, Math.floor(r() * layers));
            const filter = pick(r, undefined, C.MIPMAPFILTER_BOX, C.MIPMAPFILTER_GAUSSIAN);
            if (perturb && i === 3) device.textureFloatFilterable = !device.textureFloatFilterable;
            device.pipeline = { gpuId: 'bound' };
            renderer.generate(texture.impl, layer, filter);
            log.push(['generated', kind, layer, filter, device.pipeline]);
        }
        renderer.destroy();
        log.push(['destroyed', renderer.pipelineCache.size]);
    });
    await settle();
    return log;
}
for (let s = 1; s <= 100; s++) compare(`mipmap seed ${s}`, await mipmapScenario(upstream, s), await mipmapScenario(lane, s));

// ---- render targets -------------------------------------------------------------------------------------------

let bufferId = 0;
const colorFormats = ['rgba8unorm', 'rgba16float', 'bgra8unorm', 'rgba8unorm-srgb', 'r32float', 'rg11b10ufloat'];
const fakeTexture = (r, log, make, props) => ({
    id: bufferId++,
    samples: 1,
    cubemap: false,
    array: false,
    volume: false,
    ...props,
    impl: {
        format: props.format,
        gpuTexture: make('userTexture', { createView: (...a) => { log.push(['userTexture.createView', ...a]); return make('view'); } }),
        createView: (desc) => { log.push(['impl.createView', desc]); return make('view'); }
    }
});

const rtState = (impl) => [impl.key, impl.initialized, impl.renderPassDescriptor, impl.assignedColorTexture,
    impl.colorAttachments.map(a => a && [a.format, a.multisampledBuffer, a.transient, a.resolveView]),
    impl.depthAttachment && [impl.depthAttachment.format, impl.depthAttachment.hasStencil,
        impl.depthAttachment.depthTexture, impl.depthAttachment.depthTextureInternal,
        impl.depthAttachment.multisampledDepthBuffer, impl.depthAttachment.multisampledDepthBufferKey ?? null,
        impl.depthAttachment.transient]];

async function renderTargetScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    bufferId = 0;
    const { device, make } = fakeDevice(m, log, r);
    await run(log, async () => {
        // depth buffers shared by several render targets, through the multi-sampled depth cache
        const sharedDepth = [0, 1].map(() => fakeTexture(r, log, make, {
            format: pick(r, 'depth24plus-stencil8', 'r32float', 'depth32float'), cubemap: r() < 0.3, array: r() < 0.2 }));
        const targets = [];
        for (let i = 0; i < 6; i++) {
            const backbuffer = r() < 0.25;
            const samples = pick(r, 1, 1, 4);
            const colorCount = backbuffer ? 0 : pick(r, 0, 1, 1, 2, 3);
            const colorBuffers = [];
            const resolveBuffers = [];
            for (let c = 0; c < colorCount; c++) {
                const dim = pick(r, '2d', '2d', 'cube', 'array', 'volume');
                const explicit = samples > 1 && r() < 0.4;
                colorBuffers.push(fakeTexture(r, log, make, {
                    format: pick(r, ...colorFormats), samples: explicit ? 4 : 1,
                    cubemap: dim === 'cube', array: dim === 'array', volume: dim === 'volume' }));
                resolveBuffers.push(explicit && r() < 0.7 ? fakeTexture(r, log, make, { format: 'rgba8unorm' }) : null);
            }
            const depthKind = pick(r, 'none', 'auto', 'shared', 'explicit');
            const depthBuffer = depthKind === 'shared' ? pick(r, ...sharedDepth) :
                depthKind === 'explicit' ? fakeTexture(r, log, make, { format: 'depth24plus-stencil8', samples: 4 }) : null;
            const rt = {
                name: `rt${i}`,
                device: r() < 0.2 ? undefined : device,
                samples,
                width: 1 + Math.floor(r() * 64),
                height: 1 + Math.floor(r() * 64),
                mipLevel: Math.floor(r() * 3),
                layer: Math.floor(r() * 4),
                slice: Math.floor(r() * 4),
                depth: depthKind === 'auto',
                depthBuffer,
                transientColor: samples > 1 && r() < 0.3,
                transientDepth: depthKind === 'auto' && r() < 0.3,
                _colorBuffers: backbuffer ? null : colorBuffers,
                getColorBuffer: c => colorBuffers[c] ?? null,
                getResolveBuffer: c => resolveBuffers[c] ?? null,
                getLayer: t => (t.cubemap || t.array ? rt.layer : 0),
                isColorBufferSrgb: c => (colorBuffers[c]?.impl.format ?? '').endsWith('srgb')
            };
            const impl = tag(new m.WebgpuRenderTarget(rt), 'renderTarget');
            impl.isBackbuffer = backbuffer;
            // the device sets the back buffer's view format before the first init
            if (backbuffer && r() < 0.7) impl.setColorAttachment(0, undefined, pick(r, 'bgra8unorm', 'rgba8unorm'));
            if (perturb && i === 2) rt.samples = samples > 1 ? 1 : 4;
            impl.init(device, rt);
            log.push(['init', ...rtState(impl)]);
            targets.push([impl, rt]);

            // frames: the back buffer texture is assigned (WebXR views included), then the pass ops set up
            for (let f = 0; f < 3; f++) {
                if (backbuffer && impl.renderPassDescriptor.colorAttachments.length) {
                    const texture = make('frameTexture', { createView: (...a) => { log.push(['frame.createView', ...a]); return make('view'); } });
                    if (r() < 0.3) {
                        device.xrColorTextureViewDescriptor = { format: 'rgba8unorm-srgb', baseArrayLayer: f % 2 };
                        device.xrColorTexture = r() < 0.7 ? texture : null;
                    } else {
                        device.xrColorTextureViewDescriptor = undefined;
                    }
                    impl.assignColorTexture(texture, pick(r, 'bgra8unorm', 'rgba8unorm', 'rgba16float'));
                }
                const ops = () => ({ clearValue: [r(), r(), r(), 1], clearValueLinear: [r(), 0, 0, 1], clear: r() < 0.5,
                    store: r() < 0.5, resolve: r() < 0.5 });
                const renderPass = {
                    colorArrayOps: Array.from({ length: 4 }, ops),
                    depthStencilOps: { clearDepthValue: r(), clearDepth: r() < 0.5, storeDepth: r() < 0.5,
                        clearStencilValue: Math.floor(r() * 256), clearStencil: r() < 0.5, storeStencil: r() < 0.5 }
                };
                impl.setupForRenderPass(renderPass, rt);
                log.push(['frame', ...rtState(impl)]);
            }
            if (r() < 0.2) impl.loseContext();
        }
        for (const [impl] of targets) {
            impl.destroy(device);
            log.push(['destroyed', ...rtState(impl)]);
        }
    });
    await settle();
    return log;
}
for (let s = 1; s <= 150; s++) compare(`render target seed ${s}`, await renderTargetScenario(upstream, s), await renderTargetScenario(lane, s));

// ---- shaders --------------------------------------------------------------------------------------------------

// The processors are shared by both runs (the lane imports upstream's); their results are fakes, logged.
const fakeFormat = (log, name) => ({ gpuId: name, destroy: () => log.push(['format.destroy', name]),
    get: n => (n === 'matrix_model' ? { name: n } : undefined) });
let processorLog = null;
let processorRng = null;
WebgpuShaderProcessorWGSL.run = (device, definition, shader) => {
    processorLog.push(['wgsl.run', shader.label, definition.vshader]);
    return { vshader: `processed ${definition.vshader}`, fshader: `processed ${definition.fshader}`,
        meshUniformBufferFormat: fakeFormat(processorLog, 'ubf'), meshBindGroupFormat: fakeFormat(processorLog, 'mesh'),
        viewBindGroupFormat: fakeFormat(processorLog, 'view'), usesMeshInstanceStorage: processorRng() < 0.5,
        meshUniformBufferEmpty: processorRng() < 0.5, attributes: { vertex_position: 'POSITION' } };
};
WebgpuShaderProcessorWGSL.runCompute = (device, cshader, definition, shader, groupIndex) => {
    processorLog.push(['wgsl.runCompute', shader.label, cshader, groupIndex]);
    return { cshader: processorRng() < 0.9 ? `processed ${cshader}` : null,
        computeBindGroupFormat: processorRng() < 0.7 ? fakeFormat(processorLog, 'reflected') : null,
        computeUniformBufferFormat: fakeFormat(processorLog, 'reflectedUbf') };
};
WebgpuShaderProcessorWGSL.getWorkgroupSize = (code, entryPoint) => {
    processorLog.push(['wgsl.getWorkgroupSize', code, entryPoint]);
    return processorRng() < 0.8 ? [8, 8, 1] : undefined;
};
ShaderProcessorGLSL.run = (device, definition, shader) => {
    processorLog.push(['glsl.run', shader.label]);
    return { vshader: `glsl ${definition.vshader}`, fshader: `glsl ${definition.fshader}`,
        meshUniformBufferFormat: fakeFormat(processorLog, 'glslUbf'), meshBindGroupFormat: fakeFormat(processorLog, 'glslMesh'),
        viewBindGroupFormat: fakeFormat(processorLog, 'glslView'), attributes: { a: 1 } };
};

async function shaderScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    processorLog = log;
    processorRng = r;
    const { device } = fakeDevice(m, log, r);
    await run(log, async () => {
        for (let i = 0; i < 10; i++) {
            const kind = pick(r, 'wgsl', 'wgsl-processed', 'compute', 'glsl', 'glsl-raw');
            const definition = { shaderLanguage: kind.startsWith('glsl') ? pick(r, C.SHADERLANGUAGE_GLSL, undefined) : C.SHADERLANGUAGE_WGSL };
            if (kind === 'wgsl' || kind === 'wgsl-processed') {
                if (r() < 0.9) definition.vshader = `vs${i}`;
                if (r() < 0.9) definition.fshader = `fs${i}`;
                definition.meshUniformBufferFormat = r() < 0.5 ? fakeFormat(log, `rawUbf${i}`) : undefined;
                definition.meshBindGroupFormat = fakeFormat(log, `rawMesh${i}`);
            }
            if (kind === 'wgsl-processed' || kind.startsWith('glsl') && kind !== 'glsl-raw') definition.processingOptions = {};
            if (kind.startsWith('glsl')) { definition.vshader = `gv${i}`; definition.fshader = `gf${i}`; }
            if (kind === 'compute') {
                definition.cshader = `cs${i % 3}`;
                if (r() < 0.5) definition.computeEntryPoint = pick(r, 'main', 'other');
                if (r() < 0.5) definition.computeBindGroupFormat = fakeFormat(log, `caller${i}`);
                definition.computeUniformBufferFormats = r() < 0.5 ? { u: 1 } : undefined;
            }
            const glslMode = pick(r, 'missing', 'ok', 'throws');
            device.glslang = glslMode === 'missing' ? undefined : {
                compileGLSL: (src, type) => {
                    log.push(['compileGLSL', src, type]);
                    if (glslMode === 'throws') throw Object.assign(new Error('bad'), { stack: 'fixed stack' });
                    return `spirv ${src}`;
                }
            };
            device.twgsl = r() < 0.9 ? { convertSpirV2WGSL: (spirv) => { log.push(['convert', spirv]); return `wgsl ${spirv}`; } } : null;
            if (perturb) { definition.vshader = 'perturbed'; definition.cshader = 'perturbed'; }
            const shader = { device, definition, label: `shader${i}`, name: `shader${i}`, ready: false, failed: false };
            const impl = tag(new m.WebgpuShader(shader), 'shader');
            log.push(['created', kind, shader.ready, shader.failed, shader.meshUniformBufferFormat,
                shader.meshBindGroupFormat, shader.viewBindGroupFormat, shader.usesMeshInstanceStorage,
                shader.meshUniformBufferEmpty, shader.attributes, impl.vertexEntryPoint, impl.fragmentEntryPoint,
                impl.computeEntryPoint, impl.computeBindGroupFormat, impl.computeUniformBufferFormats,
                impl.computeReflectedGroupIndex, impl.computeReflectedBindGroupFormat,
                impl.computeReflectedUniformBufferFormat]);
            if (kind === 'compute') {
                log.push(['compute', impl.computeKey, impl.computeKey, impl.computeWorkgroupSize, impl.computeWorkgroupSize,
                    impl.getComputeShaderModule()]);
            } else if (!shader.failed) {
                // a failed shader is never given modules (upstream's code is then undefined, the lane's null)
                log.push(['code', impl.vertexCode ?? null, impl.fragmentCode ?? null, impl.getVertexShaderModule(),
                    impl.getFragmentShaderModule(), impl.debugReadsUniform(shader, 'matrix_model'),
                    impl.debugReadsUniform(shader, 'other')]);
            }
            impl.loseContext();
            impl.restoreContext(device, shader);
            impl.destroy(shader);
            log.push(['destroyed', impl.vertexCode ?? null, impl.fragmentCode ?? null]);
        }
    });
    await settle();
    return log;
}
for (let s = 1; s <= 100; s++) compare(`shader seed ${s}`, await shaderScenario(upstream, s), await shaderScenario(lane, s));

// ---- mutation check -----------------------------------------------------------------------------------------

compare('perturbed texture', await textureScenario(upstream, 5), await textureScenario(lane, 5, true), { expectDiff: true });
compare('perturbed mipmap renderer', await mipmapScenario(upstream, 5), await mipmapScenario(lane, 5, true), { expectDiff: true });
compare('perturbed render target', await renderTargetScenario(upstream, 5), await renderTargetScenario(lane, 5, true), { expectDiff: true });
compare('perturbed shader', await shaderScenario(upstream, 5), await shaderScenario(lane, 5, true), { expectDiff: true });

if (failures) {
    console.log(`webgpu c: ${failures} FAILED`);
    process.exit(1);
}
console.log(`webgpu c: upstream and lane agree (${total} entries)`);
