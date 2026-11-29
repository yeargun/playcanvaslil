// Differential test: the gsplat octree, octree resource, world state, SOG data, sorter and small unified modules,
// upstream vs the lane's native ports, same inputs.
//
// GSplatOctree (random flat and hierarchical manifests, then random sequences of reference counts, polls, loads,
// requests from string and object requesters with tied and NaN priorities, withdrawals, cooldown ticks with
// repeated and omitted tokens, anti-aliasing and the environment, against a scripted asset loader),
// GSplatOctreeResource, GSplatWorldState (sequences of states over one allocator and allocation map, splats with
// and without intervals, growth, shrinking, fragmentation), GSplatSogData (v1, v2 with null codebook entries, v3;
// iterator reads with every output subset, decompress, bounds), GSplatSorter (a fake Worker and device: messages,
// remapping, camera, device restore, destroy), GSplatHybridRendererScratch, GSplatAssetLoaderBase, CACHE_STRIDE
// and GsplatAllocId. Every result is logged and compared exactly (floats as bits, typed arrays as bytes); one
// perturbed input per module must be reported.
//
// node test/lanes/next/gsplat-oct.differential.mjs [--build <slice build>]   (default test-output/slice-gsplat-oct.mjs,
// from node scripts/lanes/next/build-internals.mjs --entry test/lanes/next/slice-gsplat-oct.lil --name slice-gsplat-oct)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/slice-gsplat-oct.mjs');
const lane = await import(pathToFileURL(build).href);

const src = '../../../upstream/engine/src';
const upstream = {
    ...(await import(`${src}/scene/gsplat-unified/gsplat-octree.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-octree.resource.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-world-state.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-projector-constants.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-asset-loader-base.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-hybrid-renderer-scratch.js`)),
    ...(await import(`${src}/scene/gsplat-unified/gsplat-alloc-id.js`)),
    ...(await import(`${src}/scene/gsplat/gsplat-sorter.js`)),
    ...(await import(`${src}/scene/gsplat/gsplat-sog-data.js`)),
    ...(await import(`${src}/core/block-allocator.js`)),
    ...(await import(`${src}/core/event-handler.js`)),
    ...(await import(`${src}/core/math/vec3.js`)),
    ...(await import(`${src}/core/math/vec4.js`)),
    ...(await import(`${src}/core/math/quat.js`)),
    ...(await import(`${src}/core/shape/bounding-box.js`))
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
    if (v instanceof ArrayBuffer) return `ArrayBuffer${Buffer.from(v).toString('base64')}`;
    if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${v.length}]${Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')}`;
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
const attemptAsync = async (fn) => {
    try {
        return ['ok', await fn()];
    } catch (e) {
        return ['threw', e.constructor.name];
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
            console.log(`${what}: entry ${i} differs\n  upstream: ${ea.slice(0, 600)}\n  lane:     ${eb.slice(0, 600)}`);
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
const pick = (r, ...vs) => vs[Math.floor(r() * vs.length)];

// ---- small modules ------------------------------------------------------------------------------------------

{
    const run = (m) => {
        const ids = [m.GsplatAllocId.get(), m.GsplatAllocId.get()];
        const base = new m.GSplatAssetLoaderBase();
        const error = console.error;
        console.error = () => {};
        const log = [m.CACHE_STRIDE, ids[1] - ids[0], base.dequeue('a'), base.getResource('a'), base.load('a', 1),
            base.unload('a'), base.destroy()];
        console.error = error;
        class Sub extends m.GSplatAssetLoaderBase { dequeue(url) { return url === 'x'; } }
        log.push(new Sub().dequeue('x'), new Sub().dequeue('y'));
        return log;
    };
    compare('constants, alloc id and loader base', run(upstream), run(lane));
}

function scratchScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const device = {
        buffers: new Set(),
        _vram: { sb: 0 },
        createBufferImpl(usage) {
            log.push('impl', usage);
            return { allocate(d, size) { log.push('allocate', size); }, destroy() { log.push('destroy'); } };
        }
    };
    const scratch = new m.GSplatHybridRendererScratch(device);
    for (let i = 0; i < 20; i++) {
        const capacity = Math.floor(r() * 5000) + (perturb && i >= 5 ? 100000 : 0);
        if (r() < 0.1) {
            scratch.destroy();
            log.push('destroyed', scratch.compactedSplatIds);
        } else {
            const buffer = scratch.ensureCompactedSplatIds(capacity);
            log.push(buffer === scratch.compactedSplatIds, buffer?.byteSize, buffer?.bufferUsage, device.buffers.size,
                device._vram.sb);
        }
    }
    return log;
}
for (let s = 1; s <= 30; s++) compare(`hybrid scratch seed ${s}`, scratchScenario(upstream, s), scratchScenario(lane, s));

// ---- octree -------------------------------------------------------------------------------------------------

function manifest(r) {
    const lodLevels = 1 + Math.floor(r() * 4);
    const files = 1 + Math.floor(r() * 6);
    const cursor = new Array(files * lodLevels).fill(0);
    const node = (depth) => {
        const bound = { min: [r() * 10, r() * 10, r() * 10], max: [10 + r() * 10, 10 + r() * 10, 10 + r() * 10] };
        if (depth === 0 || r() < 0.2) {
            const lods = [];
            for (let level = 0; level < lodLevels; level++) {
                if (r() < 0.1) { lods.push(undefined); continue; }
                const file = Math.floor(r() * files);
                const count = r() < 0.1 ? 0 : Math.floor(r() * 3000 / (level + 1));
                const c = file * lodLevels + level;
                const lod = { file, offset: cursor[c], count };
                if (lod.offset === 0 && r() < 0.5) delete lod.offset;
                cursor[c] += count;
                lods.push(lod);
            }
            return { bound, lods };
        }
        const children = [];
        const n = 1 + Math.floor(r() * 4);
        for (let i = 0; i < n; i++) children.push(node(depth - 1));
        return { bound, children };
    };
    const filenames = [];
    for (let i = 0; i < files; i++) filenames.push(pick(r, `f${i}.sog`, `sub/f${i}.sog`, `/abs/f${i}.sog`, `https://cdn.x/f${i}.sog`));
    const data = { lodLevels, tree: node(1 + Math.floor(r() * 3)), filenames };
    if (r() < 0.5) data.environment = pick(r, 'env.sog', '/root/env.sog', '');
    if (r() < 0.3) data.model = pick(r, 'antialiased', 'other');
    return data;
}

// A hierarchical manifest written directly: levels per node, lods objects with string keys.
function hierarchical(r) {
    const lodLevels = 1 + Math.floor(r() * 3);
    const files = 1 + Math.floor(r() * 4);
    const node = (depth, level) => {
        const bound = { min: [-r() * 5, -r() * 5, -r() * 5], max: [r() * 5, r() * 5, r() * 5] };
        const lods = {};
        if (r() < 0.9) lods[level] = { file: Math.floor(r() * files), offset: Math.floor(r() * 100), count: pick(r, 0, 5, 40, 300) };
        const out = { bound, level, lods };
        if (r() < 0.1) delete out.lods;
        if (depth > 0 && level > 0) out.children = Array.from({ length: 1 + Math.floor(r() * 3) }, () => node(depth - 1, level - 1));
        return out;
    };
    const filenames = Array.from({ length: files }, (_, i) => `h${i}.sog`);
    return { lodLevels, hierarchical: true, filenames,
        tree: { bound: { min: [-5, -5, -5], max: [5, 5, 5] }, children: Array.from({ length: 1 + Math.floor(r() * 3) }, () => node(3, lodLevels - 1)) } };
}

// A scripted asset loader: what it returns is decided by its own random sequence, the same on both sides.
function makeLoader(seed, log, lazy) {
    const r = rng(seed);
    const ready = new Set();
    const loader = {
        load(...args) { log.push('load', ...args.map(a => (typeof a === 'number' ? a : String(a))), args.length); if (r() < 0.6) ready.add(args[0]); },
        dequeue(url) { const v = r() < 0.4; log.push('dequeue', url, v); return v ? 1 : 0; },
        unload(url) { log.push('unload', url); ready.delete(url); },
        getResource(url) {
            log.push('get', url);
            if (!ready.has(url)) return undefined;
            const res = { url, antiAlias: undefined };
            if (r() < 0.5) res.releaseTextureSources = () => log.push('release', url);
            return res;
        },
        destroy() { log.push('loader destroyed'); }
    };
    if (lazy) delete loader.destroy;
    return loader;
}

const octreeState = (o) => [o.files, o.lodLevels, o.environmentUrl, o.nodes.map(n => [n.lods, n.bounds.getMin(), n.bounds.getMax(), n.boundingSphere]),
    o.nodeBoundsMinMax, o.parentIndex, o.childStart, o.childCount, o.nodeLevel, o.nodeSplats, o.childrenSplats, o.loadedBelow,
    o.fileRefCounts, o.cooldownTicks, o.destroyed, o.antiAlias];
const dynamicState = o => [[...o.cooldowns], [...o.fileResources.keys()], [...o.fileResources.values()].map(v => v.antiAlias),
    o.fileRefCounts, o.loadedBelow, o.environmentResource?.url ?? null, o.environmentRefCount, o.cooldownTicks];

function octreeScenario(m, seed, perturb) {
    const r = rng(seed);
    const data = r() < 0.3 ? hierarchical(r) : manifest(r);
    const url = pick(r, '/scene/lod-meta.json', 'scene/lod-meta.json', 'lod-meta.json', 'https://x.y/a/lod-meta.json');
    const log = [];
    const built = attempt(() => new m.GSplatOctree(url, structuredClone(data)));
    if (built[0] !== 'ok') return [built];
    const octree = built[1];
    log.push(octreeState(octree));
    if (r() < 0.3) return log;
    octree.assetLoader = makeLoader(seed, log, r() < 0.2);
    const fileCount = octree.files.length;
    const requesters = ['a', 'b', { id: 1 }, { id: 2 }];
    const reqObj = requesters.map(x => x);
    const refs = new Int32Array(fileCount);
    const steps = 30 + Math.floor(r() * 50);
    for (let step = 0; step < steps; step++) {
        const k = r();
        const f = Math.floor(r() * fileCount);
        if (perturb && step === 10) octree.cooldownTicks++;
        if (k < 0.1) {
            octree.incRefCount(f); refs[f]++;
        } else if (k < 0.18) {
            if (refs[f] > 0) { octree.decRefCount(f, pick(r, 0, 1, 3, 100)); refs[f]--; }
        } else if (k < 0.28) {
            log.push('poll', octree.pollFileResource(f));
        } else if (k < 0.34) {
            octree.ensureFileResource(f);
        } else if (k < 0.5) {
            const requests = new Map();
            const n = Math.floor(r() * (fileCount + 1));
            for (let i = 0; i < n; i++) requests.set(Math.floor(r() * fileCount), pick(r, 0, 1, 1, 2.5, -3, NaN, r()));
            octree.submitRequests(reqObj[Math.floor(r() * reqObj.length)], requests);
        } else if (k < 0.56) {
            octree.removeRequests(reqObj[Math.floor(r() * reqObj.length)], r() < 0.5);
        } else if (k < 0.7) {
            octree.flushRequests();
        } else if (k < 0.8) {
            const token = pick(r, undefined, 1, 2, step, step);
            if (token === undefined) octree.updateCooldownTick(pick(r, 1, 2, 5));
            else octree.updateCooldownTick(pick(r, 1, 2, 5), token);
        } else if (k < 0.84) {
            octree.antiAlias = r() < 0.5;
            log.push('aa', octree.antiAlias);
        } else if (k < 0.88) {
            octree.unloadResource(f);
        } else if (k < 0.92) {
            octree.incEnvironmentRefCount();
            octree.ensureEnvironmentResource();
        } else if (k < 0.95) {
            if (octree.environmentRefCount > 0) octree.decEnvironmentRefCount();
        } else if (k < 0.97) {
            octree.ensureEnvironmentResource();
        } else {
            log.push('getFile', octree.getFileResource(f)?.url);
        }
        log.push(dynamicState(octree));
    }
    if (r() < 0.5) log.push(attempt(() => octree.destroy()), octree.destroyed, octree.assetLoader, octree.fileResources.size, octree.cooldowns.size);
    return log;
}
for (let s = 1; s <= 400; s++) compare(`octree seed ${s}`, octreeScenario(upstream, s), octreeScenario(lane, s));

function resourceScenario(m, seed, perturb) {
    const r = rng(seed);
    const data = manifest(r);
    data.tree.bound = { min: [-r(), -r(), -r()], max: [r(), r(), r()] };
    if (r() < 0.5) data.extras = { k: r() };
    const res = new m.GSplatOctreeResource('/a/lod-meta.json', structuredClone(data), makeLoader(seed, [], false));
    const log = [res.aabb.center, res.aabb.halfExtents, res.antiAlias, res.octree.antiAlias, res.data.tree, res.extras,
        res.numSplats, res.numSplats, res.centersVersion];
    res.antiAlias = perturb ? !res.antiAlias : res.antiAlias;
    res.antiAlias = !res.antiAlias;
    log.push(res.antiAlias, res.octree.antiAlias);
    res.destroy();
    log.push(res.octree, res.antiAlias = true, res.antiAlias);
    return log;
}
for (let s = 1; s <= 100; s++) compare(`octree resource seed ${s}`, resourceScenario(upstream, s), resourceScenario(lane, s));

// ---- world state --------------------------------------------------------------------------------------------

function worldScenario(m, seed, perturb) {
    const r = rng(seed);
    const allocator = new m.BlockAllocator(pick(r, 0, 100, 5000), pick(r, 1.1, 1.5));
    const allocationMap = new Map();
    const device = { maxTextureSize: 1 << 20 };
    const log = [];
    const placements = 1 + Math.floor(r() * 5);
    let nextId = 1;
    const ids = [];
    for (let i = 0; i < 40; i++) ids.push(nextId++);
    let version = 0;
    const states = [];
    for (let step = 0; step < 25; step++) {
        const splats = [];
        const n = r() < 0.1 ? 0 : Math.floor(r() * 8);
        for (let i = 0; i < n; i++) {
            const splat = {
                allocId: ids[Math.floor(r() * ids.length)],
                activeSplats: pick(r, 0, 10, 100, Math.floor(r() * 1000)),
                parentPlacementId: Math.floor(r() * placements),
                numBoundsEntries: Math.floor(r() * 10),
                boundsBaseIndex: -1,
                intervals: [],
                intervalAllocIds: [],
                layouts: [],
                setLayout(offsets) { this.layouts.push(offsets.slice()); },
                destroy() { log.push('splat destroyed'); }
            };
            if (r() < 0.5) {
                const k = 1 + Math.floor(r() * 4);
                let at = 0;
                for (let j = 0; j < k; j++) {
                    const start = at + Math.floor(r() * 50);
                    const end = start + Math.floor(r() * 200);
                    splat.intervals.push(start, end);
                    at = end;
                    if (r() < 0.95) splat.intervalAllocIds.push(ids[Math.floor(r() * ids.length)]);
                }
            }
            splats.push(splat);
        }
        if (perturb && step === 6 && splats.length) splats[0].activeSplats += 1;
        const state = new m.GSplatWorldState(device, version++, splats, allocator, allocationMap);
        log.push(state.version, state.textureSize, state.totalActiveSplats, state.totalIntervals, state.fullRebuild,
            state.needsUpload.map(s => splats.indexOf(s)), [...state.needsUploadIds], [...state.allocIdToSplat].map(([k, v]) => [k, splats.indexOf(v)]),
            state.boundsGroups.map(g => [splats.indexOf(g.splat), g.boundsBaseIndex, g.numBoundsEntries]),
            splats.map(s => [s.boundsBaseIndex, s.layouts]), [...allocationMap].map(([k, b]) => [k, b.offset, b.size]),
            allocator.capacity, state.sortedBefore, state.sortParametersSet, state.pendingReleases.length);
        states.push(state);
        if (r() < 0.2) states.shift().destroy();
    }
    return log;
}
for (let s = 1; s <= 300; s++) compare(`world state seed ${s}`, worldScenario(upstream, s), worldScenario(lane, s));

// ---- SOG data -----------------------------------------------------------------------------------------------

const texture = (r, count, width, extra = {}) => {
    const bytes = new Uint8Array(width * Math.ceil(count / width) * 4);
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(r() * 256);
    return { _levels: [bytes], width, height: Math.ceil(count / width), ...extra };
};
const readable = (tex) => {
    const level = tex._levels[0];
    tex._levels = [null];
    tex.device = { isNull: false };
    tex.read = () => Promise.resolve(level.slice());
    return tex;
};

function sogInput(seed) {
    const r = rng(seed);
    const version = pick(r, 1, 2, 3);
    const count = 1 + Math.floor(r() * 300);
    const width = pick(r, 1, 7, 64, 512);
    const codebook = () => {
        const cb = Array.from({ length: 256 }, () => (r() - 0.5) * 8);
        if (version === 2 && r() < 0.5) cb[0] = null;
        return cb;
    };
    const ranges = n => ({ mins: Array.from({ length: n }, () => -r() * 3), maxs: Array.from({ length: n }, () => r() * 3) });
    const shBands = pick(r, 0, 0, 1, 2, 3, ...(version === 3 ? [4] : []));
    const meta = { version, means: ranges(3) };
    if (version >= 2) {
        meta.scales = { codebook: codebook() };
        meta.sh0 = { codebook: codebook() };
        if (shBands) meta.shN = { codebook: codebook() };
    } else {
        meta.scales = ranges(3);
        meta.sh0 = ranges(4);
        if (shBands) meta.shN = { mins: -r(), maxs: r() };
    }
    if (version === 3 && r() < 0.6) meta.opacity = pick(r, { max: 1.6 }, { max: 0.5 }, {});
    if (r() < 0.3) meta.extras = { tag: seed };
    const palette = Math.max(1, Math.floor(r() * 300));
    const coeffs = [0, 3, 8, 15, 24][shBands];
    const tex = {
        means_l: texture(r, count, width), means_u: texture(r, count, width), quats: texture(r, count, width),
        scales: texture(r, count, width), sh0: texture(r, count, width)
    };
    if (version < 3) for (let i = 3; i < tex.quats._levels[0].length; i += 4) tex.quats._levels[0][i] = 252 + Math.floor(r() * 5);
    if (shBands) {
        const labels = texture(r, count, width);
        const L = labels._levels[0];
        for (let i = 0; i < L.length; i += 4) {
            const n = Math.floor(r() * palette);
            L[i] = n & 255; L[i + 1] = (n >> 8) & 255; L[i + 2] = version === 3 ? 0 : L[i + 2];
        }
        tex.sh_labels = labels;
        tex.sh_centroids = texture(r, 64 * coeffs * Math.ceil(palette / 64), 64 * coeffs);
    }
    return { meta, count, shBands, tex, subsets: Array.from({ length: 6 }, () => Math.floor(r() * 32)) };
}

function makeSog(m, input, perturb) {
    const data = new m.GSplatSogData();
    data.meta = structuredClone(input.meta);
    data.numSplats = input.count;
    data.shBands = input.shBands;
    for (const [k, t] of Object.entries(input.tex)) data[k] = { ...t, _levels: [t._levels[0].slice()] };
    if (perturb) data.means_u._levels[0][0] ^= 1;
    return data;
}

function sogIterScenario(m, seed, perturb) {
    const input = sogInput(seed);
    const data = makeSog(m, input, perturb);
    const log = [data.isSog, m.GSplatSogData.calcBands(pick(rng(seed), 192, 512, 960, 1536, 100))];
    const aabb = new m.BoundingBox();
    data.calcAabb(aabb);
    const focal = new m.Vec3();
    data.calcFocalPoint(focal);
    log.push(aabb.center, aabb.halfExtents, focal);
    for (const mask of input.subsets) {
        const p = mask & 1 ? new m.Vec3() : null;
        const r = mask & 2 ? new m.Quat(0.1, 0.2, 0.3, 0.4) : null;
        const s = mask & 4 ? new m.Vec3() : undefined;
        const c = mask & 8 ? new m.Vec4() : null;
        const sh = mask & 16 && input.shBands ? new Float32Array(input.shBands > 3 ? 72 : 45) : null;
        const iter = data.createIter(p, r, s, c, sh);
        for (let i = 0; i < input.count; i += 1 + (i % 3)) {
            iter.read(i);
            // Documented deviation: a v2 codebook's null entry 0 (unpatched: createIter without prepareCodebook) is
            // stored as null by upstream and as 0 by the lane's float fields; arithmetic reads both as 0.
            const z = v => v ?? 0;
            log.push(p && [p.x, p.y, p.z], r && [r.x, r.y, r.z, r.w], s && [z(s.x), z(s.y), z(s.z)],
                c && [z(c.x), z(c.y), z(c.z), c.w], sh);
        }
    }
    return log;
}
for (let s = 1; s <= 200; s++) compare(`sog iterator seed ${s}`, sogIterScenario(upstream, s), sogIterScenario(lane, s));

async function sogDecompressScenario(m, seed, perturb) {
    const input = sogInput(seed);
    const data = makeSog(m, input, perturb);
    for (const k of Object.keys(input.tex)) readable(data[k]);
    const result = await attemptAsync(() => data.decompress());
    if (result[0] !== 'ok') return [result];
    const out = result[1];
    return [out.numSplats, out.elements.map(e => [e.name, e.count, e.properties.map(p => [p.name, p.type, p.byteSize, p.storage])]),
        out.extras, data.meta, out.getProp('opacity_linear') ?? null];
}
for (let s = 1; s <= 150; s++) compare(`sog decompress seed ${s}`, await sogDecompressScenario(upstream, s), await sogDecompressScenario(lane, s));

{
    // centers hand-out and destroy
    const run = (m) => {
        const data = new m.GSplatSogData();
        const destroyed = [];
        data.means_l = { destroy: () => destroyed.push('l') };
        data.blind = [{ destroy: () => destroyed.push('b0') }, { destroy: () => destroyed.push('b1') }];
        data._centers = new Float32Array([1, 2, 3]);
        const c = data.getCenters();
        data.destroy();
        return [c, data._centers, destroyed, data.destroyed, data.codebookTexture, data.url, data.shBands];
    };
    compare('sog centers and destroy', run(upstream), run(lane));
}

// ---- sorter -------------------------------------------------------------------------------------------------

async function sorterScenario(m, seed, perturb) {
    const r = rng(seed);
    const log = [];
    const original = globalThis.Worker;
    globalThis.Worker = class {
        constructor(source, options) { log.push('worker', source, options); }
        on(event, handler) { log.push('on', event); this.handler = handler; }
        postMessage(message, transfer) { log.push('post', message, transfer?.length ?? -1); }
        terminate() { log.push('terminate'); }
    };
    try {
        const device = new m.EventHandler();
        device.isWebGPU = r() < 0.5;
        device.createUploadStreamImpl = stream => ({
            upload: (data, target, offset, size) => log.push('upload', data, target.id, offset, size),
            destroy: () => log.push('upload destroyed')
        });
        const scene = r() < 0.5 ? { fire: (name, t) => log.push('scene', name, t) } : undefined;
        const sorter = new m.GSplatSorter(device, scene);
        sorter.on('updated', () => log.push('updated'));
        const count = 1 + Math.floor(r() * 50);
        const centers = Float32Array.from({ length: count * 3 }, () => r() * 10 - 5);
        const chunks = r() < 0.5 ? Float32Array.from({ length: 6 }, () => r()) : undefined;
        sorter.init({ id: seed }, count, centers, chunks);
        log.push(sorter.centers, sorter.count);
        for (let step = 0; step < 20; step++) {
            const k = r();
            if (k < 0.35) {
                const n = Math.floor(r() * (count + 1)) + (perturb && step === 3 ? 1 : 0);
                const order = Uint32Array.from({ length: count }, () => Math.floor(r() * count));
                const msg = { order: order.buffer, count: n };
                if (r() < 0.5) msg.sortTime = r();
                sorter.worker.handler(r() < 0.5 ? { data: msg } : msg);
            } else if (k < 0.6) {
                log.push('apply', sorter.applyPendingSorted());
            } else if (k < 0.7) {
                sorter.setMapping(r() < 0.5 ? null : Uint32Array.from({ length: Math.floor(r() * count) }, () => Math.floor(r() * count)));
            } else if (k < 0.8) {
                sorter.setCamera(new m.Vec3(r(), r(), r()), new m.Vec3(r(), r(), r()));
            } else if (k < 0.9) {
                device.fire('devicelost');
                device.fire('devicerestored');
            } else {
                log.push('count', sorter.count);
            }
        }
        sorter.destroy();
        device.fire('devicerestored');
        log.push(sorter.worker, sorter.uploadStream, device.hasEvent('devicerestored'), device.hasEvent('devicelost'));
    } finally {
        globalThis.Worker = original;
    }
    return log;
}
for (let s = 1; s <= 150; s++) compare(`sorter seed ${s}`, await sorterScenario(upstream, s), await sorterScenario(lane, s));

// ---- mutation check -----------------------------------------------------------------------------------------

compare('perturbed hybrid scratch', scratchScenario(upstream, 3), scratchScenario(lane, 3, true), { expectDiff: true });
compare('perturbed octree', [1, 2, 3, 4, 5, 6, 7, 8].map(s => octreeScenario(upstream, s)),
    [1, 2, 3, 4, 5, 6, 7, 8].map(s => octreeScenario(lane, s, true)), { expectDiff: true });
compare('perturbed octree resource', resourceScenario(upstream, 3), resourceScenario(lane, 3, true), { expectDiff: true });
compare('perturbed world state', [1, 2, 3, 4].map(s => worldScenario(upstream, s)),
    [1, 2, 3, 4].map(s => worldScenario(lane, s, true)), { expectDiff: true });
compare('perturbed sog iterator', sogIterScenario(upstream, 3), sogIterScenario(lane, 3, true), { expectDiff: true });
compare('perturbed sog decompress', await sogDecompressScenario(upstream, 3), await sogDecompressScenario(lane, 3, true), { expectDiff: true });
compare('perturbed sorter', await sorterScenario(upstream, 4), await sorterScenario(lane, 4, true), { expectDiff: true });

if (failures) {
    console.log(`gsplat octree: ${failures} FAILED`);
    process.exit(1);
}
console.log(`gsplat octree: upstream and lane agree (${total} entries)`);
