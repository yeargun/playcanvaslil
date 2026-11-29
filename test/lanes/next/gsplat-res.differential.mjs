// Differential test: the splat formats, streams and resources (scene/gsplat), upstream vs the lane's native ports.
//
// GSplatFormat (random stream sets on GLSL and WGSL devices: hash, stream groups, every declaration generator,
// bind formats, extra-stream add/remove with duplicates, data format, the two factory formats), GSplatStreams
// (texture sizes, sync after extra streams, resize, instance streams), GSplatResource (random PLY data with 0-3 SH
// bands, linear/activated/logit opacity: texture bytes, centers, bounds, material setup), GSplatCompressedResource
// (12/18-float chunks, with and without SH), GSplatSogResource (stand-in SOG data, v1/v2/v3 with blind fields),
// GSplatContainer (update clamping, lazy centers, material chunks), the SOG blind helpers, ref-counted destruction
// with GSplatResourceCleanup, and the console errors along the way. Everything is logged and compared exactly
// (floats as bits, typed arrays as bytes); one perturbed input per module must be reported.
//
// node test/lanes/next/gsplat-res.differential.mjs [--build <build>]   (default test-output/slice-gsplat-res.mjs,
// from node scripts/lanes/next/build-internals.mjs --entry test/lanes/next/slice-gsplat-res.lil --name slice-gsplat-res)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/slice-gsplat-res.mjs');
const lane = await import(pathToFileURL(build).href);

const src = '../../../upstream/engine/src';
const gs = `${src}/scene/gsplat`;
const upstream = {
    ...(await import(`${gs}/gsplat-format.js`)),
    ...(await import(`${gs}/gsplat-streams.js`)),
    ...(await import(`${gs}/gsplat-resource-cleanup.js`)),
    ...(await import(`${gs}/gsplat-resource-base.js`)),
    ...(await import(`${gs}/gsplat-resource.js`)),
    ...(await import(`${gs}/gsplat-compressed-resource.js`)),
    ...(await import(`${gs}/gsplat-sog-blind.js`)),
    ...(await import(`${gs}/gsplat-sog-resource.js`)),
    ...(await import(`${gs}/gsplat-container.js`)),
    ...(await import(`${gs}/gsplat-data.js`)),
    ...(await import(`${gs}/gsplat-compressed-data.js`)),
    ...(await import(`${src}/core/shape/bounding-box.js`))
};
for (const k of Object.keys(upstream)) if (!(k in lane)) throw new Error(`lane build lacks ${k}`);
const { NullGraphicsDevice } = await import(`${src}/platform/graphics/null/null-graphics-device.js`);
const C = await import(`${src}/platform/graphics/constants.js`);
const S = await import(`${src}/scene/constants.js`);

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
const isTexture = v => v && typeof v === 'object' && typeof v.lock === 'function' && typeof v.unlock === 'function' &&
    'width' in v;
// A texture's level-0 data through its public lock/unlock (a copy; null when it has none).
const texData = (t) => {
    if (!isTexture(t)) return t;
    const d = t.lock();
    const copy = d ? d.slice() : d;
    t.unlock();
    return copy;
};
const enc = (v) => {
    if (typeof v === 'number') return `n${bits(v)}`;
    if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${v.length}]${Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')}`;
    if (isTexture(v)) return `tex(${v.name},${v.width}x${v.height},${v.format})`;
    if (v instanceof Map) return `Map{${[...v].map(([k, x]) => `${k}=${enc(x)}`).join(',')}}`;
    if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`;
    if (v === undefined || v === null || typeof v !== 'object') return `${typeof v}:${String(v)}`;
    return `{${Object.keys(v).map(k => `${k}=${enc(v[k])}`).join(',')}}`;
};
const attempt = (fn) => {
    try {
        return ['ok', fn()];
    } catch (e) {
        return ['threw', e.constructor.name];
    }
};

// Runs `fn` with console.error captured; returns [result, messages]. Debug.assert messages are dropped: the lane's
// internals build strips debug declarations (strip_debug), so only upstream would report them.
const withErrors = (fn) => {
    const messages = [];
    const original = console.error;
    console.error = (...args) => {
        const text = args.map(a => (typeof a === 'string' ? a : enc(a))).join(' ');
        if (!text.startsWith('ASSERT FAILED')) messages.push(text);
    };
    try {
        return [fn(), messages];
    } finally {
        console.error = original;
    }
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
            let at = 0;
            while (at < ea.length && ea[at] === eb[at]) at++;
            const from = Math.max(0, at - 200);
            console.log(`${what}: entry ${i} differs at ${at}\n  upstream: ${ea.slice(from, at + 300)}\n  lane:     ${eb.slice(from, at + 300)}`);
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

const glDevice = new NullGraphicsDevice({ width: 1, height: 1 });
const fakeDevice = webgpu => ({ isWebGPU: webgpu });

const formatPool = [C.PIXELFORMAT_RGBA8, C.PIXELFORMAT_RGBA16F, C.PIXELFORMAT_RGBA32F, C.PIXELFORMAT_R32U,
    C.PIXELFORMAT_RGBA32U, C.PIXELFORMAT_RG32U, C.PIXELFORMAT_RGBA16U, C.PIXELFORMAT_RGBA8I, C.PIXELFORMAT_R32I,
    C.PIXELFORMAT_R32F, C.PIXELFORMAT_RGBA16I];
const namePool = ['dataColor', 'dataCenter', 'x', 'splatSH_1to3', 'myStream', 'zeta', 'aBC', 'q_1', 'longName', 'w'];
const pick = (r, list) => list[Math.floor(r() * list.length)];

// Every stream generator and group of a format.
const describeFormat = (f, r) => {
    const all = [...f.streams, ...f.extraStreams];
    const filter = r() < 0.5 ? undefined : all.filter(() => r() < 0.6).map(s => s.name);
    const outputs = all.filter(() => r() < 0.7);
    return [
        f.hash, f.streams.map(s => s.name), f.extraStreams, f.resourceStreams.map(s => [s.name, s.format, s.storage]),
        f.instanceStreams, f.resourceStreams === f.resourceStreams,
        f.getInputDeclarations(), f.getInputDeclarations(filter), f.getReadCode(), f.getWriteCode(),
        f.getComputeInputDeclarations(Math.floor(r() * 5)), f.getComputeInputDeclarations(2, filter),
        f.getComputeBindFormats(filter).map(b => [b.name, b.visibility, b.textureDimension, b.sampleType, b.hasSampler]),
        f.getOutputDeclarations(outputs), f.getOutputStubs(outputs),
        f.getStream(pick(r, namePool)), f.getStream('nothing'), f.dataFormat, f.allowStreamRemoval
    ];
};

function formatScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    for (let n = 0; n < 12; n++) {
        const device = fakeDevice(r() < 0.5);
        const streams = [];
        const count = Math.floor(r() * 5);
        for (let i = 0; i < count; i++) {
            const s = { name: pick(r, namePool), format: pick(r, formatPool) };
            if (r() < 0.3) s.storage = r() < 0.5 ? S.GSPLAT_STREAM_INSTANCE : S.GSPLAT_STREAM_RESOURCE;
            streams.push(s);
        }
        if (perturb && streams.length) streams[0].format = C.PIXELFORMAT_RGBA32U;
        const options = { readGLSL: `glsl read ${n}`, readWGSL: r() < 0.9 ? `wgsl read ${n}` : undefined };
        log.push(withErrors(() => {
            const f = new m.GSplatFormat(device, streams, options);
            const v0 = f.extraStreamsVersion;
            const out = [describeFormat(f, r), f.streams !== streams, f.streams[0] === streams[0]];
            for (let step = 0; step < 4; step++) {
                const k = r();
                if (k < 0.5) {
                    const extra = [];
                    for (let i = Math.floor(r() * 4); i > 0; i--) {
                        const s = { name: pick(r, namePool), format: pick(r, formatPool) };
                        if (r() < 0.5) s.storage = r() < 0.5 ? S.GSPLAT_STREAM_INSTANCE : (r() < 0.5 ? null : 0);
                        extra.push(s);
                    }
                    f.addExtraStreams(r() < 0.1 ? undefined : extra);
                } else if (k < 0.8) {
                    if (r() < 0.6) f.allowStreamRemoval = true;
                    f.removeExtraStreams(namePool.filter(() => r() < 0.3));
                } else if (k < 0.9) {
                    f.setWriteCode(`write glsl ${step}`, r() < 0.5 ? `write wgsl ${step}` : undefined);
                } else {
                    f.dataFormat = pick(r, [S.GSPLATDATA_COMPACT, S.GSPLATDATA_LARGE, null]);
                }
                out.push(f.extraStreamsVersion - v0, describeFormat(f, r));
            }
            return out;
        }));
    }
    for (const webgpu of [false, true]) {
        for (const make of ['createDefaultFormat', 'createSimpleFormat']) {
            const f = m.GSplatFormat[make](fakeDevice(webgpu));
            log.push(describeFormat(f, r), f.getOutputDeclarations(f.streams));
        }
    }
    return log;
}
for (let s = 1; s <= 40; s++) compare(`format seed ${s}`, formatScenario(upstream, s), formatScenario(lane, s));

// ---- streams ------------------------------------------------------------------------------------------------

const describeTextures = textures => [...textures].map(([k, t]) => (t ? [k, t.name, t.width, t.height, t.format,
    texData(t)] : [k, enc(t)]));

function streamsScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    for (let n = 0; n < 6; n++) {
        const format = new m.GSplatFormat(glDevice, [{ name: 'a', format: pick(r, formatPool) },
            { name: 'b', format: pick(r, formatPool), storage: r() < 0.3 ? S.GSPLAT_STREAM_INSTANCE : undefined }],
        { readGLSL: 'r', readWGSL: 'r' });
        const numElements = pick(r, [1, 2, 3, 7, 100, 1000, 4097])   // no 0: see containerScenario
            + (perturb && n === 2 ? 1 : 0);
        const streams = new m.GSplatStreams(glDevice, r() < 0.3);
        streams.init(format, numElements);
        const dims = streams.textureDimensions;
        log.push([dims.x, dims.y], describeTextures(streams.textures), streams.getTexturesInOrder().map(t => t.name),
            streams.format === format);
        format.addExtraStreams([{ name: 'c', format: pick(r, formatPool) },
            { name: 'd', format: C.PIXELFORMAT_R32U, storage: S.GSPLAT_STREAM_INSTANCE }]);
        log.push(enc(streams.getTexture('c')),
            streams.getTexturesInOrder().map(t => t.name), streams.getTexture('zzz'));
        if (r() < 0.5) streams.resize(1 + Math.floor(r() * 9), 1 + Math.floor(r() * 9));
        log.push([dims.x, dims.y, streams.textureDimensions === dims], describeTextures(streams.textures));
        const created = streams.createTexture('extra', C.PIXELFORMAT_RGBA8, dims, r() < 0.5 ? new Uint8Array(dims.x * dims.y * 4).fill(7) : undefined);
        log.push(enc(created), texData(created));
        streams.syncWithFormat(null);
        streams.destroy();
        log.push(streams.textures.size);
    }
    return log;
}
for (let s = 1; s <= 20; s++) compare(`streams seed ${s}`, streamsScenario(upstream, s), streamsScenario(lane, s));

// ---- resources ----------------------------------------------------------------------------------------------

const fakeMaterial = () => {
    const params = [];
    return {
        defines: new Map(),
        shaderChunks: { glsl: new Map(), wgsl: new Map() },
        setParameter(name, value) { params.push([name, value]); },
        params
    };
};

const describeResource = (res, r) => {
    const material = fakeMaterial();
    const modifier = pick(r, [undefined, null, { code: 'modify()' }, { code: '' }]);
    res.configureMaterial(material, modifier, 'decls');
    return [
        res.numSplats, res.centers, res.hasCenters, [res.aabb.center.x, res.aabb.center.y, res.aabb.center.z],
        [res.aabb.halfExtents.x, res.aabb.halfExtents.y, res.aabb.halfExtents.z], res.format.hash,
        res.format.streams, res.textureDimensions.x, res.textureDimensions.y, describeTextures(res.streams.textures),
        res.getTexture('nope'), res.extras, res.supportsWorkBufferGeometry, res.antiAlias, res.refCount,
        material.defines, material.shaderChunks.glsl, material.params, res.parameters, res.centersVersion
    ];
};

const plyNames = shBands => ['x', 'y', 'z', 'rot_0', 'rot_1', 'rot_2', 'rot_3', 'scale_0', 'scale_1', 'scale_2',
    'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', ...Array.from({ length: [0, 9, 24, 45][shBands] }, (_, i) => `f_rest_${i}`)];

const randValue = (r, name) => {
    const k = r();
    if (k < 0.03) return 0;
    if (k < 0.04) return -0;
    if (name.startsWith('scale')) return (r() - 0.7) * 6;
    if (name.startsWith('f_rest') && k < 0.2) return 0;
    return (r() - 0.5) * 4;
};

// Column storages for one random PLY splat set, shared by both implementations' data objects.
function plyColumns(r, perturb) {
    const n = 1 + Math.floor(r() * 300);
    const shBands = Math.floor(r() * 4);
    const names = plyNames(shBands);
    const linear = r() < 0.3;
    if (linear) names.push('opacity_linear');
    const zeroSh = r() < 0.2;
    const cols = names.map((name) => {
        const a = new Float32Array(n);
        for (let i = 0; i < n; i++) a[i] = zeroSh && name.startsWith('f_rest') && i % 3 === 0 ? 0 : randValue(r, name);
        if (name === 'opacity_linear') for (let i = 0; i < n; i++) a[i] = r() * 2;
        return a;
    });
    if (perturb) cols[3][0] += 0.25;
    return { n, names, cols, activated: r() < 0.3, extras: r() < 0.5 ? { custom: n } : undefined };
}

const makePly = (m, ply) => {
    const data = new m.GSplatData([{
        name: 'vertex', count: ply.n,
        properties: ply.names.map((name, i) => ({ type: 'float', name, storage: ply.cols[i].slice(), byteSize: 4 }))
    }]);
    data.activated = ply.activated;
    if (ply.extras) data.extras = ply.extras;
    return data;
};

function resourceScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    for (let n = 0; n < 3; n++) {
        const ply = plyColumns(r, perturb && n === 1);
        const prepare = r() < 0.7 ? undefined : { prepareCenters: r() < 0.5 };
        log.push(withErrors(() => {
            const res = new m.GSplatResource(glDevice, makePly(m, ply), prepare);
            return [res.shBands, describeResource(res, r), res.instantiate()];
        }));
    }
    return log;
}
for (let s = 1; s <= 40; s++) compare(`resource seed ${s}`, resourceScenario(upstream, s), resourceScenario(lane, s));

function compressedScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    for (let n = 0; n < 3; n++) {
        const numSplats = 1 + Math.floor(r() * 900);
        const numChunks = Math.ceil(numSplats / 256);
        const chunkSize = r() < 0.5 ? 12 : 18;
        const data = new m.GSplatCompressedData();
        data.numSplats = numSplats;
        data.chunkData = new Float32Array(numChunks * chunkSize).map(() => (r() - 0.5) * 8);
        if (perturb && n === 0) data.chunkData[1] += 1;
        data.vertexData = new Uint32Array(numSplats * 4).map(() => Math.floor(r() * 4294967296));
        data.shBands = r() < 0.5 ? 3 : 0;
        if (data.shBands) {
            for (const k of ['shData0', 'shData1', 'shData2']) data[k] = new Uint8Array(numSplats * 16).map(() => Math.floor(r() * 256));
        }
        const res = new m.GSplatCompressedResource(glDevice, data);
        log.push(res.chunks, res.evalChunkTextureSize(numChunks), describeResource(res, r));
    }
    return log;
}
for (let s = 1; s <= 30; s++) compare(`compressed seed ${s}`, compressedScenario(upstream, s), compressedScenario(lane, s));

// A stand-in SOG data object (textures are recorded fakes).
function sogData(r, perturb) {
    const released = [];
    const tex = name => ({ name, width: 8, height: 4, setReleaseSourceAfterUpload() { released.push(name); } });
    const version = pick(r, [undefined, 1, 2, 3]);
    const blindTypes = ['u8', 'u16', 'f16', 'unorm8', 'unorm16', 'u24', 'f32', 'u32'];
    const blind = [];
    if (version === 3 && r() < 0.7) {
        for (let t = Math.floor(r() * 3) + 1; t > 0; t--) {
            const fields = [];
            for (let f = Math.floor(r() * 3); f >= 0; f--) {
                const field = { name: pick(r, ['weight', 'seg-id', 'a b', '_x_', 'id9']) + f, type: pick(r, blindTypes) };
                if (r() < 0.4) field.range = [r() < 0.3 ? 0 : (r() - 0.5) * 3, pick(r, [1, 2, 1e21, 2.5])];
                fields.push(field);
            }
            blind.push({ files: ['b.webp'], fields });
        }
    }
    const range = () => (r() < 0.7 ? { mins: [r(), r(), r()], maxs: [r() + 1, r() + 1, r() + 1] } : undefined);
    const meta = { version, means: range(), scales: range(), sh0: range(), shN: range(), blind,
        extras: r() < 0.5 ? { e: 1 } : undefined };
    if (perturb) meta.means = { mins: [9], maxs: [9] };
    const data = {
        meta, numSplats: 32, shBands: pick(r, [0, 0, 3]), blind: blind.map((_, i) => tex(`blind${i}`)),
        means_l: r() < 0.9 ? tex('means_l') : undefined, means_u: tex('means_u'), quats: tex('quats'), scales: tex('scales'),
        sh0: tex('sh0'), sh_labels: tex('sh_labels'), sh_centroids: tex('sh_centroids'),
        codebookTexture: r() < 0.9 ? tex('codebook') : undefined,
        getCenters: () => new Float32Array([1, 2, 3]),
        destroy: () => released.push('data destroyed'),
        calcAabb: (box) => { box.center.set(1, 2, 3); box.halfExtents.set(4, 5, 6); }
    };
    return { data, released };
}

function sogScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    for (let n = 0; n < 4; n++) {
        const { data, released } = sogData(r, perturb && n === 2);
        log.push(withErrors(() => {
            const res = new m.GSplatSogResource(glDevice, data);
            const out = [describeResource(res, r)];
            res.releaseTextureSources();
            res.incRefCount();
            res.destroy();
            out.push(released, res.streams.textures.size);
            m.GSplatResourceCleanup.process(glDevice);
            out.push(res.streams.textures.size);
            res.decRefCount();
            m.GSplatResourceCleanup.process(glDevice);
            out.push(res.streams.textures.size, res.refCount);
            return out;
        }));
    }
    const sog = Object.assign(Object.create(m.GSplatSogResource.prototype), { gsplatData: { meta: { version: 3, extras: 5 } } });
    log.push(sog.extras, m.GSplatResourceBase.instanceSize);
    return log;
}
for (let s = 1; s <= 40; s++) compare(`sog seed ${s}`, sogScenario(upstream, s), sogScenario(lane, s));

function containerScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    for (let n = 0; n < 4; n++) {
        const maxSplats = pick(r, [1, 5, 64, 1000]);   // 0 gives NaN-height textures, which the native Texture stores as 0
        const format = r() < 0.5 ? m.GSplatFormat.createDefaultFormat(glDevice) : m.GSplatFormat.createSimpleFormat(glDevice);
        if (r() < 0.3) format.addExtraStreams([{ name: 'extra', format: C.PIXELFORMAT_R32U, storage: S.GSPLAT_STREAM_INSTANCE }]);
        const c = new m.GSplatContainer(glDevice, maxSplats, format);
        const out = [c.maxSplats, c.numSplats, c.hasCenters, c.centersVersion, c.gsplatData.numSplats,
            c.gsplatData.getCenters()];
        out.push(c.centers, c.centersVersion, c.centers === c.centers, c.centersVersion);
        for (let step = 0; step < 4; step++) {
            const value = pick(r, [undefined, -3, 0, 2.5, 7, 1e9, NaN]);
            if (r() < 0.5) c.update(value);
            else c.update(value, r() < 0.5);
            out.push(c.numSplats, c.centersVersion);
        }
        if (perturb && n === 1) c.update(1);
        if (r() < 0.3) c.aabb = new m.BoundingBox();
        c.ensureMesh();
        out.push(c.mesh.aabb.center.x, c.mesh.aabb.halfExtents.y, c.mesh.vertexBuffer.numVertices, c.mesh.indexBuffer[0].numIndices);
        c.ensureMesh();
        c.releaseMesh();
        out.push(c.mesh !== null);
        c.releaseMesh();
        out.push(c.mesh, describeResource(c, r));
        c.destroy();
        out.push(c.streams.textures.size);
        log.push(out);
    }
    return log;
}
for (let s = 1; s <= 20; s++) compare(`container seed ${s}`, containerScenario(upstream, s), containerScenario(lane, s));

// ---- SOG blind fields ---------------------------------------------------------------------------------------

function blindScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const names = ['weight', 'seg-id', '_a', '-b-c-', '_', 'x__y', 'é', 'a.b', '', '__', '9z', 'a b_'];
    const types = ['u8', 'u16', 'u24', 'u32', 'f16', 'f32', 'unorm8', 'unorm16', 'u9', 'x', 'unormX'];
    for (let n = 0; n < 10; n++) {
        const blind = [];
        for (let t = Math.floor(r() * 4); t > 0; t--) {
            const fields = [];
            for (let f = Math.floor(r() * 4); f > 0; f--) {
                const field = { name: pick(r, names), type: pick(r, types) };
                if (r() < 0.4) field.range = [pick(r, [0, -1, 0.5, 1e-7, 3]), pick(r, [1, 2, 1e21, 0.25, -0])];
                fields.push(field);
            }
            blind.push({ files: [], fields });
        }
        if (perturb && n === 3) blind.push({ files: [], fields: [{ name: 'p', type: 'u8' }] });
        const meta = r() < 0.1 ? {} : { blind };
        log.push(withErrors(() => {
            const fields = m.parseBlindFields(meta);
            return [fields, m.blindAccessors(fields, false), m.blindAccessors(fields, true)];
        }));
    }
    return log;
}
for (let s = 1; s <= 40; s++) compare(`blind seed ${s}`, blindScenario(upstream, s), blindScenario(lane, s));

// ---- mutation check -----------------------------------------------------------------------------------------

compare('perturbed format', formatScenario(upstream, 3), formatScenario(lane, 3, true), { expectDiff: true });
compare('perturbed streams', streamsScenario(upstream, 3), streamsScenario(lane, 3, true), { expectDiff: true });
compare('perturbed resource', resourceScenario(upstream, 3), resourceScenario(lane, 3, true), { expectDiff: true });
compare('perturbed compressed', compressedScenario(upstream, 3), compressedScenario(lane, 3, true), { expectDiff: true });
compare('perturbed sog', sogScenario(upstream, 3), sogScenario(lane, 3, true), { expectDiff: true });
compare('perturbed container', containerScenario(upstream, 3), containerScenario(lane, 3, true), { expectDiff: true });
compare('perturbed blind', blindScenario(upstream, 3), blindScenario(lane, 3, true), { expectDiff: true });

if (failures) {
    console.log(`gsplat resources: ${failures} FAILED`);
    process.exit(1);
}
console.log(`gsplat resources: upstream and lane agree (${total} entries)`);
